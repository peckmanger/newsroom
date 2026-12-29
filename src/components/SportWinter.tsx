import { useMemo, useState } from 'preact/hooks';
import { HILLS, hillById } from '../hillinfo';
import { flag, isoDay, nationName, SPORTS, startOf, TOUR, type Placing, type Race, type SportsData, type Winter } from '../sports';
import courses from '../data/courses.json';
import { clock, dayName, dayOf, genderName, LazyHill, Panel, Pills, RaceRow, tourStop, useFavorites } from './Sport';

const DAY = 86400000;
const keyOf = (r: Race) => `${r.d}${r.g}${r.k}${r.l}`;
const useNations = () => { const { favorites } = useFavorites(); const n = favorites.filter((f) => f.k === 'nation').map((f) => f.id); return n.length ? n : ['GER']; };
const pointsText = (v: string) => v.replace('.', ',');

/** The first three on their steps, in the order they stand there. */
export function Podium({ top }: { top: Placing[] }) {
  const on = [2, 1, 3].map((r) => top.filter((p) => p.r === r));
  return (
    <div class="sp-podium">
      {on.map((list, i) => {
        const place = [2, 1, 3][i];
        return (
          <div key={place} class={`sp-step s${place}`}>
            {list.map((p) => <div key={p.n + p.c} class="sp-step-who"><span class="sp-flag">{flag(p.c)}</span><b>{p.team ? nationName(p.c) : p.n}</b>{p.team && <small>{p.n.split(', ').map((x) => x.split(' ').at(-1)).join(', ')}</small>}</div>)}
            <div class="sp-step-box"><span>{place}</span></div>
          </div>
        );
      })}
    </div>
  );
}

/** Winner, podium and, where volunteers entered it, the top ten with gaps. */
function Result({ race, sport }: { race: Race; sport: Winter }) {
  const nations = useNations();
  const rest = race.top.filter((p) => p.r > 3);
  const best = race.top[0];
  const detail = (p: Placing) => (sport === 'jumping' ? (p.v ? `${pointsText(p.v)} P.` : '') : p.gap ? pointsText(p.gap) : p.v ? pointsText(p.v) : '');
  return (
    <>
      <Podium top={race.top} />
      {race.top.some((p) => detail(p)) && (
        <ol class="sp-result">
          {race.top.map((p) => <li key={p.r + p.n} class={nations.includes(p.c) ? 'mine' : ''}><span>{p.r}</span><span>{flag(p.c)} {p.n}</span>{p.s && <small title="Schießfehler">{p.s.split('+').reduce((s, x) => s + Number(x), 0)} Fehler</small>}<b>{detail(p)}</b></li>)}
        </ol>
      )}
      {!rest.length && best && <p class="muted small">Bisher sind nur die ersten drei eingetragen.</p>}
    </>
  );
}

// ---- Biathlon courses ----

type Course = { lines: number[][][]; range: number[][] | null; low: number; high: number };
const COURSES = courses as Record<string, Course>;
export const VENUES: [id: string, match: RegExp, name: string, country: string][] = [
  ['pokljuka', /pokljuka/i, 'Pokljuka', 'SLO'], ['ruhpolding', /ruhpolding/i, 'Ruhpolding', 'GER'], ['antholz', /antholz/i, 'Antholz', 'ITA'], ['otepaa', /otep/i, 'Otepää', 'EST'], ['oberhof', /oberhof/i, 'Oberhof', 'GER'], ['oestersund', /stersund/i, 'Östersund', 'SWE'], ['oslo', /oslo|holmenkollen/i, 'Oslo', 'NOR']
];

