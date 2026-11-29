import { db, WebImageAssetRecord } from '../db';
import { DesktopAdapter } from './desktopAdapter';

export const WEB_IMAGE_ASSET_PREFIX = 'web-image://';
export type WebImageAssetReference = string & { readonly __webImageAssetReference: unique symbol };
export type WebImageRendition = 'preview' | 'original';

export const isWebImageAssetRef = (value?: string | null): value is WebImageAssetReference =>
  Boolean(value && value.startsWith(WEB_IMAGE_ASSET_PREFIX));

const assetIdFromRef = (value: string) => value.slice(WEB_IMAGE_ASSET_PREFIX.length);
const assetRef = (id: string) => WEB_IMAGE_ASSET_PREFIX + id;
const isOutputUrl = (value: string) => value.startsWith('/outputs/');
const isLookupUrl = (value: string) => /^https?:\/\//i.test(value) || isOutputUrl(value);
const isDesktopOutputUrl = (value: string) => isOutputUrl(value) && DesktopAdapter.isDesktop;
const MAX_PREVIEW_EDGE = 1024;
const PREVIEW_QUALITY = 0.82;

async function toBlob(source: string | Blob): Promise<Blob> {
  if (source instanceof Blob) return source;
  const isRemoteUrl = /^https?:\/\//i.test(source);
  const signal = isRemoteUrl && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(3000) : undefined;
  const response = await fetch(source, signal ? { signal } : undefined);
  if (!response.ok) throw new Error('无法读取图片数据');
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('该文件不是受支持的图片');
  return blob;
}

async function sha256(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('无法生成图片预览')), type, quality));
}

let previewWorker: Worker | null = null;
let previewRequestId = 0;
const previewRequests = new Map<number, { resolve: (blob: Blob) => void; reject: (error: Error) => void }>();

function getPreviewWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (previewWorker) return previewWorker;
  try {
    previewWorker = new Worker(new URL('./webImagePreview.worker.ts', import.meta.url), { type: 'module' });
    previewWorker.onmessage = (event: MessageEvent<{ id: number; previewBlob?: Blob; error?: string }>) => {
      const pending = previewRequests.get(event.data.id);
      if (!pending) return;
      previewRequests.delete(event.data.id);
      if (event.data.previewBlob) pending.resolve(event.data.previewBlob);
      else pending.reject(new Error(event.data.error || '图片预览生成失败'));
    };
    previewWorker.onerror = (event) => {
      const error = new Error(event.message || '图片预览 Worker 失败');
      previewRequests.forEach((pending) => pending.reject(error));
      previewRequests.clear();
      previewWorker?.terminate();
      previewWorker = null;
    };
    return previewWorker;
  } catch {
    return null;
  }
}

function renderPreviewInWorker(blob: Blob): Promise<Blob | null> {
  const worker = getPreviewWorker();
  if (!worker) return Promise.resolve(null);
  const id = ++previewRequestId;
  return new Promise((resolve, reject) => {
    previewRequests.set(id, { resolve, reject });
    try { worker.postMessage({ id, blob, maxEdge: MAX_PREVIEW_EDGE, quality: PREVIEW_QUALITY }); }
    catch (error) { previewRequests.delete(id); reject(error instanceof Error ? error : new Error(String(error))); }
  });
}

async function createPreview(originalBlob: Blob): Promise<{ previewBlob?: Blob; previewMimeType?: string; width?: number; height?: number }> {
  const workerPreview = await renderPreviewInWorker(originalBlob).catch(() => null);
  if (workerPreview) return { previewBlob: workerPreview, previewMimeType: workerPreview.type || 'image/webp' };
  if (typeof createImageBitmap !== 'function') return {};
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(originalBlob);
    const width = bitmap.width;
    const height = bitmap.height;
    const scale = Math.min(1, MAX_PREVIEW_EDGE / Math.max(width, height));
    if (scale >= 1) return { previewBlob: originalBlob, previewMimeType: originalBlob.type || 'image/webp', width, height };
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    let previewBlob: Blob;
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(targetWidth, targetHeight);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('无法初始化离屏图片画布');
      context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      previewBlob = await canvas.convertToBlob({ type: 'image/webp', quality: PREVIEW_QUALITY });
    } else if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('无法初始化图片预览画布');
      context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      previewBlob = await canvasToBlob(canvas, 'image/webp', PREVIEW_QUALITY);
    } else {
      return { width, height };
    }
    return { previewBlob, previewMimeType: previewBlob.type || 'image/webp', width, height };
  } finally {
    bitmap?.close();
  }
}

export class WebImageAssetService {
  static isAssetRef = isWebImageAssetRef;
  private static pendingSources = new Map<string, Promise<string>>();
  private static processingQueue: Promise<void> = Promise.resolve();

  private static async linkLookups(assetId: string, cacheKey?: string, sourceUrl?: string): Promise<void> {
    const references = [
      cacheKey ? { id: 'key:' + cacheKey, assetId } : null,
      sourceUrl && sourceUrl.length <= 8192 ? { id: 'url:' + sourceUrl, assetId } : null,
    ].filter(Boolean) as Array<{ id: string; assetId: string }>;
    if (!references.length || !db.imageAssetRefs) return;
    await db.imageAssetRefs.bulkPut(references);
  }

