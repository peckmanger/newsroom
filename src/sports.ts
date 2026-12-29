import { useEffect, useMemo, useState } from 'preact/hooks';
import { wordMatcher } from './filter';
import { gameOf, isLive, leagueById, LEAGUES, type ApiMatch, type Game, type League } from './liga.ts';
import { SPORT_FEEDS, type SportId } from './sportfeeds.ts';
import type { Article } from './types';

export type { SportId };

export interface Placing { r: number; n: string; c: string; v?: string; gap?: string; s?: string; team?: boolean }
/** One race or competition of a World Cup. */
export interface Race { d: string; t?: string; g: 'm' | 'w' | 'x' | ''; k: string; l: string; p: string; c: string; hs?: number; off?: boolean; top: Placing[] }
export interface Jump { r: number; n: string; c: string; j: (number | null)[]; v: number | null }
export type Winter = 'biathlon' | 'jumping' | 'alpine' | 'crosscountry';
/** feeds/sports.json, built by scripts/fetch-sports.mjs. */
export interface SportsData { at: number; season: number; leagues: Record<string, League>; winter: Record<Winter, Race[]>; tour: Record<string, Jump[]> }

export interface Favorite { k: 'team' | 'league' | 'nation'; id: string }
export const sameFav = (a: Favorite, b: Favorite) => a.k === b.k && a.id === b.id;

export interface SportInfo { id: SportId; name: string; color: string; to: string; winter?: Winter; words: string[] }
export const SPORTS: SportInfo[] = [
  { id: 'football', name: 'Fußball', color: '#15803d', to: '#65a30d', words: ['fußball', 'fussball', 'bundesliga', 'dfb', 'champions league', 'europa league', 'conference league', 'premier league', 'football', 'soccer', 'fifa', 'uefa', 'torwart', 'stürmer', 'nationalelf'] },
  { id: 'jumping', name: 'Skispringen', color: '#0e7490', to: '#38bdf8', winter: 'jumping', words: ['skispring', 'vierschanzentournee', 'skiflug', 'skifliegen', 'schanze', 'ski jump'] },
  { id: 'biathlon', name: 'Biathlon', color: '#1d4ed8', to: '#60a5fa', winter: 'biathlon', words: ['biathlon', 'biathlet'] },
  { id: 'hockey', name: 'Eishockey', color: '#4338ca', to: '#818cf8', words: ['eishockey', 'ice hockey', 'nhl', 'penny del', 'stanley cup'] },
  { id: 'handball', name: 'Handball', color: '#b45309', to: '#f59e0b', words: ['handball', 'dhb'] },
  { id: 'basketball', name: 'Basketball', color: '#c2410c', to: '#fb923c', words: ['basketball', 'nba', 'bbl', 'dirk nowitzki', 'wagner-brüder'] },
  { id: 'alpine', name: 'Ski alpin', color: '#0369a1', to: '#22d3ee', winter: 'alpine', words: ['ski alpin', 'slalom', 'abfahrt', 'super-g', 'riesenslalom', 'alpine ski', 'streif', 'downhill'] },
  { id: 'crosscountry', name: 'Langlauf', color: '#0f766e', to: '#2dd4bf', winter: 'crosscountry', words: ['langlauf', 'langläufer', 'tour de ski', 'skiathlon', 'cross-country ski'] }
];
export const sportById = (id: string) => SPORTS.find((s) => s.id === id)!;

const HOUR = 3600000;
const DAY = 24 * HOUR;
export const isoDay = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---- Events that only show while they run ----

