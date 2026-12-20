import {
  ImageGenerationParams,
  ChatMessage,
  AspectRatio,
  ImageFormat,
  Quality,
  AgentExecutionMode,
  DesktopAgentType,
  DesktopAgentBridgeType,
  MessageUsage,
  AgentSkill,
  ImageResolution,
  ImageModelCapabilities,
  ChatToolCallRecord,
} from '../types';
import type { ResolvedMcpTool } from './mcpHost';
import { SAMPLE_ARTWORKS } from '../assets/presets';
import { ComfyUIService } from './comfyuiService';
import { SDWebUIService } from './sdWebUiService';
import { PlaceholderGenerator } from './placeholderGenerator';
import { ImageCacheService } from './imageCache';
import { ImageProcessor } from './imageProcessor';
import { WebImageAssetService, isWebImageAssetRef } from './webImageAssets';
import { NativeBackendBridge } from './nativeBackendBridge';
import { UsageCalculator } from './usageCalculator';
import { buildAgentSystemPrompt } from './agentSkills';
import {
  createAbortError,
  extractAnthropicContentParts,
  extractOpenAiDeltaParts,
  extractOpenAiMessageParts,
  extractThinkingFromText,
  isAbortError,
  mergeThinkingText,
} from './agentThinking';
import { providerContextWindow, providerReasoningEfforts } from './modelProviders';
import { dimensionsForResolution, knownImageModelCapabilities, parseAvailableImageModels } from './imageCapabilities';

export interface GenerateImageResponse {
  imageUrl: string;
  revisedPrompt?: string;
  isSimulation?: boolean;
  effectiveRatio: AspectRatio;
  effectiveQuality: Quality;
  effectiveFormat: ImageFormat;
  effectiveResolution?: ImageResolution;
  format: ImageFormat;
  promptOverrides?: {
    ratio?: AspectRatio;
    quality?: Quality;
    format?: ImageFormat;
    resolution?: ImageResolution;
  };
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  status?: number;
  message: string;
  modelFound?: boolean;
  details?: any;
}

export interface EffectiveParameters {
  effectiveRatio: AspectRatio;
  effectiveQuality: Quality;
  effectiveFormat: ImageFormat;
  effectiveResolution?: ImageResolution;
  promptOverrides: {
    ratio?: AspectRatio;
    quality?: Quality;
    format?: ImageFormat;
    resolution?: ImageResolution;
  };
}

export class AIService {
  /**
   * Safely formats and normalizes SVG strings, fixing missing namespaces,
   * stripping markdown code fences, and encoding to compliant Base64 Data URI.
   */
  static normalizeSvgToDataUri(rawSvg: string): string {
    let clean = (rawSvg || '').trim();

    // Strip markdown code fences if wrapped
    const codeMatch = clean.match(/```(?:xml|svg)?\s*([\s\S]*?)```/i);
    if (codeMatch) {
      clean = codeMatch[1].trim();
    }

    // Extract genuine <svg> ... </svg> content
    const svgTagMatch = clean.match(/<svg[\s\S]*?<\/svg>/i);
    if (svgTagMatch) {
      clean = svgTagMatch[0];
    }

    // Ensure mandatory xmlns="http://www.w3.org/2000/svg"
    if (!clean.includes('xmlns=')) {
      clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    // Ensure valid viewBox or dimensions so img tag can properly calculate geometry
    if (!clean.includes('viewBox=') && !clean.includes('width=')) {
      clean = clean.replace(/<svg\b/i, '<svg viewBox="0 0 512 512"');
    }

    // Encode to rock-solid Base64 Data URI
    let base64 = '';
    if (typeof Buffer !== 'undefined') {
      base64 = Buffer.from(clean, 'utf-8').toString('base64');
    } else if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
      base64 = window.btoa(unescape(encodeURIComponent(clean)));
    } else {
      return `data:image/svg+xml;utf8,${encodeURIComponent(clean)}`;
    }

    return `data:image/svg+xml;base64,${base64}`;
  }

