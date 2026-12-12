import { AspectRatio, ImageGenerationParams, ImageResolution } from '../types';
import { dimensionsForResolution } from './imageCapabilities';
import { WebImageAssetService, isWebImageAssetRef } from './webImageAssets';

export interface SDWebUIExecuteOptions {
  endpoint?: string;
  checkpoint?: string;
  steps?: number;
  cfg?: number;
  sampler?: string;
  signal?: AbortSignal;
}

function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function asBase64Image(source: string, signal?: AbortSignal): Promise<string> {
  const directData = source.match(/^data:image\/[^;,]+;base64,([\s\S]+)$/i);
  if (directData) return directData[1];

  const blob = isWebImageAssetRef(source)
    ? await WebImageAssetService.getBlob(source, 'original')
    : await fetch(source, { signal }).then((response) => {
        if (!response.ok) throw new Error(`参考图读取失败 (HTTP ${response.status})`);
        return response.blob();
      });
  if (!blob) throw new Error('参考图资产不存在或已失效');
  if (signal?.aborted) throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
  return base64FromBytes(new Uint8Array(await blob.arrayBuffer()));
}

async function readError(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  if (!text) return `HTTP ${response.status} ${response.statusText}`.trim();
  try {
    const json = JSON.parse(text);
    const message = json?.detail || json?.error || json?.message;
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 500);
  } catch {}
  return text.replace(/\s+/g, ' ').trim().slice(0, 500);
}

export class SDWebUIService {
  static async testConnection(endpoint: string, signal?: AbortSignal): Promise<void> {
    const baseUrl = endpoint.replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/sdapi/v1/options`, {
      method: 'GET',
      signal: signal || AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      throw new Error(`SD-WebUI API 探测失败: HTTP ${response.status} ${response.statusText}`.trim());
    }
    const settings = await response.json().catch(() => null);
    if (!settings || typeof settings !== 'object') {
      throw new Error('SD-WebUI 返回了无效的 /sdapi/v1/options 响应');
    }
  }

  static async execute(
    params: ImageGenerationParams,
    options: SDWebUIExecuteOptions = {},
    onProgress?: (progress: number, statusText: string) => void
  ): Promise<{ imageUrl: string; effectiveRatio: AspectRatio; effectiveResolution?: ImageResolution; format: 'png'; simulated: boolean }> {
    const endpoint = (options.endpoint || 'http://127.0.0.1:7860').replace(/\/+$/, '');
    const ratio = params.aspectRatio || '1:1';
    const refs = (params.referenceImages || [])
      .map((reference, index) => ({ reference, index }))
      .sort((a, b) => (a.reference.order ?? a.index + 1) - (b.reference.order ?? b.index + 1))
      .map(({ reference }) => reference);

    if (refs.length > 1) {
      throw new Error('SD-WebUI / Forge 原生 img2img 只支持单张参考图；多参考图请切换 ComfyUI。');
    }
    if (params.maskDataUrl && !params.sourceImageUrl) {
      throw new Error('SD-WebUI 蒙版编辑需要同时提供原图。');
    }

    const resolution = params.resolution || '1K';
    const { width, height } = dimensionsForResolution(ratio, resolution);
    const sourceImage = refs[0]?.imageUrl || params.sourceImageUrl;
    const useInpaint = Boolean(params.maskDataUrl && sourceImage);
    const isImg2Img = Boolean(sourceImage);
    const payload: Record<string, unknown> = {
      prompt: params.prompt,
      negative_prompt: params.negativePrompt || '',
      width,
      height,
      steps: params.comfyuiSteps || options.steps || 20,
      cfg_scale: params.comfyuiCfg ?? options.cfg ?? 7,
      sampler_name: params.comfyuiSampler || options.sampler || 'Euler',
      seed: params.seed ?? -1,
      batch_size: 1,
      n_iter: 1,
      send_images: true,
      save_images: true,
      ...(options.checkpoint?.trim() ? { override_settings: { sd_model_checkpoint: options.checkpoint.trim() } } : {}),
    };

    if (isImg2Img) {
      onProgress?.(15, '[SD-WebUI] 正在准备参考图...');
      payload.init_images = [await asBase64Image(sourceImage!, options.signal)];
      payload.denoising_strength = params.denoisingStrength ?? (useInpaint ? 1 : 0.75);
      if (useInpaint) {
        payload.mask = await asBase64Image(params.maskDataUrl!, options.signal);
        payload.inpainting_fill = 0;
        payload.inpaint_full_res = true;
        payload.inpaint_full_res_padding = 32;
        payload.mask_blur = 4;
        payload.inpainting_mask_invert = 0;
      }
    }

    const route = useInpaint || isImg2Img ? 'img2img' : 'txt2img';
    onProgress?.(35, `[SD-WebUI] 正在提交 ${route} 请求...`);
    const response = await fetch(`${endpoint}/sdapi/v1/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options.signal || AbortSignal.timeout(180_000),
    });
    if (!response.ok) {
      throw new Error(`SD-WebUI ${route} 失败: ${await readError(response)}`);
    }

    const result = await response.json().catch(() => null);
    const image = Array.isArray(result?.images) ? result.images.find((entry: unknown) => typeof entry === 'string' && entry.trim()) : undefined;
    if (!image) throw new Error('SD-WebUI 返回成功，但响应中没有生成图片');
    onProgress?.(100, '[SD-WebUI] 图像生成完成');
    return {
      imageUrl: image.startsWith('data:image/') ? image : `data:image/png;base64,${image.replace(/^data:[^,]*,/, '')}`,
      effectiveRatio: ratio,
      effectiveResolution: resolution,
      format: 'png',
      simulated: result?.canvas_mock === true,
    };
  }
}
