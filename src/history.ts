import { get, set } from 'idb-keyval';
import { useEffect, useState } from 'preact/hooks';
import { copyUrl, readCopy } from './gate';
import type { Article } from './types';

/**
 * Everything the app has shown in the last seven days, kept on this device. It feeds the
 * "Eilmeldungen der letzten 24 Stunden" (outlets drop the breaking flag after a while) and the search.
 */
const KEY = 'history';
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const MAX = 6000;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([p.catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

let memory: Article[] | null = null;
const listeners = new Set<(h: Article[]) => void>();

async function load(): Promise<Article[]> {
  if (!memory) memory = (await withTimeout(get<Article[]>(KEY), 1500)) ?? [];
  return memory;
}

/** Adds new articles and keeps a breaking flag once seen. */
export function mergeHistory(history: Article[], incoming: Article[], now = Date.now()): Article[] {
  const byId = new Map(history.map((a) => [a.id, a]));
  for (const a of incoming) {
    const old = byId.get(a.id);
    byId.set(a.id, old ? { ...a, breaking: a.breaking || old.breaking } : a);
  }
  return [...byId.values()].filter((a) => now - a.date < WEEK).sort((a, b) => b.date - a.date).slice(0, MAX);
}

export async function remember(articles: Article[]) {
  if (!articles.length) return;
  const next = mergeHistory(await load(), articles);
  memory = next;
  listeners.forEach((l) => l(next));
  set(KEY, next).catch(() => undefined);
}

export function useHistory(): Article[] {
  const [h, setH] = useState<Article[]>(memory ?? []);
  useEffect(() => {
    load().then(setH);
    listeners.add(setH);
    return () => void listeners.delete(setH);
  }, []);
  return h;
}

/** Breaking news of the last 24 hours, newest first. */
export const breakingSince = (history: Article[], now = Date.now()) => history.filter((a) => a.breaking && now - a.date < DAY);

// ---- Search ----

/** Headline archive built by GitHub Actions: source, title, link, date. */
interface ArchiveEntry { s: string; t: string; l: string; d: number }

let archive: Promise<Article[]> | null = null;
export function loadArchive(): Promise<Article[]> {
  archive ??= fetch(copyUrl('archive.json'))
    .then(async (r) => (r.ok ? JSON.parse(await readCopy('archive.json', r)) : []))
    .then((list: ArchiveEntry[]) => list.map((e) => ({ id: `${e.s}:${e.l}`, sourceId: e.s, title: e.t, link: e.l, date: e.d })))
    .catch(() => {
      archive = null;
      return [];
    });
  return archive;
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

/**
 * Finds articles whose headline, topline or teaser contains every word of the query
 * (word starts, accents ignored). Local entries win over archive entries for the same article.
 */
export function search(query: string, pools: Article[][], sourceIds?: Set<string>): Article[] {
  const words = fold(query).split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return [];
  const res = words.map((w) => new RegExp(`(^|[^a-z0-9äöüß])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  const seen = new Set<string>();
  const out: Article[] = [];
  for (const pool of pools) {
    for (const a of pool) {
      if (seen.has(a.id) || (sourceIds && !sourceIds.has(a.sourceId))) continue;
      const text = fold(`${a.topline ?? ''} ${a.title} ${a.summary ?? ''}`);
      if (res.every((r) => r.test(text))) {
        seen.add(a.id);
        out.push(a);
      }
    }
  }
  return out.sort((a, b) => b.date - a.date).slice(0, 200);
}