  /**
   * Universal Image Payload Normalizer
   * Intelligently detects and normalizes:
   * 1. Remote HTTP/HTTPS image URLs (returns as-is)
   * 2. Already formatted data: URIs (normalizes MIME)
   * 3. Raw SVG XML texts or Markdown-wrapped SVGs
   * 4. Raw Base64 payloads (via magic bytes inspection)
   * Ensures 100% stability across PNG, JPG/JPEG, WebP, GIF, and SVG formats.
   */
  static normalizeImagePayload(
    rawPayload: string,
    targetFormat: ImageFormat = 'png',
    responseMimeType?: string
  ): { imageUrl: string; format: ImageFormat } {
    const raw = (rawPayload || '').trim();
    if (!raw) {
      throw new Error('Image payload is empty');
    }

    // 1. Remote HTTP / HTTPS URL
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      let fmt: ImageFormat = targetFormat;
      if (/\.gif(\?.*)?$/i.test(raw)) fmt = 'gif';
      else if (/\.svg(\?.*)?$/i.test(raw)) fmt = 'svg';
      else if (/\.webp(\?.*)?$/i.test(raw)) fmt = 'webp';
      else if (/\.(jpg|jpeg)(\?.*)?$/i.test(raw)) fmt = 'jpeg';
      else if (/\.png(\?.*)?$/i.test(raw)) fmt = 'png';
      else { const extension = raw.match(/\.([a-z0-9]{2,12})(?:[?#].*)?$/i)?.[1]?.toLowerCase(); const mimeFormat = responseMimeType?.split('/').pop()?.split(';')[0]?.toLowerCase(); if (extension && extension !== 'com') fmt = extension; else if (mimeFormat && mimeFormat !== 'application/octet-stream') fmt = mimeFormat as ImageFormat; }
      return { imageUrl: raw, format: fmt };
    }

    // 2. Already Data URI
    if (raw.startsWith('data:')) {
      // Normalize SVG data URI if it's missing +xml
      if (raw.startsWith('data:image/svg;')) {
        const corrected = raw.replace('data:image/svg;', 'data:image/svg+xml;');
        return { imageUrl: corrected, format: 'svg' };
      }
      if (raw.startsWith('data:image/jpg;')) {
        const corrected = raw.replace('data:image/jpg;', 'data:image/jpeg;');
        return { imageUrl: corrected, format: 'jpeg' };
      }
      let fmt: ImageFormat = targetFormat;
      if (/^data:image\/([a-z0-9.+-]+)/i.test(raw)) fmt = raw.match(/^data:image\/([a-z0-9.+-]+)/i)?.[1]?.replace('jpg', 'jpeg') as ImageFormat || targetFormat;
      if (raw.startsWith('data:image/gif')) fmt = 'gif';
      else if (raw.startsWith('data:image/svg')) fmt = 'svg';
      else if (raw.startsWith('data:image/webp')) fmt = 'webp';
      else if (raw.startsWith('data:image/jpeg') || raw.startsWith('data:image/jpg')) fmt = 'jpeg';
      else if (raw.startsWith('data:image/png')) fmt = 'png';
      return { imageUrl: raw, format: fmt };
    }

    // 3. Raw SVG XML Text or Markdown-wrapped SVG
    if (raw.includes('<svg') || raw.includes('```xml') || raw.includes('```svg')) {
      return {
        imageUrl: this.normalizeSvgToDataUri(raw),
        format: 'svg',
      };
    }

    // 4. Base64 encoded SVG check (e.g. starts with PHN2Zw which is '<svg' in base64)
    if (raw.startsWith('PHN2Zw') || raw.startsWith('PD94b')) {
      try {
        const decoded = typeof Buffer !== 'undefined'
          ? Buffer.from(raw, 'base64').toString('utf-8')
          : atob(raw);
        if (decoded.includes('<svg')) {
          return {
            imageUrl: this.normalizeSvgToDataUri(decoded),
            format: 'svg',
          };
        }
      } catch {
        // Fall through to standard Base64 handling
      }
    }

    // 5. Raw Base64 magic bytes detection
    let mimeType = 'image/png';
    let detectedFormat: ImageFormat = targetFormat;

    if (raw.startsWith('R0lGOD')) {
      mimeType = 'image/gif';
      detectedFormat = 'gif';
    } else if (raw.startsWith('iVBORw')) {
      mimeType = 'image/png';
      detectedFormat = 'png';
    } else if (raw.startsWith('/9j/')) {
      mimeType = 'image/jpeg';
      detectedFormat = 'jpeg';
    } else if (raw.startsWith('UklGR')) {
      mimeType = 'image/webp';
      detectedFormat = 'webp';
    } else {
      const mimeMap: Record<string, string> = {
        png: 'image/png',
        webp: 'image/webp',
        jpeg: 'image/jpeg',
        jpg: 'image/jpeg',
        gif: 'image/gif',
        svg: 'image/svg+xml',
      };
      mimeType = mimeMap[targetFormat] || `image/${targetFormat}`;
      detectedFormat = targetFormat;
    }

    return {
      imageUrl: `data:${mimeType};base64,${raw}`,
      format: detectedFormat,
    };
  }

  static normalizeBaseUrl(value?: string): string {
    const raw = (value || 'https://api.openai.com/v1').trim();
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw;
    let parsed: URL;
    try { parsed = new URL(withProtocol); } catch { throw new Error('Base URL 格式无效，请使用 http(s)://主机[:端口][/v1]'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('Base URL 仅支持 HTTP/HTTPS 主机、端口与路径，不要填写账号、查询参数或片段');
    }
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return parsed.origin + pathname;
  }

  private static async readUpstreamError(response: Response): Promise<string> {
    const text = await response.text().catch(() => '');
    if (!text) return '';
    try {
      const parsed = JSON.parse(text);
      const message = parsed?.error?.message || parsed?.message || parsed?.error || '';
      if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 240);
    } catch {}
    return text.replace(/\s+/g, ' ').trim().slice(0, 240);
  }

  private static formatEndpointFailure(prefix: string, response: Response, upstreamDetail: string): string {
    if (/\bCERT_REVOKED\b|certificate (?:has been )?revoked/i.test(upstreamDetail)) {
      return '上游 TLS 证书已吊销（CERT_REVOKED）。请服务商修复/更换证书或提供有效的 HTTPS 域名；应用不会绕过证书校验。';
    }
    const status = 'HTTP ' + response.status + (response.statusText ? ' ' + response.statusText : '');
    const detail = upstreamDetail && !upstreamDetail.includes(status) ? ' · ' + upstreamDetail : '';
    return prefix + ': ' + status + detail;
  }

  private static formatProxyAllowlistError(baseUrl: string, message: string): string {
    if (!/target host|allow.?list/i.test(message)) return message;
    let host = '自定义服务域名';
    try { host = new URL(baseUrl).hostname || host; } catch {}
    return `公网 Web 代理未放行 API 域名 ${host}。请在站点部署环境的 AI_PROXY_ALLOWED_HOSTS 中加入该主机名（逗号分隔）并重新部署。白名单按主机名匹配，不限制端口；网页不能自行放宽服务器代理。`;
  }

  private static desktopNetRequestSeq = 0;

  /**
   * Resilient fetcher that automatically routes remote API requests through local Vite
   * proxy middleware in browser mode to completely bypass CORS preflight restrictions.
   */
  static async robustFetch(targetUrl: string, init?: RequestInit): Promise<Response> {
    const isTestEnv =
      (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') ||
      (typeof import.meta !== 'undefined' && (import.meta as any).env?.MODE === 'test');

    const isBrowser = !isTestEnv && typeof window !== 'undefined' && typeof window.document !== 'undefined';
    const isExternal = /^https?:\/\//i.test(targetUrl);
    const isSameOrigin = isBrowser && window?.location?.origin && targetUrl.startsWith(window.location.origin);

    if (isBrowser && isExternal && !isSameOrigin) {
      const desktopNetFetch = (window as any)?.desktopNetFetch as
        | ((payload: { requestId?: string; url: string; method: string; headers: Record<string, string>; body?: Uint8Array; timeoutMs?: number }) => Promise<{ status: number; statusText: string; headers: [string, string][]; body: Uint8Array }>)
        | undefined;
      const desktopNetAbort = (window as any)?.desktopNetAbort as ((requestId: string) => Promise<boolean>) | undefined;
      if (typeof desktopNetFetch === 'function') {
        try {
          if (init?.signal?.aborted) {
            throw init.signal.reason || new DOMException('The operation was aborted', 'AbortError');
          }
          const requestId = `net-${++this.desktopNetRequestSeq}-${Date.now()}`;
          const method = (init?.method || 'GET').toUpperCase();
          const headerMap: Record<string, string> = {};
          let bodyBytes: Uint8Array | undefined;
          if (init?.body != null && !['GET', 'HEAD'].includes(method)) {
            const serialized = new Request(targetUrl, {
              method,
              headers: init.headers,
              body: init.body,
            });
            serialized.headers.forEach((value, key) => { headerMap[key] = value; });
            bodyBytes = new Uint8Array(await serialized.arrayBuffer());
          } else {
            new Headers(init?.headers).forEach((value, key) => { headerMap[key] = value; });
          }
          if (init?.signal?.aborted) {
            throw init.signal.reason || new DOMException('The operation was aborted', 'AbortError');
          }
          const desktopNetFetchStream = (window as any)?.desktopNetFetchStream as
            | ((payload: { requestId?: string; url: string; method: string; headers: Record<string, string>; body?: Uint8Array; timeoutMs?: number }) => Promise<{ requestId: string; status: number; statusText: string; headers: [string, string][] }>)
            | undefined;
          const onDesktopNetStreamEvent = (window as any)?.onDesktopNetStreamEvent as
            | ((listener: (payload: { requestId: string; type: 'chunk' | 'end' | 'error'; chunk?: Uint8Array; name?: string; message?: string }) => void) => () => void)
            | undefined;
          const wantsStream = new Headers(init?.headers).get('accept')?.toLowerCase().includes('text/event-stream') ?? false;
          if (wantsStream && typeof desktopNetFetchStream === 'function' && typeof onDesktopNetStreamEvent === 'function') {
            let unsubscribe: (() => void) | undefined;
            const streamChunks: Array<{ type: 'chunk' | 'end' | 'error'; chunk?: Uint8Array; name?: string; message?: string }> = [];
            let streamClosed = false;
            let notifyStreamWaiter: (() => void) | null = null;
            const wakeWaiter = () => {
              const fn = notifyStreamWaiter;
              notifyStreamWaiter = null;
              fn?.();
            };
            unsubscribe = onDesktopNetStreamEvent((evt) => {
              if (!evt || evt.requestId !== requestId) return;
              streamChunks.push(evt);
              if (evt.type === 'end' || evt.type === 'error') streamClosed = true;
              wakeWaiter();
            });
            try {
              const meta = await new Promise<{ requestId: string; status: number; statusText: string; headers: [string, string][] }>((resolve, reject) => {
                const onAbortPre = () => {
                  if (typeof desktopNetAbort === 'function') {
                    void desktopNetAbort(requestId).catch(() => {});
                  }
                  reject(init?.signal?.reason || createAbortError());
                };
                init?.signal?.addEventListener('abort', onAbortPre, { once: true });
                desktopNetFetchStream({ requestId, url: targetUrl, method, headers: headerMap, body: bodyBytes }).then(
                  (val) => { init?.signal?.removeEventListener('abort', onAbortPre); resolve(val); },
                  (err) => { init?.signal?.removeEventListener('abort', onAbortPre); reject(err); }
                );
              });

              const readable = new ReadableStream<Uint8Array>({
                async pull(controller) {
                  while (streamChunks.length === 0 && !streamClosed) {
                    if (init?.signal?.aborted) {
                      if (typeof desktopNetAbort === 'function') void desktopNetAbort(requestId).catch(() => {});
                      unsubscribe?.();
                      controller.error(init.signal.reason || createAbortError());
                      return;
                    }
                    await new Promise<void>((resolve) => {
                      notifyStreamWaiter = resolve;
                      const onAbortDuringPull = () => {
                        init?.signal?.removeEventListener('abort', onAbortDuringPull);
                        if (typeof desktopNetAbort === 'function') void desktopNetAbort(requestId).catch(() => {});
                        resolve();
                      };
                      init?.signal?.addEventListener('abort', onAbortDuringPull, { once: true });
                    });
                  }
                  while (streamChunks.length > 0) {
                    const evt = streamChunks.shift()!;
                    if (evt.type === 'chunk' && evt.chunk) {
                      controller.enqueue(new Uint8Array(evt.chunk));
                      return;
                    }
                    if (evt.type === 'error') {
                      unsubscribe?.();
                      const err = evt.name === 'AbortError'
                        ? createAbortError(evt.message || '已终止思考')
                        : new Error(evt.message || 'Stream error');
                      controller.error(err);
                      return;
                    }
                    if (evt.type === 'end') {
                      unsubscribe?.();
                      controller.close();
                      return;
                    }
                  }
                  if (streamClosed) {
                    unsubscribe?.();
                    controller.close();
                  }
                },
                cancel() {
                  streamClosed = true;
                  unsubscribe?.();
                  if (typeof desktopNetAbort === 'function') void desktopNetAbort(requestId).catch(() => {});
                  wakeWaiter();
                },
              });
              const nullBody = [101, 204, 205, 304].includes(meta.status);
              return new Response(nullBody ? null : readable, {
                status: meta.status,
                statusText: meta.statusText,
                headers: meta.headers,
              });
            } catch (streamInitError: any) {
              unsubscribe?.();
              if (init?.signal?.aborted || streamInitError?.name === 'AbortError') throw streamInitError;
              console.warn('Desktop netFetchStream failed, falling back to /api/proxy:', streamInitError);
            }
          }
          const ipcPromise = desktopNetFetch({ requestId, url: targetUrl, method, headers: headerMap, body: bodyBytes });
          const result = init?.signal
            ? await new Promise<Awaited<typeof ipcPromise>>((resolve, reject) => {
                const onAbort = () => {
                  if (typeof desktopNetAbort === 'function') {
                    void desktopNetAbort(requestId).catch(() => {});
                  }
                  reject(init.signal?.reason || new DOMException('The operation was aborted', 'AbortError'));
                };
                init.signal!.addEventListener('abort', onAbort, { once: true });
                ipcPromise.then(
                  (val) => { init.signal?.removeEventListener('abort', onAbort); resolve(val); },
                  (err) => { init.signal?.removeEventListener('abort', onAbort); reject(err); }
                );
              })
            : await ipcPromise;
          const nullBody = [101, 204, 205, 304].includes(result.status);
          return new Response(nullBody ? null : new Uint8Array(result.body), {
            status: result.status,
            statusText: result.statusText,
            headers: result.headers,
          });
        } catch (ipcError: any) {
          if (init?.signal?.aborted || ipcError?.name === 'AbortError') throw ipcError;
          console.warn('Desktop netFetch failed, falling back to /api/proxy:', ipcError);
        }
      }

      try {
        const headers = new Headers(init?.headers);
        headers.set('x-target-url', targetUrl);

        let proxyResp = await fetch('/api/proxy', {
          ...init,
          headers,
        });
        if (proxyResp.status === 502 && !init?.signal?.aborted) {
          proxyResp = await fetch('/api/proxy', {
            ...init,
            headers,
          });
        }
        if (proxyResp.status === 404) {
          return fetch(targetUrl, init);
        }
        return proxyResp;
      } catch (error) {
        if (init?.signal?.aborted) throw error;
        return fetch(targetUrl, init);
      }
    }

    return fetch(targetUrl, init);
  }

  static async imageUrlToBlob(imageUrl: string, signal?: AbortSignal): Promise<Blob> {
    if (signal?.aborted) throw new DOMException('The operation was aborted', 'AbortError');
    if (isWebImageAssetRef(imageUrl)) {
      const blob = await WebImageAssetService.getBlob(imageUrl, 'original');
      if (!blob) throw new Error('找不到参考图原图');
      return blob;
    }
    const cached = await ImageCacheService.getCachedDataUrl(imageUrl);
    const targetUrl = cached || imageUrl;
    const response = /^https?:\/\//i.test(targetUrl)
      ? await this.robustFetch(targetUrl, { signal })
      : await fetch(targetUrl, { signal });
    if (!response.ok) throw new Error(`无法读取标注源图 (HTTP ${response.status})`);
    return response.blob();
  }

  private static async normalizeEditBlob(
    blob: Blob,
    options?: { maxEdge?: number; jpegQuality?: number; forceCompress?: boolean }
  ): Promise<{ blob: Blob; ext: string }> {
    const mime = (blob.type || '').toLowerCase();
    const isStandardRaster = mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/webp' || mime === 'image/png';
    const maxEdge = options?.maxEdge ?? 2048;
    const needsCompression = Boolean(options?.forceCompress) || blob.size > 2.5 * 1024 * 1024;
    if (!needsCompression && isStandardRaster) {
      if (mime === 'image/jpeg' || mime === 'image/jpg') return { blob, ext: 'jpg' };
      if (mime === 'image/webp') return { blob, ext: 'webp' };
      return { blob, ext: 'png' };
    }
    if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        const longest = Math.max(bitmap.width, bitmap.height);
        const scale = longest > maxEdge ? maxEdge / longest : 1;
        const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
        const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
          bitmap.close();
          let hasAlpha = false;
          if (mime === 'image/png' || mime === 'image/webp' || !mime) {
            try {
              const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight).data;
              for (let i = 3; i < imgData.length; i += 16) {
                if (imgData[i] < 250) {
                  hasAlpha = true;
                  break;
                }
              }
            } catch {
              hasAlpha = mime === 'image/png';
            }
          }
          const targetMime = hasAlpha ? 'image/png' : (needsCompression ? 'image/jpeg' : 'image/png');
          const targetExt = targetMime === 'image/jpeg' ? 'jpg' : 'png';
          const quality = targetMime === 'image/jpeg' ? (options?.jpegQuality ?? 0.9) : undefined;
          const converted = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), targetMime, quality));
          if (converted && (!isStandardRaster || scale < 1 || converted.size < blob.size)) {
            return { blob: converted, ext: targetExt };
          }
        } else {
          bitmap.close();
        }
      } catch {
        // Fall back to explicit image/png wrapper when decoding fails or runs in jsdom.
      }
    }
    if (mime === 'image/jpeg' || mime === 'image/jpg') return { blob, ext: 'jpg' };
    if (mime === 'image/webp') return { blob, ext: 'webp' };
    if (mime === 'image/png') return { blob, ext: 'png' };
    return { blob: blob.type ? blob : new Blob([blob], { type: 'image/png' }), ext: 'png' };
  }

  private static async alignMaskedEditPair(
    sourceBlob: Blob,
    maskBlob: Blob,
    maxEdge = 2048
  ): Promise<{ sourcePart: { blob: Blob; ext: string }; maskBlob: Blob }> {
    if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
      return { sourcePart: await this.normalizeEditBlob(sourceBlob), maskBlob };
    }
    let sourceBitmap: ImageBitmap | null = null;
    let maskBitmap: ImageBitmap | null = null;
    try {
      [sourceBitmap, maskBitmap] = await Promise.all([
        createImageBitmap(sourceBlob),
        createImageBitmap(maskBlob),
      ]);
      const longest = Math.max(sourceBitmap.width, sourceBitmap.height);
      const scale = longest > maxEdge ? maxEdge / longest : 1;
      const targetWidth = Math.max(1, Math.round(sourceBitmap.width * scale));
      const targetHeight = Math.max(1, Math.round(sourceBitmap.height * scale));

      let alignedSource = sourceBlob;
      const isPng = (sourceBlob.type || '').toLowerCase() === 'image/png';
      if (!isPng || scale < 1) {
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = targetWidth;
        srcCanvas.height = targetHeight;
        const srcCtx = srcCanvas.getContext('2d');
        if (srcCtx) {
          srcCtx.drawImage(sourceBitmap, 0, 0, targetWidth, targetHeight);
          const pngBlob = await new Promise<Blob | null>((resolve) => srcCanvas.toBlob((b) => resolve(b), 'image/png'));
          if (pngBlob) alignedSource = pngBlob;
        }
      }

      let alignedMask = maskBlob;
      if (maskBitmap.width !== targetWidth || maskBitmap.height !== targetHeight) {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = targetWidth;
        maskCanvas.height = targetHeight;
        const maskCtx = maskCanvas.getContext('2d');
        if (maskCtx) {
          maskCtx.drawImage(maskBitmap, 0, 0, targetWidth, targetHeight);
          const resizedMask = await new Promise<Blob | null>((resolve) => maskCanvas.toBlob((b) => resolve(b), 'image/png'));
          if (resizedMask) alignedMask = resizedMask;
        }
      }

      return {
        sourcePart: {
          blob: alignedSource.type ? alignedSource : new Blob([alignedSource], { type: 'image/png' }),
          ext: 'png',
        },
        maskBlob: alignedMask,
      };
    } catch {
      return { sourcePart: await this.normalizeEditBlob(sourceBlob), maskBlob };
    } finally {
      sourceBitmap?.close();
      maskBitmap?.close();
    }
  }

  private static async createOpaqueInpaintMask(maskDataUrl: string, signal?: AbortSignal): Promise<Blob> {
    if (typeof document === 'undefined') throw new Error('当前环境无法创建图像蒙版');
    const sourceBlob = isWebImageAssetRef(maskDataUrl) ? await WebImageAssetService.getBlob(maskDataUrl, 'original') : null;
    if (isWebImageAssetRef(maskDataUrl) && !sourceBlob) throw new Error('找不到区域标注蒙版');
    let responseBlob: Blob;
    if (sourceBlob) {
      responseBlob = sourceBlob;
    } else {
      const response = await fetch(maskDataUrl, { signal });
      if (!response.ok) throw new Error('无法读取区域标注蒙版');
      responseBlob = await response.blob();
    }
    const bitmap = await createImageBitmap(responseBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法处理区域标注蒙版');
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const selected = pixels.data[index + 3] > 0 && pixels.data[index] + pixels.data[index + 1] + pixels.data[index + 2] > 384;
      pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 255;
      pixels.data[index + 3] = selected ? 0 : 255;
    }
    context.putImageData(pixels, 0, 0);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('蒙版编码失败')), 'image/png'));
  }

  /**
   * Detects explicit aspect ratio mentions in user prompt text (highest priority).
   */
  static detectPromptRatio(prompt: string): AspectRatio | null {
    if (!prompt) return null;
    const lower = prompt.toLowerCase();

    if (/(\b3[:/]4\b|3比4|三比四|--ar\s*3[:/]4)/.test(lower)) return '3:4';
    if (/(\b4[:/]3\b|4比3|四比三|--ar\s*4[:/]3)/.test(lower)) return '4:3';
    if (/(\b16[:/]9\b|16比9|十六比九|--ar\s*16[:/]9)/.test(lower)) return '16:9';
    if (/(\b9[:/]16\b|9比16|九比十六|--ar\s*9[:/]16)/.test(lower)) return '9:16';
    if (/(\b21[:/]9\b|21比9|二十一比九|--ar\s*21[:/]9)/.test(lower)) return '21:9';
    if (/(\b3[:/]2\b|3比2|三比二|--ar\s*3[:/]2)/.test(lower)) return '3:2';
    if (/(\b2[:/]3\b|2比3|二比三|--ar\s*2[:/]3)/.test(lower)) return '2:3';
    if (/(\b1[:/]1\b|1比1|一比一|方形构图|正方形|--ar\s*1[:/]1)/.test(lower)) return '1:1';

    return null;
  }

  /**
   * Detects image quality keywords in user prompt text (highest priority).
   */
  static detectPromptQuality(prompt: string): Quality | null {
    if (!prompt) return null;
    const lower = prompt.toLowerCase();

    // Low quality / draft / sketch
    if (/(低质量|低画质|草稿|速写|草图|低显存|粗糙|粗模|\blow quality\b|\bdraft\b|\brough sketch\b|\blow[- ]?res\b)/i.test(lower)) {
      return 'low';
    }

    // Standard quality
    if (/(标准质量|标准画质|标清|普通质量|普通画质|\bstandard quality\b|\bstandard[- ]?res\b)/i.test(lower)) {
      return 'standard';
    }

    // High quality / HD / Masterpiece
    if (/(高质量|超清|高清|极清|高画质|精细画质|极致细节|杰作|大师作|\bhd\b|\bultra[- ]?hd\b|\bhigh[- ]?quality\b|\bmasterpiece\b|\bbest[- ]?quality\b|\bhigh[- ]?res\b)/i.test(lower)) {
      return 'high';
    }

    return null;
  }

  /**
   * Detects output image format in user prompt text (highest priority).
   */
  static detectPromptResolution(prompt: string): ImageResolution | null {
    if (!prompt) return null;
    const lower = prompt.toLowerCase();
    if (/\b4k\b|4k分辨率|4096/.test(lower)) return '4K';
    if (/\b2k\b|2k分辨率|2048/.test(lower)) return '2K';
    if (/\b1k\b|1k分辨率|1024/.test(lower)) return '1K';
    return null;
  }

  /** Detects the requested image output format. */
  static detectPromptFormat(prompt: string): ImageFormat | null {
    if (!prompt) return null;
    const lower = prompt.toLowerCase();

    if (/(\bgif\b|动图|动态图|gif格式|动画gif)/i.test(lower)) {
      return 'gif';
    }
    if (/(\bsvg\b|矢量图|矢量格式|svg格式|矢量svg|\bvector\b)/i.test(lower)) {
      return 'svg';
    }
    if (/(\bwebp\b|webp格式)/i.test(lower)) {
      return 'webp';
    }
    if (/(\b(jpg|jpeg)\b|jpg格式|jpeg格式)/i.test(lower)) {
      return 'jpeg';
    }
    if (/(\bpng\b|png格式|透明底png|无损png|png图片)/i.test(lower)) {
      return 'png';
    }

    return null;
  }

  /**
   * Returns supported image output formats and recommended default format
   * based on the selected model name or capabilities.
   * Dynamically adapts options:
   * - GPT-Image 2.6 / GPT-Image models -> ['png', 'webp', 'jpeg', 'svg', 'gif']
   * - Vector / SVG models (recraft-v3, vector-*, etc.) -> ['svg', 'png', 'webp', 'gif']
   * - FLUX models (flux-schnell, flux-dev, etc.) -> ['webp', 'png', 'jpeg']
   * - OpenAI DALL-E models (dall-e-3, etc.) -> ['png', 'webp', 'jpeg']
   * - SD / SDXL / ComfyUI models -> ['png', 'jpeg', 'webp']
   */
  static getSupportedFormatsForModel(modelName?: string, providerCapabilities?: ImageModelCapabilities): {
    formats: ImageFormat[];
    defaultFormat: ImageFormat;
    description: string;
    capabilities?: ImageModelCapabilities;
  } {
    if (providerCapabilities?.formats?.length) {
      const formats = providerCapabilities.formats;
      return { formats, defaultFormat: formats.includes('png') ? 'png' : formats[0], description: '由模型服务能力元数据检测', capabilities: providerCapabilities };
    }
    const known = knownImageModelCapabilities(modelName || '');
    if (known?.formats?.length) {
      return { formats: known.formats, defaultFormat: known.formats.includes('png') ? 'png' : known.formats[0], description: '按已识别模型能力配置', capabilities: known };
    }
    const name = (modelName || '').toLowerCase();
    if (/recraft|vector|svg|icon/.test(name)) return { formats: ['svg', 'png', 'webp'], defaultFormat: 'svg', description: '模型系列建议值；以服务元数据为准' };
    if (/flux/.test(name)) return { formats: ['webp', 'png', 'jpeg'], defaultFormat: 'webp', description: '模型系列建议值；以服务元数据为准' };
    if (/dall-e|dalle/.test(name)) return { formats: ['png'], defaultFormat: 'png', description: '模型系列建议值；以服务元数据为准' };
    if (/stable-diffusion|sdxl|sd-|comfyui/.test(name)) return { formats: ['png', 'jpeg', 'webp'], defaultFormat: 'png', description: '模型系列建议值；以服务元数据为准' };
    return { formats: [], defaultFormat: 'png', description: '服务没有公布格式能力；AUTO 保留模型默认输出' };
  }

  /**
   * Resolves effective aspect ratio: prompt keywords take absolute precedence over UI setting.
   * If UI setting is 'auto' and no ratio in prompt, defaults to '1:1'.
   */
  static resolveEffectiveAspectRatio(prompt: string, fallbackRatio: AspectRatio = 'auto'): AspectRatio {
    const detected = this.detectPromptRatio(prompt);
    if (detected) return detected;
    if (fallbackRatio === 'auto') return '1:1';
    return fallbackRatio;
  }

  /**
   * Resolves effective quality: prompt keywords take precedence over UI setting.
   */
  static resolveEffectiveQuality(prompt: string, fallbackQuality: Quality = 'high'): Quality {
    const detected = this.detectPromptQuality(prompt);
    if (detected) return detected;
    return fallbackQuality;
  }

  /**
   * Resolves effective format: prompt keywords take precedence over UI setting.
   */
  static resolveEffectiveFormat(prompt: string, fallbackFormat: ImageFormat = 'png'): ImageFormat {
    const detected = this.detectPromptFormat(prompt);
    if (detected) return detected;
    return fallbackFormat;
  }

  /**
   * Comprehensive resolver: Prompt is Primary (主), Parameter settings are Secondary (辅).
   * Also verifies format compatibility against the selected model's supported formats.
   */
  static resolveEffectiveParameters(params: {
    prompt: string;
    aspectRatio?: AspectRatio;
    quality?: Quality;
    outputFormat?: ImageFormat;
    resolution?: ImageResolution;
    model?: string;
    modelCapabilities?: ImageModelCapabilities;
    isOutpaint?: boolean;
  }): EffectiveParameters {
    const prompt = params.prompt || '';
    const promptRatio = params.isOutpaint ? null : this.detectPromptRatio(prompt);
    const promptQuality = this.detectPromptQuality(prompt);
    const promptFormat = params.isOutpaint ? null : this.detectPromptFormat(prompt);
    const promptResolution = params.isOutpaint ? null : this.detectPromptResolution(prompt);

    const fallbackRatio = params.aspectRatio || 'auto';
    const effectiveRatio = promptRatio || (fallbackRatio === 'auto' ? '1:1' : fallbackRatio);
    const resolutionCapabilities = params.modelCapabilities || knownImageModelCapabilities(params.model || '');
    const requestedQuality = promptQuality || params.quality || 'high';
    const normalizedQuality = requestedQuality === 'standard' && resolutionCapabilities?.qualities?.includes('medium') ? 'medium' : requestedQuality;
    const effectiveQuality = resolutionCapabilities?.qualities?.length && !resolutionCapabilities.qualities.includes(normalizedQuality)
      ? resolutionCapabilities.qualities.includes('high') ? 'high' : resolutionCapabilities.qualities[0]
      : normalizedQuality;
    const requestedResolution = promptResolution || params.resolution || '1K';
    const declaredResolutions: ImageResolution[] | undefined = resolutionCapabilities?.resolutions?.length ? resolutionCapabilities.resolutions : resolutionCapabilities ? ['1K'] : undefined;
    const effectiveResolution = declaredResolutions && !declaredResolutions.includes(requestedResolution)
      ? declaredResolutions[0]
      : requestedResolution;

    const formatCapabilities = params.modelCapabilities || knownImageModelCapabilities(params.model || '');
    let effectiveFormat: ImageFormat = promptFormat || (params.outputFormat && params.outputFormat !== 'auto' ? params.outputFormat : formatCapabilities?.formats?.includes('png') ? 'png' : formatCapabilities?.formats?.[0] || 'png');
    if (formatCapabilities?.formats?.length && !formatCapabilities.formats.includes(effectiveFormat)) {
      effectiveFormat = formatCapabilities.formats.includes('png') ? 'png' : formatCapabilities.formats[0];
    } else if (!formatCapabilities?.formats?.length && !params.outputFormat) {
      effectiveFormat = 'png';
    }

    const promptOverrides: EffectiveParameters['promptOverrides'] = {};
    if (promptRatio) promptOverrides.ratio = promptRatio;
    if (promptQuality && (!resolutionCapabilities?.qualities?.length || resolutionCapabilities.qualities.includes(promptQuality))) promptOverrides.quality = promptQuality;
    if (promptFormat && (!formatCapabilities?.formats?.length || formatCapabilities.formats.includes(promptFormat))) promptOverrides.format = effectiveFormat;
    if (promptResolution && (!declaredResolutions || declaredResolutions.includes(promptResolution))) promptOverrides.resolution = promptResolution;

    return {
      effectiveRatio,
      effectiveQuality,
      effectiveFormat: params.isOutpaint ? 'png' : effectiveFormat,
      effectiveResolution,
      promptOverrides,
    };
  }

  /**
   * Generates or evolves an image based on prompt and parameters.
   * All parameters (aspect ratio, quality, format) adhere to Prompt Primary > Setting Secondary.
   */
  static async generateImage(
    params: ImageGenerationParams,
    config: {
      apiKey?: string;
      baseUrl?: string;
      engineMode?: 'cloud' | 'local';
      localEngineType?: 'comfyui' | 'sd-webui';
      localEndpoint?: string;
      comfyuiCheckpoint?: string;
      comfyuiSteps?: number;
      comfyuiCfg?: number;
      comfyuiSampler?: string;
      comfyuiScheduler?: string;
      modelCapabilities?: ImageModelCapabilities;
      signal?: AbortSignal;
    } = {},
    onProgress?: (progress: number, statusText: string) => void,
    signal?: AbortSignal
  ): Promise<GenerateImageResponse> {
    signal = signal || config.signal;
    const { prompt, model } = params;
    const apiKey = config.apiKey?.trim();
    const effectiveEngineMode = params.engineMode || config.engineMode || 'cloud';
    const localEngineType = config.localEngineType || 'comfyui';
    const isLocalEngine = effectiveEngineMode === 'local';
    const localComfy = isLocalEngine && localEngineType === 'comfyui';
    const localSDWebUI = isLocalEngine && localEngineType === 'sd-webui';
    let outpaint: Awaited<ReturnType<typeof ImageProcessor.prepareOutpaint>> | undefined;
    if (params.isOutpaint) {
      if (!params.sourceImageUrl) throw new Error('扩图需要接入原图。');
      if (!isLocalEngine && !apiKey) throw new Error('请先在模型管理中启用支持图片编辑的生图模型。');
      onProgress?.(20, '正在按方向和像素准备扩图蒙版…');
      outpaint = await ImageProcessor.prepareOutpaint(params.sourceImageUrl, params, isLocalEngine ? 8 : 1, signal);
      params = {
        ...params,
        sourceImageUrl: outpaint.sourceImageUrl,
        maskDataUrl: outpaint.maskDataUrl,
        referenceImages: [],
        denoisingStrength: 1,
      };
    }
    const { sourceImageUrl } = params;
    const outpaintPrompt = outpaint
      ? prompt + '\nExtend the image seamlessly into the masked border. Preserve the unmasked composition and do not change the framing.'
      : prompt;

    // Resolve all parameters with prompt taking absolute priority over UI settings
    const {
      effectiveRatio,
      effectiveQuality,
      effectiveFormat,
      effectiveResolution,
      promptOverrides,
    } = this.resolveEffectiveParameters({ ...params, modelCapabilities: config.modelCapabilities });

    // Route to local ComfyUI engine if configured or requested on node
    if (localComfy) {
      try {
        const comfyRes = await ComfyUIService.execute(
          {
            ...params,
            prompt: outpaintPrompt,
            aspectRatio: effectiveRatio,
            resolution: effectiveResolution,
            outputFormat: effectiveFormat,
            quality: effectiveQuality,
          },
          {
            endpoint: config.localEndpoint || 'http://127.0.0.1:8188',
            checkpoint: params.comfyuiCheckpoint || config.comfyuiCheckpoint,
            steps: params.comfyuiSteps || config.comfyuiSteps,
            cfg: params.comfyuiCfg || config.comfyuiCfg,
            sampler: params.comfyuiSampler || config.comfyuiSampler,
            scheduler: params.comfyuiScheduler || config.comfyuiScheduler,
            signal: signal || config.signal,
          },
          onProgress
        );

        return {
          imageUrl: outpaint ? await ImageProcessor.finishOutpaint(comfyRes.imageUrl, outpaint, signal) : comfyRes.imageUrl,
          revisedPrompt: comfyRes.simulated
            ? '[ComfyUI 仿真测试结果] 本地服务未在线，使用本地 SVG 测试图验证画布流程。'
            : `[ComfyUI 本地算力] 步数: ${params.comfyuiSteps || config.comfyuiSteps || 20}, 采样器: ${params.comfyuiSampler || config.comfyuiSampler || 'euler'}, 构图: ${effectiveRatio}. ${prompt}`,
          isSimulation: Boolean(comfyRes.simulated),
          effectiveRatio,
          effectiveQuality,
          effectiveFormat: comfyRes.format as ImageFormat,
          effectiveResolution,
          format: comfyRes.format as ImageFormat,
          promptOverrides,
        };
      } catch (err: any) {
        console.warn('ComfyUI execution failed, falling back:', err);
        throw err;
      }
    }

    if (localSDWebUI) {
      const localResult = await SDWebUIService.execute(
        {
          ...params,
          prompt: outpaintPrompt,
          aspectRatio: effectiveRatio,
          resolution: effectiveResolution,
          outputFormat: effectiveFormat,
          quality: effectiveQuality,
        },
        {
          endpoint: config.localEndpoint || 'http://127.0.0.1:7860',
          checkpoint: params.comfyuiCheckpoint || config.comfyuiCheckpoint,
          steps: params.comfyuiSteps || config.comfyuiSteps,
          cfg: params.comfyuiCfg || config.comfyuiCfg,
          sampler: params.comfyuiSampler || config.comfyuiSampler,
          signal,
        },
        onProgress
      );
      return {
        imageUrl: outpaint ? await ImageProcessor.finishOutpaint(localResult.imageUrl, outpaint, signal) : localResult.imageUrl,
        revisedPrompt: `[SD-WebUI 本地算力] 步数: ${params.comfyuiSteps || config.comfyuiSteps || 20}, 采样器: ${params.comfyuiSampler || config.comfyuiSampler || 'Euler'}, 构图: ${effectiveRatio}. ${prompt}`,
        effectiveRatio,
        effectiveQuality,
        effectiveFormat: 'png',
        effectiveResolution: localResult.effectiveResolution,
        format: 'png',
        promptOverrides,
        isSimulation: localResult.simulated,
      };
    }

    if (isLocalEngine && !localComfy) {
      throw new Error(`不支持的本地生图引擎: ${localEngineType}`);
    }

    // If API Key is configured, make real API call
    const baseUrl = this.normalizeBaseUrl(config.baseUrl);
    if (apiKey) {
      try {
        onProgress?.(20, '正在连接 GPT-Image / 模型服务...');

        // 4K previously stopped at this 1024/1792px map; use the selected tier instead.
        const requestedResolution = effectiveResolution || params.resolution || '1K';
        const isDallEModel = /dall-e|dalle/i.test(model || '');
        const isGptImageModel = /gpt-image/i.test(model || '');
        const isClassicGptImage = /^gpt-image-1(?:\.5|-mini)?$/i.test((model || '').toLowerCase().replace(/^openai\//, ''));
        const isMaskedEdit = Boolean(params.maskDataUrl && sourceImageUrl);
        const orderedInputImages = (params.referenceImages?.length
          ? params.referenceImages.map((reference, index) => ({ reference, index })).sort((left, right) => (left.reference.order ?? left.index + 1) - (right.reference.order ?? right.index + 1)).map(({ reference }) => reference.imageUrl)
          : sourceImageUrl ? [sourceImageUrl] : []
        ).filter((url): url is string => typeof url === 'string' && url.trim().length > 0);
        const shouldUseImageEdit = isMaskedEdit || orderedInputImages.length > 0;
        const promptRatio = params.isOutpaint ? null : this.detectPromptRatio(prompt);
        const isAutoRatioRequest = !outpaint && !promptRatio && (!params.aspectRatio || params.aspectRatio === 'auto');
        const dimensions = dimensionsForResolution(effectiveRatio, requestedResolution);
        const size = outpaint
          ? `${outpaint.geometry.width}x${outpaint.geometry.height}`
          : isDallEModel
          ? effectiveRatio === '16:9' || effectiveRatio === '21:9' || effectiveRatio === '3:2' ? '1792x1024' : effectiveRatio === '9:16' || effectiveRatio === '3:4' || effectiveRatio === '2:3' ? '1024x1792' : '1024x1024'
          : isAutoRatioRequest && (isGptImageModel || shouldUseImageEdit)
          ? 'auto'
          : isClassicGptImage
          ? (effectiveRatio === '16:9' || effectiveRatio === '21:9' || effectiveRatio === '4:3' || effectiveRatio === '3:2'
            ? '1536x1024'
            : effectiveRatio === '9:16' || effectiveRatio === '3:4' || effectiveRatio === '2:3'
            ? '1024x1536'
            : '1024x1024')
          : `${dimensions.width}x${dimensions.height}`;

        onProgress?.(50, `模型渲染中 (格式: ${effectiveFormat.toUpperCase()}, 画质: ${effectiveQuality})...`);

        const capabilityQualities = config.modelCapabilities || knownImageModelCapabilities(model || '');
        const supportsQualityParam = isGptImageModel || isDallEModel || Boolean(capabilityQualities?.qualities?.length);
        const qualityParam = !supportsQualityParam
          ? undefined
          : isGptImageModel
          ? (effectiveQuality === 'standard' ? 'medium' : effectiveQuality === 'auto' ? undefined : effectiveQuality)
          : isDallEModel
          ? (effectiveQuality === 'high' || effectiveQuality === 'xhigh' || effectiveQuality === 'max' ? 'hd' : effectiveQuality === 'auto' ? undefined : 'standard')
          : effectiveQuality === 'auto' ? undefined : effectiveQuality;

        const promptForApi = outpaintPrompt;

        if (signal?.aborted) throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
        const requestBody: Record<string, any> = {
          model: model || 'dall-e-3',
          prompt: promptForApi,
          n: 1,
          size: size,
          ...(qualityParam ? { quality: qualityParam } : {}),
          ...(isDallEModel ? { response_format: 'url' } : {}),
        };

        // Pass format to API model if format is specified
        const formatCapabilities = config.modelCapabilities || knownImageModelCapabilities(model || '');
        const explicitFormat = !outpaint && (params.outputFormat !== 'auto' || Boolean(this.detectPromptFormat(prompt)));
        if (explicitFormat && formatCapabilities?.formats?.includes(effectiveFormat)) {
          if (!formatCapabilities.parameters?.length || formatCapabilities.parameters.includes('output_format')) requestBody.output_format = effectiveFormat;
          if (formatCapabilities.parameters?.includes('format')) requestBody.format = effectiveFormat;
        }

        // Support gateways like SiliconFlow / SD WebUI / FLUX that require `image_size`
        if (!baseUrl.toLowerCase().includes('api.openai.com') && (baseUrl.toLowerCase().includes('siliconflow') || (model || '').includes('/') || config.modelCapabilities?.parameters?.includes('image_size'))) requestBody.image_size = size;
        if (!baseUrl.toLowerCase().includes('api.openai.com') && config.modelCapabilities?.parameters?.includes('resolution')) requestBody.resolution = requestedResolution;
        const resolutionCapability = config.modelCapabilities || knownImageModelCapabilities(model || '');
        if (resolutionCapability?.resolutionParameter && resolutionCapability.resolutions?.includes(requestedResolution)) {
          requestBody[resolutionCapability.resolutionParameter] = resolutionCapability.resolutionValues?.[requestedResolution] || requestedResolution;
        } else if (resolutionCapability?.parameters?.includes('resolution') && resolutionCapability.resolutions?.includes(requestedResolution)) {
          requestBody.resolution = resolutionCapability.resolutionValues?.[requestedResolution] || requestedResolution;
        }

        const reserved = new Set(['model', 'prompt']);
        if (outpaint) ['size', 'image_size', 'resolution', 'image', 'mask'].forEach((key) => reserved.add(key));
        for (const [key, value] of Object.entries(params.providerOptions || {})) {
          if (!reserved.has(key) && /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key)) requestBody[key] = value;
        }

        const capabilityParameters = config.modelCapabilities?.parameters || [];
        const normalizedImageModel = (model || '').toLowerCase().replace(/^openai\//, '');
        const isSingleImageLegacyModel = /^dall-e-[23]$/i.test(normalizedImageModel);
        const providerDeclaresMultiImage =
          config.modelCapabilities?.source === 'provider' &&
          capabilityParameters.some((parameter) => ['input_images', 'images', 'image[]'].includes(parameter));
        const supportsMultipleEditImages = providerDeclaresMultiImage || !isSingleImageLegacyModel;
        if (orderedInputImages.length > 1 && !supportsMultipleEditImages) {
          throw new Error('当前云端模型（DALL-E）不支持多图参考编辑，请更换支持多图参考的模型或切换到本地 ComfyUI。');
        }
        let requestUrl = `${baseUrl}/images/generations`;
        let requestInit: RequestInit;
        type MultiImageField = 'image[]' | 'image' | 'images[]' | 'images' | 'input_images[]';
        let rebuildEditInit: ((sizeOverride?: string, multiFieldOverride?: MultiImageField, opts?: { includeQuality?: boolean; includeFormat?: boolean; includeMask?: boolean; promptOverride?: string }) => RequestInit) | undefined;
        let recompressEditParts: (() => Promise<void>) | undefined;
        let switchToVisualAnnotatedFallback: (() => Promise<string>) | undefined;
        const currentMultiImageField: MultiImageField =
          capabilityParameters.includes('input_images')
            ? 'input_images[]'
            : capabilityParameters.includes('images') && !capabilityParameters.includes('image[]')
            ? 'images[]'
            : 'image[]';
        const multiFieldCandidates: MultiImageField[] = Array.from(
          new Set<MultiImageField>([currentMultiImageField, 'image', 'images[]', 'images', 'input_images[]'])
        );
        let multiSourceCount = 0;
        if (shouldUseImageEdit) {
          onProgress?.(35, isMaskedEdit ? '正在准备原图与标注蒙版...' : `正在准备 ${orderedInputImages.length} 张参考图...`);
          const [rawBlobs, rawMaskBlob] = await Promise.all([
            Promise.all(orderedInputImages.map((imageUrl) => this.imageUrlToBlob(imageUrl, signal))),
            isMaskedEdit ? this.createOpaqueInpaintMask(params.maskDataUrl!, signal) : Promise.resolve(null),
          ]);
          let activeMaskBlob = rawMaskBlob;
          let activeSourceParts: Array<{ blob: Blob; ext: string }>;
          if (isMaskedEdit && activeMaskBlob && rawBlobs.length === 1) {
            const aligned = await this.alignMaskedEditPair(rawBlobs[0], activeMaskBlob, 2048);
            activeSourceParts = [aligned.sourcePart];
            activeMaskBlob = aligned.maskBlob;
          } else {
            const totalRawBytes = rawBlobs.reduce((sum, item) => sum + (item?.size || 0), 0);
            const multiMaxEdge = rawBlobs.length >= 3 ? 1536 : 2048;
            const forceMultiCompress = rawBlobs.length > 1 && totalRawBytes > 5 * 1024 * 1024;
            activeSourceParts = await Promise.all(
              rawBlobs.map((blob) =>
                this.normalizeEditBlob(
                  blob,
                  rawBlobs.length > 1
                    ? { maxEdge: multiMaxEdge, jpegQuality: 0.9, forceCompress: forceMultiCompress || blob.size > 1.5 * 1024 * 1024 }
                    : undefined
                )
              )
            );
          }
          multiSourceCount = activeSourceParts.length;
          recompressEditParts = async () => {
            if (isMaskedEdit && activeMaskBlob && activeSourceParts.length === 1) {
              const aligned = await this.alignMaskedEditPair(activeSourceParts[0].blob, activeMaskBlob, 1024);
              activeSourceParts = [aligned.sourcePart];
              activeMaskBlob = aligned.maskBlob;
              return;
            }
            activeSourceParts = await Promise.all(
              activeSourceParts.map((part) => this.normalizeEditBlob(part.blob, { maxEdge: 1024, jpegQuality: 0.82, forceCompress: true }))
            );
          };
          switchToVisualAnnotatedFallback = async () => {
            if (params.annotationPreviewUrl) {
              try {
                const previewBlob = await this.imageUrlToBlob(params.annotationPreviewUrl, signal);
                const normalizedPreview = await this.normalizeEditBlob(previewBlob);
                activeSourceParts = [normalizedPreview];
                return `Edit only the highlighted annotated region in the image while preserving everything else unchanged: ${promptForApi}`;
              } catch {
                // Fall back to original source without mask if preview cannot be loaded
              }
            }
            return promptForApi;
          };
          rebuildEditInit = (
            sizeOverride?: string,
            multiFieldOverride?: MultiImageField,
            opts?: { includeQuality?: boolean; includeFormat?: boolean; includeMask?: boolean; promptOverride?: string }
          ) => {
            const formData = new FormData();
            const activeMultiField = multiFieldOverride || currentMultiImageField;
            if (activeSourceParts.length === 1) {
              formData.append('image', activeSourceParts[0].blob, `canvas-reference-1.${activeSourceParts[0].ext}`);
            } else {
              activeSourceParts.forEach((part, index) => formData.append(activeMultiField, part.blob, `canvas-reference-${index + 1}.${part.ext}`));
            }
            if (activeMaskBlob && opts?.includeMask !== false) formData.append('mask', activeMaskBlob, 'canvas-mask.png');
            formData.append('model', model || 'dall-e-3');
            formData.append('prompt', opts?.promptOverride || promptForApi);
            formData.append('n', '1');
            formData.append('size', sizeOverride || size);
            if (qualityParam && opts?.includeQuality !== false) formData.append('quality', qualityParam);
            if (isDallEModel) formData.append('response_format', 'url');
            if (explicitFormat && opts?.includeFormat !== false && formatCapabilities?.formats?.includes(effectiveFormat)) {
              if (!formatCapabilities.parameters?.length || formatCapabilities.parameters.includes('output_format')) formData.append('output_format', effectiveFormat);
              if (formatCapabilities.parameters?.includes('format')) formData.append('format', effectiveFormat);
            }
            if (!outpaint && resolutionCapability?.resolutionParameter && resolutionCapability.resolutions?.includes(requestedResolution)) formData.append(resolutionCapability.resolutionParameter, resolutionCapability.resolutionValues?.[requestedResolution] || requestedResolution);
            for (const [key, value] of Object.entries(params.providerOptions || {})) {
              if (!reserved.has(key) && /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key)) { formData.delete(key); formData.append(key, typeof value === 'string' ? value : JSON.stringify(value)); }
            }
            return { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: formData, signal };
          };
          requestUrl = `${baseUrl}/images/edits`;
          requestInit = rebuildEditInit();
        } else {
          requestInit = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify(requestBody),
            signal,
          };
        }
        let response = await this.robustFetch(requestUrl, requestInit);
        if ((response.status === 502 || response.status === 503 || response.status === 504) && !signal?.aborted) {
          response = await this.robustFetch(requestUrl, rebuildEditInit ? rebuildEditInit() : requestInit);
        }
        let lastEditErrorDetail = '';
        if (shouldUseImageEdit && rebuildEditInit) {
          let activeSize = size;
          let fieldIdx = 0;
          let includeQuality = true;
          let includeFormat = true;
          let includeMask = true;
          let activePromptOverride: string | undefined = undefined;
          let compressedFor413 = false;
          let triedRevokedImageFieldFallback = false;
          for (
            let attempt = 0;
            attempt < 8 && (
              response.status === 400 ||
              response.status === 413 ||
              response.status === 422 ||
              response.status === 500 ||
              (response.status === 502 && (multiSourceCount > 1 || isMaskedEdit))
            );
            attempt++
          ) {
            const detail = typeof response.clone === 'function' ? await this.readUpstreamError(response.clone()) : await this.readUpstreamError(response);
            lastEditErrorDetail = detail;
            const isFatalPolicyOrQuota = /billing|hard limit|quota|insufficient|balance|unauthorized|api[_ ]key|forbidden|moderation|safety|rate[_ ]limit|model.*not found/i.test(detail);
            if (isFatalPolicyOrQuota) break;
            if (response.status === 502) {
              if (/temporarily unavailable|service unavailable/i.test(detail)) break;
              const isCertRevoked = /\bCERT_REVOKED\b|certificate (?:has been )?revoked/i.test(detail);
              if (isCertRevoked) {
                const repeatedImageIdx = multiFieldCandidates.indexOf('image');
                if (multiSourceCount > 1 && !triedRevokedImageFieldFallback && repeatedImageIdx > fieldIdx) {
                  triedRevokedImageFieldFallback = true;
                  fieldIdx = repeatedImageIdx;
                  response = await this.robustFetch(
                    requestUrl,
                    rebuildEditInit(activeSize, multiFieldCandidates[fieldIdx], { includeQuality, includeFormat, includeMask, promptOverride: activePromptOverride })
                  );
                  continue;
                }
                break;
              }
            }
            let changed = false;
            if (response.status === 413 && !compressedFor413 && recompressEditParts) {
              compressedFor413 = true;
              await recompressEditParts();
              changed = true;
            } else if (activeSize !== 'auto' && (/\b(size|dimensions?|resolution|aspect)\b|尺寸|分辨率|supported values.*(?:auto|\d{3,4}x\d{3,4})/i.test(detail) || detail.includes(activeSize))) {
              activeSize = 'auto';
              changed = true;
            } else if (includeFormat && /\b(output_format|format)\b/i.test(detail)) {
              includeFormat = false;
              changed = true;
            } else if (includeQuality && /\bquality\b/i.test(detail)) {
              includeQuality = false;
              changed = true;
            } else if (
              isMaskedEdit &&
              includeMask &&
              !outpaint &&
              (/\bmask\b|inpaint|alpha/i.test(detail) || response.status === 500 || response.status === 502 || response.status === 400 || response.status === 422)
            ) {
              includeMask = false;
              if (switchToVisualAnnotatedFallback) {
                activePromptOverride = await switchToVisualAnnotatedFallback();
              }
              changed = true;
            } else if (
              multiSourceCount > 1 &&
              fieldIdx + 1 < multiFieldCandidates.length &&
              (response.status === 400 || response.status === 422 || response.status === 500 || response.status === 502 || /(?:image|images|input_images|file|multipart|field|parameter|unexpected|unknown|missing|required|invalid)/i.test(detail))
            ) {
              fieldIdx += 1;
              changed = true;
            }
            if (!changed) break;
            response = await this.robustFetch(
              requestUrl,
              rebuildEditInit(activeSize, multiFieldCandidates[fieldIdx], { includeQuality, includeFormat, includeMask, promptOverride: activePromptOverride })
            );
          }
        }

        if (!response.ok) {
          const rawErr = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
          let errData: any = {};
          if (rawErr) {
            try { errData = JSON.parse(rawErr); } catch {}
          } else if (typeof response.json === 'function') {
            errData = await response.json().catch(() => ({}));
          }
          const errorMsg =
            errData?.error?.message ||
            errData?.message ||
            (rawErr ? rawErr.replace(/\s+/g, ' ').trim().slice(0, 240) : '') ||
            lastEditErrorDetail ||
            `API 请求错误: HTTP ${response.status} ${response.statusText}`;
          const formattedError = this.formatProxyAllowlistError(baseUrl, errorMsg);
          const isRevokedCertificate = /\bCERT_REVOKED\b|certificate (?:has been )?revoked/i.test(formattedError);
          const endpointFailure = response.status >= 500 && isRevokedCertificate
            ? this.formatEndpointFailure('生图端点异常', response, formattedError)
            : formattedError;
          if (shouldUseImageEdit && response.status >= 500 && response.status < 600) {
            const referenceCount = orderedInputImages.length;
            throw new Error(
              `参考图编辑请求失败：目标端点 /images/edits 返回 HTTP ${response.status}。` +
              `请求包含 ${referenceCount} 张参考图，模型为 [${model || '未指定'}]。` +
              `此端点与无参考生图使用的 /images/generations 分开；请检查中转服务对此模型的图像编辑支持与上游状态。` +
              `上游错误：${endpointFailure}`
            );
          }
          throw new Error(endpointFailure);
        }

        onProgress?.(85, `正在转换与封装输出格式 (${effectiveFormat.toUpperCase()})...`);
        const data = await response.json();
        
        // Multi-vendor payload extraction (OpenAI, SiliconFlow, SD WebUI, OneAPI, NewAPI, etc.)
        let rawImageUrl = '';
        let revisedPrompt: string | undefined = undefined;
        let responseMimeType: string | undefined;

        if (data.data && Array.isArray(data.data) && data.data.length > 0) {
          const item = data.data[0];
          rawImageUrl = item.url || item.b64_json || item.image || item.base64 || '';
          revisedPrompt = item.revised_prompt;
          responseMimeType = item.mime_type || item.content_type || data.mime_type;
        } else if (data.images && Array.isArray(data.images) && data.images.length > 0) {
          const item = data.images[0];
          rawImageUrl = typeof item === 'string' ? item : (item.url || item.b64_json || item.image || item.base64 || '');
          revisedPrompt = item?.revised_prompt;
          responseMimeType = item?.mime_type || item?.content_type || data.mime_type;
        } else if (data.output && Array.isArray(data.output) && data.output.length > 0) {
          rawImageUrl = typeof data.output[0] === 'string' ? data.output[0] : (data.output[0]?.url || data.output[0]?.image || data.output[0]?.b64_json || '');
          responseMimeType = typeof data.output[0] === 'object' ? data.output[0]?.mime_type || data.output[0]?.content_type : data.mime_type;
        } else if (typeof data.url === 'string') {
          rawImageUrl = data.url;
        } else if (typeof data.b64_json === 'string') {
          rawImageUrl = data.b64_json;
        } else if (typeof data.image === 'string') {
          rawImageUrl = data.image;
        } else if (typeof data.base64 === 'string') {
          rawImageUrl = data.base64;
        }

        if (!rawImageUrl) {
          throw new Error(
            `API 响应中未找到图片数据: ${JSON.stringify(data).slice(0, 160)}`
          );
        }

        // Standardize output payload across SVG, GIF, WebP, JPG, and PNG
        const { imageUrl: finalImageUrl, format: detectedFormat } = this.normalizeImagePayload(
          rawImageUrl,
          effectiveFormat,
          responseMimeType
        );

        onProgress?.(100, '生成完成');
        return {
          imageUrl: outpaint ? await ImageProcessor.finishOutpaint(finalImageUrl, outpaint, signal) : finalImageUrl,
          revisedPrompt,
          effectiveRatio,
          effectiveQuality,
          effectiveFormat: outpaint ? 'png' : detectedFormat,
          effectiveResolution,
          format: outpaint ? 'png' : detectedFormat,
          promptOverrides,
        };
      } catch (err: any) {
        console.warn('Real API call failed:', err);
        throw err;
      }
    }

    // High fidelity simulation mode (No key configured)
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason || new DOMException('The operation was aborted', 'AbortError')); return; }
      let progress = 10;
      let timer: ReturnType<typeof setInterval> | undefined;
      let finishTimer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        if (timer) clearInterval(timer);
        if (finishTimer) clearTimeout(finishTimer);
        signal?.removeEventListener('abort', abort);
      };
      const abort = () => { cleanup(); reject(signal?.reason || new DOMException('The operation was aborted', 'AbortError')); };
      signal?.addEventListener('abort', abort, { once: true });
      const isMultiRef = Boolean(params.referenceImages && params.referenceImages.length > 1);
      const initialText = isMultiRef
        ? `[多源条件融合] 解析 ${params.referenceImages!.length} 路输入条件 (构图: ${effectiveRatio}, 画质: ${effectiveQuality})...`
        : `解析提示词 (构图比例: ${effectiveRatio}, 画质: ${effectiveQuality}, 格式: ${effectiveFormat.toUpperCase()})...`;

      onProgress?.(progress, initialText);

      timer = setInterval(() => {
        progress += Math.floor(Math.random() * 20) + 15;
        if (progress < 90) {
          const stepText = isMultiRef
            ? `[多源条件融合] 潜空间特征交织融合中 (进度: ${progress}%)...`
            : `扩散采样第 ${Math.round(progress / 3)} 步 (质量: ${effectiveQuality})...`;
          onProgress?.(progress, stepText);
        } else {
          if (timer) clearInterval(timer);
          onProgress?.(95, `生成 ${effectiveFormat.toUpperCase()} 图像流与元数据...`);
          finishTimer = setTimeout(() => {
            onProgress?.(100, isMultiRef ? '多源融合渲染完成' : '渲染完成');
            
            let generatedUrl = '';
            if (effectiveFormat === 'gif') {
              generatedUrl = PlaceholderGenerator.createAnimatedGif(prompt, effectiveRatio);
            } else if (effectiveFormat === 'svg') {
              generatedUrl = PlaceholderGenerator.createSvg(prompt, effectiveRatio);
            } else {
              const matched = SAMPLE_ARTWORKS.find((a) => a.ratio === effectiveRatio) ||
                SAMPLE_ARTWORKS[Math.floor(Math.random() * SAMPLE_ARTWORKS.length)];
              generatedUrl = matched?.url || PlaceholderGenerator.createSvg(prompt, effectiveRatio);
            }

            cleanup();
            resolve({
              imageUrl: generatedUrl,
              revisedPrompt: `Rendered with ${effectiveRatio} aspect ratio, ${effectiveQuality} quality, format: ${effectiveFormat.toUpperCase()}.${isMultiRef ? ` Blended from ${params.referenceImages!.length} references.` : ''} Detailed: ${prompt}.`,
              effectiveRatio,
              effectiveQuality,
              effectiveFormat,
              format: effectiveFormat,
              promptOverrides,
            });
          }, 400);
        }
      }, 350);
    });
  }

  /**
   * Sidecar Agent Chat Completion (Supports Multimodal Image Analysis, Multi-Protocol: OpenAI & Anthropic Claude)
   */
  static formatMcpToolResultText(rawResult: any): { text: string; isError: boolean } {
    if (!rawResult || typeof rawResult !== 'object') {
      return { text: String(rawResult ?? ''), isError: false };
    }
    const isError = Boolean(rawResult.isError);
    if (Array.isArray(rawResult.content)) {
      const parts = rawResult.content.map((item: any) => {
        if (!item || typeof item !== 'object') return String(item ?? '');
        if (item.type === 'text') return String(item.text ?? '');
        if (item.type === 'image') return `[image ${item.mimeType || ''}]`;
        return JSON.stringify(item);
      });
      return { text: parts.join('\n').trim() || JSON.stringify(rawResult), isError };
    }
    return { text: typeof rawResult === 'string' ? rawResult : JSON.stringify(rawResult), isError };
  }

  private static async executeMcpToolCall(
    toolLookup: Map<string, ResolvedMcpTool>,
    executedToolCalls: ChatToolCallRecord[],
    callId: string,
    fnName: string,
    rawArguments: unknown
  ): Promise<{ resultText: string; isError: boolean }> {
    const target = toolLookup.get(fnName);
    let parsedArgs: Record<string, unknown> = {};
    if (typeof rawArguments === 'string') {
      try {
        parsedArgs = rawArguments.trim() ? JSON.parse(rawArguments) : {};
      } catch {
        parsedArgs = { _raw: rawArguments };
      }
    } else if (rawArguments && typeof rawArguments === 'object') {
      parsedArgs = rawArguments as Record<string, unknown>;
    }
    if (!target) {
      const msg = `未知 MCP 工具: ${fnName}`;
      executedToolCalls.push({
        id: callId,
        serverId: 'unknown',
        serverName: '未知服务',
        toolName: fnName,
        arguments: parsedArgs,
        result: msg,
        isError: true,
        durationMs: 0,
      });
      return { resultText: msg, isError: true };
    }
    const startedAt = Date.now();
    try {
      const rawRes = await NativeBackendBridge.callMcpTool(target.serverId, target.toolName, parsedArgs);
      const formatted = this.formatMcpToolResultText(rawRes);
      executedToolCalls.push({
        id: callId,
        serverId: target.serverId,
        serverName: target.serverName,
        toolName: target.toolName,
        arguments: parsedArgs,
        result: formatted.text,
        isError: formatted.isError,
        durationMs: Date.now() - startedAt,
      });
      return { resultText: formatted.text, isError: formatted.isError };
    } catch (err: any) {
      const errText = err?.message || 'MCP 工具执行失败';
      executedToolCalls.push({
        id: callId,
        serverId: target.serverId,
        serverName: target.serverName,
        toolName: target.toolName,
        arguments: parsedArgs,
        result: errText,
        isError: true,
        durationMs: Date.now() - startedAt,
      });
      return { resultText: errText, isError: true };
    }
  }

  private static parseSseLines(
    rawText: string,
    onEvent: (eventName: string, data: string) => void
  ): void {
    let eventName = 'message';
    let dataLines: string[] = [];
    const flush = () => {
      if (dataLines.length > 0) {
        onEvent(eventName, dataLines.join('\n'));
        dataLines = [];
      }
      eventName = 'message';
    };
    for (const rawLine of rawText.split(/\r?\n/)) {
      if (rawLine === '') {
        flush();
        continue;
      }
      if (rawLine.startsWith('event:')) {
        if (dataLines.length > 0) flush();
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith('data:')) {
        const piece = rawLine.slice(5).trimStart();
        if (dataLines.length > 0) {
          const prevJoined = dataLines.join('\n').trim();
          if (prevJoined === '[DONE]' || (prevJoined.startsWith('{') && prevJoined.endsWith('}'))) {
            flush();
          }
        }
        dataLines.push(piece);
      }
    }
    flush();
  }

  private static async consumeSseStream(
    response: Response,
    signal: AbortSignal | undefined,
    onEvent: (eventName: string, data: string) => void
  ): Promise<void> {
    if (!response.body || typeof response.body.getReader !== 'function') {
      const raw = typeof response.text === 'function' ? await response.text() : '';
      this.parseSseLines(raw, onEvent);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let eventName = 'message';
    let dataLines: string[] = [];
    const onAbort = () => {
      void reader.cancel().catch(() => {});
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const flushEvent = () => {
      if (dataLines.length > 0) {
        onEvent(eventName, dataLines.join('\n'));
        dataLines = [];
      }
      eventName = 'message';
    };

    const processLine = (rawLine: string) => {
      if (rawLine === '') {
        flushEvent();
        return;
      }
      if (rawLine.startsWith('event:')) {
        if (dataLines.length > 0) flushEvent();
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith('data:')) {
        const piece = rawLine.slice(5).trimStart();
        if (dataLines.length > 0) {
          const prevJoined = dataLines.join('\n').trim();
          if (prevJoined === '[DONE]' || (prevJoined.startsWith('{') && prevJoined.endsWith('}'))) {
            flushEvent();
          }
        }
        dataLines.push(piece);
      }
    };

    try {
      while (true) {
        if (signal?.aborted) throw createAbortError();
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          processLine(line);
        }
      }
      buffer += decoder.decode();
      if (buffer) {
        for (const line of buffer.split(/\r?\n/)) {
          processLine(line);
        }
      }
      flushEvent();
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  static async chatWithAgent(
    messages: { role: string; content: string; imageUrl?: string }[],
    config: {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
      contextWindow?: number;
      reasoningEffort?: string;
      protocol?: 'openai-compatible' | 'anthropic-claude';
      systemPrompt?: string;
      executionMode?: AgentExecutionMode;
      desktopAgentType?: DesktopAgentType;
      desktopAgentBridgeType?: DesktopAgentBridgeType;
      desktopAgentEndpoint?: string;
      desktopAgentCliCommand?: string;
      skills?: AgentSkill[];
      mcpTools?: ResolvedMcpTool[];
      mcpServersForAcp?: Array<{ name: string; command: string; args: string[]; env?: Array<{ name: string; value: string }> }>;
      signal?: AbortSignal;
      stream?: boolean;
      onProgress?: (progress: {
        thinking?: string;
        content?: string;
        isThinking?: boolean;
        toolCalls?: ChatToolCallRecord[];
      }) => void;
    }
  ): Promise<{
    content: string;
    thinking?: string;
    thinkingDurationMs?: number;
    stopped?: boolean;
    reply?: string;
    suggestedPrompts: string[];
    toolCalls?: ChatToolCallRecord[];
    usage?: MessageUsage;
  }> {
    if (config.signal?.aborted) {
      throw createAbortError();
    }
    const apiKey = config.apiKey?.trim();
    const baseUrl = this.normalizeBaseUrl(config.baseUrl);
    const model = config.model || 'gpt-4o';
    const protocol = config.protocol || (baseUrl.includes('anthropic.com') ? 'anthropic-claude' : 'openai-compatible');
    const resolvedMessages = await Promise.all(messages.map(async (message) => message.imageUrl
      ? { ...message, imageUrl: (await ImageCacheService.getCachedDataUrl(message.imageUrl)) || message.imageUrl }
      : message));

    if (config.signal?.aborted) {
      throw createAbortError();
    }

    const defaultSystemPrompt = `你是一个强大、敏锐、深刻且无套路的纯粹高级智能体（Pure Intelligence）。
无论用户向你提出逻辑推理、技术编程、常识问答、艺术构思还是哲学探讨，你都能给出精准、客观、深刻且直接的回答。
注意：
1. 直接针对用户的问题展开分析和回答，不要给自己加戏，不要自称“架构师”或其他虚构身份，不要使用陈词滥调的问候或套话。
2. 只有当用户的提问明确涉及图像生成、视觉创作或主动要求提示词时，你才在回答中附带建议的生图提示词；在普通的问答、代码交流或日常对话中，直接纯粹地解答用户问题，不要在末尾强行塞入任何生图提示词。
3. 若确实提供了可用于生图的高质量提示词，请使用独立的 \`\`\`prompt ... \`\`\` 代码块包裹，以便用户一键填入画布。`;

    const mcpTools = Array.isArray(config.mcpTools) ? config.mcpTools : [];
    const mcpGuidance = mcpTools.length > 0
      ? `\n\n## 已挂载的 MCP 工具\n你当前可以使用外部 MCP 服务提供的 ${mcpTools.length} 个工具。当用户需要读取外部数据、操作画布或执行相关任务时，请直接调用对应工具，并基于真实返回的 tool result 进行回答，严禁编造未调用工具的结果。`
      : '';
    const systemPrompt = buildAgentSystemPrompt((config.systemPrompt?.trim() || defaultSystemPrompt) + mcpGuidance, config.skills || []);

    // Mode B: Local Desktop Host Agent Bridge (WorkBuddy / Claude / Codex)
    if (config.executionMode === 'desktop-agent') {
      const desktopPayload = {
        agentType: config.desktopAgentType || 'codebuddy-cli',
        bridgeType: config.desktopAgentBridgeType || 'cli-pipe',
        endpoint: config.desktopAgentEndpoint || 'http://127.0.0.1:18488',
        cliCommand: config.desktopAgentCliCommand || 'codebuddy',
        messages: resolvedMessages,
        model: config.desktopAgentType === 'codebuddy-cli' ? undefined : config.model,
        systemPrompt,
        ...(config.mcpServersForAcp?.length ? { mcpServers: config.mcpServersForAcp } : {}),
      };
      const desktopOptions = (config.signal || config.onProgress)
        ? {
            ...(config.signal ? { signal: config.signal } : {}),
            ...(config.onProgress
              ? { onProgress: (p: { thinking?: string; content?: string; isThinking?: boolean }) => config.onProgress?.({ thinking: p.thinking, content: p.content, isThinking: p.isThinking }) }
              : {}),
          }
        : undefined;
      const desktopRes = desktopOptions
        ? await NativeBackendBridge.callDesktopAgent(desktopPayload, desktopOptions)
        : await NativeBackendBridge.callDesktopAgent(desktopPayload);

      return {
        content: desktopRes.content,
        ...(desktopRes.thinking ? { thinking: desktopRes.thinking } : {}),
        ...(desktopRes.stopped ? { stopped: true } : {}),
        reply: desktopRes.content,
        suggestedPrompts: desktopRes.suggestedPrompts || [],
        usage: desktopRes.usage ? { ...desktopRes.usage, contextWindow: desktopRes.usage.contextWindow || config.contextWindow } : undefined,
      };
    }

    if (!apiKey) {
      throw new Error(
        '未检测到已配置的 API Key。请在【系统设置】->【模型管理】中配置对应供应商与模型，或切换为「电脑本地宿主 Agent」代理模式。'
      );
    }
    const toolLookup = new Map(mcpTools.map((tool) => [tool.functionName, tool]));
    const executedToolCalls: ChatToolCallRecord[] = [];
    const MAX_TOOL_ROUNDS = 8;
    const accumulatedThinkingRounds: string[] = [];
    let thinkingStartedAt: number | null = null;
    let thinkingEndedAt: number | null = null;
    let useStream = Boolean(config.stream ?? config.onProgress);

      try {
        if (protocol === 'anthropic-claude') {
          // Anthropic Claude Protocol: /v1/messages
          const endpoint = baseUrl.endsWith('/messages')
            ? baseUrl
            : `${baseUrl.replace(/\/+$/, '')}/messages`;

          const claudeMessages: any[] = resolvedMessages.map((m) => {
            const role = m.role === 'assistant' ? 'assistant' : 'user';
            const contentParts: any[] = [];

            if (m.imageUrl && role === 'user') {
              const match = m.imageUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
              if (match) {
                contentParts.push({
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: match[1],
                    data: match[2],
                  },
                });
              } else {
                contentParts.push({
                  type: 'text',
                  text: `[参考图像: ${m.imageUrl}]`,
                });
              }
            }

            contentParts.push({
              type: 'text',
              text: m.content,
            });

            return {
              role,
              content: contentParts,
            };
          });

          const claudeToolsPayload = mcpTools.length > 0
            ? mcpTools.map((tool) => ({
                name: tool.functionName,
                description: tool.description,
                input_schema: tool.inputSchema || { type: 'object', properties: {} },
              }))
            : undefined;
          let allowClaudeTools = Boolean(claudeToolsPayload?.length);
          let finalClaudeData: any = {};
          let totalClaudeIn = 0;
          let totalClaudeOut = 0;
          let hasClaudeUsage = false;

          for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
            if (config.signal?.aborted) throw createAbortError();
            const response = await this.robustFetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'dangerously-allow-browser': 'true',
                ...(useStream ? { Accept: 'text/event-stream, application/json' } : {}),
              },
              body: JSON.stringify({
                model: model || 'claude-3-5-sonnet-20241022',
                max_tokens: 2048,
                system: systemPrompt,
                messages: claudeMessages,
                ...(allowClaudeTools && claudeToolsPayload ? { tools: claudeToolsPayload } : {}),
                ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
                ...(useStream ? { stream: true } : {}),
                temperature: 0.7,
              }),
              signal: config.signal,
            });

            if (!response.ok) {
              let errText = '';
              if (typeof response.text === 'function') {
                errText = await response.text().catch(() => '');
              } else if (typeof response.json === 'function') {
                errText = JSON.stringify(await response.json().catch(() => ({})));
              }
              if (useStream && round === 0 && (response.status === 400 || response.status === 422) && /stream/i.test(errText)) {
                useStream = false;
                round -= 1;
                continue;
              }
              if (allowClaudeTools && round === 0 && (response.status === 400 || response.status === 422) && /tool/i.test(errText)) {
                allowClaudeTools = false;
                round -= 1;
                continue;
              }
              let errMsg = `Claude API 错误: ${response.status}`;
              try {
                const errJson = JSON.parse(errText);
                errMsg = errJson?.error?.message || errMsg;
              } catch {
                errMsg = errText ? `${errMsg} (${errText.slice(0, 100)})` : errMsg;
              }
              throw new Error(errMsg);
            }

            const respContentType = response.headers?.get?.('content-type')?.toLowerCase() || '';
            let data: any;

            if (useStream && respContentType.includes('text/event-stream')) {
              const blocks: any[] = [];
              const blockInputBuffers: Record<number, string> = {};
              let roundInputTokens = 0;
              let roundOutputTokens = 0;
              let sawRoundUsage = false;

              await this.consumeSseStream(response, config.signal, (eventName, rawData) => {
                if (!rawData || rawData === '[DONE]') return;
                let evt: any;
                try { evt = JSON.parse(rawData); } catch { return; }
                const evtType = evt.type || eventName;

                if (evtType === 'message_start' && evt.message?.usage) {
                  sawRoundUsage = true;
                  roundInputTokens = Number(evt.message.usage.input_tokens || 0);
                } else if (evtType === 'message_delta' && evt.usage) {
                  sawRoundUsage = true;
                  roundOutputTokens = Number(evt.usage.output_tokens || roundOutputTokens);
                } else if (evtType === 'content_block_start') {
                  const idx = Number(evt.index ?? blocks.length);
                  const block = evt.content_block || {};
                  if (block.type === 'thinking') {
                    blocks[idx] = { type: 'thinking', thinking: String(block.thinking || '') };
                    if (thinkingStartedAt === null) thinkingStartedAt = Date.now();
                  } else if (block.type === 'tool_use') {
                    blocks[idx] = { type: 'tool_use', id: block.id, name: block.name, input: block.input || {} };
                    blockInputBuffers[idx] = '';
                  } else {
                    blocks[idx] = { type: 'text', text: String(block.text || '') };
                  }
                } else if (evtType === 'content_block_delta') {
                  const idx = Number(evt.index ?? Math.max(0, blocks.length - 1));
                  const delta = evt.delta || {};
                  if (delta.type === 'thinking_delta') {
                    if (!blocks[idx]) blocks[idx] = { type: 'thinking', thinking: '' };
                    blocks[idx].thinking = `${blocks[idx].thinking || ''}${delta.thinking || ''}`;
                    if (thinkingStartedAt === null) thinkingStartedAt = Date.now();
                  } else if (delta.type === 'text_delta') {
                    if (!blocks[idx]) blocks[idx] = { type: 'text', text: '' };
                    blocks[idx].text = `${blocks[idx].text || ''}${delta.text || ''}`;
                    if (thinkingStartedAt !== null && thinkingEndedAt === null) thinkingEndedAt = Date.now();
                  } else if (delta.type === 'input_json_delta') {
                    blockInputBuffers[idx] = `${blockInputBuffers[idx] || ''}${delta.partial_json || ''}`;
                  }
                } else if (evtType === 'content_block_stop') {
                  const idx = Number(evt.index ?? -1);
                  if (idx >= 0 && blocks[idx]?.type === 'tool_use' && blockInputBuffers[idx]) {
                    try { blocks[idx].input = JSON.parse(blockInputBuffers[idx]); } catch {}
                  }
                }

                const extractedLive = extractAnthropicContentParts(blocks.filter(Boolean));
                const liveThinking = mergeThinkingText(accumulatedThinkingRounds.join('\n\n'), extractedLive.thinking);
                const liveHasOpenThink = extractThinkingFromText(
                  blocks.filter((b) => b?.type === 'text').map((b) => b.text || '').join('')
                ).hasOpenThinkTag;
                const activeThinkingNow = Boolean(
                  (blocks.some((b) => b?.type === 'thinking') && !blocks.some((b) => b?.type === 'text' && b.text)) ||
                  liveHasOpenThink
                );
                config.onProgress?.({
                  thinking: liveThinking,
                  content: extractedLive.content,
                  isThinking: activeThinkingNow,
                  ...(executedToolCalls.length > 0 ? { toolCalls: [...executedToolCalls] } : {}),
                });
              });

              for (const [idxStr, rawJson] of Object.entries(blockInputBuffers)) {
                const idx = Number(idxStr);
                if (blocks[idx]?.type === 'tool_use' && rawJson) {
                  try { blocks[idx].input = JSON.parse(rawJson); } catch {}
                }
              }

              data = {
                content: blocks.filter(Boolean),
                ...(sawRoundUsage ? { usage: { input_tokens: roundInputTokens, output_tokens: roundOutputTokens } } : {}),
              };
            } else {
              if (typeof response.text === 'function') {
                const rawText = await response.text();
                try {
                  data = JSON.parse(rawText);
                } catch {
                  throw new Error(`Claude 服务返回非标准 JSON: ${rawText.slice(0, 100)}`);
                }
              } else if (typeof response.json === 'function') {
                data = await response.json();
              } else {
                data = {};
              }
            }

            finalClaudeData = data;
            if (data.usage) {
              hasClaudeUsage = true;
              totalClaudeIn += Number(data.usage.input_tokens || 0);
              totalClaudeOut += Number(data.usage.output_tokens || 0);
            }

            const roundParts = extractAnthropicContentParts(data.content);
            if (roundParts.thinking) {
              accumulatedThinkingRounds.push(roundParts.thinking);
            }

            const toolUseBlocks = Array.isArray(data.content)
              ? data.content.filter((block: any) => block?.type === 'tool_use')
              : [];

            if (toolUseBlocks.length > 0 && round < MAX_TOOL_ROUNDS) {
              claudeMessages.push({ role: 'assistant', content: data.content });
              const toolResults: any[] = [];
              for (const block of toolUseBlocks) {
                if (config.signal?.aborted) throw createAbortError();
                const exec = await this.executeMcpToolCall(toolLookup, executedToolCalls, String(block.id || `tc-${round}`), String(block.name || ''), block.input);
                toolResults.push({
                  type: 'tool_result',
                  tool_use_id: block.id,
                  content: exec.resultText,
                  ...(exec.isError ? { is_error: true } : {}),
                });
                config.onProgress?.({
                  thinking: mergeThinkingText(...accumulatedThinkingRounds),
                  content: roundParts.content,
                  isThinking: false,
                  toolCalls: [...executedToolCalls],
                });
              }
              claudeMessages.push({ role: 'user', content: toolResults });
              continue;
            }
            break;
          }

          const finalParts = extractAnthropicContentParts(finalClaudeData.content);
          const content = finalParts.content.trimStart();
          const thinking = mergeThinkingText(...accumulatedThinkingRounds);
          const thinkingDurationMs = thinkingStartedAt !== null
            ? Math.max(0, (thinkingEndedAt ?? Date.now()) - thinkingStartedAt)
            : undefined;

          const suggestedPrompts = this.extractPrompts(content);
          const usage = UsageCalculator.createUsage({
            agentType: 'claude',
            model: model || 'claude-3-5-sonnet-20241022',
            rawUsage: hasClaudeUsage ? { input_tokens: totalClaudeIn, output_tokens: totalClaudeOut } : finalClaudeData.usage,
            promptText: claudeMessages.map((m) => JSON.stringify(m.content)).join('\n'),
            responseText: content,
            contextWindow: config.contextWindow,
          });

          return {
            content,
            ...(thinking ? { thinking } : {}),
            ...(thinkingDurationMs !== undefined && thinking ? { thinkingDurationMs } : {}),
            reply: content,
            suggestedPrompts,
            ...(executedToolCalls.length > 0 ? { toolCalls: executedToolCalls } : {}),
            usage,
          };
        }

        // OpenAI-Compatible Protocol: /v1/chat/completions
        const endpoint = baseUrl.endsWith('/chat/completions')
          ? baseUrl
          : `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

        const isDeepSeek = model.toLowerCase().includes('deepseek');
        const formattedMessages: any[] = [
          { role: 'system', content: systemPrompt },
          ...resolvedMessages.map((m) => {
            if (m.imageUrl && m.role === 'user') {
              if (isDeepSeek) {
                // DeepSeek text/reasoning model doesn't accept image_url payload
                return {
                  role: 'user',
                  content: `${m.content}\n\n[提示：画布中附带有参考图，请结合构图、光影及艺术意向进行提示词深化]`,
                };
              }
              return {
                role: 'user',
                content: [
                  { type: 'text', text: m.content },
                  { type: 'image_url', image_url: { url: m.imageUrl } },
                ],
              };
            }
            return {
              role: m.role,
              content: m.content,
            };
          }),
        ];

        const openAiToolsPayload = mcpTools.length > 0
          ? mcpTools.map((tool) => ({
              type: 'function',
              function: {
                name: tool.functionName,
                description: tool.description,
                parameters: tool.inputSchema || { type: 'object', properties: {} },
              },
            }))
          : undefined;
        let allowOpenAiTools = Boolean(openAiToolsPayload?.length);
        let finalData: any = {};
        let totalPromptTokens = 0;
        let totalCompletionTokens = 0;
        let hasOpenAiUsage = false;

        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          if (config.signal?.aborted) throw createAbortError();
          const response = await this.robustFetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`,
              ...(useStream ? { Accept: 'text/event-stream, application/json' } : {}),
            },
            body: JSON.stringify({
              model: model,
              messages: formattedMessages,
              ...(allowOpenAiTools && openAiToolsPayload ? { tools: openAiToolsPayload, tool_choice: 'auto' } : {}),
              ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
              ...(useStream ? { stream: true } : {}),
              temperature: 0.7,
            }),
            signal: config.signal,
          });

          if (!response.ok) {
            let errText = '';
            if (typeof response.text === 'function') {
              errText = await response.text().catch(() => '');
            } else if (typeof response.json === 'function') {
              errText = JSON.stringify(await response.json().catch(() => ({})));
            }
            if (useStream && round === 0 && (response.status === 400 || response.status === 422) && /stream/i.test(errText)) {
              useStream = false;
              round -= 1;
              continue;
            }
            if (allowOpenAiTools && round === 0 && (response.status === 400 || response.status === 422) && /tool|function/i.test(errText)) {
              allowOpenAiTools = false;
              round -= 1;
              continue;
            }
            let errMsg = `Chat API 错误: ${response.status}`;
            try {
              const errJson = JSON.parse(errText);
              errMsg = errJson?.error?.message || errMsg;
            } catch {
              errMsg = errText ? `${errMsg} (${errText.slice(0, 100)})` : errMsg;
            }
            throw new Error(errMsg);
          }

          const respContentType = response.headers?.get?.('content-type')?.toLowerCase() || '';
          let data: any;

          if (useStream && respContentType.includes('text/event-stream')) {
            let roundReasoning = '';
            let roundRawContent = '';
            const streamedToolCalls: any[] = [];
            let streamedUsage: any = undefined;

            const handleOpenAiSseData = (rawData: string) => {
              if (!rawData || rawData === '[DONE]') return;
              let chunk: any;
              try { chunk = JSON.parse(rawData); } catch { return; }
              if (chunk.usage) streamedUsage = chunk.usage;
              const choice = chunk.choices?.[0];
              const delta = choice?.delta || choice?.message;
              if (delta) {
                const { thinkingDelta, contentDelta } = extractOpenAiDeltaParts(delta);
                if (thinkingDelta) {
                  roundReasoning += thinkingDelta;
                  if (thinkingStartedAt === null) thinkingStartedAt = Date.now();
                }
                if (contentDelta) {
                  roundRawContent += contentDelta;
                  const inlineCheck = extractThinkingFromText(roundRawContent);
                  if (inlineCheck.hasOpenThinkTag || (inlineCheck.thinking && !inlineCheck.content)) {
                    if (thinkingStartedAt === null) thinkingStartedAt = Date.now();
                  } else if (inlineCheck.content && thinkingStartedAt !== null && thinkingEndedAt === null) {
                    thinkingEndedAt = Date.now();
                  }
                }
                if (Array.isArray(delta.tool_calls)) {
                  for (const tcDelta of delta.tool_calls) {
                    const idx = Number(tcDelta.index ?? 0);
                    if (!streamedToolCalls[idx]) {
                      streamedToolCalls[idx] = {
                        id: tcDelta.id || `tc-${round}-${idx}`,
                        type: 'function',
                        function: { name: '', arguments: '' },
                      };
                    }
                    if (tcDelta.id) streamedToolCalls[idx].id = tcDelta.id;
                    if (tcDelta.function?.name) {
                      streamedToolCalls[idx].function.name += tcDelta.function.name;
                    }
                    if (tcDelta.function?.arguments) {
                      streamedToolCalls[idx].function.arguments += tcDelta.function.arguments;
                    }
                  }
                }
              }

              const extractedInline = extractThinkingFromText(roundRawContent);
              const liveThinking = mergeThinkingText(
                accumulatedThinkingRounds.join('\n\n'),
                roundReasoning,
                extractedInline.thinking
              );
              const liveIsThinking = Boolean(
                (roundReasoning && !extractedInline.content) || extractedInline.hasOpenThinkTag
              );
              config.onProgress?.({
                thinking: liveThinking,
                content: extractedInline.content.trimStart(),
                isThinking: liveIsThinking,
                ...(executedToolCalls.length > 0 ? { toolCalls: [...executedToolCalls] } : {}),
              });
            };

            await this.consumeSseStream(response, config.signal, (_eventName, rawData) => {
              handleOpenAiSseData(rawData);
            });

            data = {
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: roundRawContent,
                    ...(roundReasoning ? { reasoning_content: roundReasoning } : {}),
                    ...(streamedToolCalls.length > 0 ? { tool_calls: streamedToolCalls.filter(Boolean) } : {}),
                  },
                },
              ],
              ...(streamedUsage ? { usage: streamedUsage } : {}),
            };
          } else {
            if (typeof response.text === 'function') {
              const rawText = await response.text();
              if (/^(?:data:|event:)/m.test(rawText.trimStart())) {
                let roundReasoning = '';
                let roundRawContent = '';
                const streamedToolCalls: any[] = [];
                let streamedUsage: any = undefined;
                this.parseSseLines(rawText, (_eventName, rawData) => {
                  if (!rawData || rawData === '[DONE]') return;
                  let chunk: any;
                  try { chunk = JSON.parse(rawData); } catch { return; }
                  if (chunk.usage) streamedUsage = chunk.usage;
                  const choice = chunk.choices?.[0];
                  const delta = choice?.delta || choice?.message;
                  if (delta) {
                    const { thinkingDelta, contentDelta } = extractOpenAiDeltaParts(delta);
                    if (thinkingDelta) roundReasoning += thinkingDelta;
                    if (contentDelta) roundRawContent += contentDelta;
                    if (Array.isArray(delta.tool_calls)) {
                      for (const tcDelta of delta.tool_calls) {
                        const idx = Number(tcDelta.index ?? 0);
                        if (!streamedToolCalls[idx]) {
                          streamedToolCalls[idx] = { id: tcDelta.id || `tc-${round}-${idx}`, type: 'function', function: { name: '', arguments: '' } };
                        }
                        if (tcDelta.id) streamedToolCalls[idx].id = tcDelta.id;
                        if (tcDelta.function?.name) streamedToolCalls[idx].function.name += tcDelta.function.name;
                        if (tcDelta.function?.arguments) streamedToolCalls[idx].function.arguments += tcDelta.function.arguments;
                      }
                    }
                  }
                });
                data = {
                  choices: [
                    {
                      message: {
                        role: 'assistant',
                        content: roundRawContent,
                        ...(roundReasoning ? { reasoning_content: roundReasoning } : {}),
                        ...(streamedToolCalls.length > 0 ? { tool_calls: streamedToolCalls.filter(Boolean) } : {}),
                      },
                    },
                  ],
                  ...(streamedUsage ? { usage: streamedUsage } : {}),
                };
              } else {
                try {
                  data = JSON.parse(rawText);
                } catch {
                  throw new Error(`Chat 服务返回非标准 JSON: ${rawText.slice(0, 100)}`);
                }
              }
            } else if (typeof response.json === 'function') {
              data = await response.json();
            } else {
              data = {};
            }
          }

          finalData = data;
          if (data.usage) {
            hasOpenAiUsage = true;
            totalPromptTokens += Number(data.usage.prompt_tokens || 0);
            totalCompletionTokens += Number(data.usage.completion_tokens || 0);
          }

          const messageObj = data.choices?.[0]?.message;
          const roundParts = extractOpenAiMessageParts(messageObj);
          if (roundParts.thinking) {
            accumulatedThinkingRounds.push(roundParts.thinking);
          }
          const toolCalls = Array.isArray(messageObj?.tool_calls) ? messageObj.tool_calls : [];

          if (toolCalls.length > 0 && round < MAX_TOOL_ROUNDS) {
            formattedMessages.push({
              role: 'assistant',
              content: messageObj.content ?? null,
              tool_calls: toolCalls,
            });
            for (const tc of toolCalls) {
              if (config.signal?.aborted) throw createAbortError();
              const tcId = String(tc.id || `tc-${round}-${Math.random().toString(36).slice(2, 6)}`);
              const fnName = String(tc.function?.name || '');
              const exec = await this.executeMcpToolCall(toolLookup, executedToolCalls, tcId, fnName, tc.function?.arguments);
              formattedMessages.push({
                role: 'tool',
                tool_call_id: tcId,
                content: exec.resultText,
              });
              config.onProgress?.({
                thinking: mergeThinkingText(...accumulatedThinkingRounds),
                content: roundParts.content,
                isThinking: false,
                toolCalls: [...executedToolCalls],
              });
            }
            continue;
          }
          break;
        }

        const finalParts = extractOpenAiMessageParts(finalData.choices?.[0]?.message);
        const content = finalParts.content.trimStart();
        const thinking = mergeThinkingText(...accumulatedThinkingRounds);
        const thinkingDurationMs = thinkingStartedAt !== null
          ? Math.max(0, (thinkingEndedAt ?? Date.now()) - thinkingStartedAt)
          : undefined;
        const suggestedPrompts = this.extractPrompts(content);
        const usage = UsageCalculator.createUsage({
          agentType: 'direct-api',
          model: model || 'gpt-4o',
          rawUsage: hasOpenAiUsage
            ? { prompt_tokens: totalPromptTokens, completion_tokens: totalCompletionTokens, total_tokens: totalPromptTokens + totalCompletionTokens }
            : finalData.usage,
          promptText: formattedMessages.map((m) => JSON.stringify(m.content)).join('\n'),
          responseText: content,
          contextWindow: config.contextWindow,
        });

        return {
          content,
          ...(thinking ? { thinking } : {}),
          ...(thinkingDurationMs !== undefined && thinking ? { thinkingDurationMs } : {}),
          reply: content,
          suggestedPrompts,
          ...(executedToolCalls.length > 0 ? { toolCalls: executedToolCalls } : {}),
          usage,
        };
      } catch (err: any) {
        if (isAbortError(err, config.signal)) {
          throw isAbortError(err) ? err : createAbortError();
        }
        console.warn('Agent Chat API failed:', err);
        throw new Error(err?.message || 'Agent API 调用失败');
      }
  }

  /**
   * Helper to extract ```prompt ... ``` blocks from markdown response
   */
  /** Extract image-generation prompt blocks from provider markdown responses. */
  static extractPrompts(text: string): string[] {
    const prompts: string[] = [];
    const regex = /```prompt\s*([\s\S]*?)```/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const prompt = match[1].trim();
      if (prompt) prompts.push(prompt);
    }
    return prompts;
  }

  static extractBilingualPrompts(text: string): { english?: string; chinese?: string; analysis?: string } {
    const trimmed = text.trim().replace(/^```json\s*/i, "").replace(/\s*```$/, "");
    try {
      const parsed = JSON.parse(trimmed);
      const english = typeof parsed.prompt_en === "string" ? parsed.prompt_en.trim() : "";
      const chinese = typeof parsed.prompt_zh === "string" ? parsed.prompt_zh.trim() : "";
      const analysis = typeof parsed.analysis_zh === "string" ? parsed.analysis_zh.trim() : "";
      if (english && chinese) return { english, chinese, analysis: analysis || undefined };
    } catch { /* providers that ignore JSON mode are handled by the labelled format below */ }
    const englishMatch = trimmed.match(/(?:ENGLISH PROMPT|英文提示词)\s*[:：]\s*([\s\S]*?)(?=\n\s*(?:CHINESE PROMPT|中文提示词)\s*[:：]|$)/i);
    const chineseMatch = trimmed.match(/(?:CHINESE PROMPT|中文提示词)\s*[:：]\s*([\s\S]*?)(?=\n\s*ANALYSIS\s*[:：]|$)/i);
    const analysisMatch = trimmed.match(/ANALYSIS\s*[:：]\s*([\s\S]*)$/i);
    const clean = (value?: string) => value?.replace(/```(?:prompt|json)?/gi, "").replace(/```/g, "").trim() || undefined;
    return { english: clean(englishMatch?.[1]), chinese: clean(chineseMatch?.[1]), analysis: clean(analysisMatch?.[1]) };
  }


  /**
   * Probes connectivity to the Image Generation API endpoint.
   * Performs real request, detects latency (ms), verifies credentials and model availability.
   */
  static async testImageApiConnection(config: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  }): Promise<ConnectionTestResult> {
    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        message: '未配置生图 API Key，当前处于离线高保真仿真模式',
      };
    }

    const baseUrl = this.normalizeBaseUrl(config.baseUrl);
    const model = config.model || 'dall-e-3';
    const start = performance.now();

    try {
      // Step 1: Probe GET /models (supported by OpenAI, SiliconFlow, OneAPI, etc.)
      const modelsEndpoint = `${baseUrl}/models`;
      const response = await this.robustFetch(modelsEndpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      const latencyMs = Math.round(performance.now() - start);

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        let modelFound = false;
        if (Array.isArray(data?.data)) {
          modelFound = data.data.some(
            (m: any) => m.id === model || (typeof m.id === 'string' && m.id.includes(model))
          );
        }
        return {
          ok: true,
          latencyMs,
          status: response.status,
          modelFound,
          message: modelFound
            ? `模型列表连通 (${latencyMs}ms) · [${model}] 存在于 /models；此检查未验证生图或参考图编辑端点`
            : `模型列表连通 (${latencyMs}ms) · 凭据鉴权通过；此检查未验证生图或参考图编辑端点`,
        };
      }

      if (response.status === 401) {
        return {
          ok: false,
          latencyMs,
          status: 401,
          message: '认证失败: API Key 无效或未授权 (HTTP 401)',
        };
      }
      if (response.status === 429) {
        return {
          ok: false,
          latencyMs,
          status: 429,
          message: '请求受限: 账户配额耗尽或触发调用频率限制 (HTTP 429)',
        };
      }

      if (response.status === 403) {
        const providerMessage = await this.readUpstreamError(response) || `HTTP 403 ${response.statusText}`;
        return { ok: false, latencyMs, status: 403, message: this.formatProxyAllowlistError(baseUrl, providerMessage) };
      }

      // If /models returned 404/405 (some private relays only expose /images/generations)
      if (response.status === 404 || response.status === 405) {
        const genEndpoint = `${baseUrl}/images/generations`;
        const genStart = performance.now();
        const genRes = await this.robustFetch(genEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({}),
        });
        const genLatency = Math.round(performance.now() - genStart);

        if (genRes.status === 400 || genRes.ok) {
          return {
            ok: true,
            latencyMs: genLatency,
            status: genRes.status,
            message: `连通正常 (${genLatency}ms) · 生图端点校验通过`,
          };
        }
        if (genRes.status === 401) {
          return {
            ok: false,
            latencyMs: genLatency,
            status: 401,
            message: '认证失败: API Key 无效或未授权 (HTTP 401)',
          };
        }
        if (genRes.status === 429) {
          return {
            ok: false,
            latencyMs: genLatency,
            status: 429,
            message: '请求受限: 账户额度不足或触发限流 (HTTP 429)',
          };
        }
        const upstreamDetail = await this.readUpstreamError(genRes);
        return {
          ok: false,
          latencyMs: genLatency,
          status: genRes.status,
          message: this.formatEndpointFailure('生图端点异常', genRes, upstreamDetail),
        };
      }

      const upstreamDetail = await this.readUpstreamError(response);
      return {
        ok: false,
        latencyMs,
        status: response.status,
        message: this.formatEndpointFailure('端点响应异常', response, upstreamDetail),
      };
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - start);
      return {
        ok: false,
        latencyMs,
        message: `无法连接至服务器: ${err?.message || '网络错误或端点不可达'}`,
      };
    }
  }

  /**
   * Probes connectivity to the Sidecar Agent API endpoint.
   * Supports OpenAI-compatible and Anthropic Claude protocols.
   */
  static async testAgentApiConnection(config: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    protocol?: 'openai-compatible' | 'anthropic-claude';
  }): Promise<ConnectionTestResult> {
    const apiKey = config.apiKey?.trim();
    if (!apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        message: '未配置 Agent API Key，当前处于内置仿真模式',
      };
    }

    const baseUrl = this.normalizeBaseUrl(config.baseUrl);
    const model =
      config.model ||
      (config.protocol === 'anthropic-claude' ? 'claude-3-5-sonnet-20241022' : 'gpt-4o');
    const protocol =
      config.protocol || (baseUrl.includes('anthropic.com') ? 'anthropic-claude' : 'openai-compatible');
    const start = performance.now();

    try {
      if (protocol === 'anthropic-claude') {
        const endpoint = baseUrl.endsWith('/messages') ? baseUrl : `${baseUrl}/messages`;
        const response = await this.robustFetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'dangerously-allow-browser': 'true',
          },
          body: JSON.stringify({
            model,
            max_tokens: 1,
            messages: [{ role: 'user', content: 'ping' }],
          }),
        });

        const latencyMs = Math.round(performance.now() - start);
        if (response.ok) {
          return {
            ok: true,
            latencyMs,
            status: response.status,
            message: `连通正常 (${latencyMs}ms) · Claude 协议与 Key 鉴权通过`,
          };
        }
        if (response.status === 401) {
          return {
            ok: false,
            latencyMs,
            status: 401,
            message: '认证失败: Claude x-api-key 无效 (HTTP 401)',
          };
        }
        if (response.status === 403) {
          const errData = await response.json().catch(() => ({}));
          const providerMessage = errData?.error?.message || errData?.message || `HTTP 403 ${response.statusText}`;
          return { ok: false, latencyMs, status: 403, message: this.formatProxyAllowlistError(baseUrl, providerMessage) };
        }
        if (response.status === 429) {
          return {
            ok: false,
            latencyMs,
            status: 429,
            message: '请求受限: Claude 配额不足或触发限流 (HTTP 429)',
          };
        }
        const errData = await response.json().catch(() => ({}));
        return {
          ok: false,
          latencyMs,
          status: response.status,
          message: errData?.error?.message || `Claude 响应错误: HTTP ${response.status}`,
        };
      }

      // OpenAI-compatible protocol
      const modelsEndpoint = `${baseUrl}/models`;
      const response = await this.robustFetch(modelsEndpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      const latencyMs = Math.round(performance.now() - start);
      if (response.ok) {
        return {
          ok: true,
          latencyMs,
          status: response.status,
          message: `连通正常 (${latencyMs}ms) · OpenAI 兼容端点校验通过`,
        };
      }

      if (response.status === 401) {
        return {
          ok: false,
          latencyMs,
          status: 401,
          message: '认证失败: API Key 无效或未授权 (HTTP 401)',
        };
      }

      if (response.status === 403) {
        const errorData = await response.json().catch(() => ({}));
        const providerMessage = errorData?.error?.message || errorData?.message || `HTTP 403 ${response.statusText}`;
        return { ok: false, latencyMs, status: 403, message: this.formatProxyAllowlistError(baseUrl, providerMessage) };
      }

      if (response.status === 429) {
        return {
          ok: false,
          latencyMs,
          status: 429,
          message: '请求受限: 账户配额耗尽或触发限流 (HTTP 429)',
        };
      }

      // Fallback: minimal chat completion ping
      const chatEndpoint = baseUrl.endsWith('/chat/completions')
        ? baseUrl
        : `${baseUrl}/chat/completions`;
      const chatStart = performance.now();
      const chatRes = await this.robustFetch(chatEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        }),
      });

      const chatLatency = Math.round(performance.now() - chatStart);
      if (chatRes.ok) {
        return {
          ok: true,
          latencyMs: chatLatency,
          status: chatRes.status,
          message: `连通正常 (${chatLatency}ms) · Chat 接口已就绪`,
        };
      }
      if (chatRes.status === 401) {
        return {
          ok: false,
          latencyMs: chatLatency,
          status: 401,
          message: '认证失败: API Key 无效 (HTTP 401)',
        };
      }
      if (chatRes.status === 429) {
        return {
          ok: false,
          latencyMs: chatLatency,
          status: 429,
          message: '请求受限: 账户配额不足 (HTTP 429)',
        };
      }
      const errData = await chatRes.json().catch(() => ({}));
      return {
        ok: false,
        latencyMs: chatLatency,
        status: chatRes.status,
        message: errData?.error?.message || `Chat 响应异常: HTTP ${chatRes.status}`,
      };
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - start);
      return {
        ok: false,
        latencyMs,
        message: `无法连接至服务器: ${err?.message || '网络错误或端点不可达'}`,
      };
    }
  }

  /**
   * Reverses / captions an image into high-grade generative AI prompts using Vision multimodal models.
   */
  static async reversePromptFromImage(
    imageUrlOrUrls: string | string[],
    config: {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
      protocol?: 'openai-compatible' | 'anthropic-claude';
      /** 用户在文本节点里写的指令；为空时使用默认反推指令 */
      instruction?: string;
      signal?: AbortSignal;
    } = {}
  ): Promise<{
    prompt: string;
    promptZh?: string;
    analysis?: string;
    suggestedPrompts: string[];
  }> {
    const signal = config.signal;
    if (signal?.aborted) {
      throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
    }
    const rawInputs = (Array.isArray(imageUrlOrUrls) ? imageUrlOrUrls : [imageUrlOrUrls]).filter(Boolean);
    const resolvedImages = await Promise.all(rawInputs.map(async (url) => (
      url.startsWith('web-image://') ? (await ImageCacheService.getCachedDataUrl(url)) || url : url
    )));
    if (signal?.aborted) {
      throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
    }
    const imageUrl = resolvedImages[0] || '';
    const apiKey = config.apiKey?.trim();
    const baseUrl = this.normalizeBaseUrl(config.baseUrl);
    const model = config.model?.trim() || 'gpt-4o';
    const protocol =
      config.protocol || (baseUrl.includes('anthropic.com') ? 'anthropic-claude' : 'openai-compatible');

    if (!apiKey) {
      // High quality simulated vision reverse prompt if no remote API key provided
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
          reject(signal.reason || new DOMException('The operation was aborted', 'AbortError'));
          return;
        }
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, 600);
        const onAbort = () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          reject(signal?.reason || new DOMException('The operation was aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
      });
      return {
        prompt: 'masterpiece, 8k resolution, cinematic lighting, dramatic perspective, detailed texture, ultra-high definition, volumetric lighting, photorealistic',
        promptZh: '杰作，8K 分辨率，电影级布光，戏剧性透视，细腻纹理，超高清，体积光，写实质感',
        analysis: '主体视觉结构分明，明暗反差强烈，透视纵深优异，已提炼为最适合 FLUX / DALL-E / SDXL 复现的标准提示词。',
        suggestedPrompts: [
          'masterpiece, 8k resolution, cinematic lighting, dramatic perspective, detailed texture, photorealistic',
          'clean modern aesthetics, studio lighting, hyper-realistic, 8k',
        ],
      };
    }

    const systemPrompt = `You are an expert AI prompt engineer and visual reverse architect.
Analyze the image once, then write two semantically identical generation prompts: a detailed English prompt and a faithful Chinese translation. Both versions must preserve the same subject, composition, lighting, style, materials, mood, and camera details. Do not add, omit, or embellish details in either language. Keep the English version directly usable by image generators.
Return only valid JSON with this exact shape: {"prompt_en":"...","prompt_zh":"...","analysis_zh":"..."}. Do not wrap it in markdown.`;

    const userPrompt = config.instruction?.trim() || '请深度反推解析这张参考图像，生成最精准的 AI 绘图提示词。';

    if (protocol === 'anthropic-claude') {
      const endpoint = baseUrl.endsWith('/messages') ? baseUrl : `${baseUrl}/messages`;
      let mediaType = 'image/png';
      let base64Data = imageUrl;
      if (imageUrl.startsWith('data:')) {
        const parts = imageUrl.split(',');
        mediaType = parts[0].split(':')[1].split(';')[0];
        base64Data = parts[1];
      }

      const res = await this.robustFetch(endpoint, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'dangerously-allow-browser': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          system: systemPrompt,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: mediaType,
                  ...resolvedImages.map((imgSrc) => {
                    let mt = 'image/png';
                    let b64 = imgSrc;
                    if (imgSrc.startsWith('data:')) {
                      const p = imgSrc.split(',');
                      mt = p[0].split(':')[1].split(';')[0];
                      b64 = p[1];
                    }
                    return { type: 'image', source: { type: 'base64', media_type: mt, data: b64 } };
                  }),
                  },
                },
                { type: 'text', text: userPrompt },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        let errText = '';
        if (typeof res.text === 'function') {
          errText = await res.text().catch(() => '');
        } else if (typeof res.json === 'function') {
          errText = JSON.stringify(await res.json().catch(() => ({})));
        }
        throw new Error(`Claude 视觉反推失败: HTTP ${res.status} (${errText.slice(0, 100)})`);
      }

      const data = await res.json();
      let content = '';
      if (Array.isArray(data.content)) {
        content = data.content.map((c: any) => c.text || '').join('');
      } else {
        content = String(data.content || '');
      }

      const bilingual = this.extractBilingualPrompts(content);
      const prompt = bilingual.english || this.extractPrompts(content)[0];
      const promptZh = bilingual.chinese;
      if (!prompt || !promptZh) throw new Error('模型未返回完整的中英文双语提示词，请重试或更换视觉模型。');
      return { prompt, promptZh, analysis: bilingual.analysis || content, suggestedPrompts: [prompt] };
    }

    // OpenAI Compatible multimodal
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    const res = await this.robustFetch(endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: userPrompt },
              { type: 'image_url', image_url: { url: resolvedImages[0] || imageUrl } },
              ...resolvedImages.slice(1).map((imgSrc) => ({ type: 'image_url', image_url: { url: imgSrc } })),
            ],
          },
        ],
        temperature: 0.7,
      }),
    });

    if (!res.ok) {
      let errText = '';
      if (typeof res.text === 'function') {
        errText = await res.text().catch(() => '');
      } else if (typeof res.json === 'function') {
        errText = JSON.stringify(await res.json().catch(() => ({})));
      }
      throw new Error(`视觉反推失败: HTTP ${res.status} (${errText.slice(0, 100)})`);
    }

    let data: any;
    if (typeof res.text === 'function') {
      const rawText = await res.text();
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`反推返回非标准数据: ${rawText.slice(0, 100)}`);
      }
    } else {
      data = await res.json();
    }

    const content = data.choices?.[0]?.message?.content || '';
    const bilingual = this.extractBilingualPrompts(content);
    const prompt = bilingual.english || this.extractPrompts(content)[0];
    const promptZh = bilingual.chinese;
    if (!prompt || !promptZh) throw new Error('模型未返回完整的中英文双语提示词，请重试或更换视觉模型。');

    return { prompt, promptZh, analysis: bilingual.analysis || content, suggestedPrompts: [prompt] };
  }

  /**
   * Tests connectivity for Vision Text/Prompt Reversal Model endpoint.
   */
  static async testTextApiConnection(config: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    protocol?: 'openai-compatible' | 'anthropic-claude';
  }): Promise<ConnectionTestResult> {
    return this.testAgentApiConnection(config);
  }

  /**
   * Fetches available model IDs from the remote provider using the supplied API Key and Base URL (CC Switch style).
   */
  static async fetchAvailableModels(config: {
    apiKey?: string;
    baseUrl?: string;
    protocol?: 'openai-compatible' | 'anthropic-claude';
  }): Promise<{
    ok: boolean;
    models: string[];
    message: string;
    capabilities?: Record<string, ImageModelCapabilities>;
    contextWindows?: Record<string, number>;
    reasoningEfforts?: Record<string, string[]>;
  }> {
    const apiKey = config.apiKey?.trim();
    if (!apiKey) return { ok: false, models: [], message: '请先填写 API Key' };

    let baseUrl = '';
    try {
      baseUrl = this.normalizeBaseUrl(config.baseUrl);
      const protocol = config.protocol || (baseUrl.includes('anthropic.com') ? 'anthropic-claude' : 'openai-compatible');
      const endpoint = baseUrl.endsWith('/models') ? baseUrl : baseUrl + '/models';
      const headers: Record<string, string> = protocol === 'anthropic-claude'
        ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
        : { Authorization: 'Bearer ' + apiKey };
      const response = await this.robustFetch(endpoint, { method: 'GET', headers });
      if (!response.ok) {
        const detail = await this.readUpstreamError(response) || 'HTTP ' + response.status;
        return { ok: false, models: [], message: '拉取失败：' + this.formatProxyAllowlistError(baseUrl, detail) };
      }

      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = null; }
      if (!data) return { ok: false, models: [], message: '接口没有返回有效的 JSON 模型列表' };

      const { models, capabilities } = parseAvailableImageModels(data);
      if (!models.length) return { ok: false, models: [], message: '接口返回的模型列表为空' };

      for (const model of models) {
        if (!Object.prototype.hasOwnProperty.call(capabilities, model)) {
          const known = knownImageModelCapabilities(model);
          if (known) capabilities[model] = known;
        }
      }
      const entries = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
      const contextWindows = Object.fromEntries(entries.flatMap((entry: { id?: unknown; name?: unknown } | null) => {
        const model = entry?.id ?? entry?.name;
        const limit = providerContextWindow(entry);
        return typeof model === 'string' && limit ? [[model, limit]] : [];
      }));
      const reasoningEfforts = Object.fromEntries(entries.flatMap((entry: { id?: unknown; name?: unknown } | null) => {
        const model = entry?.id ?? entry?.name;
        const efforts = providerReasoningEfforts(entry);
        return typeof model === 'string' && efforts?.length ? [[model, efforts]] : [];
      }));
      return { ok: true, models, capabilities, contextWindows, reasoningEfforts, message: '成功拉取 ' + models.length + ' 个可用模型' };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { ok: false, models: [], message: '拉取失败：' + this.formatProxyAllowlistError(baseUrl, detail) };
    }
  }
}
