import { db } from '../db';
import { NativeBackendBridge } from './nativeBackendBridge';
import { WebImageAssetService, isWebImageAssetRef } from './webImageAssets';
import { PlaceholderGenerator } from './placeholderGenerator';

const hasInlineImageData = (data: any) => {
  if (!data) return false;
  const values = [
    data.resultImageUrl, data.originalImageUrl, data.inputImageUrl, data.annotationPreviewUrl, data.annotationMaskDataUrl,
    data.annotationSourceImageUrl, data.sourceImageUrl, data.sketchDataUrl,
    data.params?.sourceImageUrl,
    ...(data.params?.referenceImages || []).map((item: any) => item.imageUrl),
    ...(data.variations || []).map((item: any) => item.imageUrl),
    ...(data.batchImages || []).map((item: any) => item.imageUrl),
  ];
  return values.some((value) => typeof value === 'string' && value.startsWith('data:image/'));
};

/**
 * ImageCacheService
 * 负责画布中所有图片资产的高可用本地持久化与自愈，
 * 杜绝因外部临时 URL 过期、跨域或断网导致网页重启后图片显示不出来的问题。
 */
export class ImageCacheService {
  static hasInlineImageData = hasInlineImageData;
  private static memoryCache = new Map<string, string>();

  /**
   * 将图片缓存至 IndexedDB Blob 资产库，避免把大图内联到节点 JSON
   */
  static async cacheImage(key: string, urlOrDataUrl: string): Promise<string> {
    if (!urlOrDataUrl) return urlOrDataUrl;
    if (isWebImageAssetRef(urlOrDataUrl)) return urlOrDataUrl;
    if (urlOrDataUrl.startsWith('data:image/') || /^https?:\/\//i.test(urlOrDataUrl)) {
      try {
        const assetRef = await WebImageAssetService.store(urlOrDataUrl, key);
        const legacyRecord = await db.cachedImages?.get(key).catch(() => undefined);
        if (legacyRecord) await db.cachedImages.delete(key).catch(() => {});
        this.memoryCache.delete(key);
        this.memoryCache.delete(urlOrDataUrl);
        return assetRef;
      } catch (error) {
        console.warn('Image asset storage failed:', error);
        if (urlOrDataUrl.startsWith('data:image/')) throw error;
        return urlOrDataUrl;
      }
    }
    if (urlOrDataUrl.startsWith('/outputs/')) return urlOrDataUrl;

    return urlOrDataUrl;
  }

  static async persistNodeImages<T extends { id: string; data: any }>(node: T): Promise<T> {
    const data = node.data || {};
    const pendingSources = new Map<string, Promise<string>>();
    const persist = async (key: string, url?: string): Promise<string | undefined> => {
      if (!url) return url;
      let pending = pendingSources.get(url);
      if (!pending) {
        pending = this.cacheImage(key, url);
        pendingSources.set(url, pending);
      }
      return pending;
    };
    const [resultImageUrl, originalImageUrl, annotationMaskDataUrl, annotationSourceImageUrl, annotationPreviewUrl, sourceImageUrl, inputImageUrl, sketchDataUrl] = await Promise.all([
      persist(node.id, data.resultImageUrl),
      persist(node.id + '::original', data.originalImageUrl),
      persist(node.id + '::annotation-mask', data.annotationMaskDataUrl),
      persist(node.id + '::annotation-source', data.annotationSourceImageUrl),
      persist(node.id + '::annotation-preview', data.annotationPreviewUrl),
      persist(node.id + '::source-top-level', data.sourceImageUrl),
      persist(node.id + '::input', data.inputImageUrl),
      persist(node.id + '::sketch', data.sketchDataUrl),
    ]);
    const params = data.params ? { ...data.params } : data.params;
    if (params) {
      params.sourceImageUrl = await persist(node.id + '::source', params.sourceImageUrl);
      if (Array.isArray(params.referenceImages)) {
        params.referenceImages = await Promise.all(params.referenceImages.map(async (ref: any) => ({
          ...ref,
          imageUrl: await persist(node.id + '::ref::' + String(ref.id || ref.sourceNodeId || 'asset'), ref.imageUrl),
        })));
      }
    }
    const variations = Array.isArray(data.variations)
      ? await Promise.all(data.variations.map(async (variation: any, index: number) => ({
          ...variation,
          imageUrl: await persist(node.id + '::variation::' + String(variation.id || index), variation.imageUrl),
        })))
      : data.variations;
    const batchImages = Array.isArray(data.batchImages)
      ? await Promise.all(data.batchImages.map(async (item: any, index: number) => ({
          ...item,
          imageUrl: await persist(node.id + '::batch::' + String(item.id || index), item.imageUrl),
        })))
      : data.batchImages;
    return { ...node, data: { ...data, resultImageUrl, originalImageUrl, annotationMaskDataUrl, annotationSourceImageUrl, annotationPreviewUrl, sourceImageUrl, inputImageUrl, sketchDataUrl, params, variations, batchImages } };
  }

