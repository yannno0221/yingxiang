import { AspectRatio, ImageGenerationParams, ImageResolution } from '../types';
import { dimensionsForResolution } from './imageCapabilities';
import { WebImageAssetService, isWebImageAssetRef } from './webImageAssets';
import { PlaceholderGenerator } from './placeholderGenerator';

export interface ComfyUIWorkflowNode {
  inputs: Record<string, any>;
  class_type: string;
  _meta?: { title: string };
}

export type ComfyUIWorkflowPrompt = Record<string, ComfyUIWorkflowNode>;

export interface ComfyUIExecuteOptions {
  endpoint?: string;
  checkpoint?: string;
  steps?: number;
  cfg?: number;
  sampler?: string;
  scheduler?: string;
  signal?: AbortSignal;
}

export interface ComfyUIResult {
  imageUrl: string;
  promptId: string;
  effectiveRatio: AspectRatio;
  format: string;
  engine: 'comfyui';
  simulated?: boolean;
}

export class ComfyUIService {
  private static uploadSequence = 0;
  /**
   * Maps aspect ratio to ComfyUI empty latent pixel resolution.
   */
  static getResolutionForRatio(ratio: AspectRatio, resolution: ImageResolution = '1K'): { width: number; height: number } {
    if (resolution !== '1K') return dimensionsForResolution(ratio, resolution);
    switch (ratio) {
      case '16:9':
        return { width: 1344, height: 768 };
      case '9:16':
        return { width: 768, height: 1344 };
      case '4:3':
        return { width: 1152, height: 864 };
      case '3:4':
        return { width: 864, height: 1152 };
      case '3:2':
        return { width: 1216, height: 832 };
      case '2:3':
        return { width: 832, height: 1216 };
      case '21:9':
        return { width: 1536, height: 640 };
      case '1:1':
      case 'auto':
      default:
        return { width: 1024, height: 1024 };
    }
  }

  /**
   * Builds standard Text-to-Image (txt2img) ComfyUI API Prompt workflow.
   */
  static buildTextToImageWorkflow(
    params: {
      prompt: string;
      negativePrompt?: string;
      ratio: AspectRatio;
      resolution?: ImageResolution;
      checkpoint?: string;
      steps?: number;
      cfg?: number;
      sampler?: string;
      scheduler?: string;
      seed?: number;
    }
  ): ComfyUIWorkflowPrompt {
    const { width, height } = this.getResolutionForRatio(params.ratio, params.resolution);
    const ckpt = params.checkpoint?.trim() || 'v1-5-pruned-emaonly.safetensors';
    const steps = params.steps || 20;
    const cfg = params.cfg ?? 7.0;
    const samplerName = params.sampler || 'euler';
    const scheduler = params.scheduler || 'normal';
    const seed = params.seed ?? Math.floor(Math.random() * 1000000000);
    const negPrompt =
      params.negativePrompt ||
      'text, watermark, blurry, low quality, artifacts, distorted, disfigured, malformed';

    return {
      '3': {
        class_type: 'KSampler',
        inputs: {
          seed,
          steps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise: 1,
          model: ['4', 0],
          positive: ['6', 0],
          negative: ['7', 0],
          latent_image: ['5', 0],
        },
        _meta: { title: 'KSampler' },
      },
      '4': {
        class_type: 'CheckpointLoaderSimple',
        inputs: {
          ckpt_name: ckpt,
        },
        _meta: { title: 'Load Checkpoint' },
      },
      '5': {
        class_type: 'EmptyLatentImage',
        inputs: {
          width,
          height,
          batch_size: 1,
        },
        _meta: { title: 'Empty Latent Image' },
      },
      '6': {
        class_type: 'CLIPTextEncode',
        inputs: {
          text: params.prompt,
          clip: ['4', 1],
        },
        _meta: { title: 'CLIP Text Encode (Prompt)' },
      },
      '7': {
        class_type: 'CLIPTextEncode',
        inputs: {
          text: negPrompt,
          clip: ['4', 1],
        },
        _meta: { title: 'CLIP Text Encode (Negative Prompt)' },
      },
      '8': {
        class_type: 'VAEDecode',
        inputs: {
          samples: ['3', 0],
          vae: ['4', 2],
        },
        _meta: { title: 'VAE Decode' },
      },
      '9': {
        class_type: 'SaveImage',
        inputs: {
          filename_prefix: 'InfiniteCanvas',
          images: ['8', 0],
        },
        _meta: { title: 'Save Image' },
      },
    };
  }

