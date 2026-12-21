import { useEffect, useState } from 'preact/hooks';
import { useSwipeBack } from '../swipe';
import { Illustration, SectionHero } from './Hero';
import { IconBack } from './Icons';

/** feeds/rail.json, built by scripts/fetch-rail.mjs from open monthly DB data. */
interface Stat { stops: number; onTime: number | null; canceled: number | null; avgDelay: number | null }
export interface Rail {
  at: number;
  month: string;
  all: Stat;
  kinds: Partial<Record<'fern' | 's' | 'regio', Stat>>;
  worstStations: ({ name: string } & Stat)[];
  worstLines: ({ name: string } & Stat)[];
  days: [string, number | null][];
}

const num = (v: number | null | undefined, d = 1) => (v == null ? '–' : v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }));
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
const KINDS = [['fern', 'Fernverkehr', 'ICE, IC, EC'], ['regio', 'Regionalverkehr', 'RE, RB'], ['s', 'S-Bahn', 'S']] as const;

let cache: Promise<Rail | null> | null = null;
const loadRail = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/rail.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));
export function useRail() {
  const [r, setR] = useState<Rail | null | undefined>(undefined);
  useEffect(() => void loadRail().then(setR), []);
  return r;
}

/** One line for the Bahn tile on Top-News. */
export function RailLine() {
  const r = useRail();
  return <>{r?.all.onTime != null ? `${num(r.all.onTime, 0)} % pünktlich` : 'Pünktlichkeit'}</>;
}

/** A bar from 0 to 100 % with the value written next to it. */
function Meter({ value, label, sub }: { value: number | null; label: string; sub?: string }) {
  return (
    <div class="meter">
      <div class="meter-head"><span>{label}{sub && <span class="muted small"> · {sub}</span>}</span><b>{num(value)} %</b></div>
      <div class="meter-track"><span class="meter-bar" style={{ width: `${value ?? 0}%` }} /></div>
    </div>
  );
}

function DaysChart({ days }: { days: Rail['days'] }) {
  const pts = days.filter((d): d is [string, number] => d[1] != null);
  const [i, setI] = useState<number | null>(null);
  if (pts.length < 2) return null;
  const W = 340, H = 140, l = 30, r = 8, t = 8, b = 20;
  const lo = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1])) / 10) * 10 - 10);
  const x = (k: number) => l + ((W - l - r) * k) / (pts.length - 1);
  const y = (v: number) => H - b - ((H - t - b) * (v - lo)) / (100 - lo);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const pick = (ev: PointerEvent) => {
    const box = (ev.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    setI(Math.max(0, Math.min(pts.length - 1, Math.round(((px - l) / (W - l - r)) * (pts.length - 1)))));
  };
  const day = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div class="scrub">
      <div class="scrub-tip">{i != null ? <span><strong>{day(pts[i][0])}</strong> · {num(pts[i][1])} % pünktlich</span> : <span class="muted">Zum Ablesen über die Grafik streichen</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pünktlichkeit pro Tag" onPointerDown={pick} onPointerMove={(ev) => (ev.buttons || ev.pointerType === 'mouse') && pick(ev)}>
        {[lo, (lo + 100) / 2, 100].map((v) => (
          <g key={v}>
            <line class="grid" x1={l} x2={W - r} y1={y(v)} y2={y(v)} />
            <text class="axis" x={l - 4} y={y(v) + 3} text-anchor="end">{v}</text>
          </g>
        ))}
        <path d={`${d}L${x(pts.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z`} class="rail-area" />
        <path d={d} class="rail-line" />
        {i != null && <line class="scrub-line" x1={x(i)} x2={x(i)} y1={t} y2={H - b} />}
        <text class="axis" x={l} y={H - 5}>{day(pts[0][0])}</text>
        <text class="axis" x={W - r} y={H - 5} text-anchor="end">{day(pts[pts.length - 1][0])}</text>
      </svg>
    </div>
  );
}

