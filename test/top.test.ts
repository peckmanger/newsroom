import { describe, expect, it } from 'vitest';
import { topEntries } from '../src/top';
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