/** Satellite picture of a stadium with the mapped ski trails; colour shows the height above the lowest point. */
export function CourseMap({ id }: { id: string }) {
  const c = COURSES[id];
  const venue = VENUES.find((v) => v[0] === id)!;
  const t = (h: number) => (h - c.low) / Math.max(1, c.high - c.low);
  const color = (v: number) => `hsl(${(205 - 190 * v).toFixed(0)} 95% ${(56 + 4 * v).toFixed(0)}%)`;
  const range = c.range && [c.range.reduce((s, q) => s + q[0], 0) / c.range.length, c.range.reduce((s, q) => s + q[1], 0) / c.range.length];
  return (
    <figure class="sp-course">
      <svg viewBox="110 110 780 780" role="img" aria-label={`Satellitenbild mit den Loipen am Biathlonstadion ${venue[2]}`}>
        <image href={`${import.meta.env.BASE_URL}sport/${id}.webp`} x="0" y="0" width="1000" height="1000" />
        <g key={id} class="sp-tracks">
          {c.lines.map((l, i) => <polyline key={`b${i}`} class="under" points={l.map((q) => `${q[0]},${q[1]}`).join(' ')} />)}
          {c.lines.map((l, i) => l.slice(1).map((q, k) => <line key={`${i}-${k}`} x1={l[k][0]} y1={l[k][1]} x2={q[0]} y2={q[1]} stroke={color(t((q[2] + l[k][2]) / 2))} />))}
        </g>
        {c.range && <polygon class="sp-range" points={c.range.map((q) => q.join(',')).join(' ')} />}
        {range && <g transform={`translate(${range[0]} ${range[1]})`}><circle r="19" fill="#111" stroke="#fff" stroke-width="4" /><circle r="9" fill="none" stroke="#fff" stroke-width="4" /><text class="sp-map-label" x="32" y="9">Schießstand</text></g>}
        <g transform="translate(140 858)"><line x2="125" y2="0" stroke="#fff" stroke-width="6" stroke-linecap="round" /><text class="sp-map-label small" x="0" y="-14">200 m</text></g>
      </svg>
      <figcaption>
        <span class="sp-height"><i style={{ background: `linear-gradient(90deg, ${[0, 0.33, 0.66, 1].map(color).join(', ')})` }} /><span>{c.low} m</span><span>{c.high} m</span></span>
        <span class="muted small">Die Loipen rund um das Stadion, gefärbt nach Höhe. Welche Runde ein Rennen nutzt, ist in den Karten nicht verzeichnet. Karte: © OpenStreetMap-Mitwirkende (ODbL), über Overture Maps. Bild: enthält veränderte Copernicus-Sentinel-Daten 2025/26.</span>
      </figcaption>
    </figure>
  );
}

function Courses({ races }: { races: Race[] }) {
  const today = isoDay(Date.now());
  const next = races.filter((r) => r.d >= today).map((r) => VENUES.find((v) => v[1].test(r.p))?.[0]).find(Boolean) ?? 'ruhpolding';
  const [id, setId] = useState(next);
  const stop = races.filter((r) => VENUES.find((v) => v[0] === id)![1].test(r.p));
  return (
    <Panel title="Die Strecken" sub={stop.length ? `${VENUES.find((v) => v[0] === id)![2]}, ${range(stop)}` : undefined}>
      <Pills label="Ort" value={id} onChange={setId} options={VENUES.map(([v, , name, c]) => [v, `${flag(c)} ${name}`])} />
      <CourseMap id={id} />
    </Panel>
  );
}

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const range = (l: Race[]) => (l[0].d === l[l.length - 1].d ? short(l[0].d) : `${short(l[0].d)} bis ${short(l[l.length - 1].d)}`);

// ---- Podiums by nation ----

