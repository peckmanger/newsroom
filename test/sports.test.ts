import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript without types
import { mergeWinter, plain, parseResult, parseSeason, parseTour } from '../scripts/fetch-sports.mjs';
import { currentRound, gameOf, isLive, placesOf, shortName, tableOf, type ApiMatch, type Game } from '../src/liga';
import { fixturesOn, isGermanSport, openRounds, rankSports, runningEvents, sportNews, sportOf, startOf, type Race, type SportsData } from '../src/sports';
import type { Article } from '../src/types';

const game = (id: string, r: number, t: string, h: string, a: string, s?: [number, number], x?: 'V' | 'P'): Game => ({ id, r, t, h, a, ...(s && { s, done: true }), ...(x && { x }) });
const T = '2026-12-01T19:00:00Z';

describe('tables', () => {
  it('counts football points, then goal difference', () => {
    const rows = tableOf([game('1', 1, T, 'a', 'b', [3, 0]), game('2', 1, T, 'c', 'd', [1, 1]), game('3', 2, T, 'c', 'b', [1, 0])], 'football');
    expect(rows.map((r) => [r.team, r.pts])).toEqual([['c', 4], ['a', 3], ['d', 1], ['b', 0]]);
    expect(rows[3].form).toEqual(['N', 'N']);
  });
  it('splits ice hockey points after extra time', () => {
    const rows = tableOf([game('1', 1, T, 'a', 'b', [3, 2], 'V'), game('2', 1, T, 'c', 'd', [2, 1])], 'hockey');
    expect(rows.map((r) => [r.team, r.pts])).toEqual([['c', 3], ['a', 2], ['b', 1], ['d', 0]]);
  });
  it('ranks basketball by share of wins', () => {
    const rows = tableOf([game('1', 1, T, 'a', 'b', [80, 70]), game('2', 2, T, 'a', 'c', [60, 70]), game('3', 3, T, 'c', 'b', [90, 70])], 'basketball');
    expect(rows.map((r) => r.team)).toEqual(['c', 'a', 'b']);
  });
  it('follows the place of a team through the season', () => {
    const games = [game('1', 1, '2026-08-01T15:00:00Z', 'a', 'b', [0, 1]), game('2', 2, '2026-08-08T15:00:00Z', 'b', 'a', [0, 5])];
    expect(placesOf(games, 'football', 'a')).toEqual([{ r: 1, rank: 2 }, { r: 2, rank: 1 }]);
  });
});

describe('OpenLigaDB', () => {
  const base: ApiMatch = { matchID: 7, matchDateTimeUTC: T, matchIsFinished: false, group: { groupName: '13. Spieltag', groupOrderID: 13 }, team1: { teamId: 1, teamName: 'A' }, team2: { teamId: 2, teamName: 'B' } };
  const now = Date.parse(T) + 3600000;
  it('reads a running score from the goals', () => {
    const g = gameOf({ ...base, goals: [{ scoreTeam1: 1, scoreTeam2: 0, matchMinute: 3, goalGetterName: 'X' }, { scoreTeam1: 1, scoreTeam2: 1, matchMinute: 40, goalGetterName: 'Y' }] }, now);
    expect(g.s).toEqual([1, 1]);
    expect(isLive(g, now)).toBe(true);
    expect(isLive(g, now + 5 * 3600000)).toBe(false);
  });
  it('takes the last result and marks a shoot-out', () => {
    const r = (id: number, a: number, b: number) => ({ resultTypeID: id, resultOrderID: id, pointsTeam1: a, pointsTeam2: b });
    expect(gameOf({ ...base, matchIsFinished: true, matchResults: [r(5, 4, 3), r(1, 1, 0), r(2, 3, 3)] }, now)).toMatchObject({ s: [4, 3], x: 'P', done: true });
  });
  it('gives no score to a game that has not begun', () => {
    expect(gameOf({ ...base, matchResults: [{ resultTypeID: 2, resultOrderID: 1, pointsTeam1: 0, pointsTeam2: 0 }] }, Date.parse(T) - 1000).s).toBeUndefined();
  });
  it('replaces bare codes by names people read', () => {
    expect([shortName('Kölner Haie', 'KEC'), shortName('Hamburger SV', 'HSV'), shortName('Manchester City', "Man'City"), shortName('SSC Napoli ', '')]).toEqual(['Kölner Haie', 'HSV', 'Man City', 'SSC Napoli']);
  });
  it('opens on the round nearest to now', () => {
    const games = [game('1', 1, '2026-12-01T15:00:00Z', 'a', 'b', [1, 0]), game('2', 2, '2026-12-10T15:00:00Z', 'a', 'b')];
    expect(currentRound(games, Date.parse('2026-12-02T12:00:00Z'))).toBe(1);
    expect(currentRound(games, Date.parse('2026-12-08T12:00:00Z'))).toBe(2);
  });
});

