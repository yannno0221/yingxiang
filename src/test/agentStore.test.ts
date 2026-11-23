import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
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
  },
}));

describe('Agent Store & Card Flow Linking Logic', () => {
  beforeEach(() => {
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 });
  });

  it('should extract prompt code blocks from AI assistant response', () => {
    const rawMarkdown = `这是我为你分析的画风建议：
1. 建议使用冷色调光晕
2. 强化景深细节

\`\`\`prompt
A cybernetic goddess in neon mist, octane render 8k, photorealistic
\`\`\`

也可以尝试这个备选风格：
\`\`\`prompt
Minimalist botanical illustration in gold foil, pastel background
\`\`\``;

    const extracted = AIService.extractPrompts(rawMarkdown);
    expect(extracted.length).toBe(2);
    expect(extracted[0]).toBe('A cybernetic goddess in neon mist, octane render 8k, photorealistic');
    expect(extracted[1]).toBe('Minimalist botanical illustration in gold foil, pastel background');
  });

  it('Situation A: should evolve from selected node when filling prompt into canvas', () => {
    // 1. Create a node and select it
    const parentId = useCanvasStore.getState().addNode({
      x: 100,
      y: 100,
      title: '选中图',
    });
    useCanvasStore.getState().setSelectedNodeId(parentId);

    // 2. Click "填入画布" from Agent prompt card
    const result = useAgentStore.getState().fillPromptIntoCanvas('Evolved concept from card');

    expect(result.evolved).toBe(true);
    expect(result.nodeId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(2);
    expect(edges.length).toBe(1);

    const childNode = nodes.find((n) => n.id === result.nodeId);
    expect(childNode?.data.parentId).toBe(parentId);
    expect(childNode?.data.params.prompt).toBe('Evolved concept from card');
  });

  it('Situation B: should spawn new independent frame at viewport center when no node is selected', () => {
    // Ensure no node is selected
    useCanvasStore.getState().setSelectedNodeId(null);
    useCanvasStore.getState().setViewport({ x: 200, y: 150, zoom: 1 });

    const result = useAgentStore.getState().fillPromptIntoCanvas('Independent prompt from card');

    expect(result.evolved).toBe(false);
    expect(result.nodeId).toBeDefined();

    const { nodes, edges } = useCanvasStore.getState();
    expect(nodes.length).toBe(1);
    expect(edges.length).toBe(0); // Independent node has no upstream edge

    const spawnedNode = nodes[0];
    expect(spawnedNode.id).toBe(result.nodeId);
    expect(spawnedNode.data.params.prompt).toBe('Independent prompt from card');
    expect(spawnedNode.data.parentId).toBeUndefined();
  });

  it('starts a fresh conversation when the final historical session is deleted', async () => {
    const finalSession = {
      id: 'session-only', title: 'Only conversation', messages: [], createdAt: 1, updatedAt: 2,
    } as any;
    useAgentStore.setState({ sessions: [finalSession], activeSessionId: finalSession.id, activeSession: finalSession });
    await useAgentStore.getState().deleteSession(finalSession.id);
    const state = useAgentStore.getState();
    expect(state.sessions).toHaveLength(1);
    expect(state.activeSession?.title).toBe('新对话');
    expect(state.activeSessionId).toBe(state.sessions[0].id);
  });

  it('keeps a newly selected session active when an older request finishes later', async () => {
    const original = {
      id: 'session-inflight', title: 'Original', messages: [], createdAt: 1, updatedAt: 1,
    } as any;
    useAgentStore.setState({ sessions: [original], activeSessionId: original.id, activeSession: original, isStreaming: false });
    let resolveResponse!: (value: { content: string; suggestedPrompts: string[] }) => void;
    const requestSpy = vi.spyOn(AIService, 'chatWithAgent').mockImplementation(() => new Promise((resolve) => { resolveResponse = resolve; }));
    const pending = useAgentStore.getState().sendMessage('old conversation prompt');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(requestSpy).toHaveBeenCalled();

    await useAgentStore.getState().createSession('Fresh conversation');
    const freshId = useAgentStore.getState().activeSessionId;
    resolveResponse({ content: 'late response', suggestedPrompts: [] });
    await pending;

    expect(useAgentStore.getState().activeSessionId).toBe(freshId);
    expect(useAgentStore.getState().activeSession?.title).toBe('Fresh conversation');
    expect(useAgentStore.getState().sessions.find((session) => session.id === original.id)?.messages.at(-1)?.content).toBe('late response');
    requestSpy.mockRestore();
  });

  it('should support switching between docked and floating window modes with positioning and sizing', () => {
    // 1. Initial default state
    expect(useAgentStore.getState().sidecarMode).toBe('docked');
    expect(useAgentStore.getState().floatingSize).toBeDefined();

    // 2. Switch to floating window mode
    useAgentStore.getState().setSidecarMode('floating');
    expect(useAgentStore.getState().sidecarMode).toBe('floating');

    // 3. Update floating position and size
    useAgentStore.getState().setFloatingPosition({ x: 300, y: 150 });
    expect(useAgentStore.getState().floatingPosition).toEqual({ x: 300, y: 150 });

    useAgentStore.getState().setFloatingSize({ width: 500, height: 700 });
    expect(useAgentStore.getState().floatingSize).toEqual({ width: 500, height: 700 });

    // 4. Clamping bounds check on floatingSize
    useAgentStore.getState().setFloatingSize({ width: 50, height: 100 }); // Below min bounds
    expect(useAgentStore.getState().floatingSize.width).toBeGreaterThanOrEqual(320);
    expect(useAgentStore.getState().floatingSize.height).toBeGreaterThanOrEqual(380);

    // 5. Switch back to docked mode
    useAgentStore.getState().setSidecarMode('docked');
    expect(useAgentStore.getState().sidecarMode).toBe('docked');
  });
});
