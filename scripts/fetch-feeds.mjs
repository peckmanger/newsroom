// Fetches every RSS source at build time and saves it under dist/feeds/<id>.xml.
// The app reads these copies when no live feed proxy is set up, so the feeds work
// without any extra service. Tagesschau is left out: the app reads its API directly,
// and its terms do not allow republishing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SOURCES } from '../src/sources.ts';

const out = process.argv[2] ?? 'dist/feeds';
mkdirSync(out, { recursive: true });

const results = await Promise.all(
  SOURCES.filter((s) => s.kind === 'rss').map(async (s) => {
    try {
      const res = await fetch(s.url, {
        headers: { 'User-Agent': 'NewsroomReader/1.0 (personal feed reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' },
        signal: AbortSignal.timeout(20_000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(text)) throw new Error('no RSS or Atom document');
      writeFileSync(`${out}/${s.id}.xml`, text);
      return `ok    ${s.id} (${Math.round(text.length / 1024)} KB)`;
    } catch (e) {
      return `FAIL  ${s.id} ${s.url}: ${e instanceof Error ? e.message : e}`;
    }
  })
);
writeFileSync(`${out}/index.json`, JSON.stringify({ at: Date.now() }));
console.log(results.join('\n'));
// In GitHub Actions, list each feed that failed as a warning on the run.
if (process.env.GITHUB_ACTIONS) for (const r of results) if (r.startsWith('FAIL')) console.log(`::warning title=Feed not reachable::${r.slice(6)}`);
