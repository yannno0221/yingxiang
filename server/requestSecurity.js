import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';

const DEFAULT_ALLOWED_PROXY_HOSTS = ['api.openai.com','api.anthropic.com','api.deepseek.com','api.siliconflow.cn','api.openrouter.ai','www.sub-coco.com'];
const MAX_REQUEST_BYTES = 64 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 128 * 1024 * 1024;
const proxyWindows = new Map();
const blockedV4 = [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]];
const normalizeHost = (host) => String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
const ipv4Number = (ip) => net.isIP(ip) === 4 ? ip.split('.').reduce((n,p) => ((n * 256) + Number(p)) >>> 0, 0) : null;

function isPublicIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) {
    const value = ipv4Number(ip);
    return !blockedV4.some(([base,bits]) => { const mask = (0xffffffff << (32-bits)) >>> 0; return (value & mask) === (ipv4Number(base) & mask); });
  }
  if (family !== 6) return false;
  const host = normalizeHost(ip);
  if (host === '::1' || host === '::') return false;
  if (host.startsWith('::ffff:')) return isPublicIp(host.slice(7));
  return /^[23][0-9a-f]{3}:/i.test(host) && !/^2001:db8:/i.test(host);
}

export function isLocalRequest(req) {
  const remote = normalizeHost(req.socket?.remoteAddress);
  if (!(remote === '::1' || remote.startsWith('127.') || remote.startsWith('::ffff:127.'))) return false;
  if (!req.headers.origin) return true;
  try {
    const origin = new URL(req.headers.origin);
    const loopback = ['localhost','127.0.0.1','::1'].includes(normalizeHost(origin.hostname));
    return loopback && ['http:','https:'].includes(origin.protocol) && origin.host.toLowerCase() === String(req.headers.host || '').toLowerCase();
  } catch { return false; }
}

export function isSameOriginRequest(req) {
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host.toLowerCase() === String(req.headers.host || '').toLowerCase(); }
  catch { return false; }
}

export function resolvePathWithin(root, requestedPath) {
  let decoded;
  try { decoded = decodeURIComponent(String(requestedPath)); } catch { return null; }
  const base = path.resolve(root);
  const candidate = path.resolve(base, decoded.replace(/^[/\\]+/, ''));
  const relative = path.relative(base, candidate);
  return relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) ? null : candidate;
}

export function getAllowedProxyHosts(configuredHosts = process.env.AI_PROXY_ALLOWED_HOSTS || '') {
  const extras = String(configuredHosts).split(',').map((host) => host.trim()).filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_PROXY_HOSTS, ...extras])];
}

function allowedHostName(entry) {
  let candidate = String(entry || '').trim();
  if (!candidate) return '';
  candidate = candidate.replace(/^([a-z][a-z0-9+.-]*:\/\/)\*\./i, '$1').replace(/^\*\./, '');
  const bareHost = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/, 1)[0];
  if (net.isIP(normalizeHost(bareHost))) return normalizeHost(bareHost);
  try { return normalizeHost(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) ? candidate : 'http://' + candidate).hostname); }
  catch { return ''; }
}

export function matchesAllowedHost(host, allowlist) {
  const target = normalizeHost(host);
  return allowlist.some((entry) => {
    // Port belongs to the endpoint URL, not the allowlist identity. This lets
    // a trusted host use its documented non-default port without widening the
    // host allowlist or relaxing public-address checks.
    const allowed = allowedHostName(entry);
    return allowed && (target === allowed || target.endsWith('.' + allowed));
  });
}

async function resolveTarget(rawUrl, allowLocalTargets, allowlist) {
  let url;
  try { url = new URL(rawUrl); } catch { throw Object.assign(new Error('Target must be an absolute URL'), { statusCode: 400 }); }
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw Object.assign(new Error('Target URL protocol or credentials are not allowed'), { statusCode: 400 });
  const host = normalizeHost(url.hostname);
  if (!allowLocalTargets && !matchesAllowedHost(host, allowlist)) throw Object.assign(new Error('Target host is not in the proxy allowlist'), { statusCode: 403 });
  let addresses;
  const family = net.isIP(host);
  if (family) addresses = [{ address: host, family }];
  else { try { addresses = await dns.lookup(host, { all: true, verbatim: true }); } catch { throw Object.assign(new Error('Target hostname could not be resolved'), { statusCode: 400 }); } }
  if (!addresses.length || (!allowLocalTargets && addresses.some((item) => !isPublicIp(item.address)))) throw Object.assign(new Error('Target must resolve only to public IP addresses'), { statusCode: 403 });
  return { url, host, address: addresses[0].address, family: addresses[0].family, addresses };
}

