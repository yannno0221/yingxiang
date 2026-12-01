import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { ImageProcessor } from '../services/imageProcessor';

// Mock DB updates
vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    workflowMacros: {
      put: vi.fn().mockResolvedValue('id'),
      toArray: vi.fn().mockResolvedValue([]),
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

describe('AI Super-Resolution Upscaling & Canvas Undo/Redo History', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  describe('Canvas Undo / Redo History', () => {
    it('should initialize with cannot undo and cannot redo', () => {
      const state = useCanvasStore.getState();
      expect(state.canUndo).toBe(false);
      expect(state.canRedo).toBe(false);
      expect(state.nodes.length).toBe(0);
    });

    it('should record snapshots and allow undoing and redoing node additions', () => {
      // 1. Add first node
      const id1 = useCanvasStore.getState().addNode({ x: 100, y: 100, title: 'Node 1' });
      let state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(1);
      expect(state.canUndo).toBe(true);
      expect(state.canRedo).toBe(false);

      // 2. Add second node
      const id2 = useCanvasStore.getState().addNode({ x: 300, y: 300, title: 'Node 2' });
      state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(2);

      // 3. Undo step 2
      useCanvasStore.getState().undo();
      state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(1);
      expect(state.nodes[0].id).toBe(id1);
      expect(state.canUndo).toBe(true);
      expect(state.canRedo).toBe(true);

      // 4. Undo step 1
      useCanvasStore.getState().undo();
      state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(0);
      expect(state.canUndo).toBe(false);
      expect(state.canRedo).toBe(true);

      // 5. Redo step 1
      useCanvasStore.getState().redo();
      state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(1);
      expect(state.nodes[0].id).toBe(id1);
      expect(state.canUndo).toBe(true);
      expect(state.canRedo).toBe(true);

      // 6. Redo step 2
      useCanvasStore.getState().redo();
      state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(2);
      expect(state.canUndo).toBe(true);
      expect(state.canRedo).toBe(false);
    });

    it('should allow undoing node deletions', () => {
      const id1 = useCanvasStore.getState().addNode({ x: 100, y: 100, title: 'Node to Delete' });
      expect(useCanvasStore.getState().nodes.length).toBe(1);

      // Delete node
      useCanvasStore.getState().deleteNode(id1);
      expect(useCanvasStore.getState().nodes.length).toBe(0);

      // Undo deletion
      useCanvasStore.getState().undo();
      const state = useCanvasStore.getState();
      expect(state.nodes.length).toBe(1);
      expect(state.nodes[0].id).toBe(id1);
      expect(state.nodes[0].data.title).toBe('Node to Delete');
    });
  });

  describe('AI Super-Resolution Upscaling', () => {
    it('should trigger 2x upscaling and spawn child node linked by edge', async () => {
      // Mock ImageProcessor.upscaleImage
      vi.spyOn(ImageProcessor, 'upscaleImage').mockResolvedValue({
        dataUrl: 'data:image/png;base64,upscaled_2x_result',
        width: 2048,
        height: 2048,
      });

      // 1. Create parent image node
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Futuristic hypercar',
        title: '原概念图',
      });
      useCanvasStore.getState().updateNodeData(parentId, {
        status: 'success',
        resultImageUrl: 'data:image/png;base64,original_1024',
      });

      // 2. Trigger 2x upscale
      const childId = await useCanvasStore.getState().triggerUpscale(parentId, 2);
      expect(childId).toBeDefined();

      const { nodes, edges } = useCanvasStore.getState();
      expect(nodes.length).toBe(2);

      const childNode = nodes.find((n) => n.id === childId);
      expect(childNode).toBeDefined();
      expect(childNode?.data.title).toMatch(/^图片节点 \d+$/);
      expect(childNode?.data.status).toBe('success');
      expect(childNode?.data.resultImageUrl).toBe('data:image/png;base64,upscaled_2x_result');
      // Original image should be preserved for compare slider
      expect(childNode?.data.originalImageUrl).toBe('data:image/png;base64,original_1024');

      // Directed edge connecting parent to upscaled node
      const edge = edges.find((e) => e.source === parentId && e.target === childId);
      expect(edge).toBeDefined();
    });

    it('should trigger 4x ultra upscaling properly', async () => {
      vi.spyOn(ImageProcessor, 'upscaleImage').mockResolvedValue({
        dataUrl: 'data:image/png;base64,upscaled_4x_result',
        width: 4096,
        height: 4096,
      });

      const parentId = useCanvasStore.getState().addNode({ x: 50, y: 50 });
      useCanvasStore.getState().updateNodeData(parentId, {
        status: 'success',
        resultImageUrl: 'data:image/png;base64,parent_image',
      });

      const childId = await useCanvasStore.getState().triggerUpscale(parentId, 4);
      expect(childId).toBeDefined();

      const childNode = useCanvasStore.getState().nodes.find((n) => n.id === childId);
      expect(childNode?.data.title).toMatch(/^图片节点 \d+$/);
      expect(childNode?.data.resultImageUrl).toBe('data:image/png;base64,upscaled_4x_result');
    });
  });
});
