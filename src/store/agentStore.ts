import { create } from 'zustand';
import { ChatSession, ChatMessage } from '../types';
import { db } from '../db';
import { AIService } from '../services/api';
import { useSettingsStore } from './settingsStore';
import { useCanvasStore } from './canvasStore';
import {
  AgentPersonaService,
  PersonaBrainstormResult,
} from '../services/agentPersonas';

interface AgentState {
  isSidecarOpen: boolean;
  sidecarWidth: number;
  sidecarMode: 'docked' | 'floating';
  floatingPosition: { x: number; y: number };
  floatingSize: { width: number; height: number };
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeSession: ChatSession | null;
  isStreaming: boolean;
  pendingImage: string | null;

  // Multi-Agent Personas & Brainstorming
  activePersonaId: string | 'all';
  brainstormConcept: string;
  brainstormResults: PersonaBrainstormResult[];
  isBrainstorming: boolean;

  setActivePersonaId: (id: string | 'all') => void;
  setBrainstormConcept: (concept: string) => void;
  setSidecarOpen: (open: boolean) => void;
  toggleSidecar: () => void;
  setSidecarWidth: (width: number) => void;
  setSidecarMode: (mode: 'docked' | 'floating') => void;
  setFloatingPosition: (pos: { x: number; y: number }) => void;
  setFloatingSize: (size: { width: number; height: number }) => void;
  setPendingImage: (imgUrl: string | null) => void;

  loadSessions: () => Promise<void>;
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
  sessions: [],
  activeSessionId: null,
  activeSession: null,
  isStreaming: false,
  pendingImage: null,

  // Multi-Agent Personas & Brainstorming
  activePersonaId: 'all',
  brainstormConcept: '',
  brainstormResults: [],
  isBrainstorming: false,

  setActivePersonaId: (id) => set({ activePersonaId: id }),
  setBrainstormConcept: (concept) => set({ brainstormConcept: concept }),
  setSidecarOpen: (open) => set({ isSidecarOpen: open }),
  toggleSidecar: () => set((state) => ({ isSidecarOpen: !state.isSidecarOpen })),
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