function Nations({ races }: { races: Race[] }) {
  const mine = useNations();
  const rows = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const r of races) if (r.k !== 'quali') for (const p of r.top) if (p.r <= 3) { const x = m.get(p.c) ?? [0, 0, 0]; x[p.r - 1]++; m.set(p.c, x); }
    return [...m].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1] || b[1][2] - a[1][2]).map(([c, v]) => ({ c, v, sum: v[0] + v[1] + v[2] }));
  }, [races]);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.sum));
  const shown = rows.filter((r, i) => i < 7 || mine.includes(r.c));
  return (
    <Panel title="Podestplätze nach Nation" sub="Diese Saison, Männer, Frauen und Teams">
      <ol class="sp-nations">
        {shown.map((r) => (
          <li key={r.c} class={mine.includes(r.c) ? 'mine' : ''}>
            <span class="sp-nations-name">{flag(r.c)} {nationName(r.c)}</span>
            <span class="sp-nations-bar" role="img" aria-label={`${r.v[0]} erste, ${r.v[1]} zweite, ${r.v[2]} dritte Plätze`}><span style={{ width: `${(r.sum / max) * 100}%` }}>{r.v.map((v, i) => (v ? <i key={i} class={`m${i + 1}`} style={{ flexGrow: v }}>{v}</i> : null))}</span></span>
            <b>{r.sum}</b>
          </li>
        ))}
      </ol>
      <div class="sp-zones"><span><i class="m1" />Erster</span><span><i class="m2" />Zweiter</span><span><i class="m3" />Dritter</span></div>
    </Panel>
  );
}

// ---- Vierschanzentournee ----

const at = (s: string) => Date.parse(`${s}:00+01:00`);

/** The four hills in 3D with programme and results of each stop. */
/** `brief` leaves out the podiums where the page lists the results anyway. */
export function TourBlock({ data, brief }: { data: SportsData; brief?: boolean }) {
  const now = Date.now();
  const [id, setId] = useState<string>(tourStop(now).id);
  const hill = hillById(id)!;
  const stop = TOUR.find((s) => s.id === id)!;
  const near = (r: Race) => r.p === stop.name && Math.abs(Date.parse(r.d) - Date.parse(stop.day)) < 3 * DAY;
  const races = data.winter.jumping.filter(near);
  const men = races.find((r) => r.g === 'm' && r.k === 'single'), quali = races.find((r) => r.g === 'm' && r.k === 'quali'), women = races.find((r) => r.g === 'w' && r.k === 'single');
  const jumps = data.tour[stop.page] ?? [];
  const far = jumps.flatMap((j) => j.j.map((m) => ({ m, n: j.n, c: j.c }))).filter((x): x is { m: number; n: string; c: string } => !!x.m).sort((a, b) => b.m - a.m)[0];
  const programme = [['Qualifikation Männer', at(stop.quali), quali], ['Springen Männer', at(stop.start), men], ['Springen Frauen', at(stop.women), women]].sort((a, b) => (a[1] as number) - (b[1] as number)) as [string, number, Race | undefined][];
  return (
    <>
      <Pills label="Schanze" value={id} onChange={setId} options={HILLS.map((h) => [h.id, h.place.split('-')[0]])} />
      <section class="sp-hill" key={id}>
        <LazyHill id={id} jump={far?.m ?? null} />
        <div class="sp-hill-text"><h2>{hill.name}</h2><p>{hill.place}. {hill.about}</p></div>
        <dl class="sp-facts plain">
          <div><dt>Konstruktionspunkt</dt><dd>{hill.k} m</dd></div>
          <div><dt>Hillsize</dt><dd>{hill.hs} m</dd></div>
          <div><dt>Anlauf</dt><dd>{String(hill.inrun).replace('.', ',')} m</dd></div>
          <div><dt>Schanzenrekord</dt><dd>{hill.record}<small>{hill.recordBy}</small></dd></div>
        </dl>
        <p class="muted small sp-hill-note">{far ? `Orange: der weiteste Sprung, ${String(far.m).replace('.', ',')} Meter von ${far.n}. Die Flugkurve ist gezeichnet, nicht gemessen. ` : ''}Mit dem Finger seitlich drehen. Profil nach den Maßen der Schanze, Gelände nach echten Höhendaten, Turm vereinfacht.</p>
      </section>
      <Panel title="Programm" sub={stop.name}>
        <ul class="sp-programme">
          {programme.map(([name, t, r]) => { const w = r?.top.find((p) => p.r === 1); return <li key={name} class={w || t + 2.5 * 3600000 < now ? 'past' : ''}><span>{name}</span><span>{w ? <>{flag(w.c)} {w.n}</> : `${dayName(t)}, ${clock(t)} Uhr`}</span></li>; })}
        </ul>
      </Panel>
      {jumps.length > 0 ? (
        <Panel title="Springen der Männer" sub="Die besten zehn mit beiden Weiten">
          <JumpChart jumps={jumps} k={hill.k} hs={hill.hs} />
        </Panel>
      ) : !brief && men && men.top.length > 0 && <Panel title="Springen der Männer" sub={dayOf(men.d)}><Result race={men} sport="jumping" /></Panel>}
      {!brief && women && women.top.length > 0 && <Panel title="Springen der Frauen" sub={dayOf(women.d)}><Result race={women} sport="jumping" /></Panel>}
      {!men?.top.length && !women?.top.length && !jumps.length && now > at(stop.quali) && <p class="muted small sp-none">Das Ergebnis steht hier, sobald es eingetragen ist.</p>}
    </>
  );
}

