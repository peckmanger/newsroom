import { useSwipeBack } from '../swipe';
import { Illustration, SectionHero, type Art } from './Hero';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconBack } from './Icons';

/** feeds/energy.json, built by scripts/fetch-energy.mjs from Energy-Charts (Fraunhofer ISE, CC BY 4.0). */
export interface Energy {
  at: number;
  // mix.share and renShare are shares of consumption (load), so they can exceed 100 %.
  mix?: { t: number[]; groups: Record<string, (number | null)[]>; share: number | null };
  renShare?: [string, number][];
  installed?: { year: string; solar: number | null; windOn: number | null; windOff: number | null }[];
}

/** Stacking order and colours (checked for colour-blind separation; labels and gaps carry identity too). */
export const SOURCES: [id: string, name: string, color: string][] = [
  ['wind', 'Wind', '#2a78d6'],
  ['solar', 'Solar', '#d4a000'],
  ['hydro', 'Wasser', '#8a63d2'],
  ['bio', 'Biomasse', '#3f9e4d'],
  ['gas', 'Erdgas', '#e0602a'],
  ['coal', 'Steinkohle', '#4d5fa3'],
  ['lignite', 'Braunkohle', '#a5612f'],
  ['other', 'Sonstige', '#9aa0a6']
];
const GREEN = new Set(['wind', 'solar', 'hydro', 'bio']);

let cache: Promise<Energy | null> | null = null;
export const loadEnergy = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/energy.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

