import { describe, expect, it } from 'vitest';
import { symbolKey } from '../src/symbols';
import type { Article } from '../src/types';
// @ts-expect-error plain JS build script
import { freeLicence, needsAuthor, plain, unsuitable } from '../scripts/fetch-symbols.mjs';

const art = (title: string, extra: Partial<Article> = {}): Article => ({ id: title, sourceId: 'bbc', title, link: 'https://example.org', date: 0, ...extra });

const de = (t: string, extra: Partial<Article> = {}) => symbolKey(art(t, { sourceId: 'tagesschau', ...extra }));

describe('symbolKey', () => {
  it('shows the person a headline names, the first one of several', () => {
    expect(de('Merz trifft Trump in Washington')).toBe('p-merz');
    expect(symbolKey(art("Trump's tariffs worry Macron"))).toBe('p-trump');
    expect(de('Söders Kritik an der Koalition')).toBe('p-soeder');
    expect(de('Erdoğan reist nach Berlin')).toBe('p-erdogan');
    expect(de('Papst Leo besucht die Türkei')).toBe('p-papst');
    expect(de('Trump droht mit Angriff')).toBe('p-trump');
  });
  it('does not take part of a word or another family member for the person', () => {
    expect(symbolKey(art('Melania Trump opens exhibition'))).toBeUndefined();
    expect(de('Schmerzen beim Laufen')).toBeUndefined();
  });
  it('gives general topics no picture', () => {
    for (const t of ['Mieten in Großstädten steigen weiter', 'Wirtschaft wächst kaum', 'Inflation sinkt auf zwei Prozent', 'Krankenhäuser fordern mehr Geld', 'Lehrer fehlen an vielen Schulen', 'Künstliche Intelligenz: Warum Rechenzentren gefragt sind', 'Koalition streitet über Rente']) expect(de(t), t).toBeUndefined();
    expect(symbolKey(art('US immigration: ICE raids continue'))).toBeUndefined();
  });
  it('shows named institutions and things', () => {
    expect(de('Bundestag stimmt über Wehrdienst ab')).toBe('bundestag');
    expect(de('Bundesverfassungsgericht entscheidet über Klage')).toBe('verfassungsgericht');
    expect(de('EU-Kommission schlägt neue Regeln vor')).toBe('eu');
    expect(de('Europaparlament stimmt zu')).toBe('europaparlament');
    expect(de('Weißes Haus weist Bericht zurück')).toBe('weisses-haus');
    expect(de('Mehr Wölfe in Brandenburg')).toBe('wolf');
    expect(de('Deutsche Bahn wird pünktlicher')).toBe('bahn');
    expect(de('VW-Vorstand plant um')).toBe('volkswagen');
  });
  it('shows a parliament only for politics of the one country named', () => {
    expect(de('Frankreich: Wahl im Frühjahr')).toBe('fr');
    expect(symbolKey(art('Japan raises interest rates again'))).toBeUndefined();
    expect(symbolKey(art('China and Japan: governments agree on trade'))).toBeUndefined();
  });
  it('uses the drawing of a sport', () => expect(symbolKey(art('Biathlon: Staffel startet in Oberhof', { sourceId: 'sportschau' }))).toBe('sport:biathlon'));
  it('gives no picture for violence, crime or accidents', () => {
    expect(symbolKey(art('Spanien: Tote nach Unwetter'))).toBeUndefined();
    expect(symbolKey(art('Shooting in Canada leaves three injured'))).toBeUndefined();
    expect(symbolKey(art('Drohnenangriff auf Kiew'))).toBeUndefined();
  });
});

describe('Commons licence filter', () => {
  it('accepts only free licences', () => {
    expect(['CC BY-SA 4.0', 'CC BY 2.0', 'Public domain', 'CC0', 'OGL 3'].every(freeLicence)).toBe(true);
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
  it('has an article for every key', async () => {
    const { SYMBOL_IDS } = await import('../src/symbols');
    const catalog = (await import('../scripts/data/symbols.json')).default as Record<string, string>;
    expect(SYMBOL_IDS.filter((id) => !catalog[id])).toEqual([]);
  });
});
