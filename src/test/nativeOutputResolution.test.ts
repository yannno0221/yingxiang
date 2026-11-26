// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

describe('native local output URL resolution', () => {
  beforeEach(() => {
    (NativeBackendBridge as any).cachedHealth = null;
    (NativeBackendBridge as any).isBackendAvailable = null;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('maps an existing file under the configured output directory to an encoded same-origin URL', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-length': '12' } });
      return new Response(JSON.stringify({ status: 'ok', outputDir: 'D:\\AI Infinite Canvas\\User\\outputs', database: {} }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(NativeBackendBridge.resolveOutputUrl('d:/ai infinite canvas/user/outputs/2026-11-25/image one.png'))
      .resolves.toBe('/outputs/2026-11-25/image%20one.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'HEAD' });
  });

  it('rejects paths outside the configured output directory without probing them', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: 'ok', outputDir: 'D:\\outputs', database: {} }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(NativeBackendBridge.resolveOutputUrl('D:\\other\\private.png')).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not migrate missing output files', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'HEAD'
        ? new Response(null, { status: 404 })
        : new Response(JSON.stringify({ status: 'ok', outputDir: 'D:\\outputs', database: {} }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(NativeBackendBridge.resolveOutputUrl('D:\\outputs\\missing.png')).resolves.toBeNull();
  });
});
