import React, { useEffect } from 'react';
import { useSettingsStore } from '../../store/settingsStore';

interface DesktopWindowBridge {
  setTheme: (themeMode: 'dark' | 'light') => Promise<boolean>;
}

declare global {
  interface Window {
    desktopWindow?: DesktopWindowBridge;
  }
}

export const DesktopTitleBar: React.FC = () => {
  const themeMode = useSettingsStore((state) => state.themeMode || 'dark');
  const bridge = typeof window !== 'undefined' ? window.desktopWindow : undefined;

  useEffect(() => {
    if (!bridge) return;
    void bridge.setTheme(themeMode === 'light' ? 'light' : 'dark').catch(() => {});
  }, [bridge, themeMode]);

  if (!bridge) return null;

  return (
    <header className="app-brand-strip" aria-label="AI 无限画布应用标题栏">
      <div className="app-brand-strip__identity">
        <span className="app-brand-strip__mark"><img src="/icon.ico" alt="" width="18" height="18" /></span>
        <span className="app-brand-strip__name">AI 无限画布</span>
      </div>
    </header>
  );
};