export interface SpecialEvent { id: string; name: string; kicker: string; from: string; to: string; sport?: SportId; words: string[]; color: string; end: string }
export const EVENTS: SpecialEvent[] = [
  { id: 'tour', name: 'Vierschanzentournee', kicker: 'Oberstdorf bis Bischofshofen', from: '2026-12-28', to: '2027-01-06', sport: 'jumping', words: ['vierschanzentournee', 'tournee', 'skispring'], color: '#0b3a5e', end: '#0e7490' },
  { id: 'alpine-wm', name: 'Ski-WM', kicker: 'Crans-Montana 2027', from: '2027-02-01', to: '2027-02-14', sport: 'alpine', words: ['ski-wm', 'ski alpin', 'crans-montana'], color: '#0c4a6e', end: '#0284c7' },
  { id: 'biathlon-wm', name: 'Biathlon-WM', kicker: 'Otepää 2027', from: '2027-02-08', to: '2027-02-21', sport: 'biathlon', words: ['biathlon'], color: '#1e3a8a', end: '#2563eb' },
  { id: 'nordic-wm', name: 'Nordische Ski-WM', kicker: 'Falun 2027', from: '2027-02-22', to: '2027-03-07', sport: 'crosscountry', words: ['falun', 'nordische', 'langlauf', 'skispring'], color: '#134e4a', end: '#0f766e' },
  { id: 'wwc', name: 'Frauen-WM', kicker: 'Fußball in Brasilien 2027', from: '2027-06-24', to: '2027-07-25', sport: 'football', words: ['frauen-wm', 'wm 2027', 'dfb-frauen', "women's world cup"], color: '#14532d', end: '#ca8a04' },
  { id: 'euro', name: 'EM 2028', kicker: 'Fußball in Großbritannien und Irland', from: '2028-06-09', to: '2028-07-09', sport: 'football', words: ['em 2028', 'fußball-em', 'euro 2028'], color: '#14532d', end: '#1d4ed8' },
  { id: 'olympia', name: 'Olympia 2028', kicker: 'Sommerspiele in Los Angeles', from: '2028-07-14', to: '2028-07-30', words: ['olympia', 'olympisch', 'olympic', 'los angeles'], color: '#7c2d12', end: '#db2777' }
];
export const runningEvents = (now = Date.now()) => EVENTS.filter((e) => isoDay(now) >= e.from && isoDay(now) <= e.to);

/** The tournament's fixed programme (German time). TheSportsDB has no times for ski jumping. */
export const TOUR = [
  { id: 'oberstdorf', name: 'Oberstdorf', page: 'Oberstdorf', day: '2026-12-29', quali: '2026-12-28T17:45', start: '2026-12-29T16:30', women: '2026-12-28T15:15' },
  { id: 'garmisch', name: 'Garmisch-Partenkirchen', page: 'Garmisch-Partenkirchen', day: '2027-01-01', quali: '2026-12-31T16:30', start: '2027-01-01T16:30', women: '2026-12-31T14:00' },
  { id: 'innsbruck', name: 'Innsbruck', page: 'Innsbruck', day: '2027-01-03', quali: '2027-01-02T17:45', start: '2027-01-03T16:30', women: '2027-01-02T15:30' },
  { id: 'bischofshofen', name: 'Bischofshofen', page: 'Bischofshofen', day: '2027-01-06', quali: '2027-01-05T16:40', start: '2027-01-06T16:30', women: '2027-01-05T14:15' }
] as const;

/** German time to a timestamp. All dates of the tournament are in winter time. */
const berlin = (s: string) => Date.parse(`${s}:00+01:00`);
/** Start of a race, or null when only the day is known. */
export function startOf(r: Race, sport: Winter): number | null {
  if (sport === 'jumping') {
    const stop = TOUR.find((t) => t.name === r.p && Math.abs(Date.parse(t.day) - Date.parse(r.d)) < 3 * DAY);
    if (stop && r.g === 'm') return berlin(r.k === 'quali' ? stop.quali : stop.start);
    if (stop && r.g === 'w' && r.k === 'single') return berlin(stop.women);
  }
  return r.t ? Date.parse(`${r.d}T${r.t}:00Z`) : null;
}

// ---- Order of the sports by season ----

/** Weight per month, January first. Outside its season a sport moves down. */
const SEASON: Record<SportId, number[]> = {
  football: [9, 10, 10, 10, 10, 7, 7, 9, 10, 10, 10, 9],
  jumping: [9, 7, 7, 1, 0, 0, 0, 0, 0, 1, 5, 8],
  biathlon: [9, 9, 8, 1, 0, 0, 0, 0, 0, 1, 6, 9],
  alpine: [8, 8, 6, 0, 0, 0, 0, 0, 0, 4, 6, 7],
  crosscountry: [6, 6, 5, 0, 0, 0, 0, 0, 0, 0, 5, 6],
  hockey: [6, 6, 7, 8, 5, 1, 1, 2, 6, 6, 6, 6],
  handball: [5, 6, 6, 6, 7, 5, 1, 3, 6, 6, 6, 6],
  basketball: [5, 5, 5, 6, 7, 6, 2, 3, 5, 5, 5, 5]
};

