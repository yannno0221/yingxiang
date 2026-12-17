const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const zlib = require('node:zlib');
const { Readable } = require('node:stream');

const CERTIFICATE_REVOCATION_ERROR = /(?:net::)?ERR_CERT_REVOKED|certificate(?:\s+has\s+been)?\s+revoked/i;
const HTTP2_PROTOCOL_ERROR = /(?:net::)?ERR_HTTP2_PROTOCOL_ERROR/i;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function parseProxyDirectives(proxySpec) {
  const raw = String(proxySpec || '').trim();
  if (!raw) return [{ type: 'direct' }];
  const directives = [];
  for (const part of raw.split(';')) {
    const token = part.trim();
    if (!token) continue;
    if (/^DIRECT$/i.test(token)) {
      directives.push({ type: 'direct' });
      continue;
    }
    const httpMatch = token.match(/^(?:PROXY|HTTP)\s+(.+)$/i);
    if (httpMatch) {
      try {
        const parsed = new URL(`http://${httpMatch[1].trim()}`);
        if (parsed.hostname) {
          directives.push({ type: 'http-proxy', host: parsed.hostname.replace(/^\[|\]$/g, ''), port: Number(parsed.port || 80) });
        }
      } catch {
        // Ignore malformed directive
      }
      continue;
    }
    const httpsMatch = token.match(/^HTTPS\s+(.+)$/i);
    if (httpsMatch) {
      try {
        const parsed = new URL(`https://${httpsMatch[1].trim()}`);
        if (parsed.hostname) {
          directives.push({ type: 'https-proxy', host: parsed.hostname.replace(/^\[|\]$/g, ''), port: Number(parsed.port || 443) });
        }
      } catch {
        // Ignore malformed directive
      }
      continue;
    }
    directives.push({ type: 'unsupported', raw: token });
  }
  return directives.length > 0 ? directives : [{ type: 'direct' }];
}

function openConnectTunnel(proxy, targetHost, targetPort, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
      return;
    }
    const socket = proxy.type === 'https-proxy'
      ? tls.connect({ host: proxy.host, port: proxy.port, servername: proxy.host, rejectUnauthorized: true })
      : net.connect({ host: proxy.host, port: proxy.port });

    let settled = false;
    let headerChunks = Buffer.alloc(0);
    const cleanup = () => {
      socket.removeListener('connect', onConnect);
      socket.removeListener('secureConnect', onConnect);
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      socket.destroy();
      reject(err);
    };
    const onAbort = () => fail(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
    const onError = (err) => fail(err);
    const onClose = () => fail(new Error('Proxy connection closed before CONNECT tunnel established'));
    const onConnect = () => {
      const hostHeader = targetHost.includes(':') ? `[${targetHost}]:${targetPort}` : `${targetHost}:${targetPort}`;
      socket.write(`CONNECT ${hostHeader} HTTP/1.1\r\nHost: ${hostHeader}\r\nConnection: keep-alive\r\n\r\n`);
    };
    const onData = (chunk) => {
      headerChunks = Buffer.concat([headerChunks, chunk]);
      const headerEnd = headerChunks.indexOf('\r\n\r\n');
      if (headerEnd === -1) {
        if (headerChunks.length > 16 * 1024) {
          fail(new Error('Proxy CONNECT response headers too large'));
        }
        return;
      }
      const headerText = headerChunks.subarray(0, headerEnd).toString('latin1');
      const statusLine = headerText.split('\r\n')[0] || '';
      const statusMatch = statusLine.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
      const statusCode = statusMatch ? Number(statusMatch[1]) : 0;
      if (statusCode < 200 || statusCode >= 300) {
        fail(new Error(`Proxy CONNECT failed: ${statusLine || 'invalid response'}`));
        return;
      }
      const remainder = headerChunks.subarray(headerEnd + 4);
      cleanup();
      if (remainder.length > 0) socket.unshift(remainder);
      const tlsSocket = tls.connect({
        socket,
        servername: targetHost,
        ALPNProtocols: ['http/1.1'],
        rejectUnauthorized: true,
      });
      const onTlsError = (err) => {
        if (settled) return;
        settled = true;
        if (signal) signal.removeEventListener('abort', onTlsAbort);
        tlsSocket.destroy();
        reject(err);
      };
      const onTlsAbort = () => onTlsError(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
      const onSecureConnect = () => {
        if (settled) return;
        settled = true;
        tlsSocket.removeListener('error', onTlsError);
        if (signal) signal.removeEventListener('abort', onTlsAbort);
        resolve(tlsSocket);
      };
      if (signal) signal.addEventListener('abort', onTlsAbort, { once: true });
      tlsSocket.once('error', onTlsError);
      tlsSocket.once('secureConnect', onSecureConnect);
    };

    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    socket.on(proxy.type === 'https-proxy' ? 'secureConnect' : 'connect', onConnect);
    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('close', onClose);
  });
}

