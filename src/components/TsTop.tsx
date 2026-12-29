import type { Entry } from '../cluster';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { AlsoTags } from './Cards';

/**
 * Start of Top-News on the phone: the Tagesschau homepage in its editors' order, every story open
 * with picture, teaser and the other outlets' versions.
 */
export function TsExpanded({ entries, readIds, onOpen }: { entries: Entry[]; readIds: string[]; onOpen: (a: Article) => void }) {
  return (
    <section class="ts-open" aria-labelledby="ts-open-title">
      <h2 id="ts-open-title" class="section-title">Tagesschau Top-Meldungen</h2>
      <ol class="ts-list">
        {entries.map(({ lead: a, related }, i) => (
          <li key={a.id} class={`fcard ts-card ${i === 0 ? 'is-first' : ''} ${a.breaking ? 'is-breaking' : ''} ${readIds.includes(a.id) ? 'is-read' : ''}`}>
            <button class="ts-card-main" onClick={() => onOpen(a)}>
              {a.image && <img class="ts-card-pic" src={a.image.src} alt="" loading={i < 2 ? 'eager' : 'lazy'} decoding="async" />}
              <span class="ts-body">
                <span class="meta"><span class="ts-rank">{i + 1}</span>· {a.breaking ? <span class="dot-breaking">Eilmeldung · </span> : null}{a.topline ? `${a.topline} · ` : ''}{timeAgo(a.date)}</span>
                <span class="fcard-title">{a.title}</span>
              </span>
              {a.summary && <span class="fcard-sum">{a.summary}</span>}
              {a.image && <span class="fcard-credit">{a.image.credit}</span>}
            </button>
            <AlsoTags lead={a} related={related} readIds={readIds} onOpen={onOpen} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The numbered stories. The list column on the desktop; `selectedId` marks the open one. */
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
