// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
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

  it('requires the output file SHA-256 to match before replacing an inline image', async () => {
    const bytes = Buffer.from('known image bytes');
    const dataUrl = 'data:image/png;base64,' + bytes.toString('base64');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith('data:')) return new Response(bytes, { status: 200 });
      if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'x-content-sha256': sha256 } });
      return new Response(JSON.stringify({ status: 'ok', outputDir: 'D:\\outputs', database: {} }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(NativeBackendBridge.resolveOutputUrl('D:\\outputs\\same.png', dataUrl))
      .resolves.toBe('/outputs/same.png');
  });

  it('leaves an inline image untouched when its local path points to different bytes', async () => {
    const bytes = Buffer.from('current image');
    const dataUrl = 'data:image/png;base64,' + bytes.toString('base64');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith('data:')) return new Response(bytes, { status: 200 });
      if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'x-content-sha256': '0'.repeat(64) } });
      return new Response(JSON.stringify({ status: 'ok', outputDir: 'D:\\outputs', database: {} }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(NativeBackendBridge.resolveOutputUrl('D:\\outputs\\stale.png', dataUrl)).resolves.toBeNull();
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
