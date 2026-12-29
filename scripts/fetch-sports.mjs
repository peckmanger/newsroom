// Builds dist/feeds/sports.json: handball and basketball fixtures, and the winter sports World Cups.
// Also football and ice hockey, so the tab opens with one file; the app adds running games live.
//
// Sources, all free and without a key:
// - OpenLigaDB: football, ice hockey, national team. ODbL.
// - Wikipedia (English), the season page of each World Cup: calendar and podiums. CC BY-SA 4.0.
// - TheSportsDB (public test key, 30 requests a minute): start times, top-ten lists, HBL and BBL games.
// Both are kept by volunteers, so a result can come late. What a run cannot read is taken from the last one:
// feeds/sports-cache.json (SPORTS_FROM), or scripts/data/sports-seed.json on the very first run.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LEAGUES, leagueOf } from '../src/liga.ts';

const DAY = 86400000;
const AGENT = { 'User-Agent': 'NewsroomReader/1.0 (personal news reader)' };
const SPORTSDB = 'https://www.thesportsdb.com/api/v1/json/123/eventsround.php';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The season a day belongs to, by its first year. Winter seasons start in the autumn. */
export const seasonOf = (now) => new Date(now).getUTCFullYear() - (new Date(now).getUTCMonth() < 6 ? 1 : 0);

// ---- Wikipedia ----

