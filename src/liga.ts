/** Games and tables of the leagues in the Sport tab. Used by the app and by scripts/fetch-sports.mjs. */

/** One game. Teams are ids into League.teams. */
export interface Game {
  id: string;
  /** Round number. */
  r: number;
  /** Kick-off, UTC. */
  t: string;
  h: string;
  a: string;
  s?: [number, number];
  /** How it ended, when not in normal time. */
  x?: 'V' | 'P';
  done?: boolean;
  off?: boolean;
}
export interface Team { n: string; s: string }
export interface League { teams: Record<string, Team>; rounds: Record<string, string>; games: Game[] }

export type Points = 'football' | 'hockey' | 'handball' | 'basketball';
export interface LeagueInfo {
  id: string;
  name: string;
  short: string;
  sport: 'football' | 'hockey' | 'handball' | 'basketball';
  /** Shortcut at OpenLigaDB. Only these known ones are read: anyone can create leagues there. */
  api?: string;
  points: Points;
  /** Rounds that count for the table; no table at all when 0. */
  tableRounds?: number;
  /** Groups instead of one table. */
  groups?: boolean;
  /** Places to mark: [from, to, name]. */
  zones?: [number, number, string, 'up' | 'euro' | 'mid' | 'down'][];
  scorers?: boolean;
  nations?: boolean;
  intl?: boolean;
}

export const LEAGUES: LeagueInfo[] = [
  { id: 'bl1', api: 'bl1', name: 'Bundesliga', short: 'BL', sport: 'football', points: 'football', scorers: true, zones: [[1, 4, 'Champions League', 'up'], [5, 6, 'Europapokal', 'euro'], [16, 16, 'Relegation', 'mid'], [17, 18, 'Abstieg', 'down']] },
  { id: 'bl2', api: 'bl2', name: '2. Bundesliga', short: '2. BL', sport: 'football', points: 'football', scorers: true, zones: [[1, 2, 'Aufstieg', 'up'], [3, 3, 'Relegation', 'euro'], [16, 16, 'Relegation', 'mid'], [17, 18, 'Abstieg', 'down']] },
  { id: 'bl3', api: 'bl3', name: '3. Liga', short: '3. Liga', sport: 'football', points: 'football', scorers: true, zones: [[1, 2, 'Aufstieg', 'up'], [3, 3, 'Relegation', 'euro'], [17, 20, 'Abstieg', 'down']] },
  { id: 'ffb1', api: 'ffb1', name: 'Frauen-Bundesliga', short: 'Frauen', sport: 'football', points: 'football', scorers: true },
  { id: 'dfb', api: 'dfb', name: 'DFB-Pokal', short: 'Pokal', sport: 'football', points: 'football', tableRounds: 0 },
  { id: 'ucl', api: 'ucl', name: 'Champions League', short: 'CL', sport: 'football', points: 'football', tableRounds: 8, scorers: true, intl: true, zones: [[1, 8, 'Achtelfinale', 'up'], [9, 24, 'Play-offs', 'euro']] },
  { id: 'dfbn', api: 'DFBN', name: 'Nationalelf', short: 'DFB', sport: 'football', points: 'football', tableRounds: 0, nations: true },
  { id: 'nla', api: 'nla', name: 'Nations League A', short: 'Nations L.', sport: 'football', points: 'football', tableRounds: 4, groups: true, nations: true, intl: true },
  { id: 'pl', api: 'pl', name: 'Premier League', short: 'PL', sport: 'football', points: 'football', scorers: true, intl: true },
  { id: 'del', api: 'del', name: 'DEL', short: 'DEL', sport: 'hockey', points: 'hockey', zones: [[1, 6, 'Viertelfinale', 'up'], [7, 10, 'Play-ins', 'euro']] },
  { id: 'chl', api: 'CHL', name: 'Champions Hockey League', short: 'CHL', sport: 'hockey', points: 'hockey', tableRounds: 6, intl: true, zones: [[1, 16, 'Achtelfinale', 'up']] },
  { id: 'hbl', name: 'Handball-Bundesliga', short: 'HBL', sport: 'handball', points: 'handball', zones: [[17, 18, 'Abstieg', 'down']] },
  { id: 'bbl', name: 'Basketball-Bundesliga', short: 'BBL', sport: 'basketball', points: 'basketball', zones: [[1, 6, 'Playoffs', 'up'], [7, 10, 'Play-ins', 'euro'], [17, 18, 'Abstieg', 'down']] }
];
export const leagueById = (id: string) => LEAGUES.find((l) => l.id === id);

interface ApiTeam { teamId: number; teamName: string; shortName?: string }
export interface ApiMatch {
  matchID: number;
  matchDateTimeUTC: string;
  matchIsFinished: boolean;
  group: { groupName: string; groupOrderID: number };
  team1: ApiTeam;
  team2: ApiTeam;
  matchResults?: { resultTypeID: number; resultOrderID: number; pointsTeam1: number | null; pointsTeam2: number | null }[];
  goals?: { scoreTeam1: number | null; scoreTeam2: number | null; matchMinute: number | null; goalGetterName: string | null; isPenalty?: boolean; isOwnGoal?: boolean }[];
}

