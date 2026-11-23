import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { AIService } from '../services/api';

describe('Image generation cancellation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  afterEach(() => vi.restoreAllMocks());

  it('aborts the active request, restores the node state, and ignores a late provider response', async () => {
    let resolveProvider!: (value: any) => void;
    let requestSignal: AbortSignal | undefined;
    vi.spyOn(AIService, 'generateImage').mockImplementation((_params, _config, _progress, signal) => {
      requestSignal = signal;
      return new Promise((resolve) => { resolveProvider = resolve; });
    });
    const nodeId = useCanvasStore.getState().addNode({ prompt: 'test generation' });

    const generation = useCanvasStore.getState().triggerGeneration(nodeId);
    expect(useCanvasStore.getState().nodes.find((node) => node.id === nodeId)?.data.status).toBe('generating');
    expect(requestSignal?.aborted).toBe(false);
    expect(useCanvasStore.getState().cancelGeneration(nodeId)).toBe(true);
    expect(requestSignal?.aborted).toBe(true);
    expect(useCanvasStore.getState().nodes.find((node) => node.id === nodeId)?.data.status).toBe('idle');

    resolveProvider({ imageUrl: 'data:image/png;base64,late', effectiveRatio: '1:1', effectiveQuality: 'high', effectiveFormat: 'png', format: 'png' });
    await generation;
    const node = useCanvasStore.getState().nodes.find((item) => item.id === nodeId)!;
    expect(node.data.status).toBe('idle');
    expect(node.data.resultImageUrl).toBeUndefined();
  });

  it('returns false when the node has no active generation', () => {
    const nodeId = useCanvasStore.getState().addNode({ prompt: 'idle' });
    expect(useCanvasStore.getState().cancelGeneration(nodeId)).toBe(false);
  });
});