  /**
   * Builds Multi-Reference Conditioning / LatentBlend ComfyUI API Prompt workflow.
   * Loads reference images in a deterministic user-defined order.
   */
  static buildMultiReferenceWorkflow(
    params: {
      prompt: string;
      negativePrompt?: string;
      referenceItems: Array<{ fileName: string; order?: number; role?: string; weight?: number }>;
      ratio: AspectRatio;
      checkpoint?: string;
      steps?: number;
      cfg?: number;
      sampler?: string;
      scheduler?: string;
      seed?: number;
    }
  ): ComfyUIWorkflowPrompt {
    const ckpt = params.checkpoint?.trim() || 'v1-5-pruned-emaonly.safetensors';
    const steps = params.steps || 20;
    const cfg = params.cfg ?? 7.0;
    const samplerName = params.sampler || 'euler';
    const scheduler = params.scheduler || 'normal';
    const seed = params.seed ?? Math.floor(Math.random() * 1000000000);
    const negPrompt =
      params.negativePrompt ||
      'text, watermark, blurry, low quality, artifacts, distorted, disfigured';

    const orderedItems = params.referenceItems
      .map((item, index) => ({ item, index }))
      .sort((a, b) => (a.item.order ?? a.index + 1) - (b.item.order ?? b.index + 1))
      .map(({ item }) => item);
    const promptText = `${params.prompt} [Ordered inputs: ${orderedItems.map((_, index) => `image ${index + 1} (图${index + 1})`).join(', ')}]`;

    const workflow: ComfyUIWorkflowPrompt = {
      '4': {
        class_type: 'CheckpointLoaderSimple',
        inputs: { ckpt_name: ckpt },
        _meta: { title: 'Load Checkpoint' },
      },
      '6': {
        class_type: 'CLIPTextEncode',
        inputs: { text: promptText, clip: ['4', 1] },
        _meta: { title: 'CLIP Text Encode (Prompt with Multi-Reference)' },
      },
      '7': {
        class_type: 'CLIPTextEncode',
        inputs: { text: negPrompt, clip: ['4', 1] },
        _meta: { title: 'CLIP Text Encode (Negative Prompt)' },
      },
      '8': {
        class_type: 'VAEDecode',
        inputs: { samples: ['3', 0], vae: ['4', 2] },
        _meta: { title: 'VAE Decode' },
      },
      '9': {
        class_type: 'SaveImage',
        inputs: { filename_prefix: 'InfiniteCanvas_Blended', images: ['8', 0] },
        _meta: { title: 'Save Image' },
      },
    };

    const refItems = orderedItems;
    if (refItems.length >= 2) {
      const encodedNodeIds: number[] = [];
      for (const [index, reference] of refItems.entries()) {
        const loadNodeId = 10 + index * 2;
        const encodeNodeId = loadNodeId + 1;
        workflow[String(loadNodeId)] = {
          class_type: 'LoadImage',
          inputs: { image: reference.fileName },
          _meta: { title: `Load Reference ${index + 1} (图${index + 1})` },
        };
        workflow[String(encodeNodeId)] = {
          class_type: 'VAEEncode',
          inputs: { pixels: [String(loadNodeId), 0], vae: ['4', 2] },
          _meta: { title: `VAE Encode Reference ${index + 1}` },
        };
        encodedNodeIds.push(encodeNodeId);
      }

      // Blend each additional reference into the running average. The
      // 1/(index+1) factor gives each connected input equal influence.
      const firstBlendNodeId = 10 + refItems.length * 2;
      let latentNodeId = firstBlendNodeId;
      for (let index = 1; index < encodedNodeIds.length; index += 1) {
        const blendNodeId = firstBlendNodeId + index - 1;
        workflow[String(blendNodeId)] = {
          class_type: 'LatentBlend',
          inputs: {
            samples1: [String(index === 1 ? encodedNodeIds[0] : latentNodeId), 0],
            samples2: [String(encodedNodeIds[index]), 0],
            blend_factor: 1 / (index + 1),
          },
          _meta: { title: `Latent Blend References 1-${index + 1}` },
        };
        latentNodeId = blendNodeId;
      }

      workflow['3'] = {
        class_type: 'KSampler',
        inputs: {
          seed,
          steps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise: 0.75,
          model: ['4', 0],
          positive: ['6', 0],
          negative: ['7', 0],
          latent_image: [String(latentNodeId), 0],
        },
        _meta: { title: 'KSampler' },
      };
    } else {
      const singleRef = refItems[0] || { fileName: 'input.png' };
      workflow['10'] = {
        class_type: 'LoadImage',
        inputs: { image: singleRef.fileName },
        _meta: { title: `Load Reference (图一)` },
      };
      workflow['11'] = {
        class_type: 'VAEEncode',
        inputs: { pixels: ['10', 0], vae: ['4', 2] },
        _meta: { title: 'VAE Encode' },
      };
      workflow['3'] = {
        class_type: 'KSampler',
        inputs: {
          seed,
          steps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise: 0.75,
          model: ['4', 0],
          positive: ['6', 0],
          negative: ['7', 0],
          latent_image: ['11', 0],
        },
        _meta: { title: 'KSampler' },
      };
    }

    return workflow;
  }

