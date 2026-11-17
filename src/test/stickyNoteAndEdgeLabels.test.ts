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
  });

  describe('Edge Lineage Badges & Labels', () => {
    it('should attach edgeLabel to connection edge between parent and child nodes', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Cyberpunk landscape',
        title: '根节点',
      });

      const childId = useCanvasStore.getState().addNode({
        x: 600,
        y: 100,
        prompt: 'Evolved night version',
        parentId,
        title: '子衍生节点',
        edgeLabel: '🌿 图生图衍生',
      });

      const { edges } = useCanvasStore.getState();
      expect(edges.length).toBe(1);
      const edge = edges[0];
      expect(edge.source).toBe(parentId);
      expect(edge.target).toBe(childId);
      expect(edge.label).toBe('🌿 图生图衍生');
      expect(edge.style?.stroke).toBe('rgba(255, 255, 255, 0.55)');
    });

    it('should stamp correct edge labels on evolveFromNode', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Original prompt',
        resultImageUrl: 'https://example.com/art.png',
        title: 'Parent',
      });

      const childId = useCanvasStore.getState().evolveFromNode(parentId, 'Evolved prompt');
      expect(childId).toBeTruthy();

      const edge = useCanvasStore.getState().edges.find((e) => e.source === parentId && e.target === childId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBe('🌿 图生图衍生');
    });

    it('should create outpaint child node and stamp ↔️ 画幅外扩演化 lineage edge', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Original cyberpunk city',
        resultImageUrl: 'https://example.com/city.png',
        title: 'Cyberpunk City',
      });

      const childId = useCanvasStore.getState().outpaintFromNode(parentId);
      expect(childId).toBeTruthy();

      const childNode = useCanvasStore.getState().nodes.find((n) => n.id === childId);
      expect(childNode).toBeDefined();
      expect(childNode?.data.params.isOutpaint).toBe(true);
      expect(childNode?.data.params.outpaintDirection).toBe('all');
      expect(childNode?.data.params.outpaintScale).toBe('1.5x');
      expect(childNode?.data.params.sourceImageUrl).toBe('https://example.com/city.png');
      expect(childNode?.data.isOutpaintNode).toBe(true);

      const edge = useCanvasStore.getState().edges.find((e) => e.source === parentId && e.target === childId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBe('↔️ 画幅外扩演化');
      expect(edge?.style?.stroke).toBe('rgba(255, 255, 255, 0.55)');
    });
  });
});
