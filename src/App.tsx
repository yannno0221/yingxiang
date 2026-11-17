import React, { useEffect } from 'react';
import { ProjectDashboard } from './components/dashboard/ProjectDashboard';
import { InfiniteCanvas } from './components/canvas/InfiniteCanvas';
import { AgentSidecar } from './components/sidecar/AgentSidecar';
import { SettingsModal } from './components/settings/SettingsModal';
import { ToastProvider } from './components/common/Toast';
import { useProjectStore } from './store/projectStore';
import { useSettingsStore } from './store/settingsStore';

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

  const isVideoWallpaper = Boolean(
    wallpaperType === 'video' ||
      (wallpaperUrl && (wallpaperUrl.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(wallpaperUrl)))
  );

  return (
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

      {/* Persistent Multimodal Agent Sidecar (Collapsible / Resizable) */}
      <AgentSidecar />

      {/* Settings & Theming Modal */}
      <SettingsModal />
    </div>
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
