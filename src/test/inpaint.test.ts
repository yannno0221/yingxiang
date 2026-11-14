import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { ImageProcessor } from '../services/imageProcessor';

vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    chatSessions: {
      toArray: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue('id'),
      put: vi.fn().mockResolvedValue('id'),
    },
    settings: {
      toArray: vi.fn().mockResolvedValue([]),
      put: vi.fn().mockResolvedValue('key'),
    },
  },
}));

describe('Inpainting & Outpainting Workflow', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  it('should trigger inpaint and create child node linked to parent with prompt and source', async () => {
    // 1. Add parent node with image
    const parentId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      title: '主视觉设计',
      resultImageUrl: 'data:image/png;base64,original',
    });

    // 2. Trigger inpaint
    const childId = await useCanvasStore.getState().triggerInpaint(
      parentId,
      'data:image/png;base64,mask',
      'Wearing glowing cyber visor goggles',
      0.8
    );

    expect(childId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);

    const childNode = nodes.find((n) => n.id === childId);
    expect(childNode).toBeDefined();
    expect(childNode?.data.parentId).toBe(parentId);
    expect(childNode?.data.title).toContain('局部重绘');
    expect(childNode?.data.params.prompt).toBe('Wearing glowing cyber visor goggles');
    expect(childNode?.data.params.sourceImageUrl).toBe('data:image/png;base64,original');

    // Verify lineage edge
    expect(edges.length).toBe(1);
    expect(edges[0].source).toBe(parentId);
    expect(edges[0].target).toBe(childId);
  });

  it('should trigger outpaint and generate extended canvas child branch', async () => {
    // Mock ImageProcessor.createOutpaintCanvas
    vi.spyOn(ImageProcessor, 'createOutpaintCanvas').mockResolvedValue({
      dataUrl: 'data:image/png;base64,outpainted',
      width: 1280,
      height: 800,
    });

    const parentId = useCanvasStore.getState().addNode({
      x: 200,
      y: 200,
      title: '原始风景图',
      resultImageUrl: 'data:image/png;base64,landscape',
    });

    const childId = await useCanvasStore.getState().triggerOutpaint(
      parentId,
      'right',
      'Wide cyberpunk city horizon'
    );

    expect(childId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);

    const childNode = nodes.find((n) => n.id === childId);
    expect(childNode?.data.title).toContain('画幅外扩');
    expect(childNode?.data.params.prompt).toBe('Wide cyberpunk city horizon');
    expect(childNode?.data.params.sourceImageUrl).toBe('data:image/png;base64,outpainted');

    expect(edges.length).toBe(1);
    expect(edges[0].source).toBe(parentId);
    expect(edges[0].target).toBe(childId);
  });
});
