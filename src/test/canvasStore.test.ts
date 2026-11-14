import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';

// Mock DB updates so test runs fast in memory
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

describe('Canvas Store (Infinite Canvas Logic)', () => {
  beforeEach(() => {
    // Reset canvas store
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  it('should initialize with empty nodes and edges', () => {
    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes).toEqual([]);
    expect(edges).toEqual([]);
  });

  it('should add a spatial generation node with custom parameters', () => {
    const nodeId = useCanvasStore.getState().addNode({
      x: 150,
      y: 250,
      prompt: 'Cyberpunk neon skyline',
      title: '赛博概念生图',
    });

    const { nodes, selectedNodeId } = useCanvasStore.getState();
    expect(nodes.length).toBe(1);
    expect(nodes[0].id).toBe(nodeId);
    expect(nodes[0].position).toEqual({ x: 150, y: 250 });
    expect(nodes[0].data.params.prompt).toBe('Cyberpunk neon skyline');
    expect(nodes[0].data.title).toBe('赛博概念生图');
    expect(selectedNodeId).toBe(nodeId);
  });

  it('should evolve from an existing node and automatically create an edge', () => {
    // 1. Add parent node
    const parentId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      prompt: 'Original art',
      title: '主体概念设计',
    });

    // Mock parent having completed image
    useCanvasStore.getState().updateNodeData(parentId, {
      status: 'success',
      resultImageUrl: 'https://example.com/art.png',
    });

    // 2. Evolve child node from parent
    const childId = useCanvasStore.getState().evolveFromNode(parentId, 'Evolved variation');
    expect(childId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);

    const childNode = nodes.find((n) => n.id === childId);
    expect(childNode).toBeDefined();
    expect(childNode?.data.parentId).toBe(parentId);
    expect(childNode?.data.params.sourceImageUrl).toBe('https://example.com/art.png');
    expect(childNode?.data.params.prompt).toBe('Evolved variation');
    // Position should be horizontally offset from parent
    expect(childNode?.position.x).toBeGreaterThan(100);

    // Verify connecting edge was automatically created
    expect(edges.length).toBe(1);
    expect(edges[0].source).toBe(parentId);
    expect(edges[0].target).toBe(childId);
  });

  it('should delete a node and remove its connected edges', () => {
    const parentId = useCanvasStore.getState().addNode({ x: 0, y: 0 });
    const childId = useCanvasStore.getState().evolveFromNode(parentId);

    expect(useCanvasStore.getState().nodes.length).toBe(2);
    expect(useCanvasStore.getState().edges.length).toBe(1);

    // Delete parent
    useCanvasStore.getState().deleteNode(parentId);

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(1);
    expect(nodes[0].id).toBe(childId);
    expect(edges.length).toBe(0); // Edge connected to deleted parent removed
  });

  it('should update node parameters cleanly', () => {
    const nodeId = useCanvasStore.getState().addNode({ prompt: 'Initial prompt' });

    useCanvasStore.getState().updateNodeParams(nodeId, {
      prompt: 'Updated prompt',
      aspectRatio: '16:9',
      quality: 'hd',
    });

    const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    expect(node?.data.params.prompt).toBe('Updated prompt');
    expect(node?.data.params.aspectRatio).toBe('16:9');
    expect(node?.data.params.quality).toBe('hd');
  });
});
