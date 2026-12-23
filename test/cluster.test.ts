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

  it('groups close headlines of one outlet and keeps its looser ones apart', () => {
    const entries = clusterArticles([
      art('a', 'wdr', 'Bahnstreik legt Pendlerverkehr lahm'),
      art('b', 'wdr', 'Bahnstreik legt Pendlerverkehr weiter lahm', 30),
      art('c', 'wdr', 'Bahnstreik: Was Reisende jetzt wissen müssen', 40)
    ]);
    expect(entries.map((e) => [e.lead.id, ...e.related.map((a) => a.id)])).toEqual([['a', 'b'], ['c']]);
  });

  it('adds a headline that matches a member of the group but not its lead', () => {
    const entries = clusterArticles([
      art('a', 'bbc', 'Zelensky and Putin hold ceasefire talks in Geneva'),
      art('b', 'tagesschau', 'Selenskyj und Putin: Gespräche über Waffenruhe in Genf', 10),
      art('c', 'wdr', 'Waffenruhe: Selenskyj reist nach Genf', 20)
    ]);
    expect(entries).toHaveLength(1);
  });

  it('merges groups that a later headline connects, and lists every article once', () => {
    const list = [
      art('a', 'zdf', 'Kabinett billigt Rentenpaket'),
      art('b', 'wdr', 'Rentenniveau bleibt stabil: Merz verteidigt Reform', 5),
      art('c', 'dlf', 'Kabinett billigt Rentenpaket, Rentenniveau bleibt stabil', 10),
      art('d', 'bbc', 'Floods hit southern Spain', 15)
    ];
    const entries = clusterArticles(list);
    expect(entries).toHaveLength(2);
    expect(entries.flatMap((e) => [e.lead, ...e.related]).map((a) => a.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not chain different stories on the same subject into one', () => {
    const entries = clusterArticles([
      art('a', 'tagesschau', 'Ukraine: Drohnenangriff auf Odessa beschädigt Hafen'),
      art('b', 'bbc', 'Ukraine: EU leaders agree new loan at Brussels summit', 10),
      art('c', 'zdf', 'Ukraine: Selenskyj entlässt Verteidigungsminister', 20),
      art('d', 'guardian', 'Russia and Ukraine exchange 200 prisoners', 30)
    ]);
    expect(entries).toHaveLength(4);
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
