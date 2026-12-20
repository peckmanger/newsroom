// Fetches every RSS source at build time and publishes a slim copy under dist/feeds/<id>.xml.
// The app reads these copies, because most outlets block browsers from reading their feeds.
//
// To respect the outlets' rights, a copy keeps only what a headline list needs: headline, link to
// the original article, date, a short plain-text teaser and categories, with the outlet named as
// the source. No article text and no images. Tagesschau is left out: the app reads its API directly.
import { mkdirSync, writeFileSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import { SOURCES } from '../src/sources.ts';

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

if (import.meta.url === `file://${process.argv[1]}`) {
  const results = await Promise.all(
    SOURCES.filter((s) => s.kind === 'rss').map(async (s) => {
      try {
        const res = await fetch(s.url, {
          headers: { 'User-Agent': 'NewsroomReader/1.0 (personal feed reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
          signal: AbortSignal.timeout(20_000)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const items = slimItems(await res.text());
        writeFileSync(`${out}/${s.id}.xml`, slimFeed(s, items));
        return `ok    ${s.id} (${items.length} headlines)`;
      } catch (e) {
        return `FAIL  ${s.id} ${s.url}: ${e instanceof Error ? e.message : e}`;
      }
    })
  );
  writeFileSync(`${out}/index.json`, JSON.stringify({ at: Date.now() }));
  console.log(results.join('\n'));
  // In GitHub Actions, list each feed that failed as a warning on the run.
  if (process.env.GITHUB_ACTIONS) for (const r of results) if (r.startsWith('FAIL')) console.log(`::warning title=Feed not reachable::${r.slice(6)}`);
}
