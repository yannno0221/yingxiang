// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { ComfyUIService } from '../services/comfyuiService';

const require = createRequire(import.meta.url);
const { createMockComfyUIServer } = require('../../tools/mock-comfyui.cjs') as {
  createMockComfyUIServer: (options?: { failUploadAt?: number }) => {
    state: {
      uploaded: string[];
      uploadClientFilenames: string[];
      workflows: Array<Record<string, any>>;
      interrupted: string[];
      queuedForRemoval: string[];
    };
    listen: (port?: number) => Promise<string>;
    close: () => Promise<void>;
  };
};

const mockedServices: Array<ReturnType<typeof createMockComfyUIServer>> = [];

function startMock(options?: { failUploadAt?: number }) {
  const service = createMockComfyUIServer(options);
  mockedServices.push(service);
  return service;
}

afterEach(async () => {
  await Promise.all(mockedServices.splice(0).map((service) => service.close()));
});

describe('ComfyUI mock service integration', () => {
  it('runs uploads, 3-reference workflow, WebSocket progress, and output retrieval without model inference', async () => {
    const service = startMock();
    const endpoint = await service.listen();
    const progress: Array<{ value: number; text: string }> = [];
    const result = await ComfyUIService.execute({
      prompt: 'Three-reference integration test',
      aspectRatio: '1:1',
      quality: 'standard',
      outputFormat: 'png',
      model: 'mock-checkpoint',
      referenceImages: [
        { id: 'ref-1', sourceNodeId: 'source-1', imageUrl: 'data:image/png;base64,QQ==', role: 'style', weight: 1, order: 1 },
        { id: 'ref-2', sourceNodeId: 'source-2', imageUrl: 'data:image/png;base64,Qg==', role: 'composition', weight: 1, order: 2 },
        { id: 'ref-3', sourceNodeId: 'source-3', imageUrl: 'data:image/png;base64,Qw==', role: 'content', weight: 1, order: 3 },
      ],
    }, { endpoint, checkpoint: 'mock.safetensors' }, (value, text) => progress.push({ value, text }));

    expect(service.state.uploaded).toHaveLength(3);
    expect(new Set(service.state.uploadClientFilenames).size).toBe(3);
    expect(service.state.workflows).toHaveLength(1);
    const workflow = service.state.workflows[0];
    expect(workflow['10'].inputs.image).toBe(service.state.uploaded[0]);
    expect(workflow['12'].inputs.image).toBe(service.state.uploaded[1]);
    expect(workflow['14'].inputs.image).toBe(service.state.uploaded[2]);
    expect(workflow['17'].inputs.samples2).toEqual(['15', 0]);
    expect(workflow['3'].inputs.latent_image).toEqual(['17', 0]);
    expect(result).toMatchObject({
      imageUrl: `${endpoint}/view?filename=mock-generated.png&subfolder=&type=output`,
      engine: 'comfyui',
      simulated: true,
    });
    expect(progress.some((item) => item.text.includes('KSampler 采样中'))).toBe(true);
    expect(progress.at(-1)?.value).toBe(100);
  });

  it('runs the source-plus-mask inpaint upload and VAEEncodeForInpaint workflow', async () => {
    const service = startMock();
    const endpoint = await service.listen();
    const result = await ComfyUIService.execute({
      prompt: 'Fill the selected mask region',
      aspectRatio: '1:1',
      quality: 'standard',
      outputFormat: 'png',
      model: 'mock-checkpoint',
      sourceImageUrl: 'data:image/png;base64,c291cmNl',
      maskDataUrl: 'data:image/png;base64,bWFzaw==',
      denoisingStrength: 0.9,
    }, { endpoint });

    expect(service.state.uploaded).toHaveLength(2);
    expect(service.state.workflows).toHaveLength(1);
    expect(service.state.workflows[0]['11']).toMatchObject({
      class_type: 'VAEEncodeForInpaint',
      inputs: { mask: ['13', 0], grow_mask_by: 6 },
    });
    expect(service.state.workflows[0]['3'].inputs.denoise).toBe(0.9);
    expect(result.simulated).toBe(true);
  });

  it('stops before workflow submission when a reference upload fails', async () => {
    const service = startMock({ failUploadAt: 1 });
    const endpoint = await service.listen();

    await expect(ComfyUIService.execute({
      prompt: 'Upload failure test',
      aspectRatio: '1:1',
      quality: 'standard',
      outputFormat: 'png',
      model: 'mock-checkpoint',
      sourceImageUrl: 'data:image/png;base64,QQ==',
    }, { endpoint })).rejects.toThrow('ComfyUI image upload failed (HTTP 500)');
    expect(service.state.workflows).toHaveLength(0);
  });

  it('sends interrupt and queue-removal requests when a live mock generation is cancelled', async () => {
    const service = startMock();
    const endpoint = await service.listen();
    const controller = new AbortController();
    const running = ComfyUIService.execute({
      prompt: 'Cancel live mock test',
      aspectRatio: '1:1',
      quality: 'standard',
      outputFormat: 'png',
      model: 'mock-checkpoint',
    }, { endpoint, signal: controller.signal }, (_value, text) => {
      if (text.includes('任务排队中')) controller.abort();
    });

    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    for (let attempt = 0; attempt < 20 && service.state.interrupted.length === 0; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(service.state.interrupted).toHaveLength(1);
    expect(service.state.queuedForRemoval).toHaveLength(1);
  });
});
