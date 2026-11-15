import { create } from 'zustand';
import { ChatSession, ChatMessage } from '../types';
import { db } from '../db';
import { AIService } from '../services/api';
import { useSettingsStore } from './settingsStore';
import { useCanvasStore } from './canvasStore';

interface AgentState {
  isSidecarOpen: boolean;
  sidecarWidth: number;
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeSession: ChatSession | null;
  isStreaming: boolean;
  pendingImage: string | null;

  setSidecarOpen: (open: boolean) => void;
  toggleSidecar: () => void;
  setSidecarWidth: (width: number) => void;
  setPendingImage: (imgUrl: string | null) => void;

  loadSessions: () => Promise<void>;
  createSession: (title?: string) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;

  sendMessage: (content: string) => Promise<void>;
  fillPromptIntoCanvas: (prompt: string) => { nodeId: string; evolved: boolean };
}

export const useAgentStore = create<AgentState>((set, get) => ({
  isSidecarOpen: true,
  sidecarWidth: 380,
  sessions: [],
  activeSessionId: null,
  activeSession: null,
  isStreaming: false,
  pendingImage: null,

  setSidecarOpen: (open) => set({ isSidecarOpen: open }),
  toggleSidecar: () => set((state) => ({ isSidecarOpen: !state.isSidecarOpen })),
  setSidecarWidth: (width) => set({ sidecarWidth: Math.max(300, Math.min(650, width)) }),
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
      set({ isStreaming: false });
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
}));
