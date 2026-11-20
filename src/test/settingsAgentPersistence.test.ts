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
