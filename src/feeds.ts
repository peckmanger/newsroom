import { get, set } from 'idb-keyval';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { parseFeed } from './rss';
import { SOURCES, type Source } from './sources';
import { parseTagesschau, tsBlocks } from './tagesschau';
import type { Article, Block } from './types';

/** Never refetch a source more often than this. */
const MIN_INTERVAL = 2 * 60 * 1000;
/** Tagesschau asks for at most 60 calls an hour; with a Bundesland we make two calls per refresh. */
const TAGESSCHAU_INTERVAL = 4 * 60 * 1000;

interface CacheEntry {
  at: number;
  articles: Article[];
  /** Where the data came from: live (direct or proxy) or the copy built by GitHub Actions. */
  via: 'live' | 'copy';
}

// The last loaded feeds live in IndexedDB, full text included, so the app works offline.
const cacheKey = (id: string) => `feed:${id}`;
/** IndexedDB can stall on some Safari versions; never let it hold up loading for long. */
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([p.catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
const readCache = (id: string) => withTimeout(get<CacheEntry>(cacheKey(id)), 1500);
const writeCache = (id: string, entry: CacheEntry) => set(cacheKey(id), { ...entry, articles: entry.articles.slice(0, 80) }).catch(() => undefined);

function viaProxy(proxyUrl: string, target: string): string {
  const u = new URL(proxyUrl);
  u.searchParams.set('url', target);
  return u.toString();
}

async function get200(url: string): Promise<string> {
  const res = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout?.(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Tries each address in turn and returns the first that answers. */
async function firstOk(urls: string[]): Promise<{ text: string; url: string }> {
  let lastError: unknown;
  for (const url of urls) {
    try {
      return { text: await get200(url), url };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Netzwerkfehler');
}

/** The copy of a feed that GitHub Actions saves with every deploy (see scripts/fetch-feeds.mjs). */
const copyUrl = (id: string) => `${import.meta.env.BASE_URL}feeds/${id}.xml`;

export async function fetchSource(source: Source, proxyUrl: string, region: number): Promise<{ articles: Article[]; via: CacheEntry['via'] }> {
  if (source.kind === 'tagesschau') {
    // The Tagesschau API allows direct reads from the browser.
    const urls = (u: string) => (proxyUrl ? [u, viaProxy(proxyUrl, u)] : [u]);
    const home = await firstOk(urls(source.url));
    const articles = parseTagesschau(JSON.parse(home.text), source.id);
    if (region > 0) {
      try {
        const reg = await firstOk(urls(`https://www.tagesschau.de/api2u/news/?regions=${region}`));
        const ids = new Set(articles.map((a) => a.id));
        articles.push(...parseTagesschau(JSON.parse(reg.text), source.id, true).filter((a) => !ids.has(a.id)));
      } catch {
        // Regional news are a bonus; the homepage still shows.
      }
    }
    return { articles, via: 'live' };
  }
  // Order: your own proxy (live), then the copy on GitHub Pages, then the outlet directly
  // (which most outlets block in the browser).
  const urls = [...(proxyUrl ? [viaProxy(proxyUrl, source.url)] : []), copyUrl(source.id), source.url];
  const { text, url } = await firstOk(urls);
  return { articles: parseFeed(text, source.id), via: url === copyUrl(source.id) ? 'copy' : 'live' };
}

/** Loads the full text of a Tagesschau article whose copy has none. */
export async function loadBody(article: Article, proxyUrl: string): Promise<Block[] | undefined> {
  if (article.body?.length) return article.body;
  if (!article.detailsUrl) return undefined;
  const { text } = await firstOk(proxyUrl ? [article.detailsUrl, viaProxy(proxyUrl, article.detailsUrl)] : [article.detailsUrl]);
  const blocks = tsBlocks(JSON.parse(text).content);
  return blocks.length ? blocks : undefined;
}

export interface FeedState {
  articles: Article[];
  loading: boolean;
  errors: Record<string, string>;
  updatedAt: number | null;
  online: boolean;
  /** True when some feeds come from the copy on GitHub Pages (up to about 20 minutes old). */
  fromCopy: boolean;
  refresh: (force?: boolean) => void;
}

/** Loads and merges the given sources, newest first. Shows the last loaded copy at once, then updates. */
export function useFeeds(sourceIds: string[], proxyUrl: string, region: number): FeedState {
  const key = `${sourceIds.join(',')}|${proxyUrl}|${region}`;
  const [data, setData] = useState<Record<string, CacheEntry>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const busy = useRef(false);

  const refresh = useCallback(
    async (force = false) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      const sources = SOURCES.filter((s) => sourceIds.includes(s.id));
      const cached: Record<string, CacheEntry> = {};
      await Promise.all(sources.map(async (s) => {
        const c = await readCache(s.id);
        if (c) cached[s.id] = c;
      }));
      setData((d) => ({ ...cached, ...d }));
      if (navigator.onLine) {
        await Promise.all(
          sources.map(async (s) => {
            const c = cached[s.id];
            const min = s.kind === 'tagesschau' ? TAGESSCHAU_INTERVAL : MIN_INTERVAL;
            const age = c ? Date.now() - c.at : Infinity;
            if (age < min && !(force && age > 30_000 && s.kind !== 'tagesschau')) return;
            try {
              const { articles, via } = await fetchSource(s, proxyUrl, region);
              const entry: CacheEntry = { at: Date.now(), articles, via };
              writeCache(s.id, entry);
              setData((d) => ({ ...d, [s.id]: entry }));
              setErrors(({ [s.id]: _, ...rest }) => rest);
            } catch (e) {
              setErrors((er) => ({ ...er, [s.id]: e instanceof Error ? e.message : String(e) }));
            }
          })
        );
      }
      busy.current = false;
      setLoading(false);
    },
    [key]
  );

  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    const onOnline = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOnline);
    };
  }, [refresh]);

  const articles = sourceIds.flatMap((id) => data[id]?.articles ?? []).sort((a, b) => b.date - a.date);
  const times = sourceIds.map((id) => data[id]?.at).filter((t): t is number => !!t);
  const fromCopy = sourceIds.some((id) => data[id]?.via === 'copy');
  return { articles, loading, errors, online, fromCopy, updatedAt: times.length ? Math.max(...times) : null, refresh };
}
