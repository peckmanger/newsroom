import type { ComponentChildren } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Entry } from '../cluster';
import { clusterArticles } from '../cluster';
import { isLive, leagueById, LEAGUES, tableOf, type Game, type League, type LeagueInfo } from '../liga';
import { FAVORITE_NATIONS, fixturesOn, flag, isoDay, isGermanSport, nationName, rankSports, runningEvents, sameFav, sportById, SPORTS, startOf, teamColors, TOUR, type Favorite, type Fixture, type Race, type SpecialEvent, type SportId, type SportsData, type Winter } from '../sports';
import { store, useStore } from '../storage';
import { useSwipeBack } from '../swipe';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { EntryList } from './EntryList';
import { hillById } from '../hillinfo';
import { IconBack, IconStar } from './Icons';
import { LeagueSport } from './SportLeague';
import { SportArt, artTop } from './SportArt';
import { WinterSport, TourBlock } from './SportWinter';

const HillView = lazy(() => import('./HillView').then((m) => ({ default: m.HillView })));
/** The 3D part is a separate file, loaded only when a hill is shown. */
export const LazyHill = (p: { id: string; jump?: number | null; quiet?: boolean }) => (
  <Suspense fallback={<div class="hill-view" />}><HillView hill={hillById(p.id)!} jump={p.jump} quiet={p.quiet} /></Suspense>
);

export type SportPageId = SportId | 'favorites' | `event:${string}`;
export interface SportNewsItem { article: Article; sport: SportId | null }

// ---- Shared pieces ----

const DAY = 86400000;
export const clock = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
export function dayName(t: number, now = Date.now()): string {
  const d = isoDay(t);
  if (d === isoDay(now)) return 'Heute';
  if (d === isoDay(now + DAY)) return 'Morgen';
  if (d === isoDay(now - DAY)) return 'Gestern';
  return new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}
/** The same inside a sentence: "heute", but "Mo., 4. Jan.". */
export const dayIn = (t: number, now = Date.now()) => dayName(t, now).replace(/^(Heute|Morgen|Gestern)$/, (d) => d.toLowerCase());
export const dateOf = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
export const dayOf = (iso: string) => dayName(Date.parse(`${iso}T12:00:00`));
export const genderName = (r: Race) => (r.g === 'm' ? 'Männer' : r.g === 'w' ? 'Frauen' : 'Mixed');

export function useFavorites() {
  const favorites = useStore(store.settings).sportFavorites;
  const has = (f: Favorite) => favorites.some((x) => sameFav(x, f));
  const toggle = (f: Favorite) => {
    const now = store.settings().sportFavorites;
    store.setSettings({ sportFavorites: now.some((x) => sameFav(x, f)) ? now.filter((x) => !sameFav(x, f)) : [...now, f] });
  };
  return { favorites, has, toggle };
}

export function FavButton({ fav, name }: { fav: Favorite; name: string }) {
  const { has, toggle } = useFavorites();
  const on = has(fav);
  return <button class={`sp-fav ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${name} als Favorit`} onClick={(e) => { e.stopPropagation(); toggle(fav); }}><IconStar /></button>;
}

/** Letters people know a club by, where the first three of the town would mislead or repeat. */
const LETTERS: [RegExp, string][] = [[/borussia dortmund/i, 'BVB'], [/gladbach/i, 'BMG'], [/leverkusen/i, 'B04'], [/bayern/i, 'FCB'], [/schalke/i, 'S04'], [/hamburger sv/i, 'HSV'], [/union berlin/i, 'FCU'], [/paderborn/i, 'SCP'], [/manchester united/i, 'MUN'], [/manchester city/i, 'MCI'], [/real madrid/i, 'RMA'], [/atl[eé]tico/i, 'ATM'], [/red bull münchen/i, 'RBM'], [/eisbären/i, 'EBB'], [/rhein-neckar/i, 'RNL'], [/arminia/i, 'DSC'], [/kaiserslautern/i, 'FCK'], [/1860/i, '60'], [/viktoria köln/i, 'VIK'], [/fortuna köln/i, 'SCF'], [/würzburg/i, 'WÜR'], [/rot-weiss essen/i, 'RWE']];
/** Words that are not the town: what is left gives the letters. */
const CLUB_WORDS = /^(\d+\.?|FC|SC|SV|AFC|AC|AS|SSC|VfB|VfL|TSG|FSV|RB|SG|TSV|HSG|MT|THW|HC|HSV|TBV|TVB|HBW|EHC|ERC|EC|HK|ThSV|SSV|SpVgg|DSC|KSC|MSV|BSC|RC|FK|TSG|TV|BG|EWE|SYNTAINICS|MBC|NINERS|FIT|MLP|ratiopharm|Telekom|VET|Bayer|Borussia|Eintracht|Werder|Hansa|Holstein|Fortuna|Hertha|Energie|Erzgebirge|Carl|Zeiss|Alemannia|Preußen|Jahn|Waldhof|Wehen|Sonnenhof|Greuther|Adler|Grizzlys|Löwen|Pinguins|Frauen)$/;
export function lettersOf(name: string, short = name): string {
  const known = LETTERS.find(([re]) => re.test(name));
  if (known) return known[1];
  const words = short.replace(/[^\p{L}\d. -]/gu, '').split(/\s+/).filter(Boolean);
  return (words.find((w) => !CLUB_WORDS.test(w)) ?? words.at(-1) ?? short).slice(0, 3).toUpperCase();
}

