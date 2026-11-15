import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
import {
  AgentPersonaService,
  AGENT_PERSONAS,
  PersonaBrainstormResult,
} from '../services/agentPersonas';
import { AIService } from '../services/api';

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

describe('Multi-Agent Personas & Brainstorming Engine (Direction F)', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
    useAgentStore.setState({
      activePersonaId: 'all',
      brainstormConcept: '',
      brainstormResults: [],
      isBrainstorming: false,
    });
  });

  describe('AgentPersonaService Definitions & Offline Generator', () => {
    it('should register all 4 core visual expert personas with full metadata', () => {
      const personas = AgentPersonaService.getAllPersonas();
      expect(personas.length).toBe(4);

      const ids = personas.map((p) => p.id);
      expect(ids).toContain('composition_master');
      expect(ids).toContain('cinematic_lighting');
      expect(ids).toContain('commercial_stylist');
      expect(ids).toContain('scifi_avantgarde');

      personas.forEach((p) => {
        expect(p.name).toBeTruthy();
        expect(p.tag).toBeTruthy();
        expect(p.avatar).toBeTruthy();
        expect(p.color).toBeTruthy();
        expect(p.accentColor.startsWith('#')).toBe(true);
        expect(p.expertise.length).toBeGreaterThanOrEqual(3);
        expect(p.systemPrompt).toContain(p.name);
      });
    });

    it('should retrieve individual persona by id', () => {
      const cinematic = AgentPersonaService.getPersona('cinematic_lighting');
      expect(cinematic).toBeDefined();
      expect(cinematic?.name).toBe('电影摄影布光导师');
      expect(cinematic?.tag).toBe('🎬 电影布光');
      expect(cinematic?.color).toBe('amber');

      const nonexistent = AgentPersonaService.getPersona('non_existent_id');
      expect(nonexistent).toBeUndefined();
    });

    it('should generate intelligent offline brainstorm results across all 4 perspectives', () => {
      const concept = '赛博雨夜中的机械猫';
      const results = AgentPersonaService.generateOfflineBrainstorm(concept);

      expect(results.length).toBe(4);

      const composition = results.find((r) => r.personaId === 'composition_master')!;
      expect(composition.tag).toBe('🎨 构图大师');
      expect(composition.critique).toContain('构图');
      expect(composition.suggestedPrompt).toContain(concept);
      expect(composition.aestheticFocus.length).toBeGreaterThan(0);

      const lighting = results.find((r) => r.personaId === 'cinematic_lighting')!;
      expect(lighting.tag).toBe('🎬 电影布光');
      expect(lighting.critique).toContain('光');
      expect(lighting.suggestedPrompt).toContain('cinematic lighting');

      const fashion = results.find((r) => r.personaId === 'commercial_stylist')!;
      expect(fashion.tag).toBe('✨ 商业时尚');
      expect(fashion.suggestedPrompt).toContain('Haute couture');

      const scifi = results.find((r) => r.personaId === 'scifi_avantgarde')!;
      expect(scifi.tag).toBe('🚀 科幻先锋');
      expect(scifi.suggestedPrompt).toContain('cyberpunk sci-fi');
    });

    it('should append multimodal visual reference note if reference image is passed', () => {
      const results = AgentPersonaService.generateOfflineBrainstorm('未来古建筑', 'data:image/png;base64,mock');
      results.forEach((r) => {
        expect(r.critique).toContain('参考图像');
      });
    });
  });

  describe('Store Integration & Single Persona Switching', () => {
    it('should allow switching active persona in agent store', () => {
      expect(useAgentStore.getState().activePersonaId).toBe('all');

      useAgentStore.getState().setActivePersonaId('cinematic_lighting');
      expect(useAgentStore.getState().activePersonaId).toBe('cinematic_lighting');

      useAgentStore.getState().setActivePersonaId('all');
      expect(useAgentStore.getState().activePersonaId).toBe('all');
    });

    it('should execute runMultiAgentBrainstorm and store the results in state', async () => {
      const results = await useAgentStore
        .getState()
        .runMultiAgentBrainstorm('浮空海岛生态系统');

      expect(results.length).toBe(4);
      expect(useAgentStore.getState().brainstormResults.length).toBe(4);
      expect(useAgentStore.getState().brainstormConcept).toBe('浮空海岛生态系统');
      expect(useAgentStore.getState().isBrainstorming).toBe(false);
    });
  });

  describe('Canvas Deployment (Grid Layout & Smart Frame Grouping)', () => {
    it('should deploy all 4 persona results to canvas as a 2x2 grid and group with smart frame when no parent selected', async () => {
      const results = await useAgentStore
        .getState()
        .runMultiAgentBrainstorm('云端悬浮未来茶室');

      const deployment = useAgentStore.getState().deployBrainstormToCanvas(results);
      expect(deployment.nodeIds.length).toBe(4);
      expect(deployment.frameId).toBeTruthy();

      const canvasNodes = useCanvasStore.getState().nodes;
      // 4 image nodes + 1 groupFrameNode = 5 nodes total
      expect(canvasNodes.length).toBe(5);

      const frameNode = canvasNodes.find((n) => n.id === deployment.frameId)!;
      expect(frameNode.type).toBe('groupFrameNode');
      expect(frameNode.data.title).toContain('专家风暴: 云端悬浮未来茶室');
      expect((frameNode.data.childNodeIds as string[]).length).toBe(4);

      // Verify 2x2 grid positioning
      const childNodes = deployment.nodeIds.map((id) => canvasNodes.find((n) => n.id === id)!);
      expect(childNodes[0].position.x).toBeLessThan(childNodes[1].position.x);
      expect(childNodes[0].position.y).toBe(childNodes[1].position.y);
      expect(childNodes[2].position.x).toBe(childNodes[0].position.x);
      expect(childNodes[2].position.y).toBeGreaterThan(childNodes[0].position.y);

      // Verify node prompts and tags
      expect(childNodes[0].data.title).toContain('🎨 构图大师');
      expect(childNodes[1].data.title).toContain('🎬 电影布光');
      expect(childNodes[2].data.title).toContain('✨ 商业时尚');
      expect(childNodes[3].data.title).toContain('🚀 科幻先锋');
    });

    it('should deploy 4 persona results evolved from an existing selected node with labeled & colored edges', async () => {
      // 1. Create a root image node on canvas and select it
      const parentId = useCanvasStore.getState().addNode({
        x: 200,
        y: 200,
        title: '原始种子画面 (Root)',
        resultImageUrl: 'https://example.com/seed.png',
      });
      useCanvasStore.getState().setSelectedNodeId(parentId);

      // 2. Run brainstorm
      const results = await useAgentStore
        .getState()
        .runMultiAgentBrainstorm('深海机械鲸鱼');

      // 3. Deploy all evolved from parent
      const deployment = useAgentStore.getState().deployBrainstormToCanvas(results, parentId);
      expect(deployment.nodeIds.length).toBe(4);

      const canvasEdges = useCanvasStore.getState().edges;
      expect(canvasEdges.length).toBe(4);

      // Verify edges: each connects parent -> child with persona tag label and colored stroke
      const expectedTags = ['🎨 构图大师', '🎬 电影布光', '✨ 商业时尚', '🚀 科幻先锋'];
      const expectedColors = ['#10b981', '#f59e0b', '#d946ef', '#06b6d4'];

      deployment.nodeIds.forEach((childId, idx) => {
        const edge = canvasEdges.find((e) => e.source === parentId && e.target === childId);
        expect(edge).toBeDefined();
        expect(edge?.label).toBe(expectedTags[idx]);
        expect(edge?.style?.stroke).toBe(expectedColors[idx]);
      });
    });

    it('should deploy single persona result to canvas when user clicks single card deploy', async () => {
      const results = await useAgentStore
        .getState()
        .runMultiAgentBrainstorm('先锋解构主义赛车');

      const fashionResult = results.find((r) => r.personaId === 'commercial_stylist')!;
      const nodeId = useAgentStore.getState().deploySinglePersonaToCanvas(fashionResult);

      expect(nodeId).toBeTruthy();
      const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
      expect(node).toBeDefined();
      expect(node.data.title).toContain('✨ 商业时尚');
      expect(node.data.params.prompt).toBe(fashionResult.suggestedPrompt);
    });
  });
});