/** Sports by how much they matter now: season, what is on in these days, and the person's favourites. */
export function rankSports(data: SportsData | null | undefined, favorites: Favorite[], now = Date.now()): { sport: SportInfo; score: number; off: boolean }[] {
  const month = new Date(now).getMonth();
  return SPORTS.map((sport) => {
    let score = SEASON[sport.id][month];
    const off = score < 2;
    if (runningEvents(now).some((e) => e.sport === sport.id)) score += 6;
    if (data) {
      const times = sport.winter
        ? (data.winter[sport.winter] ?? []).filter((r) => !r.off).map((r) => Date.parse(`${r.d}T14:00:00Z`))
        : LEAGUES.filter((l) => l.sport === sport.id).flatMap((l) => data.leagues[l.id]?.games.map((g) => Date.parse(g.t)) ?? []);
      if (times.some((t) => isoDay(t) === isoDay(now))) score += 2.5;
      else if (times.some((t) => Math.abs(t - now) < 3 * DAY)) score += 1.5;
      else if (!times.some((t) => Math.abs(t - now) < 10 * DAY)) score -= 1.5;
      if (favorites.some((f) => (f.k === 'league' && leagueById(f.id)?.sport === sport.id) || (f.k === 'team' && LEAGUES.some((l) => l.sport === sport.id && data.leagues[l.id]?.teams[f.id])))) score += 2;
    }
    return { sport, score, off };
  }).sort((a, b) => b.score - a.score);
}

// ---- Loading, and live scores ----

const url = () => `${import.meta.env.BASE_URL}feeds/sports.json`;
let cache: { at: number; data: Promise<SportsData | null> } | null = null;
function loadSports() {
  if (!cache || Date.now() - cache.at > 10 * 60000) {
    const old = cache?.data;
    const data: Promise<SportsData | null> = fetch(url()).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<SportsData>; }).catch(() => { cache = null; return old ?? null; });
    cache = { at: Date.now(), data };
  }
  return cache.data;
}

const API = 'https://api.openligadb.de';
export async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout?.(12_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Rounds with a game that should have started by now but has no final score in our copy. */
export function openRounds(data: SportsData, now = Date.now()): { league: string; api: string; round: number }[] {
  const out = new Map<string, { league: string; api: string; round: number }>();
  for (const l of LEAGUES) {
    if (!l.api) continue;
    for (const g of data.leagues[l.id]?.games ?? []) {
      const since = now - Date.parse(g.t);
      if (!g.done && since > -5 * 60000 && since < 2 * DAY) out.set(`${l.id}/${g.r}`, { league: l.id, api: l.api, round: g.r });
    }
  }
  return [...out.values()].slice(0, 8);
}

/** Sports data with running games refreshed every minute while the page is visible. */
export function useSports(active: boolean): { data: SportsData | null | undefined; checked: number } {
  const [base, setBase] = useState<SportsData | null | undefined>(undefined);
  const [live, setLive] = useState<Record<string, Game>>({});
  const [checked, setChecked] = useState(0);
  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') {
        const d = await loadSports();
        if (stop) return;
        setBase((old) => d ?? old ?? null);
        const rounds = d ? openRounds(d) : [];
        if (rounds.length && navigator.onLine) {
          const got = await Promise.all(rounds.map((r) => api<ApiMatch[]>(`getmatchdata/${r.api}/${d!.season}/${r.round}`).catch(() => [])));
          if (stop) return;
          const games = got.flat().map((m) => gameOf(m));
          if (games.length) { setLive((l) => ({ ...l, ...Object.fromEntries(games.map((g) => [g.id, g])) })); setChecked(Date.now()); }
        }
      }
      if (!stop) timer = setTimeout(run, 60000);
    };
    run();
    const onVisible = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onVisible);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [active]);
  const data = useMemo(() => {
    if (!base || !Object.keys(live).length) return base;
    const leagues = Object.fromEntries(Object.entries(base.leagues).map(([id, l]) => [id, l.games.some((g) => live[g.id]) ? { ...l, games: l.games.map((g) => live[g.id] ?? g) } : l]));
    return { ...base, leagues };
  }, [base, live]);
  return { data, checked };
}

