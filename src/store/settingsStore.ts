import { create } from 'zustand';
import { AppSettings, ModelCategory } from '../types';
import { db } from '../db';
import { AIService, ConnectionTestResult } from '../services/api';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { migrateLegacyModelProviders } from '../services/modelProviders';
import { applyThemeMode, getStoredThemeMode, normalizeThemeMode } from '../services/themeMode';

interface SettingsState extends AppSettings {
  isSettingsOpen: boolean;
  settingsTab: 'appearance' | 'api' | 'system' | 'updates';
  modelSettingsCategory: ModelCategory;
  setModelSettingsCategory: (category: ModelCategory) => void;
  setSettingsOpen: (open: boolean, tab?: 'appearance' | 'api' | 'system' | 'updates', category?: ModelCategory) => void;
  setSettingsTab: (tab: 'appearance' | 'api' | 'system' | 'updates') => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  toggleThemeMode: () => void;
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
  modelProviders: undefined,
  agentModelProviderId: undefined,
  themeMode: getStoredThemeMode(),
  wallpaperUrl: '',
  wallpaperPreset: 'dot-grid',
  wallpaperType: 'image',
  videoMuted: true,
  backgroundBlur: 0,
  overlayOpacity: 0,

  defaultModel: 'gpt-image-2',
  defaultRatio: '1:1',
  defaultQuality: 'high',
  defaultFormat: 'auto',
  defaultResolution: '1K',
  availableImageModelCapabilities: {},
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
  desktopAgentType: 'codebuddy-cli',
  desktopAgentBridgeType: 'cli-pipe',
  desktopAgentEndpoint: 'http://127.0.0.1:18488',
  desktopAgentCliCommand: 'codebuddy',
  agentProtocol: 'openai-compatible',
  agentApiKey: '',
  agentBaseUrl: 'https://api.openai.com/v1',
  agentModel: 'gpt-4o',
  availableAgentModels: [],
  agentProvider: 'custom',
  agentSkills: [],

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

  shortcuts: {},
  sidecarShortcut: 'Control+j',
  saveDirectory: 'D:\\AI Infinite Canvas\\outputs',
  updateManifestUrl: '',

  canvasEdgeType: 'smoothstep',
  canvasEdgeAnimated: true,
  smartGuidesEnabled: true,
  snapThreshold: 8,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  isSettingsOpen: false,
  settingsTab: 'api', // 默认聚焦最关键的模型与凭据配置

  modelSettingsCategory: 'image',
  setModelSettingsCategory: (category) => set({ modelSettingsCategory: category }),

  setSettingsOpen: (open, tab, category) =>
    set((state) => ({
      isSettingsOpen: open,
      settingsTab: tab || state.settingsTab || 'api',
      modelSettingsCategory: category || state.modelSettingsCategory,
    })),

  setSettingsTab: (tab) => set({ settingsTab: tab }),

  toggleThemeMode: () => {
    const next = get().themeMode === 'light' ? 'dark' : 'light';
    void get().updateSettings({ themeMode: next });
  },

  updateSettings: async (partial) => {
    set((state) => ({ ...state, ...partial }));
    if (partial.themeMode) applyThemeMode(partial.themeMode);
    try {
      await db.settings.bulkPut(Object.entries(partial).map(([key, value]) => ({ key, value })));
    } catch (e) {
      console.error('Failed to persist settings:', e);
    }
  },

