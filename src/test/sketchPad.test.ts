import { describe, it, expect, beforeEach } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';
import { CanvasSketchStroke } from '../types';

describe('Sketchboard Node & Sketch-to-Image Pipeline', () => {
  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
    });
    useSettingsStore.setState({
      canvasEdgeType: 'smoothstep',
      canvasEdgeAnimated: true,
    });
  });

  describe('Sketchboard Node Creation & Updates', () => {
    it('creates a sketch node with default dimensions and dark background', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({
        x: 200,
        y: 150,
      });

      expect(sketchId).toBeTruthy();
      const node = useCanvasStore.getState().nodes.find((n) => n.id === sketchId);
      expect(node).toBeDefined();
      expect(node?.type).toBe('sketchNode');
      expect(node?.data.title).toBe('手绘草图板');
      expect(node?.data.width).toBe(380);
      expect(node?.data.height).toBe(450);
      expect(node?.data.backgroundColor).toBe('dark');
      expect(node?.data.strokeWidth).toBe(4);
      expect(node?.data.strokes).toEqual([]);
    });

    it('creates a sketch node with custom title and light background', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({
        title: '场景透视线稿',
        backgroundColor: 'light',
        width: 420,
        height: 480,
      });

      const node = useCanvasStore.getState().nodes.find((n) => n.id === sketchId);
      expect(node?.data.title).toBe('场景透视线稿');
      expect(node?.data.backgroundColor).toBe('light');
      expect(node?.data.width).toBe(420);
      expect(node?.data.height).toBe(480);
    });

    it('updates strokes and sketch dataUrl', () => {
      const sketchId = useCanvasStore.getState().addSketchNode();

      const sampleStrokes: CanvasSketchStroke[] = [
        {
          points: [
            { x: 10, y: 10 },
            { x: 50, y: 50 },
            { x: 100, y: 80 },
          ],
          color: '#06b6d4',
          width: 4,
        },
      ];

      const sampleDataUrl = 'data:image/png;base64,sample_sketch_lineart';

      useCanvasStore.getState().updateNodeData(sketchId, {
        strokes: sampleStrokes,
        sketchDataUrl: sampleDataUrl,
      });

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === sketchId);
      expect(updated?.data.strokes).toEqual(sampleStrokes);
      expect(updated?.data.sketchDataUrl).toBe(sampleDataUrl);
    });

    it('supports geometric shape strokes (rect, circle, triangle, line) and fill modes', () => {
      const sketchId = useCanvasStore.getState().addSketchNode();

      const geometricStrokes: CanvasSketchStroke[] = [
        {
          type: 'rect',
          fillMode: 'fill',
          points: [{ x: 10, y: 10 }, { x: 80, y: 80 }],
          color: '#f43f5e',
          width: 8,
        },
        {
          type: 'circle',
          fillMode: 'stroke',
          points: [{ x: 100, y: 50 }, { x: 160, y: 110 }],
          color: '#06b6d4',
          width: 4,
        },
        {
          type: 'triangle',
          fillMode: 'stroke',
          points: [{ x: 200, y: 20 }, { x: 260, y: 100 }],
          color: '#eab308',
          width: 3,
        },
        {
          type: 'line',
          fillMode: 'stroke',
          points: [{ x: 50, y: 200 }, { x: 300, y: 200 }],
          color: '#ffffff',
          width: 6,
        },
      ];

      useCanvasStore.getState().updateNodeData(sketchId, {
        strokes: geometricStrokes,
        strokeWidth: 12,
      });

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === sketchId);
      expect(updated?.data.strokes).toHaveLength(4);
      expect(updated?.data.strokes[0].type).toBe('rect');
      expect(updated?.data.strokes[0].fillMode).toBe('fill');
      expect(updated?.data.strokes[1].type).toBe('circle');
      expect(updated?.data.strokes[2].type).toBe('triangle');
      expect(updated?.data.strokes[3].type).toBe('line');
      expect(updated?.data.strokeWidth).toBe(12);
    });
  });

  describe('Evolve to Image from Sketchboard', () => {
    it('evolves an image node from sketchboard inheriting lineart as reference', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({
        x: 100,
        y: 100,
        title: '赛博街道构图',
      });

      const sampleDataUrl = 'data:image/png;base64,sketch_drawing_png';
      useCanvasStore.getState().updateNodeData(sketchId, {
        sketchDataUrl: sampleDataUrl,
      });

      const childId = useCanvasStore
        .getState()
        .evolveFromSketch(sketchId, 'Cyberpunk neon street perspective with flying cars');

      expect(childId).toBeTruthy();

      const state = useCanvasStore.getState();
      const childNode = state.nodes.find((n) => n.id === childId);
      expect(childNode).toBeDefined();
      expect(childNode?.type).toBe('imageNode');
      expect(childNode?.data.parentId).toBe(sketchId);
      expect(childNode?.data.sourceImageUrl).toBe(sampleDataUrl);
      expect(childNode?.data.params?.sourceImageUrl).toBe(sampleDataUrl);
      expect(childNode?.data.params?.prompt).toContain('Cyberpunk neon street');
      expect(childNode?.data.title).toMatch(/^图片节点 \d+$/);

      // Verify clean connection edge
      const edge = state.edges.find((e) => e.source === sketchId && e.target === childId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();
    });

    it('sets role to composition when connecting sketch node to existing image node', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({
        title: '山体轮廓',
      });
      useCanvasStore.getState().updateNodeData(sketchId, {
        sketchDataUrl: 'data:image/png;base64,mountain_sketch',
      });

      const targetId = useCanvasStore.getState().addNode({
        x: 600,
        y: 100,
        prompt: 'Snowy mountains at sunset',
      });

      useCanvasStore.getState().onConnect({
        source: sketchId,
        target: targetId,
        sourceHandle: 'source',
        targetHandle: 'target',
      });

      const state = useCanvasStore.getState();
      const edge = state.edges.find((e) => e.source === sketchId && e.target === targetId);
      expect(edge).toBeDefined();
      expect(edge?.label).toBeUndefined();

      const targetNode = state.nodes.find((n) => n.id === targetId);
      const refs = targetNode?.data.params?.referenceImages as any[];
      expect(refs).toBeDefined();
      const sketchRef = refs?.find((r: any) => r.sourceNodeId === sketchId);
      expect(sketchRef).toBeDefined();
      expect(sketchRef?.role).toBe('composition');
      expect(sketchRef?.imageUrl).toBe('data:image/png;base64,mountain_sketch');
    });

    it('evolves a downstream image node via wire drag (evolveFromNode) inheriting sketch lineart', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({ title: '线稿节点' });
      useCanvasStore.getState().updateNodeData(sketchId, {
        sketchDataUrl: 'data:image/png;base64,drag_sketch_lineart',
      });

      const childId = useCanvasStore.getState().evolveFromNode(sketchId, '', { x: 640, y: 120 });
      expect(childId).toBeTruthy();

      const child = useCanvasStore.getState().nodes.find((n) => n.id === childId);
      expect(child?.data.parentId).toBe(sketchId);
      expect(child?.data.params?.sourceImageUrl).toBe('data:image/png;base64,drag_sketch_lineart');
      expect(child?.data.params?.referenceImages?.[0]?.role).toBe('composition');
    });
  });

  describe('Sketchboard Frame Grouping & Undo', () => {
    it('groups sketchboard into a frame container and translates together', () => {
      const sketchId = useCanvasStore.getState().addSketchNode({
        x: 100,
        y: 100,
      });

      useCanvasStore.setState({ selectedNodeIds: [sketchId] });
      const frameId = useCanvasStore.getState().createFrameFromSelection('草图策划画框', 'cyan');

      expect(frameId).toBeTruthy();
      const state = useCanvasStore.getState();
      const sketchNode = state.nodes.find((n) => n.id === sketchId);
      expect(sketchNode?.data.frameId).toBe(frameId);

      const frameNode = state.nodes.find((n) => n.id === frameId);
      expect(frameNode?.data.childNodeIds).toContain(sketchId);
    });

    it('supports undo and redo for sketch creation and evolution', () => {
      expect(useCanvasStore.getState().nodes).toHaveLength(0);

      const sketchId = useCanvasStore.getState().addSketchNode();
      expect(useCanvasStore.getState().nodes).toHaveLength(1);

      useCanvasStore.getState().undo();
      expect(useCanvasStore.getState().nodes).toHaveLength(0);

      useCanvasStore.getState().redo();
      expect(useCanvasStore.getState().nodes).toHaveLength(1);
      expect(useCanvasStore.getState().nodes[0].id).toBe(sketchId);
    });
  });
});
