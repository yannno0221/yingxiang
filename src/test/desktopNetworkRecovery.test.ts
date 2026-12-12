// @vitest-environment node
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const {
  fetchWithFreshConnectionOnRevocation,
  installIdleNetworkRecovery,
} = require('../../desktop/network-recovery.cjs') as {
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
});
