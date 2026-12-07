import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { ShortcutSettings } from '../components/settings/ShortcutSettings';
import { useSettingsStore } from '../store/settingsStore';
import { matchesShortcut, shortcutError } from '../services/shortcuts';

describe('System shortcut configuration', () => {
  beforeEach(() => useSettingsStore.getState().resetSettings());
  afterEach(() => { cleanup(); useSettingsStore.getState().resetSettings(); });

  it('captures, persists, and applies a new shortcut binding', () => {
    render(<ShortcutSettings />);
    const button = screen.getByRole('button', { name: '修改快捷键 搜索节点' });
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'k', ctrlKey: true });
    const preferences = useSettingsStore.getState();
    expect(preferences.shortcuts?.search).toBe('Ctrl+K');
    expect(matchesShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, preferences, 'search')).toBe(true);
  });

  it('rejects shortcut conflicts and restores defaults', () => {
    const current = useSettingsStore.getState();
    expect(shortcutError(current, 'search', 'Ctrl+G')).toContain('编组为画框');
    render(<ShortcutSettings />);
    fireEvent.click(screen.getByRole('button', { name: '恢复默认快捷键' }));
    expect(useSettingsStore.getState().shortcuts).toEqual({});
  });
});
