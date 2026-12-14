import { create } from 'zustand';
import { ChatSession, ChatMessage } from '../types';
import { db } from '../db';
import { AIService } from '../services/api';
import { MCPHostManager } from '../services/mcpHost';
import { resolveAgentConfig, resolveModelRoute } from '../services/modelProviders';
import { useSettingsStore } from './settingsStore';
import { useCanvasStore } from './canvasStore';
import { useProjectStore } from './projectStore';
import {
  AgentPersonaService,
  PersonaBrainstormResult,
} from '../services/agentPersonas';

const LAST_SESSION_BY_PROJECT_KEY = 'yx_agent_last_session_by_project_v1';

const loadLastSessionByProject = (): Record<string, string> => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LAST_SESSION_BY_PROJECT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const saveLastSessionByProject = (mapping: Record<string, string>) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LAST_SESSION_BY_PROJECT_KEY, JSON.stringify(mapping));
  } catch {
    // Ignore storage quota errors
  }
};

const filterSessionsForProject = (allSessions: ChatSession[], projectId: string | null): ChatSession[] => {
  return allSessions
    .filter((session) => (projectId ? session.projectId === projectId : !session.projectId))
    .sort((a, b) => b.updatedAt - a.updatedAt);
};

interface AgentWorkspaceViewConfig {
  isSidecarOpen: boolean;
  sidecarMode: 'docked' | 'floating';
  sidecarWidth: number;
  floatingPosition: { x: number; y: number };
  floatingSize: { width: number; height: number };
  activeSessionId: string | null;
}

interface AgentState {
  isSidecarOpen: boolean;
  sidecarWidth: number;
  sidecarMode: 'docked' | 'floating';
  floatingPosition: { x: number; y: number };
  floatingSize: { width: number; height: number };
  scopedProjectId: string | null;
  allSessions: ChatSession[];
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeSession: ChatSession | null;
  streamingSessionIds: Record<string, boolean>;
  lastSessionIdByProject: Record<string, string>;
  isStreaming: boolean;
  isMcpModalOpen: boolean;
  mcpModalTab: 'assistant' | 'canvas';
  pendingImage: string | null;
  pendingTextReference: { title?: string; text: string } | null;

  // Multi-Agent Personas & Brainstorming
  activePersonaId: string | 'all';
  brainstormConcept: string;
  brainstormResults: PersonaBrainstormResult[];
  isBrainstorming: boolean;

  setActivePersonaId: (id: string | 'all') => void;
  setBrainstormConcept: (concept: string) => void;
  setSidecarOpen: (open: boolean) => void;
  toggleSidecar: () => void;
  openMcpModal: (tab?: 'assistant' | 'canvas') => void;
  closeMcpModal: () => void;
  setSidecarWidth: (width: number) => void;
  setSidecarMode: (mode: 'docked' | 'floating') => void;
  setFloatingPosition: (pos: { x: number; y: number }) => void;
  setFloatingSize: (size: { width: number; height: number }) => void;
  setPendingImage: (imgUrl: string | null) => void;
  setPendingTextReference: (ref: { title?: string; text: string } | null) => void;

  loadSessions: (projectIdOverride?: string | null) => Promise<void>;
  syncProjectSessions: (projectId: string | null, preferredSessionId?: string | null) => Promise<void>;
  applyProjectWorkspace: (projectId: string | null, workspace: AgentWorkspaceViewConfig) => Promise<void>;
  deleteSessionsForProject: (projectId: string) => Promise<void>;
  createSession: (title?: string) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;

  sendMessage: (content: string, skillId?: string) => Promise<void>;
  fillPromptIntoCanvas: (prompt: string) => { nodeId: string; evolved: boolean };

