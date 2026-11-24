import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { NativeBackendBridge } from '../services/nativeBackendBridge';
import { useSettingsStore } from '../store/settingsStore';

describe('Agent provider and output-directory migrations', () => {
  beforeEach(async () => {
    await db.settings.clear();
    useSettingsStore.getState().resetSettings();
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({ available: false });
  });

  it('persists enabled and disabled Agent Skills across app reloads', async () => {
    const skills = [{
      id: 'skill-persisted', name: 'image-review', description: 'Review image composition', instructions: 'Describe subject and framing.',
      enabled: false, createdAt: 10, updatedAt: 20,
      frontmatter: { custom: { display_name: '画面审阅', version: '1.0.0' } },
      resources: [{ path: 'references/style.md', mediaType: 'text/markdown', encoding: 'utf8' as const, content: 'Use monochrome.' }],
    }];
    await useSettingsStore.getState().updateSettings({ agentSkills: skills });
    useSettingsStore.getState().resetSettings();
    await useSettingsStore.getState().loadSettings();
    expect(useSettingsStore.getState().agentSkills).toEqual(skills);
  });

  it('replaces retired wallpaper presets with the local animated dot-grid wallpaper', async () => {
    await db.settings.bulkPut([
      { key: 'wallpaperPreset', value: 'cosmic-nebula' },
      { key: 'wallpaperUrl', value: 'https://legacy.example/nebula.jpg' },
      { key: 'wallpaperType', value: 'image' },
      { key: 'backgroundBlur', value: 18 },
      { key: 'overlayOpacity', value: 72 },
    ]);
    await useSettingsStore.getState().loadSettings();
    const settings = useSettingsStore.getState();
    expect(settings.wallpaperPreset).toBe('dot-grid');
    expect(settings.wallpaperUrl).toBe('');
    expect(settings.backgroundBlur).toBe(0);
    expect(settings.overlayOpacity).toBe(0);
    expect((await db.settings.get('wallpaperPreset'))?.value).toBe('dot-grid');
  });

  it('migrates the old CodeBuddy ACP label to CodeBuddy CLI and resets a temporary output folder', async () => {
    await db.settings.bulkPut([
      { key: 'desktopAgentType', value: 'workbuddy' },
      { key: 'desktopAgentBridgeType', value: 'acp-stdio' },
      { key: 'desktopAgentCliCommand', value: 'codebuddy --acp' },
      { key: 'saveDirectory', value: 'D:\\image agent\\test_outputs' },
    ]);

    await useSettingsStore.getState().loadSettings();

    const settings = useSettingsStore.getState();
    expect(settings.desktopAgentType).toBe('codebuddy-cli');
    expect(settings.desktopAgentBridgeType).toBe('cli-pipe');
    expect(settings.desktopAgentCliCommand).toBe('codebuddy');
    expect(settings.saveDirectory).toBe('D:\\AI Infinite Canvas\\outputs');
    expect((await db.settings.get('desktopAgentType'))?.value).toBe('codebuddy-cli');
    expect((await db.settings.get('desktopAgentBridgeType'))?.value).toBe('cli-pipe');
    expect((await db.settings.get('saveDirectory'))?.value).toBe('D:\\AI Infinite Canvas\\outputs');
  });


  it('migrates the previous shared D drive default to the current Windows user output folder', async () => {
    const outputDir = 'D:\\AI Infinite Canvas\\studio-user\\outputs';
    await db.settings.put({ key: 'saveDirectory', value: 'D:\\image agent\\outputs' });
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({
      available: true,
      info: { status: 'ok', platform: 'win32', nodeVersion: 'v22', outputDir, database: { engine: 'node:sqlite', filePath: 'db.sqlite', fileSizeBytes: 0, projectsCount: 0, nodesCount: 0, edgesCount: 0 } },
    });
    const setDirectory = vi.spyOn(NativeBackendBridge, 'setOutputDir').mockResolvedValue({ success: true, outputDir });

    await useSettingsStore.getState().loadSettings();

    expect(setDirectory).toHaveBeenCalledWith(outputDir);
    expect(useSettingsStore.getState().saveDirectory).toBe(outputDir);
    expect((await db.settings.get('saveDirectory'))?.value).toBe(outputDir);
  });
  it('uses the native per-user D drive folder for a first-time desktop profile', async () => {
    await db.settings.clear();
    const outputDir = 'D:\\AI Infinite Canvas\\alice\\outputs';
    vi.spyOn(NativeBackendBridge, 'checkHealth').mockResolvedValue({
      available: true,
      info: { status: 'ok', platform: 'win32', nodeVersion: 'v22', outputDir, database: { engine: 'node:sqlite', filePath: 'db.sqlite', fileSizeBytes: 0, projectsCount: 0, nodesCount: 0, edgesCount: 0 } },
    });
    const setDirectory = vi.spyOn(NativeBackendBridge, 'setOutputDir').mockResolvedValue({ success: true, outputDir });

    await useSettingsStore.getState().loadSettings();

    expect(setDirectory).toHaveBeenCalledWith(outputDir);
    expect(useSettingsStore.getState().saveDirectory).toBe(outputDir);
    expect((await db.settings.get('saveDirectory'))?.value).toBe(outputDir);
  });
});
