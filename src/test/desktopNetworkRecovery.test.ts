// @vitest-environment node
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const {
  HTTP2_PROTOCOL_ERROR,
  parseProxyDirectives,
  createHttp11Fetcher,
  fetchWithFreshConnectionOnRevocation,
  installIdleNetworkRecovery,
} = require('../../desktop/network-recovery.cjs') as {
  HTTP2_PROTOCOL_ERROR: RegExp;
  parseProxyDirectives: (proxySpec?: string) => Array<{ type: string; host?: string; port?: number; raw?: string }>;
  createHttp11Fetcher: (options?: { resolveProxy?: (url: string) => Promise<string> }) => typeof fetch;
  fetchWithFreshConnectionOnRevocation: <T>(fetchRequest: () => Promise<T>, options: {
    closeAllConnections: () => void;
    canReset?: () => boolean;
  }) => Promise<T>;
  installIdleNetworkRecovery: (options: {
    app: EventEmitter;
    powerMonitor: EventEmitter;
    session: { defaultSession: { closeAllConnections: () => void } };
    hasActiveRequests: () => boolean;
    idleThresholdMs?: number;
  }) => () => boolean;
};

describe('desktop network recovery after idle/resume', () => {
  it('retries one TLS revocation transport failure after closing pooled connections', async () => {
    const closeAllConnections = vi.fn();
    const fetchRequest = vi.fn()
      .mockRejectedValueOnce(new Error('net::ERR_CERT_REVOKED'))
      .mockResolvedValueOnce({ status: 200 });

    await expect(fetchWithFreshConnectionOnRevocation(fetchRequest, { closeAllConnections })).resolves.toEqual({ status: 200 });
    expect(closeAllConnections).toHaveBeenCalledTimes(1);
    expect(fetchRequest).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-certificate errors or interrupt another in-flight request', async () => {
    const closeAllConnections = vi.fn();
    const ordinaryFailure = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(fetchWithFreshConnectionOnRevocation(ordinaryFailure, { closeAllConnections })).rejects.toThrow('offline');
    expect(ordinaryFailure).toHaveBeenCalledTimes(1);

    const revokedFailure = vi.fn().mockRejectedValue(new Error('certificate revoked'));
    await expect(fetchWithFreshConnectionOnRevocation(revokedFailure, {
      closeAllConnections,
      canReset: () => false,
    })).rejects.toThrow('certificate revoked');
    expect(revokedFailure).toHaveBeenCalledTimes(1);
    expect(closeAllConnections).not.toHaveBeenCalled();
  });

  it('closes idle connections on resume and long refocus, but preserves active requests', () => {
    vi.useFakeTimers();
    const app = new EventEmitter();
    const powerMonitor = new EventEmitter();
    const closeAllConnections = vi.fn();
    let hasActiveRequests = false;
    const refresh = installIdleNetworkRecovery({
      app,
      powerMonitor,
      session: { defaultSession: { closeAllConnections } },
      hasActiveRequests: () => hasActiveRequests,
      idleThresholdMs: 60_000,
    });

    app.emit('browser-window-focus'); // Initial focus is not considered idle.
    expect(closeAllConnections).not.toHaveBeenCalled();
    app.emit('browser-window-blur');
    vi.advanceTimersByTime(60_001);
    app.emit('browser-window-focus');
    expect(closeAllConnections).toHaveBeenCalledTimes(1);

    hasActiveRequests = true;
    powerMonitor.emit('resume');
    expect(closeAllConnections).toHaveBeenCalledTimes(1);
    hasActiveRequests = false;
    powerMonitor.emit('resume');
    expect(closeAllConnections).toHaveBeenCalledTimes(2);
    expect(refresh()).toBe(true);
    expect(closeAllConnections).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('parses Electron proxy directives and rejects SOCKS-only / insecure URLs in HTTP/1.1 updater fetcher', async () => {
    expect(HTTP2_PROTOCOL_ERROR.test('Error: net::ERR_HTTP2_PROTOCOL_ERROR')).toBe(true);
    expect(parseProxyDirectives('DIRECT')).toEqual([{ type: 'direct' }]);
    expect(parseProxyDirectives('PROXY 127.0.0.1:7897; DIRECT')).toEqual([
      { type: 'http-proxy', host: '127.0.0.1', port: 7897 },
      { type: 'direct' },
    ]);
    expect(parseProxyDirectives('HTTPS secure.proxy:8443; PROXY [::1]:7897')).toEqual([
      { type: 'https-proxy', host: 'secure.proxy', port: 8443 },
      { type: 'http-proxy', host: '::1', port: 7897 },
    ]);
    expect(parseProxyDirectives('SOCKS5 127.0.0.1:1080')).toEqual([
      { type: 'unsupported', raw: 'SOCKS5 127.0.0.1:1080' },
    ]);

    const socksOnlyFetch = createHttp11Fetcher({
      resolveProxy: async () => 'SOCKS5 127.0.0.1:1080',
    });
    await expect(socksOnlyFetch('https://github.com/yannno0221/yingxiang/releases/latest/download/latest.json'))
      .rejects.toMatchObject({ code: 'UNSUPPORTED_PROXY' });
    await expect(socksOnlyFetch('http://github.com/yannno0221/yingxiang/latest.json'))
      .rejects.toThrow('HTTP/1.1 updater fetch requires HTTPS URL');
  });
});