  runMultiAgentBrainstorm: (
    concept?: string,
    imageUrl?: string
  ) => Promise<PersonaBrainstormResult[]>;
  deployBrainstormToCanvas: (
    results?: PersonaBrainstormResult[],
    parentNodeId?: string
  ) => { nodeIds: string[]; frameId: string };
  deploySinglePersonaToCanvas: (
    result: PersonaBrainstormResult,
    parentNodeId?: string
  ) => string;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  isSidecarOpen: false,
  sidecarWidth: 380,
  sidecarMode: 'docked',
  floatingPosition: {
    x: typeof window !== 'undefined' ? Math.max(20, window.innerWidth - 440) : 900,
    y: 72,
  },
  floatingSize: { width: 420, height: 620 },
  scopedProjectId: null,
  allSessions: [],
  sessions: [],
  activeSessionId: null,
  activeSession: null,
  streamingSessionIds: {},
  lastSessionIdByProject: loadLastSessionByProject(),
  isStreaming: false,
  isMcpModalOpen: false,
  mcpModalTab: 'assistant',
  pendingImage: null,
  pendingTextReference: null,

  // Multi-Agent Personas & Brainstorming
  activePersonaId: 'all',
  brainstormConcept: '',
  brainstormResults: [],
  isBrainstorming: false,

  setActivePersonaId: (id) => set({ activePersonaId: id }),
  setBrainstormConcept: (concept) => set({ brainstormConcept: concept }),
  setSidecarOpen: (open) => set({ isSidecarOpen: open }),
  toggleSidecar: () => set((state) => ({ isSidecarOpen: !state.isSidecarOpen })),
  openMcpModal: (tab = 'assistant') => set({ isMcpModalOpen: true, mcpModalTab: tab }),
  closeMcpModal: () => set({ isMcpModalOpen: false }),
  setSidecarWidth: (width) => set({ sidecarWidth: Math.max(300, Math.min(650, width)) }),
  setSidecarMode: (mode) => set({ sidecarMode: mode }),
  setFloatingPosition: (pos) => set({ floatingPosition: pos }),
  setFloatingSize: (size) =>
    set({
      floatingSize: {
        width: Math.max(320, Math.min(900, size.width)),
        height: Math.max(380, Math.min(1000, size.height)),
      },
    }),
  setPendingImage: (imgUrl) => set({ pendingImage: imgUrl, isSidecarOpen: true }),
  setPendingTextReference: (ref) => set({ pendingTextReference: ref, isSidecarOpen: true }),

  loadSessions: async (projectIdOverride) => {
    try {
      const dbSessions = (await db.chatSessions.toArray()) || [];
      const targetProjectId =
        projectIdOverride !== undefined
          ? projectIdOverride
          : (useProjectStore.getState().activeProjectId ?? get().scopedProjectId ?? null);
      const mergedById = new Map<string, ChatSession>();
      dbSessions.forEach((session) => mergedById.set(session.id, session));
      get().allSessions.forEach((session) => {
        const existing = mergedById.get(session.id);
        if (!existing || session.updatedAt >= existing.updatedAt) {
          mergedById.set(session.id, session);
        }
      });
      const allSessions = [...mergedById.values()];
      set({ allSessions });
      await get().syncProjectSessions(targetProjectId);
    } catch (e) {
      console.error('Failed to load chat sessions:', e);
    }
  },

  syncProjectSessions: async (projectId, preferredSessionId) => {
    try {
      const dbSessions = (await db.chatSessions.toArray()) || [];
      const state = get();
      const mergedById = new Map<string, ChatSession>();
      dbSessions.forEach((session) => mergedById.set(session.id, session));
      state.allSessions.forEach((session) => {
        const existing = mergedById.get(session.id);
        if (!existing || session.updatedAt >= existing.updatedAt) {
          mergedById.set(session.id, session);
        }
      });
      const allSessions = [...mergedById.values()];
      const projectSessions = filterSessionsForProject(allSessions, projectId);
      const rememberedId = preferredSessionId ?? (projectId ? state.lastSessionIdByProject[projectId] : null);
      const targetSession =
        (rememberedId ? projectSessions.find((session) => session.id === rememberedId) : undefined) ||
        projectSessions[0] ||
        null;

      set({
        scopedProjectId: projectId,
        allSessions,
        sessions: projectSessions,
        activeSessionId: targetSession?.id || null,
        activeSession: targetSession,
        isStreaming: Boolean(targetSession && state.streamingSessionIds[targetSession.id]),
      });
    } catch (e) {
      console.error('Failed to sync project chat sessions:', e);
    }
  },