  static async findReference(keyOrUrl: string): Promise<string | null> {
    if (keyOrUrl.startsWith(WEB_IMAGE_ASSET_PREFIX)) return keyOrUrl;
    if (keyOrUrl.startsWith('data:image/')) return null;
    const lookupKey = isLookupUrl(keyOrUrl)
      ? 'url:' + keyOrUrl
      : 'key:' + keyOrUrl;
    const reference = await db.imageAssetRefs?.get(lookupKey);
    return reference ? assetRef(reference.assetId) : null;
  }

  static async store(source: string | Blob, cacheKey?: string): Promise<string> {
    if (typeof source === 'string' && isWebImageAssetRef(source)) {
      if (cacheKey) await this.linkLookups(assetIdFromRef(source), cacheKey);
      return source;
    }
    const sourceKey = typeof source === 'string' ? source : null;
    if (sourceKey) {
      // A desktop /outputs file is already the durable original. Reuse its
      // preview-only asset record rather than copying the full output into
      // IndexedDB every time a node or gallery card is mounted.
      if (isDesktopOutputUrl(sourceKey)) {
        const existing = await db.imageAssetRefs?.get('url:' + sourceKey);
        const existingRecord = existing ? await db.imageAssets?.get(existing.assetId) : undefined;
        if (existingRecord) {
          await this.linkLookups(existingRecord.id, cacheKey, sourceKey);
          return assetRef(existingRecord.id);
        }
      }
      const pending = this.pendingSources.get(sourceKey);
      if (pending) {
        const reference = await pending;
        if (cacheKey) await this.linkLookups(assetIdFromRef(reference), cacheKey, isLookupUrl(sourceKey) ? sourceKey : undefined);
        return reference;
      }
    }
    const creation = this.processingQueue.then(async () => {
      const originalBlob = await toBlob(source);
      // Hash only small assets: Blob.arrayBuffer duplicates the complete payload in JS memory.
      const hash = originalBlob.size <= 2 * 1024 * 1024 ? await sha256(originalBlob) : '';
      if (hash && db.imageAssets && !isDesktopOutputUrl(sourceKey || '')) {
        const existing = await db.imageAssets.where('sha256').equals(hash).filter((record) => Boolean(record.originalBlob)).first();
        if (existing) {
          await this.linkLookups(existing.id, cacheKey, sourceKey && isLookupUrl(sourceKey) ? sourceKey : undefined);
          return assetRef(existing.id);
        }
      }
      const preview = await createPreview(originalBlob);
      const id = globalThis.crypto?.randomUUID?.() || ('asset-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      const keepOriginalBlob = !sourceKey || !isDesktopOutputUrl(sourceKey);
      const record: WebImageAssetRecord = {
        id,
        sha256: hash,
        ...(keepOriginalBlob ? { originalBlob } : { originalUrl: sourceKey! }),
        previewBlob: preview.previewBlob,
        mimeType: originalBlob.type || 'application/octet-stream',
        previewMimeType: preview.previewMimeType,
        width: preview.width,
        height: preview.height,
        createdAt: Date.now(),
      };
      await db.transaction('rw', db.imageAssets, db.imageAssetRefs, async () => {
        await db.imageAssets.put(record);
        await this.linkLookups(id, cacheKey, sourceKey && isLookupUrl(sourceKey) ? sourceKey : undefined);
      });
      return assetRef(id);
    });
    this.processingQueue = creation.then(() => undefined, () => undefined);
    if (!sourceKey) return creation;
    this.pendingSources.set(sourceKey, creation);
    try { return await creation; }
    finally { this.pendingSources.delete(sourceKey); }
  }

  static async getBlob(reference: string, rendition: WebImageRendition = 'original'): Promise<Blob | null> {
    if (!isWebImageAssetRef(reference) || !db.imageAssets) return null;
    const record = await db.imageAssets.get(assetIdFromRef(reference));
    if (!record) return null;
    if (rendition === 'preview') {
      if (record.previewBlob) return record.previewBlob;
      if (record.width && record.height && Math.max(record.width, record.height) <= MAX_PREVIEW_EDGE) {
        if (record.originalBlob) return record.originalBlob;
        if (record.originalUrl) return toBlob(record.originalUrl);
      }
      return null;
    }
    if (record.originalBlob) return record.originalBlob;
    if (record.originalUrl) return toBlob(record.originalUrl);
    return null;
  }

  static async createObjectUrl(reference: string, rendition: WebImageRendition = 'preview'): Promise<string | null> {
    const blob = await this.getBlob(reference, rendition);
    return blob ? URL.createObjectURL(blob) : null;
  }

  static async getOriginalDataUrl(reference: string): Promise<string | null> {
    const assetReference = isWebImageAssetRef(reference) ? reference : await this.findReference(reference);
    if (!assetReference) return null;
    const blob = await this.getBlob(assetReference, 'original');
    if (!blob) return null;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('无法读取原图'));
      reader.onerror = () => reject(reader.error || new Error('无法读取原图'));
      reader.readAsDataURL(blob);
    });
  }

  static async resolveForProcessing(reference: string): Promise<{ url: string; release: () => void } | null> {
    const url = await this.createObjectUrl(reference, 'original');
    return url ? { url, release: () => URL.revokeObjectURL(url) } : null;
  }
}