/** Both jumps of the top ten on a metre scale with K point and hill size. */
function JumpChart({ jumps, k, hs }: { jumps: SportsData['tour'][string]; k: number; hs: number }) {
  const mine = useNations();
  const all = jumps.flatMap((j) => j.j).filter((x): x is number => x != null);
  const lo = Math.min(k - 8, ...all) - 3, hi = Math.max(hs + 3, ...all) + 3;
  const x = (m: number) => `${((m - lo) / (hi - lo)) * 100}%`;
  return (
    <>
      <div class="sp-jumps">
        <div class="sp-jumps-scale"><span style={{ left: x(k) }}>K {k}</span><span style={{ left: x(hs) }}>HS {hs}</span></div>
        {jumps.slice(0, 10).map((j) => (
          <div key={j.r + j.n} class={`sp-jump ${mine.includes(j.c) ? 'mine' : ''}`}>
            <span class="sp-jump-name">{j.r}. {flag(j.c)} {j.n}</span><b>{j.v != null ? j.v.toLocaleString('de-DE', { minimumFractionDigits: 1 }) : ''}</b>
            <span class="sp-jump-track"><u style={{ left: x(k) }} /><u style={{ left: x(hs) }} />{j.j.map((m, i) => m != null && <i key={i} class={`j${i + 1}`} style={{ left: x(m) }} title={`${m} m`}><em>{String(m).replace('.', ',')}</em></i>)}</span>
          </div>
        ))}
      </div>
      <div class="sp-zones"><span><i class="j1" />1. Sprung</span><span><i class="j2" />2. Sprung</span><span>Weite in Metern, rechts die Gesamtpunkte</span></div>
    </>
  );
}

// ---- Page of a winter sport ----

