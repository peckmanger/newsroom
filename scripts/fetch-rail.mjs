// Builds dist/feeds/rail.json: punctuality of Deutsche Bahn trains in the last complete month.
// Source: piebro/deutsche-bahn-data on Hugging Face (monthly Parquet files built from the DB
// Timetables API), licence CC BY 4.0. The app credits "Deutsche Bahn, aufbereitet von piebro".
// Only the needed columns are read with HTTP range requests, row group by row group.
import { mkdirSync, writeFileSync } from 'node:fs';
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects, parquetSchema } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';

const REPO = 'piebro/deutsche-bahn-data';
const HF = 'https://huggingface.co';
const ON_TIME = 6; // DB counts a stop as on time below 6 minutes late.

/** Picks the newest complete month from the dataset's file list (paths with YYYY-MM in them). */
export function pickMonth(paths, now = new Date()) {
  const current = now.toISOString().slice(0, 7);
  const months = new Map();
  for (const p of paths) {
    if (!p.endsWith('.parquet')) continue;
    const m = p.match(/(20\d{2})[-_/](\d{2})/);
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    if (key >= current) continue;
    months.set(key, [...(months.get(key) ?? []), p]);
  }
  const keys = [...months.keys()].sort();
  const month = keys.at(-1);
  return month ? { month, files: months.get(month).sort() } : null;
}

/** Finds our columns in the file, whatever their exact names. */
export { toRow };

export function pickColumns(names) {
  const find = (...res) => names.find((n) => res.some((re) => re.test(n)));
  return {
    delay: find(/^delay_in_min$/i, /delay/i),
    canceled: find(/^is_canceled$/i, /cancel/i),
    station: find(/^station_name$/i, /^station$/i, /station/i),
    type: find(/^train_type$/i, /category/i, /type/i),
    line: find(/^train_name$/i, /^train_line/i, /line/i),
    time: find(/^time$/i, /planned_time/i, /time/i)
  };
}

const LONG_DISTANCE = new Set(['ICE', 'IC', 'EC', 'ECE', 'RJ', 'RJX', 'NJ', 'EN', 'FLX', 'TGV', 'WB']);
const REGIONAL = new Set(['RE', 'RB', 'IRE', 'MEX', 'RS', 'FEX']);
export const kindOf = (t) => (LONG_DISTANCE.has(String(t).toUpperCase()) ? 'fern' : REGIONAL.has(String(t).toUpperCase()) ? 'regio' : String(t).toUpperCase() === 'S' ? 's' : 'other');

/** Collects counts; call add() per row and result() at the end. */
export function tally() {
  const blank = () => ({ n: 0, onTime: 0, canceled: 0, delaySum: 0 });
  const all = blank();
  const kinds = {};
  const stations = new Map();
  const lines = new Map();
  const days = new Map();
  const bump = (t, row) => {
    t.n++;
    if (row.canceled) { t.canceled++; return; }
    if (row.delay < ON_TIME) t.onTime++;
    t.delaySum += Math.max(0, row.delay);
  };
  return {
    add(row) {
      bump(all, row);
      bump((kinds[kindOf(row.type)] ??= blank()), row);
      if (row.station) { if (!stations.has(row.station)) stations.set(row.station, blank()); bump(stations.get(row.station), row); }
      if (row.line && kindOf(row.type) !== 'other') { if (!lines.has(row.line)) lines.set(row.line, blank()); bump(lines.get(row.line), row); }
      if (row.day) { if (!days.has(row.day)) days.set(row.day, blank()); bump(days.get(row.day), row); }
    },
    result() {
      const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
      const sum = (t) => ({ stops: t.n, onTime: pct(t.onTime, t.n - t.canceled), canceled: pct(t.canceled, t.n), avgDelay: t.n - t.canceled ? Math.round((t.delaySum / (t.n - t.canceled)) * 10) / 10 : null });
      const rank = (m, min, top) => [...m.entries()].filter(([, t]) => t.n >= min).map(([name, t]) => ({ name, ...sum(t) })).sort((a, b) => (a.onTime ?? 100) - (b.onTime ?? 100)).slice(0, top);
      return {
        all: sum(all),
        kinds: Object.fromEntries(Object.entries(kinds).filter(([k]) => k !== 'other').map(([k, t]) => [k, sum(t)])),
        worstStations: rank(stations, 8000, 10),
        worstLines: rank(lines, 500, 10),
        days: [...days.entries()].sort().map(([day, t]) => [day, sum(t).onTime])
      };
    }
  };
}

