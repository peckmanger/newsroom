import { createContext } from 'preact';
import { useEffect, useState } from 'preact/hooks';

/** From this width on, the app shows sidebar, list and article side by side (see "Desktop" in styles.css). */
const WIDE = '(min-width: 1024px)';

export function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const m = matchMedia(WIDE);
    const l = () => setWide(m.matches);
    m.addEventListener('change', l);
    return () => m.removeEventListener('change', l);
  }, []);
  return wide;
}

/** True inside the desktop columns, where pages are part of the layout instead of full-screen dialogs. */
export const InPane = createContext(false);