const SEASON = `== Men ==
=== Calendar ===
{|class="wikitable"
! scope="col" |No.
! scope="col" |Date
! scope="col" |Place <br/> {{small|(In brackets Stage)}}
! scope="col" |Discipline
! scope="col" style="background:gold; width:200px;" |Winner
! scope="col" |Second
! scope="col" |Third
|-
| align="center" |1
| align="right" |26 November 2026
| rowspan=2 |{{flagicon|FIN}} [[Kontiolahti]] <small>(1)</small>
| 20 km IND
| {{flagicon|USA}} [[Campbell Wright]]
| {{flagicon|GER}} [[Justus Strelow]]
| {{flagicon|NOR}} [[Vetle Sjåstad Christiansen]]
|-
| align="center" |2
| align="right" |29 November 2026
| 10 km SPR
|
|
|
|}
=== Relay – 4 x 7.5 km ===
{| class="wikitable"
! scope="col" |No.
! scope="col" |Date
! scope="col" |Place
! scope="col" |Winner
! scope="col" |Second
! scope="col" |Third
|-
| 1
| 6 December 2026
| {{flagicon|AUT}} [[Hochfilzen]] <small>(1)</small>
| {{Relay|{{NOR}}|1. [[Martin Uldal]]|2. [[Johan-Olav Botn|Johan-Olav Smørdal Botn]]}}
|
|
|}
`;

describe('winter sports', () => {
  it('reads races and podiums from a season page', () => {
    const races: Race[] = parseSeason('biathlon', SEASON);
    expect(races.map((r) => [r.d, r.g, r.k, r.p, r.c, r.top.length])).toEqual([['2026-11-26', 'm', 'ind', 'Kontiolahti', 'FIN', 3], ['2026-11-29', 'm', 'sprint', 'Kontiolahti', 'FIN', 0], ['2026-12-06', 'm', 'relay', 'Hochfilzen', 'AUT', 1]]);
    expect(races[0].top[1]).toEqual({ r: 2, n: 'Justus Strelow', c: 'GER' });
    expect(races[2].top[0]).toEqual({ r: 1, n: 'Martin Uldal, Johan-Olav Smørdal Botn', c: 'NOR', team: true });
  });
  it('leaves no markup in names', () => {
    expect(plain("[[Oslo|'''Oslo''']] <small>(1)</small><ref name=\"a\">x</ref>")).toBe('Oslo (1)');
    expect(plain('A <!<!-- x -->-- y --><scr<b>ipt>B')).not.toMatch(/[<>]/);
  });
  it('reads top tens in the forms volunteers use', () => {
    expect(parseResult('Top 10 (Titisee-Neustadt):\r\n1. Ryoyu Kobayashi (JPN) 294.0 pts\r\n2. Maximilian Ortner (AUT) 287.7 (-6.3)')).toEqual([{ r: 1, n: 'Ryoyu Kobayashi', c: 'JPN', v: '294.0' }, { r: 2, n: 'Maximilian Ortner', c: 'AUT', v: '287.7' }]);
    expect(parseResult('Biathlon World Cup. Top 10: 1. Elvira Öberg (SWE) 41:47.9, 2. Sonja Leinamo (FIN) +22.7, 3. Julia Simon (FRA) +35.4')[2]).toEqual({ r: 3, n: 'Julia Simon', c: 'FRA', gap: '+35.4' });
    expect(parseResult('Paula Moltzan claimed the first World Cup victory of her career.')).toEqual([]);
  });
  it('joins both sources, and keeps the podium when they disagree', () => {
    const wiki = [{ d: '2026-12-13', g: 'm', k: 'single', l: 'Großschanze', p: 'Garmisch-Pa', c: 'GER', top: [{ r: 1, n: 'Ryōyū Kobayashi', c: 'JPN' }] }];
    const ev = (res: string) => ({ 1: { ev: [{ id: '1', n: 'Mens Individual Large Hill at Garmisch', d: '2026-12-13', t: '15:00', st: '', res, p: '' }] } });
    const [joined] = mergeWinter('jumping', wiki, ev('1. Ryoyu Kobayashi (JPN) 294.0\n2. Maximilian Ortner (AUT) 287.7'));
    expect(joined).toMatchObject({ t: '15:00', p: 'Garmisch-Partenkirchen' });
    expect(joined.top.map((p: { n: string }) => p.n)).toEqual(['Ryōyū Kobayashi', 'Maximilian Ortner']);
    expect(mergeWinter('jumping', wiki, ev('1. Maximilian Ortner (AUT) 294.0\n2. Ryoyu Kobayashi (JPN) 287.7'))[0].top).toHaveLength(1);
  });
  it('reads both jumps of the Four Hills Tournament and skips empty tables', () => {
    const page = (row: string) => `===Oberstdorf===\n{| class="wikitable"\n! Rank !! Name !! Nationality !! Jump 1 (m) !! Round 1 (pts) !! Jump 2 (m) !! Round 2 (pts) !! Total Points\n|-\n${row}\n|}\n`;
    expect(parseTour(page('| 1 || align=left|  || align=left| ||  ||  ||  ||  || '))).toEqual({});
    expect(parseTour(page('| 1 || align=left| [[Karl Geiger]] || align=left| {{GER}} || 131.5 || 140.1 || 138.0 || 150.2 || 290.3'))).toEqual({ Oberstdorf: [{ r: 1, n: 'Karl Geiger', c: 'GER', j: [131.5, 138], v: 290.3 }] });
  });
});

