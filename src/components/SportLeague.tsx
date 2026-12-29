import { useEffect, useMemo, useState } from 'preact/hooks';
import { currentRound, isLive, leagueById, LEAGUES, placesOf, tableOf, type ApiMatch, type Game, type League, type LeagueInfo, type Row } from '../liga';
import { api, teamColors, type Favorite, type SportId, type SportsData } from '../sports';
import { Badge, clock, dayName, FavButton, GameRow, Panel, Pills, teamName } from './Sport';

const num = (v: number, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const EDGE = { up: '#15803d', euro: '#2563eb', mid: '#d97706', down: '#dc2626' };

/** Goals of one match, read from OpenLigaDB when the match is opened. */
function Goals({ info, league, game }: { info: LeagueInfo; league: League; game: Game }) {
  const [m, setM] = useState<ApiMatch | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    api<ApiMatch>(`getmatchdata/${game.id}`).then((x) => on && setM(x)).catch(() => on && setM(null));
    return () => { on = false; };
  }, [game.id, game.s?.join()]);
  const goals = (m?.goals ?? []).filter((g) => g.scoreTeam1 != null);
  let before = 0;
  return (
    <div class="sp-goals">
      <div class="sp-goals-head muted small">{dayName(Date.parse(game.t))}, {clock(Date.parse(game.t))} Uhr · {teamName(league, game.h, true)} gegen {teamName(league, game.a, true)}</div>
      {m === undefined && <div class="muted small">Lädt …</div>}
      {goals.map((g, i) => {
        const home = (g.scoreTeam1 ?? 0) > before;
        before = g.scoreTeam1 ?? 0;
        return (
          <div key={i} class={`sp-goal ${home ? 'home' : 'away'}`}>
            <b>{g.scoreTeam1}:{g.scoreTeam2}</b>
            <span>{g.goalGetterName || (info.sport === 'hockey' ? 'Tor' : 'Torschütze fehlt')}{g.isPenalty ? ' (Elfmeter)' : ''}{g.isOwnGoal ? ' (Eigentor)' : ''}</span>
            {g.matchMinute ? <small>{g.matchMinute}.</small> : null}
          </div>
        );
      })}
      {m !== undefined && !goals.length && <div class="muted small">{game.done && game.s && game.s[0] + game.s[1] > 0 ? 'Zu diesem Spiel sind keine Torschützen eingetragen.' : game.done ? 'Keine Tore.' : isLive(game) ? 'Noch keine Tore gemeldet.' : 'Das Spiel hat noch nicht begonnen.'}</div>}
    </div>
  );
}

/** Games of one round, under the day they are played. */
function Games({ info, league }: { info: LeagueInfo; league: League }) {
  const rounds = useMemo(() => {
    const first = new Map<number, string>();
    for (const g of league.games) if (!first.has(g.r)) first.set(g.r, g.t);
    return [...first].sort((a, b) => a[1].localeCompare(b[1])).map(([r]) => r);
  }, [league.games.length]);
  const [round, setRound] = useState(() => currentRound(league.games));
  const [open, setOpen] = useState<string | null>(null);
  const i = Math.max(0, rounds.indexOf(round));
  const games = league.games.filter((g) => g.r === rounds[i]);
  let day = '';
  return (
    <Panel>
      <div class="sp-round">
        <button class="round-btn" disabled={i <= 0} onClick={() => setRound(rounds[i - 1])} aria-label="Runde davor">‹</button>
        <select class="sp-round-pick" aria-label="Runde" value={rounds[i]} onChange={(e) => setRound(Number(e.currentTarget.value))}>
          {rounds.map((r) => <option key={r} value={r}>{(league.rounds[r] ?? `${r}. Runde`).replace(/\.(?=\S)/, '. ')}</option>)}
        </select>
        <button class="round-btn" disabled={i >= rounds.length - 1} onClick={() => setRound(rounds[i + 1])} aria-label="Runde danach">›</button>
      </div>
      <div class="sp-list flat">
        {games.map((g) => {
          const d = dayName(Date.parse(g.t));
          const head = d !== day ? <h3 key={`d${d}`} class="sp-day">{d}</h3> : null;
          day = d;
          const more = info.api && (g.done || isLive(g));
          return [head, <div key={g.id}><GameRow info={info} league={league} game={g} day={false} onOpen={more ? () => setOpen(open === g.id ? null : g.id) : undefined} />{open === g.id && <Goals info={info} league={league} game={g} />}</div>];
        })}
      </div>
    </Panel>
  );
}