/** Club badge in the club's colours with its letters. No crests. */
export function Badge({ name, short, nation, size = 28 }: { name: string; short?: string; nation?: boolean; size?: number }) {
  if (nation) { const c = Object.entries(NATION_CODES).find(([n]) => n === name)?.[1]; if (c) return <span class="sp-flag" style={{ fontSize: size * 0.86 }} aria-hidden="true">{flag(c)}</span>; }
  const [a, b] = teamColors(name);
  const letters = lettersOf(name, short);
  return <span class="sp-badge" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.34, background: `linear-gradient(135deg, ${a} 0%, ${a} 48%, ${b} 100%)` }}>{letters}</span>;
}
const NATION_CODES: Record<string, string> = Object.fromEntries(Object.keys({ GER: 0, AUT: 0, SUI: 0, NOR: 0, SWE: 0, FIN: 0, FRA: 0, ITA: 0, SLO: 0, POL: 0, CZE: 0, ESP: 0, POR: 0, ENG: 0, SCO: 0, WAL: 0, NED: 0, BEL: 0, CRO: 0, DEN: 0, GRE: 0, SRB: 0, TUR: 0, HUN: 0, SVK: 0, IRL: 0, ISR: 0, ROU: 0, UKR: 0, ISL: 0, BIH: 0 }).map((c) => [nationName(c), c]));

export function Panel({ title, sub, action, children, class: cls = '' }: { title?: string; sub?: string; action?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <section class={`wx-panel glass data-panel sp-panel ${cls}`}>
      {title && <div class="sp-panel-head"><div><h2 class="panel-title">{title}</h2>{sub && <div class="panel-unit">{sub}</div>}</div>{action}</div>}
      {children}
    </section>
  );
}

export function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ComponentChildren][]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="sp-pills" role="group" aria-label={label}>
      {options.map(([v, name]) => <button key={v} class={`topic ${value === v ? 'on' : ''}`} aria-pressed={value === v} onClick={() => onChange(v)}>{name}</button>)}
    </div>
  );
}

export const teamName = (l: League | undefined, id: string, long = false) => (l?.teams[id] ? (long ? l.teams[id].n : l.teams[id].s) : id);
const EXTRA = (info: LeagueInfo, x?: 'V' | 'P') => (!x ? '' : info.sport === 'hockey' ? (x === 'V' ? 'n. V.' : 'n. P.') : x === 'V' ? 'n. V.' : 'n. E.');

/** One game as a row: teams, score or time, and whether it is running. */
export function GameRow({ info, league, game, showLeague, onOpen, day = true }: { info: LeagueInfo; league: League; game: Game; showLeague?: boolean; onOpen?: () => void; day?: boolean }) {
  const live = isLive(game);
  const at = Date.parse(game.t);
  const side = (id: string, k: 0 | 1) => {
    const won = game.done && game.s && game.s[k] > game.s[1 - k];
    return (
      <span class={`sp-side ${game.done && !won ? 'lost' : ''}`}>
        <Badge name={teamName(league, id, true)} short={teamName(league, id)} nation={info.nations} />
        <span class="sp-side-name">{teamName(league, id)}</span>
        {game.s ? <b>{game.s[k]}</b> : live ? <b>0</b> : null}
      </span>
    );
  };
  const state = game.off ? 'Verlegt' : live ? 'Live' : game.done ? EXTRA(info, game.x) || 'Ende' : clock(at);
  const body = (
    <>
      <span class="sp-game-teams">{side(game.h, 0)}{side(game.a, 1)}</span>
      <span class={`sp-game-state ${live ? 'live' : ''}`}>
        {live && <i class="sp-live" aria-hidden="true" />}<span>{state}</span>
        {day && !live && <small>{dayName(at)}</small>}
        {showLeague && <small>{info.short}</small>}
      </span>
    </>
  );
  return onOpen ? <button class="sp-game" onClick={onOpen}>{body}</button> : <div class="sp-game">{body}</div>;
}

