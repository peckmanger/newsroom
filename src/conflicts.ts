import { useEffect, useMemo, useState } from 'preact/hooks';
import { clusterArticles, type Entry } from './cluster';
import { knownById, KNOWN, matchesNews, type Known, type NewsRule } from './conflictlist';
import { topScore } from './top';
import type { Article } from './types';

/** What scripts/fetch-conflicts.mjs publishes for one conflict. Those not in conflictlist.ts bring their own name and map. */
interface Listed extends Partial<Pick<Known, 'name' | 'short' | 'kind' | 'at' | 'geo'>> {
  id: string;
  deaths: number;
  events: number;
  /** Deaths in each month of `Conflicts.months`. */
  months: number[];
  lastEvent?: string;
  lastNews?: string;
  /** Day of the first reports, while the conflict is new. */
  fresh?: string;
  news?: NewsRule;
}
interface Conflicts { at: number; months: string[]; list: Listed[] }

export interface Conflict extends Pick<Known, 'id' | 'name' | 'short' | 'kind' | 'at' | 'geo' | 'box' | 'cities' | 'links' | 'control'> {
  news: NewsRule;
  since?: number;
  about?: string;
  /** Missing when the list could not be loaded. */
  data?: Listed;
}

/** One map of who holds which town. */
export interface Control {
  date: string;
  step: number;
  parties: string[];
  /** South edge, west edge, east edge, number of the party (-1: contested). */
  areas: [number, number, number, number][];
  towns: [lon: number, lat: number, party: number, size: number, label: string][];
  source: string;
}
export interface Detail {
  parties: [string, string, number][];
  places: { name: string; at: [number, number]; n: number }[];
  /** Longitude, latitude, deaths, events, last day. */
  points: [number, number, number, number, string][];
  control?: Control;
}

const url = (name: string) => `${import.meta.env.BASE_URL}feeds/${name}`;
const DAY = 86400000;

/** The published list joined with names and backgrounds. Without a list every known conflict, without figures. */
export function joinConflicts(data: Conflicts | null): Conflict[] {
  if (!data) return KNOWN.map((k) => ({ ...k }));
  return data.list.flatMap((d): Conflict[] => {
    const k = knownById(d.id);
    if (k) return [{ ...k, data: d }];
    if (!d.name || !d.at || !d.geo?.length || !d.news) return [];
    return [{ id: d.id, name: d.name, short: d.short ?? d.name, kind: d.kind ?? 'civil', at: d.at, geo: d.geo, news: d.news, cities: [], links: [], data: d }];
  });
}

let cache: { at: number; data: Conflicts | null } | null = null;
let pending: Promise<Conflicts | null> | null = null;
async function load(): Promise<Conflicts | null> {
  if (cache?.data && Date.now() - cache.at < 10 * 60000) return cache.data;
  pending ??= fetch(url('conflicts.json'), { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<Conflicts>) : null))
    .catch(() => null)
    .then((d) => {
      pending = null;
      cache = { at: Date.now(), data: Array.isArray(d?.list) ? d : cache?.data ?? null };
      return cache.data;
    });
  return pending;
}

export interface ConflictState { list: Conflict[]; months: string[]; loaded: boolean }
export function useConflicts(active: boolean): ConflictState {
  const [state, setState] = useState<{ data: Conflicts | null; loaded: boolean }>({ data: cache?.data ?? null, loaded: !!cache });
  useEffect(() => {
    if (!active) return;
    let stop = false;
    load().then((data) => !stop && setState({ data, loaded: true }));
    return () => { stop = true; };
  }, [active]);
  const list = useMemo(() => (state.loaded ? joinConflicts(state.data) : []), [state]);
  return { list, months: state.data?.months ?? [], loaded: state.loaded };
}

export function useDetail(id: string): Detail | null | undefined {
  const [d, setD] = useState<{ id: string; detail: Detail | null } | null>(null);
  useEffect(() => {
    let stop = false;
    fetch(url(`conflict-${id}.json`), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((detail) => !stop && setD({ id, detail }));
    return () => { stop = true; };
  }, [id]);
  return d?.id === id ? d.detail : undefined;
}

export const storiesOf = (c: Conflict, articles: Article[]) => articles.filter((a) => matchesNews(c.news, a));

/** Stories of the last 24 hours for each conflict. */
export function newsCounts(list: Conflict[], articles: Article[], now = Date.now()): Map<string, number> {
  const today = articles.filter((a) => now - a.date < DAY);
  return new Map(list.map((c) => [c.id, storiesOf(c, today).length]));
}

/** The top stories on a conflict of the last three days. */
export function conflictEntries(c: Conflict, articles: Article[], now = Date.now()): Entry[] {
  return clusterArticles(storiesOf(c, articles.filter((a) => now - a.date < 3 * DAY)))
    .sort((a, b) => topScore(b, now) - topScore(a, now))
    .slice(0, 15);
}

/** New ones first, then by deaths and by what is reported today. */
export function rankConflicts(list: Conflict[], counts: Map<string, number>): Conflict[] {
  const score = (c: Conflict) => (c.data?.fresh ? 100 : 0) + Math.log10(1 + (c.data?.deaths ?? 0)) + Math.log10(1 + (counts.get(c.id) ?? 0));
  return [...list].sort((a, b) => score(b) - score(a));
}
