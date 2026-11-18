import { db } from '../db';
import { PlaceholderGenerator } from './placeholderGenerator';

/**
 * ImageCacheService
 * 负责画布中所有图片资产的高可用本地持久化与自愈，
 * 杜绝因外部临时 URL 过期、跨域或断网导致网页重启后图片显示不出来的问题。
 */
export class ImageCacheService {
  private static memoryCache = new Map<string, string>();

  /**
   * 将图片缓存至 IndexedDB，优先转为持久化 Base64 Data URI
   */
  static async cacheImage(key: string, urlOrDataUrl: string, mimeType = 'image/png'): Promise<string> {
    if (!urlOrDataUrl) return urlOrDataUrl;

    // Only cache renderable data locally. Keeping a remote URL in this map would make
    // a later recovery return the same broken URL instead of the persisted image.
    if (urlOrDataUrl.startsWith('data:image/')) {
      this.memoryCache.set(key, urlOrDataUrl);
      this.memoryCache.set(urlOrDataUrl, urlOrDataUrl);
    }

    try {
      // 若已经是 base64 data URI，直接持久化落库
      if (urlOrDataUrl.startsWith('data:image/')) {
        await db.cachedImages.put({
          id: key,
          dataUrl: urlOrDataUrl,
          mimeType,
          sourceUrl: undefined,
          createdAt: Date.now(),
        });
        return urlOrDataUrl;
      }

      // 若为 http/https 远程直链，在后台转换为 base64 存入 IndexedDB
      if (urlOrDataUrl.startsWith('http://') || urlOrDataUrl.startsWith('https://')) {
        // 先异步拉取并存入
        this.fetchAndStoreAsBase64(key, urlOrDataUrl, mimeType).catch(() => {});
      }
    } catch (e) {
      console.warn('ImageCacheService.cacheImage failed:', e);
    }

    return urlOrDataUrl;
  }

  /**
   * 从缓存中获取图片的 Data URI
   */
  static async getCachedDataUrl(keyOrUrl: string): Promise<string | null> {
    if (!keyOrUrl) return null;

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
      if (!record) record = await db.cachedImages.where('dataUrl').equals(keyOrUrl).first();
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
    
    // 写入缓存避免后续重复尝试失败
    this.memoryCache.set(failingUrl, fallback);
    try {
      await db.cachedImages.put({
        id: failingUrl,
        dataUrl: fallback,
        mimeType: 'image/svg+xml',
        sourceUrl: failingUrl,
        createdAt: Date.now(),
      });
    } catch {}

    return fallback;
  }

  /**
   * 辅助方法：拉取远程图片并转换为 Base64
   */
  private static async fetchAndStoreAsBase64(key: string, url: string, mimeType: string): Promise<string | null> {
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) return null;
      const blob = await resp.blob();

      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = reader.result as string;
          if (dataUrl && dataUrl.startsWith('data:image/')) {
            ImageCacheService.memoryCache.set(key, dataUrl);
            ImageCacheService.memoryCache.set(url, dataUrl);
            await db.cachedImages.put({
              id: key,
              dataUrl,
              mimeType: blob.type || mimeType,
              sourceUrl: url,
              createdAt: Date.now(),
            });
            resolve(dataUrl);
          } else {
            resolve(null);
          }
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
}
