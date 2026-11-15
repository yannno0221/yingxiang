import { describe, it, expect, beforeEach } from 'vitest';
import { useSettingsStore } from '../store/settingsStore';

describe('Dynamic Video Wallpaper & Appearance Settings', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      wallpaperUrl: '',
      wallpaperPreset: 'pure-dark',
      wallpaperType: 'image',
      videoMuted: true,
      backgroundBlur: 16,
      overlayOpacity: 72,
    });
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