/** One match of OpenLigaDB in our form. The score of a running game comes from its goals. */
export function gameOf(m: ApiMatch, now = Date.now()): Game {
  const results = [...(m.matchResults ?? [])].filter((r) => r.pointsTeam1 != null && r.pointsTeam2 != null).sort((a, b) => a.resultTypeID - b.resultTypeID || a.resultOrderID - b.resultOrderID);
  const last = results.at(-1);
  const g: Game = { id: String(m.matchID), r: m.group.groupOrderID, t: m.matchDateTimeUTC, h: String(m.team1.teamId), a: String(m.team2.teamId) };
  if (m.matchIsFinished) {
    if (last) g.s = [last.pointsTeam1!, last.pointsTeam2!];
    if (last?.resultTypeID === 4) g.x = 'V';
    if (last?.resultTypeID === 5) g.x = 'P';
    g.done = true;
  } else if (Date.parse(g.t) <= now) {
    const goal = m.goals?.filter((x) => x.scoreTeam1 != null).at(-1);
    const sum = (a: number, b: number) => a + b;
    const best = [goal && [goal.scoreTeam1!, goal.scoreTeam2!], last && [last.pointsTeam1!, last.pointsTeam2!]].filter((x): x is number[] => !!x).sort((a, b) => b.reduce(sum, 0) - a.reduce(sum, 0))[0];
    if (best) g.s = [best[0], best[1]];
  }
  return g;
}

/** OpenLigaDB's short names mix codes, nicknames and full names. These read better in a row. */
const SHORT: Record<string, string> = { S04: 'Schalke', FCB: 'Barcelona', PSV: 'Eindhoven', Villa: 'Aston Villa', Madrid: 'Real Madrid', Sporting: 'Sporting', Paris: 'Paris SG', ManU: 'Man United', "Man'City": 'Man City', Nottm: 'Nottingham', 'Nottm Forest': 'Nottingham', 'Sonnenhof Großaspach': 'Großaspach' };
export function shortName(name: string, short?: string): string {
  const s = short?.trim() ?? '';
  if (SHORT[s]) return SHORT[s];
  // A bare code such as KEC says little to most readers. HSV is what people call the club.
  if (!s || (/^[A-Z]{2,4}$/.test(s) && s !== 'HSV')) return name.trim();
  return s.replace(/^TSG 1899 | FC$/g, '');
}

export function leagueOf(matches: ApiMatch[], now = Date.now()): League {
  const out: League = { teams: {}, rounds: {}, games: [] };
  for (const m of matches) {
    for (const t of [m.team1, m.team2]) out.teams[t.teamId] = { n: t.teamName.trim(), s: shortName(t.teamName, t.shortName) };
    out.rounds[m.group.groupOrderID] = m.group.groupName;
    out.games.push(gameOf(m, now));
  }
  out.games.sort((a, b) => a.t.localeCompare(b.t));
  return out;
}

export interface Row { team: string; rank: number; n: number; w: number; d: number; l: number; f: number; a: number; pts: number; form: ('S' | 'U' | 'N')[] }

/** League table from the games played so far (running games count with their current score). */
export function tableOf(games: Game[], points: Points, teams?: string[]): Row[] {
  const rows = new Map<string, Row>();
  const row = (team: string) => rows.get(team) ?? rows.set(team, { team, rank: 0, n: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0, form: [] }).get(team)!;
  for (const t of teams ?? []) row(t);
  for (const g of games) {
    const h = row(g.h), a = row(g.a);
    if (!g.s || g.off) continue;
    const [x, y] = g.s;
    if (g.done || x + y > 0) {
      const extra = !!g.x;
      const win = points === 'football' || points === 'hockey' ? (extra && points === 'hockey' ? 2 : 3) : 2;
      const lose = points === 'hockey' && extra ? 1 : 0;
      for (const [me, mine, theirs] of [[h, x, y], [a, y, x]] as const) {
        me.n++; me.f += mine; me.a += theirs;
        if (mine > theirs) { me.w++; me.pts += win; me.form.push('S'); }
        else if (mine < theirs) { me.l++; me.pts += lose; me.form.push('N'); }
        else { me.d++; me.pts += 1; me.form.push('U'); }
      }
    }
  }
  const pct = (r: Row) => (r.n ? r.w / r.n : 0);
  const list = [...rows.values()].sort((p, q) => (points === 'basketball' ? pct(q) - pct(p) : q.pts - p.pts) || (q.f - q.a) - (p.f - p.a) || q.f - p.f || p.team.localeCompare(q.team));
  list.forEach((r, i) => { r.rank = i + 1; r.form = r.form.slice(-5); });
  return list;
}

/** Position after each round, for the course of the season. */
export function placesOf(games: Game[], points: Points, team: string): { r: number; rank: number }[] {
  const done = games.filter((g) => g.done && g.s);
  const teams = [...new Set(games.flatMap((g) => [g.h, g.a]))];
  // Rounds in the order they were played: some leagues number them differently.
  const days = done.filter((g) => g.h === team || g.a === team);
  return days.map((g, i) => ({ r: i + 1, rank: tableOf(done.filter((x) => x.t <= g.t || x.r === g.r), points, teams).find((x) => x.team === team)!.rank }));
}

/** Longest a game can take, so a missing final whistle does not leave it running for ever. */
const LENGTH = 3.5 * 60 * 60 * 1000;
export const isLive = (g: Game, now = Date.now()) => !g.done && !g.off && Date.parse(g.t) <= now && now - Date.parse(g.t) < LENGTH;

/** The round to show first: the one with the game nearest to now. */
export function currentRound(games: Game[], now = Date.now()): number {
  const DAY = 86400000;
  const score = (g: Game) => { const d = Date.parse(g.t) - now; return d < 0 ? -d - DAY / 2 : d; };
  return [...games].sort((a, b) => score(a) - score(b))[0]?.r ?? 0;
}