  applyProjectWorkspace: async (projectId, workspace) => {
    set({
      isSidecarOpen: projectId ? workspace.isSidecarOpen : false,
      sidecarMode: workspace.sidecarMode,
      sidecarWidth: workspace.sidecarWidth,
      floatingPosition: { ...workspace.floatingPosition },
      floatingSize: { ...workspace.floatingSize },
      pendingImage: null,
      pendingTextReference: null,
    });
    if (projectId) {
      await get().syncProjectSessions(projectId, workspace.activeSessionId);
    } else {
      set({ scopedProjectId: null });
    }
  },

  deleteSessionsForProject: async (projectId) => {
    if (!projectId) return;
    const state = get();
    const toDelete = state.allSessions.filter((session) => session.projectId === projectId).map((session) => session.id);
    if (toDelete.length) {
      await Promise.all(toDelete.map((id) => db.chatSessions.delete(id).catch(() => {})));
    }
    const nextMap = { ...state.lastSessionIdByProject };
    delete nextMap[projectId];
    saveLastSessionByProject(nextMap);
    const remainingAll = state.allSessions.filter((session) => session.projectId !== projectId);
    const isCurrent = state.scopedProjectId === projectId;
    set({
      allSessions: remainingAll,
      lastSessionIdByProject: nextMap,
      ...(isCurrent ? { sessions: [], activeSessionId: null, activeSession: null } : {}),
    });
  },

