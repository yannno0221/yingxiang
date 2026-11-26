import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { useProjectStore } from '../store/projectStore';
import { db } from '../db';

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

  it('keeps selection subscriptions stable during pointer-frequency position changes', () => {
    const store = useCanvasStore.getState();
    const draggedId = store.addNode({ x: 0, y: 0, title: 'Dragged' });
    const untouchedId = useCanvasStore.getState().addNode({ x: 500, y: 0, title: 'Untouched' });
    useCanvasStore.getState().setSelectedNodeId(draggedId);
    const before = useCanvasStore.getState();
    const selectedIds = before.selectedNodeIds;
    const untouchedNode = before.nodes.find((node) => node.id === untouchedId);

    useCanvasStore.getState().onNodesChange([
      { type: 'position', id: draggedId, position: { x: 30, y: 45 }, dragging: true },
    ]);

    const after = useCanvasStore.getState();
    expect(after.selectedNodeIds).toBe(selectedIds);
    expect(after.selectedNodeId).toBe(draggedId);
    expect(after.nodes.find((node) => node.id === untouchedId)).toBe(untouchedNode);
    expect(after.nodes.find((node) => node.id === draggedId)?.position).toEqual({ x: 30, y: 45 });
  });

  it('persists viewport changes without scheduling a full graph autosave', async () => {
    vi.useFakeTimers();
    const activeProject = {
      id: 'viewport-project', name: 'Viewport test', nodeCount: 0, createdAt: 1, updatedAt: 1,
      viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [],
    };
    useProjectStore.setState({ activeProject } as any);
    vi.mocked(db.projects.update).mockClear();
    const triggerSave = vi.spyOn(useCanvasStore.getState(), 'triggerAutoSave');

    useCanvasStore.getState().setViewport({ x: 120, y: -36, zoom: 0.8 });
    expect(triggerSave).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);

    expect(db.projects.update).toHaveBeenCalledWith('viewport-project', {
      viewport: { x: 120, y: -36, zoom: 0.8 },
      updatedAt: expect.any(Number),
    });
    vi.useRealTimers();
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
      aspectRatio: '3:4',
      quality: 'high',
      outputFormat: 'svg',
    });

    const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId);
    expect(node?.data.params.prompt).toBe('Updated prompt');
    expect(node?.data.params.aspectRatio).toBe('3:4');
    expect(node?.data.params.quality).toBe('high');
    expect(node?.data.params.outputFormat).toBe('svg');
  });

  it('should copy and paste a node with clean state and offset', () => {
    const originalId = useCanvasStore.getState().addNode({
      x: 200,
      y: 200,
      prompt: 'Cyberpunk landscape',
      title: '主节点',
    });

    // Copy original node
    const copiedOk = useCanvasStore.getState().copyNode(originalId);
    expect(copiedOk).toBe(true);
    expect(useCanvasStore.getState().copiedNodeData?.params.prompt).toBe('Cyberpunk landscape');

    // Paste with specific target coordinates
    const pastedId = useCanvasStore.getState().pasteNode({ x: 500, y: 300 });
    expect(pastedId).toBeDefined();

    const { nodes } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);

    const pastedNode = nodes.find((n) => n.id === pastedId);
    expect(pastedNode?.position).toEqual({ x: 500, y: 300 });
    expect(pastedNode?.data.title).toContain('副本');
    expect(pastedNode?.data.params.prompt).toBe('Cyberpunk landscape');
    expect(pastedNode?.data.parentId).toBeUndefined(); // Lineage detached on paste
  });

  it('should duplicate a node directly with offset', () => {
    const originalId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      prompt: 'Duplication prompt',
      title: '原节点',
    });

    const dupId = useCanvasStore.getState().duplicateNode(originalId);
    expect(dupId).toBeDefined();

    const { nodes } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);

    const dupNode = nodes.find((n) => n.id === dupId);
    expect(dupNode?.position.x).toBe(140);
    expect(dupNode?.position.y).toBe(140);
    expect(dupNode?.data.title).toContain('副本');
  });

  it('should tidy up layout and horizontally align lineage tree', () => {
    // Construct a messy tree: Root -> Child 1, Root -> Child 2
    const rootId = useCanvasStore.getState().addNode({ x: 999, y: 999, title: 'Root' });
    const child1Id = useCanvasStore.getState().evolveFromNode(rootId, 'Child 1')!;
    const child2Id = useCanvasStore.getState().evolveFromNode(rootId, 'Child 2')!;

    // Move child nodes manually to messy positions
    useCanvasStore.getState().onNodesChange([
      { type: 'position', id: child1Id, position: { x: 50, y: 800 } },
      { type: 'position', id: child2Id, position: { x: 30, y: 200 } },
    ]);

    // Tidy up layout
    useCanvasStore.getState().tidyUpLayout();

    const { nodes } = useCanvasStore.getState();
    const root = nodes.find((n) => n.id === rootId);
    const child1 = nodes.find((n) => n.id === child1Id);
    const child2 = nodes.find((n) => n.id === child2Id);

    // Root should be on the left (depth 0, x = 100)
    expect(root?.position.x).toBe(100);
    // Children should be on the right (depth 1, x = 100 + 540 = 640)
    expect(child1?.position.x).toBe(640);
    expect(child2?.position.x).toBe(640);
    // Children should have distinct vertical positions
    expect(child1?.position.y).not.toBe(child2?.position.y);
  });

  it('should support dragging out backwards to empty space: spawn evolved node at custom position with reference image', () => {
    // 1. Create original image node with generated art
    const originalId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      prompt: 'Cyberpunk cityscape in rain',
      title: '原始赛博城市',
    });

    useCanvasStore.getState().updateNodeData(originalId, {
      status: 'success',
      resultImageUrl: 'https://example.com/cyberpunk-original.webp',
    });

    // 2. Simulate user dragging handle backwards into empty canvas space at (800, 400)
    const targetPos = { x: 800, y: 400 };
    const evolvedId = useCanvasStore.getState().evolveFromNode(originalId, undefined, targetPos);

    expect(evolvedId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    const evolvedNode = nodes.find((n) => n.id === evolvedId);

    // Verify node is spawned exactly at the target drag-drop coordinates
    expect(evolvedNode).toBeDefined();
    expect(evolvedNode?.position).toEqual(targetPos);

    // Verify original node is set as reference image (sourceImageUrl)
    expect(evolvedNode?.data.params.sourceImageUrl).toBe('https://example.com/cyberpunk-original.webp');
    expect(evolvedNode?.data.parentId).toBe(originalId);
    expect(evolvedNode?.data.params.prompt).toContain('Cyberpunk cityscape in rain');

    // Verify directed edge links original to evolved node
    const edge = edges.find((e) => e.source === originalId && e.target === evolvedId);
    expect(edge).toBeDefined();
  });
});
