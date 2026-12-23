import { useState } from 'preact/hooks';
import { sourceById } from '../sources';
import { useSwipeBack } from '../swipe';
import type { Topic } from '../topics';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { initials } from './Cards';
import { EntryList } from './EntryList';
import { IconBack } from './Icons';

/** Top-News: one button per favourite outlet, or a way to choose them. */
export function OutletButtons({ ids, articles, onOpen, onChoose }: { ids: string[]; articles: Article[]; onOpen: (id: string) => void; onChoose: () => void }) {
  if (!ids.length) {
    return (
      <button class="ts-link glass" onClick={onChoose}>
        <span><strong>Lieblingsquellen wählen</strong> <span class="muted block small">Bis zu drei, jede mit eigener Seite</span></span><span class="chev" aria-hidden="true">›</span>
      </button>
    );
  }
  return (
    <nav class="outlet-row" aria-label="Lieblingsquellen">
      {ids.map((id) => {
        const name = sourceById(id)?.name ?? id;
        const latest = articles.find((a) => a.sourceId === id);
        return (
          <button key={id} class="outlet-btn glass" onClick={() => onOpen(id)}>
            <span class="fcard-avatar" aria-hidden="true">{initials(name)}</span>
            <span class="outlet-name">{name}</span>
            {latest && <span class="muted outlet-time">{timeAgo(latest.date)}</span>}
          </button>
        );
      })}
    </nav>
  );
}

/** An outlet's own page: its headlines, newest first, with the topics as a filter. `items` are this outlet's articles. */
export function OutletSheet({ id, items, topics, topicIds, readIds, loading, onClose, onOpen }: {
  id: string; items: Article[]; topics: Topic[]; topicIds: Map<string, string[]>; readIds: string[]; loading: boolean; onClose: () => void; onOpen: (a: Article) => void;
}) {
  const swipe = useSwipeBack(onClose);
  const [topic, setTopic] = useState('all');
  const source = sourceById(id);
  const name = source?.name ?? id;
  const inTopic = (a: Article, t: string) => !!topicIds.get(a.id)?.includes(t);
  const offered = topics.filter((t) => items.some((a) => inTopic(a, t.id)));
  const active = offered.some((t) => t.id === topic) ? topic : 'all';
  const shown = active === 'all' ? items : items.filter((a) => inTopic(a, active));
  return (
    <div class="reader outlet-sheet" role="dialog" aria-modal="true" aria-label={name} {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <header class="outlet-head">
          <h1 class="big-title">{name}</h1>
          <p class="muted small">{items.length ? `${items.length} Meldungen, neueste zuerst` : ''}{source?.paywall ? ' · teils Abo' : ''}</p>
        </header>
        {offered.length > 0 && (
          <nav class="topics" aria-label="Themen">
            <button class={`topic ${active === 'all' ? 'on' : ''}`} onClick={() => setTopic('all')} aria-pressed={active === 'all'}>Alle Themen</button>
            {offered.map((t) => <button key={t.id} class={`topic ${active === t.id ? 'on' : ''}`} onClick={() => setTopic(t.id)} aria-pressed={active === t.id}>{t.name}</button>)}
          </nav>
        )}
        {shown.length ? (
          <EntryList entries={shown.map((lead) => ({ lead, related: [] }))} readIds={readIds} onOpen={onOpen} />
        ) : (
          <div class="empty">
            <div class="empty-title">{loading ? 'Lädt …' : 'Keine Meldungen'}</div>
            <p class="muted">{loading ? '' : `Von ${name} sind gerade keine Meldungen geladen.`}</p>
          </div>
        )}
      </div>
    </div>
  );
}
