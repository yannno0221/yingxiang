export type ThemeMode = 'dark' | 'light';

export function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'light' ? 'light' : 'dark';
}

export function getStoredThemeMode(): ThemeMode {
  try {
    return normalizeThemeMode(typeof localStorage !== 'undefined' ? localStorage.getItem('studio-mode') : null);
  } catch {
    return 'dark';
  }
}

export function applyThemeMode(value: unknown): ThemeMode {
  const mode = normalizeThemeMode(value);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = mode;
    document.documentElement.classList.toggle('dark', mode === 'dark');
    document.documentElement.style.colorScheme = mode;
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem('studio-mode', mode);
  } catch {
    // IndexedDB settings remain the fallback when browser storage is unavailable.
  }
  return mode;
}