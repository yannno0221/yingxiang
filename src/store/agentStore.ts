import { create } from 'zustand';
import { ChatSession, ChatMessage } from '../types';
import { db } from '../db';
import { AIService } from '../services/api';
import { isAbortError } from '../services/agentThinking';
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

interface ActiveAgentRequest {
  controller: AbortController;
  token: string;
  assistantMsgId: string;
  startedAt: number;
  thinkingStartedAt: number | null;
}

const activeAgentRequests = new Map<string, ActiveAgentRequest>();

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
  pendingImageLabel: string | null;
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
  setPendingImage: (imgUrl: string | null, label?: string | null) => void;
  setPendingTextReference: (ref: { title?: string; text: string } | null) => void;

  loadSessions: (projectIdOverride?: string | null) => Promise<void>;
  syncProjectSessions: (projectId: string | null, preferredSessionId?: string | null) => Promise<void>;
  applyProjectWorkspace: (projectId: string | null, workspace: AgentWorkspaceViewConfig) => Promise<void>;
  deleteSessionsForProject: (projectId: string) => Promise<void>;
  createSession: (title?: string) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;

  sendMessage: (content: string, skillId?: string) => Promise<void>;
  stopGeneration: (sessionId?: string) => void;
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
  pendingImageLabel: null,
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
  setPendingImage: (imgUrl, label) => set({
    pendingImage: imgUrl,
    pendingImageLabel: imgUrl ? (label?.trim() || '画布参考图') : null,
    ...(imgUrl ? { isSidecarOpen: true } : {}),
  }),
  setPendingTextReference: (ref) => set({ pendingTextReference: ref, ...(ref ? { isSidecarOpen: true } : {}) }),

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
      pendingImageLabel: null,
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
    for (const sid of toDelete) {
      const activeReq = activeAgentRequests.get(sid);
      if (activeReq) {
        activeAgentRequests.delete(sid);
        activeReq.controller.abort();
      }
    }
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
    const activeReq = activeAgentRequests.get(id);
    if (activeReq) {
      activeAgentRequests.delete(id);
      activeReq.controller.abort();
    }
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

  stopGeneration: (sessionId) => {
    const state = get();
    const targetSessionId = sessionId || state.activeSessionId;
    if (!targetSessionId) return;

    const activeReq = activeAgentRequests.get(targetSessionId);
    if (activeReq) {
      activeAgentRequests.delete(targetSessionId);
      activeReq.controller.abort();
    }

    const session =
      (state.activeSession?.id === targetSessionId ? state.activeSession : null) ||
      state.sessions.find((s) => s.id === targetSessionId) ||
      state.allSessions.find((s) => s.id === targetSessionId);

    const nextStreamingIds = { ...state.streamingSessionIds };
    delete nextStreamingIds[targetSessionId];

    if (!session) {
      set({
        streamingSessionIds: nextStreamingIds,
        isStreaming: Boolean(state.activeSessionId && nextStreamingIds[state.activeSessionId]),
      });
      return;
    }

    const now = Date.now();
    const assistantMsgId = activeReq?.assistantMsgId;
    const hasPlaceholder = assistantMsgId
      ? session.messages.some((m) => m.id === assistantMsgId)
      : false;

    const finalizedMessages = hasPlaceholder
      ? session.messages.map((m) => {
          if (m.id !== assistantMsgId) return m;
          const partialContent = m.content || '';
          const partialThinking = m.thinking || '';
          const durationMs =
            m.thinkingDurationMs ??
            (activeReq?.thinkingStartedAt ? Math.max(0, now - activeReq.thinkingStartedAt) : undefined);
          return {
            ...m,
            content: partialContent,
            ...(partialThinking ? { thinking: partialThinking } : {}),
            ...(durationMs !== undefined && partialThinking ? { thinkingDurationMs: durationMs } : {}),
            isThinking: false,
            stopped: true,
            suggestedPrompts: partialContent ? AIService.extractPrompts(partialContent) : m.suggestedPrompts,
          };
        })
      : [
          ...session.messages,
          {
            id: assistantMsgId || `msg-stop-${now}`,
            role: 'assistant' as const,
            content: '',
            isThinking: false,
            stopped: true,
            timestamp: now,
          },
        ];

    const stoppedSession: ChatSession = {
      ...session,
      messages: finalizedMessages,
      updatedAt: now,
    };

    const targetStillInView =
      state.scopedProjectId === (stoppedSession.projectId ?? null) ||
      state.sessions.some((s) => s.id === targetSessionId);

    set({
      activeSession: state.activeSessionId === targetSessionId ? stoppedSession : state.activeSession,
      streamingSessionIds: nextStreamingIds,
      isStreaming: Boolean(state.activeSessionId && nextStreamingIds[state.activeSessionId]),
      allSessions: state.allSessions.some((s) => s.id === targetSessionId)
        ? state.allSessions.map((s) => (s.id === targetSessionId ? stoppedSession : s))
        : [stoppedSession, ...state.allSessions],
      sessions: targetStillInView
        ? state.sessions.map((s) => (s.id === targetSessionId ? stoppedSession : s))
        : state.sessions,
    });

    void Promise.resolve(db.chatSessions.put(stoppedSession)).catch(() => {});
  },

  sendMessage: async (content: string, skillId?: string) => {
    if (!get().activeSession) {
      await get().createSession('新对话');
    }
    const state = get();
    const active = state.activeSession;
    if (!active) return;
    const sessionProjectId = active.projectId ?? state.scopedProjectId ?? null;

    const existingReq = activeAgentRequests.get(active.id);
    if (existingReq) {
      activeAgentRequests.delete(active.id);
      existingReq.controller.abort();
    }

    const controller = new AbortController();
    const requestToken = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    const assistantMsgId = `msg-${now + 1}-${Math.random().toString(36).slice(2, 6)}`;
    const reqEntry: ActiveAgentRequest = {
      controller,
      token: requestToken,
      assistantMsgId,
      startedAt: now,
      thinkingStartedAt: null,
    };
    activeAgentRequests.set(active.id, reqEntry);

    const settings = useSettingsStore.getState();
    const userImg = state.pendingImage;
    const userImgLabel = state.pendingImageLabel;
    const textRef = state.pendingTextReference;
    const invokedSkill = skillId
      ? (settings.agentSkills || []).find((skill) => skill.id === skillId && skill.enabled)
      : undefined;
    const composedContent = textRef?.text
      ? (content.trim() ? `[引用文本「${textRef.title || '文本节点'}」]\n${textRef.text}\n\n${content}` : textRef.text)
      : content;
    const userMsg: ChatMessage = {
      id: `msg-${now}`,
      role: 'user',
      content: composedContent,
      ...(invokedSkill ? { skillName: invokedSkill.name } : {}),
      imageUrl: userImg || undefined,
      ...(userImg && userImgLabel ? { imageLabel: userImgLabel } : {}),
      timestamp: now,
    };

    const streamingAssistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      isThinking: true,
      timestamp: now + 1,
    };

    const baseMessages = [...active.messages, userMsg];
    const messagesWithPlaceholder = [...baseMessages, streamingAssistantPlaceholder];
    const persistedUserSession: ChatSession = {
      ...active,
      ...(sessionProjectId ? { projectId: sessionProjectId } : {}),
      messages: baseMessages,
      updatedAt: now,
      title: active.messages.length === 0 ? composedContent.slice(0, 16) || '新灵感对话' : active.title,
    };
    const liveSession: ChatSession = {
      ...persistedUserSession,
      messages: messagesWithPlaceholder,
    };

    const applySessionPatch = (nextSession: ChatSession, finished: boolean) => {
      const latestState = get();
      const nextStreamingIds = { ...latestState.streamingSessionIds };
      if (finished) {
        delete nextStreamingIds[active.id];
      } else {
        nextStreamingIds[active.id] = true;
      }
      const targetStillInView =
        latestState.scopedProjectId === (nextSession.projectId ?? null) ||
        latestState.sessions.some((s) => s.id === active.id);
      set({
        activeSession: latestState.activeSessionId === active.id ? nextSession : latestState.activeSession,
        streamingSessionIds: nextStreamingIds,
        isStreaming: Boolean(latestState.activeSessionId && nextStreamingIds[latestState.activeSessionId]),
        allSessions: latestState.allSessions.some((s) => s.id === active.id)
          ? latestState.allSessions.map((session) => (session.id === active.id ? nextSession : session))
          : [nextSession, ...latestState.allSessions],
        sessions: targetStillInView
          ? latestState.sessions.map((session) => (session.id === active.id ? nextSession : session))
          : latestState.sessions,
      });
    };

    set((prev) => {
      const nextStreamingIds = { ...prev.streamingSessionIds, [active.id]: true };
      const nextMap = sessionProjectId
        ? { ...prev.lastSessionIdByProject, [sessionProjectId]: active.id }
        : prev.lastSessionIdByProject;
      if (sessionProjectId) saveLastSessionByProject(nextMap);
      return {
        activeSession: prev.activeSessionId === active.id ? liveSession : prev.activeSession,
        pendingImage: null,
        pendingImageLabel: null,
        pendingTextReference: null,
        streamingSessionIds: nextStreamingIds,
        lastSessionIdByProject: nextMap,
        isStreaming: true,
        allSessions: prev.allSessions.some((s) => s.id === active.id)
          ? prev.allSessions.map((s) => (s.id === active.id ? liveSession : s))
          : [liveSession, ...prev.allSessions],
        sessions: prev.sessions.map((s) => (s.id === active.id ? liveSession : s)),
      };
    });

    await db.chatSessions.put(persistedUserSession);

    const isStillActiveRequest = () => {
      const current = activeAgentRequests.get(active.id);
      return Boolean(current && current.token === requestToken && !controller.signal.aborted);
    };

    try {
      const mcpSync = await MCPHostManager.syncAndCollectEnabledTools().catch(() => ({ tools: [], warnings: [] }));
      if (!isStillActiveRequest()) return;
      const configuredServers = await MCPHostManager.listServers().catch(() => []);
      if (!isStillActiveRequest()) return;
      const mcpServersForAcp = configuredServers
        .filter((srv) => srv.enabled && srv.type === 'stdio' && srv.endpoint.trim())
        .map((srv) => ({
          name: srv.name,
          command: srv.endpoint.trim(),
          args: srv.args || [],
          ...(srv.env ? { env: Object.entries(srv.env).map(([name, value]) => ({ name, value })) } : {}),
        }));

      const apiMessages = baseMessages
        .filter((m) => !(m.role === 'assistant' && !m.content.trim() && !m.thinking?.trim()))
        .map((m) => ({
          role: m.role,
          content: m.content,
          imageUrl: m.imageUrl,
        }));

      const response = await AIService.chatWithAgent(
        apiMessages,
        {
          ...resolveAgentConfig(settings),
          skills: skillId
            ? (settings.agentSkills || []).filter((skill) => skill.id === skillId && skill.enabled)
            : settings.agentSkills || [],
          ...(mcpSync.tools.length > 0 ? { mcpTools: mcpSync.tools } : {}),
          ...(mcpServersForAcp.length > 0 ? { mcpServersForAcp } : {}),
          signal: controller.signal,
          stream: true,
          onProgress: (progress) => {
            if (!isStillActiveRequest()) return;
            if (progress.thinking && reqEntry.thinkingStartedAt === null) {
              reqEntry.thinkingStartedAt = Date.now();
            }
            const latestState = get();
            const currentSession =
              (latestState.activeSession?.id === active.id ? latestState.activeSession : null) ||
              latestState.allSessions.find((s) => s.id === active.id) ||
              liveSession;
            const nextMessages = currentSession.messages.map((m) => {
              if (m.id !== assistantMsgId) return m;
              return {
                ...m,
                ...(progress.thinking !== undefined ? { thinking: progress.thinking } : {}),
                ...(progress.content !== undefined ? { content: progress.content } : {}),
                ...(progress.isThinking !== undefined ? { isThinking: progress.isThinking } : {}),
                ...(progress.toolCalls?.length ? { toolCalls: progress.toolCalls } : {}),
              };
            });
            applySessionPatch({ ...currentSession, messages: nextMessages, updatedAt: Date.now() }, false);
          },
        }
      );

      const currentEntry = activeAgentRequests.get(active.id);
      if (!currentEntry || currentEntry.token !== requestToken) {
        return;
      }
      activeAgentRequests.delete(active.id);

      const warningNote = mcpSync.warnings.length > 0
        ? `\n\n> [MCP 提示] ${mcpSync.warnings.join('；')}`
        : '';

      const finalContent = (response.content || '') + warningNote;
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: finalContent,
        ...(response.thinking ? { thinking: response.thinking } : {}),
        ...(response.thinkingDurationMs !== undefined ? { thinkingDurationMs: response.thinkingDurationMs } : {}),
        isThinking: false,
        ...(response.stopped ? { stopped: true } : {}),
        suggestedPrompts: response.suggestedPrompts,
        ...(response.toolCalls?.length ? { toolCalls: response.toolCalls } : {}),
        usage: response.usage,
        timestamp: Date.now(),
      };

      const finalSession: ChatSession = {
        ...persistedUserSession,
        messages: [...baseMessages, assistantMsg],
        updatedAt: Date.now(),
      };

      applySessionPatch(finalSession, true);
      await db.chatSessions.put(finalSession);
    } catch (e: any) {
      const currentEntry = activeAgentRequests.get(active.id);
      if (!currentEntry || currentEntry.token !== requestToken) {
        return;
      }
      activeAgentRequests.delete(active.id);

      if (isAbortError(e, controller.signal)) {
        const latestState = get();
        const currentSession =
          (latestState.activeSession?.id === active.id ? latestState.activeSession : null) ||
          latestState.allSessions.find((s) => s.id === active.id) ||
          liveSession;
        const stoppedSession: ChatSession = {
          ...currentSession,
          messages: currentSession.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  isThinking: false,
                  stopped: true,
                  suggestedPrompts: m.content ? AIService.extractPrompts(m.content) : m.suggestedPrompts,
                }
              : m
          ),
          updatedAt: Date.now(),
        };
        applySessionPatch(stoppedSession, true);
        await db.chatSessions.put(stoppedSession);
        return;
      }

      console.error('Agent chat error:', e);
      const isDesktop = settings.agentExecutionMode === 'desktop-agent';
      const hint = isDesktop
        ? settings.desktopAgentType === 'codebuddy-cli'
          ? '当前接入的是 CodeBuddy CLI，而不是 WorkBuddy。请在同一 Windows 用户终端运行 codebuddy，执行 /login 并选择中国站登录；模型和额度由 CodeBuddy 账号管理。'
          : '请检查所选本地 Agent CLI 的安装、登录和连接配置。'
        : '请打开【系统设置】->【模型管理】->【Agent 模型】，进入对应供应商配置页面检查 API 地址、密钥与模型设置，并点击连通性测试图标确认服务可用。';
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        content: `智能体调用异常: ${e?.message || '网络连接失败'}\n\n${hint}`,
        timestamp: Date.now(),
      };

      const errorSession: ChatSession = {
        ...persistedUserSession,
        messages: [...baseMessages, errorMsg],
        updatedAt: Date.now(),
      };

      applySessionPatch(errorSession, true);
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
