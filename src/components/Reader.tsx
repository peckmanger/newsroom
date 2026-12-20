import { useEffect, useRef, useState } from 'preact/hooks';
import { sourceById } from '../sources';
import { store, useStore } from '../storage';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack, IconBookmark, IconExternal, IconShare } from './Icons';

/**
 * Preview of one story: headline, the outlet's own teaser and a link to the full article on the
 * outlet's site. The app never shows article text or images, which belong to the outlets.
 */
export function Reader({ article, others = [], onClose, onOpen }: { article: Article; others?: Article[]; onClose: () => void; onOpen?: (a: Article) => void }) {
  const source = sourceById(article.sourceId);
  const saved = useStore(() => store.saved().some((s) => s.id === article.id));

  useEffect(() => store.markRead(article.id), [article.id]);

  // Swipe from the left edge to go back, like a native iOS screen.
  const [dx, setDx] = useState(0);
  const [closing, setClosing] = useState(false);
  const drag = useRef<{ x: number; y: number; t: number; active: boolean } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    drag.current = t.clientX < 32 ? { x: t.clientX, y: t.clientY, t: Date.now(), active: false } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = e.touches[0];
    const mx = t.clientX - d.x;
    if (!d.active) {
      // Only a mostly sideways move counts; vertical moves keep scrolling the article.
      if (Math.abs(t.clientY - d.y) > Math.abs(mx)) { drag.current = null; return; }
      if (mx > 8) d.active = true;
    }
    if (d.active) {
      e.preventDefault();
      setDx(Math.max(0, mx));
    }
  };
  const onTouchEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const fast = dx / Math.max(1, Date.now() - d.t) > 0.5;
    if (dx > window.innerWidth * 0.33 || (fast && dx > 40)) {
      setClosing(true);
      setDx(window.innerWidth);
      setTimeout(onClose, 200);
    } else setDx(0);
  };

  const share = () => {
    if (navigator.share) navigator.share({ title: article.title, url: article.link }).catch(() => undefined);
    else navigator.clipboard?.writeText(article.link);
  };

  return (
    <div
      class={`reader ${dx && !closing && drag.current ? 'dragging' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div class="reader-bar glass">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
        <div class="reader-actions">
          <button class="icon-btn glass-btn" onClick={() => store.toggleSaved(article)} aria-label={saved ? 'Nicht mehr merken' : 'Merken'} aria-pressed={saved}>
            <IconBookmark filled={saved} />
          </button>
          <button class="icon-btn glass-btn" onClick={share} aria-label="Teilen"><IconShare /></button>
        </div>
      </div>
      <article class="reader-scroll">
        <div class="reader-content">
          <div class="meta">
            {article.breaking && <span class="dot-breaking">Eilmeldung</span>} {source?.name} · {timeAgo(article.date)}
          </div>
          {article.topline && <div class="topline">{article.topline}</div>}
          <h1>{article.title}</h1>
          {article.summary && <p class="lead">{article.summary}</p>}
          <a class="read-on" href={article.link} target="_blank" rel="noopener">
            Artikel bei {source?.name ?? 'der Quelle'} lesen <IconExternal />
          </a>
          {others.length > 0 && (
            <section class="perspectives">
              <h2 class="group-title">{others.length === 1 ? 'Eine weitere Perspektive' : `${others.length} weitere Perspektiven`}</h2>
              <p class="muted small">So berichten andere Redaktionen über dieselbe Geschichte.</p>
              {others.map((o) => (
                <button key={o.id} class="perspective" onClick={() => onOpen?.(o)}>
                  <span class="meta">{sourceById(o.sourceId)?.name} · {timeAgo(o.date)}</span>
                  <span class="perspective-title">{o.title}</span>
                  {o.summary && <span class="perspective-sum">{o.summary}</span>}
                </button>
              ))}
            </section>
          )}
          <p class="muted small credit">Überschrift und Anriss: {source?.name}. Der vollständige Artikel erscheint auf der Seite der Redaktion.</p>
        </div>
      </article>
    </div>
  );
}
