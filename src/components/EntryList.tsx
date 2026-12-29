import type { Entry } from '../cluster';
import { articlesOf } from '../cluster';
import type { Article } from '../types';
import { FeedCard } from './Cards';

const HOUR = 60 * 60 * 1000;

const sectionOf = (t: number, now: number) => {
  if (now - t < HOUR) return 'Letzte Stunde';
  const d = new Date(t).toDateString();
  if (d === new Date(now).toDateString()) return 'Heute';
  if (d === new Date(now - 86400000).toDateString()) return 'Gestern';
  return 'Älter';
};

/** Feed: one panel per time heading with a row for each story. */
export function EntryList({ entries, readIds, onOpen, sections = true, ranks, selectedId, hero }: { hero?: boolean; entries: Entry[]; readIds: string[]; onOpen: (a: Article) => void; sections?: boolean; ranks?: Map<string, number>; selectedId?: string }) {
  const now = Date.now();
  let last = '';
  return (
    <div class="stack feed-stack">
      {entries.map((e, i) => {
        const label = sections ? sectionOf(e.lead.date, now) : '';
        const head = label !== last ? <h2 key={`h-${label}`} class="stack-head">{label}</h2> : null;
        last = label;
        return [head, <FeedCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} num={ranks?.get(e.lead.id)} hero={hero && i === 0} selected={!!selectedId && articlesOf(e).some((a) => a.id === selectedId)} />];
      })}
    </div>
  );
}
