export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'nirvana_crm_theme';

export function resolveInitialTheme(savedValue: string | null | undefined): ThemeMode {
  if (savedValue === 'light') return 'light';
  return 'dark';
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function getThemeDisplayLabel(theme: ThemeMode): string {
  return theme === 'dark' ? 'Obsidian' : 'Light';
}

export function getThemeToggleAriaLabel(theme: ThemeMode): string {
  return theme === 'dark'
    ? 'Switch to Sleek Light mode (currently Dark Obsidian)'
    : 'Switch to Dark Obsidian mode (currently Sleek Light)';
}
