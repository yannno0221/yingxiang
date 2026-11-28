import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import { getAllowedProxyHosts, isLocalRequest, proxyRequest, resolvePathWithin } from '../../server/requestSecurity.js';

function request(remoteAddress: string, origin?: string) {
  return { socket: { remoteAddress }, headers: { host: '127.0.0.1:5173', ...(origin ? { origin } : {}) } } as any;
}

describe('request and native endpoint security', () => {
  it('accepts same-origin loopback requests and rejects remote or hostile origins', () => {
    expect(isLocalRequest(request('127.0.0.1', 'http://127.0.0.1:5173'))).toBe(true);
    expect(isLocalRequest(request('::ffff:127.0.0.1', 'http://attacker.example'))).toBe(false);
    expect(isLocalRequest(request('192.168.1.20', 'http://127.0.0.1:5173'))).toBe(false);
  });

  it('allows the configured image API host by default and preserves explicit extra hosts', () => {
    expect(getAllowedProxyHosts()).toContain('www.sub-coco.com');
    expect(getAllowedProxyHosts('images.example.test')).toEqual([
      'api.openai.com', 'api.anthropic.com', 'api.deepseek.com', 'api.siliconflow.cn', 'api.openrouter.ai',
      'www.sub-coco.com', 'images.example.test',
    ]);
  });

  it('keeps requested static files inside the configured output root', () => {
    expect(resolvePathWithin('D:/work/outputs', '2026/image.png')).toContain('outputs');
    expect(resolvePathWithin('D:/work/outputs', '../../Windows/win.ini')).toBeNull();
    expect(resolvePathWithin('D:/work/outputs', '%2e%2e/%2e%2e/Windows/win.ini')).toBeNull();
  });

  it('rejects a public-proxy request to loopback even when the hostname is allowlisted', async () => {
    const server = http.createServer((req, res) => {
      void proxyRequest(req, res, 'http://127.0.0.1:9/private', { allowedHosts: ['127.0.0.1'] });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No ephemeral server address');
    try {
      const response = await fetch('http://127.0.0.1:' + address.port + '/', { method: 'GET' });
      expect(response.status).toBe(403);
      expect((await response.json()).error.message).toContain('public IP');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  it('aborts the upstream provider request when the browser cancels a proxied generation', async () => {
    let markUpstreamStarted!: () => void;
    const upstreamStarted = new Promise<void>((resolve) => { markUpstreamStarted = resolve; });
    let upstreamWasCancelled = false;
    const upstream = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.write('{\"data\":');
      markUpstreamStarted();
      res.on('close', () => { upstreamWasCancelled = !res.writableEnded; });
    });
    await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
    const upstreamAddress = upstream.address();
    if (!upstreamAddress || typeof upstreamAddress === 'string') throw new Error('No upstream test server address');

    const proxy = http.createServer((req, res) => {
      void proxyRequest(req, res, String(req.headers['x-target-url']), { allowLocalTargets: true });
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    const proxyAddress = proxy.address();
    if (!proxyAddress || typeof proxyAddress === 'string') throw new Error('No proxy test server address');

    const controller = new AbortController();
    const proxiedFetch = fetch('http://127.0.0.1:' + proxyAddress.port + '/', {
      headers: { 'x-target-url': 'http://127.0.0.1:' + upstreamAddress.port + '/generation' },
      signal: controller.signal,
    });
    await upstreamStarted;
    controller.abort();
    await expect(proxiedFetch).rejects.toMatchObject({ name: 'AbortError' });

    try {
      for (let attempt = 0; attempt < 20 && !upstreamWasCancelled; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(upstreamWasCancelled).toBe(true);
    } finally {
      await Promise.all([
        new Promise<void>((resolve) => proxy.close(() => resolve())),
        new Promise<void>((resolve) => upstream.close(() => resolve())),
      ]);
    }
  });

  it('requires same-origin browser metadata for the public proxy', async () => {
    const server = http.createServer((req, res) => {
      void proxyRequest(req, res, 'https://api.openai.com/v1/models', { requireSameOrigin: true });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No ephemeral server address');
    try {
      const response = await fetch('http://127.0.0.1:' + address.port + '/', { method: 'GET' });
      expect(response.status).toBe(403);
      expect((await response.json()).error.message).toContain('originate from this server');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
