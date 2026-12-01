import { describe, it, expect, beforeEach } from 'vitest';
import { PromptMatrixService } from '../services/promptMatrix';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('Prompt Matrix & Permutation Expander System', () => {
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

  describe('PromptMatrixService.hasMatrixSyntax', () => {
    it('detects single and multiple matrix slots with pipe', () => {
      expect(PromptMatrixService.hasMatrixSyntax('{cyberpunk | anime}')).toBe(true);
      expect(
        PromptMatrixService.hasMatrixSyntax('A {cat | dog} in {Tokyo | Mars}')
      ).toBe(true);
      expect(
        PromptMatrixService.hasMatrixSyntax('Masterpiece, {8k | photorealistic | oil painting}')
      ).toBe(true);
    });

    it('returns false for plain prompt or non-matrix braces', () => {
      expect(PromptMatrixService.hasMatrixSyntax('A cute cyberpunk cat')).toBe(false);
      expect(PromptMatrixService.hasMatrixSyntax('{single_item_no_pipe}')).toBe(false);
      expect(PromptMatrixService.hasMatrixSyntax('')).toBe(false);
      expect(PromptMatrixService.hasMatrixSyntax(null as any)).toBe(false);
    });
  });

  describe('PromptMatrixService.parse', () => {
    it('parses single slot with 2 options into 2 permutations', () => {
      const prompt = 'A futuristic car in {neon city | dusty desert}';
      const result = PromptMatrixService.parse(prompt);

      expect(result.hasMatrix).toBe(true);
      expect(result.slots).toHaveLength(1);
      expect(result.slots[0].options).toEqual(['neon city', 'dusty desert']);
      expect(result.totalCombinations).toBe(2);
      expect(result.isTruncated).toBe(false);
      expect(result.permutations).toHaveLength(2);

      expect(result.permutations[0].prompt).toBe('A futuristic car in neon city');
      expect(result.permutations[0].label).toBe('neon city');

      expect(result.permutations[1].prompt).toBe('A futuristic car in dusty desert');
      expect(result.permutations[1].label).toBe('dusty desert');
    });

    it('computes multi-slot Cartesian product permutations', () => {
      // 2 * 2 * 2 = 8 combinations
      const prompt = 'A {cyberpunk | anime} warrior with a {sword | staff} in {rain | snow}';
      const result = PromptMatrixService.parse(prompt);

      expect(result.hasMatrix).toBe(true);
      expect(result.slots).toHaveLength(3);
      expect(result.totalCombinations).toBe(8);
      expect(result.permutations).toHaveLength(8);

      // Check first combination
      expect(result.permutations[0].prompt).toBe(
        'A cyberpunk warrior with a sword in rain'
      );
      expect(result.permutations[0].choices).toEqual(['cyberpunk', 'sword', 'rain']);
      expect(result.permutations[0].label).toBe('cyberpunk · sword · rain');

      // Check last combination
      expect(result.permutations[7].prompt).toBe(
        'A anime warrior with a staff in snow'
      );
      expect(result.permutations[7].choices).toEqual(['anime', 'staff', 'snow']);
      expect(result.permutations[7].label).toBe('anime · staff · snow');
    });

    it('trims whitespace within slot alternatives cleanly', () => {
      const prompt = 'Portrait of a {   elf princess   |   orc berserker   }';
      const result = PromptMatrixService.parse(prompt);

      expect(result.permutations[0].prompt).toBe('Portrait of a elf princess');
      expect(result.permutations[1].prompt).toBe('Portrait of a orc berserker');
    });

    it('safely truncates permutations when exceeding maxLimit', () => {
      // 4 slots each with 3 options = 3^4 = 81 permutations
      const prompt = '{A1 | A2 | A3} {B1 | B2 | B3} {C1 | C2 | C3} {D1 | D2 | D3}';
      const result = PromptMatrixService.parse(prompt, 10);

      expect(result.totalCombinations).toBe(81);
      expect(result.isTruncated).toBe(true);
      expect(result.permutations).toHaveLength(10);
    });

    it('returns single fallback permutation for plain text', () => {
      const plain = 'Simple landscape painting';
      const result = PromptMatrixService.parse(plain);

      expect(result.hasMatrix).toBe(false);
      expect(result.slots).toHaveLength(0);
      expect(result.totalCombinations).toBe(1);
      expect(result.permutations).toHaveLength(1);
      expect(result.permutations[0].prompt).toBe(plain);
    });
  });

  describe('PromptMatrixService.computeLayoutPositions', () => {
    it('computes grid coordinates to the right of parent node', () => {
      const parent = { x: 100, y: 200 };
      const positions = PromptMatrixService.computeLayoutPositions(parent, 4, {
        columns: 2,
        nodeWidth: 400,
        nodeHeight: 500,
        gapX: 50,
        gapY: 40,
        startXOffset: 500,
      });

      expect(positions).toHaveLength(4);

      // Col 0, Row 0: x = 100 + 500 = 600, y = 200
      expect(positions[0]).toEqual({ x: 600, y: 200 });

      // Col 1, Row 0: x = 600 + 400 + 50 = 1050, y = 200
      expect(positions[1]).toEqual({ x: 1050, y: 200 });

      // Col 0, Row 1: x = 600, y = 200 + 500 + 40 = 740
      expect(positions[2]).toEqual({ x: 600, y: 740 });

      // Col 1, Row 1: x = 1050, y = 740
      expect(positions[3]).toEqual({ x: 1050, y: 740 });
    });
  });

  describe('Canvas Store: expandPromptMatrix', () => {
    it('expands matrix prompt into child nodes, edges, and auto-grouped frame', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'A {cyberpunk | solarpunk} garden with {neon flowers | giant sunflowers}',
        title: '母体概念',
      });

      const res = useCanvasStore.getState().expandPromptMatrix(parentId, {
        columns: 2,
        autoGroupIntoFrame: true,
        frameTheme: 'cyan',
      });

      expect(res.createdNodeIds).toHaveLength(4);
      expect(res.frameId).toBeDefined();

      const state = useCanvasStore.getState();

      // Check child nodes
      const childNodes = state.nodes.filter((n) => res.createdNodeIds.includes(n.id));
      expect(childNodes).toHaveLength(4);

      // Verify each child has correct prompt
      expect(childNodes[0].data.params.prompt).toBe('A cyberpunk garden with neon flowers');
      expect(childNodes[1].data.params.prompt).toBe('A cyberpunk garden with giant sunflowers');
      expect(childNodes[2].data.params.prompt).toBe('A solarpunk garden with neon flowers');
      expect(childNodes[3].data.params.prompt).toBe('A solarpunk garden with giant sunflowers');

      // Verify parentId reference and default numbering
      childNodes.forEach((c, index) => {
        expect(c.data.parentId).toBe(parentId);
        expect(c.data.frameId).toBe(res.frameId);
        expect(c.data.title).toBe(`图片节点 ${index + 1}`);
      });

      // Verify edges are plain themed lines without text badges
      const edges = state.edges.filter((e) => e.source === parentId);
      expect(edges).toHaveLength(4);
      edges.forEach((edge) => {
        expect(edge.label).toBeUndefined();
        expect(edge.style?.stroke).toBe('var(--color-edge)');
      });

      // Verify Frame node
      const frameNode = state.nodes.find((n) => n.id === res.frameId);
      expect(frameNode).toBeDefined();
      expect(frameNode?.type).toBe('groupFrameNode');
      expect(frameNode?.data.color).toBe('cyan');
      expect(frameNode?.data.childNodeIds).toHaveLength(4);
      expect(frameNode?.data.title).toBe('提示词矩阵 (4 变体)');
    });

    it('supports undoing the entire matrix expansion in a single step', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: '{red | green | blue} orb',
      });

      const initialCount = useCanvasStore.getState().nodes.length;
      expect(initialCount).toBe(1);

      useCanvasStore.getState().expandPromptMatrix(parentId, {
        autoGroupIntoFrame: true,
      });

      // 1 parent + 3 children + 1 frame = 5
      expect(useCanvasStore.getState().nodes.length).toBe(5);

      // Perform Undo
      useCanvasStore.getState().undo();

      // Restored back to initial state (1 parent node)
      expect(useCanvasStore.getState().nodes.length).toBe(initialCount);
      expect(useCanvasStore.getState().edges.length).toBe(0);
    });

    it('inherits parent reference image when parent has resultImageUrl', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'A {gold | silver} crown',
        resultImageUrl: 'data:image/png;base64,parent_gold_sample',
      });

      const res = useCanvasStore.getState().expandPromptMatrix(parentId, {
        autoGroupIntoFrame: false,
      });

      const childNodes = useCanvasStore
        .getState()
        .nodes.filter((n) => res.createdNodeIds.includes(n.id));

      expect(childNodes).toHaveLength(2);
      expect(childNodes[0].data.sourceImageUrl).toBe('data:image/png;base64,parent_gold_sample');
      expect(childNodes[1].data.sourceImageUrl).toBe('data:image/png;base64,parent_gold_sample');
    });
  });
});
