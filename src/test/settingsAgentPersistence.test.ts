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
    expect(settings.saveDirectory).toBe('D:\\image agent\\outputs');
    expect((await db.settings.get('desktopAgentType'))?.value).toBe('codebuddy-cli');
    expect((await db.settings.get('desktopAgentBridgeType'))?.value).toBe('cli-pipe');
    expect((await db.settings.get('saveDirectory'))?.value).toBe('D:\\image agent\\outputs');
  });
});