function sendSingleHttpsRequest(targetUrl, method, headers, body, directive, signal) {
  return new Promise(async (resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
      return;
    }
    const targetPort = Number(targetUrl.port || 443);
    const targetHost = targetUrl.hostname.replace(/^\[|\]$/g, '');
    let preConnectedSocket = null;
    try {
      if (directive.type === 'http-proxy' || directive.type === 'https-proxy') {
        preConnectedSocket = await openConnectTunnel(directive, targetHost, targetPort, signal);
      }
    } catch (err) {
      reject(err);
      return;
    }

    const agent = preConnectedSocket
      ? Object.assign(new https.Agent({ keepAlive: false }), { createConnection: () => preConnectedSocket })
      : false;
    const req = https.request(
      {
        protocol: 'https:',
        hostname: targetHost,
        port: targetPort,
        defaultPort: 443,
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method,
        headers: preConnectedSocket ? { ...headers, Connection: 'close' } : headers,
        agent,
        rejectUnauthorized: true,
        ALPNProtocols: ['http/1.1'],
      },
      (res) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve(res);
      },
    );

    const onAbort = () => {
      const abortErr = signal.reason || new DOMException('The operation was aborted', 'AbortError');
      req.destroy(abortErr);
      reject(abortErr);
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    req.on('error', (err) => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(err);
    });

    if (body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD') {
      req.write(body);
    }
    req.end();
  });
}

function buildHeadersObject(inputHeaders) {
  const out = {};
  if (!inputHeaders) return out;
  if (typeof inputHeaders.forEach === 'function') {
    inputHeaders.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(inputHeaders)) {
    for (const [key, value] of inputHeaders) {
      if (key) out[String(key)] = String(value);
    }
    return out;
  }
  for (const [key, value] of Object.entries(inputHeaders)) {
    if (value !== undefined) out[key] = String(value);
  }
  return out;
}

function wrapIncomingMessageAsFetchResponse(res, finalUrl, method, signal) {
  const webHeaders = new Headers();
  for (const [key, val] of Object.entries(res.headers)) {
    if (Array.isArray(val)) {
      for (const item of val) webHeaders.append(key, item);
    } else if (val !== undefined) {
      webHeaders.set(key, String(val));
    }
  }
  let onAbort;
  if (signal) {
    onAbort = () => res.destroy(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
      res.once('close', () => signal.removeEventListener('abort', onAbort));
    }
  }
  const status = Number(res.statusCode || 0);
  const encoding = String(res.headers['content-encoding'] || '').trim().toLowerCase();
  let stream = res;
  if (method !== 'HEAD') {
    if (encoding === 'gzip') stream = res.pipe(zlib.createGunzip());
    else if (encoding === 'deflate') stream = res.pipe(zlib.createInflate());
    else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress());
    if (stream !== res) {
      res.on('error', (err) => stream.destroy(err));
      webHeaders.delete('content-encoding');
      webHeaders.delete('content-length');
    }
  }
  const body = method === 'HEAD' ? null : Readable.toWeb(stream);
  const readAllBytes = () => new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });

  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: res.statusMessage || http.STATUS_CODES[status] || '',
    url: finalUrl,
    headers: webHeaders,
    body,
    async arrayBuffer() {
      const buf = await readAllBytes();
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    async text() {
      const buf = await readAllBytes();
      return buf.toString('utf8');
    },
    async json() {
      const buf = await readAllBytes();
      return JSON.parse(buf.toString('utf8'));
    },
  };
}

/**
 * Node.js HTTP/1.1 HTTPS fetcher that honors Electron session proxy rules via
 * HTTP CONNECT tunnels. Avoids Chromium HTTP/2 stream resets (ERR_HTTP2_PROTOCOL_ERROR)
 * when downloading GitHub release binaries or manifests through local proxies.
 */