const GROUP_ROUNDS = (league: League, info: LeagueInfo) => Object.entries(league.rounds).filter(([r]) => Number(r) <= (info.tableRounds ?? 99)).sort((a, b) => a[1].localeCompare(b[1]));

function Table({ info, rows, league, picked, onPick, favorites }: { info: LeagueInfo; rows: Row[]; league: League; picked?: string; onPick: (id: string) => void; favorites: Favorite[] }) {
  const zone = (rank: number) => info.zones?.find(([a, b]) => rank >= a && rank <= b);
  const ball = info.points === 'basketball';
  return (
    <>
      <table class="sp-table">
        <thead><tr><th scope="col"><span class="sr-only">Platz</span></th><th scope="col">Team</th><th scope="col" title="Spiele">Sp</th><th scope="col" class="wide-only">{ball ? 'S' : 'S-U-N'}</th><th scope="col">{ball ? 'Diff' : 'Diff'}</th><th scope="col" title={ball ? 'Siege und Niederlagen' : 'Punkte'}>{ball ? 'S:N' : 'Pkt'}</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const z = zone(r.rank);
            const name = teamName(league, r.team);
            const fav = favorites.some((f) => f.k === 'team' && f.id === r.team);
            return (
              <tr key={r.team} class={`${picked === r.team ? 'on' : ''} ${fav ? 'fav' : ''}`} onClick={() => onPick(r.team)}>
                <td style={{ '--zone': z ? EDGE[z[3]] : 'transparent' } as any}>{r.rank}</td>
                <th scope="row"><button onClick={(e) => { e.stopPropagation(); onPick(r.team); }}><Badge name={teamName(league, r.team, true)} short={teamName(league, r.team)} nation={info.nations} size={24} /><span>{name}{fav && ' ★'}</span></button></th>
                <td>{r.n}</td>
                <td class="wide-only">{ball ? r.w : `${r.w}-${r.d}-${r.l}`}</td>
                <td>{r.f - r.a > 0 ? '+' : ''}{r.f - r.a}</td>
                <td><b>{ball ? `${r.w}:${r.l}` : r.pts}</b></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {info.zones && <div class="sp-zones">{info.zones.map(([a, , name, k]) => <span key={a}><i style={{ background: EDGE[k] }} />{name}</span>)}</div>}
    </>
  );
}

/** Position after each game day; lower is worse, so the axis runs from first at the top. */
function PlacesChart({ places, teams, color }: { places: { r: number; rank: number }[]; teams: number; color: string }) {
  const [i, setI] = useState<number | null>(null);
  if (places.length < 3) return null;
  const W = 340, H = 150, l = 24, r = 14, t = 10, b = 20;
  const x = (k: number) => l + ((W - l - r) * k) / (places.length - 1);
  const y = (v: number) => t + ((H - t - b) * (v - 1)) / (teams - 1);
  const d = places.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.rank).toFixed(1)}`).join('');
  const pick = (ev: PointerEvent) => {
    const box = (ev.currentTarget as SVGElement).getBoundingClientRect();
    setI(Math.max(0, Math.min(places.length - 1, Math.round((((ev.clientX - box.left) / box.width) * W - l) / ((W - l - r) / (places.length - 1))))));
  };
  const cur = places[i ?? places.length - 1];
  return (
    <div class="scrub">
      <div class="scrub-tip"><strong>{cur.rank}. Platz</strong> nach {cur.r} Spielen</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tabellenplatz im Lauf der Saison" onPointerDown={pick} onPointerMove={(ev) => (ev.buttons || ev.pointerType === 'mouse') && pick(ev)} onPointerLeave={() => setI(null)}>
        {[1, Math.round((teams + 1) / 2), teams].map((v) => <g key={v}><line class="grid" x1={l} x2={W - r} y1={y(v)} y2={y(v)} /><text class="axis" x={l - 5} y={y(v) + 3} text-anchor="end">{v}</text></g>)}
        <path d={d} fill="none" stroke={color} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        <circle cx={x(i ?? places.length - 1)} cy={y(cur.rank)} r="5" fill={color} stroke="var(--story)" stroke-width="2" />
        <text class="axis" x={l} y={H - 5}>1. Spiel</text><text class="axis" x={W - r} y={H - 5} text-anchor="end">{places.length}. Spiel</text>
      </svg>
    </div>
  );
}

/** One team: form, course of the season, and its games. */
function TeamView({ info, data, league, id, onBack }: { info: LeagueInfo; data: SportsData; league: League; id: string; onBack: () => void }) {
  const name = teamName(league, id, true);
  const [a, b] = teamColors(name);
  const now = Date.now();
  const hasTable = info.tableRounds !== 0 && !info.groups;
  const counted = useMemo(() => league.games.filter((g) => !info.tableRounds || g.r <= info.tableRounds), [league]);
  const row = useMemo(() => (hasTable ? tableOf(counted, info.points).find((r) => r.team === id) : null), [counted, id]);
  const places = useMemo(() => (hasTable ? placesOf(counted, info.points, id) : []), [counted, id]);
  const all = LEAGUES.filter((l) => data.leagues[l.id]?.teams[id]).flatMap((l) => data.leagues[l.id].games.filter((g) => g.h === id || g.a === id).map((game) => ({ l, game }))).sort((p, q) => p.game.t.localeCompare(q.game.t));
  const next = all.filter((x) => !x.game.done && Date.parse(x.game.t) > now - 4 * 3600000).slice(0, 4);
  const last = all.filter((x) => x.game.done).slice(-6).reverse();
  return (
    <>
      <div class="sp-team-hero" style={{ '--sp-a': a, '--sp-b': b } as any}>
        <button class="sp-team-back" onClick={onBack}>‹ {info.name}</button>
        <div class="sp-team-row"><h2>{name}</h2><FavButton fav={{ k: 'team', id }} name={name} /></div>
        {row && (
          <dl class="sp-facts">
            <div><dt>Platz</dt><dd>{row.rank}</dd></div>
            <div><dt>{info.points === 'basketball' ? 'Siege' : 'Punkte'}</dt><dd>{info.points === 'basketball' ? row.w : row.pts}</dd></div>
            <div><dt>{info.points === 'basketball' ? 'Körbe' : 'Tore'}</dt><dd>{row.f}:{row.a}</dd></div>
            <div><dt>Form</dt><dd class="sp-form">{row.form.map((f, i) => <i key={i} class={`f-${f}`}>{f}</i>)}</dd></div>
          </dl>
        )}
      </div>
      {places.length > 2 && <Panel title="Weg durch die Saison" sub="Tabellenplatz nach jedem Spiel"><PlacesChart places={places} teams={Object.keys(league.teams).length} color="var(--accent-c)" /></Panel>}
      {next.length > 0 && <Panel title="Nächste Spiele"><div class="sp-list flat">{next.map(({ l, game }) => <GameRow key={game.id} info={l} league={data.leagues[l.id]} game={game} showLeague />)}</div></Panel>}
      {last.length > 0 && <Panel title="Letzte Spiele"><div class="sp-list flat">{last.map(({ l, game }) => <GameRow key={game.id} info={l} league={data.leagues[l.id]} game={game} showLeague />)}</div></Panel>}
    </>
  );
}

interface Scorer { goalGetterId: number; goalGetterName: string; goalCount: number }
function Scorers({ info, season }: { info: LeagueInfo; season: number }) {
  const [list, setList] = useState<Scorer[] | null | undefined>(undefined);
  useEffect(() => { setList(undefined); api<Scorer[]>(`getgoalgetters/${info.api}/${season}`).then(setList).catch(() => setList(null)); }, [info.id]);
  if (list === null) return null;
  const top = (list ?? []).filter((s) => s.goalGetterName).sort((a, b) => b.goalCount - a.goalCount).slice(0, 10);
  return (
    <Panel title="Torjägerliste">
      {!list ? <p class="muted small">Lädt …</p> : (
        <ol class="sp-bars">{top.map((s) => <li key={s.goalGetterId}><span class="sp-bars-name">{s.goalGetterName}</span><span class="sp-bars-track"><i style={{ width: `${(s.goalCount / top[0].goalCount) * 100}%` }} /></span><b>{s.goalCount}</b></li>)}</ol>
      )}
    </Panel>
  );
}

/** Attack and defence of all teams in one picture: the better, the further to the top right. */
function Strength({ rows, league, info, onPick }: { rows: Row[]; league: League; info: LeagueInfo; onPick: (id: string) => void }) {
  const list = rows.filter((r) => r.n);
  const [on, setOn] = useState<string>(list[0]?.team ?? '');
  if (list.length < 6) return null;
  const W = 340, H = 270, p = 30;
  const per = list.map((r) => ({ r, f: r.f / r.n, a: r.a / r.n }));
  const span = (v: number[]) => { const lo = Math.min(...v), hi = Math.max(...v), m = (hi - lo) * 0.08 || 1; return [lo - m, hi + m]; };
  const [f0, f1] = span(per.map((x) => x.f)), [a0, a1] = span(per.map((x) => x.a));
  const x = (v: number) => p + ((W - p - 14) * (v - f0)) / (f1 - f0), y = (v: number) => 12 + ((H - 12 - p) * (v - a0)) / (a1 - a0);
  const word = info.points === 'basketball' ? 'Punkte' : 'Tore';
  const cur = per.find((q) => q.r.team === on) ?? per[0];
  return (
    <Panel title="Angriff und Abwehr" sub={`${word} pro Spiel, ganz oben rechts stehen die Stärksten`}>
      <div class="scrub-tip"><strong>{teamName(league, cur.r.team, true)}</strong>: {num(cur.f, 1)} erzielt, {num(cur.a, 1)} kassiert. <button class="sp-link" onClick={() => onPick(cur.r.team)}>Zum Team</button></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Angriff und Abwehr aller Teams">
        <line class="grid" x1={x((f0 + f1) / 2)} x2={x((f0 + f1) / 2)} y1="12" y2={H - p} /><line class="grid" x1={p} x2={W - 14} y1={y((a0 + a1) / 2)} y2={y((a0 + a1) / 2)} />
        <text class="axis" x={W - 14} y={H - 10} text-anchor="end">mehr {word} →</text><text class="axis" transform={`translate(12 12) rotate(-90)`} text-anchor="end">weniger Gegentreffer →</text>
        {[...per].sort((q, w) => Number(q.r.team === on) - Number(w.r.team === on)).map((q) => {
          const [c1, c2] = teamColors(teamName(league, q.r.team, true));
          const gid = `g${q.r.team.replace(/\W/g, '')}`;
          return (
            <g key={q.r.team} class="sp-dot" role="button" tabIndex={0} aria-label={teamName(league, q.r.team, true)} onClick={() => setOn(q.r.team)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOn(q.r.team); } }}>
              <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0.45" stop-color={c1} /><stop offset="1" stop-color={c2} /></linearGradient></defs>
              <circle cx={x(q.f)} cy={y(q.a)} r="16" fill="transparent" /><circle cx={x(q.f)} cy={y(q.a)} r={q.r.team === on ? 11 : 8} fill={`url(#${gid})`} stroke="var(--story)" stroke-width="2" />
              {q.r.team === on && <text class="axis strong" x={Math.max(50, Math.min(W - 50, x(q.f)))} y={y(q.a) > 40 ? y(q.a) - 16 : y(q.a) + 24} text-anchor="middle">{teamName(league, q.r.team)}</text>}
            </g>
          );
        })}
      </svg>
    </Panel>
  );
}

