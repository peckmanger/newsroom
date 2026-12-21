import { describe, expect, it } from 'vitest';
import { clusterArticles, tokens } from '../src/cluster';
import type { Article } from '../src/types';

const art = (id: string, sourceId: string, title: string, minutesAgo = 0): Article => ({
  id, sourceId, title, link: `https://example.org/${id}`, date: Date.UTC(2026, 11, 19, 20) - minutesAgo * 60_000
});

describe('clusterArticles', () => {
  it('groups the same story from different outlets', () => {
    const entries = clusterArticles([
      art('a', 'tagesschau', 'Bundestag beschließt Haushalt 2027 nach langer Debatte'),
      art('b', 'wdr', 'Haushalt 2027: Bundestag beschließt Etat', 5),
      art('c', 'bbc', 'Climate talks enter final day', 10)
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0].related.map((a) => a.id)).toEqual(['b']);
  });

  it('never groups two articles from the same outlet', () => {
    const entries = clusterArticles([
      art('a', 'wdr', 'Bahnstreik legt Pendlerverkehr lahm'),
      art('b', 'wdr', 'Bahnstreik legt Pendlerverkehr weiter lahm', 30)
    ]);
    expect(entries).toHaveLength(2);
  });

  it('ignores short and common words', () => {
    expect([...tokens('Die neue Regierung und der Haushalt')]).toEqual(['regierung', 'haushalt']);
  });
});

describe('clusterArticles across languages', () => {
  it('groups a German and an English headline about the same story', () => {
    const entries = clusterArticles([
      art('a', 'tagesschau', 'Selenskyj und Putin: Gespräche über Waffenruhe in Genf'),
      art('b', 'bbc', 'Zelensky and Putin hold ceasefire talks in Geneva', 20),
      art('c', 'bbc', 'Floods hit southern Spain', 30)
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0].related.map((a) => a.id)).toEqual(['b']);
  });
  it('keeps different stories about the same country apart', () => {
    const entries = clusterArticles([
      art('a', 'tagesschau', 'Ukraine: Neue Drohnenangriffe auf Kiew'),
      art('b', 'bbc', 'Ukraine wins Eurovision song contest', 20)
    ]);
    expect(entries).toHaveLength(2);
  });
});
