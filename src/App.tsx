import React, { lazy, Suspense, useEffect, useState } from 'react';

const ProjectDashboard = lazy(() => import('./components/dashboard/ProjectDashboard').then((module) => ({ default: module.ProjectDashboard })));
const InfiniteCanvas = lazy(() => import('./components/canvas/InfiniteCanvas').then((module) => ({ default: module.InfiniteCanvas })));
const AgentSidecar = lazy(() => import('./components/sidecar/AgentSidecar').then((module) => ({ default: module.AgentSidecar })));
const MCPManagerModal = lazy(() => import('./components/sidecar/MCPManagerModal').then((module) => ({ default: module.MCPManagerModal })));
const SettingsModal = lazy(() => import('./components/settings/SettingsModal').then((module) => ({ default: module.SettingsModal })));

const ViewportFallback: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center bg-[var(--color-paper)] text-[var(--color-muted)]">
    加载工作台
  </div>
);
import { ToastProvider } from './components/common/Toast';
import { useProjectStore } from './store/projectStore';
import { useSettingsStore } from './store/settingsStore';
import { useAgentStore } from './store/agentStore';
import { useUpdateStore } from './store/updateStore';
import { useCanvasWorkspaceStore } from './store/canvasWorkspaceStore';
import { flushActiveCanvasSave } from './store/generationRegistry';
import { applyThemeMode } from './services/themeMode';
import { DesktopAdapter } from './services/desktopAdapter';
import { CanvasMcpBridgeClient } from './services/canvasMcpBridge';
import { WallpaperField } from './components/common/WallpaperField';
import { SplashScreen } from './components/common/SplashScreen';
import { AppWindowTopbar } from './components/common/AppWindowTopbar';
import { UpdateAnnouncementModal } from './components/common/UpdateAnnouncementModal';
import { APP_VERSION } from './services/appVersion';

interface AppContentProps {
  splashDone?: boolean;
}

export const AppContent: React.FC<AppContentProps> = ({ splashDone = true }) => {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const wallpaperType = useSettingsStore((s) => s.wallpaperType);
  const wallpaperPreset = useSettingsStore((s) => s.wallpaperPreset);
  const themeMode = useSettingsStore((s) => s.themeMode || 'dark');
  const videoMuted = useSettingsStore((s) => s.videoMuted ?? true);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  useEffect(() => {
    loadSettings();
    void CanvasMcpBridgeClient.start();
    const updateTimer = window.setTimeout(() => {
      void useUpdateStore.getState().checkUpdates({ silent: true });
    }, 2500);
    const updateInterval = window.setInterval(() => {
      void useUpdateStore.getState().checkUpdates({ silent: true });
    }, 4 * 60 * 60 * 1000);
    return () => {
      window.clearTimeout(updateTimer);
      window.clearInterval(updateInterval);
      CanvasMcpBridgeClient.stop();
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const currentProjectId = useProjectStore.getState().activeProjectId;
      if (currentProjectId) {
        useCanvasWorkspaceStore.getState().captureProjectWorkspace(currentProjectId);
      }
      void flushActiveCanvasSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, []);

  useEffect(() => {
    applyThemeMode(themeMode);
    if (typeof window !== 'undefined' && window.desktopWindow?.setTheme) {
      void window.desktopWindow.setTheme(themeMode === 'light' ? 'light' : 'dark').catch(() => {});
    }
  }, [themeMode]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.desktop = DesktopAdapter.isDesktop ? 'true' : 'false';
    }
  }, []);

  useEffect(() => {
    if (!activeProjectId) {
      useAgentStore.getState().setSidecarOpen(false);
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--studio-toolbar-bottom', '48px');
      }
    }
  }, [activeProjectId]);

  const isVideoWallpaper = Boolean(
    wallpaperType === 'video' ||
      (wallpaperUrl && (wallpaperUrl.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(wallpaperUrl)))
  );

  return (
    <Suspense fallback={<ViewportFallback />}>
    <div className="relative h-dvh w-full overflow-clip bg-[var(--color-paper)] text-[var(--color-ink)] font-sans">
      {wallpaperUrl ? (
        isVideoWallpaper ? (
          <video src={wallpaperUrl} autoPlay loop muted={videoMuted} playsInline className="absolute inset-0 z-0 h-full w-full object-cover pointer-events-none will-change-transform" style={{ filter: backgroundBlur ? `blur(${backgroundBlur}px)` : undefined, transform: backgroundBlur ? 'scale(1.04)' : undefined }} />
        ) : (
          <div className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none will-change-transform" style={{ backgroundImage: `url(${wallpaperUrl})`, filter: backgroundBlur ? `blur(${backgroundBlur}px)` : undefined, transform: backgroundBlur ? 'scale(1.04)' : undefined }} />
        )
      ) : (
        <WallpaperField presetId={wallpaperPreset} />
      )}
      <div className="absolute inset-0 z-0 pointer-events-none" style={{ opacity: overlayOpacity / 100, background: 'var(--wallpaper-veil)' }} />

      {/* Shared Window Topbar across Dashboard and Canvas with browser-style open tabs */}
      <AppWindowTopbar />

      {/* Main Viewport: Dashboard vs Infinite Canvas (offset beneath the 48px window topbar) */}
      <div className="relative z-10 w-full h-full pt-[48px] flex overflow-hidden">
        {activeProjectId ? <InfiniteCanvas key={activeProjectId} /> : <ProjectDashboard />}
      </div>

      {/* Subtle Bottom-Left Version Watermark */}
      <div
        data-testid="app-version-watermark"
        className="pointer-events-none fixed bottom-2 left-3 z-20 select-none text-[10px] font-normal tracking-wide text-[var(--color-muted)] opacity-55"
      >
        v{APP_VERSION}
      </div>

      {/* The sidecar stays mounted for session continuity, but is forcibly closed in the project hall. */}
      <AgentSidecar />

      {/* Bidirectional MCP Manager Modal (Assistant MCP Tools & External Agent -> Canvas MCP Server) */}
      <MCPManagerModal />

      {/* Settings & Theming Modal */}
      <SettingsModal />

      {/* Post-update Announcement Modal */}
      <UpdateAnnouncementModal ready={splashDone} />
    </div>
    </Suspense>
  );
};

export const App: React.FC = () => {
  const [splashDone, setSplashDone] = useState(false);
  return (
    <ToastProvider>
      <AppContent splashDone={splashDone} />
      {!splashDone && <SplashScreen onComplete={() => setSplashDone(true)} />}
    </ToastProvider>
  );
};

export default App;
