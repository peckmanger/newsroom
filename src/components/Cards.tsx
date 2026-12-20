import type { Entry } from '../cluster';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';

interface CardProps {
  article: Article;
  read: boolean;
  onOpen: (a: Article) => void;
}

const meta = (a: Article) => `${sourceById(a.sourceId)?.name ?? a.sourceId} · ${timeAgo(a.date)}`;
const Lock = ({ a }: { a: Article }) => (sourceById(a.sourceId)?.paywall ? <span class="lock" title="Teilweise kostenpflichtig">Abo möglich</span> : null);

export function HeroCard({ article: a, read, onOpen }: CardProps) {
  return (
    <button class={`card hero ${read ? 'is-read' : ''}`} onClick={() => onOpen(a)}>
      <div class={`eyebrow ${a.breaking ? 'is-breaking' : ''}`}>
        {a.breaking && <span class="live-dot" aria-hidden="true" />}
        {a.breaking ? 'EILMELDUNG · ' : ''}{meta(a).toUpperCase()}
      </div>
      <div class="hero-title">{a.title}</div>
      {a.summary && <div class="summary">{a.summary}</div>}
      <Lock a={a} />
    </button>
  );
}

export function RowCard({ article: a, read, onOpen }: CardProps) {
  return (
    <button class={`card row ${read ? 'is-read' : ''}`} onClick={() => onOpen(a)}>
      <div class="row-text">
        <div class="meta">
          {meta(a)} {a.breaking && <span class="dot-breaking">Eilmeldung</span>}
        </div>
        <div class="row-title">{a.title}</div>
        <Lock a={a} />
      </div>
    </button>
  );
}

export function ClusterCard({ entry, readIds, onOpen }: { entry: Entry; readIds: string[]; onOpen: (a: Article) => void }) {
  const { lead, related } = entry;
  return (
    <section class="card cluster" aria-label="Eine Geschichte aus mehreren Quellen">
      <button class={`cluster-lead ${readIds.includes(lead.id) ? 'is-read' : ''}`} onClick={() => onOpen(lead)}>
        <div class="meta">
          {meta(lead)} {lead.breaking && <span class="dot-breaking">Eilmeldung</span>}
        </div>
        <div class="row-title">{lead.title}</div>
      </button>
      <div class="also">Auch bei {related.map((a) => sourceById(a.sourceId)?.name).join(', ')}</div>
      {related.map((a) => (
        <button key={a.id} class={`cluster-item ${readIds.includes(a.id) ? 'is-read' : ''}`} onClick={() => onOpen(a)}>
          <span class="cluster-src">{sourceById(a.sourceId)?.name}</span>
          <span class="cluster-title">{a.title}</span>
        </button>
      ))}
    </section>
  );
}

/**
 * One story as a card: the lead headline with its teaser and, inside the same card, how the other
 * outlets report it ("Perspektiven").
 */
export function StoryCard({ entry, readIds, onOpen, big = false }: { entry: Entry; readIds: string[]; onOpen: (a: Article) => void; big?: boolean }) {
  const { lead, related } = entry;
  const all = [lead, ...related];
  const breaking = all.some((a) => a.breaking);
  return (
    <article class={`story ${big ? 'big' : ''} ${breaking ? 'is-breaking' : ''}`}>
      <button class={`story-lead ${readIds.includes(lead.id) ? 'is-read' : ''}`} onClick={() => onOpen(lead)}>
        <div class={`eyebrow ${breaking ? 'is-breaking' : ''}`}>
          {breaking && <span class="live-dot" aria-hidden="true" />}
          {breaking ? 'EILMELDUNG · ' : ''}{meta(lead).toUpperCase()}
        </div>
        {lead.topline && <div class="story-topline">{lead.topline}</div>}
        <div class="story-title">{lead.title}</div>
        {lead.summary && <div class="summary">{lead.summary}</div>}
      </button>
      {related.length > 0 && (
        <div class="story-more">
          <div class="story-count">{related.length + 1} Quellen berichten</div>
          {related.slice(0, 4).map((a) => (
            <button key={a.id} class={`story-row ${readIds.includes(a.id) ? 'is-read' : ''}`} onClick={() => onOpen(a)}>
              <span class="cluster-src">{sourceById(a.sourceId)?.name}</span>
              <span class="cluster-title">{a.title}</span>
            </button>
          ))}
          {related.length > 4 && <div class="muted small">und {related.length - 4} weitere</div>}
        </div>
      )}
    </article>
  );
}