function createHttp11Fetcher(options = {}) {
  const resolveProxy = typeof options.resolveProxy === 'function' ? options.resolveProxy : async () => 'DIRECT';
  const maxRedirects = Number(options.maxRedirects) > 0 ? Number(options.maxRedirects) : 10;

  return async (inputUrl, init = {}) => {
    let currentUrl = new URL(String(inputUrl));
    let method = String(init.method || 'GET').toUpperCase();
    let headers = buildHeadersObject(init.headers);
    const hasAcceptEncoding = Object.keys(headers).some((k) => k.toLowerCase() === 'accept-encoding');
    if (!hasAcceptEncoding) headers['Accept-Encoding'] = 'identity';
    let body = init.body;
    const signal = init.signal;
    const redirectMode = init.redirect || 'follow';

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      if (currentUrl.protocol !== 'https:' || currentUrl.username || currentUrl.password) {
        throw new Error('HTTP/1.1 updater fetch requires HTTPS URL without embedded credentials');
      }

      const proxyString = await resolveProxy(currentUrl.toString()).catch(() => 'DIRECT');
      const directives = parseProxyDirectives(proxyString);
      const supported = directives.filter((d) => d.type !== 'unsupported');
      if (supported.length === 0) {
        const err = new Error(`Unsupported proxy configuration for HTTP/1.1 fallback: ${proxyString}`);
        err.code = 'UNSUPPORTED_PROXY';
        throw err;
      }

      let res = null;
      let lastConnectError = null;
      for (const directive of supported) {
        try {
          res = await sendSingleHttpsRequest(currentUrl, method, headers, body, directive, signal);
          lastConnectError = null;
          break;
        } catch (err) {
          lastConnectError = err;
          if (signal?.aborted) throw err;
        }
      }
      if (lastConnectError || !res) {
        throw lastConnectError || new Error('Failed to open HTTP/1.1 HTTPS connection');
      }

      const status = Number(res.statusCode || 0);
      if (redirectMode === 'follow' && REDIRECT_STATUS_CODES.has(status) && res.headers.location) {
        const location = String(res.headers.location);
        res.resume();
        const nextUrl = new URL(location, currentUrl);
        if (nextUrl.origin !== currentUrl.origin) {
          delete headers.authorization;
          delete headers.Authorization;
          delete headers.cookie;
          delete headers.Cookie;
        }
        if (status === 303 || ((status === 301 || status === 302) && method === 'POST')) {
          method = 'GET';
          body = undefined;
        }
        currentUrl = nextUrl;
        continue;
      }

      return wrapIncomingMessageAsFetchResponse(res, currentUrl.toString(), method, signal);
    }

    throw new Error(`Exceeded maximum redirects (${maxRedirects})`);
  };
}

/**
 * A Chromium TLS revocation failure happens before an HTTP request reaches the
 * provider. Refresh idle pooled sockets and try one new handshake; certificate
 * verification remains enabled, so a genuinely revoked certificate still
 * fails and is reported to the caller.
 */
async function fetchWithFreshConnectionOnRevocation(fetchRequest, options = {}) {
  try {
    return await fetchRequest();
  } catch (error) {
    const message = String(error?.message || error || '');
    if (
      !CERTIFICATE_REVOCATION_ERROR.test(message) ||
      typeof options.closeAllConnections !== 'function' ||
      (typeof options.canReset === 'function' && !options.canReset())
    ) {
      throw error;
    }

    options.closeAllConnections();
    return fetchRequest();
  }
}

/**
 * On resume or a long window-focus gap, discard idle Chromium keep-alive
 * connections. Never interrupt an in-flight generation/chat request.
 */
function installIdleNetworkRecovery({ app, powerMonitor, session, hasActiveRequests, idleThresholdMs = 60_000 }) {
  let unfocusedAt = null;
  const refreshIfIdle = () => {
    if (hasActiveRequests()) return false;
    try {
      session.defaultSession.closeAllConnections();
      return true;
    } catch {
      return false;
    }
  };

  app.on('browser-window-focus', () => {
    if (unfocusedAt === null) return;
    const idleFor = Date.now() - unfocusedAt;
    unfocusedAt = null;
    if (idleFor >= idleThresholdMs) refreshIfIdle();
  });
  app.on('browser-window-blur', () => {
    if (unfocusedAt === null) unfocusedAt = Date.now();
  });
  powerMonitor.on('resume', refreshIfIdle);

  return refreshIfIdle;
}

module.exports = {
  HTTP2_PROTOCOL_ERROR,
  parseProxyDirectives,
  createHttp11Fetcher,
  fetchWithFreshConnectionOnRevocation,
  installIdleNetworkRecovery,
};
