import { useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import { SHORTCUTS, shortcutError, shortcutFromEvent, shortcutLabel, type ShortcutAction } from '../../services/shortcuts';
import { useSettingsStore } from '../../store/settingsStore';

const groups: { label: string; actions: ShortcutAction[] }[] = [
  { label: '视角与搜索', actions: ['pan', 'search', 'resetZoom'] },
  { label: '画布操作', actions: ['undo', 'redo', 'copy', 'paste', 'duplicate', 'delete', 'group', 'ungroup', 'runNode'] },
  { label: '智能体', actions: ['assistant', 'sendMessage'] },
];

export function ShortcutSettings() {
  const shortcuts = useSettingsStore((state) => state.shortcuts);
  const sidecarShortcut = useSettingsStore((state) => state.sidecarShortcut);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const [action, setAction] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState('');

  return (
    <section aria-label="快捷键" className="space-y-3 rounded-xl border border-[var(--color-rule)] p-4 text-[var(--color-ink)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Keyboard size={16} />快捷键</h3>
        <button
          type="button"
          onClick={() => { void updateSettings({ shortcuts: {}, sidecarShortcut: 'Control+j' }); setAction(null); setError(''); }}
          className="flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--color-rule)] px-2.5 text-xs hover:bg-[var(--color-paper-3)]"
        >
          <RotateCcw size={13} />恢复默认快捷键
        </button>
      </div>
      <p className="text-xs text-[var(--color-muted)]">点击要修改的按键后，按下新组合键。按 Esc 取消。</p>
      {groups.map((group) => (
        <div key={group.label} className="rounded-lg border border-[var(--color-rule)]">
          <h4 className="bg-[var(--color-paper-3)] px-3 py-2 text-xs font-medium">{group.label}</h4>
          <ul className="divide-y divide-[var(--color-rule)]">
            {group.actions.map((item) => (
              <li key={item} className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                <span className="text-xs">{SHORTCUTS[item].label}</span>
                <button
                  type="button"
                  aria-label={'修改快捷键 ' + SHORTCUTS[item].label}
                  aria-pressed={action === item}
                  className={'rounded border border-[var(--color-rule)] px-2 py-1.5 font-mono text-xs ' +
                    (action === item ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)]' : 'hover:bg-[var(--color-paper-3)]')}
                  onClick={() => { setAction(item); setError(''); }}
                  onBlur={() => { if (action === item) { setAction(null); setError(''); } }}
                  onKeyDown={(event) => {
                    if (action !== item || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.key === 'Escape') { setAction(null); setError(''); return; }
                    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key) || event.repeat) return;
                    const binding = shortcutFromEvent(event);
                    const conflict = shortcutError({ shortcuts, sidecarShortcut }, item, binding);
                    if (conflict) { setError(conflict); return; }
                    void updateSettings({ shortcuts: { ...useSettingsStore.getState().shortcuts, [item]: binding } });
                    setAction(null);
                    setError('');
                  }}
                >
                  {action === item ? '等待按键…' : shortcutLabel({ shortcuts, sidecarShortcut }, item)}
                </button>
                {action === item && error && <p role="status" className="w-full text-xs text-[var(--color-ink-2)]">{error}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
