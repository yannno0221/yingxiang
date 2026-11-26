import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCanvasStore } from '../store/canvasStore';
import { BUILTIN_WORKFLOW_MACROS, instantiateWorkflowMacro } from '../services/macroPresets';
import { db } from '../db';

// Mock DB updates
vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    workflowMacros: {
      put: vi.fn().mockResolvedValue('id'),
      toArray: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(1),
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

describe('Multi-Selection, Batch Operations & Workflow Macros', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  it('should support multi-node selection, clearing, and selection mode switching', () => {
    const id1 = useCanvasStore.getState().addNode({ x: 100, y: 100, title: 'Node 1' });
    const id2 = useCanvasStore.getState().addNode({ x: 400, y: 200, title: 'Node 2' });
    const id3 = useCanvasStore.getState().addNode({ x: 800, y: 300, title: 'Node 3' });

    // Multi-select node 1 and 2
    useCanvasStore.getState().setSelectedNodeIds([id1, id2]);
    let state = useCanvasStore.getState();
    expect(state.selectedNodeIds).toEqual([id1, id2]);
    expect(state.selectedNodeId).toBe(id1);

    const node1 = state.nodes.find((n) => n.id === id1);
    const node2 = state.nodes.find((n) => n.id === id2);
    const node3 = state.nodes.find((n) => n.id === id3);
    expect(node1?.selected).toBe(true);
    expect(node2?.selected).toBe(true);
    expect(node3?.selected).toBe(false);

    // Switch selection mode
    useCanvasStore.getState().setSelectionMode('select');
    expect(useCanvasStore.getState().selectionMode).toBe('select');

    // Clear selection
    useCanvasStore.getState().clearSelection();
    state = useCanvasStore.getState();
    expect(state.selectedNodeIds).toEqual([]);
    expect(state.selectedNodeId).toBeNull();
    expect(state.nodes.every((n) => !n.selected)).toBe(true);
  });

  it('should align selected nodes horizontally with uniform spacing', () => {
    const id1 = useCanvasStore.getState().addNode({ x: 100, y: 150, title: 'Node 1' });
    const id2 = useCanvasStore.getState().addNode({ x: 700, y: 300, title: 'Node 2' });
    const id3 = useCanvasStore.getState().addNode({ x: 400, y: 50, title: 'Node 3' });

    useCanvasStore.getState().setSelectedNodeIds([id1, id2, id3]);
    useCanvasStore.getState().alignSelectedNodes('horizontal');

    const state = useCanvasStore.getState();
    const n1 = state.nodes.find((n) => n.id === id1)!;
    const n3 = state.nodes.find((n) => n.id === id3)!;
    const n2 = state.nodes.find((n) => n.id === id2)!;

    // All should share the starting Y coordinate
    expect(n1.position.y).toBe(n3.position.y);
    expect(n3.position.y).toBe(n2.position.y);

    // Nodes should be sorted in ascending X order with width (420) + spacing (80) = 500
    expect(n1.position.x).toBe(100);
    expect(n3.position.x).toBe(100 + 420 + 80); // 600
    expect(n2.position.x).toBe(600 + 420 + 80); // 1100
  });

  it('should align selected nodes vertically with uniform spacing', () => {
    const id1 = useCanvasStore.getState().addNode({ x: 200, y: 100, title: 'Node 1' });
    const id2 = useCanvasStore.getState().addNode({ x: 500, y: 800, title: 'Node 2' });

    useCanvasStore.getState().setSelectedNodeIds([id1, id2]);
    useCanvasStore.getState().alignSelectedNodes('vertical');

    const state = useCanvasStore.getState();
    const n1 = state.nodes.find((n) => n.id === id1)!;
    const n2 = state.nodes.find((n) => n.id === id2)!;

    // Both should share target X
    expect(n1.position.x).toBe(200);
    expect(n2.position.x).toBe(200);

    // Height (480) + spacing (60) = 540
    expect(n2.position.y).toBe(100 + 480 + 60);
  });

  it('should delete multiple selected nodes and their associated edges', () => {
    const id1 = useCanvasStore.getState().addNode({ x: 0, y: 0 });
    const id2 = useCanvasStore.getState().evolveFromNode(id1)!;
    const id3 = useCanvasStore.getState().evolveFromNode(id2)!;

    expect(useCanvasStore.getState().nodes.length).toBe(3);
    expect(useCanvasStore.getState().edges.length).toBe(2);

    // Select node 1 and 2 for batch deletion
    useCanvasStore.getState().setSelectedNodeIds([id1, id2]);
    useCanvasStore.getState().deleteSelectedNodes();

    const state = useCanvasStore.getState();
    expect(state.nodes.length).toBe(1);
    expect(state.nodes[0].id).toBe(id3);
    expect(state.edges.length).toBe(0); // All edges connected to id1 and id2 deleted
    expect(state.selectedNodeIds).toEqual([]);
  });

  it('should instantiate workflow macros with unique IDs, mapped edges, and offset coordinates', () => {
    const ecomMacro = BUILTIN_WORKFLOW_MACROS[0];
    expect(ecomMacro).toBeDefined();
    expect(ecomMacro.nodes.length).toBe(4);
    expect(ecomMacro.edges.length).toBe(4);

    const origin = { x: 500, y: 300 };
    const { nodes, edges } = instantiateWorkflowMacro(ecomMacro, origin);

    expect(nodes.length).toBe(4);
    expect(edges.length).toBe(4);

    // IDs should be newly generated and distinct from original template
    expect(nodes[0].id).not.toBe(ecomMacro.nodes[0].id);
    expect(nodes[0].position.x).toBe(500);
    expect(nodes[0].position.y).toBe(360); // node 1 is 60px below top-most node 2 (at 300)

    // Edges should connect the newly generated node IDs
    const newIdSet = new Set(nodes.map((n) => n.id));
    edges.forEach((e) => {
      expect(newIdSet.has(e.source)).toBe(true);
      expect(newIdSet.has(e.target)).toBe(true);
    });
  });

  it('should apply workflow macro into the active canvas', () => {
    const conceptMacro = BUILTIN_WORKFLOW_MACROS[1];
    useCanvasStore.getState().applyWorkflowMacro(conceptMacro, { x: 200, y: 100 });

    const state = useCanvasStore.getState();
    expect(state.nodes.length).toBe(3);
    expect(state.edges.length).toBe(2);
    expect(state.selectedNodeIds.length).toBe(3);
  });

  it('should export project as valid JSON and restore it cleanly on import', async () => {
    const id1 = useCanvasStore.getState().addNode({ x: 100, y: 100, prompt: 'Cyber tree' });
    const id2 = useCanvasStore.getState().evolveFromNode(id1, 'Evolved branch');

    const jsonStr = await useCanvasStore.getState().exportProjectAsJson();
    expect(jsonStr).toBeTypeOf('string');

    const parsed = JSON.parse(jsonStr);
    expect(parsed.version).toBe('1.0.0');
    expect(parsed.nodes.length).toBe(2);
    expect(parsed.edges.length).toBe(1);

    // Clear canvas
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    expect(useCanvasStore.getState().nodes.length).toBe(0);

    // Import from JSON
    const res = await useCanvasStore.getState().importProjectFromJson(jsonStr);
    expect(res.success).toBe(true);
    expect(useCanvasStore.getState().nodes.length).toBe(2);
    expect(useCanvasStore.getState().edges.length).toBe(1);

    // Import invalid JSON
    const invalidRes = await useCanvasStore.getState().importProjectFromJson('not a json');
    expect(invalidRes.success).toBe(false);
  });

  it('should save selected nodes and inner edges as a custom workflow macro', async () => {
    const id1 = useCanvasStore.getState().addNode({ x: 100, y: 100, prompt: 'Step 1' });
    const id2 = useCanvasStore.getState().evolveFromNode(id1, 'Step 2')!;
    const id3 = useCanvasStore.getState().addNode({ x: 800, y: 800, prompt: 'Unselected' });

    // Select only id1 and id2
    useCanvasStore.getState().setSelectedNodeIds([id1, id2]);

    const macro = await useCanvasStore.getState().saveSelectedAsMacro(
      'Custom Two-Step Pipeline',
      'Test description',
      ['TestTag']
    );

    expect(macro).not.toBeNull();
    expect(macro?.name).toBe('Custom Two-Step Pipeline');
    expect(macro?.category).toBe('custom');
    expect(macro?.nodes.length).toBe(2);
    expect(macro?.edges.length).toBe(1);
    expect(macro?.tags).toEqual(['TestTag']);
    // Check normalized position: minimum position starts at 0
    expect(macro?.nodes[0].position.x).toBe(0);
    expect(macro?.nodes[0].position.y).toBe(0);
  });
});
