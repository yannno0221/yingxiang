import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { useSettingsStore } from '../store/settingsStore';
import { WALLPAPER_PRESETS } from '../assets/presets';
import { normalizeThemeMode, applyThemeMode } from '../services/themeMode';

describe('Dynamic Video Wallpaper & Appearance Settings', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      wallpaperUrl: '',
      wallpaperPreset: 'dot-grid',
      wallpaperType: 'image',
      videoMuted: true,
      backgroundBlur: 16,
      overlayOpacity: 72,
    });
  });

  it('offers three local studio wallpaper patterns including the required dot grid', () => {
    expect(WALLPAPER_PRESETS).toHaveLength(3);
    expect(WALLPAPER_PRESETS.map((preset) => preset.pattern)).toContain('dot-grid');
    expect(WALLPAPER_PRESETS.every((preset) => !('url' in preset))).toBe(true);
    expect(useSettingsStore.getState().wallpaperPreset).toBe('dot-grid');
    expect(useSettingsStore.getState().wallpaperUrl).toBe('');
  });

  it('keeps one dot source and removes dots from the line and orbit wallpapers', () => {
    const styles = fs.readFileSync('src/index.css', 'utf8');
    const canvas = fs.readFileSync('src/components/canvas/InfiniteCanvas.tsx', 'utf8');

    expect(canvas).not.toContain('BackgroundVariant.Dots');
    expect(styles).toContain('.studio-wallpaper--dot-grid');
    expect(styles).toContain('background-image: radial-gradient(var(--wallpaper-dot) 0.65px, transparent 1px);');
    expect(styles.match(/radial-gradient\(var\(--wallpaper-dot\)/g)).toHaveLength(2);
    expect(styles).not.toMatch(/.studio-wallpaper--signal-flow[\s\S]*?radial-gradient\(var\(--wallpaper-dot\)/);
    expect(styles).not.toMatch(/.studio-wallpaper--orbit[\s\S]*?radial-gradient\(var\(--wallpaper-dot\)/);
    expect(styles).toContain('.studio-wallpaper--orbit::after { content: none; }');
    expect(styles).not.toMatch(/\.studio-wallpaper--orbit::after \{[^}]*border:/);
    expect(styles).not.toMatch(/\.studio-wallpaper--orbit::after \{[^}]*background: radial-gradient/);
    expect(styles).toContain('[data-theme="dark"] .studio-wallpaper--dot-grid');
    expect(styles).toContain('radial-gradient(var(--wallpaper-dot) 1px, transparent 1.35px)');
    expect(styles).not.toContain('studio-orbit-drift');
    expect(styles).not.toContain('.studio-wallpaper__center-veil');
    expect(styles).not.toContain('.studio-wallpaper__logo');
    expect(styles).toContain('history-gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 168px), 1fr))');
    expect(fs.readFileSync('src/tokens.css', 'utf8')).toContain('--wallpaper-dot: oklch(84% 0.008 250 / 0.14);');
  });

  it('applies and normalizes explicit light and dark theme modes', () => {
    expect(normalizeThemeMode('light')).toBe('light');
    expect(normalizeThemeMode('system')).toBe('dark');
    expect(applyThemeMode('light')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(applyThemeMode('dark')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('should support dynamic video wallpaper settings', () => {
    const videoUrl = 'data:video/mp4;base64,AAAAHGZ0eXBtcDQyAAAAAW1wNDJpc29t';
    useSettingsStore.getState().updateSettings({
      wallpaperUrl: videoUrl,
      wallpaperPreset: 'custom-video',
      wallpaperType: 'video',
      videoMuted: true,
    });

    const state = useSettingsStore.getState();
    expect(state.wallpaperType).toBe('video');
    expect(state.wallpaperPreset).toBe('custom-video');
    expect(state.wallpaperUrl).toBe(videoUrl);
    expect(state.videoMuted).toBe(true);
  });

  it('should toggle video sound mute status', () => {
    useSettingsStore.getState().updateSettings({
      wallpaperType: 'video',
      videoMuted: true,
    });
    expect(useSettingsStore.getState().videoMuted).toBe(true);

    useSettingsStore.getState().updateSettings({
      videoMuted: false,
    });
    expect(useSettingsStore.getState().videoMuted).toBe(false);
  });

  it('should correctly detect video formats from file extension or data URL', () => {
    const isVideo = (url: string, type?: string) =>
      type === 'video' ||
      Boolean(url && (url.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(url)));

    expect(isVideo('https://cdn.example.com/cyber-loop.mp4')).toBe(true);
    expect(isVideo('https://cdn.example.com/ambient-aurora.webm')).toBe(true);
    expect(isVideo('data:video/mp4;base64,xxxx')).toBe(true);
    expect(isVideo('https://images.unsplash.com/photo-1.jpg')).toBe(false);
    expect(isVideo('https://images.unsplash.com/photo-1.jpg', 'video')).toBe(true);
  });
});
