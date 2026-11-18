import { create } from 'zustand';
import { AppSettings, AspectRatio, Quality } from '../types';
import { WALLPAPER_PRESETS } from '../assets/presets';
import { db } from '../db';
import { AIService, ConnectionTestResult } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';

interface SettingsState extends AppSettings {
  isSettingsOpen: boolean;
  settingsTab: 'appearance' | 'api' | 'defaults' | 'system';
  setSettingsOpen: (open: boolean, tab?: 'appearance' | 'api' | 'defaults' | 'system') => void;
  setSettingsTab: (tab: 'appearance' | 'api' | 'defaults' | 'system') => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  loadSettings: () => Promise<void>;
  resetSettings: () => void;
  testLocalConnection: () => Promise<{ ok: boolean; message: string }>;
  testImageApiConnection: () => Promise<ConnectionTestResult>;
  testAgentApiConnection: () => Promise<ConnectionTestResult>;
  testTextApiConnection: () => Promise<ConnectionTestResult>;
  testDesktopAgentConnection: () => Promise<{ ok: boolean; message: string; latencyMs: number }>;
  fetchImageModels: () => Promise<{ ok: boolean; models: string[]; message: string }>;
  fetchAgentModels: () => Promise<{ ok: boolean; models: string[]; message: string }>;
  fetchTextModels: () => Promise<{ ok: boolean; models: string[]; message: string }>;
}

