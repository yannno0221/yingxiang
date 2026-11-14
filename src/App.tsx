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
  const backgroundBlur = useSettingsStore((s) => s.backgroundBlur);
  const overlayOpacity = useSettingsStore((s) => s.overlayOpacity);
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  useEffect(() => {
    loadSettings();
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0c10] text-slate-100">
      {/* Background Wallpaper with dynamic blur and glassmorphism overlay */}
      {wallpaperUrl && (
        <div
          className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none transition-all duration-500"
          style={{
            backgroundImage: `url(${wallpaperUrl})`,
            filter: `blur(${backgroundBlur}px) scale(1.05)`,
          }}
        />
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
