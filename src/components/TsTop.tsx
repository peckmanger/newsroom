import { useSwipeBack } from '../swipe';
import { SectionHero } from './Hero';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack } from './Icons';

/** Entry on Top-News: the first headline of the Tagesschau homepage and a way in to all ten. */
export function TsTopButton({ items, onOpen }: { items: Article[]; onOpen: () => void }) {
  return (
    <button class="ts-top glass" onClick={onOpen} aria-label={`Top-Meldungen der Tagesschau, ${items.length} Meldungen`}>
      <div class="ts-top-head">
        <span class="ts-top-kicker">Top-Meldungen · Tagesschau</span>
        <span class="ts-top-more">{items.length} <span aria-hidden="true">›</span></span>
      </div>
      <ol class="ts-top-preview">
        {items.slice(0, 3).map((a, i) => (
          <li key={a.id}><span class="ts-top-n">{i + 1}</span><span class="ts-top-t">{a.title}</span></li>
        ))}
      </ol>
    </button>
  );
}

/** The numbered stories. On the desktop they are the list column and `selectedId` marks the open one. */
export function TsList({ items, readIds, onOpen, selectedId }: { items: Article[]; readIds: string[]; onOpen: (a: Article) => void; selectedId?: string }) {
  return (
    <ol class="ts-list">
      {items.map((a, i) => (
        <li key={a.id}>
          <button class={`ts-item ${readIds.includes(a.id) ? 'is-read' : ''} ${a.breaking ? 'is-breaking' : ''} ${selectedId === a.id ? 'is-selected' : ''}`} aria-current={selectedId === a.id ? 'true' : undefined} onClick={() => onOpen(a)}>
            <span class="ts-n">{i + 1}</span>
            <span class="ts-body">
              <span class="meta">{a.breaking ? <span class="dot-breaking">Eilmeldung · </span> : null}{a.topline ? `${a.topline} · ` : ''}{timeAgo(a.date)}</span>
              <span class="ts-title">{a.title}</span>
              {a.summary && <span class="fcard-sum">{a.summary}</span>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The Tagesschau homepage in its editors' order. */
export function TsTopSheet({ items, readIds, onClose, onOpen }: { items: Article[]; readIds: string[]; onClose: () => void; onOpen: (a: Article) => void }) {
  const swipe = useSwipeBack(onClose);
  return (
    <div class="reader tstop-sheet" role="dialog" aria-modal="true" aria-label="Top-Meldungen der Tagesschau" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker="Tagesschau" title="Top-Meldungen" sub="Die Startseite der Tagesschau in der Reihenfolge der Redaktion." art="top" accent="#1d4ed8" />
        <TsList items={items} readIds={readIds} onOpen={onOpen} />
      </div>
    </div>
  );
}
