// Builds dist/feeds/conflicts.json (the list for the "Konflikte & Kriege" section) and one
// conflict-<id>.json per conflict (events, places, map of control).
//
// - UCDP Candidate Events (Uppsala University, CC BY 4.0): one CSV a month with every known deadly event,
//   about a month late. The files of the last twelve months are kept in .ucdp-cache between runs.
// - The headline archive this run has just written: tells which conflicts are in the news, and finds new
//   ones between states before UCDP has them. Only counts and dates are published, never headlines.
// - Wikipedia's town-by-town maps (CC BY-SA 4.0) for the wars that have one, and its list of ongoing
//   conflicts as a check: the run names larger ones the app does not show.
//
// Names and backgrounds come from src/conflictlist.ts. The news dates are carried over from the list that
// is online (CONFLICTS_FROM), so a conflict stays for five months after the last reports.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { countryById } from '../src/geo.ts';
import { DAY, KEEP_DAYS, KNOWN, isActive, isCovered, isReported, knownById, matchesNews, newPairs } from '../src/conflictlist.ts';
import { open, masterKey } from '../src/crypto.ts';

const CACHE = '.ucdp-cache';
const UA = { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' };
const ISO = JSON.parse(readFileSync(new URL('./data/countries.json', import.meta.url), 'utf8'));
const german = new Intl.DisplayNames(['de'], { type: 'region' });
const byName = new Map(Object.entries(ISO).map(([id, [, name]]) => [name, id]));
export const nameOf = (id) => countryById(id)?.name ?? german.of(id.toUpperCase());

// ---- UCDP ----

/** Rows of a CSV with quoted fields, as objects of the wanted columns. */
export function parseCsv(text, wanted) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift()?.map((h) => h.replace(/^\uFEFF/, '').trim()) ?? [];
  const missing = wanted.filter((w) => !head.includes(w));
  if (missing.length) throw new Error(`UCDP columns missing: ${missing.join(', ')}`);
  const at = wanted.map((w) => head.indexOf(w));
  return rows.filter((r) => r.length >= head.length).map((r) => Object.fromEntries(wanted.map((w, i) => [w, r[at[i]]])));
}

const COLUMNS = ['id', 'type_of_violence', 'side_a', 'side_b', 'country', 'latitude', 'longitude', 'where_prec', 'where_coordinates', 'date_end', 'best'];
/** UCDP adds former names: "Myanmar (Burma)". */
const clean = (s) => s.replace(/\s*\([^)]*\)/g, '').trim();
/** Countries whose governments make up a side: "Government of Israel, Government of United States of America". */
const govsOf = (side) => side.split(/, (?=Government of )/).filter((x) => x.startsWith('Government of ')).map((x) => byName.get(clean(x.slice(14)))).filter(Boolean);
/** UCDP's stand-in for groups it has not identified yet. */
const unknown = (side) => /^XXX\d+/.test(side);

export const eventsOf = (csv) => parseCsv(csv, COLUMNS).map((r) => ({
  id: r.id, type: Number(r.type_of_violence), a: r.side_a, b: r.side_b, country: clean(r.country), lat: Number(r.latitude), lon: Number(r.longitude),
  prec: Number(r.where_prec), place: r.where_coordinates, t: Date.parse(r.date_end.slice(0, 10)), n: Number(r.best) || 0
})).filter((e) => Number.isFinite(e.t) && Number.isFinite(e.lat));

/** The conflict an event belongs to: an id from the list, `auto-xx` for a country or `auto-xx-yy` for two states. */
export function conflictOf(e) {
  const ga = govsOf(e.a), gb = govsOf(e.b);
  const both = (x, y) => (ga.includes(x) && gb.includes(y)) || (ga.includes(y) && gb.includes(x));
  const states = e.type === 1 && ga.length > 0 && gb.length > 0;
  if (e.country === 'Ukraine' || both('ru', 'ua')) return 'ukraine';
  if (states && (ga.includes('ir') || gb.includes('ir'))) return 'iran';
  if (both('us', 'cu')) return 'kuba';
  if (both('in', 'pk')) return 'kaschmir';
  const sides = `${e.a} ${e.b}`;
  if (/\bHezbollah\b/.test(sides) && (ga.includes('il') || gb.includes('il'))) return 'libanon';
  if (e.country === 'Cameroon' && /\bJAS\b|\bIS\b|Boko Haram/.test(sides)) return 'nigeria';
  if (states && ga[0] !== gb[0] && !isCovered(ga[0], gb[0])) return `auto-${[ga[0], gb[0]].sort().join('-')}`;
  const at = (country) => KNOWN.find((k) => k.ucdp?.includes(country));
  // A state fighting a group belongs to that state's war, also across the border.
  const known = (e.type === 1 && !states && ga.length && at(ISO[ga[0]][1])) || at(e.country);
  if (known) return known.identified && unknown(e.a) ? null : known.id;
  // Elsewhere only fighting with a state counts, so crime does not turn into a war.
  const id = byName.get(e.country);
  return e.type === 1 && id ? `auto-${id}` : null;
}

