import { outletCount, type Entry } from '../cluster';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { usePicture } from '../symbols';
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
  const outlets = outletCount(entry);
  const all = [lead, ...related];
  const breaking = all.some((a) => a.breaking);
  const pic = usePicture(lead);
  return (
    <article class={`story ${big ? 'big' : ''} ${breaking ? 'is-breaking' : ''}`}>
      <button class={`story-lead ${readIds.includes(lead.id) ? 'is-read' : ''}`} onClick={() => onOpen(lead)}>
        <div class={`eyebrow ${breaking ? 'is-breaking' : ''}`}>
          {breaking && <b>Eilmeldung</b>}{meta(lead)}
        </div>
        {lead.topline && <div class="story-topline">{lead.topline}</div>}
        <div class={pic ? 'fcard-body has-pic' : 'fcard-body'}>
          <div>
            <div class="story-title">{lead.title}</div>
            {lead.summary && <div class="summary">{lead.summary}</div>}
          </div>
          {pic && <img class={`fcard-pic${pic.symbol === 'Archivbild' ? ' is-face' : ''}`} src={pic.src} alt="" loading="lazy" decoding="async" />}
        </div>
        {pic && <div class="fcard-credit">{pic.credit}</div>}
      </button>
      {related.length > 0 && (
        <div class="story-more">
          <div class="story-count">{outlets > 1 ? `${outlets} Quellen berichten` : 'Mehr dazu'}</div>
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

export const initials = (name: string) => name.replace(/^(The|Le|Die|Der)\s+/i, '').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** The rest of a story's group as small tags. A second article of the same outlet gets a number. */
export function AlsoTags({ lead, related, readIds, onOpen }: { lead: Article; related: Article[]; readIds: string[]; onOpen: (a: Article) => void }) {
  if (!related.length) return null;
  const count = new Map([[lead.sourceId, 1]]);
  return (
    <div class="fcard-also">
      <span class="fcard-also-label">{related.some((a) => a.sourceId !== lead.sourceId) ? 'Auch bei' : 'Mehr dazu'}</span>
      {related.map((a) => {
        const n = (count.get(a.sourceId) ?? 0) + 1;
        count.set(a.sourceId, n);
        return <button key={a.id} class={`fcard-tag ${readIds.includes(a.id) ? 'is-read' : ''}`} title={a.title} onClick={() => onOpen(a)}>{sourceById(a.sourceId)?.name}{n > 1 ? ` ${n}` : ''}</button>;
      })}
    </div>
  );
}

/**
 * Feed card: outlet and time in one line, headline and two lines of teaser, the picture beside them, other outlets in a row
 * of their own. The picture's full credit is on the article page.
 * `hero`: the first story of the feed; if it has a picture, that is shown large with the headline on it.
 */
export function FeedCard({ entry, readIds, onOpen, num, selected, hero }: { hero?: boolean; entry: Entry; readIds: string[]; onOpen: (a: Article) => void; num?: number; selected?: boolean }) {
  const { lead, related } = entry;
  const src = sourceById(lead.sourceId);
  const breaking = [lead, ...related].some((a) => a.breaking);
  const read = readIds.includes(lead.id);
  const pic = usePicture(lead);
  return (
    <article class={`fcard ${breaking ? 'is-breaking' : ''} ${read ? 'is-read' : ''} ${selected ? 'is-selected' : ''} ${hero && pic ? 'is-hero' : ''}`}>
      <button class={`fcard-main ${pic ? 'has-pic' : ''}`} aria-current={selected ? 'true' : undefined} onClick={() => onOpen(lead)}>
        <div class="fcard-top">
          <div class="fcard-head">
            {breaking && <span class="fcard-flag">Eilmeldung</span>}
            <span class="fcard-src">{src?.name ?? lead.sourceId}</span>
            <span class="fcard-time">{timeAgo(lead.date)}</span>
            {src?.paywall && <span class="fcard-paid" title="Teilweise kostenpflichtig">Abo möglich</span>}
            {num ? <span class="fcard-rank">Top {num}</span> : null}
          </div>
        </div>
        <div class="fcard-text">
          {lead.topline && <div class="fcard-topline">{lead.topline}</div>}
          <div class="fcard-title">{lead.title}</div>
          {lead.summary && <div class="fcard-sum">{lead.summary}</div>}
        </div>
        {pic && <span class="fcard-thumb"><img class={`fcard-pic${pic.symbol === 'Archivbild' ? ' is-face' : ''}`} src={pic.src} alt="" loading="lazy" decoding="async" /></span>}
        {pic && hero && <div class="fcard-credit">{pic.credit}</div>}
      </button>
      <AlsoTags lead={lead} related={related} readIds={readIds} onOpen={onOpen} />
    </article>
  );
}
