import { useEffect, useState } from 'preact/hooks';

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
/** iPhone, iPod and iPad (iPads report themselves as a Mac with a touch screen). */
export const isIOS = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
const STANDALONE = '(display-mode: standalone)';
export const isInstalled = () => window.matchMedia(STANDALONE).matches;

/** Like isInstalled, and follows along when desktop Chrome turns the open tab into the app's window. */
export function useInstalled(): boolean {
  const [installed, setInstalled] = useState(isInstalled);
  useEffect(() => {
    const m = window.matchMedia(STANDALONE);
    const l = () => setInstalled(m.matches);
    m.addEventListener('change', l);
    return () => m.removeEventListener('change', l);
  }, []);
  return installed;
}

/** True in browsers that can send an install offer (Chrome, Edge, Samsung Internet). */
export const installOffers = () => 'onbeforeinstallprompt' in window;

/** Chrome's install offer. Safari and Firefox never send it. */
interface InstallPrompt extends Event { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setOffer = (o: InstallPrompt | null) => { offer = o; listeners.forEach((l) => l()); };

/** Chrome sends the offer once, soon after the start, so listen before anything renders. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => setOffer(e as InstallPrompt));
  window.addEventListener('appinstalled', () => setOffer(null));
}

/** Opens the browser's install dialog and tells whether the person agreed, or null when the browser offers none. */
export function useInstall(): (() => Promise<boolean>) | null {
  const [current, setCurrent] = useState(offer);
  useEffect(() => {
    const l = () => setCurrent(offer);
    l();
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  if (!current) return null;
  // An offer can be used only once.
  return () => {
    const answer = current.prompt().then((r) => r.outcome === 'accepted', () => false);
    setOffer(null);
    return answer;
  };
}
