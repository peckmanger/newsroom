import { useContext, useRef, useState } from 'preact/hooks';
import { InPane } from './wide';

/**
 * Swipe from the left edge to go back, like a native iOS screen. Spread the result on the page's
 * root element. Vertical moves keep scrolling; a far or fast swipe closes the page.
 * In the desktop columns the page is a plain region: no swipe, and not a modal dialog.
 */
export function useSwipeBack(onClose: () => void) {
  const inPane = useContext(InPane);
  const [dx, setDx] = useState(0);
  const [closing, setClosing] = useState(false);
  const drag = useRef<{ x: number; y: number; t: number; active: boolean } | null>(null);
  const dxRef = useRef(0);
  const move = (v: number) => { dxRef.current = v; setDx(v); };

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    drag.current = e.touches.length === 1 && t.clientX < 32 ? { x: t.clientX, y: t.clientY, t: Date.now(), active: false } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = e.touches[0];
    const mx = t.clientX - d.x;
    if (!d.active) {
      if (Math.abs(t.clientY - d.y) > Math.abs(mx)) { drag.current = null; return; }
      if (mx > 8) d.active = true;
    }
    if (d.active) {
      e.preventDefault();
      e.stopPropagation();
      move(Math.max(0, mx));
    }
  };
  const onTouchEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const v = dxRef.current;
    const fast = v / Math.max(1, Date.now() - d.t) > 0.5;
    if (v > window.innerWidth * 0.33 || (fast && v > 40)) {
      setClosing(true);
      move(window.innerWidth);
      setTimeout(onClose, 200);
    } else move(0);
  };

  if (inPane) return { role: 'region' as const, 'aria-modal': undefined };

  // The system took the touch over, for example for Android's own back gesture. That one closes the
  // page itself, so only slide back here; closing too would go back twice.
  const onTouchCancel = () => {
    drag.current = null;
    move(0);
  };

  return {
    style: dx ? { transform: `translateX(${dx}px)` } : undefined,
    'data-dragging': dx && !closing && drag.current ? '' : undefined,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel
  };
}