export async function proxyRequest(req, res, rawUrl, options = {}) {
  const sameOriginFetch = req.headers['sec-fetch-site'] === 'same-origin';
  if (options.requireSameOrigin && !(req.headers.origin ? isSameOriginRequest(req) : sameOriginFetch)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Proxy requests must originate from this server' } }));
    return;
  }
  if (options.rateLimit) {
    const now = Date.now();
    const key = String(req.socket?.remoteAddress || 'unknown');
    const windowMs = options.rateLimit.windowMs || 60_000;
    let entry = proxyWindows.get(key);
    if (!entry || now - entry.startedAt >= windowMs) { entry = { startedAt: now, count: 0 }; proxyWindows.set(key, entry); }
    entry.count += 1;
    if (proxyWindows.size > 1024) for (const [ip, item] of proxyWindows) if (now - item.startedAt >= windowMs) proxyWindows.delete(ip);
    if (entry.count > (options.rateLimit.max || 120)) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(Math.max(1, Math.ceil((windowMs - (now - entry.startedAt)) / 1000))) });
      res.end(JSON.stringify({ error: { message: 'Proxy rate limit exceeded' } }));
      return;
    }
  }
  try {
    if (!['GET', 'HEAD', 'POST'].includes((req.method || 'GET').toUpperCase())) {
      res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'GET, HEAD, POST' });
      res.end(JSON.stringify({ error: { message: 'Proxy method is not allowed' } }));
      return;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > MAX_REQUEST_BYTES) { res.writeHead(413, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:{message:'Request body exceeds 64 MiB'}})); return; } chunks.push(chunk); }
    const body = Buffer.concat(chunks);
    const allowlist = options.allowedHosts || getAllowedProxyHosts();
    const target = await resolveTarget(rawUrl, !!options.allowLocalTargets, allowlist);
    const transport = target.url.protocol === 'https:' ? https : http;
    const headers = {};
    const excluded = new Set([
      'host', 'connection', 'content-length', 'origin', 'referer', 'cookie', 'accept-encoding', 'x-target-url',
      'transfer-encoding', 'keep-alive', 'proxy-connection', 'te', 'upgrade', 'expect',
      'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-fetch-user',
      'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform',
    ]);
    for (const [key,value] of Object.entries(req.headers)) if (!excluded.has(key.toLowerCase()) && value !== undefined) headers[key] = value;
    headers['connection'] = 'close';
    const bodyAllowed = !['GET','HEAD'].includes((req.method || 'GET').toUpperCase());
    if (bodyAllowed && body.length) headers['content-length'] = String(body.length);
    let cancelUpstream = () => {};
    let clientClosed = false;
    const sendAttempt = () => new Promise((resolve, reject) => {
      const upstreamRequest = transport.request({
        protocol: target.url.protocol,
        hostname: target.host,
        port: target.url.port || undefined,
        method: req.method || 'GET',
        path: target.url.pathname + target.url.search,
        headers,
        agent: false,
        servername: target.url.protocol === 'https:' && !net.isIP(target.host) ? target.host : undefined,
        lookup: (_host, opts, cb) => opts?.all ? cb(null, target.addresses) : cb(null, target.address, target.family),
      }, resolve);
      cancelUpstream = () => {
        clientClosed = true;
        if (!res.writableEnded && !upstreamRequest.destroyed) upstreamRequest.destroy(new Error('Client cancelled the proxy request'));
      };
      req.once('aborted', cancelUpstream);
      res.once('close', cancelUpstream);
      if (req.aborted || res.destroyed) cancelUpstream();
      upstreamRequest.setTimeout(options.timeoutMs || 180000, () => upstreamRequest.destroy(new Error('Upstream timed out')));
      upstreamRequest.on('error', reject);
      upstreamRequest.end(bodyAllowed ? body : undefined);
    });
    let upstream;
    try {
      upstream = await sendAttempt();
    } catch (firstErr) {
      req.off('aborted', cancelUpstream);
      res.off('close', cancelUpstream);
      const code = firstErr?.code || '';
      const msg = String(firstErr?.message || '');
      const isTransientSocketReset = !clientClosed && (/socket hang up|ECONNRESET|EPIPE|ETIMEDOUT/i.test(msg) || ['ECONNRESET', 'EPIPE', 'ETIMEDOUT'].includes(code));
      if (!isTransientSocketReset) throw firstErr;
      upstream = await sendAttempt();
    }
    const responseHeaders = {};
    for (const name of ['content-type','content-length','content-encoding','cache-control','etag','last-modified','retry-after']) if (upstream.headers[name] !== undefined) responseHeaders[name] = upstream.headers[name];
    const isEventStream = String(upstream.headers['content-type'] || '').toLowerCase().includes('text/event-stream');
    if (isEventStream) {
      delete responseHeaders['content-length'];
      responseHeaders['cache-control'] = responseHeaders['cache-control'] || 'no-cache';
      res.writeHead(upstream.statusCode || 200, responseHeaders);
      try {
        for await (const chunk of upstream) {
          if (clientClosed || res.destroyed) {
            upstream.destroy();
            break;
          }
          res.write(chunk);
        }
      } finally {
        req.off('aborted', cancelUpstream);
        res.off('close', cancelUpstream);
      }
      if (!res.destroyed && !res.writableEnded) res.end();
      return;
    }
    const responseChunks = [];
    let responseSize = 0;
    for await (const chunk of upstream) { responseSize += chunk.length; if (responseSize > MAX_RESPONSE_BYTES) { upstream.destroy(); res.writeHead(502,{'Content-Type':'application/json'}); res.end(JSON.stringify({error:{message:'Upstream response exceeds 128 MiB'}})); return; } responseChunks.push(chunk); }
    req.off('aborted', cancelUpstream);
    res.off('close', cancelUpstream);
    res.writeHead(upstream.statusCode || 502,responseHeaders);
    res.end(Buffer.concat(responseChunks));
  } catch (error) {
    if (res.headersSent || res.destroyed) { res.destroy(); return; }
    res.writeHead(Number(error.statusCode) || 502,{'Content-Type':'application/json'});
    res.end(JSON.stringify({error:{message:error.message || 'Proxy request failed'}}));
  }
}