const PAGES = {
  jumping: 'FIS_Ski_Jumping_World_Cup',
  biathlon: 'Biathlon_World_Cup',
  alpine: 'FIS_Alpine_Ski_World_Cup',
  crosscountry: 'FIS_Cross-Country_World_Cup',
  tour: 'Four_Hills_Tournament'
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Wiki markup to plain text. */
export function plain(s) {
  // Again until nothing changes: removing one comment can put together another.
  for (let before = ''; before !== s; ) {
    before = s;
    s = s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '');
  }
  return s
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\{\{(?:nowrap|small|abbr)\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .split('<').map((x, i) => (i ? x.slice(x.indexOf('>') + 1) : x)).join('')
    .replace(/[<>]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The cells of a table as a grid, with row and column spans filled in. */
export function grid(table) {
  const rows = [];
  const open = [];
  for (const part of table.split(/^\|-.*$/m)) {
    const cells = [];
    let head = false;
    let depth = 0;
    for (const line of part.split('\n')) {
      if (depth === 0 && /^[|!](?![}+])/.test(line)) {
        if (line[0] === '!') head = true;
        cells.push(...line.slice(1).split(line[0] === '!' ? /!!|\|\|/ : /\|\|/));
      } else if (cells.length) cells[cells.length - 1] += `\n${line}`;
      depth = Math.max(0, depth + (line.match(/\{\{/g)?.length ?? 0) - (line.match(/\}\}/g)?.length ?? 0));
    }
    if (!cells.length) continue;
    const row = [];
    let c = 0;
    const carry = () => {
      while (open[c]?.left > 0) { row[c] = open[c].text; open[c].left--; c++; }
    };
    for (const cell of cells) {
      carry();
      const m = cell.match(/^([^[\]{}|]*)\|(?!\|)([\s\S]*)$/);
      const attrs = m && /=/.test(m[1]) ? m[1] : '';
      const text = attrs ? m[2] : cell;
      const span = (n) => Number(attrs.match(new RegExp(`${n}\\s*=\\s*"?(\\d+)`))?.[1] ?? 1);
      for (let k = 0; k < span('colspan'); k++) {
        row[c] = text;
        open[c] = { text, left: span('rowspan') - 1 };
        c++;
      }
    }
    carry();
    rows.push({ head, cells: row });
  }
  return rows;
}

const person = (cell) => {
  // Two on the same place stand in one cell.
  const team = cell.match(/\{\{Relay\|\{\{([A-Z]{3})\}\}([^|]*)/);
  if (team) {
    const members = [...cell.matchAll(/\|\s*\d\.\s*(\[\[[^\]]*\]\])/g)].map((m) => plain(m[1]));
    return [{ n: members.join(', '), c: team[1], team: true }];
  }
  return [...cell.matchAll(/\{\{flagicon\|([A-Za-z]{3})[^}]*\}\}((?:(?!\{\{flagicon)[\s\S])*)/g)].map((m) => ({ n: plain(m[2]), c: m[1].toUpperCase() })).filter((p) => p.n);
};

const isoDate = (s) => {
  const m = s.match(/(\d{1,2}) ([A-Z][a-z]+) (\d{4})/);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  return month < 0 ? null : `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
};

/** What kind of race it is: the key matches the two sources, the label is shown. */
export function discipline(sport, text, section = '') {
  const t = text.toLowerCase();
  const km = t.match(/(\d+(?:[.,]\d+)?) ?km/)?.[1]?.replace('.', ',');
  const dist = km ? `${km} km` : '';
  if (sport === 'alpine') {
    const kind = [[/\bdh\b|downhill/, 'dh', 'Abfahrt'], [/\bsg\b|super.?g/, 'sg', 'Super-G'], [/\bgs\b|giant/, 'gs', 'Riesenslalom'], [/\bsl\b|slalom/, 'sl', 'Slalom'], [/team|parallel/, 'team', 'Team-Event']].find(([re]) => re.test(t));
    return kind ? [kind[1], kind[2]] : ['other', text];
  }
  if (sport === 'jumping') {
    const size = t.includes('flying') || /^f\b/.test(t) ? 'Skifliegen' : t.includes('normal') || /^n\b/.test(t) ? 'Normalschanze' : 'Großschanze';
    const s = `${t} ${section.toLowerCase()}`;
    if (/qualif/.test(s)) return ['quali', 'Qualifikation'];
    if (/mixed/.test(s)) return ['mixed', 'Mixed-Team'];
    if (/super team|duo/.test(s)) return ['team', 'Super-Team'];
    if (/team/.test(s)) return ['team', 'Teamspringen'];
    return ['single', size];
  }
  if (sport === 'biathlon') {
    const s = `${t} ${section.toLowerCase()}`;
    if (/single mixed/.test(s)) return ['singlemixed', 'Single-Mixed-Staffel'];
    if (/mixed/.test(s)) return ['mixed', 'Mixed-Staffel'];
    if (/relay/.test(s)) return ['relay', 'Staffel'];
    if (/ind\b|individual/.test(s)) return ['ind', /short/.test(s) ? 'Kurzer Einzelwettkampf' : 'Einzel'];
    if (/spr/.test(s)) return ['sprint', 'Sprint'];
    if (/pur/.test(s)) return ['pursuit', 'Verfolgung'];
    if (/mss|mass/.test(s)) return ['mass', 'Massenstart'];
    return ['other', text];
  }
  const style = /\bc\/f\b/.test(t) ? '' : /\bc\b|classic/.test(t) ? ' klassisch' : /\bf\b|free/.test(t) ? ' Freistil' : '';
  if (/quali/.test(t)) return ['quali', `Sprint-Qualifikation${style}`];
  if (/mixed/.test(t)) return ['relay', 'Mixed-Staffel'];
  if (/relay/.test(t)) return ['relay', 'Staffel'];
  if (/team/.test(section.toLowerCase()) && /sprint/.test(t)) return ['teamsprint', `Teamsprint${style}`];
  if (/team sprint/.test(t)) return ['teamsprint', `Teamsprint${style}`];
  if (/sprint/.test(t)) return ['sprint', `Sprint${style}`];
  if (/skiathlon/.test(t)) return ['skiathlon', `${dist} Skiathlon`.trim()];
  if (/pursuit|pur\b/.test(t)) return ['pursuit', `${dist}${style} Verfolgung`.trim()];
  if (/heat/.test(t)) return ['heat', `${dist}${style} Massenstart in Läufen`.trim()];
  if (/mss|mass/.test(t)) return ['mass', `${dist}${style} Massenstart`.trim()];
  return ['ind', `${dist}${style}`.trim() || text];
}

const PLACES = { 'Garmisch-Pa': 'Garmisch-Partenkirchen', 'Zaō': 'Zao', "Val d'Isere": "Val-d'Isère", 'Antholz-Anterselva': 'Antholz', 'Rasen-Antholz': 'Antholz', 'Val Gardena': 'Gröden', 'Val Gardena/Gröden': 'Gröden', Kuusamo: 'Ruka', 'Nové Město na Moravě': 'Nové Město', 'Oslo Holmenkollen': 'Oslo', Holmenkollen: 'Oslo', Toblach: 'Toblach', Dobbiaco: 'Toblach' };
const placeName = (s) => PLACES[s] ?? s;

/** All races of a World Cup season page: date, place, kind, podium. */
export function parseSeason(sport, text) {
  const out = [];
  let gender = '';
  let section = '';
  for (const part of text.split(/^(?==+[^=].*=+\s*$)/m)) {
    const h = part.match(/^(=+)\s*(.*?)\s*=+\s*$/m);
    if (h) {
      const title = plain(h[2]);
      if (h[1].length === 2) section = title; else if (h[1].length === 3) section = `${section.split(' / ')[0]} / ${title}`;
      if (/^women/i.test(title)) gender = 'w'; else if (/^men/i.test(title)) gender = 'm'; else if (h[1].length === 2) gender = '';
    }
    for (const t of part.split(/^\{\|/m).slice(1)) {
      const table = t.split(/^\|\}/m)[0];
      const rows = grid(table);
      const headRow = rows.find((r) => r.head && r.cells.some((c) => plain(c) === 'Winner'));
      if (!headRow) continue;
      const names = headRow.cells.map(plain);
      const col = (...n) => names.findIndex((x) => n.some((y) => (y instanceof RegExp ? y.test(x) : x === y)));
      const [win, date, place, kind] = [col('Winner'), col('Date'), col(/^(Place|Venue|Location)/), col('Size', 'Type', 'Discipline')];
      if (date < 0 || place < 0) continue;
      let sub = '';
      let was = null;
      for (const r of rows) {
        if (r === headRow) continue;
        if (r.head && new Set(r.cells).size === 1) { sub = plain(r.cells[0]); continue; }
        const day = isoDate(plain(r.cells[date] ?? ''));
        const where = r.cells[place] ?? '';
        const country = where.match(/\{\{flagicon\|([A-Za-z]{3})/)?.[1]?.toUpperCase();
        if (!day || !country) continue;
        const city = plain(where.match(/\[\[[^\]]*\]\]/)?.[0] ?? where);
        const g = /women/i.test(sub) ? 'w' : /mixed/i.test(`${sub} ${section}`) ? 'x' : /\bmen/i.test(sub) ? 'm' : gender;
        const what = kind >= 0 ? plain(r.cells[kind] ?? '') : '';
        const [key, label] = discipline(sport, what, `${section} ${sub}`);
        const podium = [0, 1, 2].map((k) => r.cells[win + k] ?? '');
        const off = /cancel|cnx|postponed/i.test(`${podium[0]} ${what}`);
        const top = off ? [] : podium.flatMap((c, k) => person(c).map((p) => ({ r: k + 1, ...p })));
        const hs = where.match(/HS ?(\d+)/)?.[1];
        const ev = { d: day, g: key === 'mixed' || key === 'singlemixed' || /mixed/i.test(label) ? 'x' : g, k: key, l: label, p: placeName(city), c: country, ...(hs && { hs: Number(hs) }), ...(off && { off: true }), top };
        // A podium cell that spans two rows would give the next race the same winners.
        if (was && was.d === ev.d && was.k === ev.k && was.g === ev.g && JSON.stringify(was.top) === JSON.stringify(ev.top) && ev.top.length) continue;
        out.push(ev);
        was = ev;
      }
    }
  }
  return out;
}

/** Top ten with both jumps of each stop, from the page of the Four Hills Tournament. */
export function parseTour(text) {
  const out = {};
  for (const part of text.split(/^(?====[^=].*===\s*$)/m)) {
    const name = part.match(/^===\s*([^=]*?)\s*===/)?.[1];
    const table = part.split(/^\{\|/m)[1]?.split(/^\|\}/m)[0];
    if (!name || !table) continue;
    const n = (s) => { const v = parseFloat(plain(s ?? '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
    const rows = grid(table).filter((r) => !r.head).map(({ cells: c }) => ({
      r: Number(plain(c[0] ?? '')) || Number((c[0] ?? '').match(/0?(\d)\}\}/)?.[1]) || 0,
      n: plain(c[1] ?? ''),
      c: (`${c[1]} ${c[2]}`.match(/\{\{(?:flag(?:icon|IOC(?:athlete)?|u|)?\|)?([A-Z]{3})\b/) ?? [])[1] ?? '',
      j: [n(c[3]), n(c[5])],
      v: n(c[7])
    })).filter((r) => r.n && r.r);
    if (rows.length) out[name] = rows;
  }
  return out;
}

// ---- TheSportsDB ----

const ROUNDS = { hbl: ['4533', 34], bbl: ['4441', 34], biathlon: ['5342', 12], jumping: ['5724', 26], alpine: ['5625', 40], crosscountry: ['5722', 14] };

/** The volunteers write results in many forms; every line or clause that starts with a rank counts. */
export function parseResult(text) {
  const rows = [];
  if (!text) return rows;
  const body = text.replace(/\r/g, '').split(/\n(?:Source|\()/)[0];
  const parts = body.includes('\n') ? body.split('\n') : body.replace(/^.*?(?=\b1\. )/s, '').split(/[;,]\s*(?=\d{1,2}\. )/);
  for (const raw of parts) {
    const line = raw.replace(/\s*\/(?=\S)/g, ' /').trim();
    let m = line.match(/^(?:T-?)?(\d{1,2})\.?\s+\/(.+?)\s+\/([A-Z]{3})\s*(.*)$/);
    if (!m) m = line.match(/^(?:T-?)?(\d{1,2})[.)]?\s+(.+?)\s+\(([A-Z]{3})\)\s*[-–:]?\s*(.*)$/);
    if (!m || Number(m[1]) > 10) continue;
    const rest = m[4].replace(/\s*\/\s*/g, ' ').replace(/\bpts?\b\.?/g, '').trim();
    const shots = rest.match(/\((\d(?:\+\d)+)\)/)?.[1];
    const gap = rest.match(/\+[\d:.]+\d/)?.[0];
    const value = rest.match(/^[\d:.]*\d/)?.[0];
    // "HUETTER Cornelia" to "Cornelia Huetter"
    const caps = m[2].match(/^([A-ZÄÖÜ' -]{3,}) ([A-Z][a-z].*)$/);
    const name = caps ? `${caps[2]} ${caps[1].toLowerCase().replace(/(^|[ '-])\p{L}/gu, (c) => c.toUpperCase())}` : m[2];
    rows.push({ r: Number(m[1]), n: name.trim(), c: m[3], ...(value && { v: value }), ...(gap && { gap }), ...(shots && { s: shots }) });
  }
  return rows.length && rows[0].r === 1 ? rows : [];
}

/** German short forms for names TheSportsDB writes in full or in English. */
const CLUBS = { 'Handball Sport Verein Hamburg': 'HSV Hamburg', 'TPSG Frisch Auf Göppingen': 'Frisch Auf Göppingen', 'Bayern München Basketball': 'FC Bayern München', 'Skyliners Frankfurt': 'Skyliners Frankfurt', Bonn: 'Telekom Baskets Bonn', Ulm: 'Ratiopharm Ulm', Ludwigsburg: 'MHP Riesen Ludwigsburg', Braunschweig: 'Löwen Braunschweig' };
const SHORT = {
  'Handball Sport Verein Hamburg': 'Hamburg', 'TPSG Frisch Auf Göppingen': 'Göppingen', 'Rhein-Neckar Löwen': 'RN Löwen', 'HSG Wetzlar': 'Wetzlar', 'TBV Lemgo': 'Lemgo', 'SG BBM Bietigheim': 'Bietigheim', 'TVB 1898 Stuttgart': 'Stuttgart', 'VfL Gummersbach': 'Gummersbach', 'ThSV Eisenach': 'Eisenach', 'HC Erlangen': 'Erlangen', 'HBW Balingen-Weilstetten': 'Balingen', 'SC Magdeburg': 'Magdeburg', 'MT Melsungen': 'Melsungen', 'TSV Hannover-Burgdorf': 'Hannover', 'THW Kiel': 'Kiel', 'Füchse Berlin': 'Berlin', 'SG Flensburg-Handewitt': 'Flensburg',
  'ALBA Berlin': 'Berlin', 'Niners Chemnitz': 'Chemnitz', 'Gladiators Trier': 'Trier', 'Rostock Seawolves': 'Rostock', 'Phoenix Hagen': 'Hagen', 'Hamburg Towers': 'Hamburg', 'Baskets Oldenburg': 'Oldenburg', 'Mitteldeutscher BC': 'Weißenfels', 'Bayern München Basketball': 'Bayern', 'Bamberg Baskets': 'Bamberg', 'Science City Jena': 'Jena', 'Rasta Vechta': 'Vechta', 'Skyliners Frankfurt': 'Frankfurt', 's.Oliver Würzburg': 'Würzburg', Braunschweig: 'Braunschweig', Bonn: 'Bonn', Ulm: 'Ulm', Ludwigsburg: 'Ludwigsburg'
};

const slim = (e) => ({
  id: e.idEvent, n: e.strEvent, d: e.dateEvent, t: e.strTime && !e.strTime.startsWith('00:00') ? e.strTime.slice(0, 5) : null,
  st: e.strStatus || '', hs: e.intHomeScore == null || e.intHomeScore === '' ? null : Number(e.intHomeScore), as: e.intAwayScore == null || e.intAwayScore === '' ? null : Number(e.intAwayScore),
  h: e.strHomeTeam || '', a: e.strAwayTeam || '', p: e.strCity || e.strVenue || '', res: e.strResult && /^\s*\S/.test(e.strResult) && !/Quarters:|First Half:/.test(e.strResult) ? e.strResult.slice(0, 900) : ''
});

/** How much a round needs reading again; 0 means not now. */
export function urgency(round, now) {
  if (!round) return 5;
  const age = now - round.at;
  const days = round.ev.map((e) => Date.parse(`${e.d}T12:00:00Z`));
  const open = round.ev.some((e, i) => days[i] < now + DAY / 2 && days[i] > now - 5 * DAY && !/CANC/.test(e.st) && (e.hs == null && !e.res));
  if (open && age > 25 * 60000) return 4;
  if (days.some((d) => Math.abs(d - now) < 12 * DAY) && age > DAY / 2) return 3;
  if (days.some((d) => d > now) && age > 5 * DAY) return 2;
  return !round.ev.length && age > 20 * DAY ? 1 : 0;
}

/** Joins the podiums (Wikipedia) with start times and top tens (TheSportsDB). */
export function mergeWinter(sport, wiki, rounds) {
  const db = Object.values(rounds ?? {}).flatMap((r) => r.ev).map((e) => {
    const g = /mixed/i.test(e.n) ? 'x' : /^women/i.test(e.n) ? 'w' : 'm';
    const [k, l] = discipline(sport, e.n);
    return { e, g, k, l };
  });
  const used = new Set();
  const take = (d, g, k) => {
    const hit = db.find((x) => !used.has(x) && x.e.d === d && x.g === g && x.k === k);
    if (hit) used.add(hit);
    return hit;
  };
  const same = (a, b) => a.normalize('NFD').replace(/[^a-z]/gi, '').slice(-4).toLowerCase() === b.normalize('NFD').replace(/[^a-z]/gi, '').slice(-4).toLowerCase();
  const races = wiki.map((x) => {
    const w = { ...x, p: placeName(x.p) };
    const hit = take(w.d, w.g, w.k);
    if (!hit) return w;
    const top = parseResult(hit.e.res);
    const time = hit.e.t && { t: hit.e.t };
    const off = !w.top.length && /CANC/.test(hit.e.st) && { off: true };
    // The longer list counts, unless the two name different winners: then only the podium with its sources.
    if (top.length > w.top.length && (!w.top.length || w.top[0].c === top[0].c)) {
      return { ...w, ...time, ...off, top: top.map((r) => { const p = w.top.find((x) => x.r === r.r && x.c === r.c && same(x.n, r.n)); return p ? { ...r, n: p.n } : r; }) };
    }
    return { ...w, ...time, ...off };
  });
  // Qualifications are only listed at TheSportsDB before they take place.
  for (const x of db) {
    if (used.has(x) || x.k !== 'quali') continue;
    const host = races.find((r) => r.p === placeName(x.e.p) && Math.abs(Date.parse(r.d) - Date.parse(x.e.d)) < 3 * DAY);
    races.push({ d: x.e.d, g: x.g, k: x.k, l: x.l, p: placeName(x.e.p), c: host?.c ?? '', ...(host?.hs && { hs: host.hs }), ...(x.e.t && { t: x.e.t }), ...(/CANC/.test(x.e.st) && { off: true }), top: parseResult(x.e.res) });
  }
  return races.sort((a, b) => (a.d + (a.t ?? '99')).localeCompare(b.d + (b.t ?? '99')));
}

/** HBL and BBL in the same form as the leagues of OpenLigaDB; the team name is its id. */
export function clubLeague(rounds) {
  const out = { teams: {}, rounds: {}, games: [] };
  for (const [r, round] of Object.entries(rounds ?? {})) {
    for (const e of round.ev) {
      if (!e.h || !e.a) continue;
      out.rounds[r] = `${r}. Spieltag`;
      for (const n of [e.h, e.a]) out.teams[n] = { n: CLUBS[n] ?? n, s: SHORT[n] ?? CLUBS[n] ?? n };
      const done = /^(FT|AOT|AET|AP)$/.test(e.st) && e.hs != null && e.as != null;
      out.games.push({ id: e.id, r: Number(r), t: `${e.d}T${e.t ?? '00:00'}:00Z`, h: e.h, a: e.a, ...(e.hs != null && e.as != null && { s: [e.hs, e.as] }), ...(done && { done }), ...(/AOT|AET/.test(e.st) && { x: 'V' }), ...(/CANC|PST|POST/.test(e.st) && { off: true }) });
    }
  }
  out.games.sort((a, b) => a.t.localeCompare(b.t));
  return out;
}

async function json(url) {
  const res = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist/feeds';
  const limit = Number(process.env.SPORTS_REQUESTS ?? 18); // under a minute, below the allowed 30 a minute
  mkdirSync(out, { recursive: true });
  const now = Date.now();
  const year = seasonOf(now);
  const warn = (m) => console.log(process.env.GITHUB_ACTIONS ? `::warning title=Sports data::${m}` : `WARN ${m}`);

  let cache = null;
  if (process.env.SPORTS_FROM) cache = await json(process.env.SPORTS_FROM).catch(() => null);
  if (cache?.season !== year) {
    const seed = JSON.parse(readFileSync(new URL('./data/sports-seed.json', import.meta.url), 'utf8'));
    cache = seed.season === year ? seed : { season: year, rounds: {}, wiki: {}, liga: {} };
  }

  // TheSportsDB: the most urgent rounds first, two seconds apart.
  const todo = Object.entries(ROUNDS).flatMap(([l, [id, n]]) => Array.from({ length: n }, (_, i) => ({ l, id, r: i + 1, u: urgency(cache.rounds[l]?.[i + 1], now) })));
  let failed = 0;
  let read = 0;
  for (const t of todo.filter((x) => x.u).sort((a, b) => b.u - a.u).slice(0, limit)) {
    try {
      const data = await json(`${SPORTSDB}?id=${t.id}&r=${t.r}&s=${year}-${year + 1}`);
      const ev = (Array.isArray(data.events) ? data.events : []).map(slim);
      const had = cache.rounds[t.l]?.[t.r]?.ev.length ?? 0;
      // An empty answer never wipes a round that had games.
      if (ev.length || !had) (cache.rounds[t.l] ??= {})[t.r] = { at: now, ev };
      read++;
    } catch (e) {
      failed++;
      console.log(`round ${t.l} ${t.r}: ${e.message}`);
      if (failed > 2 && !process.env.SPORTS_REQUESTS) break;
      if (/429/.test(e.message)) await sleep(30_000);
    }
    await sleep(2500);
  }
  if (failed) warn(`TheSportsDB: ${failed} of ${read + failed} requests failed`);

  // OpenLigaDB: whole seasons, two at a time.
  cache.liga ??= {};
  const wanted = LEAGUES.filter((l) => l.api);
  await Promise.all([0, 1].map(async (k) => {
    for (const l of wanted.filter((_, i) => i % 2 === k)) {
      try {
        const matches = await json(`https://api.openligadb.de/getmatchdata/${l.api}/${year}`);
        if (matches.length) cache.liga[l.id] = leagueOf(matches, now);
      } catch (e) {
        warn(`OpenLigaDB ${l.id}: ${e.message}`);
      }
    }
  }));

  // Wikipedia: five pages an hour, one after the other.
  for (const [k, page] of Object.entries(PAGES)) {
    const title = `${year}–${String(year + 1).slice(2)}_${page}`;
    try {
      const res = await fetch(`https://en.wikipedia.org/w/index.php?action=raw&title=${encodeURIComponent(title)}`, { headers: AGENT, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = k === 'tour' ? parseTour(text) : parseSeason(k, text);
      if (k !== 'tour' && parsed.length < 10 && cache.wiki[k]?.length) throw new Error(`only ${parsed.length} races found`);
      cache.wiki[k] = parsed;
    } catch (e) {
      warn(`Wikipedia ${title}: ${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ''}`);
    }
    await sleep(3000);
  }

  const winter = Object.fromEntries(['biathlon', 'jumping', 'alpine', 'crosscountry'].map((s) => [s, mergeWinter(s, cache.wiki[s] ?? [], cache.rounds[s])]));
  const data = { at: now, season: year, leagues: { ...cache.liga, hbl: clubLeague(cache.rounds.hbl), bbl: clubLeague(cache.rounds.bbl) }, winter, tour: cache.wiki.tour ?? {} };
  writeFileSync(`${out}/sports.json`, JSON.stringify(data));
  // The games of OpenLigaDB are kept once, in sports.json's own form, for a run that cannot reach it.
  writeFileSync(`${out}/sports-cache.json`, JSON.stringify(cache));
  const count = (l) => `${l.length} (${l.filter((g) => g.done || g.top?.length).length} with result)`;
  console.log(`sports: ${read} rounds read; ${Object.entries(data.leagues).map(([k, v]) => `${k} ${count(v.games)}`).join(', ')}, ${Object.entries(winter).map(([k, v]) => `${k} ${count(v)}`).join(', ')}`);
}
