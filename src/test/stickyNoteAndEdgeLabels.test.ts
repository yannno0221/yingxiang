import { describe, it, expect, beforeEach } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';

describe('Sticky Note Node & Edge Evolution Labels', () => {
  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
  });

  describe('Sticky Note Node Creation and Updates', () => {
    it('should create a sticky note with customized color and content', () => {
      const noteId = useCanvasStore.getState().addStickyNote({
        title: '产品风格备忘',
        content: '保持赛博朋克深空质感，强调霓虹光线反射',
        color: 'rose',
        x: 200,
        y: 150,
      });

      expect(noteId).toBeTruthy();
      const node = useCanvasStore.getState().nodes.find((n) => n.id === noteId);
      expect(node).toBeDefined();
      expect(node?.type).toBe('stickyNoteNode');
      expect(node?.data.title).toBe('产品风格备忘');
      expect(node?.data.content).toBe('保持赛博朋克深空质感，强调霓虹光线反射');
      expect(node?.data.color).toBe('rose');
    });

    it('should update sticky note color and text content', () => {
      const noteId = useCanvasStore.getState().addStickyNote({
        title: '草稿',
        content: '原始文字',
      });

      useCanvasStore.getState().updateNodeData(noteId, {
        title: '更新后标题',
        content: '修改后的提示词建议',
        color: 'emerald',
      });

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === noteId);
      expect(updated?.data.title).toBe('更新后标题');
      expect(updated?.data.content).toBe('修改后的提示词建议');
      expect(updated?.data.color).toBe('emerald');
    });

    it('keeps sticky notes standalone by rejecting connections and evolutions', () => {
      const noteId = useCanvasStore.getState().addStickyNote({ title: '独立便签' });
      const imageId = useCanvasStore.getState().addNode({ prompt: 'A house' });

      useCanvasStore.getState().onConnect({
        source: noteId,
        target: imageId,
        sourceHandle: 'source',
        targetHandle: 'target',
      });
      useCanvasStore.getState().onConnect({
        source: imageId,
        target: noteId,
        sourceHandle: 'source',
        targetHandle: 'target',
      });
      expect(useCanvasStore.getState().edges).toHaveLength(0);
      expect(useCanvasStore.getState().evolveFromNode(noteId)).toBeNull();
    });
  });

  describe('Clean lineage edges without text badges', () => {
    it('creates a plain themed edge between parent and child nodes', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Cyberpunk landscape',
      });

      const childId = useCanvasStore.getState().addNode({
        x: 600,
        y: 100,
        prompt: 'Evolved night version',
        parentId,
      });

      const { edges } = useCanvasStore.getState();
      expect(edges.length).toBe(1);
      const edge = edges[0];
      expect(edge.source).toBe(parentId);
      expect(edge.target).toBe(childId);
      expect(edge.label).toBeUndefined();
      expect(edge.labelStyle).toBeUndefined();
      expect(edge.labelBgStyle).toBeUndefined();
      expect(edge.style?.stroke).toBe('var(--color-edge)');
      expect(edge.style?.strokeWidth).toBe(2);
    });

    it('evolves a child node with the default picture-node name', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Original prompt',
        resultImageUrl: 'https://example.com/art.png',
      });

      const childId = useCanvasStore.getState().evolveFromNode(parentId, 'Evolved prompt');
      expect(childId).toBeTruthy();

      const childNode = useCanvasStore.getState().nodes.find((node) => node.id === childId);
      expect(childNode?.data.title).toBe('图片节点 2');
      const edge = useCanvasStore.getState().edges.find((e) => e.source === parentId && e.target === childId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
    });

    it('creates an outpaint child node with the default picture-node name', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Original cyberpunk city',
        resultImageUrl: 'https://example.com/city.png',
      });

      const childId = useCanvasStore.getState().outpaintFromNode(parentId);
      expect(childId).toBeTruthy();

      const childNode = useCanvasStore.getState().nodes.find((n) => n.id === childId);
      expect(childNode).toBeDefined();
      expect(childNode?.data.title).toBe('图片节点 2');
      expect(childNode?.data.params.isOutpaint).toBe(true);
      expect(childNode?.data.params.outpaintDirection).toBe('all');
      expect(childNode?.data.params.outpaintPixels).toBe(256);
      expect(childNode?.data.params.outpaintMultiplier).toBe(1);
      expect(childNode?.data.params.outpaintScale).toBeUndefined();
      expect(childNode?.data.params.sourceImageUrl).toBe('https://example.com/city.png');
      expect(childNode?.data.isOutpaintNode).toBe(true);

      const edge = useCanvasStore.getState().edges.find((e) => e.source === parentId && e.target === childId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
    });
  });
});
