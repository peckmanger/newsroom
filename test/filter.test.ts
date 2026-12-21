import { describe, expect, it } from 'vitest';
import { isSport, muteFilter } from '../src/filter';
import type { Article } from '../src/types';

const a = (title: string, extra: Partial<Article> = {}): Article => ({ id: title, sourceId: 'x', title, link: 'https://example.org/news/1', date: 0, ...extra });

describe('topic filter', () => {
  it('spots football in headlines', () => {
    expect(isSport(a('Bayern München gewinnt gegen Dortmund'))).toBe(true);
    expect(isSport(a('DFB-Pokal: Überraschung in Runde zwei'))).toBe(true);
    expect(isSport(a('Champions League: Leverkusen im Achtelfinale'))).toBe(true);
  });
  it('uses sections and sport links', () => {
    expect(isSport(a('Ein Abend für die Geschichtsbücher', { categories: ['sport'] }))).toBe(true);
    expect(isSport(a('Late drama', { link: 'https://www.bbc.co.uk/sport/football/1' }))).toBe(true);
  });
  it('leaves other news alone', () => {
    expect(isSport(a('Bundestag beschließt Haushalt 2027'))).toBe(false);
    expect(isSport(a('Bayerns Landtag debattiert Schulreform'))).toBe(false);
  });
  it('hides custom words only when given', () => {
    expect(muteFilter(false, [])(a('Promi-Hochzeit in Kalifornien'))).toBe(false);
    expect(muteFilter(false, ['promi'])(a('Promi-Hochzeit in Kalifornien'))).toBe(true);
  });
});

import { stripHtml } from '../src/rss';
describe('stripHtml', () => {
  it('drops tags, scripts and comments and decodes entities', () => {
    expect(stripHtml('<p>Merz &amp; Scholz:<br/> &bdquo;Einigung&ldquo; &#8211; <b>jetzt</b><script>alert(1)</script><!-- x --></p>')).toBe('Merz & Scholz: „Einigung“ – jetzt');
  });
  it('keeps decoded angle brackets as text, not markup', () => {
    expect(stripHtml('a &lt;img src=x onerror=alert(1)&gt; b')).toBe('a <img src=x onerror=alert(1)> b');
  });
  it('leaves plain text alone', () => expect(stripHtml('Nur Text  mit   Leerzeichen')).toBe('Nur Text mit Leerzeichen'));
});
