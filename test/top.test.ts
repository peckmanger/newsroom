import { describe, expect, it } from 'vitest';
import { tagesschauEntries, topEntries, without } from '../src/top';
import type { Article } from '../src/types';

const now = Date.UTC(2026, 11, 19, 20);
const art = (id: string, extra: Partial<Article> = {}): Article => ({ id, sourceId: 'bbc', title: id, link: id, date: now - 30 * 60_000, ...extra });

describe('top news', () => {
  it('ranks breaking news, then stories several outlets cover, and drops minor items', () => {
    const entries = [
      { lead: art('minor', { rank: 14 }), related: [] },
      { lead: art('covered', { rank: 5 }), related: [art('covered-2', { sourceId: 'wdr' }), art('covered-3', { sourceId: 'dlf' })] },
      { lead: art('breaking', { sourceId: 'tagesschau', breaking: true, rank: 3 }), related: [] },
      { lead: art('ts-lead', { sourceId: 'tagesschau', rank: 0 }), related: [] }
    ];
    expect(topEntries(entries, 25, now).map((e) => e.lead.id)).toEqual(['breaking', 'covered', 'ts-lead']);
  });
});

describe('Tagesschau stories at the start of Top-News', () => {
  const ts = (id: string, rank: number) => art(id, { sourceId: 'tagesschau', rank });
  const [t0, t1, t2] = [ts('t0', 0), ts('t1', 1), ts('t2', 2)];
  const entries = [
    { lead: art('b0'), related: [t0, t1] },
    { lead: t2, related: [] },
    { lead: art('other'), related: [] }
  ];
  it('keeps the editors\' order, leads with the Tagesschau and shows a story once', () => {
    const shown = tagesschauEntries([t0, t1, t2], entries);
    expect(shown.map((e) => [e.lead.id, ...e.related.map((a) => a.id)])).toEqual([['t0', 'b0', 't1'], ['t2']]);
    expect(without(entries, shown).map((e) => e.lead.id)).toEqual(['other']);
  });
});
