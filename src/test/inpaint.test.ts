import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { AIService } from '../services/api';

vi.mock('../db', () => ({
  db: {
    projects: { update: vi.fn().mockResolvedValue(1) },
    chatSessions: { toArray: vi.fn().mockResolvedValue([]), add: vi.fn().mockResolvedValue('id'), put: vi.fn().mockResolvedValue('id') },
    settings: { toArray: vi.fn().mockResolvedValue([]), put: vi.fn().mockResolvedValue('key') },
  },
}));

describe('Region Annotation & Outpainting Workflow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useCanvasStore.setState({ annotationDrafts: {}, activeAnnotationNodeId: null });
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  it('creates a prompt-ready annotated image child without automatically generating', () => {
    const generate = vi.spyOn(AIService, 'generateImage');
    const parentId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      title: '主视觉设计',
      resultImageUrl: 'data:image/png;base64,original',
    });

    expect(useCanvasStore.getState().startNodeAnnotation(parentId)).toBe(true);
    useCanvasStore.getState().setAnnotationDraft(parentId, {
      maskDataUrl: 'data:image/png;base64,mask',
      previewImageUrl: 'data:image/png;base64,marked-preview',
    });
    const childId = useCanvasStore.getState().completeNodeAnnotation(parentId, 'data:image/png;base64,marked-preview');

    expect(childId).toBeTruthy();
    const { nodes, edges, activeAnnotationNodeId } = useCanvasStore.getState();
    expect(nodes).toHaveLength(2);
    const child = nodes.find((node) => node.id === childId)!;
    expect(child.data.title).toMatch(/^图片节点 \d+$/);
    expect(child.data.params.prompt).toBe('');
    expect(child.data.params.sourceImageUrl).toBe('data:image/png;base64,original');
    expect(child.data.annotationSourceImageUrl).toBe('data:image/png;base64,original');
    expect(child.data.annotationMaskDataUrl).toBe('data:image/png;base64,mask');
    expect(child.data.annotationPreviewUrl).toBe('data:image/png;base64,marked-preview');
    expect(child.data.status).toBe('idle');
    expect(activeAnnotationNodeId).toBeNull();
    expect(edges[0]).toMatchObject({ source: parentId, target: childId });
    expect(edges[0].label).toBeUndefined();
    expect(generate).not.toHaveBeenCalled();
  });

  it('inherits parent model and provider onto annotated child and triggers generation cleanly', async () => {
    const generate = vi.spyOn(AIService, 'generateImage').mockResolvedValue({
      imageUrl: 'https://example.test/inpainted-result.png',
      effectiveRatio: '16:9',
      effectiveQuality: 'high',
      effectiveFormat: 'png',
      format: 'png',
    });

    const parentId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      title: '母图',
      resultImageUrl: 'data:image/png;base64,original',
      aspectRatio: '16:9',
    });
    useCanvasStore.getState().updateNodeParams(parentId, {
      model: 'gpt-image-2.6-sunburst',
      modelProviderId: 'provider-relay-1',
      quality: 'high',
      resolution: '2K',
    });

    expect(useCanvasStore.getState().startNodeAnnotation(parentId)).toBe(true);
    useCanvasStore.getState().setAnnotationDraft(parentId, {
      maskDataUrl: 'data:image/png;base64,mask',
      previewImageUrl: 'data:image/png;base64,marked-preview',
    });
    const childId = useCanvasStore.getState().completeNodeAnnotation(parentId, 'data:image/png;base64,marked-preview')!;
    const child = useCanvasStore.getState().nodes.find((node) => node.id === childId)!;
    expect(child.data.params.model).toBe('gpt-image-2.6-sunburst');
    expect(child.data.params.modelProviderId).toBe('provider-relay-1');
    expect(child.data.params.aspectRatio).toBe('auto');

    useCanvasStore.getState().updateNodeParams(childId, { prompt: 'Replace marked region with neon sign' });
    await useCanvasStore.getState().triggerGeneration(childId);

    expect(generate).toHaveBeenCalledTimes(1);
    const calledParams = generate.mock.calls[0][0];
    expect(calledParams.maskDataUrl).toBe('data:image/png;base64,mask');
    expect(calledParams.annotationPreviewUrl).toBe('data:image/png;base64,marked-preview');
    expect(calledParams.referenceImages).toEqual([]);
    const finished = useCanvasStore.getState().nodes.find((node) => node.id === childId)!;
    expect(finished.data.status).toBe('success');
    expect(finished.data.resultImageUrl).toBe('https://example.test/inpainted-result.png');
  });

  it('should trigger outpaint and generate extended canvas child branch', async () => {
    const generate = vi.fn().mockResolvedValue(undefined);
    useCanvasStore.setState({ triggerGeneration: generate } as any);

    const parentId = useCanvasStore.getState().addNode({
      x: 200,
      y: 200,
      title: '原始风景图',
      resultImageUrl: 'data:image/png;base64,landscape',
    });

    const childId = await useCanvasStore.getState().triggerOutpaint(parentId, 'right', 'Wide cyberpunk city horizon');

    expect(childId).toBeDefined();
    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes).toHaveLength(2);
    const childNode = nodes.find((node) => node.id === childId);
    expect(childNode?.data.title).toMatch(/^图片节点 \d+$/);
    expect(childNode?.data.params.prompt).toBe('Wide cyberpunk city horizon');
    expect(childNode?.data.params.sourceImageUrl).toBe('data:image/png;base64,landscape');
    expect(childNode?.data.params.outpaintDirection).toBe('right');
    expect(childNode?.data.params.outpaintPixels).toBe(256);
    expect(generate).toHaveBeenCalledWith(childId);
    expect(edges[0]).toMatchObject({ source: parentId, target: childId });
  });
});
