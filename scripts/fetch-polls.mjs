// Builds dist/feeds/polls.json from DAWUM (dawum.de), the open database of German election polls.
// License: Open Database License (ODbL); the app credits "Daten von dawum.de" with a link to the license.
import { mkdirSync, writeFileSync } from 'node:fs';

const DAY = 24 * 60 * 60 * 1000;

/** Newest poll per institute for each parliament, and their average. */
export function summarize(db, now = Date.now()) {
  const parties = db.Parties ?? {};
  const institutes = db.Institutes ?? {};
  const byParliament = new Map();
  for (const [id, s] of Object.entries(db.Surveys ?? {})) {
    const pid = String(s.Parliament_ID);
    const list = byParliament.get(pid) ?? [];
    list.push({ id, ...s });
    byParliament.set(pid, list);
  }
  const out = [];
  for (const [pid, all] of byParliament) {
    const p = db.Parliaments?.[pid];
    if (!p) continue;
    all.sort((a, b) => String(b.Date).localeCompare(String(a.Date)));
    const newestPerInstitute = [];
    const seen = new Set();
    for (const s of all) {
      if (seen.has(s.Institute_ID)) continue;
      seen.add(s.Institute_ID);
      newestPerInstitute.push(s);
    }
    const newest = Date.parse(newestPerInstitute[0].Date);
    // The average uses polls from the six weeks before the newest one, so old polls do not drag it.
    const recent = newestPerInstitute.filter((s) => newest - Date.parse(s.Date) <= 42 * DAY);
    const sums = new Map();
    for (const s of recent) for (const [party, v] of Object.entries(s.Results ?? {})) sums.set(party, (sums.get(party) ?? 0) + Number(v));
    const name = (id) => parties[id]?.Shortcut ?? parties[id]?.Name ?? id;
    const average = [...sums.entries()]
      .map(([party, sum]) => ({ party: name(party), value: Math.round((sum / recent.length) * 10) / 10 }))
      .sort((a, b) => (a.party === 'Sonstige') - (b.party === 'Sonstige') || b.value - a.value);
    out.push({
      id: pid,
      name: p.Name ?? p.Shortcut,
      shortcut: p.Shortcut ?? p.Name,
      election: p.Election ?? '',
      polls: recent.length,
      newest: newestPerInstitute[0].Date,
      average,
      surveys: newestPerInstitute.slice(0, 12).map((s) => ({
        institute: institutes[s.Institute_ID]?.Name ?? String(s.Institute_ID),
        date: s.Date,
        persons: s.Surveyed_Persons ? Number(s.Surveyed_Persons) : undefined,
        results: Object.entries(s.Results ?? {}).map(([party, v]) => ({ party: name(party), value: Number(v) })).sort((a, b) => (a.party === 'Sonstige') - (b.party === 'Sonstige') || b.value - a.value)
      }))
    });
  }
  // Bundestag first, then the Länder by name, then the rest (e.g. European Parliament).
  const rank = (x) => (x.id === '0' || /bundestag/i.test(x.name) ? 0 : /europ/i.test(x.name) ? 2 : 1);
  out.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'de'));
  return { at: now, license: 'ODbL', source: 'dawum.de', parliaments: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  try {
    const res = await fetch('https://api.dawum.de/newest_surveys.json', { signal: AbortSignal.timeout(30_000), headers: { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const polls = summarize(await res.json());
    writeFileSync(`${out}/polls.json`, JSON.stringify(polls));
    console.log(`polls: ${polls.parliaments.length} parliaments`);
    if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Polls::${polls.parliaments.map((p) => `${p.shortcut} ${p.polls}`).join(', ')}`);
  } catch (e) {
    console.log(`polls failed: ${e instanceof Error ? e.message : e}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Polls not reachable::${e instanceof Error ? e.message : e}`);
  }
}