  createSession: async (title = '新对话') => {
    const projectId = useProjectStore.getState().activeProjectId ?? get().scopedProjectId ?? null;
    const newSession: ChatSession = {
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...(projectId ? { projectId } : {}),
      title,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await db.chatSessions.add(newSession);
    set((state) => {
      const nextMap = projectId
        ? { ...state.lastSessionIdByProject, [projectId]: newSession.id }
        : state.lastSessionIdByProject;
      if (projectId) saveLastSessionByProject(nextMap);
      return {
        scopedProjectId: projectId,
        allSessions: [newSession, ...state.allSessions.filter((session) => session.id !== newSession.id)],
        sessions: [newSession, ...state.sessions.filter((session) => session.id !== newSession.id)],
        activeSessionId: newSession.id,
        activeSession: newSession,
        lastSessionIdByProject: nextMap,
        isStreaming: false,
      };
    });
    return newSession.id;
  },

  selectSession: async (id) => {
    const fromStore = get().allSessions.find((s) => s.id === id) || get().sessions.find((s) => s.id === id);
    const sess = fromStore || (await db.chatSessions.get(id));
    if (sess) {
      const projectId = sess.projectId ?? get().scopedProjectId ?? useProjectStore.getState().activeProjectId ?? null;
      set((state) => {
        const nextMap = projectId
          ? { ...state.lastSessionIdByProject, [projectId]: sess.id }
          : state.lastSessionIdByProject;
        if (projectId) saveLastSessionByProject(nextMap);
        return {
          activeSessionId: sess.id,
          activeSession: sess,
          lastSessionIdByProject: nextMap,
          isStreaming: Boolean(state.streamingSessionIds[sess.id]),
        };
      });
    }
  },

  deleteSession: async (id) => {
    await db.chatSessions.delete(id);
    const state = get();
    const remaining = state.sessions.filter((session) => session.id !== id);
    const remainingAll = state.allSessions.filter((session) => session.id !== id);
    if (!remaining.length) {
      set({ allSessions: remainingAll, sessions: [], activeSessionId: null, activeSession: null });
      await get().createSession();
      return;
    }
    const activeStillExists = remaining.some((session) => session.id === state.activeSessionId);
    const nextActive = activeStillExists ? state.activeSession : remaining[0];
    const projectId = state.scopedProjectId;
    const nextMap = projectId && nextActive
      ? { ...state.lastSessionIdByProject, [projectId]: nextActive.id }
      : state.lastSessionIdByProject;
    if (projectId && nextActive) saveLastSessionByProject(nextMap);
    set({
      allSessions: remainingAll,
      sessions: remaining,
      activeSessionId: nextActive?.id || null,
      activeSession: nextActive || null,
      lastSessionIdByProject: nextMap,
      isStreaming: Boolean(nextActive && state.streamingSessionIds[nextActive.id]),
    });
  },

  sendMessage: async (content: string, skillId?: string) => {
    if (!get().activeSession) {
      await get().createSession('新对话');
    }
    const state = get();
    const active = state.activeSession;
    if (!active) return;
    const sessionProjectId = active.projectId ?? state.scopedProjectId ?? null;

    const userImg = state.pendingImage;
    const textRef = state.pendingTextReference;
    const composedContent = textRef?.text
      ? (content.trim() ? `[引用文本「${textRef.title || '文本节点'}」]\n${textRef.text}\n\n${content}` : textRef.text)
      : content;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: composedContent,
      imageUrl: userImg || undefined,
      timestamp: Date.now(),
    };

    const updatedMessages = [...active.messages, userMsg];
    const updatedSession: ChatSession = {
      ...active,
      ...(sessionProjectId ? { projectId: sessionProjectId } : {}),
      messages: updatedMessages,
      updatedAt: Date.now(),
      title: active.messages.length === 0 ? composedContent.slice(0, 16) || '新灵感对话' : active.title,
    };

    set((prev) => {
      const nextStreamingIds = { ...prev.streamingSessionIds, [active.id]: true };
      const nextMap = sessionProjectId
        ? { ...prev.lastSessionIdByProject, [sessionProjectId]: active.id }
        : prev.lastSessionIdByProject;
      if (sessionProjectId) saveLastSessionByProject(nextMap);
      return {
        activeSession: prev.activeSessionId === active.id ? updatedSession : prev.activeSession,
        pendingImage: null,
        pendingTextReference: null,
        streamingSessionIds: nextStreamingIds,
        lastSessionIdByProject: nextMap,
        isStreaming: true,
        allSessions: prev.allSessions.some((s) => s.id === active.id)
          ? prev.allSessions.map((s) => (s.id === active.id ? updatedSession : s))
          : [updatedSession, ...prev.allSessions],
        sessions: prev.sessions.map((s) => (s.id === active.id ? updatedSession : s)),
      };
    });

    await db.chatSessions.put(updatedSession);

    const settings = useSettingsStore.getState();

    try {
      const mcpSync = await MCPHostManager.syncAndCollectEnabledTools().catch(() => ({ tools: [], warnings: [] }));
      const configuredServers = await MCPHostManager.listServers().catch(() => []);
      const mcpServersForAcp = configuredServers
        .filter((srv) => srv.enabled && srv.type === 'stdio' && srv.endpoint.trim())
        .map((srv) => ({
          name: srv.name,
          command: srv.endpoint.trim(),
          args: srv.args || [],
          ...(srv.env ? { env: Object.entries(srv.env).map(([name, value]) => ({ name, value })) } : {}),
        }));

      const response = await AIService.chatWithAgent(
        updatedMessages.map((m) => ({
          role: m.role,
          content: m.content,
          imageUrl: m.imageUrl,
        })),
        {
          ...resolveAgentConfig(settings),
          skills: skillId
            ? (settings.agentSkills || []).filter((skill) => skill.id === skillId && skill.enabled)
            : settings.agentSkills || [],
          ...(mcpSync.tools.length > 0 ? { mcpTools: mcpSync.tools } : {}),
          ...(mcpServersForAcp.length > 0 ? { mcpServersForAcp } : {}),
        }
      );

      const warningNote = mcpSync.warnings.length > 0
        ? `\n\n> [MCP 提示] ${mcpSync.warnings.join('；')}`
        : '';

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: response.content + warningNote,
        suggestedPrompts: response.suggestedPrompts,
        ...(response.toolCalls?.length ? { toolCalls: response.toolCalls } : {}),
        usage: response.usage,
        timestamp: Date.now(),
      };

      const finalSession: ChatSession = {
        ...updatedSession,
        messages: [...updatedMessages, assistantMsg],
        updatedAt: Date.now(),
      };

      const latestState = get();
      const nextStreamingIds = { ...latestState.streamingSessionIds };
      delete nextStreamingIds[active.id];
      const targetStillInView =
        latestState.scopedProjectId === (finalSession.projectId ?? null) ||
        latestState.sessions.some((s) => s.id === active.id);
      set({
        activeSession: latestState.activeSessionId === active.id ? finalSession : latestState.activeSession,
        streamingSessionIds: nextStreamingIds,
        isStreaming: Boolean(latestState.activeSessionId && nextStreamingIds[latestState.activeSessionId]),
        allSessions: latestState.allSessions.some((s) => s.id === active.id)
          ? latestState.allSessions.map((session) => (session.id === active.id ? finalSession : session))
          : [finalSession, ...latestState.allSessions],
        sessions: targetStillInView
          ? latestState.sessions.map((session) => (session.id === active.id ? finalSession : session))
          : latestState.sessions,
      });

      await db.chatSessions.put(finalSession);
    } catch (e: any) {
      console.error('Agent chat error:', e);
      const isDesktop = settings.agentExecutionMode === 'desktop-agent';
      const hint = isDesktop
        ? settings.desktopAgentType === 'codebuddy-cli'
          ? '当前接入的是 CodeBuddy CLI，而不是 WorkBuddy。请在同一 Windows 用户终端运行 codebuddy，执行 /login 并选择中国站登录；模型和额度由 CodeBuddy 账号管理。'
          : '请检查所选本地 Agent CLI 的安装、登录和连接配置。'
        : '请点击顶部栏【系统设置】->【模型与 API Key】，使用【测试 Agent 连通性】功能检查服务配置与密钥有效性。';
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        content: `⚠️ 智能体调用异常: ${e?.message || '网络连接失败'}\n\n${hint}`,
        timestamp: Date.now(),
      };

