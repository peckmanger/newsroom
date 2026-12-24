// Builds dist/feeds/energy.json from the Energy-Charts API of Fraunhofer ISE (https://api.energy-charts.info).
// The API data is published under CC BY 4.0; the app credits "Energy-Charts, Fraunhofer ISE".
// The API allows few requests per minute, so calls are spaced and slow-moving data is reused for 6 hours.
import { mkdirSync, writeFileSync } from 'node:fs';

const API = 'https://api.energy-charts.info';
const HOUR = 3600;

/** Our groups for the generation mix (names as the API spells them, lower case, matched by prefix). */
export const GROUPS = [
  ['wind', 'Wind', ['wind onshore', 'wind offshore']],
  ['solar', 'Solar', ['solar']],
  ['bio', 'Biomasse', ['biomass']],
  ['hydro', 'Wasser', ['hydro run-of-river', 'hydro water reservoir', 'hydro pumped storage']],
  ['lignite', 'Braunkohle', ['fossil brown coal']],
  ['coal', 'Steinkohle', ['fossil hard coal']],
  ['gas', 'Erdgas', ['fossil gas']],
  ['other', 'Sonstige', ['fossil oil', 'fossil coal-derived gas', 'nuclear', 'others', 'waste', 'geothermal']]
];
const SKIP = /load|share|trading|consumption|import|export/i;

const groupOf = (name) => {
  const n = String(name).toLowerCase();
  if (SKIP.test(n)) return null;
  return GROUPS.find(([, , names]) => names.some((x) => n.startsWith(x)))?.[0] ?? 'other';
};

/** Hourly means per group from the 15-minute public_power series (MW → GW, one decimal). */
export function mix(json) {
  const t = json?.unix_seconds ?? [];
  const types = json?.production_types ?? [];
  if (!t.length || !types.length) throw new Error(`public_power: unexpected shape (${Object.keys(json ?? {}).join(',')})`);
  const hours = [...new Set(t.map((s) => Math.floor(s / HOUR) * HOUR))];
  const idx = new Map(hours.map((h, i) => [h, i]));
  // Sum of each type's hourly mean, per group, in GW.
  const sums = Object.fromEntries(GROUPS.map(([id]) => [id, hours.map(() => null)]));
  const seen = new Set();
  for (const type of types) {
    const g = groupOf(type.name);
    if (!g) continue;
    const cells = hours.map(() => ({ s: 0, n: 0 }));
    (type.data ?? []).forEach((v, i) => {
      if (v == null || !Number.isFinite(v) || t[i] == null) return;
      const c = cells[idx.get(Math.floor(t[i] / HOUR) * HOUR)];
      c.s += Math.max(0, v);
      c.n++;
    });
    if (cells.some((c) => c.n)) seen.add(type.name);
    cells.forEach((c, h) => { if (c.n) sums[g][h] = (sums[g][h] ?? 0) + c.s / c.n; });
  }
  const series = Object.fromEntries(GROUPS.map(([id]) => [id, sums[id].map((v) => (v == null ? null : Math.round(v / 100) / 10))]));
  // Drop trailing hours without any reading yet.
  let last = hours.length - 1;
  while (last >= 0 && GROUPS.every(([id]) => series[id][last] == null)) last--;
  const cut = (a) => a.slice(0, last + 1);
  // Share of consumption (load), can exceed 100 %. The app works out the share of generation from the groups.
  const share = types.find((x) => /renewable share of load/i.test(x.name));
  const shareNow = share ? [...(share.data ?? [])].reverse().find((v) => v != null) ?? null : null;
  return { t: cut(hours), groups: Object.fromEntries(GROUPS.map(([id]) => [id, cut(series[id])])), share: shareNow, types: [...seen] };
}

/** Last 30 days of the daily renewable share of consumption (load) in percent. */
export function renShare(json) {
  const days = json?.days ?? [];
  const data = json?.data ?? [];
  if (!days.length) throw new Error(`ren_share: unexpected shape (${Object.keys(json ?? {}).join(',')})`);
  const iso = (d) => (/^\d{2}\.\d{2}\.\d{4}$/.test(d) ? `${d.slice(6)}-${d.slice(3, 5)}-${d.slice(0, 2)}` : String(d));
  const rows = days.map((d, i) => [iso(d), data[i]]).filter(([, v]) => v != null && Number.isFinite(v));
  return rows.slice(-30).map(([d, v]) => [d, Math.round(v * 10) / 10]);
}

/** Installed solar and wind capacity per year in GW. */
export function installed(json) {
  const time = json?.time ?? [];
  const types = json?.production_types ?? [];
  if (!time.length) throw new Error(`installed_power: unexpected shape (${Object.keys(json ?? {}).join(',')})`);
  const pick = (re) => types.find((x) => re.test(x.name))?.data ?? [];
  const solar = pick(/^solar/i), on = pick(/wind onshore/i), off = pick(/wind offshore/i);
  const rows = time.map((y, i) => ({ year: String(y), solar: solar[i] ?? null, windOn: on[i] ?? null, windOff: off[i] ?? null })).filter((r) => r.solar != null || r.windOn != null);
  return rows.slice(-15).map((r) => ({ ...r, solar: r.solar && Math.round(r.solar * 10) / 10, windOn: r.windOn && Math.round(r.windOn * 10) / 10, windOff: r.windOff && Math.round(r.windOff * 10) / 10 }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;
async function get(path) {
  if (calls++) await sleep(31_000);
  const res = await fetch(API + path, { signal: AbortSignal.timeout(40_000), headers: { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  const gh = !!process.env.GITHUB_ACTIONS;
  const warn = (title, e) => { console.log(`${title}: ${e instanceof Error ? e.message : e}`); if (gh) console.log(`::warning title=${title}::${e instanceof Error ? e.message : e}`); };
  let prev = null;
  if (process.env.ENERGY_FROM) {
    try { const r = await fetch(process.env.ENERGY_FROM, { signal: AbortSignal.timeout(15_000) }); if (r.ok) prev = await r.json(); } catch {}
  }
  const now = Date.now();
  const fresh = prev && now - (prev.slowAt ?? 0) < 6 * HOUR * 1000;
  const result = { at: now, source: 'Energy-Charts, Fraunhofer ISE', license: 'CC BY 4.0', slowAt: fresh ? prev.slowAt : now };
  try { result.mix = mix(await get('/public_power?country=de')); } catch (e) { warn('Energy mix', e); result.mix = prev?.mix; }
  if (fresh) {
    result.renShare = prev.renShare;
    result.installed = prev.installed;
  } else {
    const year = new Date().getUTCFullYear();
    try {
      let rows = renShare(await get(`/ren_share_daily_avg?country=de&year=${year}`));
      if (rows.length < 30) rows = [...renShare(await get(`/ren_share_daily_avg?country=de&year=${year - 1}`)), ...rows].slice(-30);
      result.renShare = rows;
    } catch (e) { warn('Energy renewable share', e); result.renShare = prev?.renShare; }
    try { result.installed = installed(await get('/installed_power?country=de&time_step=yearly')); } catch (e) { warn('Energy installed', e); result.installed = prev?.installed; }
  }
  writeFileSync(`${out}/energy.json`, JSON.stringify(result));
  const m = result.mix;
  const msg = `mix ${m ? `${m.t.length} h, share ${m.share}, types ${m.types.join('/')}` : 'none'}; ren ${result.renShare?.length ?? 0} days; installed ${result.installed?.length ?? 0} years`;
  console.log(`energy: ${msg}`);
  if (gh) console.log(`::notice title=Energy::${msg}`);
}
