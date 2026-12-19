import type { Entry } from './cluster';

const HOUR = 60 * 60 * 1000;

/** How important an entry looks, from signals the feeds give us. */
export function topScore(e: Entry, now = Date.now()): number {
  const all = [e.lead, ...e.related];
  const ageH = (now - Math.max(...all.map((a) => a.date))) / HOUR;
  let score = 0;
  if (all.some((a) => a.breaking)) score += 100;
  // Several outlets covering the same story is the strongest signal.
  score += (all.length - 1) * 25;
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