/** Clearer names for some of UCDP's. For Yemen it lists the Houthi in Sanaa as the government. */
const SIDES = {
  Civilians: 'Zivilbevölkerung', 'Government of Yemen (North Yemen)': 'Huthi', 'Forces of the Presidential Leadership Council': 'Anerkannte Regierung', STC: 'Südlicher Übergangsrat (STC)',
  SFA: 'RSF und Verbündete', AFC: 'M23 (AFC)', VDP: 'Wazalendo-Milizen', IS: 'Islamischer Staat', JAS: 'Boko Haram (JAS)', TTP: 'Pakistanische Taliban', BRAS: 'Belutschische Rebellen (BRAS)',
  ULA: 'Arakan Army', PIJ: 'Islamischer Dschihad', 'Al-Shabaab': 'Al-Schabaab', JNIM: 'JNIM (Al-Qaida)', OLA: 'Oromo-Befreiungsarmee', KNU: 'Karen National Union', NUG: 'Gegenregierung (NUG)'
};
/** The two sides in German, or one text where UCDP does not know them yet. */
function pairName({ type, a, b }) {
  if (unknown(a) && (unknown(b) || b === 'Civilians')) return [b === 'Civilians' ? 'Unbekannte Täter' : 'Noch nicht zugeordnet', b === 'Civilians' ? SIDES.Civilians : ''];
  const states = type === 1 && govsOf(a).length > 0 && govsOf(b).length > 0;
  const name = (s) => {
    if (SIDES[s]) return SIDES[s];
    const g = govsOf(s).map(nameOf).join(' und ');
    return g ? (states ? g : `Regierung (${g})`) : unknown(s) ? 'Unbekannte Gruppe' : s;
  };
  return [name(a), name(b)];
}
const sum = (l) => l.reduce((s, x) => s + x, 0);
const isoMonth = (t) => new Date(t).toISOString().slice(0, 7);

/** Figures of one conflict: deaths a month, who fights whom, and where in the last five months. */
export function summarize(events, months, now, fine = false) {
  // Marks closer than this are merged; small areas need finer ones.
  const grid = fine ? 50 : 10;
  const recent = events.filter((e) => now - e.t < KEEP_DAYS * DAY);
  const pairs = new Map(), places = new Map(), cells = new Map();
  for (const e of events) {
    const key = pairName(e).join('|');
    pairs.set(key, (pairs.get(key) ?? 0) + e.n);
  }
  for (const e of recent) {
    // Levels 1 to 3 are places and districts; coarser ones would put a mark in the middle of nowhere.
    if (e.prec > 3) continue;
    const key = `${Math.round(e.lon * grid)},${Math.round(e.lat * grid)}`;
    const c = cells.get(key) ?? [Number(e.lon.toFixed(2)), Number(e.lat.toFixed(2)), 0, 0, 0];
    c[2] += e.n; c[3]++; c[4] = Math.max(c[4], e.t);
    cells.set(key, c);
    if (e.prec <= 2 && e.place) {
      const name = e.place.replace(/ (town|city|village)$/i, '').slice(0, 40);
      const p = places.get(name) ?? { name, at: [Number(e.lon.toFixed(2)), Number(e.lat.toFixed(2))], n: 0 };
      p.n += e.n;
      places.set(name, p);
    }
  }
  return {
    deaths: sum(recent.map((e) => e.n)), events: recent.length,
    months: months.map((m) => sum(events.filter((e) => isoMonth(e.t) === m).map((e) => e.n))),
    lastEvent: events.length ? new Date(Math.max(...events.map((e) => e.t))).toISOString().slice(0, 10) : undefined,
    parties: [...pairs].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => [...k.split('|'), n]),
    places: [...places.values()].filter((p) => p.n > 0).sort((a, b) => b.n - a.n).slice(0, 5),
    points: [...cells.values()].sort((a, b) => b[2] - a[2]).slice(0, 500).map(([x, y, n, k, t]) => [x, y, n, k, new Date(t).toISOString().slice(0, 10)])
  };
}

