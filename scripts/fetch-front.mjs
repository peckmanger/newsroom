// Builds dist/feeds/front.json: which places in Ukraine Russia controls or contests, for the map in
// the Ukraine section. Source: VIINA (Zhukov, University of Michigan), territorial control by populated
// place, Open Database License (ODbL). Place coordinates: GeoNames (CC BY 4.0), via VIINA's gazetteer,
// stored in scripts/data/ua-places.csv.
//
// The control file is large (Git LFS, ~35 MB), so it is downloaded at most twice a day: if the copy
// online (FRONT_FROM) is younger than 12 hours, it is reused.
import { execFileSync } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, writeFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CELL = 0.1;

/** Reads "geonameid,lon,lat" lines. */
export function readPlaces(csv) {
  const m = new Map();
  for (const line of csv.split('\n').slice(1)) {
    const [id, lon, lat] = line.split(',');
    if (id) m.set(String(Number(id)), [Number(lon), Number(lat)]);
  }
  return m;
}

/**
 * From VIINA's long control table (one row per place and day), the status of every place on the latest
 * date, grouped into grid cells of CELL degrees. A cell counts as contested when any of its places is,
 * as Russian when most of its places are. `lines` is any (async) iterable of CSV lines, header first.
 */
export async function buildFront(lines, places) {
  let head = null, iId = -1, iDate = -1, iStatus = -1;
  let latest = '';
  const last = new Map();
  for await (const line of lines) {
    if (!line) continue;
    const f = line.split(',').map((x) => x.replace(/"/g, '').trim());
    if (!head) {
      head = f;
      iId = head.indexOf('geonameid'); iDate = head.indexOf('date'); iStatus = head.indexOf('status');
      if (iId < 0 || iDate < 0 || iStatus < 0) throw new Error(`unexpected columns: ${head.join(',')}`);
      continue;
    }
    const id = String(Number(f[iId])), date = f[iDate];
    if (!date) continue;
    const prev = last.get(id);
    if (!prev || date >= prev[0]) last.set(id, [date, f[iStatus]]);
    if (date > latest) latest = date;
  }
  const cells = new Map();
  for (const [id, [date, status]] of last) {
    if (date !== latest) continue;
    const p = places.get(id);
    if (!p) continue;
    const key = `${Math.floor(p[0] / CELL + 1e-9)},${Math.floor(p[1] / CELL + 1e-9)}`;
    const c = cells.get(key) ?? { ru: 0, ua: 0, con: 0 };
    if (status === 'RU') c.ru++;
    else if (status === 'CONTESTED') c.con++;
    else c.ua++;
    cells.set(key, c);
  }
  const out = { ru: [], contested: [] };
  for (const [key, c] of cells) {
    const [x, y] = key.split(',').map(Number);
    const at = [Number((x * CELL).toFixed(2)), Number((y * CELL).toFixed(2))];
    if (c.con > 0) out.contested.push(at);
    else if (c.ru > c.ua) out.ru.push(at);
  }
  return { date: `${latest.slice(0, 4)}-${latest.slice(4, 6)}-${latest.slice(6, 8)}`, cell: CELL, ...out, at: Date.now() };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  let result = null;
  if (process.env.FRONT_FROM) {
    try {
      const res = await fetch(process.env.FRONT_FROM, { signal: AbortSignal.timeout(20_000) });
      const prev = res.ok ? await res.json() : null;
      if (prev?.at && Date.now() - prev.at < 12 * 60 * 60 * 1000) result = prev;
    } catch {
      // no copy online yet
    }
  }
  if (!result) {
    try {
      const year = new Date().getUTCFullYear();
      const tmp = mkdtempSync(join(tmpdir(), 'front-'));
      const tried = [];
      for (const y of [year, year - 1]) {
        // Git LFS file: GitHub's raw address redirects to the LFS media server.
        const url = `https://github.com/zhukovyuri/VIINA/raw/main/Data/control_latest_${y}.zip`;
        const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
        tried.push(`${y}: HTTP ${res.status}`);
        if (!res.ok) continue;
        writeFileSync(join(tmp, 'c.zip'), Buffer.from(await res.arrayBuffer()));
        execFileSync('unzip', ['-o', '-q', join(tmp, 'c.zip'), '-d', tmp]);
        const csvName = readdirSync(tmp).find((f) => f.endsWith('.csv'));
        if (!csvName) continue;
        const places = readPlaces(readFileSync(new URL('./data/ua-places.csv', import.meta.url), 'utf8'));
        result = await buildFront(createInterface({ input: createReadStream(join(tmp, csvName)), crlfDelay: Infinity }), places);
        break;
      }
      if (!result) console.log(`::warning title=Front line data::download failed (${tried.join(', ')})`);
    } catch (e) {
      console.log(`::warning title=Front line data::${e instanceof Error ? e.message : e}`);
    }
  }
  if (result) {
    // The grid is a derived database, so it carries VIINA's licence itself.
    result = { ...result, license: 'ODbL 1.0, https://opendatacommons.org/licenses/odbl/1-0/', source: 'VIINA (Zhukov, University of Michigan), https://github.com/zhukovyuri/VIINA; places: GeoNames (CC BY 4.0)' };
    writeFileSync(`${out}/front.json`, JSON.stringify(result));
    console.log(`front: ${result.date}, ${result.ru.length} Russian and ${result.contested.length} contested cells`);
    if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Front line data::${result.date}: ${result.ru.length} RU cells, ${result.contested.length} contested`);
  } else if (process.env.GITHUB_ACTIONS) console.log('::warning title=Front line data::not available');
}
