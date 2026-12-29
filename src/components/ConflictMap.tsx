import { useEffect, useMemo, useState } from 'preact/hooks';
import type { GeoPermissibleObjects, GeoProjection } from 'd3-geo';
import type { Conflict, Control, Detail } from '../conflicts';

type GeoLib = typeof import('d3-geo');
interface Shape { id: string; f: GeoJSON.Feature; box: Box }
type Box = [west: number, south: number, east: number, north: number];
interface Lib { geo: GeoLib; shapes: Shape[] }

function boxOf(f: GeoJSON.Feature): Box {
  const b: Box = [180, 90, -180, -90];
  const walk = (c: any) => {
    if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(walk);
  };
  walk((f.geometry as GeoJSON.MultiPolygon).coordinates);
  return b;
}

/** Country shapes (Natural Earth 1:50m via world-atlas), loaded when the first map opens. */
let loading: Promise<Lib> | null = null;
let lib: Lib | null = null;
const loadLib = () => (loading ??= Promise.all([import('d3-geo'), import('topojson-client'), import('world-atlas/countries-50m.json')]).then(([geo, topo, world]) => {
  const t = (world as any).default ?? world;
  const all = (topo.feature(t, t.objects.countries) as unknown as GeoJSON.FeatureCollection).features;
  return (lib = { geo, shapes: all.map((f) => ({ id: String(f.id), f, box: boxOf(f) })) });
}).catch((e) => { loading = null; throw e; }));

function useLib(): Lib | null {
  const [l, setL] = useState(lib);
  useEffect(() => { if (!l) loadLib().then(setL).catch(() => undefined); }, []);
  return l;
}

/** The part of the world around a conflict: its countries, or the section chosen for it. */
function frame({ geo, shapes }: Lib, c: Pick<Conflict, 'geo' | 'box'>, w: number, h: number, pad: number) {
  const core = shapes.filter((s) => c.geo.includes(s.id));
  const [x0, y0, x1, y1] = c.box ?? core.reduce<Box>((b, s) => [Math.min(b[0], s.box[0]), Math.min(b[1], s.box[1]), Math.max(b[2], s.box[2]), Math.max(b[3], s.box[3])], [180, 90, -180, -90]);
  const projection = geo.geoMercator().fitExtent([[pad, pad], [w - pad, h - pad]], { type: 'MultiPoint', coordinates: [[x0, y0], [x1, y1], [x0, y1], [x1, y0]] });
  const [west, north] = projection.invert!([0, 0])!, [east, south] = projection.invert!([w, h])!;
  const path = geo.geoPath(projection.clipExtent([[-4, -4], [w + 4, h + 4]]));
  const near = shapes.filter((s) => !c.geo.includes(s.id) && s.box[0] < east && s.box[2] > west && s.box[1] < north && s.box[3] > south);
  const draw = (l: Shape[]) => l.map((s) => path(s.f as GeoPermissibleObjects) ?? '').join('');
  return { projection, near: draw(near), core: draw(core) };
}

const thumbs = new Map<string, { near: string; core: string }>();
const T = 72;
/** Small cut-out of the map, shown where the Ukraine page used to have a flag. */
export function ConflictThumb({ conflict: c, class: cls = '' }: { conflict: Pick<Conflict, 'id' | 'geo' | 'box'>; class?: string }) {
  const l = useLib();
  const d = useMemo(() => {
    if (!l) return null;
    const have = thumbs.get(c.id);
    if (have) return have;
    const { near, core } = frame(l, c, T, T, 9);
    thumbs.set(c.id, { near, core });
    return { near, core };
  }, [l, c.id]);
  return (
    <svg class={`cf-thumb ${cls}`} viewBox={`0 0 ${T} ${T}`} aria-hidden="true">
      {d && <><path class="cf-near" d={d.near} /><path class="cf-core" d={d.core} /></>}
    </svg>
  );
}

const W = 360, H = 300;
const num = (n: number) => n.toLocaleString('de-DE');
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

function Cities({ conflict, projection }: { conflict: Conflict; projection: GeoProjection }) {
  return (
    <>
      {conflict.cities.map(([name, lon, lat], i) => {
        const [x, y] = projection([lon, lat])!;
        if (x < 0 || y < 0 || x > W || y > H) return null;
        const left = x > W - 90;
        return (
          <g key={name} class={`cf-city ${i ? '' : 'main'}`}>
            <circle cx={x} cy={y} r={i ? 1.8 : 2.6} />
            <text x={x + (left ? -5 : 5)} y={y + 3.5} text-anchor={left ? 'end' : 'start'}>{name}</text>
          </g>
        );
      })}
    </>
  );
}

