import type { Article } from './types';

export interface Entry {
  lead: Article;
  /** The same story from other outlets. */
  related: Article[];
}

const STOP = new Set(
  ('der die das und oder aber nicht mit von für auf aus bei nach über unter gegen eine einer einen eines dem den des ist sind wird werden hat haben nach wie was wer neue neuer neues mehr ' +
    'the and for with from that this into over after about what when have has will were been their they more news says said ' +
    'les des une pour dans avec sur est sont aux par plus')
    .split(' ')
);

export function tokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9äöüß ]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
  );
}

export function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  a.forEach((w) => b.has(w) && shared++);
  return shared / Math.min(a.size, b.size);
}

const WINDOW = 18 * 60 * 60 * 1000;

/**
 * Groups headlines about the same story from different outlets. Simple word overlap,
 * so it only matches stories in the same language. Input must be sorted newest first.
 */
export function clusterArticles(articles: Article[], threshold = 0.5): Entry[] {
  const entries: (Entry & { t: Set<string>; sources: Set<string> })[] = [];
  for (const a of articles) {
    const t = tokens(a.title);
    const match = t.size >= 2
      ? entries.find((e) => !e.sources.has(a.sourceId) && Math.abs(e.lead.date - a.date) < WINDOW && similarity(e.t, t) >= threshold)
      : undefined;
    if (match) {
      match.related.push(a);
      match.sources.add(a.sourceId);
    } else {
      entries.push({ lead: a, related: [], t, sources: new Set([a.sourceId]) });
    }
  }
  return entries.map(({ lead, related }) => ({ lead, related }));
}
