// Builds dist/feeds/energy.json from the Energy-Charts API of Fraunhofer ISE (https://api.energy-charts.info).
// The API data is published under CC BY 4.0; the app credits "Energy-Charts, Fraunhofer ISE".
// When Energy-Charts fails, the mix comes from SMARD (Bundesnetzagentur, CC BY 4.0, credit "Bundesnetzagentur | SMARD.de").
// The API allows few requests per minute, so calls are spaced and slow-moving data is reused for 6 hours.
//
// What the numbers mean: where the electricity USED in Germany came from, hour by hour.
//   supply      = generation in Germany + net imports
//   consumption = supply - net exports - electricity stored by pumped hydro
// Exports and pumping are taken out of every source alike (nobody can tell which power plant fed which cable), so
// each source has the same share of consumption as of supply. The parts always add up to 100 %, never more.
// "Renewable share of load", the usual headline figure, divides all renewable generation by consumption instead and
// goes above 100 % on windy days although gas and coal plants are still running. It is not used here.
import { mkdirSync, writeFileSync } from 'node:fs';

const API = 'https://api.energy-charts.info';
const HOUR = 3600;
const DAYS = 30;
/** Shape of energy.json; data saved by an earlier shape is not reused. */
export const VERSION = 2;

/** Our groups (names as the API spells them, lower case, matched by prefix). Anything unknown counts as "other". */
export const GROUPS = [
  ['wind', ['wind onshore', 'wind offshore']],
  ['solar', ['solar']],
  ['hydro', ['hydro run-of-river', 'hydro water reservoir']],
  ['bio', ['biomass', 'geothermal']],
  ['gas', ['fossil gas']],
  ['coal', ['fossil hard coal']],
  ['lignite', ['fossil brown coal']],
  ['oil', ['fossil oil', 'fossil coal-derived gas']],
  // Power stored earlier: it came from the grid's mix at that time, so it is not counted as renewable.
  ['storage', ['hydro pumped storage', 'battery']],
  ['other', ['nuclear', 'others', 'waste']],
  ['import', []]
];
const IDS = GROUPS.map(([id]) => id);
const GREEN = ['wind', 'solar', 'hydro', 'bio'];
const FOSSIL = ['gas', 'coal', 'lignite', 'oil'];
const TRADE = /cross.?border/i;
const STORING = /consumption|charging/i;
const SKIP = /load|share/i;

const groupOf = (name) => {
  const n = String(name).toLowerCase();
  return GROUPS.find(([, names]) => names.some((x) => n.startsWith(x)))?.[0] ?? 'other';
};

const berlinDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayOf = (s) => berlinDay.format(new Date(s * 1000));
const r1 = (v) => Math.round(v * 10) / 10;
const sum = (o, ids) => ids.reduce((a, id) => a + o[id], 0);

/**
 * One entry per hour with complete data: GW per origin (adding up to consumption), and what left the pool.
 * An hour in which a source that normally matters has no reading is left out: without it the shares would be wrong.
 */
export function supply(json) {
  const t = json?.unix_seconds ?? [];
  const types = (json?.production_types ?? []).filter((x) => !SKIP.test(x.name));
  if (!t.length || !types.length) throw new Error(`public_power: unexpected shape (${Object.keys(json ?? {}).join(',')})`);
  if (!types.some((x) => TRADE.test(x.name))) throw new Error('public_power: no cross-border trade in the data');
  const hours = [...new Set(t.map((s) => Math.floor(s / HOUR) * HOUR))].sort((a, b) => a - b);
  const idx = new Map(hours.map((h, i) => [h, i]));
  const means = types.map((type) => {
    const cells = hours.map(() => ({ s: 0, n: 0 }));
    (type.data ?? []).forEach((v, i) => {
      if (v == null || !Number.isFinite(v) || t[i] == null) return;
      const c = cells[idx.get(Math.floor(t[i] / HOUR) * HOUR)];
      c.s += v;
      c.n++;
    });
    return cells.map((c) => (c.n ? c.s / c.n / 1000 : null));
  });
  // Usual size of each type at each hour of the day (solar at night is not missed, solar at noon is).
  const usual = means.map((row) => {
    const by = Array.from({ length: 24 }, () => ({ s: 0, n: 0 }));
    row.forEach((v, h) => { if (v != null) { const c = by[(hours[h] / HOUR) % 24]; c.s += Math.abs(v); c.n++; } });
    return by.map((c) => (c.n ? c.s / c.n : null));
  });
  const reports = means.map((row) => row.some((v) => v != null));
  const rows = [];
  hours.forEach((at, h) => {
    const use = Object.fromEntries(IDS.map((id) => [id, 0]));
    let exported = 0, stored = 0;
    for (let k = 0; k < types.length; k++) {
      const { name } = types[k];
      const v = means[k][h];
      if (v == null) {
        // No comparison for this hour of the day: only a type that never reports at all may be missing.
        if (reports[k] && (usual[k][(at / HOUR) % 24] ?? Infinity) > 0.3) return;
        continue;
      }
      if (TRADE.test(name)) { if (v > 0) use.import += v; else exported -= v; }
      else if (STORING.test(name)) stored += Math.abs(v);
      else use[groupOf(name)] += Math.max(0, v);
    }
    const pool = sum(use, IDS);
    const used = pool - exported - stored;
    if (!(used > 0)) return;
    for (const id of IDS) use[id] *= used / pool;
    rows.push({ at, use, used, exported, stored });
  });
  if (!rows.length) throw new Error('public_power: no hour with complete data');
  return rows;
}

