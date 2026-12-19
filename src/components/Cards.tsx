import type { Entry } from '../cluster';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { Badge } from './Badge';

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
          <Badge sourceId={a.sourceId} size={16} /> {meta(a)} {a.breaking && <span class="dot-breaking">Eilmeldung</span>}
        </div>
        <div class="row-title">{a.title}</div>
        <Lock a={a} />
      </div>
      {a.image && <img class="thumb" src={a.image} alt="" loading="lazy" />}
    </button>
  );
}

export function ClusterCard({ entry, readIds, onOpen }: { entry: Entry; readIds: string[]; onOpen: (a: Article) => void }) {
  const { lead, related } = entry;
  return (
    <section class="card cluster" aria-label="Eine Geschichte aus mehreren Quellen">
      <button class={`cluster-lead ${readIds.includes(lead.id) ? 'is-read' : ''}`} onClick={() => onOpen(lead)}>
        <div class="meta">
          <Badge sourceId={lead.sourceId} size={16} /> {meta(lead)} {lead.breaking && <span class="dot-breaking">Eilmeldung</span>}
        </div>
        <div class="row-title">{lead.title}</div>
      </button>
      <div class="also">Auch bei {related.map((a) => sourceById(a.sourceId)?.name).join(', ')}</div>
      {related.map((a) => (
        <button key={a.id} class={`cluster-item ${readIds.includes(a.id) ? 'is-read' : ''}`} onClick={() => onOpen(a)}>
          <Badge sourceId={a.sourceId} size={14} />
          <span class="cluster-title">{a.title}</span>
        </button>
      ))}
    </section>
  );
}