function ControlLayer({ control, projection, clip }: { control: Control; projection: GeoProjection; clip: string }) {
  const { areas, dots } = useMemo(() => {
    const d = new Map<number, string>();
    for (const [y, x0, x1, p] of control.areas) {
      const [l, t] = projection([x0, y + control.step])!, [r, b] = projection([x1, y])!;
      d.set(p, `${d.get(p) ?? ''}M${l.toFixed(1)} ${t.toFixed(1)}H${r.toFixed(1)}V${b.toFixed(1)}H${l.toFixed(1)}Z`);
    }
    return { areas: [...d], dots: control.towns.map(([lon, lat, p, size, label]) => ({ at: projection([lon, lat])!, p, r: Math.max(1.3, Math.min(4, size / 7)), label })) };
  }, [control, projection]);
  return (
    <>
      <g clip-path={`url(#${clip})`}>{areas.map(([p, d]) => <path key={p} class={`cf-area p${p < 0 ? 'x' : p}`} d={d} />)}</g>
      {dots.map((d, i) => <circle key={i} class={`cf-town p${d.p < 0 ? 'x' : d.p}`} cx={d.at[0]} cy={d.at[1]} r={d.r}><title>{`${d.label}: ${d.p < 0 ? 'umkämpft' : control.parties[d.p]}`}</title></circle>)}
    </>
  );
}

/** Map of a conflict: who holds which town where that is known, and where people were killed. */
export function ConflictMap({ conflict: c, detail, latest }: { conflict: Conflict; detail: Detail | null | undefined; latest?: string }) {
  const l = useLib();
  const [mode, setMode] = useState<'control' | 'events'>('control');
  const [picked, setPicked] = useState<number | null>(null);
  const view = useMemo(() => (l ? frame(l, c, W, H, 14) : null), [l, c.id]);
  const control = detail?.control;
  const showControl = !!control && mode === 'control';
  const points = detail?.points ?? [];
  const clip = `cf-clip-${c.id}`;
  const r = (n: number) => Math.min(16, 2.2 + Math.sqrt(n) * 0.9);
  const isNew = (iso: string) => !!latest && iso.slice(0, 7) === latest;
  const at = picked === null ? null : points[picked];
  const monthName = latest && new Date(`${latest}-15T12:00:00`).toLocaleDateString('de-DE', { month: 'long' });
  return (
    <section class="ua-map wx-panel glass">
      {control && points.length > 0 && (
        <div class="segmented cf-modes" role="radiogroup" aria-label="Karte">
          {([['control', 'Wer kontrolliert was'], ['events', 'Wo gekämpft wird']] as const).map(([v, label]) => <button key={v} role="radio" aria-checked={mode === v} class={mode === v ? 'on' : ''} onClick={() => setMode(v)}>{label}</button>)}
        </div>
      )}
      <svg class="cf-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={showControl ? `Karte: ${c.name}, Orte nach Kontrolle` : `Karte: ${c.name}, Orte mit tödlicher Gewalt`}>
        {view && (
          <>
            <clipPath id={clip}><path d={view.core} /></clipPath>
            <path class="ua-nb" d={view.near} />
            <path class="cf-land" d={view.core} />
            {showControl && <ControlLayer control={control} projection={view.projection} clip={clip} />}
            <path class="ua-border" d={view.core} />
            {!showControl && points.map((p, i) => {
              const [x, y] = view.projection([p[0], p[1]])!;
              if (x < -10 || y < -10 || x > W + 10 || y > H + 10) return null;
              return <circle key={i} class={`cf-event ${isNew(p[4]) ? 'new' : ''} ${picked === i ? 'on' : ''}`} cx={x} cy={y} r={r(p[2])} onClick={() => setPicked(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(i)} />;
            })}
            <Cities conflict={c} projection={view.projection} />
          </>
        )}
      </svg>
      {showControl ? (
        <>
          <div class="ua-legend small">
            {control.parties.map((p, i) => <span key={p}><i class={`ua-sw cf-sw p${i}`} />{p}</span>)}
            {control.towns.some((t) => t[2] < 0) && <span><i class="ua-sw cf-sw px" />Umkämpft</span>}
          </div>
          <p class="muted small">
            Zuletzt bearbeitet am {day(control.date)}. Orte nach Kontrolle, von Freiwilligen der <a href={control.source} target="_blank" rel="noopener">Wikipedia</a> zusammengetragen (CC BY-SA 4.0). Gefärbt ist die Umgebung der Orte, farblose Gebiete haben keine Angabe. Karte: Natural Earth. Grobe Übersicht, keine taktische Lage.
          </p>
        </>
      ) : points.length > 0 ? (
        <>
          <div class="ua-legend small">
            {monthName && <span><i class="ua-sw cf-sw new" />{monthName}</span>}
            <span><i class="ua-sw cf-sw old" />Früher, bis zu fünf Monate</span>
          </div>
          <p class="cf-readout small" aria-live="polite">{at ? `${num(at[2])} Tote bei ${num(at[3])} ${at[3] === 1 ? 'Ereignis' : 'Ereignissen'}, zuletzt am ${day(at[4])}` : 'Größere Kreise: mehr Tote. Tippe auf einen Kreis für Zahlen.'}</p>
          <p class="muted small">Die Karte zeigt, wo Menschen getötet wurden, nicht wer ein Gebiet kontrolliert. Daten: <a href="https://ucdp.uu.se/" target="_blank" rel="noopener">UCDP</a>, Universität Uppsala (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), vorläufig und etwa einen Monat alt. Karte: Natural Earth.</p>
        </>
      ) : (
        <p class="muted small">{detail === undefined ? 'Lädt …' : 'Für dieses Gebiet liegen noch keine Ereignisdaten vor. Sie erscheinen etwa einen Monat später. '}{detail !== undefined && 'Karte: Natural Earth.'}</p>
      )}
    </section>
  );
}
