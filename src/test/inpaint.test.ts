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
