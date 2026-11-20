import React, { lazy, Suspense, useEffect } from 'react';

const ProjectDashboard = lazy(() => import('./components/dashboard/ProjectDashboard').then((module) => ({ default: module.ProjectDashboard })));
const InfiniteCanvas = lazy(() => import('./components/canvas/InfiniteCanvas').then((module) => ({ default: module.InfiniteCanvas })));
const AgentSidecar = lazy(() => import('./components/sidecar/AgentSidecar').then((module) => ({ default: module.AgentSidecar })));
const SettingsModal = lazy(() => import('./components/settings/SettingsModal').then((module) => ({ default: module.SettingsModal })));

const ViewportFallback: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center bg-[var(--color-paper,#0e1117)] text-[11px] uppercase tracking-[0.24em] text-neutral-500">
    Loading workspace
  </div>
);
import { ToastProvider } from './components/common/Toast';
import { useProjectStore } from './store/projectStore';
import { useSettingsStore } from './store/settingsStore';
import { useAgentStore } from './store/agentStore';

export const AppContent: React.FC = () => {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const wallpaperUrl = useSettingsStore((s) => s.wallpaperUrl);
  const wallpaperType = useSettingsStore((s) => s.wallpaperType);
  const videoMuted = useSettingsStore((s) => s.videoMuted ?? true);
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    if (!activeProjectId) useAgentStore.getState().setSidecarOpen(false);
  }, [activeProjectId]);

  const isVideoWallpaper = Boolean(
    wallpaperType === 'video' ||
      (wallpaperUrl && (wallpaperUrl.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(wallpaperUrl)))
  );

  return (
    <Suspense fallback={<ViewportFallback />}>
    <div className="relative w-screen h-screen overflow-hidden bg-[var(--color-paper,#0e1117)] text-[var(--color-ink,#f1f5f9)] font-sans">
      {/* Background Wallpaper (Live Video or High-res Image) with dynamic blur and glassmorphism overlay */}
      {wallpaperUrl && (
        isVideoWallpaper ? (
          <video
            src={wallpaperUrl}
            autoPlay
            loop
            muted={videoMuted}
            playsInline
            className="absolute inset-0 z-0 w-full h-full object-cover pointer-events-none transition-all duration-500"
            style={{
              filter: `blur(${backgroundBlur}px) scale(1.05)`,
            }}
          />
        ) : (
          <div
            className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none transition-all duration-500"
            style={{
              backgroundImage: `url(${wallpaperUrl})`,
              filter: `blur(${backgroundBlur}px) scale(1.05)`,
            }}
          />
        )
      )}

      {/* Dark Overlay Layer */}
      <div
        className="absolute inset-0 z-0 pointer-events-none transition-colors duration-300"
        style={{
          backgroundColor: `rgba(10, 12, 16, ${overlayOpacity / 100})`,
        }}
      />

      {/* Main Viewport: Dashboard vs Infinite Canvas */}
      <div className="relative z-10 w-full h-full flex overflow-hidden">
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
