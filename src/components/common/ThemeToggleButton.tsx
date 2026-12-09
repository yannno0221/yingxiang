import React from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';

export const ThemeToggleButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const themeMode = useSettingsStore((state) => state.themeMode || 'dark');
  const toggleThemeMode = useSettingsStore((state) => state.toggleThemeMode);
  const handleToggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const transitionDocument = document as Document & {
      startViewTransition?: (callback: () => void) => { finished?: Promise<void> };
    };
    if (reducedMotion || !transitionDocument.startViewTransition) {
      toggleThemeMode();
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)));
    const root = document.documentElement;
    root.style.setProperty('--theme-origin-x', x + 'px');
    root.style.setProperty('--theme-origin-y', y + 'px');
    root.style.setProperty('--theme-radius', radius + 'px');
    root.classList.add('theme-transitioning');
    const transition = transitionDocument.startViewTransition(() => {
      flushSync(() => {
        toggleThemeMode();
      });
    });
    void Promise.resolve(transition?.finished).finally(() => {
      root.classList.remove('theme-transitioning');
    });
  };
  return (
    <button
      type="button"
      aria-label={themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
      aria-pressed={themeMode === 'light'}
      title={themeMode === 'dark' ? '切换浅色模式' : '切换深色模式'}
      onClick={handleToggleTheme}
      className={"inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] " + (compact ? "h-8 w-8" : "h-8 px-2.5 text-[11px]")}
    >
      {themeMode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      {!compact && <span>{themeMode === 'dark' ? '浅色' : '深色'}</span>}
    </button>
  );
};