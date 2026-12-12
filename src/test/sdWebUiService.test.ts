import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { AIService } from '../services/api';
import { SDWebUIService } from '../services/sdWebUiService';
import { useSettingsStore } from '../store/settingsStore';

const params = {
  prompt: 'A stone observatory beneath a clear night sky',
  negativePrompt: 'blur, watermark',
  aspectRatio: '16:9' as const,
  quality: 'high' as const,
  outputFormat: 'png' as const,
  model: 'local-checkpoint',
  comfyuiSteps: 28,
  comfyuiCfg: 8,
  comfyuiSampler: 'DPM++ 2M',
  seed: 1234,
};

const require = createRequire(import.meta.url);
const { createMockSDWebUIServer } = require('../../tools/mock-sd-webui.cjs') as {
  createMockSDWebUIServer: () => {
    state: { txt2img: unknown[]; img2img: unknown[] };
    listen: (port?: number) => Promise<string>;
    close: () => Promise<void>;
  };
};
const runningMocks: Array<ReturnType<typeof createMockSDWebUIServer>> = [];

describe('SD-WebUI / Forge local generation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await Promise.all(runningMocks.splice(0).map((mock) => mock.close()));
  });

  it('sends txt2img parameters to the local API and returns the image as PNG data', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ images: ['aGVsbG8='] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const progress: number[] = [];

    const result = await SDWebUIService.execute(params, {
      endpoint: 'http://127.0.0.1:7860/',
      checkpoint: 'studio.safetensors',
    }, (value) => progress.push(value));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:7860/sdapi/v1/txt2img');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      prompt: params.prompt,
      negative_prompt: params.negativePrompt,
      width: 1080,
      height: 608,
      steps: 28,
      cfg_scale: 8,
      sampler_name: 'DPM++ 2M',
      seed: 1234,
      override_settings: { sd_model_checkpoint: 'studio.safetensors' },
    });
    expect(result).toMatchObject({
      imageUrl: 'data:image/png;base64,aGVsbG8=',
      effectiveRatio: '16:9',
      format: 'png',
    });
    expect(progress.at(-1)).toBe(100);
  });

  it('routes one reference and a mask through img2img with inpaint options', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ images: ['Z2VuZXJhdGVk'] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const source = 'data:image/png;base64,c291cmNl';
    const mask = 'data:image/png;base64,bWFzaw==';

    await SDWebUIService.execute({
      ...params,
      referenceImages: [{ id: 'ref', sourceNodeId: 'source', imageUrl: source, role: 'composition', weight: 1, order: 1 }],
      sourceImageUrl: source,
      maskDataUrl: mask,
      denoisingStrength: 0.65,
    }, { endpoint: 'http://127.0.0.1:7860' });

    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:7860/sdapi/v1/img2img');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.init_images).toEqual(['c291cmNl']);
    expect(body.mask).toBe('bWFzaw==');
    expect(body.denoising_strength).toBe(0.65);
    expect(body).toMatchObject({ inpainting_fill: 0, inpaint_full_res: true, inpaint_full_res_padding: 32, inpainting_mask_invert: 0 });
  });

  it('rejects unsupported multi-reference input rather than silently dropping references', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(SDWebUIService.execute({
      ...params,
      referenceImages: [
        { id: 'one', sourceNodeId: 'one', imageUrl: 'data:image/png;base64,MQ==', role: 'style', weight: 1, order: 1 },
        { id: 'two', sourceNodeId: 'two', imageUrl: 'data:image/png;base64,Mg==', role: 'composition', weight: 1, order: 2 },
      ],
    })).rejects.toThrow('只支持单张参考图');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes local SD-WebUI mode without falling through to a configured cloud API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ images: ['bG9jYWw='] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await AIService.generateImage(params, {
      engineMode: 'local',
      localEngineType: 'sd-webui',
      localEndpoint: 'http://127.0.0.1:7860',
      apiKey: 'must-not-be-used',
      baseUrl: 'not a valid cloud URL',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:7860/sdapi/v1/txt2img');
    expect(result.imageUrl).toBe('data:image/png;base64,bG9jYWw=');
    expect(result.revisedPrompt).toContain('SD-WebUI 本地算力');
  });

  it('tests the SD-WebUI API route instead of treating any HTTP server as a model server', async () => {
    useSettingsStore.setState({ localEngineType: 'sd-webui', localEndpoint: 'http://127.0.0.1:7860' });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sd_model_checkpoint: 'test.safetensors' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await useSettingsStore.getState().testLocalConnection();

    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:7860/sdapi/v1/options', expect.any(Object));
    expect(result.ok).toBe(true);
    expect(result.message).toContain('SD-WebUI / Forge API 已连通');
  });

  it('runs a real local HTTP integration against the no-model SD-WebUI simulator', async () => {
    const mock = createMockSDWebUIServer();
    runningMocks.push(mock);
    const endpoint = await mock.listen();

    const result = await AIService.generateImage(params, {
      engineMode: 'local',
      localEngineType: 'sd-webui',
      localEndpoint: endpoint,
    });

    expect(mock.state.txt2img).toHaveLength(1);
    expect(result.isSimulation).toBe(true);
    expect(result.imageUrl).toContain('data:image/png;base64,');
    expect(result.revisedPrompt).toContain('SD-WebUI 本地算力');
  });
});
