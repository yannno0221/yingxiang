import { create } from 'zustand';
import { AppSettings, AspectRatio, Quality } from '../types';
import { WALLPAPER_PRESETS } from '../assets/presets';
import { db } from '../db';

interface SettingsState extends AppSettings {
  isSettingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  loadSettings: () => Promise<void>;
  resetSettings: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  wallpaperUrl: WALLPAPER_PRESETS[0].url,
  wallpaperPreset: WALLPAPER_PRESETS[0].id,
  backgroundBlur: 16,
  overlayOpacity: 72,

  defaultModel: 'dall-e-3',
  defaultRatio: '1:1',
  defaultQuality: 'high',
  defaultFormat: 'png',
  autoSaveInterval: 500,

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
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  isSettingsOpen: false,

  setSettingsOpen: (open) => set({ isSettingsOpen: open }),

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
        set((state) => ({ ...state, ...loaded }));
      }
    } catch (e) {
      console.warn('Failed to load settings from DB:', e);
    }
  },

  resetSettings: () => {
    set({ ...DEFAULT_SETTINGS });
  },
}));