  /**
   * Builds Image-to-Image (img2img) ComfyUI API Prompt workflow.
   */
  static buildImageToImageWorkflow(
    params: {
      prompt: string;
      negativePrompt?: string;
      sourceImageName: string;
      ratio: AspectRatio;
      checkpoint?: string;
      steps?: number;
      cfg?: number;
      sampler?: string;
      scheduler?: string;
      denoisingStrength?: number;
      seed?: number;
    }
  ): ComfyUIWorkflowPrompt {
    const ckpt = params.checkpoint?.trim() || 'v1-5-pruned-emaonly.safetensors';
    const steps = params.steps || 20;
    const cfg = params.cfg ?? 7.0;
    const samplerName = params.sampler || 'euler';
    const scheduler = params.scheduler || 'normal';
    const seed = params.seed ?? Math.floor(Math.random() * 1000000000);
    const denoise = params.denoisingStrength ?? 0.75;
    const negPrompt =
      params.negativePrompt ||
      'text, watermark, blurry, low quality, artifacts, distorted, disfigured';

    return {
      '3': {
        class_type: 'KSampler',
        inputs: {
          seed,
          steps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise,
          model: ['4', 0],
          positive: ['6', 0],
          negative: ['7', 0],
          latent_image: ['11', 0],
        },
        _meta: { title: 'KSampler' },
      },
      '4': {
        class_type: 'CheckpointLoaderSimple',
        inputs: {
          ckpt_name: ckpt,
        },
        _meta: { title: 'Load Checkpoint' },
      },
      '6': {
        class_type: 'CLIPTextEncode',
        inputs: {
          text: params.prompt,
          clip: ['4', 1],
        },
        _meta: { title: 'CLIP Text Encode (Prompt)' },
      },
      '7': {
        class_type: 'CLIPTextEncode',
        inputs: {
          text: negPrompt,
          clip: ['4', 1],
        },
        _meta: { title: 'CLIP Text Encode (Negative Prompt)' },
      },
      '8': {
        class_type: 'VAEDecode',
        inputs: {
          samples: ['3', 0],
          vae: ['4', 2],
        },
        _meta: { title: 'VAE Decode' },
      },
      '9': {
        class_type: 'SaveImage',
        inputs: {
          filename_prefix: 'InfiniteCanvas_i2i',
          images: ['8', 0],
        },
        _meta: { title: 'Save Image' },
      },
      '10': {
        class_type: 'LoadImage',
        inputs: {
          image: params.sourceImageName,
        },
        _meta: { title: 'Load Image' },
      },
      '11': {
        class_type: 'VAEEncode',
        inputs: {
          pixels: ['10', 0],
          vae: ['4', 2],
        },
        _meta: { title: 'VAE Encode' },
      },
    };
  }

