import { pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { countriesOf, regionOf } from '../src/geo';
import { hashCode } from '../src/gate';
import { mergeHistory, search } from '../src/history';
import { topicsOf } from '../src/topics';
import type { Article } from '../src/types';
// @ts-expect-error plain JS module
import { mergeArchive } from '../scripts/fetch-feeds.mjs';

const now = Date.now();
const art = (p: Partial<Article>): Article => ({ id: p.id ?? p.title!, sourceId: 'bbc', title: '', link: `https://x.org/${p.title}`, date: now, ...p });

describe('geo', () => {
  it('finds countries by German and English names', () => {
    expect(countriesOf(art({ title: 'Selenskyj trifft Macron in Paris' }))).toEqual(expect.arrayContaining(['fr', 'ua']));
    expect(countriesOf(art({ title: 'Ukrainian drones hit Russian refinery' }))).toEqual(expect.arrayContaining(['ua', 'ru']));
  });
  it('sorts stories into Germany, Europe and the world', () => {
    expect(regionOf({ lead: art({ title: 'Bundestag beschließt Haushalt', sourceId: 'tagesschau' }), related: [] })).toBe('de');
    expect(regionOf({ lead: art({ title: 'Spain floods: thousands evacuated' }), related: [] })).toBe('eu');
    expect(regionOf({ lead: art({ title: 'Ceasefire talks in Gaza resume' }), related: [] })).toBe('world');
    expect(regionOf({ lead: art({ title: 'Streik bei der Bahn', sourceId: 'wdr' }), related: [] })).toBe('de');
  });
});

describe('topics', () => {
  it('uses sections and keywords', () => {
    expect(topicsOf(art({ title: 'Inflation sinkt', categories: ['wirtschaft'] }))).toContain('wirtschaft');
    expect(topicsOf(art({ title: 'OpenAI stellt neues Modell vor' }))).toContain('tech');
    expect(topicsOf(art({ title: 'Bundesliga: Dortmund gewinnt' }))).toContain('sport');
  });
});

describe('history and search', () => {
  it('keeps the breaking flag and drops old items', () => {
    const h = mergeHistory([art({ title: 'A', breaking: true })], [art({ title: 'A' }), art({ title: 'Old', date: now - 8 * 86400000 })]);
    expect(h).toHaveLength(1);
    expect(h[0].breaking).toBe(true);
  });
  it('needs every word, ignores accents and case', () => {
    const pool = [art({ title: 'Klimakonferenz in Belém endet' }), art({ title: 'Konferenz zu Gaza' })];
    expect(search('belem konferenz', [pool]).map((a) => a.title)).toEqual([]);
    expect(search('belem klima', [pool]).map((a) => a.title)).toEqual(['Klimakonferenz in Belém endet']);
    expect(search('konferenz', [pool]).map((a) => a.title)).toEqual(['Konferenz zu Gaza']);
  });
});

describe('archive', () => {
  it('merges runs, keeps seven days and no teasers', () => {
    const prev = [{ s: 'bbc', t: 'Old', l: 'https://x/old', d: now - 8 * 86400000 }, { s: 'bbc', t: 'Kept', l: 'https://x/kept', d: now - 86400000 }];
    const a = mergeArchive(prev, { wdr: [{ title: 'New', link: 'https://x/new', date: new Date(now).toUTCString(), teaser: 'secret' }] }, now);
    expect(a.map((e: { t: string }) => e.t)).toEqual(['New', 'Kept']);
    expect(JSON.stringify(a)).not.toContain('secret');
  });
});

describe('access code', () => {
  it('hashes in the app like the build does', async () => {
    const build = pbkdf2Sync('geheim', 'newsroom-access-v1', 210000, 32, 'sha256').toString('hex');
    expect(await hashCode('  Geheim ')).toBe(build);
  });
});