/** One race as a row: what, where, when, or the winner. */
export function RaceRow({ race, sport, onOpen, showSport }: { race: Race; sport: Winter; onOpen?: () => void; showSport?: boolean }) {
  const s = SPORTS.find((x) => x.winter === sport)!;
  const at = startOf(race, sport);
  const win = race.top.filter((p) => p.r === 1);
  const body = (
    <>
      <span class="sp-race-dot" style={{ background: `linear-gradient(135deg, ${s.color}, ${s.to})` }} aria-hidden="true"><SportIcon id={s.id} /></span>
      <span class="sp-race-text">
        <span class="sp-race-title">{showSport && !['jumping'].includes(sport) ? `${s.name}: ` : showSport ? 'Skispringen: ' : ''}{race.l} {genderName(race)}</span>
        <span class="sp-race-sub">{win.length ? <>{flag(win[0].c)} {win.map((w) => (w.team ? nationName(w.c) : w.n)).join(', ')}</> : <>{race.p} {race.c && flag(race.c)}</>}</span>
      </span>
      <span class="sp-game-state"><span>{race.off ? 'Abgesagt' : win.length ? 'Ergebnis' : at ? clock(at) : 'Termin'}</span><small>{dayOf(race.d)}</small></span>
    </>
  );
  return onOpen ? <button class="sp-game sp-race" onClick={onOpen}>{body}</button> : <div class="sp-game sp-race">{body}</div>;
}

const I = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true } as const;
export function SportIcon({ id }: { id: SportId }) {
  switch (id) {
    case 'football': return <svg {...I}><circle cx="12" cy="12" r="9" /><path d="M12 7.6l4 2.9-1.5 4.7h-5L8 10.5zM12 3v4.6M20.6 9.6L16 10.5M17.3 19.3l-2.8-4.1M6.7 19.3l2.8-4.1M3.4 9.6L8 10.5" /></svg>;
    case 'jumping': return <svg {...I} class="sp-figure"><path d="M2 18.2L18.8 12c1.1-.4 1.8-1.1 2.1-2.1M6 21.3l13.3-4.9c1-.4 1.7-1 2-1.9" /><path stroke-width="2.8" d="M8.3 14.8l3.7-4.7 4.2-3.5" /><circle cx="19" cy="4.2" r="2" fill="currentColor" stroke="none" /></svg>;
    case 'biathlon': return <svg {...I}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="M12 1.500v5M12 17.500v5M1.5 12h5M17.5 12h5" /></svg>;
    case 'hockey': return <svg {...I}><path d="M16.5 3l-6 13.500c-.6 1.3-1.5 2-3 2H4.500a1.5 1.5 0 0 1 0-3h3" /><ellipse cx="17.5" cy="18" rx="3.5" ry="1.6" /><path d="M14 18v1.500c0 .9 1.6 1.6 3.5 1.600S21 20.4 21 19.500V18" /></svg>;
    case 'handball': return <svg {...I}><circle cx="12" cy="12" r="9" /><path d="M12 3c-2 3-2 6 0 9s2 6 0 9M4.2 7.500C8 7.5 10.5 9 12 12s4 4.5 7.8 4.500M19.8 7.500C16 7.5 13.5 9 12 12s-4 4.5-7.8 4.5" /></svg>;
    case 'basketball': return <svg {...I}><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.600c3.6 3.6 3.6 9.2 0 12.800M18.4 5.600c-3.6 3.6-3.6 9.2 0 12.8" /></svg>;
    case 'alpine': return <svg {...I}><path d="M2 19L9 6l4 7 2.5-3.500L22 19z" /><path d="M7 9.700l2 1.5 2-1.5" /></svg>;
    case 'crosscountry': return <svg {...I} class="sp-figure"><circle cx="14.8" cy="3.9" r="2" fill="currentColor" stroke="none" /><path stroke-width="2.5" d="M12.2 8l-1.7 5.2 3.5 2.6v3.7M10.5 13.2l-1.9 3.6-3.4 2.3" /><path d="M12.5 8l2.7 3.3 3.3-.6M18.7 8.3L20 18.5M12 8L8 9.5l-1.2 1.7L2 15.5M2.5 21.8h17c1.2 0 2-.5 2.5-1.5" /></svg>;
  }
}

