import { describe, expect, it } from 'vitest';
import { symbolKey } from '../src/symbols';
import type { Article } from '../src/types';
// @ts-expect-error plain JS build script
import { freeLicence, needsAuthor, plain, unsuitable } from '../scripts/fetch-symbols.mjs';

const art = (title: string, extra: Partial<Article> = {}): Article => ({ id: title, sourceId: 'bbc', title, link: 'https://example.org', date: 0, ...extra });

describe('symbolKey', () => {
  it('picks a topic before a country', () => expect(symbolKey(art('Frankreich: Wahl im Frühjahr'))).toBe('~wahl'));
  it('picks the one foreign country a story names', () => expect(symbolKey(art('Japan raises interest rates again'))).toBe('jp'));
  it('gives no picture when several countries are named', () => expect(symbolKey(art('China and Japan agree on trade'))).toBeUndefined());
  it('gives no picture for German domestic news', () => expect(symbolKey(art('Bundestag berät über Rente'))).toBeUndefined());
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
