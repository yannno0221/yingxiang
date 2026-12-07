export const SHORTCUTS = {
  pan: { label: '按住平移画布', keys: ['Space'] },
  search: { label: '搜索节点', keys: ['Ctrl+F'] },
  resetZoom: { label: '重置缩放', keys: ['Ctrl+0'] },
  undo: { label: '撤销', keys: ['Ctrl+Z'] },
  redo: { label: '重做', keys: ['Ctrl+Y', 'Ctrl+Shift+Z'] },
  copy: { label: '复制节点', keys: ['Ctrl+C'] },
  paste: { label: '粘贴节点', keys: ['Ctrl+V'] },
  duplicate: { label: '创建节点副本', keys: ['Ctrl+D'] },
  delete: { label: '删除节点', keys: ['Delete', 'Backspace'] },
  group: { label: '编组为画框', keys: ['Ctrl+G'] },
  ungroup: { label: '解散画框', keys: ['Ctrl+Shift+G'] },
  runNode: { label: '运行选中节点', keys: ['Ctrl+Enter'] },
  assistant: { label: '展开或收起助手', keys: ['Ctrl+J'] },
  sendMessage: { label: '发送助手消息', keys: ['Enter'] },
} as const;

export type ShortcutAction = keyof typeof SHORTCUTS;
export type ShortcutOverrides = Partial<Record<ShortcutAction, string>>;
type ShortcutPreferences = { shortcuts?: ShortcutOverrides; sidecarShortcut?: string };
type ShortcutKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

const modifiers = ['Ctrl', 'Alt', 'Shift', 'Meta'];

function normalizeKey(key: string): string {
  if (key === ' ' || /^(space|spacebar)$/i.test(key)) return 'Space';
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase();
  const namedKeys = ['Enter', 'Delete', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  return namedKeys.find((name) => name.toLowerCase() === key.toLowerCase()) ||
    (/^f([1-9]|1[0-2])$/i.test(key) ? key.toUpperCase() : '');
}

function normalizeShortcut(value: string): string {
  const parts = value.split('+').map((part) => part.trim());
  const key = normalizeKey(parts.pop() || '');
  if (!key) return '';
  const canonical = parts.map((part) => {
    if (/^control$/i.test(part)) return 'Ctrl';
    if (/^(cmd|command)$/i.test(part)) return 'Meta';
    return modifiers.find((modifier) => modifier.toLowerCase() === part.toLowerCase());
  });
  if (canonical.some((part) => !part) || new Set(canonical).size !== canonical.length) return '';
  return [...modifiers.filter((modifier) => canonical.includes(modifier)), key].join('+');
}

export function shortcutFromEvent(event: ShortcutKeyEvent): string {
  const key = normalizeKey(event.key);
  if (!key) return '';
  return [
    ...(event.ctrlKey ? ['Ctrl'] : []),
    ...(event.altKey ? ['Alt'] : []),
    ...(event.shiftKey ? ['Shift'] : []),
    ...(event.metaKey ? ['Meta'] : []),
    key,
  ].join('+');
}

function defaultShortcuts(action: ShortcutAction): string[] {
  return SHORTCUTS[action].keys.flatMap((key) => key.startsWith('Ctrl+')
    ? [key, normalizeShortcut(key.replace('Ctrl+', 'Meta+'))]
    : [key]);
}

export function shortcutKeys(preferences: ShortcutPreferences, action: ShortcutAction): string[] {
  const override = normalizeShortcut(preferences.shortcuts?.[action] || '');
  if (override) return [override];
  const legacy = action === 'assistant' ? normalizeShortcut(preferences.sidecarShortcut || '') : '';
  if (legacy && legacy !== 'Ctrl+J') return [legacy];
  return defaultShortcuts(action);
}

export function shortcutLabel(preferences: ShortcutPreferences, action: ShortcutAction): string {
  return shortcutKeys(preferences, action)[0].replace('Meta', '⌘');
}

export function matchesShortcut(event: ShortcutKeyEvent, preferences: ShortcutPreferences, action: ShortcutAction): boolean {
  return shortcutKeys(preferences, action).includes(shortcutFromEvent(event));
}

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}

export function isGlobalShortcutBlocked(event: KeyboardEvent): boolean {
  return event.defaultPrevented || event.isComposing || isEditableShortcutTarget(event.target) ||
    Boolean(document.querySelector('[aria-modal="true"], [data-block-shortcuts]'));
}

export function shortcutReleased(event: ShortcutKeyEvent, binding: string): boolean {
  const parts = binding.split('+');
  const modifierKeys = ['Control', 'Alt', 'Shift', 'Meta'];
  const index = modifierKeys.indexOf(event.key);
  return index >= 0 ? parts.slice(0, -1).includes(modifiers[index]) : normalizeKey(event.key) === parts[parts.length - 1];
}

export function shortcutError(preferences: ShortcutPreferences, action: ShortcutAction, binding: string): string {
  const [key] = binding.split('+').slice(-1);
  const isBare = !binding.includes('+');
  const hasCommand = /(^|\+)(Ctrl|Alt|Meta)\+/.test(binding);
  if (!binding || (isBare && action !== 'pan' && action !== 'delete' && action !== 'sendMessage' && !/^F\d+$/.test(key))) {
    return '请使用组合键，或选择 F1–F12 功能键。';
  }
  if (['runNode', 'sendMessage'].includes(action) && /^[A-Z0-9]$/.test(key) && !hasCommand) {
    return '文字输入键需搭配 Ctrl、Alt 或 ⌘。';
  }
  if (binding === 'Shift+Enter' || (action === 'sendMessage' && isBare && key !== 'Enter' && !/^F\d+$/.test(key))) {
    return '请选择 Enter、功能键或其他组合键，保留 Shift+Enter 换行。';
  }
  const conflict = (Object.keys(SHORTCUTS) as ShortcutAction[])
    .find((candidate) => candidate !== action && shortcutKeys(preferences, candidate).includes(binding));
  return conflict ? '此快捷键已用于「' + SHORTCUTS[conflict].label + '」。' : '';
}