// ---- Overview ----

const shortDay = (t: number, now: number) => (/^[HMG][a-z]{4,}$/.test(dayName(t, now)) ? dayName(t, now) : new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }));

/** Short state of a sport for its button: running games, today's race, or the next date. */
function sportLine(id: SportId, data: SportsData | null | undefined, now: number): { text: string; live?: boolean } {
  if (!data) return { text: ' ' };
  const s = sportById(id);
  if (s.winter) {
    const races = data.winter[s.winter] ?? [];
    const next = races.find((r) => !r.off && !r.top.length && r.k !== 'quali' && r.d >= isoDay(now));
    if (!next) return { text: 'Saisonpause' };
    return { text: `${shortDay(Date.parse(`${next.d}T12:00:00`), now)} · ${next.p}` };
  }
  const leagues = LEAGUES.filter((l) => l.sport === id).map((l) => data.leagues[l.id]).filter(Boolean);
  const games = leagues.flatMap((l) => l.games);
  const live = games.filter((g) => isLive(g, now)).length;
  if (live) return { text: `${live} ${live === 1 ? 'Spiel' : 'Spiele'} live`, live: true };
  const next = games.filter((g) => !g.done && !g.off && Date.parse(g.t) > now).sort((a, b) => a.t.localeCompare(b.t))[0];
  const today = games.filter((g) => isoDay(Date.parse(g.t)) === isoDay(now)).length;
  if (today) return { text: `Heute ${today} ${today === 1 ? 'Spiel' : 'Spiele'}` };
  return { text: next ? `Weiter ${shortDay(Date.parse(next.t), now).replace(/^M/, 'm')}` : 'Saisonpause' };
}