      const errorSession: ChatSession = {
        ...updatedSession,
        messages: [...updatedMessages, errorMsg],
        updatedAt: Date.now(),
      };

      const latestState = get();
      const nextStreamingIds = { ...latestState.streamingSessionIds };
      delete nextStreamingIds[active.id];
      const targetStillInView =
        latestState.scopedProjectId === (errorSession.projectId ?? null) ||
        latestState.sessions.some((s) => s.id === active.id);
      set({
        activeSession: latestState.activeSessionId === active.id ? errorSession : latestState.activeSession,
        streamingSessionIds: nextStreamingIds,
        isStreaming: Boolean(latestState.activeSessionId && nextStreamingIds[latestState.activeSessionId]),
        allSessions: latestState.allSessions.some((s) => s.id === active.id)
          ? latestState.allSessions.map((session) => (session.id === active.id ? errorSession : session))
          : [errorSession, ...latestState.allSessions],
        sessions: targetStillInView
          ? latestState.sessions.map((session) => (session.id === active.id ? errorSession : session))
          : latestState.sessions,
      });

      await db.chatSessions.put(errorSession);
    }
  },

  fillPromptIntoCanvas: (prompt: string) => {
    const canvasStore = useCanvasStore.getState();
    const selectedId = canvasStore.selectedNodeId;
    const selectedNode = selectedId ? canvasStore.nodes.find((n) => n.id === selectedId) : null;

    if (selectedNode) {
      // Situation A: An image is currently selected on canvas -> Evolve from it
      const childId = canvasStore.evolveFromNode(selectedId!, prompt);
      return { nodeId: childId || '', evolved: true };
    } else {
      // Situation B: No image selected -> Spawn independent frame in viewport center
      const vp = canvasStore.viewport;
      // Convert screen viewport center to canvas coordinates
      const centerX = (-vp.x + window.innerWidth / 2 - 200) / vp.zoom;
      const centerY = (-vp.y + window.innerHeight / 2 - 200) / vp.zoom;

      const nodeId = canvasStore.addNode({
        x: centerX,
        y: centerY,
        prompt,
      });
      return { nodeId, evolved: false };
    }
  },

  runMultiAgentBrainstorm: async (concept?: string, imageUrl?: string) => {
    const state = get();
    const cleanConcept = (concept || state.brainstormConcept || '').trim() || '未来视界中的神秘主体';
    const cleanImage = imageUrl || state.pendingImage || undefined;

    set({ isBrainstorming: true, brainstormConcept: cleanConcept });

    const settings = useSettingsStore.getState();

    try {
      const results = await AgentPersonaService.runBrainstorm(cleanConcept, cleanImage, {
        ...resolveModelRoute(settings, 'agent', settings.agentModel, settings.agentModelProviderId),
      });

      set({
        brainstormResults: results,
        isBrainstorming: false,
      });

      return results;
    } catch (err) {
      console.error('Brainstorm error:', err);
      const fallbackResults = AgentPersonaService.generateOfflineBrainstorm(cleanConcept, cleanImage);
      set({
        brainstormResults: fallbackResults,
        isBrainstorming: false,
      });
      return fallbackResults;
    }
  },

  deployBrainstormToCanvas: (results?: PersonaBrainstormResult[], parentNodeId?: string) => {
    const state = get();
    const brainstormList = results || state.brainstormResults;
    if (!brainstormList || brainstormList.length === 0) {
      return { nodeIds: [], frameId: '' };
    }

    const canvasStore = useCanvasStore.getState();
    canvasStore.takeSnapshot();

    // Check parent node: either passed in or currently selected node on canvas
    const pId = parentNodeId || canvasStore.selectedNodeId;
    const parentNode = pId ? canvasStore.nodes.find((n) => n.id === pId) : null;

    let originX = 150;
    let originY = 150;
    let parentImage: string | undefined = undefined;

    if (parentNode) {
      originX = parentNode.position.x + (parentNode.data.width || 420) + 160;
      originY = parentNode.position.y - 120;
      parentImage =
        parentNode.data.resultImageUrl ||
        (parentNode.data.params?.sourceImageUrl as string) ||
        undefined;
    } else {
      const vp = canvasStore.viewport;
      originX = (-vp.x + (typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - 450) / (vp.zoom || 1);
      originY = (-vp.y + (typeof window !== 'undefined' ? window.innerHeight : 800) / 2 - 350) / (vp.zoom || 1);
    }

    const concept = state.brainstormConcept.trim() || '灵感脑暴';
    const createdNodeIds: string[] = [];

    // Arrange in 2x2 grid
    brainstormList.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const posX = originX + col * 460;
      const posY = originY + row * 540;

      const nodeId = canvasStore.addNode({
        x: posX,
        y: posY,
        prompt: item.suggestedPrompt,
        parentId: parentNode?.id,
        sourceImageUrl: parentImage,
      });

      createdNodeIds.push(nodeId);
    });

    // Auto-Group all created nodes into a smart frame
    useCanvasStore.setState({
      selectedNodeIds: createdNodeIds,
      selectedNodeId: createdNodeIds[0] || null,
    });

    const frameTitle = `专家风暴: ${concept.slice(0, 16)}`;
    const frameId = useCanvasStore.getState().createFrameFromSelection(frameTitle, 'indigo');

    return { nodeIds: createdNodeIds, frameId: frameId || '' };
  },

  deploySinglePersonaToCanvas: (result: PersonaBrainstormResult, parentNodeId?: string) => {
    const canvasStore = useCanvasStore.getState();
    canvasStore.takeSnapshot();

    const pId = parentNodeId || canvasStore.selectedNodeId;
    const parentNode = pId ? canvasStore.nodes.find((n) => n.id === pId) : null;
    const concept = get().brainstormConcept.trim() || '灵感推演';

    if (parentNode) {
      const newX = parentNode.position.x + (parentNode.data.width || 420) + 140;
      const newY = parentNode.position.y;
      const parentImage =
        parentNode.data.resultImageUrl ||
        (parentNode.data.params?.sourceImageUrl as string) ||
        undefined;

      const nodeId = canvasStore.addNode({
        x: newX,
        y: newY,
        prompt: result.suggestedPrompt,
        parentId: parentNode.id,
        sourceImageUrl: parentImage,
      });

      return nodeId;
    } else {
      const vp = canvasStore.viewport;
      const posX = (-vp.x + (typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - 200) / (vp.zoom || 1);
      const posY = (-vp.y + (typeof window !== 'undefined' ? window.innerHeight : 800) / 2 - 200) / (vp.zoom || 1);

      const nodeId = canvasStore.addNode({
        x: posX,
        y: posY,
        prompt: result.suggestedPrompt,
      });

      return nodeId;
    }
  },
}));