async function loadUcdp(now) {
  mkdirSync(CACHE, { recursive: true });
  const seen = new Map();
  const files = [];
  const d = new Date(now);
  // Twelve files, starting with the newest one that is out.
  for (let i = 0; i < 16 && files.length < 12; i++) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1 - i;
    const month = new Date(Date.UTC(y, m - 1, 1));
    const name = `GEDEvent_v${String(month.getUTCFullYear()).slice(2)}_0_${month.getUTCMonth() + 1}.csv`;
    let text = existsSync(`${CACHE}/${name}`) ? readFileSync(`${CACHE}/${name}`, 'utf8') : null;
    if (!text) {
      const res = await fetch(`https://ucdp.uu.se/downloads/candidateged/${name}`, { headers: UA, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) { if (files.length || i > 3) console.log(`UCDP ${name}: HTTP ${res.status}`); continue; }
      text = await res.text();
      if (!/^\W*id,/.test(text)) { console.log(`UCDP ${name}: not a CSV file`); continue; }
    }
    const events = eventsOf(text); // throws before a broken file is kept
    writeFileSync(`${CACHE}/${name}`, text);
    files.push(isoMonth(month));
    for (const e of events) if (!seen.has(e.id)) seen.set(e.id, e);
  }
  if (!files.length) throw new Error('no file found');
  return { events: [...seen.values()], months: files.sort() };
}

// ---- Wikipedia ----

const wikiUrl = (title, q) => `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(title)}&${q}`;
async function wikiText(title, q = 'action=raw') {
  const res = await fetch(wikiUrl(title, q), { headers: UA, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Wikipedia ${title}: HTTP ${res.status}`);
  return res.text();
}

/** Towns of a map module: place, size, the group holding it (its number in `parties`, -1 when contested). */
export function townsOf(lua, parties) {
  const out = [];
  for (const m of lua.replace(/^\s*--.*$/gm, '').matchAll(/\{[^{}]*\blat\s*=[^{}]*\}/g)) {
    const get = (k) => m[0].match(new RegExp(`\\b${k}\\s*=\\s*"([^"]*)"`))?.[1]?.trim() ?? '';
    const mark = get('mark').toLowerCase();
    const color = mark.match(/^(?:location dot |dot |map-dot-|map-peak-)([a-z0-9]+)/)?.[1];
    const contested = /^80x80-|^map-ctl2-/.test(mark);
    const party = contested ? -1 : parties.findIndex((p) => p.colors.includes(color));
    const lat = Number(get('lat')), lon = Number(get('long'));
    if ((!contested && party < 0) || !lat || !lon) continue;
    const label = get('label').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').split(/<[^>]*>/).join('').replace(/'''?|[<>]/g, '').trim();
    out.push({ lon, lat, party, size: Number(get('marksize')) || 6, label: /^map-peak/.test(mark) ? '' : label });
  }
  return out;
}

const STEP = 0.2;
/**
 * Shades the surroundings of the towns: each grid cell gets the group that holds the nearest town, if one
 * lies within `reach` km. Desert without towns stays blank. Rows of [south edge, west edge, east edge, group].
 */
export function areasOf(towns, reach = 70) {
  const near = new Map();
  for (const t of towns) {
    const k = Math.cos((t.lat * Math.PI) / 180);
    const dy = reach / 111.3, dx = dy / k;
    for (let i = Math.floor((t.lat - dy) / STEP); i <= (t.lat + dy) / STEP; i++) {
      for (let j = Math.floor((t.lon - dx) / STEP); j <= (t.lon + dx) / STEP; j++) {
        const km = Math.hypot((i + 0.5) * STEP - t.lat, ((j + 0.5) * STEP - t.lon) * k) * 111.3;
        const old = near.get(`${i},${j}`);
        if (km <= reach && (!old || km < old.km)) near.set(`${i},${j}`, { i, j, km, party: t.party });
      }
    }
  }
  const rows = [];
  const r2 = (v) => Number((v * STEP).toFixed(1));
  let run = null;
  for (const c of [...near.values()].sort((a, b) => a.i - b.i || a.j - b.j)) {
    if (run && run.i === c.i && run.to === c.j && run.party === c.party) run.to++;
    else { if (run) rows.push([r2(run.i), r2(run.from), r2(run.to), run.party]); run = { i: c.i, from: c.j, to: c.j + 1, party: c.party }; }
  }
  if (run) rows.push([r2(run.i), r2(run.from), r2(run.to), run.party]);
  return rows;
}