/** Everything on a calendar day: games and races, running ones first. */
export type Fixture = { kind: 'game'; league: string; game: Game; at: number } | { kind: 'race'; sport: Winter; race: Race; at: number };
export function fixturesOn(data: SportsData, day: string, now = Date.now()): Fixture[] {
  const out: Fixture[] = [];
  for (const l of LEAGUES) for (const game of data.leagues[l.id]?.games ?? []) { const at = Date.parse(game.t); if (isoDay(at) === day) out.push({ kind: 'game', league: l.id, game, at }); }
  for (const s of SPORTS) if (s.winter) for (const race of data.winter[s.winter] ?? []) if (race.d === day) out.push({ kind: 'race', sport: s.winter, race, at: startOf(race, s.winter) ?? Date.parse(`${race.d}T12:00:00`) });
  const live = (f: Fixture) => f.kind === 'game' && isLive(f.game, now);
  return out.sort((a, b) => Number(live(b)) - Number(live(a)) || a.at - b.at);
}

// ---- News ----

const matchers = new Map(SPORTS.map((s) => [s.id, wordMatcher(s.words)!]));
const feedSport = new Map(SPORT_FEEDS.map((f) => [f.id, f.sport]));
export function sportOf(a: Article): SportId | null {
  const known = feedSport.get(a.sourceId);
  if (known) return known;
  const text = `${a.topline ?? ''} ${a.title} ${a.categories?.join(' ') ?? ''}`;
  return SPORTS.find((s) => matchers.get(s.id)!.test(text))?.id ?? SPORTS.find((s) => matchers.get(s.id)!.test(a.summary ?? ''))?.id ?? null;
}

const GERMAN_FEEDS = new Set(['sport-bundesliga', 'sport-bundesliga2', 'sport-nationalelf']);
const germanRe = wordMatcher([
  'deutsch', 'german', 'dfb', 'dhb', 'dsv', 'dbb', 'deb-', 'bundesliga', 'nagelsmann', 'nationalelf', 'bayern', 'dortmund', 'bvb', 'leverkusen', 'leipzig', 'frankfurt', 'stuttgart', 'gladbach', 'schalke', 'hsv', 'hamburg', 'werder', 'bremen', 'freiburg', 'hoffenheim', 'mainz', 'augsburg', 'union berlin', 'hertha', 'köln', 'wolfsburg', 'heidenheim', 'st. pauli', 'düsseldorf', 'hannover', 'nürnberg', 'kaiserslautern',
  'kiel', 'magdeburg', 'flensburg', 'füchse', 'melsungen', 'alba', 'eisbären', 'adler mannheim', 'wellinger', 'raimund', 'geiger', 'paschke', 'hoffmann', 'reisch', 'nawrath', 'strelow', 'preuß', 'voigt', 'tannheimer', 'grotian', 'hettich', 'aicher', 'straßer', 'carl', 'moch', 'oberstdorf', 'garmisch', 'ruhpolding', 'oberhof'
])!;
/** About Germany: a German competition, club or athlete in the headline. Everything else counts as international. */
export const isGermanSport = (a: Article) => GERMAN_FEEDS.has(a.sourceId) || germanRe.test(`${a.topline ?? ''} ${a.title}`);

