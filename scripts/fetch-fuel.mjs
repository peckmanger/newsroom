// Builds dist/feeds/fuel.json (Tankerkönig, fuel prices).
// Runs only when the free API key is set as the repository secret TANKERKOENIG_KEY.
// Tankerkönig data: CC BY 4.0, from the Markttransparenzstelle für Kraftstoffe (MTS-K).
import { mkdirSync, writeFileSync } from 'node:fs';

/** Mean, min and max of open stations per fuel type, rounded to tenth of a cent. */
export function fuel(stations) {
  const out = {};
  for (const type of ['e5', 'e10', 'diesel']) {
    const v = stations.filter((s) => s.isOpen !== false).map((s) => Number(s[type])).filter((x) => Number.isFinite(x) && x > 0.5 && x < 4);
    if (v.length) out[type] = { mean: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1000) / 1000, min: Math.min(...v), max: Math.max(...v), n: v.length };
  }
  return out;
}

/** Cities sampled for the fuel overview (25 km around each). */
export const CITIES = [
  ['Berlin', 52.52, 13.405], ['Hamburg', 53.551, 9.994], ['München', 48.137, 11.575], ['Köln', 50.938, 6.96], ['Frankfurt', 50.11, 8.682],
  ['Stuttgart', 48.776, 9.183], ['Leipzig', 51.34, 12.375], ['Hannover', 52.375, 9.732], ['Nürnberg', 49.452, 11.077], ['Dresden', 51.05, 13.738]
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  const gh = !!process.env.GITHUB_ACTIONS;
  const note = (kind, title, msg) => { console.log(`${title}: ${msg}`); if (gh) console.log(`::${kind} title=${title}::${msg}`); };
  const UA = { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' };

  if (process.env.TANKERKOENIG_KEY) {
    try {
      const cities = [];
      for (const [name, lat, lng] of CITIES) {
        const url = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=25&sort=dist&type=all&apikey=${encodeURIComponent(process.env.TANKERKOENIG_KEY)}`;
        const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30_000) });
        const json = res.ok ? await res.json() : null;
        if (!json?.ok) { note('warning', 'Fuel prices', `${name}: ${json?.message ?? `HTTP ${res.status}`}`); continue; }
        cities.push({ name, lat, lng, ...fuel(json.stations ?? []) });
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (!cities.length) throw new Error('no city answered');
      writeFileSync(`${out}/fuel.json`, JSON.stringify({ at: Date.now(), source: 'Tankerkönig, MTS-K', license: 'CC BY 4.0', cities }));
      note('notice', 'Fuel prices', cities.map((c) => `${c.name} E10 ${c.e10?.mean ?? '-'}`).join(', '));
    } catch (e) { note('warning', 'Fuel prices', e instanceof Error ? e.message : String(e)); }
  } else console.log('fuel: no TANKERKOENIG_KEY, skipped');
}