function Stats({ info, league, rows, season, onPick }: { info: LeagueInfo; league: League; rows: Row[]; season: number; onPick: (id: string) => void }) {
  const done = league.games.filter((g) => g.done && g.s);
  const n = done.length;
  if (!n) return <p class="muted small sp-none">Noch keine Spiele in dieser Saison.</p>;
  const home = done.filter((g) => g.s![0] > g.s![1]).length, away = done.filter((g) => g.s![0] < g.s![1]).length, draw = n - home - away;
  const goals = done.reduce((s, g) => s + g.s![0] + g.s![1], 0);
  const big = [...done].sort((a, b) => Math.abs(b.s![0] - b.s![1]) - Math.abs(a.s![0] - a.s![1]))[0];
  const pct = (v: number) => Math.round((v / n) * 100);
  return (
    <>
      <Panel title="Die Saison in Zahlen" sub={`${n} gespielte Partien`}>
        <dl class="sp-facts plain">
          <div><dt>{info.points === 'basketball' ? 'Punkte' : 'Tore'} pro Spiel</dt><dd>{num(goals / n, 1)}</dd></div>
          <div><dt>Heimsiege</dt><dd>{pct(home)} %</dd></div>
          <div><dt>Höchster Sieg</dt><dd>{big.s!.join(':')}<small>{teamName(league, big.h)} – {teamName(league, big.a)}</small></dd></div>
        </dl>
        <div class="sp-split" role="img" aria-label={`${pct(home)} Prozent Heimsiege, ${pct(draw)} Prozent Unentschieden, ${pct(away)} Prozent Auswärtssiege`}>
          {[['Heim', home, 'var(--accent-c)'], ['Unentschieden', draw, 'var(--muted)'], ['Auswärts', away, 'color-mix(in srgb, var(--accent-c) 45%, var(--story))']].filter(([, v]) => v).map(([l, v, c]) => <span key={l as string} style={{ flexGrow: v as number, background: c as string }} />)}
        </div>
        <div class="sp-zones"><span><i style={{ background: 'var(--accent-c)' }} />Heim {home}</span>{draw > 0 && <span><i style={{ background: 'var(--muted)' }} />Unentschieden {draw}</span>}<span><i style={{ background: 'color-mix(in srgb, var(--accent-c) 45%, var(--story))' }} />Auswärts {away}</span></div>
      </Panel>
      {info.scorers && <Scorers info={info} season={season} />}
      {rows.length > 0 && <Strength rows={rows} league={league} info={info} onPick={onPick} />}
    </>
  );
}