const data = (over: Partial<SportsData> = {}): SportsData => ({ at: 0, season: 2026, leagues: {}, winter: { biathlon: [], jumping: [], alpine: [], crosscountry: [] }, tour: {}, ...over });
const race = (d: string, p = 'Oslo', over: Partial<Race> = {}): Race => ({ d, g: 'm', k: 'single', l: 'Großschanze', p, c: 'NOR', top: [], ...over });

describe('Sport tab', () => {
  it('puts winter sports first in January and at the end in July', () => {
    const at = (iso: string) => rankSports(null, [], Date.parse(iso)).map((r) => r.sport.id);
    expect(at('2027-01-03T12:00:00Z')[0]).toBe('jumping');
    expect(at('2027-07-10T12:00:00Z')[0]).toBe('football');
    expect(at('2027-08-10T12:00:00Z').slice(-4).sort()).toEqual(['alpine', 'biathlon', 'crosscountry', 'jumping']);
  });
  it('shows a special event only while it runs', () => {
    expect(runningEvents(Date.parse('2026-12-29T12:00:00Z')).map((e) => e.id)).toEqual(['tour']);
    expect(runningEvents(Date.parse('2027-01-20T12:00:00Z'))).toEqual([]);
  });
  it('knows the times of the tournament', () => {
    expect(new Date(startOf(race('2026-12-29', 'Oberstdorf'), 'jumping')!).toISOString()).toBe('2026-12-29T15:30:00.000Z');
    expect(startOf(race('2027-02-14'), 'jumping')).toBeNull();
  });
  it('collects games and races of a day', () => {
    const d = data({ leagues: { bl1: { teams: {}, rounds: {}, games: [game('1', 1, '2026-12-29T18:00:00Z', 'a', 'b')] } }, winter: { ...data().winter, biathlon: [race('2026-12-29', 'Oslo', { t: '10:00' }), race('2026-12-30')] } });
    const kinds = (now: string) => fixturesOn(d, '2026-12-29', Date.parse(now)).map((f) => f.kind);
    expect(kinds('2026-12-29T08:00:00Z')).toEqual(['race', 'game']);
    expect(kinds('2026-12-29T18:30:00Z')).toEqual(['game', 'race']); // the running game goes first
  });
  it('asks again only for rounds with an open game', () => {
    const d = data({ leagues: { bl1: { teams: {}, rounds: {}, games: [game('1', 1, T, 'a', 'b', [1, 0]), game('2', 2, T, 'a', 'b'), game('3', 3, '2027-01-20T19:00:00Z', 'a', 'b')] } } });
    expect(openRounds(d, Date.parse(T) + 3600000)).toEqual([{ league: 'bl1', api: 'bl1', round: 2 }]);
  });
  it('sorts news by sport and by Germany or abroad', () => {
    const art = (title: string, sourceId = 'sport-alle', link = title): Article => ({ id: link, sourceId, title, link, date: 1 }) as Article;
    expect(sportOf(art('Strelow in Oberhof: Biathlon-Staffel auf Rang zwei'))).toBe('biathlon');
    expect(sportOf(art('Darts-WM: van Gerwen weiter'))).toBeNull();
    expect(isGermanSport(art('Bayern gewinnt in Dortmund'))).toBe(true);
    expect(isGermanSport(art('Liverpool beat Everton'))).toBe(false);
    expect(sportNews([art('A', 'spiegel', 'https://x.de/1?ref=a')], [art('A', 'sport-bundesliga', 'https://x.de/1')])).toEqual([{ article: expect.objectContaining({ sourceId: 'sport-bundesliga' }), sport: 'football' }]);
  });
});
