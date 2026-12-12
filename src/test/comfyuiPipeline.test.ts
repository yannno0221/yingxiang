import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { ComfyUIService } from '../services/comfyuiService';
import { AIService } from '../services/api';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import { ImageCacheService } from '../services/imageCache';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createMockComfyUIServer } = require('../../tools/mock-comfyui.cjs') as {
  createMockComfyUIServer: () => {
    state: { workflows: Array<Record<string, any>> };
    listen: (port?: number) => Promise<string>;
    close: () => Promise<void>;
  };
};
const mockServers: Array<ReturnType<typeof createMockComfyUIServer>> = [];

describe('ComfyUI Local Workflow WebSocket & Execution Pipeline', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await Promise.all(mockServers.splice(0).map((server) => server.close()));
  });

  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
    useSettingsStore.setState({
      engineMode: 'cloud',
      localEngineType: 'comfyui',
      localEndpoint: 'http://127.0.0.1:8188',
      comfyuiCheckpoint: 'v1-5-pruned-emaonly.safetensors',
      comfyuiSteps: 20,
      comfyuiCfg: 7.0,
      comfyuiSampler: 'euler',
      comfyuiScheduler: 'normal',
    });
  });

  it('should map aspect ratios to standard ComfyUI latent pixel resolutions', () => {
    expect(ComfyUIService.getResolutionForRatio('1:1')).toEqual({ width: 1024, height: 1024 });
    expect(ComfyUIService.getResolutionForRatio('16:9')).toEqual({ width: 1344, height: 768 });
    expect(ComfyUIService.getResolutionForRatio('9:16')).toEqual({ width: 768, height: 1344 });
    expect(ComfyUIService.getResolutionForRatio('4:3')).toEqual({ width: 1152, height: 864 });
    expect(ComfyUIService.getResolutionForRatio('21:9')).toEqual({ width: 1536, height: 640 });
    expect(ComfyUIService.getResolutionForRatio('auto')).toEqual({ width: 1024, height: 1024 });
    expect(ComfyUIService.getResolutionForRatio('1:1', '4K')).toEqual({ width: 2880, height: 2880 });
    expect(ComfyUIService.getResolutionForRatio('16:9', '4K')).toEqual({ width: 3840, height: 2160 });
  });

  it('should construct valid Text-to-Image ComfyUI API Prompt workflow graph', () => {
    const workflow = ComfyUIService.buildTextToImageWorkflow({
      prompt: 'Cyberpunk rainy alleyway at night',
      negativePrompt: 'blurry, watermark',
      ratio: '16:9',
      checkpoint: 'sd_xl_base_1.0.safetensors',
      steps: 25,
      cfg: 8.0,
      sampler: 'dpmpp_2m_karras',
      scheduler: 'karras',
      seed: 123456,
    });

    // Check node 3: KSampler
    expect(workflow['3']).toBeDefined();
    expect(workflow['3'].class_type).toBe('KSampler');
    expect(workflow['3'].inputs.steps).toBe(25);
    expect(workflow['3'].inputs.cfg).toBe(8.0);
    expect(workflow['3'].inputs.sampler_name).toBe('dpmpp_2m_karras');
    expect(workflow['3'].inputs.scheduler).toBe('karras');
    expect(workflow['3'].inputs.seed).toBe(123456);

    // Check node 4: CheckpointLoaderSimple
    expect(workflow['4'].class_type).toBe('CheckpointLoaderSimple');
    expect(workflow['4'].inputs.ckpt_name).toBe('sd_xl_base_1.0.safetensors');

    // Check node 5: EmptyLatentImage
    expect(workflow['5'].class_type).toBe('EmptyLatentImage');
    expect(workflow['5'].inputs.width).toBe(1344);
    expect(workflow['5'].inputs.height).toBe(768);

    // Check node 6 & 7: CLIP Text Encoders
    expect(workflow['6'].inputs.text).toBe('Cyberpunk rainy alleyway at night');
    expect(workflow['7'].inputs.text).toBe('blurry, watermark');

    // Check node 8 & 9: VAE Decode and Save Image
    expect(workflow['8'].class_type).toBe('VAEDecode');
    expect(workflow['9'].class_type).toBe('SaveImage');
    expect(workflow['9'].inputs.filename_prefix).toBe('InfiniteCanvas');
  });

  it('should construct valid Image-to-Image ComfyUI API Prompt workflow with LoadImage & VAEEncode', () => {
    const workflow = ComfyUIService.buildImageToImageWorkflow({
      prompt: 'Evolve into futuristic glass architecture',
      sourceImageName: 'input_reference_test.png',
      ratio: '1:1',
      denoisingStrength: 0.65,
    });

    expect(workflow['10']).toBeDefined();
    expect(workflow['10'].class_type).toBe('LoadImage');
    expect(workflow['10'].inputs.image).toBe('input_reference_test.png');

    expect(workflow['11']).toBeDefined();
    expect(workflow['11'].class_type).toBe('VAEEncode');
    expect(workflow['11'].inputs.pixels).toEqual(['10', 0]);

    // KSampler should use latent_image from VAEEncode (11) with denoise 0.65
    expect(workflow['3'].inputs.latent_image).toEqual(['11', 0]);
    expect(workflow['3'].inputs.denoise).toBe(0.65);
  });

  it('builds a masked inpaint workflow that targets the white annotated region', () => {
    const workflow = ComfyUIService.buildImageInpaintWorkflow({
      prompt: 'Replace the marked region with a silver emblem',
      sourceImageName: 'source.png',
      maskImageName: 'mask.png',
      ratio: '1:1',
      denoisingStrength: 0.6,
    });

    expect(workflow['12'].class_type).toBe('LoadImage');
    expect(workflow['12'].inputs.image).toBe('mask.png');
    expect(workflow['13']).toMatchObject({ class_type: 'ImageToMask', inputs: { image: ['12', 0], channel: 'red' } });
    expect(workflow['11']).toMatchObject({ class_type: 'VAEEncodeForInpaint', inputs: { pixels: ['10', 0], mask: ['13', 0], grow_mask_by: 6 } });
    expect(workflow['3'].inputs.latent_image).toEqual(['11', 0]);
    expect(workflow['3'].inputs.denoise).toBe(0.6);
  });

  it('aborts the local simulation promptly when generation is cancelled', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('local service offline')));
    const controller = new AbortController();
    const execution = ComfyUIService.execute(
      { prompt: 'cancel me', aspectRatio: '1:1', quality: 'high', outputFormat: 'png', model: 'comfyui' },
      { endpoint: 'http://127.0.0.1:8188', signal: controller.signal }
    );
    setTimeout(() => controller.abort(), 25);
    await expect(execution).rejects.toMatchObject({ name: 'AbortError' });
    vi.unstubAllGlobals();
  });

  it('marks the built-in offline sample as a simulation result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('mock ComfyUI offline')));
    const progressLog: Array<{ progress: number; text: string }> = [];

    const result = await ComfyUIService.execute(
      {
        prompt: 'Futuristic floating city in clouds, 8k masterpiece',
        aspectRatio: '16:9',
        quality: 'high',
        outputFormat: 'png',
        model: 'comfyui',
        comfyuiSteps: 20,
        comfyuiSampler: 'euler',
      },
      {
        endpoint: 'http://127.0.0.1:8188',
      },
      (progress, text) => {
        progressLog.push({ progress, text });
      }
    );

    expect(result).toBeDefined();
    expect(result.imageUrl).toBeDefined();
    expect(result.engine).toBe('comfyui');
    expect(result.simulated).toBe(true);
    expect(result.imageUrl).toMatch(/^data:image\/svg\+xml/);
    expect(result.effectiveRatio).toBe('16:9');
    expect(progressLog.length).toBeGreaterThanOrEqual(4);
    expect(progressLog.some((p) => p.text.includes('KSampler'))).toBe(true);
    expect(progressLog[progressLog.length - 1].progress).toBe(100);
  });

  it('does not report a reachable non-Comfy endpoint as a successful connection', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('not comfy', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    useSettingsStore.setState({ localEngineType: 'comfyui', localEndpoint: 'http://127.0.0.1:8188' });

    const result = await useSettingsStore.getState().testLocalConnection();

    expect(result.ok).toBe(false);
    expect(result.message).toContain('HTTP 404');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should surface live ComfyUI failures instead of returning a simulated success', async () => {
    const originalFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    const liveSpy = vi.spyOn(ComfyUIService as any, 'executeLiveComfyUI').mockRejectedValueOnce(new Error('checkpoint missing'));

    await expect(ComfyUIService.execute({ prompt: 'live failure', aspectRatio: '1:1', quality: 'standard', outputFormat: 'png', model: 'comfyui' }, { endpoint: 'http://127.0.0.1:8188' })).rejects.toThrow('checkpoint missing');
    expect(liveSpy).toHaveBeenCalled();

    vi.stubGlobal('fetch', originalFetch);
    liveSpy.mockRestore();
  });

  it('should route AIService.generateImage to ComfyUI when engineMode is local', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('mock ComfyUI offline')));
    const progressLog: Array<{ progress: number; statusText: string }> = [];

    const res = await AIService.generateImage(
      {
        prompt: 'An ancient temple in bamboo forest',
        aspectRatio: '4:3',
        quality: 'high',
        outputFormat: 'png',
        model: 'comfyui',
      },
      {
        engineMode: 'local',
        localEngineType: 'comfyui',
        localEndpoint: 'http://127.0.0.1:8188',
        comfyuiSteps: 25,
      },
      (progress, statusText) => {
        progressLog.push({ progress, statusText });
      }
    );

    expect(res).toBeDefined();
    expect(res.imageUrl).toBeDefined();
    expect(res.effectiveRatio).toBe('4:3');
    expect(res.isSimulation).toBe(true);
    expect(res.revisedPrompt).toContain('[ComfyUI 仿真测试结果]');
    expect(progressLog.length).toBeGreaterThan(0);
  });

  it('should allow node-level engineMode override in canvasStore.triggerGeneration', async () => {
    // Global setting is 'cloud'
    useSettingsStore.setState({ engineMode: 'cloud' });

    // Create a node with local ComfyUI override
    const nodeId = useCanvasStore.getState().addNode({
      prompt: 'Neon cyber warrior in rain',
      title: 'ComfyUI 测试节点',
    });

    // Set node params to local ComfyUI with 28 steps
    useCanvasStore.getState().updateNodeParams(nodeId, {
      engineMode: 'local',
      comfyuiSteps: 28,
      comfyuiSampler: 'dpmpp_2m_karras',
    });

    const nodeBefore = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    expect(nodeBefore.data.params.engineMode).toBe('local');
    expect(nodeBefore.data.params.comfyuiSteps).toBe(28);

    // Trigger generation on this node
    await useCanvasStore.getState().triggerGeneration(nodeId);

    const nodeAfter = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    expect(nodeAfter.data.status).toBe('success');
    expect(nodeAfter.data.resultImageUrl).toBeDefined();
    expect(nodeAfter.data.variations?.length).toBe(1);
  }, 20000);

  it('runs the canvas generation and result persistence path against the no-model mock service', async () => {
    // Exercise the REST history polling fallback in jsdom. WebSocket's native
    // Node event target is intentionally disabled here because jsdom uses a
    // different Event constructor. The protocol WebSocket flow has a separate
    // Node-environment integration test.
    vi.stubGlobal('WebSocket', undefined);
    const mock = createMockComfyUIServer();
    mockServers.push(mock);
    const endpoint = await mock.listen();
    const cacheImage = vi.spyOn(ImageCacheService, 'cacheImage').mockImplementation(async (key, imageUrl) => `mock-image://${key}`);
    useProjectStore.setState({ activeProject: null, activeProjectId: null });
    useSettingsStore.setState({
      engineMode: 'local',
      localEngineType: 'comfyui',
      localEndpoint: endpoint,
      comfyuiCheckpoint: 'mock.safetensors',
    });
    const nodeId = useCanvasStore.getState().addNode({ title: '模拟端到端节点', prompt: 'A paper kite in the sky' });
    await useCanvasStore.getState().triggerGeneration(nodeId);

    const node = useCanvasStore.getState().nodes.find((item) => item.id === nodeId)!;
    expect(node.data.status).toBe('success');
    expect(node.data.isSimulation).toBe(true);
    expect(node.data.resultImageUrl).toBe(`mock-image://${nodeId}`);
    expect(node.data.resultPrompt).toBe('A paper kite in the sky');
    expect(node.data.variations).toHaveLength(1);
    expect(node.data.variations?.[0].isSimulation).toBe(true);
    expect(cacheImage).toHaveBeenCalledWith(nodeId, `${endpoint}/view?filename=mock-generated.png&subfolder=&type=output`);
    expect(mock.state.workflows).toHaveLength(1);
  }, 20000);
});