  static async pruneOutputBackedCaches(outputNodes: Array<{ id: string; data: any }>): Promise<void> {
    if (!db.cachedImages) return;
    const removals = new Set<string>();
    for (const node of outputNodes) {
      const data = node.data || {};
      if (!data.resultImageUrl?.startsWith('/outputs/')) continue;
      removals.add(node.id);
      (data.variations || []).forEach((variation: any, index: number) => {
        if (variation.imageUrl === data.resultImageUrl) {
          removals.add(node.id + '::variation::' + String(variation.id || index));
        }
      });
      (data.batchImages || []).forEach((item: any, index: number) => {
        if (typeof item.imageUrl === 'string' && item.imageUrl.startsWith('/outputs/')) {
          removals.add(node.id + '::batch::' + String(item.id || index));
        }
      });
    }

    await Promise.all([...removals].map(async (key) => {
      try {
        const record = await db.cachedImages.get(key);
        if (!record?.dataUrl?.startsWith('data:image/')) return;
        await db.cachedImages.delete(key);
        if (this.memoryCache.get(key) === record.dataUrl) this.memoryCache.delete(key);
        if (this.memoryCache.get(record.dataUrl) === record.dataUrl) this.memoryCache.delete(record.dataUrl);
      } catch {}
    }));
  }

  static async restoreProjectNodes<T extends Array<{ id: string; data: any }>>(nodes: T): Promise<T> {
    const restored = await Promise.all(nodes.map(async (node) => {
      const data = node.data || {};
      let localOutputUrl: string | null = null;
      const sourceVariations = Array.isArray(data.variations) ? data.variations : [];
      const activeVariationIndex = Number.isInteger(data.activeVariationIndex)
        ? data.activeVariationIndex
        : sourceVariations.length - 1;
      const activeVariationIsLatest = sourceVariations.length === 0 || activeVariationIndex === sourceVariations.length - 1;
      if (data.localPath && !data.hasCutout && activeVariationIsLatest && typeof data.resultImageUrl === 'string' && data.resultImageUrl) {
        if (data.resultImageUrl.startsWith('/outputs/')) {
          localOutputUrl = await NativeBackendBridge.resolveOutputUrl(data.localPath);
        } else {
          const cachedResult = await db.cachedImages.get(node.id).catch(() => undefined);
          const cachedDataUrlMatchesResult = cachedResult?.dataUrl?.startsWith('data:image/') &&
            (cachedResult.dataUrl === data.resultImageUrl || cachedResult.sourceUrl === data.resultImageUrl);
          const verificationDataUrl = data.resultImageUrl.startsWith('data:image/')
            ? data.resultImageUrl
            : cachedDataUrlMatchesResult ? cachedResult?.dataUrl : undefined;
          if (verificationDataUrl) {
            localOutputUrl = await NativeBackendBridge.resolveOutputUrl(data.localPath, verificationDataUrl);
          }
        }
      }
      const restore = async (key: string, current?: string) => {
        if (localOutputUrl && current === data.resultImageUrl) return localOutputUrl;
        if (!current || current.startsWith('/outputs/') || isWebImageAssetRef(current)) return current;
        if (current.startsWith('data:image/') || /^https?:\/\//i.test(current)) {
          try { return await this.cacheImage(key, current); }
          catch { return current; }
        }
        if (current.startsWith('data:image/')) return current;
        let keyed: string | null = null;
        if (current) {
          try {
            const record = await db.cachedImages.get(key);
            if (record?.dataUrl && (record.sourceUrl === current || record.dataUrl === current)) keyed = record.dataUrl;
          } catch {}
        }
        return keyed || (current ? await this.getCachedDataUrl(current) : null) || current;
      };
      const [resultImageUrl, originalImageUrl, annotationMaskDataUrl, annotationSourceImageUrl, annotationPreviewUrl, sourceImageUrl, inputImageUrl, sketchDataUrl] = await Promise.all([
        localOutputUrl || restore(node.id, data.resultImageUrl),
        restore(node.id + '::original', data.originalImageUrl),
        restore(node.id + '::annotation-mask', data.annotationMaskDataUrl),
        restore(node.id + '::annotation-source', data.annotationSourceImageUrl),
        restore(node.id + '::annotation-preview', data.annotationPreviewUrl),
        restore(node.id + '::source-top-level', data.sourceImageUrl),
        restore(node.id + '::input', data.inputImageUrl),
        restore(node.id + '::sketch', data.sketchDataUrl),
      ]);
      const params = data.params ? { ...data.params } : data.params;
      if (params) {
        params.sourceImageUrl = await restore(node.id + '::source', params.sourceImageUrl);
        if (Array.isArray(params.referenceImages)) {
          params.referenceImages = await Promise.all(params.referenceImages.map(async (ref: any) => ({
            ...ref,
            imageUrl: await restore(node.id + '::ref::' + String(ref.id || ref.sourceNodeId || 'asset'), ref.imageUrl),
          })));
        }
      }
      const variations = Array.isArray(data.variations)
        ? await Promise.all(data.variations.map(async (variation: any, index: number) => ({
            ...variation,
            imageUrl: localOutputUrl && variation.imageUrl === data.resultImageUrl
              ? localOutputUrl
              : await restore(node.id + '::variation::' + String(variation.id || index), variation.imageUrl),
          })))
        : data.variations;
      const batchImages = Array.isArray(data.batchImages)
        ? await Promise.all(data.batchImages.map(async (item: any, index: number) => ({
            ...item,
            imageUrl: localOutputUrl && item.imageUrl === data.resultImageUrl
              ? localOutputUrl
              : await restore(node.id + '::batch::' + String(item.id || index), item.imageUrl),
          })))
        : data.batchImages;
      return { ...node, data: { ...data, resultImageUrl, originalImageUrl, annotationMaskDataUrl, annotationSourceImageUrl, annotationPreviewUrl, sourceImageUrl, inputImageUrl, sketchDataUrl, params, variations, batchImages } };
    }));
    return restored as unknown as T;
  }

