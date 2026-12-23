import { articlesOf, outletCount, type Entry } from './cluster';
import type { Article } from './types';

const HOUR = 60 * 60 * 1000;

/** How important an entry looks, from signals the feeds give us. */
export function topScore(e: Entry, now = Date.now()): number {
  const all = articlesOf(e);
  const ageH = (now - Math.max(...all.map((a) => a.date))) / HOUR;
  let score = 0;
  if (all.some((a) => a.breaking)) score += 100;
  // Several outlets covering the same story is the strongest signal.
  score += (outletCount(e) - 1) * 25;
  for (const a of all) {
    if (a.regional || a.rank === undefined) continue;
    // Tagesschau's homepage order is an editorial ranking.
    if (a.sourceId === 'tagesschau' && a.rank < 12) score += 24 - a.rank * 2;
    // Each outlet's first two items are usually its lead stories.
    else if (a.rank < 2) score += 8;
  }
  // Older news slowly fades out.
  return score - Math.max(0, ageH - 3) * 2;
}

/** The most important stories right now: at most `limit`, ranked by score. */
export function topEntries(entries: Entry[], limit = 25, now = Date.now()): Entry[] {
  return entries
    .filter((e) => now - e.lead.date < 18 * HOUR)
    .map((e) => ({ e, s: topScore(e, now) }))
    .filter(({ s }) => s >= 8)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ e }) => e);
}

/**
 * The Tagesschau homepage in its editors' order, one entry per story with the other outlets'
 * versions inside. `articles` is sorted by rank; two Tagesschau pieces on one story share a place.
 */
export function tagesschauEntries(articles: Article[], entries: Entry[], limit = 10): Entry[] {
  const groupOf = new Map(entries.flatMap((e) => articlesOf(e).map((a) => [a.id, e] as const)));
  const used = new Set<Entry>();
  const out: Entry[] = [];
  for (const lead of articles) {
    const group = groupOf.get(lead.id);
    if (group && used.has(group)) continue;
    if (group) used.add(group);
    out.push({ lead, related: group ? articlesOf(group).filter((a) => a.id !== lead.id) : [] });
    if (out.length === limit) break;
  }
  return out;
}

/** Entries that share no article with `shown`, so a story already on the page does not come up again. */
export function without(entries: Entry[], shown: Entry[]): Entry[] {
  const ids = new Set(shown.flatMap((e) => articlesOf(e).map((a) => a.id)));
  return entries.filter((e) => !articlesOf(e).some((a) => ids.has(a.id)));
}