  static buildImageInpaintWorkflow(params: {
    prompt: string;
    negativePrompt?: string;
    sourceImageName: string;
    maskImageName: string;
    maskGrowPixels?: number;
    ratio: AspectRatio;
    checkpoint?: string;
    steps?: number;
    cfg?: number;
    sampler?: string;
    scheduler?: string;
    denoisingStrength?: number;
    seed?: number;
  }): ComfyUIWorkflowPrompt {
    const workflow = this.buildImageToImageWorkflow({ ...params, sourceImageName: params.sourceImageName });
    workflow['12'] = {
      class_type: 'LoadImage',
      inputs: { image: params.maskImageName },
      _meta: { title: 'Load Annotation Mask' },
    };
    workflow['13'] = {
      class_type: 'ImageToMask',
      inputs: { image: ['12', 0], channel: 'red' },
      _meta: { title: 'Read Annotated Region' },
    };
    workflow['11'] = {
      class_type: 'VAEEncodeForInpaint',
      inputs: { pixels: ['10', 0], vae: ['4', 2], mask: ['13', 0], grow_mask_by: params.maskGrowPixels ?? 6 },
      _meta: { title: 'Encode Annotated Region' },
    };
    workflow['3'].inputs.denoise = params.denoisingStrength ?? 0.75;
    return workflow;
  }

