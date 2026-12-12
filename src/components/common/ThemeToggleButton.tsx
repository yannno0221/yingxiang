import React from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';

export const THEME_TRANSITION_MS = 700;

export const ThemeToggleButton: React.FC<{ compact?: boolean }> = () => {
  const themeMode = useSettingsStore((state) => state.themeMode || 'dark');
  const toggleThemeMode = useSettingsStore((state) => state.toggleThemeMode);
  const handleToggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement;
    // A second click while the document is being captured by a view
    // transition makes Chromium restart the snapshot and is the source of
    // the occasional "flash with no transition" effect.
    if (root.classList.contains('theme-transitioning')) return;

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
    root.style.setProperty('--theme-origin-x', x + 'px');
    root.style.setProperty('--theme-origin-y', y + 'px');
    root.style.setProperty('--theme-radius', radius + 'px');
    root.classList.add('theme-transitioning');
    let didToggle = false;
    const applyTheme = () => {
      if (didToggle) return;
      didToggle = true;
      flushSync(() => {
        toggleThemeMode();
      });
    };
    try {
      transitionDocument.startViewTransition(applyTheme);
      // Use the animation's CSS duration rather than the promise resolution,
      // which can precede the last rendered frame on some Chromium builds.
      window.setTimeout(() => root.classList.remove('theme-transitioning'), THEME_TRANSITION_MS);
    } catch {
      // The API can exist but still reject while a WebContents is restoring.
      root.classList.remove('theme-transitioning');
      applyTheme();
    }
  };
  return (
    <button
      type="button"
      aria-label={themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
      aria-pressed={themeMode === 'light'}
      title={themeMode === 'dark' ? '切换浅色模式' : '切换深色模式'}
      onClick={handleToggleTheme}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--rule0)] bg-[var(--color-paper-2)] text-[var(--color-ink-2)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
    >
      {themeMode === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
};
