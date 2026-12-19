// Kept out of the 'use client' theme module so the server layout can inline it.
export const THEME_KEY = 'd2web.theme';

// Runs before first paint so a dark-mode visitor never sees a white flash. It is
// serialised into THEME_SCRIPT, so it must be self-contained: the key is a literal.
export function applyTheme(): void {
  try {
    const p = localStorage.getItem('d2web.theme');
    const d = p === 'dark' || (p !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const e = document.documentElement;
    e.classList.toggle('dark', d);
    e.style.colorScheme = d ? 'dark' : 'light';
  } catch {
    /* storage or matchMedia unavailable */
  }
}

export const THEME_SCRIPT = `(${applyTheme.toString()})()`;