  /**
   * Uploads reference image to ComfyUI /upload/image.
   */
  static async uploadImage(endpoint: string, sourceImageUrl: string, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
    const blob = isWebImageAssetRef(sourceImageUrl)
      ? await WebImageAssetService.getBlob(sourceImageUrl, 'original')
      : await fetch(sourceImageUrl, { signal }).then((r) => { if (!r.ok) throw new Error('Source image fetch failed'); return r.blob(); });
    if (!blob) throw new Error('Source image asset is missing');
    const formData = new FormData();
    const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
    const filename = `canvas_ref_${Date.now()}_${++this.uploadSequence}_${Math.random().toString(36).slice(2, 8)}.${extension}`;
    formData.append('image', blob, filename);
    formData.append('overwrite', 'true');

    const res = await fetch(`${endpoint.replace(/\/+$/, '')}/upload/image`, {
      method: 'POST',
      body: formData,
      signal: signal || AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`ComfyUI image upload failed (HTTP ${res.status})`);
    const data = await res.json();
    const uploadedName = data.name || data.filename;
    if (typeof uploadedName !== 'string' || !uploadedName.trim()) throw new Error('ComfyUI upload response did not include an image filename');
    return uploadedName;
  }

  /**
   * Executes ComfyUI workflow with real-time WebSocket progress or smart offline simulation.
   */
  static async execute(
    params: ImageGenerationParams,
    options: ComfyUIExecuteOptions = {},
    onProgress?: (progress: number, statusText: string) => void
  ): Promise<ComfyUIResult> {
    const endpoint = (options.endpoint || 'http://127.0.0.1:8188').replace(/\/+$/, '');
    const ratio = params.aspectRatio || '1:1';
    if (options.signal?.aborted) throw options.signal.reason || new DOMException('The operation was aborted', 'AbortError');

    // 1. Probe if local ComfyUI service is truly reachable
    let isLive = false;
    let isMockService = false;
    try {
      const probe = await fetch(`${endpoint}/system_stats`, {
        method: 'GET',
        signal: options.signal || AbortSignal.timeout(1200),
      }).catch(() => null);
      if (probe && probe.ok) {
        isLive = true;
        const info = typeof probe.json === 'function' ? await probe.json().catch(() => null) : null;
        isMockService = info?.canvas_mock === true;
      }
    } catch {
      isLive = false;
    }

    if (options.signal?.aborted) throw options.signal.reason || new DOMException('The operation was aborted', 'AbortError');
    if (isLive) {
      // A reachable local engine must report its real error. Returning a simulated
      // image after a live failure would falsely mark a failed generation as success.
      const result = await this.executeLiveComfyUI(endpoint, params, options, onProgress);
      return isMockService ? { ...result, simulated: true } : result;
    }

    if (params.isOutpaint) throw new Error('本地 ComfyUI 暂不可用，无法扩图。');

    // 2. High-Fidelity Simulation Mode (when local service is offline or in test suite)
    return await this.simulateExecution(params, ratio, onProgress, options.signal);
  }

  /**
   * Live execution against actual ComfyUI instance via REST + WebSocket
   */
  private static async executeLiveComfyUI(
    endpoint: string,
    params: ImageGenerationParams,
    options: ComfyUIExecuteOptions,
    onProgress?: (progress: number, statusText: string) => void
  ): Promise<ComfyUIResult> {
    const clientId = `canvas_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const ratio = params.aspectRatio || '1:1';

    let workflow: ComfyUIWorkflowPrompt;
    if (params.maskDataUrl && params.sourceImageUrl) {
      onProgress?.(10, '[ComfyUI] 正在上传原图与区域标注蒙版...');
      const sourceImageName = await this.uploadImage(endpoint, params.sourceImageUrl, options.signal);
      const maskImageName = await this.uploadImage(endpoint, params.maskDataUrl, options.signal);
      workflow = this.buildImageInpaintWorkflow({
        prompt: params.prompt,
        negativePrompt: params.negativePrompt,
        sourceImageName,
        maskImageName,
        maskGrowPixels: params.isOutpaint ? 0 : undefined,
        ratio,
        checkpoint: options.checkpoint,
        steps: params.comfyuiSteps || options.steps,
        cfg: params.comfyuiCfg || options.cfg,
        sampler: params.comfyuiSampler || options.sampler,
        scheduler: params.comfyuiScheduler || options.scheduler,
        denoisingStrength: params.denoisingStrength,
        seed: params.seed,
      });
    } else if (params.referenceImages && params.referenceImages.length > 0) {
      onProgress?.(10, `[ComfyUI] 正在上传 ${params.referenceImages.length} 个多源参考图像至本地服务...`);
      const refItems: Array<{ fileName: string; order?: number }> = [];
      const orderedReferences = [...params.referenceImages].sort((a, b) => (a.order || 0) - (b.order || 0));
      for (const [index, ref] of orderedReferences.entries()) {
        const uploadedName = await this.uploadImage(endpoint, ref.imageUrl, options.signal);
        refItems.push({ fileName: uploadedName, order: index + 1 });
      }
      workflow = this.buildMultiReferenceWorkflow({
        prompt: params.prompt,
        negativePrompt: params.negativePrompt,
        referenceItems: refItems,
        ratio,
        checkpoint: options.checkpoint,
        steps: params.comfyuiSteps || options.steps,
        cfg: params.comfyuiCfg || options.cfg,
        sampler: params.comfyuiSampler || options.sampler,
        scheduler: params.comfyuiScheduler || options.scheduler,
        seed: params.seed,
      });
    } else if (params.sourceImageUrl) {
      onProgress?.(10, '[ComfyUI] 正在上传上游参考图像至本地服务...');
      const imageName = await this.uploadImage(endpoint, params.sourceImageUrl, options.signal);
      workflow = this.buildImageToImageWorkflow({
        prompt: params.prompt,
        negativePrompt: params.negativePrompt,
        sourceImageName: imageName,
        ratio,
        checkpoint: options.checkpoint,
        steps: params.comfyuiSteps || options.steps,
        cfg: params.comfyuiCfg || options.cfg,
        sampler: params.comfyuiSampler || options.sampler,
        scheduler: params.comfyuiScheduler || options.scheduler,
        denoisingStrength: params.denoisingStrength,
        seed: params.seed,
      });
    } else {
      workflow = this.buildTextToImageWorkflow({
        prompt: params.prompt,
        negativePrompt: params.negativePrompt,
        ratio,
        resolution: params.resolution,
        checkpoint: options.checkpoint,
        steps: params.comfyuiSteps || options.steps,
        cfg: params.comfyuiCfg || options.cfg,
        sampler: params.comfyuiSampler || options.sampler,
        scheduler: params.comfyuiScheduler || options.scheduler,
        seed: params.seed,
      });
    }

    onProgress?.(15, '[ComfyUI] 建立 WebSocket 实时流通道...');

    return new Promise(async (resolve, reject) => {
      let promptId = '';
      let ws: WebSocket | null = null;
      let timeoutTimer: any = null;

      let settled = false;
      const signal = options.signal;
      let abortHandler: (() => void) | undefined;
      const cleanup = () => {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        if (ws) {
          try { ws.close(); } catch {}
        }
        if (abortHandler) signal?.removeEventListener('abort', abortHandler);
      };
      abortHandler = () => {
        if (settled) return;
        cleanup();
        const abortError = signal?.reason || new DOMException('The operation was aborted', 'AbortError');
        if (promptId) {
          const body = JSON.stringify({ prompt_id: promptId });
          void fetch(`${endpoint}/interrupt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
          void fetch(`${endpoint}/queue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delete: [promptId] }) }).catch(() => {});
        }
        settled = true;
        reject(abortError);
      };
      if (signal?.aborted) { abortHandler(); return; }
      signal?.addEventListener('abort', abortHandler, { once: true });

      try {
        const wsUrl = endpoint.replace(/^http/, 'ws') + `/ws?clientId=${clientId}`;
        if (typeof WebSocket !== 'undefined') {
          ws = new WebSocket(wsUrl);

          ws.onmessage = (event) => {
            if (settled) return;
            try {
              if (typeof event.data !== 'string') return;
              const msg = JSON.parse(event.data);

              if (msg.type === 'status') {
                const remaining = msg.data?.status?.exec_info?.queue_remaining ?? 0;
                onProgress?.(20, `[ComfyUI] 任务排队中 (队列剩余: ${remaining})...`);
              } else if (msg.type === 'executing') {
                const nodeId = msg.data?.node;
                const nodeTitle = workflow[nodeId]?._meta?.title || `节点 #${nodeId}`;
                onProgress?.(30, `[ComfyUI] 正在执行: ${nodeTitle}...`);
              } else if (msg.type === 'progress') {
                const { value, max } = msg.data;
                const pct = Math.min(95, Math.max(30, Math.round((value / max) * 100)));
                onProgress?.(pct, `[ComfyUI] KSampler 采样中 (${value}/${max} 步, ${pct}%)...`);
              } else if (msg.type === 'executed' && msg.data?.prompt_id === promptId) {
                const output = msg.data?.output;
                if (output?.images && output.images.length > 0) {
                  const img = output.images[0];
                  const finalUrl = `${endpoint}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder || '')}&type=${encodeURIComponent(img.type || 'output')}`;
                  onProgress?.(100, '[ComfyUI] 图像生成完成');
                  cleanup();
                  settled = true;
                  resolve({
                    imageUrl: finalUrl,
                    promptId,
                    effectiveRatio: ratio,
                    format: 'png',
                    engine: 'comfyui',
                    simulated: false,
                  });
                }
              }
            } catch (e) {
              console.warn('[ComfyUIService] WebSocket message parse error:', e);
            }
          };
        }

        // Post workflow prompt to ComfyUI
        onProgress?.(25, '[ComfyUI] 提交任务至本地工作流调度队列...');
        const promptRes = await fetch(`${endpoint}/prompt`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: workflow, client_id: clientId }),
          signal: options.signal,
        });

        if (!promptRes.ok) {
          throw new Error(`ComfyUI 提交失败: HTTP ${promptRes.status}`);
        }

        const promptData = await promptRes.json();
        promptId = promptData.prompt_id;

        // Fallback polling in case WebSocket doesn't deliver or closes
        let pollCount = 0;
        const pollHistory = async () => {
          if (settled || signal?.aborted) return;
          if (pollCount++ > 60) {
            cleanup();
            settled = true;
            reject(new Error('ComfyUI 任务执行超时 (60s)'));
            return;
          }
          try {
            const histRes = await fetch(`${endpoint}/history/${promptId}`, { signal: options.signal });
            if (histRes.ok) {
              const histData = await histRes.json();
              if (histData[promptId]?.outputs) {
                const outputs = histData[promptId].outputs;
                for (const nodeId of Object.keys(outputs)) {
                  if (outputs[nodeId]?.images?.length > 0) {
                    const img = outputs[nodeId].images[0];
                    const finalUrl = `${endpoint}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder || '')}&type=${encodeURIComponent(img.type || 'output')}`;
                    onProgress?.(100, '[ComfyUI] 图像生成完成');
                    cleanup();
                    settled = true;
                    resolve({
                      imageUrl: finalUrl,
                      promptId,
                      effectiveRatio: ratio,
                      format: 'png',
                      engine: 'comfyui',
                      simulated: false,
                    });
                    return;
                  }
                }
              }
            }
          } catch {}
          if (!settled && !signal?.aborted) timeoutTimer = setTimeout(pollHistory, 1000);
        };

        timeoutTimer = setTimeout(pollHistory, 2000);
      } catch (err) {
        cleanup();
        settled = true;
        reject(err);
      }
    });
  }

  /**
   * High-Fidelity Simulation Mode
   */
  private static async simulateExecution(
    params: ImageGenerationParams,
    ratio: AspectRatio,
    onProgress?: (progress: number, statusText: string) => void,
    signal?: AbortSignal
  ): Promise<ComfyUIResult> {
    const isMultiRef = Boolean(params.referenceImages && params.referenceImages.length > 1);
    const steps = isMultiRef
      ? [
          { progress: 15, text: '[ComfyUI 8188] 正在加载 CheckpointLoaderSimple 权重模型...' },
          {
            progress: 35,
            text: `[ComfyUI 8188] 载入 ${params.referenceImages!.length} 路多源参考图并提取 CLIP 视觉特征向量...`,
          },
          { progress: 60, text: '[ComfyUI 8188] 按图一、图二顺序进行等权潜空间融合...' },
          {
            progress: 85,
            text: `[ComfyUI 8188] KSampler 扩散去噪采样中 (步数: ${params.comfyuiSteps || 20}, 采样器: ${params.comfyuiSampler || 'euler'})...`,
          },
          { progress: 100, text: '[ComfyUI 8188] 多源融合图像生成完成 (本地算力仿真模式)' },
        ]
      : [
          { progress: 15, text: '[ComfyUI 8188] 正在加载 CheckpointLoaderSimple 权重模型...' },
          { progress: 35, text: '[ComfyUI 8188] CLIPTextEncode 编译正/负向文本特征张量...' },
          { progress: 60, text: `[ComfyUI 8188] KSampler 采样中 (采样器: ${params.comfyuiSampler || 'euler'}, 12/20 步)...` },
          { progress: 85, text: '[ComfyUI 8188] VAEDecode 潜空间解码并输出至 SaveImage...' },
          { progress: 100, text: '[ComfyUI 8188] 图像生成完成 (本地算力仿真模式)' },
        ];

    for (const step of steps) {
      if (signal?.aborted) throw signal.reason || new DOMException('The operation was aborted', 'AbortError');
      onProgress?.(step.progress, step.text);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 200);
        const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(signal?.reason || new DOMException('The operation was aborted', 'AbortError')); };
        signal?.addEventListener('abort', abort, { once: true });
      });
    }

    return {
      imageUrl: PlaceholderGenerator.createSvg(params.prompt || 'ComfyUI simulation result', ratio),
      promptId: `comfy_sim_${Date.now()}`,
      effectiveRatio: ratio,
      format: 'svg',
      engine: 'comfyui',
      simulated: true,
    };
  }
}
