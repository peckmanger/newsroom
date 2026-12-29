import { useSwipeBack } from '../swipe';
import { Illustration, SectionHero, type Art } from './Hero';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconBack } from './Icons';

/** feeds/energy.json, built by scripts/fetch-energy.mjs from Energy-Charts (Fraunhofer ISE, CC BY 4.0), or SMARD while that fails. */
export interface Energy {
  /** Shape version: earlier data counted differently and is not shown. */
  v?: number;
  at: number;
  /** Where `mix` and `days` come from. */
  from?: 'energy-charts' | 'smard';
  /** GW per origin of the electricity used in Germany, adding up to consumption; `exported` is on top and not included. */
  mix?: { t: number[]; groups: Record<string, number[]>; exported: number[] };
  /** [day, renewable %, fossil %] of consumption; the rest is import, storage and other. */
  days?: [string, number, number][];
  /** The same two shares over all of `days` together. */
  total?: [number, number] | null;
  installed?: { year: string; solar: number | null; windOn: number | null; windOff: number | null }[];
}
type Mix = NonNullable<Energy['mix']>;

type Kind = 'green' | 'fossil' | 'rest';
/** Stacking order and colours (neighbours checked for colour-blind separation; labels and gaps carry identity too). Renewables first, then fossil, then the rest. */
export const SOURCES: [id: string, name: string, color: string, kind: Kind][] = [
  ['wind', 'Wind', '#2f7bff', 'green'],
  ['solar', 'Solar', '#eda100', 'green'],
  ['hydro', 'Wasser', '#9b5cf6', 'green'],
  ['bio', 'Biomasse', '#00b87a', 'green'],
  ['gas', 'Erdgas', '#ff5a36', 'fossil'],
  ['coal', 'Steinkohle', '#4f5bf0', 'fossil'],
  ['lignite', 'Braunkohle', '#f0479c', 'fossil'],
  ['oil', 'Öl u. a.', '#b81d55', 'fossil'],
  ['import', 'Import', '#7c8aa5', 'rest'],
  ['storage', 'Pumpspeicher', '#a9b4c8', 'rest'],
  ['other', 'Müll u. a.', '#d0d7e3', 'rest']
];
const KINDS: [Kind, string, string][] = [['green', 'Erneuerbar', '#00b87a'], ['fossil', 'Kohle, Gas, Öl', '#ff5a36'], ['rest', 'Import, Speicher, Müll', '#a9b4c8']];

let cache: Promise<Energy | null> | null = null;
export const loadEnergy = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/energy.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

