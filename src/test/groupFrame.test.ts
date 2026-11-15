import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { Node, Edge } from '@xyflow/react';
import { CanvasNodeData } from '../types';

describe('Group Frame & Container Architecture (模块 A: 智能画框与编组)', () => {
  beforeEach(() => {
    // Reset canvas store to known initial nodes
    const initialNodes: Node<CanvasNodeData>[] = [
      {
        id: 'node-1',
        type: 'imageNode',
        position: { x: 100, y: 100 },
        data: {
          title: '节点 1',
          params: {
            prompt: 'prompt 1',
            aspectRatio: '1:1',
            quality: 'standard',
            outputFormat: 'png',
            model: 'gpt-image-2',
          },
          status: 'idle',
          createdAt: Date.now(),
          width: 400,
          height: 400,
        },
      },
      {
        id: 'node-2',
        type: 'imageNode',
        position: { x: 600, y: 200 },
        data: {
          title: '节点 2',
          params: {
            prompt: 'prompt 2',
            aspectRatio: '16:9',
            quality: 'high',
            outputFormat: 'png',
            model: 'dall-e-3',
          },
          status: 'idle',
          createdAt: Date.now(),
          width: 400,
          height: 400,
        },
      },
    ];

    const initialEdges: Edge[] = [
      {
        id: 'edge-1-2',
        source: 'node-1',
        target: 'node-2',
      },
    ];

    useCanvasStore.getState().initCanvas(initialNodes, initialEdges);
  });

  it('should automatically compute bounding box and group selected nodes into a frame', () => {
    const store = useCanvasStore.getState();

    // Select node-1 and node-2
    store.setSelectedNodeIds(['node-1', 'node-2']);

    const frameId = store.createFrameFromSelection('概念设计画框', 'purple');
    expect(frameId).toBeDefined();

    const state = useCanvasStore.getState();
    const frameNode = state.nodes.find((n) => n.id === frameId);
    expect(frameNode).toBeDefined();
    expect(frameNode?.type).toBe('groupFrameNode');
    expect(frameNode?.data.title).toBe('概念设计画框');
    expect(frameNode?.data.color).toBe('purple');
    expect(frameNode?.data.childNodeIds).toEqual(['node-1', 'node-2']);

    // Check that bounding box properly encompasses node-1 and node-2
    // node-1: x=100, y=100, w=400, h=400 -> bounds: [100, 100, 500, 500]
    // node-2: x=600, y=200, w=400, h=400 -> bounds: [600, 200, 1000, 600]
    // Overall bounds: minX=100, minY=100, maxX=1000, maxY=600
    // Frame coordinates with padding (x - 40, y - 60):
    expect(frameNode?.position.x).toBe(100 - 40);
    expect(frameNode?.position.y).toBe(100 - 60);

    // Child nodes must have frameId assigned
    const node1 = state.nodes.find((n) => n.id === 'node-1');
    const node2 = state.nodes.find((n) => n.id === 'node-2');
    expect(node1?.data.frameId).toBe(frameId);
    expect(node2?.data.frameId).toBe(frameId);
  });

  it('should synchronize child node positions when group frame is dragged', () => {
    const store = useCanvasStore.getState();
    store.setSelectedNodeIds(['node-1', 'node-2']);
    const frameId = store.createFrameFromSelection('拖拽测试画框')!;

    const beforeState = useCanvasStore.getState();
    const frameBefore = beforeState.nodes.find((n) => n.id === frameId)!;
    const node1Before = beforeState.nodes.find((n) => n.id === 'node-1')!;
    const node2Before = beforeState.nodes.find((n) => n.id === 'node-2')!;

    // Simulate React Flow dragging groupFrameNode by dx=+150, dy=+80
    const newFramePos = {
      x: frameBefore.position.x + 150,
      y: frameBefore.position.y + 80,
    };

    store.onNodesChange([
      {
        type: 'position',
        id: frameId,
        position: newFramePos,
        dragging: true,
      },
    ]);

    const afterState = useCanvasStore.getState();
    const frameAfter = afterState.nodes.find((n) => n.id === frameId)!;
    const node1After = afterState.nodes.find((n) => n.id === 'node-1')!;
    const node2After = afterState.nodes.find((n) => n.id === 'node-2')!;

    expect(frameAfter.position.x).toBe(newFramePos.x);
    expect(frameAfter.position.y).toBe(newFramePos.y);

    // Child nodes should be shifted by identical (+150, +80)
    expect(node1After.position.x).toBe(node1Before.position.x + 150);
    expect(node1After.position.y).toBe(node1Before.position.y + 80);
    expect(node2After.position.x).toBe(node2Before.position.x + 150);
    expect(node2After.position.y).toBe(node2Before.position.y + 80);
  });

  it('should toggle collapse/expand and hide child nodes and edges', () => {
    const store = useCanvasStore.getState();
    store.setSelectedNodeIds(['node-1', 'node-2']);
    const frameId = store.createFrameFromSelection('折叠测试画框')!;

    // 1. Collapse frame
    store.toggleFrameCollapse(frameId);
    let state = useCanvasStore.getState();
    let frame = state.nodes.find((n) => n.id === frameId)!;
    let node1 = state.nodes.find((n) => n.id === 'node-1')!;
    let edge1 = state.edges.find((e) => e.id === 'edge-1-2')!;

    expect(frame.data.isCollapsed).toBe(true);
    expect(node1.hidden).toBe(true);
    expect(edge1.hidden).toBe(true);

    // 2. Expand frame
    store.toggleFrameCollapse(frameId);
    state = useCanvasStore.getState();
    frame = state.nodes.find((n) => n.id === frameId)!;
    node1 = state.nodes.find((n) => n.id === 'node-1')!;
    edge1 = state.edges.find((e) => e.id === 'edge-1-2')!;

    expect(frame.data.isCollapsed).toBe(false);
    expect(node1.hidden).toBe(false);
    expect(edge1.hidden).toBe(false);
  });

  it('should ungroup frame while preserving child nodes', () => {
    const store = useCanvasStore.getState();
    store.setSelectedNodeIds(['node-1', 'node-2']);
    const frameId = store.createFrameFromSelection('解散测试画框')!;

    // Ungroup
    store.ungroupFrame(frameId);

    const state = useCanvasStore.getState();
    expect(state.nodes.find((n) => n.id === frameId)).toBeUndefined();

    // Children still exist with frameId cleared
    const node1 = state.nodes.find((n) => n.id === 'node-1');
    const node2 = state.nodes.find((n) => n.id === 'node-2');
    expect(node1).toBeDefined();
    expect(node2).toBeDefined();
    expect(node1?.data.frameId).toBeUndefined();
    expect(node2?.data.frameId).toBeUndefined();
  });

  it('should delete frame and all its children when deleteChildren is true', () => {
    const store = useCanvasStore.getState();
    store.setSelectedNodeIds(['node-1', 'node-2']);
    const frameId = store.createFrameFromSelection('彻底删除测试')!;

    store.deleteFrame(frameId, true);

    const state = useCanvasStore.getState();
    expect(state.nodes.find((n) => n.id === frameId)).toBeUndefined();
    expect(state.nodes.find((n) => n.id === 'node-1')).toBeUndefined();
    expect(state.nodes.find((n) => n.id === 'node-2')).toBeUndefined();
    expect(state.edges.find((e) => e.id === 'edge-1-2')).toBeUndefined();
  });

  it('should support undo and redo on frame creation', () => {
    const store = useCanvasStore.getState();
    store.setSelectedNodeIds(['node-1']);
    const frameId = store.createFrameFromSelection('快照测试')!;

    expect(useCanvasStore.getState().nodes.some((n) => n.id === frameId)).toBe(true);

    // Undo
    useCanvasStore.getState().undo();
    expect(useCanvasStore.getState().nodes.some((n) => n.id === frameId)).toBe(false);

    // Redo
    useCanvasStore.getState().redo();
    expect(useCanvasStore.getState().nodes.some((n) => n.id === frameId)).toBe(true);
  });
});