function toRow(o, c) {
  const t = o[c.time];
  const d = t instanceof Date ? t : t != null ? new Date(typeof t === 'bigint' ? Number(t) : t) : null;
  return {
    delay: Number(o[c.delay] ?? 0),
    canceled: o[c.canceled] === true || o[c.canceled] === 1 || o[c.canceled] === 'true',
    station: o[c.station] ? String(o[c.station]) : '',
    type: o[c.type] ?? '',
    // A bare line number ("1") gets its train type in front ("RE 1").
    line: o[c.line] ? (/^\d+$/.test(String(o[c.line])) ? `${o[c.type] ?? ''} ${o[c.line]}`.trim() : String(o[c.line])) : '',
    day: d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : ''
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  const gh = !!process.env.GITHUB_ACTIONS;
  const note = (kind, title, msg) => { console.log(`${title}: ${msg}`); if (gh) console.log(`::${kind} title=${title}::${msg}`); };
  try {
    const listRes = await fetch(`${HF}/api/datasets/${REPO}/tree/main?recursive=true`, { signal: AbortSignal.timeout(30_000) });
    if (!listRes.ok) throw new Error(`file list: HTTP ${listRes.status}`);
    const paths = (await listRes.json()).map((f) => f.path);
    const pick = pickMonth(paths);
    if (!pick) throw new Error(`no monthly file found among ${paths.length} paths (${paths.slice(0, 5).join(', ')})`);

    let prev = null;
    if (process.env.RAIL_FROM) {
      try { const r = await fetch(process.env.RAIL_FROM, { signal: AbortSignal.timeout(15_000) }); if (r.ok) prev = await r.json(); } catch {}
    }
    if (prev?.month === pick.month && prev.all) {
      writeFileSync(`${out}/rail.json`, JSON.stringify(prev));
      note('notice', 'Rail', `${pick.month} unchanged, reused`);
    } else {
      const t = tally();
      let cols = null;
      for (const path of pick.files) {
        const file = await asyncBufferFromUrl({ url: `${HF}/datasets/${REPO}/resolve/main/${path}` });
        const meta = await parquetMetadataAsync(file);
        const names = parquetSchema(meta).children.map((c) => c.element.name);
        cols ??= pickColumns(names);
        if (!cols.delay || !cols.type) throw new Error(`columns not found in ${names.join(', ')}`);
        const columns = [...new Set(Object.values(cols).filter(Boolean))];
        let start = 0;
        for (const rg of meta.row_groups) {
          const end = start + Number(rg.num_rows);
          const rows = await parquetReadObjects({ file, metadata: meta, columns, rowStart: start, rowEnd: end, compressors });
          for (const o of rows) t.add(toRow(o, cols));
          start = end;
        }
      }
      const result = { at: Date.now(), month: pick.month, source: 'Deutsche Bahn (Timetables API), aufbereitet von piebro', license: 'CC BY 4.0', ...t.result() };
      writeFileSync(`${out}/rail.json`, JSON.stringify(result));
      note('notice', 'Rail', `${pick.month}: ${result.all.stops} stops, ${result.all.onTime} % on time, ${result.all.canceled} % canceled; columns ${JSON.stringify(cols)}; worst ${result.worstStations[0]?.name}`);
    }
  } catch (e) {
    note('warning', 'Rail', e instanceof Error ? e.message : String(e));
  }
}