const num = (v: number, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const hour = (s: number) => new Date(s * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayOf = (s: number) => new Date(s * 1000).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/** Whole percent, but never "100 %" or "0 %" while something else is still in the mix. */
export const pct = (v: number) => `${v > 99 && v < 100 ? 99 : v > 0 && v < 1 ? '< 1' : Math.round(v)} %`;

/** Share of one kind in the electricity used in hour i, in percent (0 to 100). */
export function shareAt(mix: Mix, i: number, kind: Kind = 'green') {
  let all = 0, part = 0;
  for (const [id, , , k] of SOURCES) { const v = mix.groups[id]?.[i] ?? 0; all += v; if (k === kind) part += v; }
  return all ? (part / all) * 100 : null;
}

export function useEnergy() {
  const [e, setE] = useState<Energy | null | undefined>(undefined);
  useEffect(() => void loadEnergy().then((d) => setE(d && d.v !== 2 ? { at: d.at, installed: d.installed } : d)), []);
  return e;
}

/** One line for the Energie tile on Top-News: the renewable share of consumption, as in the ring. */
export function EnergyLine() {
  const e = useEnergy();
  const share = e?.mix ? shareAt(e.mix, e.mix.t.length - 1) : null;
  return <>{share != null ? `${pct(share)} erneuerbar` : 'Strom und Ausbau'}</>;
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

/** One full bar, split into renewable, fossil and the rest, with the figures below. */
function KindBar({ shares }: { shares: number[] }) {
  return (
    <div class="kinds">
      <div class="kind-bar" aria-hidden="true">{KINDS.map(([k, , c], n) => shares[n] > 0 && <span key={k} style={{ flexGrow: shares[n], background: c }} />)}</div>
      <ul class="kind-list">
        {KINDS.map(([k, name, c], n) => <li key={k}><b>{pct(shares[n])}</b><span><i style={{ background: c }} />{name}</span></li>)}
      </ul>
    </div>
  );
}

/** The latest hour: a ring of all origins with the renewable share in the middle, and a labelled list. */
function NowRing({ mix, i }: { mix: Mix; i: number }) {
  const share = shareAt(mix, i);
  const rows = SOURCES.map(([id, name, c]) => ({ id, name, c, v: mix.groups[id]?.[i] ?? 0 })).filter((r) => r.v >= 0.05);
  const total = SOURCES.reduce((a, [id]) => a + (mix.groups[id]?.[i] ?? 0), 0) || 1;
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
      <svg viewBox="0 0 160 160" role="img" aria-label={`${share != null ? `${pct(share)} des verbrauchten Stroms erneuerbar. ` : ''}${rows.map((r) => `${r.name} ${pct((r.v / total) * 100)}`).join(', ')}`}>
        <circle cx="80" cy="80" r="62" class="ring-track" />
        {segs.map((r) => <path key={r.id} d={r.d} stroke={r.c} class="ring-seg" />)}
        {share != null && <text x="80" y="82" class="ring-big">{pct(share)}</text>}
        <text x="80" y="100" class="ring-sub">erneuerbar</text>
      </svg>
      <ul class="ring-list">
        {rows.map((r) => (
          <li key={r.id}><i style={{ background: r.c }} /><span>{r.name}</span><b>{pct((r.v / total) * 100)}</b></li>
        ))}
      </ul>
    </div>
  );
}

/** Electricity used, hour by hour, as stacked areas by origin. */
function MixChart({ mix }: { mix: Mix }) {
  const W = 340, H = 200, pad: [number, number, number, number] = [8, 8, 22, 30];
  const n = mix.t.length;
  const ids = SOURCES.map(([id]) => id).filter((id) => mix.groups[id]?.some((v) => v >= 0.05));
  const stacks = useMemo(() => {
    const base = new Array(n).fill(0);
    return ids.map((id) => {
      const lo = [...base];
      mix.groups[id].forEach((v, k) => (base[k] += v));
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
        n={n} w={W} h={H} pad={pad} label="Stromverbrauch nach Herkunft, Stunde für Stunde"
        tip={(k) => (
          <span class="tip-rows">
            <strong>{dayOf(mix.t[k])}, {hour(mix.t[k])} · {pct(shareAt(mix, k) ?? 0)} erneuerbar</strong>
            {ids.map((id) => mix.groups[id][k] >= 0.05 && <span key={id}><i style={{ background: color[id] }} />{nameOf[id]} {num(mix.groups[id][k])}</span>)}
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

/** One bar per day, always 100 % high: renewable at the bottom, fossil, then the rest. Days without data stay empty. */
function ShareChart({ rows }: { rows: [string, number, number][] }) {
  const W = 340, H = 170, pad: [number, number, number, number] = [8, 8, 20, 36];
  const slots = useMemo(() => {
    const by = new Map(rows.map((r) => [r[0], r]));
    const list: { day: string; row?: [string, number, number] }[] = [];
    for (let d = Date.parse(`${rows[0][0]}T12:00:00Z`); d <= Date.parse(`${rows.at(-1)![0]}T12:00:00Z`); d += 864e5) {
      const day = new Date(d).toISOString().slice(0, 10);
      list.push({ day, row: by.get(day) });
    }
    return list;
  }, [rows]);
  const n = slots.length;
  const bw = (W - pad[1] - pad[3]) / n;
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / 100;
  const split = ([, g, f]: [string, number, number]) => [g, f, Math.max(0, 100 - g - f)];
  return (
    <>
      <Scrub n={n} w={W} h={H} pad={[pad[0], pad[1] + bw / 2, pad[2], pad[3] + bw / 2]} label="Herkunft des verbrauchten Stroms je Tag in Prozent"
        tip={(k) => {
          const { day, row } = slots[k];
          return <span class="tip-rows"><strong>{shortDate(day)}{!row && ' · keine vollständigen Daten'}</strong>{row && split(row).map((v, j) => <span key={j}><i style={{ background: KINDS[j][2] }} />{KINDS[j][1]} {pct(v)}</span>)}</span>;
        }}>
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
            <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v} %</text>
          </g>
        ))}
        {slots.map(({ day, row }, k) => {
          let base = 0;
          return row && (
            <g key={day} clip-path={`url(#day-${k})`}>
              <clipPath id={`day-${k}`}><rect x={pad[3] + k * bw + 1} y={y(100)} width={Math.max(1, bw - 2)} height={y(0) - y(100)} rx="3" /></clipPath>
              {split(row).map((v, j) => {
                const y0 = y(base), y1 = y((base += v));
                return <rect key={j} x={pad[3] + k * bw + 1} y={y1} width={Math.max(1, bw - 2)} height={Math.max(0, y0 - y1 - 0.8)} fill={KINDS[j][2]} />;
              })}
            </g>
          );
        })}
        <text class="axis" x={pad[3]} y={H - 5}>{shortDate(slots[0].day)}</text>
        <text class="axis" x={W - pad[1]} y={H - 5} text-anchor="end">{shortDate(slots[n - 1].day)}</text>
      </Scrub>
      <div class="data-legend small">{KINDS.map(([k, name, c]) => <span key={k}><i style={{ background: c }} />{name}</span>)}</div>
    </>
  );
}

function InstalledChart({ rows }: { rows: NonNullable<Energy['installed']> }) {
  const W = 340, H = 180, pad: [number, number, number, number] = [10, 8, 20, 30];
  const n = rows.length;
  const parts = [['solar', 'Solar', '#eda100'], ['windOn', 'Wind an Land', '#2f7bff'], ['windOff', 'Wind auf See', '#00a9c7']] as const;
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

type FuelStat = { mean: number; min: number; max: number; n: number };
interface Fuel { at: number; cities: ({ name: string } & Partial<Record<'e5' | 'e10' | 'diesel', FuelStat>>)[] }
function useFeed<T>(name: string) {
  const [d, setD] = useState<T | null | undefined>(undefined);
  useEffect(() => void fetch(`${import.meta.env.BASE_URL}feeds/${name}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(setD), []);
  return d;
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
  const mix = e?.mix;
  const i = mix ? mix.t.length - 1 : -1;
  const now = mix ? KINDS.map(([k]) => shareAt(mix, i, k) ?? 0) : null;
  const exported = mix?.exported[i] ?? 0;
  const old = !!mix && Date.now() / 1000 - mix.t[i] > 6 * 3600;
  const fuelData = useFeed<Fuel>('fuel.json');
  const solarNow = e?.installed?.at(-1)?.solar ?? null;
  return (
    <div class="reader data-sheet" role="dialog" aria-modal="true" aria-label="Energie in Zahlen" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker="Daten · Strom in Deutschland" title="Energie in Zahlen" sub="Woher der Strom kommt, den Deutschland verbraucht, und wie schnell Wind und Sonne wachsen." art="energy" accent="#0d9488">
          {e && (
            <div class="data-stats">
              {now && <div class="data-stat"><b>{pct(now[0])}</b><span>des verbrauchten Stroms erneuerbar, {old ? dayOf(mix!.t[i]) : 'zuletzt'}</span></div>}
              {e.total && <div class="data-stat"><b>{pct(e.total[0])}</b><span>des verbrauchten Stroms erneuerbar, {e.days!.length}&nbsp;Tage</span></div>}
              {solarNow != null && <div class="data-stat"><b>{num(solarNow, 0)}</b><span>GW Solar installiert</span></div>}
            </div>
          )}
        </SectionHero>
        <div class="reader-content">
          {e === undefined && <p class="muted">Lädt …</p>}
          {e === null && <p class="muted">Die Energiedaten sind gerade nicht verfügbar. Sie werden mit dem nächsten Update der App geladen.</p>}
          {mix && now && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="grid" title="Woher unser Strom kommt" unit={`Verbrauch in Deutschland, ${dayOf(mix.t[i])}, ${hour(mix.t[i])} bis ${hour(mix.t[i] + 3600)} Uhr`} />
              <NowRing mix={mix} i={i} />
              <KindBar shares={now} />
              {exported >= 0.5 && <p class="muted small">Zusätzlich gingen {num(exported)} GW ins Ausland. Dieser Strom zählt hier nicht mit.</p>}
              {old && <p class="muted small">Neuere vollständige Daten liegen noch nicht vor.</p>}
            </section>
          )}
          {mix && mix.t.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="wind" title="Verbrauch im Tagesverlauf" unit={`Gigawatt nach Herkunft, ${mix.t.length} Stunden bis ${dayOf(mix.t[i])}, ${hour(mix.t[i] + 3600)} Uhr`} />
              <MixChart mix={mix} />
            </section>
          )}
          {e?.days && e.days.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="leaf" title="Tag für Tag" unit="Herkunft des verbrauchten Stroms in Prozent" />
              <ShareChart rows={e.days} />
            </section>
          )}
          {mix && (
            <details class="wx-panel glass data-panel how">
              <summary>So wird gerechnet</summary>
              <p class="small">Für jede Stunde: Erzeugung in Deutschland plus Import, minus Export und minus Strom, der in Pumpspeicher fließt. Export und Speicherung werden von allen Quellen anteilig abgezogen, denn im Netz lässt sich nicht trennen, welches Kraftwerk welchen Verbraucher versorgt. Die Anteile ergeben deshalb immer genau 100 %.</p>
              <p class="small">Oft genannte Werte über 100 % vergleichen den gesamten erneuerbaren Strom mit dem Verbrauch, auch den exportierten. Kohle- und Gaskraftwerke laufen dann trotzdem weiter.</p>
              <p class="small"><strong>Import</strong> ist der Saldo mit allen Nachbarländern. Er enthält auch erneuerbaren Strom, wird hier aber nicht als erneuerbar gezählt, ebenso wie Strom aus <strong>Pumpspeichern</strong> und <strong>Müll</strong>. Der erneuerbare Anteil ist also eher vorsichtig angegeben. „Öl u. a.“ enthält auch Gase aus der Kohleverarbeitung, „Biomasse“ auch Erdwärme.{e?.from === 'smard' && ' Diese Daten kommen gerade ersatzweise von SMARD. Dort ist Müll nicht getrennt ausgewiesen und steckt in „Öl u. a.“.'}</p>
              <p class="small">Erfasst ist das öffentliche Stromnetz. Strom, den Betriebe und Haushalte selbst erzeugen und direkt verbrauchen, fehlt weitgehend.</p>
            </details>
          )}
          {e?.installed && e.installed.length > 1 && (
            <section class="wx-panel glass data-panel">
              <PanelHead art="sun" title="Ausbau Wind und Solar" unit="installierte Leistung in Gigawatt" />
              <InstalledChart rows={e.installed} />
              <p class="muted small">Installierte Leistung am Jahresende, das laufende Jahr bis heute.</p>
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
            {!fuelData && <p class="small"><strong>Spritpreise</strong> (Tankerkönig) kommen dazu, sobald der kostenlose Zugangsschlüssel hinterlegt ist.</p>}
            <p class="small"><strong>Bahn:</strong> bahnvorhersage.de bietet keine offene Schnittstelle. Eine Auswertung der Pünktlichkeit aus offenen Bahndaten ist in Arbeit.</p>
          </section>
          <p class="muted small credit">
            Daten: {e?.from === 'smard' && <>Strommix: <a href="https://www.smard.de/" target="_blank" rel="noopener">Bundesnetzagentur | SMARD.de</a>, CC BY 4.0. Ausbau: </>}<a href="https://www.energy-charts.info/" target="_blank" rel="noopener">Energy-Charts, Fraunhofer ISE</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>.{fuelData ? <> Spritpreise: <a href="https://creativecommons.tankerkoenig.de/" target="_blank" rel="noopener">Tankerkönig</a> (MTS-K), CC BY 4.0.</> : null} Grafiken: eigene Darstellung.
            {e?.at ? ` Stand: ${new Date(e.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} Uhr.` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