const num = (v: number, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const hour = (s: number) => new Date(s * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayOf = (s: number) => new Date(s * 1000).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/** Latest hour that has values for all groups that report at all. */
function latest(mix: NonNullable<Energy['mix']>) {
  for (let i = mix.t.length - 1; i >= 0; i--) if (SOURCES.some(([id]) => mix.groups[id]?.[i] != null)) return i;
  return -1;
}

/** Renewable share of generation in hour i, in percent (0 to 100). */
export function shareAt(mix: NonNullable<Energy['mix']>, i: number) {
  let all = 0, green = 0;
  for (const [id] of SOURCES) { const v = mix.groups[id]?.[i] ?? 0; all += v; if (GREEN.has(id)) green += v; }
  return all ? (green / all) * 100 : null;
}

export function useEnergy() {
  const [e, setE] = useState<Energy | null | undefined>(undefined);
  useEffect(() => void loadEnergy().then(setE), []);
  return e;
}

/** One line for the Energie tile on Top-News: the renewable share of generation, as in the ring. */
export function EnergyLine() {
  const e = useEnergy();
  const i = e?.mix ? latest(e.mix) : -1;
  const share = e?.mix && i >= 0 ? shareAt(e.mix, i) : null;
  return <>{share != null ? `${num(share, 0)} % erneuerbar` : 'Strom und Ausbau'}</>;
}

/** A plot with a scrub line: touch or hover picks the nearest column and shows `tip(i)` above. */
function Scrub({ n, w, h, pad, tip, children, label }: { n: number; w: number; h: number; pad: [number, number, number, number]; tip: (i: number) => ComponentChildren; children: ComponentChildren; label: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [i, setI] = useState<number | null>(null);
  const [t, r, b, l] = pad;
  const x = (k: number) => l + ((w - l - r) * (n <= 1 ? 0.5 : k / (n - 1)));
  const pick = (ev: PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * w;
    setI(Math.max(0, Math.min(n - 1, Math.round(((px - l) / (w - l - r)) * (n - 1)))));
  };
  return (
    <div class="scrub">
      <div class="scrub-tip" aria-live="polite">{i != null ? tip(i) : <span class="muted">Zum Ablesen über die Grafik streichen</span>}</div>
      <svg
        ref={ref}
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={label}
        onPointerDown={pick}
        onPointerMove={(ev) => (ev.buttons || ev.pointerType === 'mouse') && pick(ev)}
        onPointerLeave={(ev) => ev.pointerType === 'mouse' && setI(null)}
      >
        {children}
        {i != null && <line class="scrub-line" x1={x(i)} x2={x(i)} y1={t} y2={h - b} />}
      </svg>
    </div>
  );
}

function Legend({ ids }: { ids: string[] }) {
  return (
    <div class="data-legend small">
      {SOURCES.filter(([id]) => ids.includes(id)).map(([id, name, c]) => <span key={id}><i style={{ background: c }} />{name}</span>)}
    </div>
  );
}

function PanelHead({ art, title, unit }: { art: Art; title: string; unit?: string }) {
  return (
    <div class="panel-head">
      <Illustration art={art} class="panel-illu" />
      <div>
        <h2 class="panel-title">{title}</h2>
        {unit && <div class="panel-unit">{unit}</div>}
      </div>
    </div>
  );
}

/** Soft curve through the points (Catmull-Rom as cubic Béziers), without overshooting much. */
export function smooth(pts: [number, number][], t = 0.18) {
  let d = '';
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 2] ?? pts[i - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[i + 1] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const p = (a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  return `M${p(a0)}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
};

/** Generation right now: a ring with the renewable share of generation in the middle, and a labelled list. */
function NowRing({ mix, i }: { mix: NonNullable<Energy['mix']>; i: number }) {
  const share = shareAt(mix, i);
  const rows = SOURCES.map(([id, name, c]) => ({ id, name, c, v: mix.groups[id]?.[i] ?? 0 })).filter((r) => r.v > 0.05);
  const total = rows.reduce((a, r) => a + r.v, 0) || 1;
  const gap = 0.03;
  let a = 0;
  const segs = rows.map((r) => {
    const da = (r.v / total) * Math.PI * 2;
    const seg = { ...r, d: arc(80, 80, 62, a + gap / 2, a + Math.max(da - gap / 2, gap / 2 + 0.001)) };
    a += da;
    return seg;
  });
  return (
    <div class="now-ring">
      <svg viewBox="0 0 160 160" role="img" aria-label={`${share != null ? `${num(share, 0)} % der Erzeugung erneuerbar. ` : ''}${rows.map((r) => `${r.name} ${num(r.v)} Gigawatt`).join(', ')}`}>
        <circle cx="80" cy="80" r="62" class="ring-track" />
        {segs.map((r) => <path key={r.id} d={r.d} stroke={r.c} class="ring-seg" />)}
        {share != null && <text x="80" y="82" class="ring-big">{num(share, 0)} %</text>}
        <text x="80" y="100" class="ring-sub">erneuerbar</text>
      </svg>
      <ul class="ring-list">
        {[...rows].sort((p, q) => q.v - p.v).map((r) => (
          <li key={r.id}><i style={{ background: r.c }} /><span>{r.name}</span><b>{num(r.v)}</b></li>
        ))}
        <li class="ring-total"><span>Zusammen, GW</span><b>{num(total)}</b></li>
      </ul>
    </div>
  );
}

/** Today's mix as stacked areas, hour by hour. */
function MixChart({ mix }: { mix: NonNullable<Energy['mix']> }) {
  const W = 340, H = 200, pad: [number, number, number, number] = [8, 8, 22, 30];
  const n = mix.t.length;
  const ids = SOURCES.map(([id]) => id).filter((id) => mix.groups[id]?.some((v) => v));
  const stacks = useMemo(() => {
    const base = new Array(n).fill(0);
    return ids.map((id) => {
      const lo = [...base];
      const vals = mix.groups[id].map((v) => v ?? 0);
      vals.forEach((v, k) => (base[k] += v));
      return { id, lo, hi: [...base] };
    });
  }, [mix]);
  const top = Math.max(10, ...stacks.at(-1)!.hi);
  const ymax = Math.ceil(top / 10) * 10;
  const x = (k: number) => pad[3] + (W - pad[1] - pad[3]) * (n <= 1 ? 0.5 : k / (n - 1));
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / ymax;
  const area = (lo: number[], hi: number[]) => {
    const top = hi.map((v, k) => [x(k), y(v)] as [number, number]);
    const bottom = lo.map((v, k) => [x(k), y(v)] as [number, number]).reverse();
    return `M${top[0]}${smooth(top)}L${bottom[0]}${smooth(bottom)}Z`;
  };
  const ticks = [0, ymax / 2, ymax];
  const color = Object.fromEntries(SOURCES.map(([id, , c]) => [id, c]));
  const nameOf = Object.fromEntries(SOURCES.map(([id, nm]) => [id, nm]));
  return (
    <>
      <Scrub
        n={n} w={W} h={H} pad={pad} label="Strommix nach Stunden"
        tip={(k) => (
          <span class="tip-rows">
            <strong>{dayOf(mix.t[k])}, {hour(mix.t[k])}</strong>
            {[...ids].reverse().map((id) => (mix.groups[id][k] ?? 0) > 0.05 && <span key={id}><i style={{ background: color[id] }} />{nameOf[id]} {num(mix.groups[id][k] ?? 0)}</span>)}
          </span>
        )}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
            <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v.toLocaleString('de-DE')}</text>
          </g>
        ))}
        {stacks.map((s) => <path key={s.id} d={area(s.lo, s.hi)} fill={color[s.id]} class="stack" />)}
        {mix.t.map((s, k) => (new Date(s * 1000).getHours() % 6 === 0 ? <text key={s} class="axis" x={x(k)} y={H - 6} text-anchor="middle">{hour(s).slice(0, 2)}</text> : null))}
      </Scrub>
      <Legend ids={ids} />
    </>
  );
}

function ShareChart({ rows }: { rows: [string, number][] }) {
  const W = 340, H = 150, pad: [number, number, number, number] = [8, 8, 20, 30];
  const n = rows.length;
  const bw = (W - pad[1] - pad[3]) / n;
  // Share of consumption: a windy day can go above 100 %.
  const ymax = Math.max(100, ...rows.map(([, v]) => v));
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / ymax;
  const avg = rows.reduce((a, [, v]) => a + v, 0) / n;
  return (
    <Scrub n={n} w={W} h={H} pad={[pad[0], pad[1] + bw / 2, pad[2], pad[3] + bw / 2]} label="Anteil erneuerbarer Energien am Stromverbrauch, letzte 30 Tage" tip={(k) => <span><strong>{shortDate(rows[k][0])}</strong> · {num(rows[k][1], 1)} % erneuerbar</span>}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
          <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v.toLocaleString('de-DE')}</text>
        </g>
      ))}
      <defs>
        <linearGradient id="share-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22c55e" /><stop offset="1" stop-color="#0d9488" /></linearGradient>
      </defs>
      {rows.map(([d, v], k) => <rect key={d} x={pad[3] + k * bw + 1.5} y={y(v)} width={Math.max(1, bw - 3)} height={y(0) - y(v)} rx={Math.min(4, (bw - 3) / 2)} fill="url(#share-g)" opacity={k === n - 1 ? 1 : 0.8} />)}
      <line class="avg-line" x1={pad[3]} x2={W - pad[1]} y1={y(avg)} y2={y(avg)} />
      <text class="axis strong" x={W - pad[1]} y={y(avg) - 4} text-anchor="end">Ø {num(avg, 0)} %</text>
      <text class="axis" x={pad[3]} y={H - 5}>{shortDate(rows[0][0])}</text>
      <text class="axis" x={W - pad[1]} y={H - 5} text-anchor="end">{shortDate(rows[n - 1][0])}</text>
    </Scrub>
  );
}

function InstalledChart({ rows }: { rows: NonNullable<Energy['installed']> }) {
  const W = 340, H = 180, pad: [number, number, number, number] = [10, 8, 20, 30];
  const n = rows.length;
  const parts = [['solar', 'Solar', '#d4a000'], ['windOn', 'Wind an Land', '#2a78d6'], ['windOff', 'Wind auf See', '#8a63d2']] as const;
  const tot = rows.map((r) => parts.reduce((a, [k]) => a + (r[k] ?? 0), 0));
  const ymax = Math.ceil(Math.max(...tot, 10) / 50) * 50;
  const bw = (W - pad[1] - pad[3]) / n;
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / ymax;
  const last = rows[n - 1];
  return (
    <>
      <Scrub n={n} w={W} h={H} pad={[pad[0], pad[1] + bw / 2, pad[2], pad[3] + bw / 2]} label="Installierte Leistung Solar und Wind nach Jahr"
        tip={(k) => <span class="tip-rows"><strong>{rows[k].year}</strong>{parts.map(([key, nm, c]) => <span key={key}><i style={{ background: c }} />{nm} {num(rows[k][key] ?? 0)} GW</span>)}</span>}>
        {[0, ymax / 2, ymax].map((v) => (
          <g key={v}>
            <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
            <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v.toLocaleString('de-DE')}</text>
          </g>
        ))}
        {rows.map((r, k) => {
          let base = 0;
          return (
            <g key={r.year}>
              {parts.map(([key, , c]) => {
                const v = r[key] ?? 0;
                const y0 = y(base), y1 = y(base + v);
                base += v;
                return v > 0 ? <rect key={key} x={pad[3] + k * bw + 1.5} y={y1 + 1} width={Math.max(1, bw - 3)} height={Math.max(0, y0 - y1 - 1)} rx="2" fill={c} /> : null;
              })}
            </g>
          );
        })}
        {rows.map((r, k) => (k % 3 === (n - 1) % 3 ? <text key={r.year} class="axis" x={pad[3] + k * bw + bw / 2} y={H - 5} text-anchor="middle">{r.year}</text> : null))}
      </Scrub>
      <div class="data-legend small">{parts.map(([k, nm, c]) => <span key={k}><i style={{ background: c }} />{nm} {num(last[k] ?? 0, 0)} GW</span>)}</div>
    </>
  );
}

interface Gas { at: number; rows: { day: string; full: number; twh: number; trend: number }[] }
type FuelStat = { mean: number; min: number; max: number; n: number };
interface Fuel { at: number; cities: ({ name: string } & Partial<Record<'e5' | 'e10' | 'diesel', FuelStat>>)[] }
function useFeed<T>(name: string) {
  const [d, setD] = useState<T | null | undefined>(undefined);
  useEffect(() => void fetch(`${import.meta.env.BASE_URL}feeds/${name}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(setD), []);
  return d;
}

function GasChart({ rows }: { rows: Gas['rows'] }) {
  const W = 340, H = 150, pad: [number, number, number, number] = [8, 8, 20, 30];
  const n = rows.length;
  const x = (k: number) => pad[3] + (W - pad[1] - pad[3]) * (n <= 1 ? 0.5 : k / (n - 1));
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / 100;
  const d = rows.map((r, k) => `${k ? 'L' : 'M'}${x(k)},${y(r.full)}`).join('');
  return (
    <Scrub n={n} w={W} h={H} pad={pad} label="Füllstand der deutschen Gasspeicher" tip={(k) => <span><strong>{shortDate(rows[k].day)}</strong> · {num(rows[k].full, 1)} % voll · {num(rows[k].twh, 0)} TWh</span>}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
          <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v}</text>
        </g>
      ))}
      <path d={`${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} class="gas-area" />
      <path d={d} class="gas-line" />
      <text class="axis" x={pad[3]} y={H - 5}>{shortDate(rows[0].day)}</text>
      <text class="axis" x={W - pad[1]} y={H - 5} text-anchor="end">{shortDate(rows[n - 1].day)}</text>
    </Scrub>
  );
}

function FuelPanel({ fuel }: { fuel: Fuel }) {
  const [type, setType] = useState<'e5' | 'e10' | 'diesel'>('e10');
  const rows = fuel.cities.filter((c) => c[type]).sort((a, b) => a[type]!.mean - b[type]!.mean);
  const all = rows.flatMap((c) => [c[type]!.mean]);
  const mean = all.reduce((a, b) => a + b, 0) / (all.length || 1);
  const lo = Math.min(...all), hi = Math.max(...all);
  return (
    <>
      <div class="segments glass fuel-tabs" role="tablist" aria-label="Sorte">
        {(['e10', 'e5', 'diesel'] as const).map((t) => <button key={t} role="tab" aria-selected={type === t} class={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === 'diesel' ? 'Diesel' : t.toUpperCase()}</button>)}
      </div>
      <div class="fuel-big"><b>{num(mean, 2)} €</b><span>Mittel offener Tankstellen in {rows.length} Großstädten</span></div>
      <div class="now-bars">
        {rows.map((c) => (
          <div key={c.name} class="now-row">
            <span class="now-name">{c.name}</span>
            <span class="now-track"><span class="now-bar fuel-bar" style={{ width: `${20 + ((c[type]!.mean - lo) / (hi - lo || 1)) * 80}%` }} /></span>
            <span class="now-val">{num(c[type]!.mean, 3)} €</span>
          </div>
        ))}
      </div>
      <p class="muted small">Je Stadt alle offenen Tankstellen im Umkreis von 25 km. Die Balken zeigen den Abstand zwischen günstigster und teuerster Stadt.</p>
    </>
  );
}

/** The data section: our own charts from open energy data. */
export function EnergySheet({ onClose }: { onClose: () => void }) {
  const swipe = useSwipeBack(onClose);
  const e = useEnergy();
  const i = e?.mix ? latest(e.mix) : -1;
  const load = e?.mix?.share ?? null;
  const avg30 = e?.renShare?.length ? e.renShare.reduce((a, [, v]) => a + v, 0) / e.renShare.length : null;
  const gasData = useFeed<Gas>('gas.json');
  const fuelData = useFeed<Fuel>('fuel.json');
  const gasNow = gasData?.rows.at(-1);
  const solarNow = e?.installed?.at(-1)?.solar ?? null;
  return (
    <div class="reader data-sheet" role="dialog" aria-modal="true" aria-label="Energie in Zahlen" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker="Daten · Strom in Deutschland" title="Energie in Zahlen" sub="Woher unser Strom kommt und wie schnell Wind und Sonne wachsen." art="energy" accent="#0d9488">
          {e && (
            <div class="data-stats">
              {load != null && <div class="data-stat"><b>{num(load, 0)} %</b><span>des Verbrauchs erneuerbar, jetzt</span></div>}
              {avg30 != null && <div class="data-stat"><b>{num(avg30, 0)} %</b><span>des Verbrauchs erneuerbar, 30&nbsp;Tage</span></div>}
              {solarNow != null && <div class="data-stat"><b>{num(solarNow, 0)}</b><span>GW Solar installiert</span></div>}
            </div>
          )}
        </SectionHero>
        <div class="reader-content">
          {e === undefined && <p class="muted">Lädt …</p>}
          {e === null && <p class="muted">Die Energiedaten sind gerade nicht verfügbar. Sie werden mit dem nächsten Update der App geladen.</p>}
          {e?.mix && i >= 0 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="grid" title="Woher der Strom gerade kommt" />
              <NowRing mix={e.mix} i={i} />
              <p class="muted small">Öffentliche Nettostromerzeugung, Stunde ab {hour(e.mix.t[i])} Uhr.{load != null && load > 100 && ` Gemessen am Verbrauch sind es ${num(load, 0)} %: Erneuerbare liefern gerade mehr Strom, als Deutschland verbraucht.`}</p>
            </section>
          )}
          {e?.mix && e.mix.t.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="wind" title="Strommix heute" unit="Gigawatt, Stunde für Stunde" />
              <MixChart mix={e.mix} />
            </section>
          )}
          {e?.renShare && e.renShare.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="leaf" title="Anteil Erneuerbare" unit="Prozent des Verbrauchs, letzte 30 Tage" />
              <ShareChart rows={e.renShare} />
              <p class="muted small">Tagesmittel. Über 100 % heißt: Erneuerbare haben mehr Strom geliefert, als Deutschland verbraucht hat.</p>
            </section>
          )}
          {e?.installed && e.installed.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="sun" title="Ausbau Wind und Solar" unit="installierte Leistung in Gigawatt" />
              <InstalledChart rows={e.installed} />
              <p class="muted small">Installierte Leistung am Jahresende, das laufende Jahr bis heute.</p>
            </section>
          )}
          {gasData && gasNow && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="gas" title="Gasspeicher" unit="Füllstand in Prozent" />
              <div class="fuel-big"><b>{num(gasNow.full, 1)} %</b><span>voll am {shortDate(gasNow.day)}, {gasNow.trend >= 0 ? 'plus' : 'minus'} {num(Math.abs(gasNow.trend), 2)} Punkte zum Vortag</span></div>
              <GasChart rows={gasData.rows} />
              <p class="muted small">Alle deutschen Gasspeicher zusammen, letzte 60 Tage. Daten: GIE AGSI+.</p>
            </section>
          )}
          {fuelData && fuelData.cities.length > 0 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="fuel" title="Spritpreise jetzt" unit="Euro pro Liter" />
              <FuelPanel fuel={fuelData} />
            </section>
          )}
          <section class="wx-panel glass data-panel data-soon">
            <h2 class="group-title">In Vorbereitung</h2>
            {(!gasData || !fuelData) && <p class="small">{!gasData && <><strong>Gasspeicher</strong> (GIE AGSI+){!fuelData ? ' und ' : ' '}</>}{!fuelData && <><strong>Spritpreise</strong> (Tankerkönig) </>}kommen dazu, sobald die kostenlosen Zugangsschlüssel hinterlegt sind.</p>}
            <p class="small"><strong>Bahn:</strong> bahnvorhersage.de bietet keine offene Schnittstelle. Eine Auswertung der Pünktlichkeit aus offenen Bahndaten ist in Arbeit.</p>
          </section>
          <p class="muted small credit">
            Daten: <a href="https://www.energy-charts.info/" target="_blank" rel="noopener">Energy-Charts, Fraunhofer ISE</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>. {gasData ? ' Gasspeicher: GIE AGSI+.' : ''}{fuelData ? <> Spritpreise: <a href="https://creativecommons.tankerkoenig.de/" target="_blank" rel="noopener">Tankerkönig</a> (MTS-K), CC BY 4.0.</> : null} Grafiken: eigene Darstellung.
            {e?.at ? ` Stand: ${new Date(e.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} Uhr.` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