function SportButtons({ data, favorites, active, onOpen }: { data: SportsData | null | undefined; favorites: Favorite[]; active?: string; onOpen: (id: SportPageId) => void }) {
  const now = Date.now();
  const ranked = useMemo(() => rankSports(data, favorites, now), [data, favorites]);
  return (
    <div class="sp-buttons">
      {ranked.map(({ sport, off }, i) => {
        const line = sportLine(sport.id, data, now);
        return (
          <button key={sport.id} class={`sp-button ${i < 2 && !off ? 'big' : ''} ${off ? 'off' : ''} ${active === sport.id ? 'on' : ''}`} style={{ '--sp-a': sport.color, '--sp-b': sport.to } as any} aria-current={active === sport.id ? 'page' : undefined} onClick={() => onOpen(sport.id)}>
            <SportIcon id={sport.id} />
            <span class="sp-button-name">{sport.name}</span>
            <span class="sp-button-line">{line.live && <i class="sp-live" aria-hidden="true" />}{line.text}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Stop of the tournament that counts now: the running or the next one. */
export const tourStop = (now = Date.now()) => TOUR.find((s) => s.day >= isoDay(now)) ?? TOUR[TOUR.length - 1];

function EventCard({ event, onOpen }: { event: SpecialEvent; onOpen: () => void }) {
  const now = Date.now();
  const total = Math.round((Date.parse(event.to) - Date.parse(event.from)) / DAY) + 1;
  const day = Math.round((Date.parse(isoDay(now)) - Date.parse(event.from)) / DAY) + 1;
  const stop = event.id === 'tour' ? tourStop(now) : null;
  const next = stop && (['quali', 'start'] as const).map((k) => ({ k, at: Date.parse(`${stop[k]}:00+01:00`) })).find((x) => x.at + 2 * 3600000 > now);
  return (
    <button class={`sp-event ${stop ? 'has-hill' : ''}`} style={{ '--sp-a': event.color, '--sp-b': event.end } as any} onClick={onOpen}>
      {stop && <div class="sp-event-art"><LazyHill id={stop.id} quiet /></div>}
      <div class="sp-event-text">
        <span class="sp-event-kicker">Läuft gerade · Tag {day} von {total}</span>
        <span class="sp-event-title">{event.name}</span>
        <span class="sp-event-sub">{stop ? <>{stop.name}{next && <> · {next.k === 'quali' ? 'Qualifikation' : 'Springen'} {dayIn(next.at)}, {clock(next.at)} Uhr</>}</> : event.kicker}</span>
        {stop && <span class="sp-event-steps">{TOUR.map((s) => <i key={s.id} class={s.day < isoDay(now) ? 'done' : s.id === stop.id ? 'now' : ''}>{s.name.split('-')[0]}</i>)}</span>}
      </div>
    </button>
  );
}

/** Next and last game of a favourite team, the table top of a league, or the latest podiums of a nation. */
function FavoriteCards({ data, favorites, onOpen }: { data: SportsData; favorites: Favorite[]; onOpen: (id: SportPageId, league?: string, team?: string) => void }) {
  const now = Date.now();
  return (
    <div class="sp-favs" key={favorites.length}>
      {favorites.map((f) => {
        if (f.k === 'team') {
          const infos = LEAGUES.filter((l) => data.leagues[l.id]?.teams[f.id]);
          if (!infos.length) return null;
          const all = infos.flatMap((info) => data.leagues[info.id].games.filter((g) => g.h === f.id || g.a === f.id).map((game) => ({ info, game }))).sort((a, b) => a.game.t.localeCompare(b.game.t));
          const show = all.find((x) => isLive(x.game, now)) ?? all.find((x) => !x.game.done && !x.game.off && Date.parse(x.game.t) > now);
          const last = all.filter((x) => x.game.done).at(-1);
          const home = infos.find((l) => l.tableRounds === undefined) ?? infos[0];
          const league = data.leagues[home.id];
          const [a, b] = teamColors(teamName(league, f.id, true));
          const row = home.tableRounds === undefined ? tableOf(league.games, home.points).find((r) => r.team === f.id) : null;
          const line = (x: typeof last) => x && <>{teamName(data.leagues[x.info.id], x.game.h)} – {teamName(data.leagues[x.info.id], x.game.a)}</>;
          return (
            <button key={`t${f.id}`} class="sp-favcard" style={{ '--sp-a': a, '--sp-b': b } as any} onClick={() => onOpen(home.sport, home.id, f.id)}>
              <span class="sp-favcard-head"><b>{teamName(league, f.id)}</b>{row && <span>{row.rank}. Platz</span>}</span>
              {show && <span class="sp-favcard-row"><small>{isLive(show.game, now) ? 'Live' : `${dayName(Date.parse(show.game.t))}, ${clock(Date.parse(show.game.t))}`}</small><span>{line(show)}{show.game.s && ` ${show.game.s.join(':')}`}</span></span>}
              {last && <span class="sp-favcard-row"><small>Zuletzt</small><span>{line(last)} {last.game.s?.join(':')}</span></span>}
            </button>
          );
        }
        if (f.k === 'league') {
          const info = leagueById(f.id);
          const league = data.leagues[f.id];
          if (!info || !league) return null;
          const s = sportById(info.sport);
          const table = info.tableRounds === 0 || info.groups ? [] : tableOf(league.games.filter((g) => !info.tableRounds || g.r <= info.tableRounds), info.points).slice(0, 3);
          const next = league.games.find((g) => !g.done && !g.off && Date.parse(g.t) > now);
          return (
            <button key={`l${f.id}`} class="sp-favcard" style={{ '--sp-a': s.color, '--sp-b': s.to } as any} onClick={() => onOpen(info.sport, info.id)}>
              <span class="sp-favcard-head"><b>{info.name}</b></span>
              {table.map((r) => <span key={r.team} class="sp-favcard-row"><small>{r.rank}.</small><span>{teamName(league, r.team)}</span><b>{info.points === 'basketball' ? `${r.w}:${r.l}` : r.pts}</b></span>)}
              {!table.length && next && <span class="sp-favcard-row"><small>{dayName(Date.parse(next.t))}</small><span>{teamName(league, next.h)} – {teamName(league, next.a)}</span></span>}
            </button>
          );
        }
        const pods = SPORTS.filter((s) => s.winter).flatMap((s) => (data.winter[s.winter!] ?? []).flatMap((r) => r.top.filter((p) => p.c === f.id && p.r <= 3).map((p) => ({ s, r, p })))).sort((x, y) => y.r.d.localeCompare(x.r.d));
        return (
          <button key={`n${f.id}`} class="sp-favcard sp-favcard-nation" onClick={() => onOpen(pods[0]?.s.id ?? 'football', pods[0] ? undefined : 'nla')}>
            <span class="sp-favcard-head"><b>{flag(f.id)} {nationName(f.id)}</b>{pods.length > 0 && <span>{pods.length} Podeste</span>}</span>
            {pods.slice(0, 2).map(({ s, r, p }, i) => <span key={i} class="sp-favcard-row"><small>{p.r}. Platz</small><span>{p.team ? s.name : p.n}, {r.l}</span></span>)}
            {!pods.length && <span class="sp-favcard-row"><small>Winter</small><span>Noch kein Podest in dieser Saison</span></span>}
          </button>
        );
      })}
      <button class="sp-favcard sp-favcard-add" onClick={() => onOpen('favorites')}><span class="sp-favcard-head"><b>{favorites.length ? 'Bearbeiten' : 'Favoriten wählen'}</b></span><span class="sp-favcard-row"><span>{favorites.length ? 'Teams, Ligen und Nationen' : 'Dein Team, deine Liga oder Nation steht dann hier oben.'}</span></span></button>
    </div>
  );
}

function FixtureRow({ f, data, onOpen }: { f: Fixture; data: SportsData; onOpen: (id: SportPageId, league?: string) => void }) {
  if (f.kind === 'race') return <RaceRow race={f.race} sport={f.sport} showSport onOpen={() => onOpen(SPORTS.find((s) => s.winter === f.sport)!.id)} />;
  const info = leagueById(f.league)!;
  return <GameRow info={info} league={data.leagues[f.league]} game={f.game} showLeague day={false} onOpen={() => onOpen(info.sport, info.id)} />;
}

/** Games and races of a day, the person's favourites first. */
function Today({ data, favorites, onOpen }: { data: SportsData; favorites: Favorite[]; onOpen: (id: SportPageId, league?: string) => void }) {
  const now = Date.now();
  const [day, setDay] = useState<'-1' | '0' | '1'>('0');
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const weight = (f: Fixture) => {
      if (f.kind === 'race') return f.race.k === 'quali' ? 1 : 3;
      if (favorites.some((x) => (x.k === 'team' && (x.id === f.game.h || x.id === f.game.a)) || (x.k === 'league' && x.id === f.league))) return 5;
      return isLive(f.game) ? 4 : { bl1: 3, dfb: 3, dfbn: 4, ucl: 3, del: 2, hbl: 2, bbl: 2, bl2: 2 }[f.league] ?? 1;
    };
    return fixturesOn(data, isoDay(now + Number(day) * DAY)).map((f) => ({ f, w: weight(f) })).sort((a, b) => b.w - a.w || a.f.at - b.f.at).map((x) => x.f);
  }, [data, day, favorites]);
  return (
    <section class="sp-block">
      <div class="sp-block-head"><h2 class="section-title">Spiele und Rennen</h2></div>
      <Pills label="Tag" value={day} onChange={(d) => { setDay(d); setAll(false); }} options={[['-1', 'Gestern'], ['0', 'Heute'], ['1', 'Morgen']]} />
      <div class="sp-list">
        {(all ? list : list.slice(0, 6)).map((f) => <FixtureRow key={f.kind === 'game' ? f.game.id : `${f.sport}${f.race.d}${f.race.g}${f.race.k}${f.race.l}`} f={f} data={data} onOpen={onOpen} />)}
        {!list.length && <p class="muted small sp-none">An diesem Tag stehen keine Spiele oder Rennen im Kalender.</p>}
      </div>
      {list.length > 6 && <button class="sp-more" onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}</button>}
    </section>
  );
}

/** News of one sport or all of them, combined or by Germany and the rest of the world. */
export function SportNews({ news, sport, words, readIds, onOpen, selectedId, loading }: { news: SportNewsItem[]; sport?: SportId; words?: string[]; readIds: string[]; onOpen: (a: Article) => void; selectedId?: string; loading: boolean }) {
  const [area, setArea] = useState<'all' | 'de' | 'intl'>('all');
  const [n, setN] = useState(sport ? 12 : 30);
  const entries = useMemo(() => {
    const re = words && new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
    const list = news.filter((x) => (!sport || x.sport === sport) && (!re || re.test(`${x.article.title} ${x.article.summary ?? ''}`)) && (area === 'all' || (area === 'de') === isGermanSport(x.article)));
    return clusterArticles(list.slice(0, 250).map((x) => x.article));
  }, [news, sport, area, words]);
  return (
    <section class="sp-block sp-news">
      <h2 class="section-title">{sport ? `${sportById(sport).name}-News` : 'Sportnachrichten'}</h2>
      <Pills label="Herkunft" value={area} onChange={setArea} options={[['all', 'Alle'], ['de', 'Deutschland'], ['intl', 'International']]} />
      {entries.length ? <EntryList entries={entries.slice(0, n) as Entry[]} readIds={readIds} onOpen={onOpen} selectedId={selectedId} /> : <p class="muted small sp-none">{loading ? 'Lädt …' : 'Gerade keine Meldungen.'}</p>}
      {entries.length > n && <button class="sp-more" onClick={() => setN(n + 30)}>Mehr Meldungen</button>}
    </section>
  );
}

interface HomeProps {
  data: SportsData | null | undefined;
  news: SportNewsItem[];
  loading: boolean;
  readIds: string[];
  active?: string;
  selectedId?: string;
  onPage: (id: SportPageId, league?: string, team?: string) => void;
  onArticle: (a: Article) => void;
}

export function SportHome({ data, news, loading, readIds, active, selectedId, onPage, onArticle }: HomeProps) {
  const { favorites } = useFavorites();
  const events = runningEvents();
  return (
    <div class="sp-home">
      {events.map((e) => <EventCard key={e.id} event={e} onOpen={() => onPage(`event:${e.id}`)} />)}
      <SportButtons data={data} favorites={favorites} active={active} onOpen={onPage} />
      {data && <FavoriteCards data={data} favorites={favorites} onOpen={onPage} />}
      {data && <Today data={data} favorites={favorites} onOpen={onPage} />}
      {data === null && <p class="muted small sp-none">Spielpläne und Ergebnisse sind gerade nicht erreichbar. Die Nachrichten stehen unten.</p>}
      <SportNews news={news} readIds={readIds} onOpen={onArticle} selectedId={selectedId} loading={loading} />
    </div>
  );
}

// ---- Pages ----

function FavoritesPage({ data }: { data: SportsData | null | undefined }) {
  const { has, toggle, favorites } = useFavorites();
  const [league, setLeague] = useState('bl1');
  const chip = (f: Favorite, name: ComponentChildren) => <button key={`${f.k}${f.id}`} class={`topic sp-pick ${has(f) ? 'on' : ''}`} aria-pressed={has(f)} onClick={() => toggle(f)}>{has(f) ? '★ ' : ''}{name}</button>;
  const l = data?.leagues[league];
  return (
    <>
      <Panel title="Teams" sub="Liga wählen, dann das Team antippen">
        <select class="select sp-select" aria-label="Liga" value={league} onChange={(e) => setLeague(e.currentTarget.value)}>
          {LEAGUES.filter((x) => data?.leagues[x.id]).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <div class="sp-picks">{l && Object.entries(l.teams).sort((a, b) => a[1].n.localeCompare(b[1].n, 'de')).map(([id, t]) => chip({ k: 'team', id }, t.n))}</div>
      </Panel>
      <Panel title="Ligen"><div class="sp-picks">{LEAGUES.map((x) => chip({ k: 'league', id: x.id }, x.name))}</div></Panel>
      <Panel title="Nationen" sub="Podestplätze im Wintersport"><div class="sp-picks">{FAVORITE_NATIONS.map((c) => chip({ k: 'nation', id: c }, `${flag(c)} ${nationName(c)}`))}</div></Panel>
      {favorites.length > 0 && <button class="sp-more" onClick={() => store.setSettings({ sportFavorites: [] })}>Alle Favoriten entfernen</button>}
    </>
  );
}

function Hero({ kicker, title, sub, color, to, art }: { kicker: string; title: string; sub?: ComponentChildren; color: string; to: string; art?: SportId }) {
  return (
    <header class={`sp-hero section-hero ${art ? 'has-art' : ''}`} style={{ '--sp-a': color, '--sp-b': to } as any}>
      {art === 'jumping' ? <div class="sp-hero-art"><LazyHill id={tourStop().id} quiet /></div> : art && <SportArt id={art} />}
      <div class="section-hero-in">
        <div class="section-hero-text"><div class="sp-hero-kicker">{kicker}</div><h1 class="section-title-big">{title}</h1>{sub && <p class="sp-hero-sub">{sub}</p>}</div>
      </div>
    </header>
  );
}

interface PageProps extends Omit<HomeProps, 'active' | 'selectedId' | 'onPage'> {
  page: SportPageId;
  league?: string;
  team?: string;
  checked: number;
  onClose: () => void;
  onPage: (id: SportPageId, league?: string, team?: string) => void;
}

/** One sport, a special event, or the choice of favourites. */
export function SportSheet({ page, league, team, data, news, loading, readIds, checked, onClose, onPage, onArticle }: PageProps) {
  const swipe = useSwipeBack(onClose);
  const event = page.startsWith('event:') ? runningEvents().find((e) => `event:${e.id}` === page) : undefined;
  const sport = !event && page !== 'favorites' && !page.startsWith('event:') ? sportById(page) : undefined;
  const { favorites } = useFavorites();
  const line = sport && sportLine(sport.id, data, Date.now());
  useEffect(() => { if (page.startsWith('event:') && !event) onClose(); }, [page, event]);
  const newsBlock = (words?: string[]) => <SportNews key={`news-${page}`} news={news} sport={words ? undefined : sport?.id} words={words} readIds={readIds} onOpen={onArticle} loading={loading} />;
  return (
    <div class="reader data-sheet sport-sheet" role="dialog" aria-modal="true" aria-label={event?.name ?? sport?.name ?? 'Favoriten'} {...swipe} style={{ ...('style' in swipe ? swipe.style : undefined), '--sp-top': artTop(event?.sport ?? sport?.id) ?? event?.color ?? '#7c3aed', '--accent-c': event?.end ?? sport?.color ?? '#7c3aed' } as any}>
      <div class="reader-bar"><button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button></div>
      <div class="reader-scroll sp-scroll">
        {event && <Hero kicker={event.kicker} title={event.name} color={event.color} to={event.end} art={event.sport} sub={`${dateOf(event.from)} bis ${dateOf(event.to)}`} />}
        {sport && <Hero kicker="Sport" title={sport.name} color={sport.color} to={sport.to} art={sport.id} sub={line?.text.trim() ? <>{line.live && <i class="sp-live" aria-hidden="true" />}{line.text}</> : undefined} />}
        {page === 'favorites' && <Hero kicker="Sport" title="Favoriten" color="#7c3aed" to="#db2777" sub="Sie stehen in der Übersicht ganz oben." />}
        <div class="sp-page">
          {page === 'favorites' && <FavoritesPage data={data} />}
          {data === null && page !== 'favorites' && <p class="muted small sp-none">Spielpläne und Ergebnisse sind gerade nicht erreichbar.</p>}
          {data && event?.id === 'tour' && <TourBlock data={data} />}
          {data && event && event.id !== 'tour' && event.sport && sportById(event.sport).winter && <WinterSport sport={sportById(event.sport).winter!} data={data} />}
          {data && sport && !sport.winter && <LeagueSport key={sport.id} sport={sport.id} data={data} league={league} team={team} favorites={favorites} />}
          {data && sport?.winter && <WinterSport key={sport.id} sport={sport.winter} data={data} />}
          {event?.sport && <button class="sp-more" onClick={() => onPage(event.sport!)}>Alles zu {sportById(event.sport).name}</button>}
          {event ? newsBlock(event.words) : sport && newsBlock()}
          {data && page !== 'favorites' && (
            <p class="muted small credit pad">
              Stand {timeAgo(checked && !sport?.winter && !event ? checked : data.at).replace(/\.$/, '')}. {sport && !sport.winter ? <>Spiele: {['handball', 'basketball'].includes(sport.id) ? <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a> : <><a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB</a> (ODbL)</>}. Tabellen berechnet Newsroom daraus.</> : <>Ergebnisse: <a href="https://en.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0) und <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a>.</>} Freiwillige pflegen die Daten, deshalb kommt manches Ergebnis später.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