const DEFAULT_SETTINGS: AppSettings = {
  wallpaperUrl: WALLPAPER_PRESETS[0].url,
  wallpaperPreset: WALLPAPER_PRESETS[0].id,
  wallpaperType: 'image',
  videoMuted: true,
  backgroundBlur: 16,
  overlayOpacity: 72,

  defaultModel: 'gpt-image-2',
  defaultRatio: '1:1',
  defaultQuality: 'high',
  defaultFormat: 'png',
  autoSaveInterval: 500,

  // 1. Image Generation Engine (/v1/images/generations)
  imageApiKey: '',
  imageBaseUrl: 'https://api.openai.com/v1',
  imageModel: 'gpt-image-2',
  availableImageModels: [],
  engineMode: 'cloud',
  localEngineType: 'comfyui',
  localEndpoint: 'http://127.0.0.1:8188',
  comfyuiCheckpoint: 'v1-5-pruned-emaonly.safetensors',
  comfyuiSteps: 20,
  comfyuiCfg: 7.0,
  comfyuiSampler: 'euler',
  comfyuiScheduler: 'normal',

  // 2. Sidecar Agent & Prompt Architect (/v1/chat/completions, /v1/messages, or Local Host Agent)
  agentExecutionMode: 'direct-api',
  desktopAgentType: 'workbuddy',
  desktopAgentBridgeType: 'acp-stdio',
  desktopAgentEndpoint: 'http://127.0.0.1:18488',
  desktopAgentCliCommand: 'codebuddy --acp',
  agentProtocol: 'openai-compatible',
  agentApiKey: '',
  agentBaseUrl: 'https://api.openai.com/v1',
  agentModel: 'gpt-4o',
  availableAgentModels: [],
  agentProvider: 'custom',

  // 3. Vision Prompt Reversal / Text Node Engine
  textModelProtocol: 'openai-compatible',
  textModelApiKey: '',
  textModelBaseUrl: 'https://api.openai.com/v1',
  textModel: 'gpt-4o',
  availableTextModels: [],

  // Legacy fallback compatibility
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  claudeApiKey: '',
  claudeBaseUrl: '',
  deepseekApiKey: '',
  deepseekBaseUrl: 'https://api.deepseek.com',
  customBaseUrl: '',
  customApiKey: '',

  sidecarShortcut: 'Control+j',
  saveDirectory: 'D:\\image agent\\output',

  canvasEdgeType: 'smoothstep',
  canvasEdgeAnimated: true,
  smartGuidesEnabled: true,
  snapThreshold: 8,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  isSettingsOpen: false,
  settingsTab: 'api', // 默认聚焦最关键的模型与凭据配置

  setSettingsOpen: (open, tab) =>
    set((state) => ({
      isSettingsOpen: open,
      settingsTab: tab || state.settingsTab || 'api',
    })),

  setSettingsTab: (tab) => set({ settingsTab: tab }),

  updateSettings: async (partial) => {
    set((state) => ({ ...state, ...partial }));
    try {
      for (const [key, value] of Object.entries(partial)) {
        await db.settings.put({ key, value });
      }
    } catch (e) {
      console.error('Failed to persist settings:', e);
    }
  },

  loadSettings: async () => {
    try {
      const items = await db.settings.toArray();
      if (items.length > 0) {
        const loaded: Record<string, any> = {};
        for (const item of items) {
          loaded[item.key] = item.value;
        }
        // Auto migrate legacy keys if new separated keys are not set
        if (!loaded.imageApiKey && (loaded.openaiApiKey || loaded.customApiKey)) {
          loaded.imageApiKey = loaded.openaiApiKey || loaded.customApiKey;
        }
        if (!loaded.imageBaseUrl && (loaded.openaiBaseUrl || loaded.customBaseUrl)) {
          loaded.imageBaseUrl = loaded.openaiBaseUrl || loaded.customBaseUrl;
        }
        if (!loaded.agentApiKey && (loaded.deepseekApiKey || loaded.openaiApiKey || loaded.customApiKey)) {
          loaded.agentApiKey = loaded.deepseekApiKey || loaded.openaiApiKey || loaded.customApiKey;
          if (loaded.deepseekApiKey) {
            loaded.agentProvider = 'deepseek';
            loaded.agentBaseUrl = loaded.deepseekBaseUrl || 'https://api.deepseek.com';
            loaded.agentModel = 'deepseek-chat';
          }
        }
        if (!loaded.agentProtocol) {
          if (loaded.agentBaseUrl?.includes('anthropic') || loaded.claudeApiKey) {
            loaded.agentProtocol = 'anthropic-claude';
          } else {
            loaded.agentProtocol = 'openai-compatible';
          }
        }
        set((state) => ({ ...state, ...loaded }));
      }
    } catch (e) {
      console.warn('Failed to load settings from DB:', e);
    }
  },

  resetSettings: () => {
    set({ ...DEFAULT_SETTINGS });
  },

  testLocalConnection: async () => {
    const endpoint = get().localEndpoint || 'http://127.0.0.1:8188';
    try {
      // Attempt to probe local endpoints (ComfyUI /system_stats or SD-WebUI /docs)
      const res = await fetch(`${endpoint.replace(/\/$/, '')}/system_stats`, {
        method: 'GET',
        signal: AbortSignal.timeout(2500),
      }).catch(() => null);

      if (res && res.ok) {
        return { ok: true, message: `✅ 成功连通本地算力服务 (${endpoint})，ComfyUI 引擎已在线！` };
      }
      
      const ping = await fetch(endpoint, { method: 'HEAD', signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (ping) {
        return { ok: true, message: `✅ 成功探测到本地服务端点 (${endpoint}) 正常在线！` };
      }
      return { ok: false, message: `⚠️ 未探测到本地运行服务 (${endpoint})，请确认 ComfyUI / WebUI 已启动` };
    } catch (err: any) {
      return { ok: false, message: `连接异常: ${err?.message || err}` };
    }
  },

  testImageApiConnection: async () => {
    const s = get();
    return AIService.testImageApiConnection({
      apiKey: s.imageApiKey || s.openaiApiKey || s.customApiKey,
      baseUrl: s.imageBaseUrl || s.openaiBaseUrl || s.customBaseUrl,
      model: s.imageModel || s.defaultModel,
    });
  },

  testAgentApiConnection: async () => {
    const s = get();
    return AIService.testAgentApiConnection({
      apiKey: s.agentApiKey || s.deepseekApiKey || s.openaiApiKey || s.customApiKey,
      baseUrl: s.agentBaseUrl || s.deepseekBaseUrl || s.openaiBaseUrl || s.customBaseUrl,
      model: s.agentModel,
      protocol: s.agentProtocol,
    });
  },

  testTextApiConnection: async () => {
    const s = get();
    return AIService.testTextApiConnection({
      apiKey: s.textModelApiKey || s.agentApiKey || s.openaiApiKey || s.customApiKey,
      baseUrl: s.textModelBaseUrl || s.agentBaseUrl || s.openaiBaseUrl || s.customBaseUrl,
      model: s.textModel || 'gpt-4o',
      protocol: s.textModelProtocol || 'openai-compatible',
    });
  },

  testDesktopAgentConnection: async () => {
    const s = get();
    return NativeBackendBridge.testDesktopAgent({
      agentType: s.desktopAgentType || 'workbuddy',
      bridgeType: s.desktopAgentBridgeType || 'http-proxy',
      endpoint: s.desktopAgentEndpoint || 'http://127.0.0.1:11434',
      cliCommand: s.desktopAgentCliCommand || 'workbuddy',
    });
  },

  fetchImageModels: async () => {
    const s = get();
    const apiKey = s.imageApiKey || s.openaiApiKey || s.customApiKey;
    const baseUrl = s.imageBaseUrl || s.openaiBaseUrl || s.customBaseUrl;
    const res = await AIService.fetchAvailableModels({
      apiKey,
      baseUrl,
      protocol: 'openai-compatible',
    });
    if (res.ok && res.models.length > 0) {
      await get().updateSettings({ availableImageModels: res.models });
      // If current imageModel is not in the list and dall-e-3 exists or first model
      if (!res.models.includes(s.imageModel) && res.models.length > 0) {
        const preferred = res.models.find((m) => /dall-e|flux|sd|image/i.test(m)) || res.models[0];
        if (preferred) {
          await get().updateSettings({ imageModel: preferred });
        }
      }
    }
    return res;
  },

  fetchAgentModels: async () => {
    const s = get();
    const apiKey = s.agentApiKey || s.deepseekApiKey || s.openaiApiKey || s.customApiKey;
    const baseUrl = s.agentBaseUrl || s.deepseekBaseUrl || s.openaiBaseUrl || s.customBaseUrl;
    const res = await AIService.fetchAvailableModels({
      apiKey,
      baseUrl,
      protocol: s.agentProtocol,
    });
    if (res.ok && res.models.length > 0) {
      await get().updateSettings({ availableAgentModels: res.models });
      if (!res.models.includes(s.agentModel) && res.models.length > 0) {
        const preferred = res.models.find((m) => /gpt-4o|deepseek|claude/i.test(m)) || res.models[0];
        if (preferred) {
          await get().updateSettings({ agentModel: preferred });
        }
      }
    }
    return res;
  },

  fetchTextModels: async () => {
    const s = get();
    const apiKey = s.textModelApiKey || s.agentApiKey || s.openaiApiKey || s.customApiKey;
    const baseUrl = s.textModelBaseUrl || s.agentBaseUrl || s.openaiBaseUrl || s.customBaseUrl;
    const res = await AIService.fetchAvailableModels({
      apiKey,
      baseUrl,
      protocol: s.textModelProtocol || 'openai-compatible',
    });
    if (res.ok && res.models.length > 0) {
      await get().updateSettings({ availableTextModels: res.models });
      if (!res.models.includes(s.textModel || '') && res.models.length > 0) {
        const preferred = res.models.find((m) => /gpt-4o|claude|qwen|vl/i.test(m)) || res.models[0];
        if (preferred) {
          await get().updateSettings({ textModel: preferred });
        }
      }
    }
    return res;
  },
}));