/** Sport news from the Sport tab's feeds and the person's own outlets, each article once. */
export function sportNews(own: Article[], feeds: Article[]): { article: Article; sport: SportId | null }[] {
  const byLink = new Map<string, { article: Article; sport: SportId | null }>();
  // The feeds that name a sport go first, so an article in several feeds keeps the exact one.
  for (const a of [...feeds.filter((x) => feedSport.get(x.sourceId)), ...feeds, ...own]) {
    const key = a.link.replace(/[?#].*$/, '');
    if (!byLink.has(key)) byLink.set(key, { article: a, sport: sportOf(a) });
  }
  return [...byLink.values()].sort((a, b) => b.article.date - a.article.date);
}

// ---- Nations and team colours ----

const NATIONS: Record<string, [string, string]> = {
  GER: ['Deutschland', 'DE'], AUT: ['Österreich', 'AT'], SUI: ['Schweiz', 'CH'], NOR: ['Norwegen', 'NO'], SWE: ['Schweden', 'SE'], FIN: ['Finnland', 'FI'], FRA: ['Frankreich', 'FR'], ITA: ['Italien', 'IT'], SLO: ['Slowenien', 'SI'], POL: ['Polen', 'PL'], CZE: ['Tschechien', 'CZ'], JPN: ['Japan', 'JP'], USA: ['USA', 'US'], CAN: ['Kanada', 'CA'], EST: ['Estland', 'EE'], LAT: ['Lettland', 'LV'], LTU: ['Litauen', 'LT'], SVK: ['Slowakei', 'SK'], CRO: ['Kroatien', 'HR'], BEL: ['Belgien', 'BE'], NED: ['Niederlande', 'NL'], ESP: ['Spanien', 'ES'], POR: ['Portugal', 'PT'], ENG: ['England', 'GB-ENG'], SCO: ['Schottland', 'GB-SCT'], WAL: ['Wales', 'GB-WLS'], GBR: ['Großbritannien', 'GB'], DEN: ['Dänemark', 'DK'], GRE: ['Griechenland', 'GR'], SRB: ['Serbien', 'RS'], TUR: ['Türkei', 'TR'], HUN: ['Ungarn', 'HU'], ROU: ['Rumänien', 'RO'], BUL: ['Bulgarien', 'BG'], UKR: ['Ukraine', 'UA'], BRA: ['Brasilien', 'BR'], ALB: ['Albanien', 'AL'], AND: ['Andorra', 'AD'], NZL: ['Neuseeland', 'NZ'], AUS: ['Australien', 'AU'], CHN: ['China', 'CN'], KOR: ['Südkorea', 'KR'], KAZ: ['Kasachstan', 'KZ'], LIE: ['Liechtenstein', 'LI'], ISL: ['Island', 'IS'], IRL: ['Irland', 'IE'], ISR: ['Israel', 'IL'], MDA: ['Moldau', 'MD'], BIH: ['Bosnien-Herzegowina', 'BA'], AIN: ['Neutral', '']
};
export const nationName = (c: string) => NATIONS[c]?.[0] ?? c;
export function flag(c: string): string {
  const iso = NATIONS[c]?.[1];
  if (!iso) return '🏳️';
  if (iso.startsWith('GB-')) return `\u{1F3F4}${[...iso.replace('-', '').toLowerCase()].map((x) => String.fromCodePoint(0xe0000 + x.charCodeAt(0))).join('')}\u{E007F}`;
  return [...iso].map((x) => String.fromCodePoint(0x1f1a5 + x.charCodeAt(0))).join('');
}
export const codeOfNation = (name: string) => Object.keys(NATIONS).find((c) => NATIONS[c][0] === name) ?? null;
export const FAVORITE_NATIONS = ['GER', 'AUT', 'SUI', 'NOR', 'SWE', 'FIN', 'FRA', 'ITA', 'SLO', 'POL', 'CZE', 'JPN', 'USA', 'CAN', 'ESP', 'POR', 'ENG', 'NED', 'BEL', 'CRO', 'DEN', 'TUR'];

/** Club colours, by a part of the club's name. The app shows no crests. */
const COLORS: [RegExp, string, string][] = [
  [/leverkusen/i, '#e32221', '#111111'], [/fc bayern|^bayern/i, '#dc052d', '#0066b2'], [/dortmund/i, '#c9a800', '#111111'], [/leipzig/i, '#dd0741', '#0c2043'], [/frankfurt/i, '#e1000f', '#1a1a1a'], [/stuttgart/i, '#e32219', '#8c8c8c'], [/gladbach/i, '#1f9a4d', '#1a1a1a'], [/schalke/i, '#004d9d', '#0a86d1'], [/hamburger sv|^hsv$/i, '#0a3f86', '#1a1a1a'], [/bremen|werder/i, '#1d9053', '#0b5f35'], [/freiburg/i, '#c8102e', '#1a1a1a'], [/hoffenheim/i, '#1c63b7', '#0d3b73'], [/mainz/i, '#c3141e', '#8f0f16'], [/augsburg/i, '#ba3733', '#46714d'], [/union/i, '#d4011d', '#a8890b'], [/hertha/i, '#005ca9', '#003d73'], [/köln/i, '#d1111b', '#7c0a10'], [/wolfsburg/i, '#4f9a0b', '#2f6107'], [/heidenheim/i, '#e2001a', '#003b79'], [/pauli/i, '#624839', '#b5121b'], [/kiel/i, '#1a5aa8', '#c8102e'], [/düsseldorf/i, '#da0917', '#7d0610'], [/hannover/i, '#1c8a3c', '#1a1a1a'], [/nürnberg/i, '#9a1b2f', '#5e0f1c'], [/kaiserslautern/i, '#c60c30', '#7c071d'], [/karlsruhe/i, '#0b59a5', '#073a6c'], [/darmstadt/i, '#004e9f', '#002f61'], [/bochum/i, '#1461ac', '#0a3a69'], [/dresden/i, '#c79a00', '#7a1220'], [/magdeburg/i, '#0a5ba9', '#063a6d'], [/bielefeld/i, '#0d5bab', '#1a1a1a'], [/braunschweig/i, '#0b4a9e', '#c9a800'], [/paderborn/i, '#0a5cab', '#1a1a1a'],
  [/liverpool/i, '#c8102e', '#7a0a1c'], [/arsenal/i, '#db0007', '#9c824a'], [/manchester city/i, '#5a9fd4', '#1c2c5b'], [/manchester united/i, '#da291c', '#1a1a1a'], [/chelsea/i, '#034694', '#02295a'], [/tottenham/i, '#132257', '#5b6b9c'], [/newcastle/i, '#33302f', '#6b6b6b'], [/barcelona/i, '#a50044', '#004d98'], [/real madrid/i, '#8a7a2f', '#3e3a6d'], [/atl[eé]tico/i, '#cb3524', '#262f61'], [/paris/i, '#004170', '#da291c'], [/inter/i, '#0068a8', '#1a1a1a'], [/juventus/i, '#2b2b2b', '#6b6b6b'], [/neapel|napoli/i, '#0f8fd1', '#063b63'], [/mailand|milan/i, '#c4161c', '#1a1a1a'],
  [/eisbären/i, '#0a3a73', '#c8102e'], [/mannheim/i, '#0b2f63', '#c8102e'], [/ingolstadt/i, '#0a3b7a', '#1a1a1a'], [/red bull münchen|münchen/i, '#0a2342', '#d1103a'], [/straubing/i, '#0f4c97', '#4a90d9'], [/wolfsburg/i, '#e36f1e', '#1a1a1a'], [/iserlohn/i, '#0a4d9c', '#c9a800'], [/schwenningen/i, '#0a5aa8', '#1a1a1a'], [/bremerhaven/i, '#c8102e', '#0b2f63'],
  [/füchse|berlin/i, '#0f7a3d', '#0a4d27'], [/flensburg/i, '#0a4a9b', '#c8102e'], [/melsungen/i, '#c8102e', '#7a0a1c'], [/löwen/i, '#c9a800', '#0b4a9e'], [/alba/i, '#0a3f86', '#c9a800'], [/ulm/i, '#e36f1e', '#1a1a1a'], [/bonn/i, '#c2187a', '#7a0f4d'], [/würzburg/i, '#c8102e', '#7a0a1c'], [/oldenburg/i, '#0a4a9b', '#c9a800'],
  [/deutschland/i, '#1a1a1a', '#c8102e'], [/frankreich/i, '#1d3b8b', '#c8102e'], [/italien/i, '#0b5fb0', '#0a3a6b'], [/spanien/i, '#c60b1e', '#c98f00'], [/niederlande/i, '#e36f1e', '#a34a0c'], [/england/i, '#1f3a78', '#c8102e'], [/portugal/i, '#a6192e', '#046a38']
];
export function teamColors(name: string): [string, string] {
  const hit = COLORS.find(([re]) => re.test(name));
  if (hit) return [hit[1], hit[2]];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return [`hsl(${h} 45% 38%)`, `hsl(${(h + 40) % 360} 45% 26%)`];
}
