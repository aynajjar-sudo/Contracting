import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  resolveInitialTheme,
  toggleThemeMode,
  getThemeDisplayLabel,
  getThemeToggleAriaLabel,
} from './themePreferences';

test('resolveInitialTheme defaults to Dark Obsidian unless light is explicitly saved', () => {
  assert.equal(THEME_STORAGE_KEY, 'nirvana_crm_theme');
  assert.equal(resolveInitialTheme(null), 'dark');
  assert.equal(resolveInitialTheme(undefined), 'dark');
  assert.equal(resolveInitialTheme('dark'), 'dark');
  assert.equal(resolveInitialTheme('invalid'), 'dark');
  assert.equal(resolveInitialTheme('light'), 'light');
});

test('toggleThemeMode alternates cleanly between dark obsidian and sleek light', () => {
  assert.equal(toggleThemeMode('dark'), 'light');
  assert.equal(toggleThemeMode('light'), 'dark');
});

test('theme display labels and aria-labels describe active and target modes', () => {
  assert.equal(getThemeDisplayLabel('dark'), 'Obsidian');
  assert.equal(getThemeDisplayLabel('light'), 'Light');
  assert.match(getThemeToggleAriaLabel('dark'), /Sleek Light/i);
  assert.match(getThemeToggleAriaLabel('light'), /Dark Obsidian/i);
});
