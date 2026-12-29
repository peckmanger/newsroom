/**
 * Newsroom feed proxy (Cloudflare Worker).
 *
 * News sites do not let browsers read their feeds from another website (CORS), so the app asks
 * this worker instead: GET https://<worker>/?url=<feed url>. The worker only fetches hosts on the
 * allowlist below, caches each response for two minutes and adds the CORS header. It stores no
 * user data and logs nothing.
 */

const ALLOWED_HOSTS = new Set([
  'www.tagesschau.de',
  'www1.wdr.de',
  'www.sportschau.de',
  'www.zdf.de',
  'www.deutschlandfunk.de',
  'www.ndr.de',
  'www.br.de',
  'rss.dw.com',
  'www.spiegel.de',
  'rss.sueddeutsche.de',
  'www.tagesspiegel.de',
  'flipboard.com',
  'newsfeed.zeit.de',
  'rss.orf.at',
  'www.srf.ch',
  'www.nzz.ch',
  'feeds.bbci.co.uk',
  'www.theguardian.com',
  'monde-diplomatique.de',
  'mondediplo.com',
  'www.france24.com',
  'www.euronews.com',
  'www.aljazeera.com',
  'feeds.npr.org',
  'rss.cnn.com'
]);

const CACHE_SECONDS = 120;

// Set ALLOWED_ORIGIN in wrangler.toml to your GitHub Pages origin, e.g. https://peckmanger.github.io
interface Env {
  ALLOWED_ORIGIN?: string;
}

function cors(env: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin'
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors(env) });

    const target = new URL(request.url).searchParams.get('url');
    let url: URL;
    try {
      url = new URL(target ?? '');
    } catch {
      return new Response('Missing or invalid ?url=', { status: 400, headers: cors(env) });
    }
    if (!['http:', 'https:'].includes(url.protocol) || !ALLOWED_HOSTS.has(url.hostname)) {
      return new Response('Host not allowed', { status: 403, headers: cors(env) });
    }

    const cache = caches.default;
    const cacheKey = new Request(url.toString());
    const hit = await cache.match(cacheKey);
    if (hit) return withCors(hit, env);

    const upstream = await fetch(url.toString(), {
      headers: { 'User-Agent': 'NewsroomReader/1.0 (personal feed reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.5' },
      cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true }
    });
    const response = new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') ?? 'text/xml; charset=utf-8',
        'Cache-Control': `public, max-age=${CACHE_SECONDS}`
      }
    });
    if (upstream.ok) ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return withCors(response, env);
  }
};

function withCors(res: Response, env: Env): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors(env))) out.headers.set(k, v);
  return out;
}
