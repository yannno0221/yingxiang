import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { AIService } from '../services/api';
import { useAgentStore } from '../store/agentStore';
import { useCanvasStore } from '../store/canvasStore';
import { useCanvasWorkspaceStore } from '../store/canvasWorkspaceStore';
import { useProjectStore } from '../store/projectStore';

describe('Per-canvas workspace, sidebars, viewport, and Agent session scoping', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    window.localStorage?.clear();
    await db.projects.clear();
    await db.projectCards.clear();
    await db.chatSessions.clear();

    useCanvasWorkspaceStore.getState().resetWorkspaceState();
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, null);
    useProjectStore.setState({
      projects: [],
      openProjectIds: [],
      activeProjectId: null,
      activeProject: null,
      isLoading: false,
    });
    useAgentStore.setState({
      isSidecarOpen: false,
      sidecarMode: 'docked',
      sidecarWidth: 380,
      scopedProjectId: null,
      allSessions: [],
      sessions: [],
      activeSessionId: null,
      activeSession: null,
      streamingSessionIds: {},
      lastSessionIdByProject: {},
      isStreaming: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('locates each canvas last-used Agent session and opens a blank window for unused canvases', async () => {
    const projectA = await useProjectStore.getState().createProject('画布 A');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectA);

    // Canvas A starts with a blank Agent chat window (no fake greeting messages)
    expect(useAgentStore.getState().sessions).toHaveLength(0);
    expect(useAgentStore.getState().activeSession).toBeNull();

    // Create two sessions on Canvas A, send a message, then explicitly switch back to session 1
    const sessA1 = await useAgentStore.getState().createSession('A 会话一');
    const sessA2 = await useAgentStore.getState().createSession('A 会话二');
    expect(useAgentStore.getState().activeSessionId).toBe(sessA2);
    await useAgentStore.getState().selectSession(sessA1);
    expect(useAgentStore.getState().activeSessionId).toBe(sessA1);

    // Create Canvas B -> Agent window must be blank (unused) and closed
    const projectB = await useProjectStore.getState().createProject('画布 B');
    useCanvasStore.getState().initCanvas([], [], { x: 0, y: 0, zoom: 1 }, projectB);
    expect(useAgentStore.getState().sessions).toHaveLength(0);
    expect(useAgentStore.getState().activeSessionId).toBeNull();
    expect(useAgentStore.getState().activeSession).toBeNull();

    // Sending from the blank window on Canvas B auto-creates a Canvas B-scoped session
    const chatSpy = vi.spyOn(AIService, 'chatWithAgent').mockResolvedValue({
      content: '来自画布 B 的回复',
      suggestedPrompts: [],
    });
    await useAgentStore.getState().sendMessage('测试画布 B 对话');
    const sessB1 = useAgentStore.getState().activeSessionId;
    expect(sessB1).toBeTruthy();
    expect(useAgentStore.getState().activeSession?.projectId).toBe(projectB);
    expect(useAgentStore.getState().sessions).toHaveLength(1);
    expect(chatSpy).toHaveBeenCalledTimes(1);

    // Switch back to Canvas A -> auto-locates sessA1 (last used on A, even though sessA2 existed)
    await useProjectStore.getState().switchProjectTab(projectA);
    expect(useAgentStore.getState().activeSessionId).toBe(sessA1);
    expect(useAgentStore.getState().sessions.map((s) => s.id).sort()).toEqual([sessA1, sessA2].sort());

    // Switch back to Canvas B -> auto-locates sessB1 with its message history intact
    await useProjectStore.getState().switchProjectTab(projectB);
    expect(useAgentStore.getState().activeSessionId).toBe(sessB1);
    expect(useAgentStore.getState().activeSession?.messages).toHaveLength(2);
    expect(useAgentStore.getState().activeSession?.messages[1].content).toBe('来自画布 B 的回复');
  });

  it('scopes sidebars, gallery, viewport, and node selection per canvas instead of leaking across tabs', async () => {
    const projectA = await useProjectStore.getState().createProject('工程 A');
    useCanvasStore.getState().initCanvas(
      [{ id: 'node-a1', type: 'imageNode', position: { x: 10, y: 20 }, data: {} }],
      [],
      { x: 250, y: 150, zoom: 1 },
      projectA,
    );

    // Open both sidebars on Canvas A, customize layout, pan/zoom viewport, and select node-a1
    useAgentStore.getState().setSidecarOpen(true);
    useAgentStore.getState().setSidecarMode('floating');
    useAgentStore.getState().setSidecarWidth(460);
    useCanvasWorkspaceStore.getState().setGalleryOpen(true);
    useCanvasWorkspaceStore.getState().setGalleryScope('all');
    useCanvasWorkspaceStore.getState().setGalleryWidth(540);
    useCanvasStore.getState().setSelectedNodeIds(['node-a1']);
    useCanvasStore.getState().setSelectedNodeId('node-a1');
    useCanvasStore.getState().setViewport({ x: 420, y: -180, zoom: 1.6 });

    // Immediately switch to a newly created Canvas B (<250ms viewport debounce)
    const projectB = await useProjectStore.getState().createProject('工程 B');
    useCanvasStore.getState().initCanvas([], [], { x: 250, y: 150, zoom: 1 }, projectB);

    // Canvas B must NOT inherit Canvas A's open sidebars
    expect(useAgentStore.getState().isSidecarOpen).toBe(false);
    expect(useAgentStore.getState().sidecarMode).toBe('docked');
    expect(useCanvasWorkspaceStore.getState().isGalleryOpen).toBe(false);
    expect(useCanvasWorkspaceStore.getState().galleryScope).toBe('current');

    // Return to Dashboard -> both panels closed, yet Canvas A's saved state remains preserved
    useProjectStore.getState().closeProject();
    await Promise.resolve();
    expect(useAgentStore.getState().isSidecarOpen).toBe(false);
    expect(useCanvasWorkspaceStore.getState().isGalleryOpen).toBe(false);

    // Re-open Canvas A -> restores Canvas A's open sidebars, viewport, and pending selection
    await useProjectStore.getState().openProject(projectA);
    expect(useAgentStore.getState().isSidecarOpen).toBe(true);
    expect(useAgentStore.getState().sidecarMode).toBe('floating');
    expect(useAgentStore.getState().sidecarWidth).toBe(460);
    expect(useCanvasWorkspaceStore.getState().isGalleryOpen).toBe(true);
    expect(useCanvasWorkspaceStore.getState().galleryScope).toBe('all');
    expect(useCanvasWorkspaceStore.getState().galleryWidth).toBe(540);
    expect(useProjectStore.getState().activeProject?.viewport).toEqual({ x: 420, y: -180, zoom: 1.6 });
    expect(useCanvasWorkspaceStore.getState().consumePendingSelection(projectA)).toEqual({
      selectedNodeId: 'node-a1',
      selectedNodeIds: ['node-a1'],
    });
  });
});