  loadSettings: async () => {
    try {
      const items = await db.settings.toArray();
      const loaded: Record<string, any> = {};
      for (const item of items) loaded[item.key] = item.value;

      if (!Array.isArray(loaded.agentSkills)) loaded.agentSkills = [];
      if (!loaded.defaultResolution) loaded.defaultResolution = DEFAULT_SETTINGS.defaultResolution;
      if (!loaded.defaultFormat) loaded.defaultFormat = DEFAULT_SETTINGS.defaultFormat;
      if (!loaded.themeMode) loaded.themeMode = typeof localStorage !== 'undefined' ? localStorage.getItem('studio-mode') || 'dark' : 'dark';
      loaded.themeMode = normalizeThemeMode(loaded.themeMode);
      const retiredWallpaperIds = ['cyberpunk-dark', 'cosmic-nebula', 'abstract-fluid', 'aurora-borealis', 'golden-cyber', 'deep-forest-mist', 'glass-geometry', 'pure-dark'];
      if (retiredWallpaperIds.includes(loaded.wallpaperPreset)) {
        loaded.wallpaperPreset = 'dot-grid';
        loaded.wallpaperUrl = '';
        loaded.wallpaperType = 'image';
        loaded.backgroundBlur = 0;
        loaded.overlayOpacity = 0;
        await db.settings.put({ key: 'wallpaperPreset', value: 'dot-grid' });
        await db.settings.put({ key: 'wallpaperUrl', value: '' });
        await db.settings.put({ key: 'wallpaperType', value: 'image' });
        await db.settings.put({ key: 'backgroundBlur', value: 0 });
        await db.settings.put({ key: 'overlayOpacity', value: 0 });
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
      // Migrate the old WorkBuddy label when its configured command is CodeBuddy.
      const migrateCodeBuddy = (loaded.desktopAgentType === 'workbuddy' || !loaded.desktopAgentType) &&
        (!loaded.desktopAgentCliCommand || /(^|\s)codebuddy(?:\.exe)?(?:\s|$)/i.test(loaded.desktopAgentCliCommand));
      if (migrateCodeBuddy) {
        loaded.desktopAgentType = 'codebuddy-cli';
        loaded.desktopAgentCliCommand = String(loaded.desktopAgentCliCommand || 'codebuddy').replace(/\s+--acp\b/i, '').trim() || 'codebuddy';
        if (loaded.desktopAgentBridgeType !== 'cli-pipe') loaded.desktopAgentBridgeType = 'cli-pipe';
        await db.settings.put({ key: 'desktopAgentType', value: 'codebuddy-cli' });
        await db.settings.put({ key: 'desktopAgentBridgeType', value: 'cli-pipe' });
        await db.settings.put({ key: 'desktopAgentCliCommand', value: loaded.desktopAgentCliCommand });
      }
      const savedDirectoryEntry = items.find((item) => item.key === 'saveDirectory');
      const hasSavedDirectory = typeof savedDirectoryEntry?.value === 'string' && Boolean(savedDirectoryEntry.value.trim());
      const configuredDir = String(loaded.saveDirectory || DEFAULT_SETTINGS.saveDirectory).trim();
      const normalizedDir = configuredDir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      const shouldResetTemporaryDirectory = /\/test_outputs$/.test(normalizedDir);
      const shouldMigrateOldDefault = normalizedDir === 'd:/image agent/output' || normalizedDir === 'd:/image agent/outputs' || normalizedDir === 'd:/ai infinite canvas/outputs';
      const shouldUseNativeDefault = !hasSavedDirectory || shouldResetTemporaryDirectory || shouldMigrateOldDefault;
      if (shouldResetTemporaryDirectory || shouldMigrateOldDefault) loaded.saveDirectory = DEFAULT_SETTINGS.saveDirectory;

      const native = await NativeBackendBridge.checkHealth();
      if (native.available && native.info?.outputDir) {
        const requestedDirectory = shouldUseNativeDefault ? native.info.outputDir : (loaded.saveDirectory || native.info.outputDir);
        const applied = await NativeBackendBridge.setOutputDir(requestedDirectory);
        loaded.saveDirectory = applied.success ? applied.outputDir : native.info.outputDir;
      }
      if (shouldUseNativeDefault) {
        await db.settings.put({ key: 'saveDirectory', value: loaded.saveDirectory });
      }
      if (!loaded.agentProtocol) {
        if (loaded.agentBaseUrl?.includes('anthropic') || loaded.claudeApiKey) {
          loaded.agentProtocol = 'anthropic-claude';
        } else {
          loaded.agentProtocol = 'openai-compatible';
        }
      }
      if (!loaded.saveDirectory) loaded.saveDirectory = DEFAULT_SETTINGS.saveDirectory;
      if (!Array.isArray(loaded.modelProviders)) {
        loaded.modelProviders = migrateLegacyModelProviders({ ...DEFAULT_SETTINGS, ...loaded }, loaded);
        await db.settings.put({ key: 'modelProviders', value: loaded.modelProviders });
      }
      set((state) => ({ ...state, ...loaded }));
      applyThemeMode(loaded.themeMode);
      if (!items.some((item) => item.key === 'saveDirectory')) {
        await db.settings.put({ key: 'saveDirectory', value: loaded.saveDirectory });
      }
    } catch (e) {
      console.warn('Failed to load settings from DB:', e);
    }
  },

  resetSettings: () => {
    set({ ...DEFAULT_SETTINGS });
    applyThemeMode(DEFAULT_SETTINGS.themeMode);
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
      agentType: s.desktopAgentType || 'codebuddy-cli',
      bridgeType: s.desktopAgentBridgeType || 'cli-pipe',
      endpoint: s.desktopAgentEndpoint || 'http://127.0.0.1:18488',
      cliCommand: s.desktopAgentCliCommand || 'codebuddy',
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
      await get().updateSettings({ availableImageModels: res.models, availableImageModelCapabilities: res.capabilities || {} });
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