/** The latest unbroken run of hours, 24 at most, for the ring and the day chart. */
export function mix(rows) {
  let from = rows.length - 1;
  while (from > 0 && rows.length - from < 24 && rows[from].at - rows[from - 1].at === HOUR) from--;
  const cut = rows.slice(from);
  return {
    t: cut.map((r) => r.at),
    groups: Object.fromEntries(IDS.map((id) => [id, cut.map((r) => Math.round(r.use[id] * 100) / 100)])),
    exported: cut.map((r) => r1(r.exported))
  };
}

const parts = (rows) => {
  const all = rows.reduce((a, r) => a + r.used, 0);
  const pct = (ids) => r1((rows.reduce((a, r) => a + sum(r.use, ids), 0) / all) * 100);
  return [pct(GREEN), pct(FOSSIL)];
};

/** [day, renewable %, fossil %] of the electricity used per German calendar day; the rest is import, storage and other. */
export function days(rows) {
  const by = new Map();
  for (const r of rows) by.set(dayOf(r.at), [...(by.get(dayOf(r.at)) ?? []), r]);
  // Nearly complete days only (a day has 23 hours when the clocks go forward).
  const full = [...by].filter(([, list]) => list.length >= 22).slice(-DAYS);
  return { days: full.map(([d, list]) => [d, ...parts(list)]), total: full.length ? parts(full.flatMap(([, list]) => list)) : null };
}

/** Installed solar and wind capacity per year in GW. */
export function installed(json) {
  const time = json?.time ?? [];
  const types = json?.production_types ?? [];
  if (!time.length) throw new Error(`installed_power: unexpected shape (${Object.keys(json ?? {}).join(',')})`);
  const pick = (re) => types.find((x) => re.test(x.name))?.data ?? [];
  const solar = pick(/^solar/i), on = pick(/wind onshore/i), off = pick(/wind offshore/i);
  const rows = time.map((y, i) => ({ year: String(y), solar: solar[i] ?? null, windOn: on[i] ?? null, windOff: off[i] ?? null })).filter((r) => r.solar != null || r.windOn != null);
  return rows.slice(-15).map((r) => ({ ...r, solar: r.solar && r1(r.solar), windOn: r.windOn && r1(r.windOn), windOff: r.windOff && r1(r.windOff) }));
}

/** Mean distance between consumption worked out here and the published load, in GW: small when signs and types are read correctly. */
export function loadGap(json, rows) {
  const load = json.production_types.find((x) => /^load/i.test(x.name))?.data;
  if (!load) return null;
  const by = new Map();
  json.unix_seconds.forEach((s, i) => { if (load[i] != null) { const h = Math.floor(s / HOUR) * HOUR; by.set(h, [...(by.get(h) ?? []), load[i] / 1000]); } });
  const d = rows.filter((r) => by.has(r.at)).map((r) => Math.abs(r.used - by.get(r.at).reduce((a, b) => a + b, 0) / by.get(r.at).length));
  return d.length ? r1(d.reduce((a, b) => a + b, 0) / d.length) : null;
}

/** SMARD series and the Energy-Charts name each one is read as. */
export const SMARD = [
  [4067, 'Wind onshore'], [1225, 'Wind offshore'], [4068, 'Solar'], [1226, 'Hydro Run-of-River'], [4066, 'Biomass'],
  [1228, 'Geothermal'], // "Sonstige Erneuerbare"
  [4071, 'Fossil gas'], [4069, 'Fossil hard coal'], [1223, 'Fossil brown coal / lignite'],
  [1227, 'Fossil oil'], // "Sonstige Konventionelle": oil, gases from coal and steel, waste; mostly fossil, so counted as such
  [4070, 'Hydro pumped storage'], [4387, 'Hydro pumped storage consumption'], [410, 'Load']
];

/**
 * SMARD's hourly series ({ id: [[ms, MW], ...] }) in the shape of Energy-Charts' public_power.
 * SMARD has no single series for net trade. Its load is defined as generation + net imports - pumping, so trade
 * follows from the rest, for hours in which every series has a value.
 */