export function WinterSport({ sport, data }: { sport: Winter; data: SportsData }) {
  const races = data.winter[sport] ?? [];
  const today = isoDay(Date.now());
  const [g, setG] = useState<'all' | 'm' | 'w' | 'x'>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const list = races.filter((r) => g === 'all' || r.g === g);
  const done = list.filter((r) => r.top.length && r.k !== 'quali');
  const lastDays = [...new Set(done.map((r) => r.d))].slice(-6);
  const recent = done.filter((r) => lastDays.includes(r.d)).reverse();
  const shown = recent.find((r) => keyOf(r) === picked) ?? recent[0];
  const next = list.filter((r) => !r.top.length && !r.off && r.d >= today);
  const first = next.find((r) => r.k !== 'quali') ?? next[0];
  const start = first && startOf(first, sport);
  const info = SPORTS.find((s) => s.winter === sport)!;
  // The calendar, one entry per stop of the World Cup.
  const stops = useMemo(() => {
    const out: { p: string; c: string; races: Race[] }[] = [];
    for (const r of [...races].sort((a, b) => a.d.localeCompare(b.d))) {
      const s = out.filter((x) => x.p === r.p && Math.abs(Date.parse(r.d) - Date.parse(x.races.at(-1)!.d)) < 5 * DAY).at(-1);
      if (s) s.races.push(r); else out.push({ p: r.p, c: r.c, races: [r] });
    }
    return out;
  }, [races]);
  const [open, setOpen] = useState<number | null>(null);
  const from = Math.max(0, stops.findIndex((s) => s.races.at(-1)!.d >= today));
  const [all, setAll] = useState(false);
  const days = first ? Math.round((Date.parse(first.d) - Date.parse(today)) / DAY) : 0;
  return (
    <>
      <Pills label="Wettbewerbe" value={g} onChange={(v) => { setG(v); setPicked(null); }} options={[['all', 'Alle'], ['w', 'Frauen'], ['m', 'Männer'], ...(races.some((r) => r.g === 'x') ? [['x', 'Mixed'] as ['x', string]] : [])]} />
      {first && (
        <section class="sp-next" style={{ '--sp-a': info.color, '--sp-b': info.to } as any}>
          <span class="sp-next-kicker">Als Nächstes{days > 1 ? ` · in ${days} Tagen` : ''}</span>
          <span class="sp-next-title">{first.l} {genderName(first)}</span>
          <span class="sp-next-sub">{flag(first.c)} {first.p} · {dayOf(first.d)}{start ? `, ${clock(start)} Uhr` : ''}</span>
          {next.filter((r) => r !== first && r.d <= isoDay(Date.parse(first.d) + 3 * DAY)).slice(0, 4).map((r) => { const t = startOf(r, sport); return <span key={keyOf(r) + r.p} class="sp-next-row"><span>{r.l} {genderName(r)}</span><span>{dayOf(r.d)}{t ? `, ${clock(t)}` : ''}</span></span>; })}
        </section>
      )}
      {sport === 'jumping' && isoDay(Date.now()) >= '2026-12-26' && isoDay(Date.now()) <= '2027-01-08' && <><h2 class="section-title">Vierschanzentournee</h2><TourBlock data={data} brief /></>}
      {shown && (
        <Panel title="Ergebnisse" sub={`${shown.l} ${genderName(shown)}, ${shown.p}, ${dayOf(shown.d)}`}>
          <select class="select sp-select" aria-label="Rennen wählen" value={keyOf(shown)} onChange={(e) => setPicked(e.currentTarget.value)}>
            {recent.map((r) => <option key={keyOf(r)} value={keyOf(r)}>{short(r.d)}: {r.l} {genderName(r)}, {r.p}</option>)}
          </select>
          <Result race={shown} sport={sport} />
        </Panel>
      )}
      {sport === 'biathlon' && <Courses races={races} />}
      <Nations races={races} />
      {sport === 'jumping' && !(today >= '2026-12-26' && today <= '2027-01-08') && <><h2 class="section-title">Die Schanzen der Tournee</h2><TourBlock data={data} brief /></>}
      <Panel title="Kalender" sub={`Weltcup ${data.season}/${String(data.season + 1).slice(2)}`}>
        <ol class="sp-stops">
          {stops.map((s, i) => {
            if (!all && (i < from - 1 || i > from + 5)) return null;
            const past = s.races.at(-1)!.d < today, now = !past && s.races[0].d <= today;
            const wins = s.races.filter((r) => r.k !== 'quali').flatMap((r) => r.top.filter((p) => p.r === 1).map((p) => p.c));
            return (
              <li key={s.p + s.races[0].d} class={`${past ? 'past' : ''} ${now ? 'now' : ''}`}>
                <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}><span class="sp-stops-dot" /><span class="sp-stops-name">{flag(s.c)} {s.p}</span><span class="muted small">{wins.length ? wins.slice(0, 6).map(flag).join(' ') : range(s.races)}</span></button>
                {open === i && <div class="sp-list flat">{s.races.map((r) => <RaceRow key={keyOf(r)} race={r} sport={sport} />)}</div>}
              </li>
            );
          })}
        </ol>
        {stops.length > 7 && <button class="sp-more" onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : 'Ganze Saison zeigen'}</button>}
      </Panel>
    </>
  );
}
