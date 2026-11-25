import React, { lazy, Suspense, useEffect } from 'react';

const ProjectDashboard = lazy(() => import('./components/dashboard/ProjectDashboard').then((module) => ({ default: module.ProjectDashboard })));
const InfiniteCanvas = lazy(() => import('./components/canvas/InfiniteCanvas').then((module) => ({ default: module.InfiniteCanvas })));
const AgentSidecar = lazy(() => import('./components/sidecar/AgentSidecar').then((module) => ({ default: module.AgentSidecar })));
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
import { applyThemeMode } from './services/themeMode';
import { WallpaperField } from './components/common/WallpaperField';
import { DesktopTitleBar } from './components/common/AppIdentityStrip';

export const AppContent: React.FC = () => {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const wallpaperType = useSettingsStore((s) => s.wallpaperType);
  const wallpaperPreset = useSettingsStore((s) => s.wallpaperPreset);
  const themeMode = useSettingsStore((s) => s.themeMode || 'dark');
  const videoMuted = useSettingsStore((s) => s.videoMuted ?? true);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const isDesktopShell = typeof window !== 'undefined' && Boolean(window.__IS_DESKTOP__);

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    if (!activeProjectId) useAgentStore.getState().setSidecarOpen(false);
  }, [activeProjectId]);

  const isVideoWallpaper = Boolean(
    wallpaperType === 'video' ||
      (wallpaperUrl && (wallpaperUrl.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(wallpaperUrl)))
  );

  return (
    <Suspense fallback={<ViewportFallback />}>
    <div className={`app-shell relative flex flex-col h-dvh w-full overflow-clip bg-[var(--color-paper)] text-[var(--color-ink)] font-sans ${isDesktopShell ? 'app-shell--desktop' : ''}`}>
      {wallpaperUrl ? (
        isVideoWallpaper ? (
          <video src={wallpaperUrl} autoPlay loop muted={videoMuted} playsInline className="absolute inset-0 z-0 h-full w-full object-cover pointer-events-none" style={{ filter: backgroundBlur ? `blur(${backgroundBlur}px)` : undefined }} />
        ) : (
          <div className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none" style={{ backgroundImage: `url(${wallpaperUrl})`, filter: backgroundBlur ? `blur(${backgroundBlur}px)` : undefined }} />
        )
      ) : (
        <WallpaperField presetId={wallpaperPreset} />
      )}
      <div className="absolute inset-0 z-0 pointer-events-none" style={{ opacity: overlayOpacity / 100, background: 'var(--wallpaper-veil)' }} />

      <DesktopTitleBar />

      {/* Main Viewport: Dashboard vs Infinite Canvas */}
      <div className="app-shell__viewport relative z-10 w-full min-h-0 flex-1 flex overflow-hidden">
        {activeProjectId ? <InfiniteCanvas /> : <ProjectDashboard />}
      </div>

      {/* The sidecar stays mounted for session continuity, but is forcibly closed in the project hall. */}
      <AgentSidecar />

      {/* Settings & Theming Modal */}
      <SettingsModal />
    </div>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
};

export default App;
