import { describe, expect, it } from 'vitest';
import { pickSymbol, symbolKey } from '../src/symbols';
import type { Article } from '../src/types';
// @ts-expect-error plain JS build script
import { freeLicence, needsAuthor, plain, unsuitable } from '../scripts/fetch-symbols.mjs';

const art = (title: string, extra: Partial<Article> = {}): Article => ({ id: title, sourceId: 'bbc', title, link: 'https://example.org', date: 0, ...extra });

describe('symbolKey', () => {
  it('picks a topic before a country, and the country for its elections', () => {
    expect(symbolKey(art('Frankreich: Energiekonzern baut Windräder'))).toBe('~energie');
    expect(symbolKey(art('Frankreich: Wahl im Frühjahr', { sourceId: 'tagesschau' }))).toBe('fr');
    expect(symbolKey(art('Wahlkampf beginnt', { sourceId: 'tagesschau' }))).toBe('bundestag');
  });
  it('picks the one foreign country a story names', () => expect(symbolKey(art('Japan raises interest rates again'))).toBe('jp'));
  it('gives no picture when several countries are named', () => expect(symbolKey(art('China and Japan agree on trade'))).toBeUndefined());
  it('finds topics in German domestic news', () => {
    const de = (t: string) => symbolKey(art(t, { sourceId: 'tagesschau' }));
    expect(de('Koalition streitet über Wehrdienst')).toBe('bundeswehr');
    expect(de('Kanzler Merz trifft Ministerpräsidenten')).toBe('bundestag');
    expect(de('Züge fallen aus: Bahnverkehr gestört')).toBe('bahn');
    expect(de('Krankenhäuser fordern mehr Geld')).toBe('gesundheit');
    expect(de('Bundesverfassungsgericht entscheidet über Klage')).toBe('justiz');
    expect(de('Koalition einigt sich auf Eckpunkte für den Haushalt')).toBe('geld');
    expect(de('Künstliche Intelligenz: Warum Rechenzentren gefragt sind')).toBe('ki');
  });
  it('keeps German places for German outlets', () => {
    expect(symbolKey(art('Health minister resigns'))).toBe('gesundheit');
    expect(symbolKey(art('Prime minister resigns'))).toBeUndefined();
  });
  it('uses the drawing of a sport', () => expect(symbolKey(art('Biathlon: Staffel startet in Oberhof', { sourceId: 'sportschau' }))).toBe('sport:biathlon'));
  it('spreads stories over the pictures of a topic', () => {
    const s = (src: string) => ({ src, author: '', licence: '', alt: '' });
    const all = { ki: s('a'), 'ki-2': s('b'), 'kirche': s('c') };
    const got = new Set(Array.from({ length: 40 }, (_, i) => pickSymbol(all, 'ki', `x${i}`)?.src));
    expect([...got].sort()).toEqual(['a', 'b']);
    expect(pickSymbol(all, 'uno', 'x')).toBeUndefined();
  });
  it('gives no picture for violence, crime or accidents', () => {
    expect(symbolKey(art('Spanien: Tote nach Unwetter'))).toBeUndefined();
    expect(symbolKey(art('Shooting in Canada leaves three injured'))).toBeUndefined();
    expect(symbolKey(art('Drohnenangriff auf Kiew'))).toBeUndefined();
  });
});

describe('Commons licence filter', () => {
  it('accepts only free licences', () => {
    expect(['CC BY-SA 4.0', 'CC BY 2.0', 'Public domain', 'CC0'].every(freeLicence)).toBe(true);
    expect(['CC BY-NC-SA 3.0', 'Fair use', '', 'All rights reserved'].some(freeLicence)).toBe(false);
  });
  it('asks for an author where the licence does', () => {
    expect(needsAuthor('CC BY-SA 3.0')).toBe(true);
    expect(needsAuthor('CC BY 2.0')).toBe(true);
    expect(needsAuthor('Public domain') || needsAuthor('CC0')).toBe(false);
  });
  it('skips flags, logos and maps', () => {
    expect(unsuitable('Mexico topo.jpg')).toBe(true);
    expect(unsuitable('Flag of Japan.svg')).toBe(true);
    expect(unsuitable('Tokyo logo.png')).toBe(true);
    expect(unsuitable('Mount Fuji from Lake Kawaguchi.jpg')).toBe(false);
  });
});

describe('Commons credit text', () => {
  it('decodes entities once', () => expect(plain('<a href="x">Max &amp; Co</a> &amp;quot;')).toBe('Max & Co &quot;'));
});

describe('symbol catalogue', () => {
  it('has a picture for every topic', async () => {
    const { TOPIC_IDS } = await import('../src/symbols');
    const catalog = (await import('../scripts/data/symbols.json')).default as Record<string, string>;
    expect(TOPIC_IDS.filter((id) => !catalog[id])).toEqual([]);
  });
});