function Ranking({ rows, unit }: { rows: Rail['worstStations']; unit: string }) {
  return (
    <ol class="rank-list">
      {rows.map((s, k) => (
        <li key={s.name}>
          <span class="rank-n">{k + 1}</span>
          <span class="rank-name">{s.name}<span class="muted small">{s.stops.toLocaleString('de-DE')} {unit} · Ø {num(s.avgDelay)} Min. Verspätung</span></span>
          <b>{num(s.onTime, 0)} %</b>
        </li>
      ))}
    </ol>
  );
}

/** Rail section: how punctual trains were in the last complete month. */
export function RailSheet({ onClose }: { onClose: () => void }) {
  const swipe = useSwipeBack(onClose);
  const r = useRail();
  return (
    <div class="reader rail-sheet" role="dialog" aria-modal="true" aria-label="Bahn" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker={r ? `Daten · ${monthName(r.month)}` : 'Daten'} title="Bahn in Zahlen" sub="Wie pünktlich Züge in Deutschland im letzten vollen Monat waren." art="rail" accent="#d97706">
          {r && (
            <div class="data-stats">
              <div class="data-stat"><b>{num(r.all.onTime, 0)} %</b><span>pünktlich, unter 6 Min.</span></div>
              <div class="data-stat"><b>{num(r.all.canceled, 1)} %</b><span>Halte ausgefallen</span></div>
              <div class="data-stat"><b>{num(r.all.avgDelay, 1)}</b><span>Min. Verspätung im Schnitt</span></div>
            </div>
          )}
        </SectionHero>
        <div class="reader-content">
          {r === undefined && <p class="muted">Lädt …</p>}
          {r === null && <p class="muted">Die Bahndaten sind gerade nicht verfügbar. Sie werden mit dem nächsten Update der App geladen.</p>}
          {r && (
            <>
              <section class="wx-panel glass data-panel">
                <div class="panel-head"><Illustration art="rail" class="panel-illu" /><div><h2 class="panel-title">Pünktlichkeit nach Zugart</h2><div class="panel-unit">Anteil der Halte unter 6 Minuten zu spät</div></div></div>
                {KINDS.map(([k, name, sub]) => r.kinds[k] && <Meter key={k} value={r.kinds[k]!.onTime} label={name} sub={sub} />)}
              </section>
              {r.days.length > 1 && (
                <section class="wx-panel glass data-panel">
                  <div class="panel-head"><Illustration art="clock" class="panel-illu" /><div><h2 class="panel-title">Tag für Tag</h2><div class="panel-unit">pünktliche Halte in Prozent</div></div></div>
                  <DaysChart days={r.days} />
                </section>
              )}
              {r.worstStations.length > 0 && (
                <section class="wx-panel glass data-panel">
                  <div class="panel-head"><Illustration art="station" class="panel-illu" /><div><h2 class="panel-title">Bahnhöfe mit den meisten Verspätungen</h2><div class="panel-unit">größere Bahnhöfe, Anteil pünktlicher Halte</div></div></div>
                  <Ranking rows={r.worstStations} unit="Halte" />
                </section>
              )}
              {r.worstLines.length > 0 && (
                <section class="wx-panel glass data-panel">
                  <div class="panel-head"><Illustration art="route" class="panel-illu" /><div><h2 class="panel-title">Linien mit den meisten Verspätungen</h2><div class="panel-unit">häufig fahrende Linien, Anteil pünktlicher Halte</div></div></div>
                  <Ranking rows={r.worstLines} unit="Halte" />
                </section>
              )}
            </>
          )}
          <p class="muted small credit">
            Daten: Deutsche Bahn (Timetables API), aufbereitet von <a href="https://github.com/piebro/deutsche-bahn-data" target="_blank" rel="noopener">piebro/deutsche-bahn-data</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>. Grafiken: eigene Darstellung. Monatswerte, keine Live-Daten; die Zählung kann von der offiziellen DB-Statistik abweichen.
          </p>
        </div>
      </div>
    </div>
  );
}
