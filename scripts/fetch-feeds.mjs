// Fetches every RSS source at build time and publishes a slim copy under dist/feeds/<id>.xml.
// The app reads these copies, because most outlets block browsers from reading their feeds.
// It also keeps archive.json, the headlines of the last seven days, for the search.
//
// To respect the outlets' rights, a copy keeps only what a headline list needs: headline, link to
// the original article, date, a short plain-text teaser and categories, with the outlet named as
// the source. With ACCESS_CODE set, every copy is encrypted with it (<name>.enc), so only people with
// the code can read them; REQUIRE_CODE stops the run instead of publishing readable copies.
// No article text and no images. Tagesschau is left out: the app reads its API directly.
import { mkdirSync, writeFileSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import { masterKey, open, seal } from '../src/crypto.ts';
import { SOURCES } from '../src/sources.ts';
import { SPORT_FEEDS } from '../src/sportfeeds.ts';

const out = process.argv[2] ?? 'dist/feeds';
mkdirSync(out, { recursive: true });

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', processEntities: true, htmlEntities: true });
const list = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const text = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? String(v['#text'] ?? '') : String(v));
const plain = (html) => text(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const shorten = (s, max) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(' ', max) > max - 40 ? s.lastIndexOf(' ', max) : max).trim()} …`);
const esc = (s) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

/** Reads RSS 2.0, RSS 1.0 (RDF) and Atom into plain items. */
export function slimItems(xml) {
  const doc = parser.parse(xml);
  const raw = doc.rss?.channel?.item ?? doc['rdf:RDF']?.item ?? doc.feed?.entry;
  if (!raw) throw new Error('no RSS or Atom document');
  return list(raw).slice(0, 60).map((it) => {
    const links = list(it.link);
    const atomLink = links.find((l) => typeof l === 'object' && (l['@rel'] ?? 'alternate') === 'alternate');
    const link = atomLink ? atomLink['@href'] : text(links[0]) || text(it.guid);
    return {
      title: plain(it.title),
      link: link.trim(),
      date: text(it.pubDate ?? it.published ?? it.updated ?? it['dc:date']),
      teaser: shorten(plain(it.description ?? it.summary), 240),
      categories: list(it.category).map((c) => (typeof c === 'object' ? c['@term'] ?? c['#text'] : c)).filter(Boolean).map(String).slice(0, 5)
    };
  }).filter((i) => i.title && i.link);
}

export function slimFeed(source, items) {
  const home = new URL(source.url).origin;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>${esc(source.name)}</title>
<link>${esc(home)}</link>
<description>${esc(`Schlagzeilen von ${source.name}. Alle Rechte bei ${source.name}; die Artikel stehen unter den verlinkten Adressen.`)}</description>
${items.map((i) => `<item><title>${esc(i.title)}</title><link>${esc(i.link)}</link>${i.date ? `<pubDate>${esc(i.date)}</pubDate>` : ''}${i.teaser ? `<description>${esc(i.teaser)}</description>` : ''}${i.categories.map((c) => `<category>${esc(c)}</category>`).join('')}<source url="${esc(source.url)}">${esc(source.name)}</source></item>`).join('\n')}
</channel>
</rss>
`;
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Headline archive for the search: one entry per article (source, headline, link, time) for the last
 * seven days, no teasers. `previous` is the archive from the last run, `fresh` maps source ids to items.
 */
export function mergeArchive(previous, fresh, now = Date.now()) {
  const byLink = new Map();
  for (const e of previous ?? []) if (e && e.l && e.t && now - e.d < WEEK) byLink.set(e.l, e);
  for (const [s, items] of Object.entries(fresh)) {
    for (const i of items) {
      const d = Date.parse(i.date) || now;
      const old = byLink.get(i.link);
      if (now - d < WEEK) byLink.set(i.link, { s, t: i.title, l: i.link, d: old ? Math.min(old.d, d) : d });
    }
  }
  return [...byLink.values()].sort((a, b) => b.d - a.d).slice(0, 20000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const code = (process.env.ACCESS_CODE ?? '').trim();
  if (!code && process.env.REQUIRE_CODE) {
    console.log('::error title=Access code missing::Set the repository secret ACCESS_CODE. Without it the news copies would be readable by everyone, so nothing was published.');
    process.exit(1);
  }
  if (code && code.length < 20) console.log('::warning title=Short access code::Anyone can download the encrypted copies and try codes. Use four or five random words.');
  const master = code ? await masterKey(code) : '';
  const save = async (name, text) => (master ? writeFileSync(`${out}/${name}.enc`, await seal(master, name, text)) : writeFileSync(`${out}/${name}`, text));
  const fresh = {};
  const results = await Promise.all(
    [...SOURCES.filter((s) => s.kind === 'rss'), ...SPORT_FEEDS].map(async (s) => {
      try {
        const res = await fetch(s.url, {
          headers: { 'User-Agent': 'NewsroomReader/1.0 (personal feed reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
          signal: AbortSignal.timeout(20_000)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const items = slimItems(await res.text());
        await save(`${s.id}.xml`, slimFeed(s, items));
        // The feeds of the Sport tab stay out of the search archive.
        if (!SPORT_FEEDS.includes(s)) fresh[s.id] = items;
        return `ok    ${s.id} (${items.length} headlines)`;
      } catch (e) {
        return `FAIL  ${s.id} ${s.url}: ${e instanceof Error ? e.message : e}`;
      }
    })
  );
  writeFileSync(`${out}/index.json`, JSON.stringify({ at: Date.now() }));
  // The archive grows from run to run: start from the one that is online now.
  let previous = [];
  if (process.env.ARCHIVE_FROM) {
    try {
      const get = (url) => fetch(url, { signal: AbortSignal.timeout(20_000) });
      const res = master ? await get(`${process.env.ARCHIVE_FROM}.enc`) : null;
      if (res?.ok) previous = JSON.parse(await open(master, 'archive.json', await res.arrayBuffer()));
      else {
        // No code, or the first run after the copies became encrypted.
        const plainRes = await get(process.env.ARCHIVE_FROM);
        if (plainRes.ok) previous = await plainRes.json();
      }
    } catch {
      // Also after a change of the code: the old archive can no longer be read.
      console.log('No readable previous archive, starting a new one.');
    }
  }
  const archive = mergeArchive(previous, fresh);
  await save('archive.json', JSON.stringify(archive));
  console.log(`archive: ${archive.length} headlines`);
  console.log(results.join('\n'));
  // In GitHub Actions, list each feed that failed as a warning on the run.
  if (process.env.GITHUB_ACTIONS) for (const r of results) if (r.startsWith('FAIL')) console.log(`::warning title=Feed not reachable::${r.slice(6)}`);
}
