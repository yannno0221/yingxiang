import { create } from 'zustand';
import { APP_VERSION } from '../services/appVersion';
import { DesktopAdapter } from '../services/desktopAdapter';
import {
  checkForUpdates,
  DEFAULT_UPDATE_MANIFEST_URL,
  getEffectiveUpdateManifestUrl,
  UpdateCheckResult,
} from '../services/updateChecker';
import { useSettingsStore } from './settingsStore';
import type { UpdateDownloadProgress } from '../components/common/AppIdentityStrip';

interface UpdateState {
  isChecking: boolean;
  isInstalling: boolean;
  checkResult: UpdateCheckResult | null;
  errorMessage: string;
  downloadProgress: UpdateDownloadProgress | null;
  lastCheckedAt: number | null;
  activeManifestUrl: string;
  clearCheckState: () => void;
  checkUpdates: (options?: { silent?: boolean; manifestUrlOverride?: string }) => Promise<UpdateCheckResult | null>;
  installUpdate: (onToast?: (message: string, type?: 'info' | 'success' | 'error') => void) => Promise<void>;
}

const getEnvManifestUrl = (): string => {
  return (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_UPDATE_MANIFEST_URL || '';
};

export const useUpdateStore = create<UpdateState>((set, get) => ({
  isChecking: false,
  isInstalling: false,
  checkResult: null,
  errorMessage: '',
  downloadProgress: null,
  lastCheckedAt: null,
  activeManifestUrl: DEFAULT_UPDATE_MANIFEST_URL,

  clearCheckState: () => set({ checkResult: null, errorMessage: '' }),

  checkUpdates: async (options) => {
    const silent = Boolean(options?.silent);
    if (get().isChecking) return get().checkResult;

    const userManifestUrl =
      options?.manifestUrlOverride !== undefined
        ? options.manifestUrlOverride
        : useSettingsStore.getState().updateManifestUrl || '';
    const effectiveUrl = getEffectiveUpdateManifestUrl(userManifestUrl, getEnvManifestUrl());

    set({
      isChecking: true,
      activeManifestUrl: effectiveUrl,
      ...(silent ? {} : { errorMessage: '' }),
    });

    try {
      const result = await checkForUpdates(APP_VERSION, effectiveUrl);
      set({
        checkResult: result,
        errorMessage: '',
        lastCheckedAt: Date.now(),
        activeManifestUrl: effectiveUrl,
      });
      return result;
    } catch (error) {
      if (!silent) {
        set({
          checkResult: null,
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      }
      return null;
    } finally {
      set({ isChecking: false });
    }
  },

  installUpdate: async (onToast) => {
    const current = get().checkResult;
    if (current?.status !== 'available' || get().isInstalling) return;
    const update = current.manifest;
    const desktopWindow = typeof window !== 'undefined' ? window.desktopWindow : undefined;
    const installerBridge = desktopWindow?.downloadAndInstallUpdate;

    if (!installerBridge) {
      await DesktopAdapter.openExternal(update.downloadUrl);
      return;
    }

    set({
      isInstalling: true,
      errorMessage: '',
      downloadProgress: { phase: 'downloading', bytesWritten: 0, totalBytes: 0, percent: null },
    });

    const unsubscribe = desktopWindow?.onUpdateDownloadProgress?.((progress) => {
      set({ downloadProgress: progress });
    });

    try {
      const result = await installerBridge({
        version: update.version,
        downloadUrl: update.downloadUrl,
        sha256: update.sha256,
      });
      if (!result.success) {
        throw new Error(result.message || '更新安装程序未能启动。');
      }
      onToast?.(`已校验 v${update.version} 安装包，正在启动安装器。Windows 可能会要求管理员确认。`, 'success');
    } catch (error) {
      set({
        errorMessage: error instanceof Error ? error.message : String(error),
        downloadProgress: null,
      });
    } finally {
      unsubscribe?.();
      set({ isInstalling: false });
    }
  },
}));
