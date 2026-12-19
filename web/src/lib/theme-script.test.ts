import { afterEach, describe, expect, it } from 'vitest';
import { THEME_KEY, THEME_SCRIPT, applyTheme } from './theme-script';

afterEach(() => {
  document.documentElement.className = '';
  document.documentElement.style.colorScheme = '';
});

describe('theme script', () => {
  it('inline script reads the stored theme key', () => {
    expect(THEME_SCRIPT).toContain(THEME_KEY);
  });

  it('inline script applies a stored dark theme', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    new Function(THEME_SCRIPT)();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('applyTheme applies a stored light theme', () => {
    localStorage.setItem(THEME_KEY, 'light');
    document.documentElement.classList.add('dark');
    applyTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