  loadSessions: async () => {
    try {
      let sessions = await db.chatSessions.toArray();
      if (sessions.length === 0) {
        const initialSession: ChatSession = {
          id: `sess-${Date.now()}`,
          title: '智能体 (Agent)',
          messages: [
            {
              id: `msg-welcome`,
              role: 'assistant',
              content: `你好！我是纯粹智能体（Agent）。
已就绪，随时为你提供严谨的逻辑推理、常识解答、代码编程、多模态图文分析以及视觉创意辅助。

你可以直接向我提问任何问题，或将画布中的图片发送给我进行深度分析。`,
              timestamp: Date.now(),
            },
          ],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await db.chatSessions.add(initialSession);
        sessions = [initialSession];
      }

      const sorted = sessions.sort((a, b) => b.updatedAt - a.updatedAt);
      set({
        sessions: sorted,
        activeSessionId: sorted[0]?.id || null,
        activeSession: sorted[0] || null,
      });
    } catch (e) {
      console.error('Failed to load chat sessions:', e);
    }
  },

  createSession: async (title = '新对话') => {
    const newSession: ChatSession = {
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      messages: [
        {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          role: 'assistant',
          content: '新会话已开启。请描述你的生图需求，或者发送画布图片让我解析。',
          timestamp: Date.now(),
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await db.chatSessions.add(newSession);
    set((state) => ({
      sessions: [newSession, ...state.sessions],
      activeSessionId: newSession.id,
      activeSession: newSession,
    }));
    return newSession.id;
  },

  selectSession: async (id) => {
    const sess = await db.chatSessions.get(id);
    if (sess) {
      set({ activeSessionId: id, activeSession: sess });
    }
  },

  deleteSession: async (id) => {
    await db.chatSessions.delete(id);
    const remaining = get().sessions.filter((session) => session.id !== id);
    if (!remaining.length) {
      set({ sessions: [], activeSessionId: null, activeSession: null });
      await get().createSession();
      return;
    }
    const activeStillExists = remaining.some((session) => session.id === get().activeSessionId);
    const nextActive = activeStillExists ? get().activeSession : remaining[0];
    set({
      sessions: remaining,
      activeSessionId: nextActive?.id || null,
      activeSession: nextActive || null,
    });
  },

  sendMessage: async (content: string, skillId?: string) => {
    const state = get();
    const active = state.activeSession;
    if (!active) return;

    const userImg = state.pendingImage;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content,
      imageUrl: userImg || undefined,
      timestamp: Date.now(),
    };

    const updatedMessages = [...active.messages, userMsg];
    const updatedSession: ChatSession = {
      ...active,
      messages: updatedMessages,
      updatedAt: Date.now(),
      title: active.messages.length <= 1 ? content.slice(0, 16) || '新灵感对话' : active.title,
    };

    set({
      activeSession: updatedSession,
      pendingImage: null,
      isStreaming: true,
      sessions: state.sessions.map((s) => (s.id === active.id ? updatedSession : s)),
    });

    await db.chatSessions.put(updatedSession);

    const settings = useSettingsStore.getState();

    try {
      const response = await AIService.chatWithAgent(
        updatedMessages.map((m) => ({
          role: m.role,
          content: m.content,
          imageUrl: m.imageUrl,
        })),
        {
          apiKey: settings.agentApiKey || settings.imageApiKey || settings.openaiApiKey || settings.customApiKey,
          baseUrl: settings.agentBaseUrl || settings.imageBaseUrl || settings.openaiBaseUrl || settings.customBaseUrl,
          model: settings.agentModel || 'gpt-4o',
          protocol: settings.agentProtocol || 'openai-compatible',
          executionMode: settings.agentExecutionMode || 'direct-api',
          desktopAgentType: settings.desktopAgentType || 'codebuddy-cli',
          desktopAgentBridgeType: settings.desktopAgentBridgeType || 'cli-pipe',
          desktopAgentEndpoint: settings.desktopAgentEndpoint || 'http://127.0.0.1:18488',
          desktopAgentCliCommand: settings.desktopAgentCliCommand || 'codebuddy',
          skills: skillId
            ? (settings.agentSkills || []).filter((skill) => skill.id === skillId && skill.enabled)
            : settings.agentSkills || [],
        }
      );

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: response.content,
        suggestedPrompts: response.suggestedPrompts,
        usage: response.usage,
        timestamp: Date.now(),
      };

      const finalSession: ChatSession = {
        ...updatedSession,
        messages: [...updatedMessages, assistantMsg],
        updatedAt: Date.now(),
      };

      const latestState = get();
      set({
        activeSession: latestState.activeSessionId === active.id ? finalSession : latestState.activeSession,
        isStreaming: false,
        sessions: latestState.sessions.map((session) => (session.id === active.id ? finalSession : session)),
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
      set({
        activeSession: latestState.activeSessionId === active.id ? errorSession : latestState.activeSession,
        isStreaming: false,
        sessions: latestState.sessions.map((session) => (session.id === active.id ? errorSession : session)),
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
        title: '灵感生图框 (Agent Generated)',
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
        apiKey: settings.agentApiKey || settings.imageApiKey || settings.openaiApiKey || settings.customApiKey,
        baseUrl: settings.agentBaseUrl || settings.imageBaseUrl || settings.openaiBaseUrl || settings.customBaseUrl,
        model: settings.agentModel || 'gpt-4o',
        protocol: settings.agentProtocol || 'openai-compatible',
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
        title: `[${item.tag}] ${concept.slice(0, 12)}`,
        parentId: parentNode?.id,
        sourceImageUrl: parentImage,
        edgeLabel: item.tag,
      });

      // Update edge stroke color to match persona accentColor
      if (parentNode?.id) {
        const edgeId = `edge-${parentNode.id}-${nodeId}`;
        useCanvasStore.setState((s) => ({
          edges: s.edges.map((e) =>
            e.id === edgeId
              ? {
                  ...e,
                  style: { stroke: item.accentColor || '#6366f1', strokeWidth: 3 },
                  labelStyle: { fill: '#ffffff', fontSize: 10, fontWeight: 600 },
                  labelBgStyle: { fill: '#0f172a', fillOpacity: 0.95, rx: 6, ry: 6 },
                }
              : e
          ),
        }));
      }

      createdNodeIds.push(nodeId);
    });

    // Auto-Group all created nodes into a smart frame
    useCanvasStore.setState({
      selectedNodeIds: createdNodeIds,
      selectedNodeId: createdNodeIds[0] || null,
    });

    const frameTitle = `⚡ 专家风暴: ${concept.slice(0, 16)}`;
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
        title: `[${result.tag}] ${concept.slice(0, 12)}`,
        parentId: parentNode.id,
        sourceImageUrl: parentImage,
        edgeLabel: result.tag,
      });

      const edgeId = `edge-${parentNode.id}-${nodeId}`;
      useCanvasStore.setState((s) => ({
        edges: s.edges.map((e) =>
          e.id === edgeId
            ? {
                ...e,
                style: { stroke: result.accentColor || '#6366f1', strokeWidth: 3 },
                labelStyle: { fill: '#ffffff', fontSize: 10, fontWeight: 600 },
                labelBgStyle: { fill: '#0f172a', fillOpacity: 0.95, rx: 6, ry: 6 },
              }
            : e
        ),
      }));

      return nodeId;
    } else {
      const vp = canvasStore.viewport;
      const posX = (-vp.x + (typeof window !== 'undefined' ? window.innerWidth : 1200) / 2 - 200) / (vp.zoom || 1);
      const posY = (-vp.y + (typeof window !== 'undefined' ? window.innerHeight : 800) / 2 - 200) / (vp.zoom || 1);

      const nodeId = canvasStore.addNode({
        x: posX,
        y: posY,
        prompt: result.suggestedPrompt,
        title: `[${result.tag}] ${concept.slice(0, 12)}`,
      });

      return nodeId;
    }
  },
}));