export function fromSmard(series) {
  const maps = SMARD.map(([id, name]) => ({ name, by: new Map((series[id] ?? []).filter(([, v]) => v != null)) })).filter((x) => x.by.size);
  const by = (name) => maps.find((x) => x.name === name)?.by;
  if (!by('Load') || !by('Hydro pumped storage consumption')) throw new Error('SMARD: no load or pumping in the data');
  const t = [...new Set(maps.flatMap((x) => [...x.by.keys()]))].sort((a, b) => a - b);
  const trade = t.map((ms) => {
    if (maps.some((x) => !x.by.has(ms))) return null;
    const made = maps.reduce((a, x) => (x.name === 'Load' || STORING.test(x.name) ? a : a + x.by.get(ms)), 0);
    return by('Load').get(ms) + by('Hydro pumped storage consumption').get(ms) - made;
  });
  return {
    unix_seconds: t.map((ms) => ms / 1000),
    production_types: [...maps.map((x) => ({ name: x.name, data: t.map((ms) => x.by.get(ms) ?? null) })), { name: 'Cross border electricity trading', data: trade }]
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;
async function get(path) {
  if (calls++) await sleep(31_000);
  const res = await fetch(API + path, { signal: AbortSignal.timeout(40_000), headers: { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

/** The weekly files of all series since `from` (ms), a few at a time. A missing file means no data for that week yet. */
async function getSmard(from) {
  const base = 'https://www.smard.de/app/chart_data';
  const load = async (path) => {
    const res = await fetch(`${base}/${path}`, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`SMARD ${path}: HTTP ${res.status}`);
    return res.json();
  };
  const weeks = ((await load('410/DE/index_hour.json'))?.timestamps ?? []).filter((w) => w > from - 7 * 24 * HOUR * 1000);
  if (!weeks.length) throw new Error('SMARD: no weeks listed');
  const jobs = SMARD.flatMap(([id]) => weeks.map((w) => [id, w]));
  const series = {};
  const work = async () => {
    for (let job; (job = jobs.shift());) {
      const [id, w] = job;
      const json = await load(`${id}/DE/${id}_DE_hour_${w}.json`);
      (series[id] ??= []).push(...(json?.series ?? []).filter(([ms]) => ms >= from));
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return series;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  const gh = !!process.env.GITHUB_ACTIONS;
  const warn = (title, e) => {
    const msg = e instanceof Error ? `${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message ?? e.cause})` : ''}` : String(e);
    console.log(`${title}: ${msg}`);
    if (gh) console.log(`::warning title=${title}::${msg}`);
  };
  let prev = null;
  if (process.env.ENERGY_FROM) {
    try { const r = await fetch(process.env.ENERGY_FROM, { signal: AbortSignal.timeout(15_000) }); if (r.ok) prev = await r.json(); } catch {}
  }
  const same = prev?.v === VERSION ? prev : null;
  const now = Date.now();
  const fresh = prev?.installed && now - (prev.slowAt ?? 0) < 6 * HOUR * 1000;
  const result = { v: VERSION, at: now, source: 'Energy-Charts, Fraunhofer ISE', license: 'CC BY 4.0', slowAt: fresh ? prev.slowAt : now };
  let gap = null;
  try {
    // A few days more than shown, as single days can be incomplete.
    const json = await get(`/public_power?country=de&start=${dayOf(now / 1000 - (DAYS + 4) * 24 * HOUR)}&end=${dayOf(now / 1000)}`);
    const rows = supply(json);
    gap = loadGap(json, rows);
    if (gap != null && gap > 5) throw new Error(`consumption is ${gap} GW off the published load, not trusted`);
    result.mix = mix(rows);
    Object.assign(result, days(rows), { from: 'energy-charts' });
    console.log(`types: ${json.production_types.map((x) => x.name).join(' / ')}`);
  } catch (e) {
    warn('Energy supply', e);
    try {
      const rows = supply(fromSmard(await getSmard(now - (DAYS + 4) * 24 * HOUR * 1000)));
      Object.assign(result, { mix: mix(rows), from: 'smard' }, days(rows));
    } catch (e2) {
      warn('Energy supply, SMARD', e2);
      Object.assign(result, { mix: same?.mix, days: same?.days, total: same?.total, from: same?.from });
    }
  }
  if (fresh) result.installed = prev.installed;
  else {
    try { result.installed = installed(await get('/installed_power?country=de&time_step=yearly')); } catch (e) { warn('Energy installed', e); result.installed = prev?.installed; }
  }
  writeFileSync(`${out}/energy.json`, JSON.stringify(result));
  const m = result.mix;
  const last = m ? IDS.map((id) => `${id} ${m.groups[id].at(-1)}`).join(', ') : '';
  const msg = `from ${result.from}; mix ${m ? `${m.t.length} h to ${new Date(m.t.at(-1) * 1000).toISOString()} (${last}; exported ${m.exported.at(-1)})` : 'none'}; ${result.days?.length ?? 0} days to ${result.days?.at(-1)?.join(' ')}; total ${result.total}; gap to load ${gap} GW; installed ${result.installed?.length ?? 0} years`;
  console.log(`energy: ${msg}`);
  if (gh) console.log(`::notice title=Energy::${msg}`);
}