/** Football, ice hockey, handball and basketball: choose a league, then games, table or statistics. */
export function LeagueSport({ sport, data, league: wanted, team: wantedTeam, favorites }: { sport: SportId; data: SportsData; league?: string; team?: string; favorites: Favorite[] }) {
  const leagues = useMemo(() => {
    const fav = (id: string) => favorites.some((f) => f.k === 'league' && f.id === id);
    return LEAGUES.filter((l) => l.sport === sport && data.leagues[l.id]?.games.length).sort((a, b) => Number(fav(b.id)) - Number(fav(a.id)));
  }, [sport, data, favorites]);
  const [id, setId] = useState(wanted ?? leagues[0]?.id ?? '');
  const [part, setPart] = useState<'games' | 'table' | 'stats'>('games');
  const [team, setTeam] = useState<string | undefined>(wantedTeam);
  useEffect(() => { if (wanted) { setId(wanted); setTeam(wantedTeam); } }, [wanted, wantedTeam]);
  const info = leagueById(id) ?? leagues[0];
  const league = info && data.leagues[info.id];
  const counted = useMemo(() => league?.games.filter((g) => !info.tableRounds || g.r <= info.tableRounds) ?? [], [league, info]);
  const rows = useMemo(() => (info && info.tableRounds !== 0 && !info.groups ? tableOf(counted, info.points, Object.keys(league.teams)) : []), [counted, info]);
  if (!info || !league) return <p class="muted small sp-none">Für diese Sportart liegen gerade keine Spiele vor.</p>;
  const shownPart = part === 'table' && info.tableRounds === 0 ? 'games' : part;
  const intl = leagues.filter((l) => l.intl), german = leagues.filter((l) => !l.intl);
  const chips = (list: LeagueInfo[]) => list.map((l) => <button key={l.id} class={`topic ${l.id === info.id ? 'on' : ''}`} aria-pressed={l.id === info.id} onClick={() => { setId(l.id); setTeam(undefined); }}>{l.name}{data.leagues[l.id].games.some((g) => isLive(g)) && <i class="sp-live" aria-label="läuft" />}</button>);
  return (
    <>
      <div class="sp-leagues">
        <div class="sp-pills" role="group" aria-label="Deutschland">{chips(german)}</div>
        {intl.length > 0 && <div class="sp-pills" role="group" aria-label="International"><span class="sp-pills-label">International</span>{chips(intl)}</div>}
      </div>
      {team && league.teams[team] ? <TeamView key={team} info={info} data={data} league={league} id={team} onBack={() => setTeam(undefined)} /> : (
        <>
          <div class="sp-league-head"><h2 class="section-title">{info.name}</h2><FavButton fav={{ k: 'league', id: info.id }} name={info.name} /></div>
          <div class="segments glass sp-parts" role="tablist" aria-label="Ansicht">
            {([['games', 'Spiele'], ...(info.tableRounds !== 0 ? [['table', 'Tabelle']] : []), ['stats', 'Statistik']] as [typeof part, string][]).map(([v, n]) => <button key={v} role="tab" aria-selected={shownPart === v} class={shownPart === v ? 'on' : ''} onClick={() => setPart(v)}>{n}</button>)}
          </div>
          {shownPart === 'games' && <Games key={info.id} info={info} league={league} />}
          {shownPart === 'table' && (info.groups
            ? GROUP_ROUNDS(league, info).map(([r, name]) => <Panel key={r} title={name}><Table info={info} rows={tableOf(league.games.filter((g) => g.r === Number(r)), info.points)} league={league} onPick={setTeam} favorites={favorites} /></Panel>)
            : <Panel><Table info={info} rows={rows} league={league} onPick={setTeam} favorites={favorites} /></Panel>)}
          {shownPart === 'stats' && <Stats key={info.id} info={info} league={league} rows={rows} season={data.season} onPick={setTeam} />}
        </>
      )}
    </>
  );
}
