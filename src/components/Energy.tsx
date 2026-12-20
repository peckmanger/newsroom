import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconBack } from './Icons';

/** feeds/energy.json, built by scripts/fetch-energy.mjs from Energy-Charts (Fraunhofer ISE, CC BY 4.0). */
export interface Energy {
  at: number;
  mix?: { t: number[]; groups: Record<string, (number | null)[]>; share: number | null };
  price?: { t: number[]; ct: number[] };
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

/** Share of renewables in the latest hour, from the mix (fallback when the API gives no share). */
function shareAt(mix: NonNullable<Energy['mix']>, i: number) {
  let all = 0, green = 0;
  for (const [id] of SOURCES) { const v = mix.groups[id]?.[i] ?? 0; all += v; if (GREEN.has(id)) green += v; }
  return all ? (green / all) * 100 : null;
}

export function useEnergy() {
  const [e, setE] = useState<Energy | null | undefined>(undefined);
  useEffect(() => void loadEnergy().then(setE), []);
  return e;
}

/** Tile on Top-News that opens the data section. */
export function EnergyTile({ onOpen }: { onOpen: () => void }) {
  const e = useEnergy();
  const i = e?.mix ? latest(e.mix) : -1;
  const share = e?.mix && i >= 0 ? (e.mix.share ?? shareAt(e.mix, i)) : null;
  return (
    <button class="data-tile" onClick={onOpen}>
      <span class="data-tile-kicker">Daten</span>
      <span class="data-tile-title">Energie in Zahlen</span>
      <span class="data-tile-sub">{share != null ? `Strom gerade zu ${num(share, 0)} % erneuerbar` : 'Strommix, Preise und Ausbau'}</span>
      {e?.renShare && <Spark values={e.renShare.map(([, v]) => v)} />}
    </button>
  );
}

function Spark({ values }: { values: number[] }) {
  const W = 120, H = 36;
  const max = 100;
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * W},${H - (v / max) * H}`).join(' ');
  return (
    <svg class="data-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    </svg>
  );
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

/** Generation right now as labelled horizontal bars. */
function NowBars({ mix, i }: { mix: NonNullable<Energy['mix']>; i: number }) {
  const rows = SOURCES.map(([id, name, c]) => ({ id, name, c, v: mix.groups[id]?.[i] ?? 0 })).filter((r) => r.v > 0.05).sort((a, b) => b.v - a.v);
  const max = Math.max(...rows.map((r) => r.v), 1);
  const total = rows.reduce((a, r) => a + r.v, 0);
  return (
    <div class="now-bars">
      {rows.map((r) => (
        <div key={r.id} class="now-row">
          <span class="now-name">{r.name}</span>
          <span class="now-track"><span class="now-bar" style={{ width: `${(r.v / max) * 100}%`, background: r.c }} /></span>
          <span class="now-val">{num(r.v)} GW</span>
        </div>
      ))}
      <p class="muted small">Zusammen {num(total)} GW öffentliche Nettoerzeugung, Stunde ab {hour(mix.t[i])} Uhr.</p>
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
  const area = (lo: number[], hi: number[]) => `M${hi.map((v, k) => `${x(k)},${y(v)}`).join('L')}L${lo.map((v, k) => `${x(k)},${y(v)}`).reverse().join('L')}Z`;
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

function PriceChart({ price }: { price: NonNullable<Energy['price']> }) {
  const W = 340, H = 170, pad: [number, number, number, number] = [10, 8, 22, 30];
  const n = price.t.length;
  const lo = Math.min(0, ...price.ct), hi = Math.max(...price.ct, 1);
  const ymax = Math.ceil(hi / 5) * 5, ymin = Math.floor(lo / 5) * 5;
  const x = (k: number) => pad[3] + (W - pad[1] - pad[3]) * (n <= 1 ? 0.5 : k / (n - 1));
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * (v - ymin)) / (ymax - ymin || 1);
  const d = price.ct.map((v, k) => `${k ? 'L' : 'M'}${x(k)},${y(v)}`).join('');
  const kMin = price.ct.indexOf(Math.min(...price.ct)), kMax = price.ct.indexOf(Math.max(...price.ct));
  const nowK = price.t.findIndex((s) => s * 1000 > Date.now()) - 1;
  return (
    <Scrub n={n} w={W} h={H} pad={pad} label="Börsenstrompreis nach Stunden" tip={(k) => <span><strong>{dayOf(price.t[k])}, {hour(price.t[k])}</strong> · {num(price.ct[k], 2)} ct/kWh</span>}>
      {[ymin, (ymin + ymax) / 2, ymax].map((v) => (
        <g key={v}>
          <line class={v === 0 ? 'grid zero' : 'grid'} x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
          <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v.toLocaleString('de-DE')}</text>
        </g>
      ))}
      {ymin < 0 && <line class="grid zero" x1={pad[3]} x2={W - pad[1]} y1={y(0)} y2={y(0)} />}
      <path d={`${d}L${x(n - 1)},${y(Math.max(ymin, 0))}L${x(0)},${y(Math.max(ymin, 0))}Z`} class="price-area" />
      <path d={d} class="price-line" />
      {nowK >= 0 && <circle cx={x(nowK)} cy={y(price.ct[nowK])} r="4.5" class="price-now" />}
      <text class="axis strong" x={x(kMax)} y={y(price.ct[kMax]) - 6} text-anchor="middle">{num(price.ct[kMax], 1)}</text>
      <text class="axis strong" x={x(kMin)} y={y(price.ct[kMin]) + 14} text-anchor="middle">{num(price.ct[kMin], 1)}</text>
      {price.t.map((s, k) => (new Date(s * 1000).getHours() === 0 ? <text key={s} class="axis" x={x(k)} y={H - 6} text-anchor="middle">{dayOf(s)}</text> : null))}
    </Scrub>
  );
}

function ShareChart({ rows }: { rows: [string, number][] }) {
  const W = 340, H = 150, pad: [number, number, number, number] = [8, 8, 20, 30];
  const n = rows.length;
  const bw = (W - pad[1] - pad[3]) / n;
  const y = (v: number) => H - pad[2] - ((H - pad[0] - pad[2]) * v) / 100;
  const avg = rows.reduce((a, [, v]) => a + v, 0) / n;
  return (
    <Scrub n={n} w={W} h={H} pad={[pad[0], pad[1] + bw / 2, pad[2], pad[3] + bw / 2]} label="Anteil erneuerbarer Energien an der Stromerzeugung, letzte 30 Tage" tip={(k) => <span><strong>{shortDate(rows[k][0])}</strong> · {num(rows[k][1], 1)} % erneuerbar</span>}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line class="grid" x1={pad[3]} x2={W - pad[1]} y1={y(v)} y2={y(v)} />
          <text class="axis" x={pad[3] - 4} y={y(v) + 3} text-anchor="end">{v.toLocaleString('de-DE')}</text>
        </g>
      ))}
      {rows.map(([d, v], k) => <rect key={d} x={pad[3] + k * bw + 1} y={y(v)} width={Math.max(1, bw - 2)} height={y(0) - y(v)} rx="2" class="share-bar" />)}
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
  const e = useEnergy();
  const i = e?.mix ? latest(e.mix) : -1;
  const share = e?.mix && i >= 0 ? (e.mix.share ?? shareAt(e.mix, i)) : null;
  const avg30 = e?.renShare?.length ? e.renShare.reduce((a, [, v]) => a + v, 0) / e.renShare.length : null;
  const gasData = useFeed<Gas>('gas.json');
  const fuelData = useFeed<Fuel>('fuel.json');
  const gasNow = gasData?.rows.at(-1);
  const priceNow = e?.price ? e.price.ct[Math.max(0, e.price.t.findIndex((s) => s * 1000 > Date.now()) - 1)] : null;
  return (
    <div class="reader data-sheet" role="dialog" aria-modal="true" aria-label="Energie in Zahlen">
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="data-hero">
          <div class="data-hero-in">
            <div class="data-kicker">Daten · Strom in Deutschland</div>
            <h1>Energie in Zahlen</h1>
            {e && (
              <div class="data-stats">
                {share != null && <div class="data-stat"><b>{num(share, 0)} %</b><span>erneuerbar, jetzt</span></div>}
                {avg30 != null && <div class="data-stat"><b>{num(avg30, 0)} %</b><span>erneuerbar, 30 Tage</span></div>}
                {priceNow != null && <div class="data-stat"><b>{num(priceNow, 1)}</b><span>ct/kWh Börse, jetzt</span></div>}
              </div>
            )}
          </div>
        </div>
        <div class="reader-content">
          {e === undefined && <p class="muted">Lädt …</p>}
          {e === null && <p class="muted">Die Energiedaten sind gerade nicht verfügbar. Sie werden mit dem nächsten Update der App geladen.</p>}
          {e?.mix && i >= 0 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Woher der Strom gerade kommt</h2>
              <NowBars mix={e.mix} i={i} />
            </section>
          )}
          {e?.mix && e.mix.t.length > 1 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Strommix heute, in Gigawatt</h2>
              <MixChart mix={e.mix} />
            </section>
          )}
          {e?.price && e.price.t.length > 1 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Börsenstrompreis, in ct/kWh</h2>
              <PriceChart price={e.price} />
              <p class="muted small">Day-Ahead-Preis an der Strombörse, Preiszone Deutschland/Luxemburg, ohne Steuern, Netzentgelte und Abgaben. Haushaltstarife sind deutlich höher.</p>
            </section>
          )}
          {e?.renShare && e.renShare.length > 1 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Anteil Erneuerbare, letzte 30 Tage, in %</h2>
              <ShareChart rows={e.renShare} />
              <p class="muted small">Tagesmittel des Anteils von Wind, Sonne, Wasser und Biomasse an der öffentlichen Nettostromerzeugung.</p>
            </section>
          )}
          {e?.installed && e.installed.length > 1 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Ausbau Wind und Solar, in Gigawatt</h2>
              <InstalledChart rows={e.installed} />
              <p class="muted small">Installierte Leistung am Jahresende, das laufende Jahr bis heute.</p>
            </section>
          )}
          {gasData && gasNow && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Gasspeicher, Füllstand in %</h2>
              <div class="fuel-big"><b>{num(gasNow.full, 1)} %</b><span>voll am {shortDate(gasNow.day)}, {gasNow.trend >= 0 ? 'plus' : 'minus'} {num(Math.abs(gasNow.trend), 2)} Punkte zum Vortag</span></div>
              <GasChart rows={gasData.rows} />
              <p class="muted small">Alle deutschen Gasspeicher zusammen, letzte 60 Tage. Daten: GIE AGSI+.</p>
            </section>
          )}
          {fuelData && fuelData.cities.length > 0 && (
            <section class="wx-panel glass data-panel">
              <h2 class="group-title">Spritpreise jetzt</h2>
              <FuelPanel fuel={fuelData} />
            </section>
          )}
          <section class="wx-panel glass data-panel data-soon">
            <h2 class="group-title">In Vorbereitung</h2>
            {(!gasData || !fuelData) && <p class="small">{!gasData && <><strong>Gasspeicher</strong> (GIE AGSI+){!fuelData ? ' und ' : ' '}</>}{!fuelData && <><strong>Spritpreise</strong> (Tankerkönig) </>}kommen dazu, sobald die kostenlosen Zugangsschlüssel hinterlegt sind.</p>}
            <p class="small"><strong>Bahn:</strong> bahnvorhersage.de bietet keine offene Schnittstelle. Eine Auswertung der Pünktlichkeit aus offenen Bahndaten ist in Arbeit.</p>
          </section>
          <p class="muted small credit">
            Daten: <a href="https://www.energy-charts.info/" target="_blank" rel="noopener">Energy-Charts, Fraunhofer ISE</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>. Börsenpreise: Bundesnetzagentur | <a href="https://www.smard.de/" target="_blank" rel="noopener">SMARD.de</a>, CC BY 4.0. {gasData ? ' Gasspeicher: GIE AGSI+.' : ''}{fuelData ? <> Spritpreise: <a href="https://creativecommons.tankerkoenig.de/" target="_blank" rel="noopener">Tankerkönig</a> (MTS-K), CC BY 4.0.</> : null} Grafiken: eigene Darstellung.
            {e?.at ? ` Stand: ${new Date(e.at).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} Uhr.` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
