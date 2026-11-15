import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PromptDiffService } from '../services/promptDiff';
import { useCanvasStore } from '../store/canvasStore';

vi.mock('../db', () => ({
  db: {
    projects: {
      update: vi.fn().mockResolvedValue(1),
    },
    chatSessions: {
      toArray: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue('id'),
      put: vi.fn().mockResolvedValue('id'),
      get: vi.fn().mockResolvedValue(null),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    settings: {
      toArray: vi.fn().mockResolvedValue([]),
      put: vi.fn().mockResolvedValue('key'),
    },
    workflowMacros: {
      put: vi.fn().mockResolvedValue('macro-id'),
    },
  },
}));

describe('Visual Diff Inspector & Prompt Diff Engine (Direction I)', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  describe('PromptDiffService Clause Tokenization & Diffing', () => {
    it('should split prompt into cleaned clauses by commas, semicolons, and newlines', () => {
      const prompt = `A cybernetic warrior, wearing neon armor; holding a plasma blade\nrainy reflection, 8k render`;
      const clauses = PromptDiffService.splitClauses(prompt);

      expect(clauses).toEqual([
        'A cybernetic warrior',
        'wearing neon armor',
        'holding a plasma blade',
        'rainy reflection',
        '8k render',
      ]);
    });

    it('should return 100% similarity for identical prompts', () => {
      const prompt = 'A futuristic city skyline, sunset golden hour, photorealistic 8k';
      const diff = PromptDiffService.computeDiff(prompt, prompt);

      expect(diff.similarityPercentage).toBe(100);
      expect(diff.commonClauses.length).toBe(3);
      expect(diff.addedInB.length).toBe(0);
      expect(diff.removedFromA.length).toBe(0);
      diff.clausesA.forEach((c) => expect(c.status).toBe('same'));
      diff.clausesB.forEach((c) => expect(c.status).toBe('same'));
    });

    it('should accurately identify added and removed clauses between two prompts', () => {
      const promptA = 'A cyberpunk samurai, holding a katana, rainy neon street, 8k resolution';
      const promptB = 'A cyberpunk samurai, holding a plasma rifle, sunset golden hour, 8k resolution';

      const diff = PromptDiffService.computeDiff(promptA, promptB);

      // Common: 'A cyberpunk samurai', '8k resolution'
      expect(diff.commonClauses.length).toBe(2);
      expect(diff.commonClauses).toContain('A cyberpunk samurai');
      expect(diff.commonClauses).toContain('8k resolution');

      // Removed from A: 'holding a katana', 'rainy neon street'
      expect(diff.removedFromA.length).toBe(2);
      expect(diff.removedFromA).toContain('holding a katana');
      expect(diff.removedFromA).toContain('rainy neon street');

      // Added in B: 'holding a plasma rifle', 'sunset golden hour'
      expect(diff.addedInB.length).toBe(2);
      expect(diff.addedInB).toContain('holding a plasma rifle');
      expect(diff.addedInB).toContain('sunset golden hour');

      // Check clause statuses
      const katanaClause = diff.clausesA.find((c) => c.text === 'holding a katana')!;
      expect(katanaClause.status).toBe('removed');

      const rifleClause = diff.clausesB.find((c) => c.text === 'holding a plasma rifle')!;
      expect(rifleClause.status).toBe('added');

      const samuraiClause = diff.clausesB.find((c) => c.text === 'A cyberpunk samurai')!;
      expect(samuraiClause.status).toBe('same');

      // 4 total terms each, 2 common -> 2 * 2 / (4 + 4) = 50%
      expect(diff.similarityPercentage).toBe(50);
    });

    it('should handle empty prompts gracefully without crashing', () => {
      const diffEmpty = PromptDiffService.computeDiff('', '');
      expect(diffEmpty.similarityPercentage).toBe(100);
      expect(diffEmpty.clausesA.length).toBe(0);

      const diffOneEmpty = PromptDiffService.computeDiff('Cyberpunk warrior', '');
      expect(diffOneEmpty.similarityPercentage).toBe(0);
      expect(diffOneEmpty.removedFromA).toContain('Cyberpunk warrior');
    });
  });

  describe('Canvas Store Winner Picking Integration', () => {
    it('should set node as winner and auto-favorite in canvasStore', () => {
      const nodeId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        title: '测试节点方案 A',
        prompt: 'Futuristic vehicle test',
      });

      expect(useCanvasStore.getState().nodes[0].data.isWinner).toBeUndefined();

      // Mark as winner
      useCanvasStore.getState().setNodeWinner(nodeId, true);

      const updatedNode = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
      expect(updatedNode.data.isWinner).toBe(true);
      expect(updatedNode.data.isFavorite).toBe(true);

      // Unmark winner
      useCanvasStore.getState().setNodeWinner(nodeId, false);
      const unmarkedNode = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
      expect(unmarkedNode.data.isWinner).toBe(false);
    });

    it('should support comparing two nodes in a multi-selection flow', () => {
      const nodeAId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        title: '方案 A - 构图大师',
        prompt: 'Dynamic composition, low-angle perspective, cyberpunk cat, 8k',
        resultImageUrl: 'https://example.com/cat-a.png',
      });

      const nodeBId = useCanvasStore.getState().addNode({
        x: 600,
        y: 100,
        title: '方案 B - 电影布光',
        prompt: 'Volumetric Tyndall rays, Rembrandt lighting, cyberpunk cat, 8k',
        resultImageUrl: 'https://example.com/cat-b.png',
      });

      useCanvasStore.getState().setSelectedNodeIds([nodeAId, nodeBId]);
      expect(useCanvasStore.getState().selectedNodeIds.length).toBe(2);

      const nodes = useCanvasStore.getState().nodes;
      const nodeA = nodes.find((n) => n.id === nodeAId)!;
      const nodeB = nodes.find((n) => n.id === nodeBId)!;

      const diff = PromptDiffService.computeDiff(nodeA.data.params.prompt, nodeB.data.params.prompt);
      expect(diff.commonClauses).toContain('cyberpunk cat');
      expect(diff.commonClauses).toContain('8k');
      expect(diff.removedFromA).toContain('Dynamic composition');
      expect(diff.addedInB).toContain('Volumetric Tyndall rays');

      // Crown Node B as Winner
      useCanvasStore.getState().setNodeWinner(nodeBId, true);
      expect(useCanvasStore.getState().nodes.find((n) => n.id === nodeBId)!.data.isWinner).toBe(true);
      expect(useCanvasStore.getState().nodes.find((n) => n.id === nodeAId)!.data.isWinner).toBeUndefined();
    });
  });
});
