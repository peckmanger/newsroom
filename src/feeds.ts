import { get, set } from 'idb-keyval';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { copyUrl, readCopy } from './gate';
import { parseFeed } from './rss';
import { sourceById, type Source } from './sources';
import { parseTagesschau, tsArticle } from './tagesschau';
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

// The last loaded headlines live in IndexedDB, so the app works offline.
const cacheKey = (id: string) => `feed:${id}`;
/** IndexedDB can stall on some Safari versions; never let it hold up loading for long. */
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([p.catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
const readCache = (id: string) => withTimeout(get<CacheEntry>(cacheKey(id)), 1500);
const writeCache = (id: string, entry: CacheEntry) => set(cacheKey(id), { ...entry, articles: entry.articles.slice(0, 80) }).catch(() => undefined);

/**
 * Returns the proxy address if it looks like one (an https address with no path or query, such as
 * https://newsroom-proxy.name.workers.dev), otherwise ''. A feed or news-site address pasted into
 * the setting by mistake is ignored instead of breaking every feed.
 */
export function cleanProxy(value: string): string {
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:' || (u.pathname !== '/' && u.pathname !== '') || u.search) return '';
    return u.origin + '/';
  } catch {
    return '';
  }
}

function viaProxy(proxyUrl: string, target: string): string {
  const u = new URL(proxyUrl);
  u.searchParams.set('url', target);
  return u.toString();
}

async function get200(url: string, read = (res: Response) => res.text()): Promise<string> {
  const res = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout?.(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return read(res);
}

/**
 * Tries each address in turn and returns the first answer that also parses. A wrong proxy or a
 * page that is not a feed therefore falls through to the next address instead of failing.
 */
async function firstParsed<T>(urls: string[], parse: (text: string) => T, readers: Record<string, (res: Response) => Promise<string>> = {}): Promise<{ value: T; url: string }> {
  let lastError: unknown;
  for (const url of urls) {
    try {
      return { value: parse(await get200(url, readers[url])), url };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Netzwerkfehler');
}

export async function fetchSource(source: Source, rawProxy: string, region: number): Promise<{ articles: Article[]; via: CacheEntry['via'] }> {
  const proxyUrl = cleanProxy(rawProxy);
  if (source.kind === 'tagesschau') {
    // The Tagesschau API allows direct reads from the browser.
    const urls = (u: string) => (proxyUrl ? [u, viaProxy(proxyUrl, u)] : [u]);
    const { value: articles } = await firstParsed(urls(source.url), (t) => parseTagesschau(JSON.parse(t), source.id));
    if (region > 0) {
      try {
        const { value: regional } = await firstParsed(urls(`https://www.tagesschau.de/api2u/news/?regions=${region}`), (t) => parseTagesschau(JSON.parse(t), source.id, true));
        const ids = new Set(articles.map((a) => a.id));
        articles.push(...regional.filter((a) => !ids.has(a.id)));
      } catch {
        // Regional news are a bonus; the homepage still shows.
      }
    }
    return { articles, via: 'live' };
  }
  // Order: your own proxy (live), then the copy on GitHub Pages, then the outlet directly
  // (which most outlets block in the browser).
  const file = `${source.id}.xml`;
  const copy = copyUrl(file); // saved by GitHub Actions with every deploy (see scripts/fetch-feeds.mjs)
  const urls = [...(proxyUrl ? [viaProxy(proxyUrl, source.url)] : []), copy, source.url];
  const { value: parsed, url } = await firstParsed(urls, (t) => parseFeed(t, source.id), { [copy]: (res) => readCopy(file, res) });
  const articles = source.breaking ? parsed.map((a) => ({ ...a, breaking: true })) : parsed;
  return { articles, via: url === copy ? 'copy' : 'live' };
}

export interface FeedState {
  articles: Article[];
  loading: boolean;
  errors: Record<string, string>;
  updatedAt: number | null;
  online: boolean;
  /** True when some feeds come from the copy on GitHub Pages (usually refreshed every hour). */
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
      const sources = sourceIds.map(sourceById).filter((s): s is Source => !!s);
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

  // Same array until the data changes, so effects and memos downstream do not rerun on every render.
  const articles = useMemo(() => sourceIds.flatMap((id) => data[id]?.articles ?? []).sort((a, b) => b.date - a.date), [data, key]);
  const times = sourceIds.map((id) => data[id]?.at).filter((t): t is number => !!t);
  const fromCopy = sourceIds.some((id) => data[id]?.via === 'copy');
  return { articles, loading, errors, online, fromCopy, updatedAt: times.length ? Math.max(...times) : null, refresh };
}

/** Loads a Tagesschau article on the device: text, images and videos. */
export async function loadTagesschauText(article: Article, rawProxy: string): Promise<Block[] | undefined> {
  if (!article.detailsUrl) return undefined;
  const proxyUrl = cleanProxy(rawProxy);
  const urls = proxyUrl ? [article.detailsUrl, viaProxy(proxyUrl, article.detailsUrl)] : [article.detailsUrl];
  const { value } = await firstParsed(urls, (t) => tsArticle(JSON.parse(t)));
  return value.length ? value : undefined;
}