  static async materializeNodeImages<T extends Array<{ id: string; data: any }>>(nodes: T): Promise<T> {
    const materialize = async (url?: string) =>
      url && isWebImageAssetRef(url) ? (await WebImageAssetService.getOriginalDataUrl(url)) || url : url;
    const portable = await Promise.all(nodes.map(async (node) => {
      const data = node.data || {};
      const params = data.params ? { ...data.params } : data.params;
      if (params) {
        params.sourceImageUrl = await materialize(params.sourceImageUrl);
        if (Array.isArray(params.referenceImages)) {
          params.referenceImages = await Promise.all(params.referenceImages.map(async (item: any) => ({ ...item, imageUrl: await materialize(item.imageUrl) })));
        }
      }
      const variations = Array.isArray(data.variations)
        ? await Promise.all(data.variations.map(async (item: any) => ({ ...item, imageUrl: await materialize(item.imageUrl) })))
        : data.variations;
      const batchImages = Array.isArray(data.batchImages)
        ? await Promise.all(data.batchImages.map(async (item: any) => ({ ...item, imageUrl: await materialize(item.imageUrl) })))
        : data.batchImages;
      return {
        ...node,
        data: {
          ...data,
          resultImageUrl: await materialize(data.resultImageUrl),
          sourceImageUrl: await materialize(data.sourceImageUrl),
          inputImageUrl: await materialize(data.inputImageUrl),
          sketchDataUrl: await materialize(data.sketchDataUrl),
          originalImageUrl: await materialize(data.originalImageUrl),
          annotationMaskDataUrl: await materialize(data.annotationMaskDataUrl),
          annotationSourceImageUrl: await materialize(data.annotationSourceImageUrl),
          annotationPreviewUrl: await materialize(data.annotationPreviewUrl),
          params,
          variations,
          batchImages,
        },
      };
    }));
    return portable as unknown as T;
  }

  /**
   * 从缓存中获取图片的 Data URI
   */
  static async getCachedDataUrl(keyOrUrl: string): Promise<string | null> {
    if (!keyOrUrl) return null;
    if (isWebImageAssetRef(keyOrUrl)) return WebImageAssetService.getOriginalDataUrl(keyOrUrl);
    const webAsset = await WebImageAssetService.getOriginalDataUrl(keyOrUrl);
    if (webAsset) return webAsset;
    if (!db.cachedImages) return this.memoryCache.get(keyOrUrl) || null;
    // A Data URI already contains the asset; never query an IndexedDB index by
    // its potentially multi-megabyte value.
    if (keyOrUrl.startsWith('data:image/')) return keyOrUrl;

    if (this.memoryCache.has(keyOrUrl)) {
      return this.memoryCache.get(keyOrUrl)!;
    }

    try {
      // 1. 根据 key 查找
      let record = await db.cachedImages.get(keyOrUrl);
      if (record?.dataUrl) {
        this.memoryCache.set(keyOrUrl, record.dataUrl);
        return record.dataUrl;
      }

      // 2. Recover a remote asset by its original source URL.
      record = await db.cachedImages.where('sourceUrl').equals(keyOrUrl).first();
      if (record?.dataUrl) {
        this.memoryCache.set(keyOrUrl, record.dataUrl);
        return record.dataUrl;
      }
    } catch (e) {
      console.warn('getCachedDataUrl failed:', e);
    }

    return null;
  }

  /**
   * 优雅自愈：当图片加载失败时，自动从持久化缓存提取，或无缝降级为精美离线图，杜绝破图
   */
  static async recoverImage(
    failingUrl: string,
    prompt = 'AI 视觉作品',
    ratio: any = '16:9',
    format: any = 'png'
  ): Promise<string> {
    // 1. 尝试从本地 IndexedDB 恢复
    const cached = await this.getCachedDataUrl(failingUrl);
    if (cached) {
      return cached;
    }

    // 2. 无缝自愈为离线高质感矢量/动图
    const fallback = PlaceholderGenerator.getFallbackForFormat(format, prompt, ratio);
    
    // A placeholder is a temporary UI fallback, not the original asset. Do not
    // persist it under the broken URL or future retries would hide a recovered image.
    return fallback;
  }

}
