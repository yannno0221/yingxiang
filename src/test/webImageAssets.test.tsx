// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { Blob as NodeBlob } from 'node:buffer';
import { WebImageAssetService } from '../services/webImageAssets';
import { ImageCacheService } from '../services/imageCache';
import { CanvasImage } from '../components/common/CanvasImage';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';

const OriginalBlob = globalThis.Blob;
const OriginalWorker = (globalThis as any).Worker;
class PreviewWorkerMock {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage(message: { id: number; blob: Blob }) {
    queueMicrotask(() => this.onmessage?.({ data: { id: message.id, previewBlob: new Blob(['small-preview'], { type: 'image/webp' }) } } as MessageEvent));
  }
  terminate() {}
}

describe('Web original/preview image assets', () => {
  beforeEach(async () => {
    Object.defineProperty(globalThis, 'Blob', { configurable: true, writable: true, value: NodeBlob });
    delete window.__IS_DESKTOP__;
    await db.imageAssets.clear();
    await db.imageAssetRefs.clear();
    await db.cachedImages.clear();
    Object.defineProperty(globalThis, 'Worker', { configurable: true, writable: true, value: PreviewWorkerMock });
  });
  afterEach(() => {
    globalThis.Blob = OriginalBlob; if (OriginalWorker === undefined) delete (globalThis as any).Worker; else (globalThis as any).Worker = OriginalWorker;
    vi.restoreAllMocks();
    delete (globalThis.URL as any).createObjectURL;
    delete (globalThis.URL as any).revokeObjectURL;
  });

  it('stores the full original and a compact preview as IndexedDB Blobs, not Base64 cache rows', async () => {
    const original = new Blob([new Uint8Array(4096)], { type: 'image/png' });
    const reference = await WebImageAssetService.store(original, 'node-test');
    expect(reference.startsWith('web-image://')).toBe(true);
    const record = await db.imageAssets.get(reference.slice('web-image://'.length));
    expect(record?.originalBlob.size).toBe(4096);
    expect(record?.previewBlob?.type).toBe('image/webp');
    expect(Array.from(new Uint8Array(await (await WebImageAssetService.getBlob(reference, 'original'))!.arrayBuffer()))).toEqual(Array(4096).fill(0));
    expect((await WebImageAssetService.getBlob(reference, 'preview'))?.type).toBe('image/webp');
    expect(await db.cachedImages.toArray()).toEqual([]);
  });

  it('bounds remote-image reads while storing durable Web assets', async () => {
    const timeoutSignal = new AbortController().signal;
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, blob: async () => new Blob(['remote-bytes'], { type: 'image/png' }) } as Response);
    const url = 'https://cdn.example.test/image.png';
    const reference = await WebImageAssetService.store(url, 'remote-node');
    expect(reference.startsWith('web-image://')).toBe(true);
    expect(timeout).toHaveBeenCalledWith(3000);
    expect(fetchMock).toHaveBeenCalledWith(url, { signal: timeoutSignal });
  });

  it('refuses to persist a Web Data URL in the legacy Base64 cache when Blob storage fails', async () => {
    vi.spyOn(WebImageAssetService, 'store').mockRejectedValue(new Error('QuotaExceededError'));
    await expect(ImageCacheService.cacheImage('quota-node', 'data:image/png;base64,aGVsbG8=')).rejects.toThrow('QuotaExceededError');
    expect(await db.cachedImages.get('quota-node')).toBeUndefined();
  });

  it('routes legacy Web Data URLs into Blob asset storage and clears matching Base64 cache rows', async () => {
    const dataUrl = 'data:image/png;base64,aGVsbG8=';
    await db.cachedImages.put({ id: 'legacy-node', dataUrl, mimeType: 'image/png', createdAt: 1 });
    const reference = await ImageCacheService.cacheImage('legacy-node', dataUrl);
    expect(reference.startsWith('web-image://')).toBe(true);
    expect(await db.cachedImages.get('legacy-node')).toBeUndefined();
    expect(await db.imageAssetRefs.get('key:legacy-node')).toMatchObject({ assetId: reference.slice('web-image://'.length) });
  });

  it('does not decode the full-size source when thumbnail storage fails', async () => {
    const source = 'data:image/png;base64,aGVsbG8=';
    const store = vi.spyOn(WebImageAssetService, 'store').mockRejectedValue(new Error('QuotaExceededError'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<CanvasImage src={source} alt="Fallback image" />);
    await waitFor(() => expect(store).toHaveBeenCalled());
    expect(screen.getByAltText('Fallback image')).not.toHaveAttribute('src', source);
    expect(await db.cachedImages.toArray()).toEqual([]);
  });


  it('renders the compact preview rendition from an asset ref and revokes its temporary object URL', async () => {
    const reference = await WebImageAssetService.store(new Blob(['original'], { type: 'image/png' }));
    const createUrl = vi.fn().mockReturnValue('blob:test-preview');
    const revokeUrl = vi.fn();
    Object.defineProperty(globalThis.URL, 'createObjectURL', { configurable: true, value: createUrl });
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { configurable: true, value: revokeUrl });
    const view = render(<CanvasImage src={reference} alt="Stored image" />);
    await waitFor(() => expect(screen.getByAltText('Stored image')).toHaveAttribute('src', 'blob:test-preview'));
    expect(createUrl).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/webp' }));
    view.unmount();
    expect(revokeUrl).toHaveBeenCalledWith('blob:test-preview');
  });
});
