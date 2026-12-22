import { useEffect } from 'preact/hooks';
import { isIOS } from './platform';

/** First colour of the page on top: its background colour, or the start of its gradient. */
function topColour(): string {
  const pages = document.querySelectorAll('.app:not(.wide) .reader');
  for (const el of [pages[pages.length - 1], document.body]) {
    if (!el) continue;
    const s = getComputedStyle(el);
    const colour = s.backgroundImage.match(/rgba?\([^)]*\)/)?.[0] ?? s.backgroundColor;
    if (!/^rgba\(.*, 0\)$/.test(colour)) return colour;
  }
  return '#ffffff';
}

/**
 * Colours Android's status bar like the page below it. The tags in index.html only know the
 * system's light or dark mode, not the design chosen in the settings or the page that is open.
 */
export function useStatusBar(deps: unknown[]) {
  useEffect(() => {
    if (isIOS) return;
    const apply = () => {
      const colour = topColour();
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = colour));
    };
    apply();
    // The weather page gets its sky colour once the forecast is there.
    const later = setTimeout(apply, 400);
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', apply);
    return () => {
      clearTimeout(later);
      dark.removeEventListener('change', apply);
    };
  }, deps);
}