async function controlOf(known, now) {
  const title = `Module:${known.control.module}`;
  const history = await wikiText(title, 'action=history&limit=1&feed=atom');
  const edited = history.match(/<entry>[\s\S]*?<updated>(\d{4}-\d\d-\d\d)/)?.[1];
  if (!edited || now - Date.parse(edited) > KEEP_DAYS * DAY) {
    console.log(`control ${known.id}: last edited ${edited}, too old to show`);
    return undefined;
  }
  const towns = townsOf(await wikiText(title), known.control.parties);
  if (towns.length < 20) throw new Error(`${title}: only ${towns.length} towns`);
  const labelled = towns.filter((t) => t.label).sort((a, b) => b.size - a.size).slice(0, 140);
  return {
    date: edited, step: STEP, parties: known.control.parties.map((p) => p.name), areas: areasOf(towns),
    towns: labelled.map((t) => [Number(t.lon.toFixed(2)), Number(t.lat.toFixed(2)), t.party, t.size, t.label]),
    source: wikiUrl(title, 'action=history'), license: 'CC BY-SA 4.0'
  };
}

/** The larger wars in Wikipedia's list: name and main countries of each row. */
export function wikiWars(text) {
  const part = text.slice(text.indexOf('id="conflicts10000"'), text.indexOf('id="conflicts100"'));
  return part.split(/^\|-/m).map((row) => {
    const link = row.match(/^\*?\s*(?:\| *)?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/m);
    const flags = [...row.matchAll(/\{\{flag(?:country|\+link)?\|([^}|]+)/gi)].map((m) => m[1].trim());
    return link && flags.length ? { name: link[2] ?? link[1], countries: flags } : null;
  }).filter(Boolean);
}

// ---- Putting it together ----

const autoName = (ids) => ids.map(nameOf).join(' und ');

/** A conflict that is not on the list: name and map from its countries. */
function autoEntry(ids, kind, center) {
  const at = center ?? (countryById(ids[0]) && [countryById(ids.at(-1)).lon, countryById(ids.at(-1)).lat]);
  const inGazetteer = ids.every((id) => countryById(id));
  const words = ids.flatMap((id) => [nameOf(id), ISO[id][1]]);
  return {
    name: kind === 'inter' ? autoName(ids) : `Konflikt in ${nameOf(ids[0])}`, short: ids.map(nameOf).join(' / '), kind, at, geo: ids.map((id) => ISO[id]?.[0]).filter(Boolean),
    news: inGazetteer ? { [ids.length > 1 ? 'all' : 'any']: ids, war: true } : { words, war: true }
  };
}

/** The list for the app. `prev` is the list that is online. */
export function buildList({ ucdp, headlines, prev, now }) {
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  const seen = { ...(prev?.seen ?? {}) };
  for (const [id, v] of Object.entries(seen)) if (now - v.last > KEEP_DAYS * DAY) delete seen[id];
  const note = (id, list) => {
    const last = Math.min(now, Math.max(...list.map((h) => h.d)));
    seen[id] = { first: seen[id]?.first ?? Math.min(...list.map((h) => h.d)), last: Math.max(seen[id]?.last ?? 0, last) };
  };
  const texts = headlines.map((h) => ({ h, title: h.t }));
  for (const k of KNOWN) {
    const list = texts.filter((x) => matchesNews({ ...k.news, war: true }, x)).map((x) => x.h);
    if (isReported(list)) note(k.id, list);
  }
  for (const p of newPairs(headlines)) if (!isCovered(p.a, p.b)) {
    const other = `auto-${p.b}-${p.a}`, id = seen[other] ? other : `auto-${p.a}-${p.b}`;
    note(id, [{ d: p.last }]);
  }

  const groups = new Map();
  for (const e of ucdp?.events ?? []) {
    const id = conflictOf(e);
    if (id) groups.set(id, [...(groups.get(id) ?? []), e]);
  }
  // News and UCDP may order two states differently.
  const canon = (id) => [...groups.keys(), ...Object.keys(seen)].find((x) => x.split('-').sort().join() === id.split('-').sort().join()) ?? id;
  const ids = new Set([...KNOWN.map((k) => k.id), ...[...groups.keys(), ...Object.keys(seen)].map(canon)]);
  const list = [], details = {};
  for (const id of ids) {
    const known = knownById(id);
    const events = groups.get(id) ?? [];
    const codes = id.startsWith('auto-') ? id.slice(5).split('-') : [];
    if (!known && !codes.every((c) => ISO[c])) continue;
    const kind = known?.kind ?? (codes.length > 1 ? 'inter' : 'civil');
    const old = prev?.list?.find((x) => x.id === id);
    // Without UCDP today, the last figures stay.
    const s = ucdp ? summarize(events, ucdp.months, now, !!known?.box && known.box[2] - known.box[0] < 4) : { deaths: old?.deaths ?? 0, events: old?.events ?? 0, months: old?.months ?? [], lastEvent: old?.lastEvent };
    const news = seen[id];
    if (!isActive(kind, { deaths: s.deaths, lastNews: news?.last }, now) && (ucdp || prev || !known)) continue;
    const big = [...events].sort((a, b) => b.n - a.n)[0];
    const fresh = !!news && (ucdp || !!old?.fresh) && now - news.first < 45 * DAY && !events.some((e) => now - e.t > 45 * DAY) && (known ? known.since === new Date(news.first).getUTCFullYear() : true);
    list.push({
      id, ...(known ? {} : autoEntry(codes, kind, codes.length < 2 || !countryById(codes.at(-1)) ? big && [big.lon, big.lat] : undefined)),
      deaths: s.deaths, events: s.events, months: s.months, lastEvent: s.lastEvent, lastNews: news ? day(news.last) : undefined, ...(fresh ? { fresh: day(news.first) } : {})
    });
    if (ucdp) details[id] = { parties: s.parties, places: s.places, points: s.points };
  }
  list.sort((a, b) => b.deaths - a.deaths);
  return { out: { at: now, months: ucdp?.months ?? prev?.months ?? [], list, seen, source: 'UCDP Candidate Events Dataset, Uppsala Conflict Data Program, https://ucdp.uu.se', license: 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/' }, details };
}

async function readHeadlines(out) {
  if (existsSync(`${out}/archive.json`)) return JSON.parse(readFileSync(`${out}/archive.json`, 'utf8'));
  const code = (process.env.ACCESS_CODE ?? '').trim();
  if (!code || !existsSync(`${out}/archive.json.enc`)) return [];
  const b = readFileSync(`${out}/archive.json.enc`);
  return JSON.parse(await open(await masterKey(code), 'archive.json', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  mkdirSync(out, { recursive: true });
  const now = Date.now();
  const warn = (title, e) => console.log(`${process.env.GITHUB_ACTIONS ? `::warning title=${title}::` : `${title}: `}${e instanceof Error ? e.message : e}`);
  const online = async (name) => {
    if (!process.env.CONFLICTS_FROM) return null;
    const res = await fetch(`${process.env.CONFLICTS_FROM}/${name}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    return res?.ok ? res.json().catch(() => null) : null;
  };
  const prev = await online('conflicts.json');
  const ucdp = await loadUcdp(now).catch((e) => { warn('UCDP', e); return null; });
  if (ucdp) console.log(`UCDP: ${ucdp.events.length} events, ${ucdp.months[0]} to ${ucdp.months.at(-1)}`);
  const headlines = await readHeadlines(out).catch((e) => { warn('Headlines', e); return []; });
  console.log(`headlines: ${headlines.length}`);
  const { out: data, details } = buildList({ ucdp, headlines, prev, now });
  for (const c of data.list) {
    const known = knownById(c.id);
    const old = !details[c.id] || known?.control ? await online(`conflict-${c.id}.json`) : null;
    const detail = details[c.id] ?? { parties: old?.parties ?? [], places: old?.places ?? [], points: old?.points ?? [] };
    if (known?.control) {
      try { detail.control = await controlOf(known, now); } catch (e) { warn('Map of control', e); detail.control = old?.control; }
      if (detail.control) console.log(`control ${c.id}: ${detail.control.date}, ${detail.control.towns.length} towns, ${detail.control.areas.length} rows`);
    }
    writeFileSync(`${out}/conflict-${c.id}.json`, JSON.stringify(detail));
  }
  writeFileSync(`${out}/conflicts.json`, JSON.stringify(data));
  for (const c of data.list) console.log(`${c.id.padEnd(14)} ${String(c.deaths).padStart(6)} deaths ${String(c.events).padStart(5)} events, news ${c.lastNews ?? '-'}${c.fresh ? ' NEW' : ''}`);
  try {
    const shown = new Set(data.list.flatMap((c) => knownById(c.id)?.geo ?? c.geo));
    const missing = wikiWars(await wikiText('List of ongoing armed conflicts')).filter((w) => !w.countries.some((n) => shown.has(ISO[byName.get(n) ?? '']?.[0])));
    console.log(`${process.env.GITHUB_ACTIONS ? '::notice title=Conflicts::' : ''}${data.list.length} shown. Larger ones on Wikipedia that are not: ${missing.map((w) => w.name).join(', ') || 'none'}`);
  } catch (e) { warn('Wikipedia list', e); }
}
