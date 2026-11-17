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

  sendMessage: (content: string) => Promise<void>;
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
          title: '视觉创作助手 (Architect)',
          messages: [
            {
              id: `msg-welcome`,
              role: 'assistant',
              content: `你好！我是你的 **AI 视觉创作架构师**。
我可以帮助你：
1. 🎨 **提示词雕琢**：将模糊想法扩展为光影、构图严谨的顶级生图词；
2. 👁️ **多模态看图**：点击画布图片上的【💬 发送给 Agent】，我将逆向解析画风并推导演化分支；
3. 🚀 **画布联动**：点击我生成的【提示词卡片】，可直接注入画布生成新节点或分支！

你可以随时通过 \`Ctrl + J\` 展开或折叠我。试着输入你脑海中的画面吧！`,
              suggestedPrompts: [
                'A solarpunk floating island with lush cascading waterfalls, warm sunset ray-tracing, photorealistic 8k, Unreal Engine 5 render',
              ],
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
      id: `sess-${Date.now()}`,
      title,
      messages: [
        {
          id: `msg-${Date.now()}`,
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
    const remaining = get().sessions.filter((s) => s.id !== id);
    set({
      sessions: remaining,
      activeSessionId: remaining[0]?.id || null,
      activeSession: remaining[0] || null,
    });
  },

  sendMessage: async (content: string) => {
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
    const persona = state.activePersonaId !== 'all' ? AgentPersonaService.getPersona(state.activePersonaId) : undefined;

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
          systemPrompt: persona?.systemPrompt,
          executionMode: settings.agentExecutionMode || 'direct-api',
          desktopAgentType: settings.desktopAgentType || 'workbuddy',
          desktopAgentBridgeType: settings.desktopAgentBridgeType || 'http-proxy',
          desktopAgentEndpoint: settings.desktopAgentEndpoint || 'http://127.0.0.1:11434',
          desktopAgentCliCommand: settings.desktopAgentCliCommand || 'workbuddy',
        }
      );

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: response.content,
        suggestedPrompts: response.suggestedPrompts,
        timestamp: Date.now(),
      };

      const finalSession: ChatSession = {
        ...updatedSession,
        messages: [...updatedMessages, assistantMsg],
        updatedAt: Date.now(),
      };

      set({
        activeSession: finalSession,
        isStreaming: false,
        sessions: get().sessions.map((s) => (s.id === active.id ? finalSession : s)),
      });

      await db.chatSessions.put(finalSession);
    } catch (e: any) {
      console.error('Agent chat error:', e);
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        content: `⚠️ API 调用异常: ${e?.message || '网络连接失败'}\n\n请点击顶部栏【系统设置】->【模型与 API Key】，使用【测试 Agent 连通性】功能检查服务配置与密钥有效性。`,
        timestamp: Date.now(),
      };

      const errorSession: ChatSession = {
        ...updatedSession,
        messages: [...updatedMessages, errorMsg],
        updatedAt: Date.now(),
      };

      set({
        activeSession: errorSession,
        isStreaming: false,
        sessions: get().sessions.map((s) => (s.id === active.id ? errorSession : s)),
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
