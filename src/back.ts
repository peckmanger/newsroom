import { useEffect, useRef } from 'preact/hooks';
import { isIOS } from './platform';

/**
 * Lets the Android back gesture (and the browser's back button) close the open page instead of
 * leaving the app. Each open page gets one history entry; closing the page in the app removes it.
 *
 * Not used on iOS: Safari's own edge swipe would act on these entries and collide with useSwipeBack.
 *
 * @param depth how many pages lie on top of the tab
 * @param closeTo closes pages until `n` are left
 * @param url address of the current tab
 */
export function useBack(depth: number, closeTo: (n: number) => void, url: string) {
  const now = useRef({ depth, closeTo, url });
  now.current = { depth, closeTo, url };
  const sync = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (isIOS) {
      sync.current = () => history.replaceState(null, '', now.current.url);
      return;
    }
    history.scrollRestoration = 'manual';
    const stored = () => (history.state?.depth as number | undefined) ?? 0;
    let entries = stored(); // more than 0 after a reload with a page open
    let returning = false; // history.go() finishes later; leave the history alone until then

    sync.current = () => {
      if (returning) return;
      const { depth, url } = now.current;
      if (depth < entries) {
        returning = true;
        history.go(depth - entries);
        return;
      }
      while (entries < depth) history.pushState({ depth: ++entries }, '', url);
      history.replaceState({ depth: entries }, '', url);
    };
    const onPop = () => {
      const own = returning;
      returning = false;
      entries = stored();
      if (!own && entries < now.current.depth) now.current.closeTo(entries);
      else sync.current(); // our own step back, or "forward" to a page that is already closed
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => sync.current(), [depth, url]);
}
