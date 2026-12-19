import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { parseFeed } from './rss';
import { SOURCES, type Source } from './sources';
import { parseTagesschau, tsBlocks } from './tagesschau';
import type { Article, Block } from './types';

/** Never refetch a source more often than this. Keeps Tagesschau well under its 60 calls per hour. */
const MIN_INTERVAL = 2 * 60 * 1000;
const CACHE_PREFIX = 'nr.cache.';

interface CacheEntry {
  at: number;
  articles: Article[];
}

function readCache(id: string): CacheEntry | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_PREFIX + id) ?? 'null');
  } catch {
    return null;
  }
}

function writeCache(id: string, entry: CacheEntry) {
  // Bodies are dropped to stay inside Safari's storage limits; they reload when an article is opened.
  const slim = { at: entry.at, articles: entry.articles.slice(0, 60).map(({ body, ...a }) => (body && !a.detailsUrl ? { ...a, body } : a)) };
  try {
    localStorage.setItem(CACHE_PREFIX + id, JSON.stringify(slim));
  } catch {
    // Ignore: the feed still works without a cache.
  }
}

function viaProxy(proxyUrl: string, target: string): string {
  const u = new URL(proxyUrl);
  u.searchParams.set('url', target);
  return u.toString();
}

/** Tries the outlet directly first, then the proxy. Most outlets block direct browser reads (CORS). */
async function fetchText(target: string, proxyUrl: string, preferProxy: boolean): Promise<string> {
  const attempts = preferProxy && proxyUrl ? [viaProxy(proxyUrl, target), target] : proxyUrl ? [target, viaProxy(proxyUrl, target)] : [target];
  let lastError: unknown;
  for (const url of attempts) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Netzwerkfehler');
}

export async function fetchSource(source: Source, proxyUrl: string): Promise<Article[]> {
  if (source.kind === 'tagesschau') {
    const text = await fetchText(source.url, proxyUrl, false);
    return parseTagesschau(JSON.parse(text), source.id);
  }
  const text = await fetchText(source.url, proxyUrl, true);
  return parseFeed(text, source.id);
}

/** Loads the full text of a Tagesschau article whose cached copy has none. */
export async function loadBody(article: Article, proxyUrl: string): Promise<Block[] | undefined> {
  if (article.body?.length) return article.body;
  if (!article.detailsUrl) return undefined;
  const json = JSON.parse(await fetchText(article.detailsUrl, proxyUrl, false));
  const blocks = tsBlocks(json.content);
  return blocks.length ? blocks : undefined;
}

export interface FeedState {
  articles: Article[];
  loading: boolean;
  errors: Record<string, string>;
  updatedAt: number | null;
  refresh: (force?: boolean) => void;
}

/** Loads and merges the given sources, newest first. Shows cached items at once, then updates. */
export function useFeeds(sourceIds: string[], proxyUrl: string): FeedState {
  const key = sourceIds.join(',');
  const [data, setData] = useState<Record<string, CacheEntry>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(
    async (force = false) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      const sources = SOURCES.filter((s) => sourceIds.includes(s.id));
      // Show the cache straight away.
      const initial: Record<string, CacheEntry> = {};
      sources.forEach((s) => {
        const c = readCache(s.id);
        if (c) initial[s.id] = c;
      });
      setData((d) => ({ ...initial, ...d }));
      await Promise.all(
        sources.map(async (s) => {
          const cached = readCache(s.id);
          if (cached && Date.now() - cached.at < MIN_INTERVAL && !(force && Date.now() - cached.at > 30_000)) return;
          try {
            const articles = await fetchSource(s, proxyUrl);
            const entry = { at: Date.now(), articles };
            writeCache(s.id, entry);
            setData((d) => ({ ...d, [s.id]: entry }));
            setErrors((e) => {
              const { [s.id]: _, ...rest } = e;
              return rest;
            });
          } catch (e) {
            setErrors((er) => ({ ...er, [s.id]: e instanceof Error ? e.message : String(e) }));
          }
        })
      );
      busy.current = false;
      setLoading(false);
    },
    [key, proxyUrl]
  );

  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const articles = sourceIds
    .flatMap((id) => data[id]?.articles ?? [])
    .sort((a, b) => b.date - a.date);
  const times = sourceIds.map((id) => data[id]?.at).filter((t): t is number => !!t);
  return { articles, loading, errors, updatedAt: times.length ? Math.max(...times) : null, refresh };
}
