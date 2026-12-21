import { useSwipeBack } from '../swipe';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { countriesOf, countryById } from '../geo';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack } from './Icons';

type GeoLib = typeof import('d3-geo');
interface Shapes { land: GeoJSON.Feature | GeoJSON.FeatureCollection; borders: GeoJSON.MultiLineString }

const DAY = 24 * 60 * 60 * 1000;
const MAX_ZOOM = 6;

interface Point { id: string; x: number; y: number; lon: number; lat: number; n: number; breaking: boolean }
export interface Dot { ids: string[]; x: number; y: number; lon: number; lat: number; n: number; r: number; breaking: boolean }

/** Dot size grows with the number of stories, a little with zoom too. */
export const dotRadius = (n: number, zoom: number) => (4 + Math.sqrt(n) * 3) * (0.9 + 0.1 * Math.min(zoom, 4));

/**
 * Merges dots that would overlap on screen into one bigger dot, biggest first. Zooming in spreads
 * the countries apart, so clusters split up on their own.
 */
export function cluster(points: Point[], zoom: number): Dot[] {
  const out: Dot[] = [];
  for (const p of [...points].sort((a, b) => b.n - a.n)) {
    const r = dotRadius(p.n, zoom);
    const hit = out.find((d) => Math.hypot(d.x - p.x, d.y - p.y) < (d.r + r) * 0.85);
    if (hit) {
      hit.ids.push(p.id);
      hit.n += p.n;
      hit.r = dotRadius(hit.n, zoom);
      hit.breaking ||= p.breaking;
    } else out.push({ ids: [p.id], x: p.x, y: p.y, lon: p.lon, lat: p.lat, n: p.n, r, breaking: p.breaking });
  }
  return out;
}
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Map shapes (Natural Earth via world-atlas, public domain) load only when the globe opens. */
async function loadShapes(): Promise<{ geo: GeoLib; shapes: Shapes }> {
  const [geo, topo, world] = await Promise.all([import('d3-geo'), import('topojson-client'), import('world-atlas/countries-110m.json')]);
  const t = (world as any).default ?? world;
  return {
    geo,
    shapes: {
      land: topo.feature(t, t.objects.land) as any,
      borders: topo.mesh(t, t.objects.countries, (a: unknown, b: unknown) => a !== b) as GeoJSON.MultiLineString
    }
  };
}

/** Side view: where today's stories happen, as dots on a globe you can turn. */
export function GlobeSheet({ articles, onClose, onOpen, onUkraine }: { articles: Article[]; onClose: () => void; onOpen: (a: Article) => void; onUkraine?: () => void }) {
  const swipe = useSwipeBack(onClose);
  const [lib, setLib] = useState<{ geo: GeoLib; shapes: Shapes } | null>(null);
  const [rot, setRot] = useState<[number, number]>([-10, -35]);
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; r: [number, number] } | null>(null);
  const spinning = useRef(!reduceMotion());
  const size = Math.min(360, (typeof window !== 'undefined' ? window.innerWidth : 390) - 40);

  useEffect(() => {
    loadShapes().then(setLib).catch(() => undefined);
  }, []);

  // Slow turn until the first touch.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (spinning.current) setRot(([l, p]) => [(l + 0.12) % 360, p]);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const byCountry = useMemo(() => {
    const now = Date.now();
    const m = new Map<string, Article[]>();
    for (const a of articles) {
      if (now - a.date > DAY) continue;
      for (const id of countriesOf(a)) m.set(id, [...(m.get(id) ?? []), a]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [articles]);

  const turnTo = (id: string) => {
    const c = countryById(id);
    if (!c) return;
    setPicked(id);
    rotateTo(c.lon, c.lat);
  };

  /** Turns the globe so that a point faces the viewer, optionally zooming to `toZoom`. */
  const rotateTo = (lon: number, lat: number, toZoom?: number) => {
    spinning.current = false;
    const from = rot;
    const z0 = zoom;
    const z1 = toZoom ?? zoom;
    const to: [number, number] = [-lon, -Math.max(-60, Math.min(60, lat))];
    let dl = to[0] - from[0];
    dl = ((dl + 540) % 360) - 180;
    if (reduceMotion()) { setZoom(z1); return setRot(to); }
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      setRot([from[0] + dl * e, from[1] + (to[1] - from[1]) * e]);
      setZoom(z0 + (z1 - z0) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const clampZoom = (z: number) => Math.max(1, Math.min(MAX_ZOOM, z));
  const onDown = (e: PointerEvent) => {
    spinning.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag.current = null;
    } else drag.current = { x: e.clientX, y: e.clientY, r: rot };
  };
  const onMove = (e: PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      setZoom(clampZoom(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.d))));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const k = 180 / size / zoom;
    setRot([d.r[0] + (e.clientX - d.x) * k, Math.max(-80, Math.min(80, d.r[1] - (e.clientY - d.y) * k))]);
  };
  const onUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      drag.current = { x: p.x, y: p.y, r: rot };
    } else drag.current = null;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    spinning.current = false;
    setZoom((z) => clampZoom(z * Math.exp(-e.deltaY / 400)));
  };

  const view = useMemo(() => {
    if (!lib) return null;
    const { geo } = lib;
    const projection = geo.geoOrthographic().scale((size / 2 - 2) * zoom).translate([size / 2, size / 2]).rotate([rot[0], rot[1], 0]).clipAngle(90);
    const path = geo.geoPath(projection);
    const center: [number, number] = [-rot[0], -rot[1]];
    const points = byCountry
      .map(([id, list]) => {
        const c = countryById(id)!;
        if (geo.geoDistance([c.lon, c.lat], center) > Math.PI / 2 - 0.05) return null;
        const [x, y] = projection([c.lon, c.lat])!;
        if (x < -20 || y < -20 || x > size + 20 || y > size + 20) return null;
        return { id, x, y, lon: c.lon, lat: c.lat, n: list.length, breaking: list.some((a) => a.breaking) };
      })
      .filter(Boolean) as Point[];
    return { sphere: path({ type: 'Sphere' }) ?? '', land: path(lib.shapes.land as any) ?? '', borders: path(lib.shapes.borders) ?? '', dots: cluster(points, zoom) };
  }, [lib, rot, byCountry, size, zoom]);

  const tapDot = (d: Dot) => {
    if (d.ids.length === 1) return turnTo(d.ids[0]);
    // Several countries share this dot: zoom in until they separate.
    setPicked(null);
    rotateTo(d.lon, d.lat, Math.min(MAX_ZOOM, Math.max(zoom * 2.2, 2.5)));
  };

  const list = picked ? byCountry.find(([id]) => id === picked)?.[1] ?? [] : [];

  return (
    <div class="reader globe-sheet" role="dialog" aria-modal="true" aria-label="Globus" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="reader-content">
          <h1 class="globe-title">Weltlage</h1>
          <p class="muted small">Wo die Meldungen der letzten 24 Stunden spielen. Dreh die Kugel mit dem Finger, zoome mit zwei Fingern. Große Punkte fassen nahe Länder zusammen; tippen zoomt hinein.</p>
          <div class="globe-wrap">
            <svg class="globe" width={size} height={size} viewBox={`0 0 ${size} ${size}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} role="img" aria-label="Globus mit Meldungen nach Land">
              {view ? (
                <>
                  <path class="globe-sea" d={view.sphere} />
                  <path class="globe-land" d={view.land} />
                  <path class="globe-borders" d={view.borders} />
                  {view.dots.map((d) => (
                    <g key={d.ids.join()} class={`globe-dot ${d.breaking ? 'is-breaking' : ''} ${picked && d.ids.includes(picked) ? 'on' : ''}`} onClick={() => tapDot(d)}>
                      <circle cx={d.x} cy={d.y} r={d.r + 8} class="hit" />
                      <circle cx={d.x} cy={d.y} r={d.r} class="pulse" />
                      <circle cx={d.x} cy={d.y} r={d.r} />
                      {d.r >= 11 && <text x={d.x} y={d.y + 4} class="globe-n">{d.n}</text>}
                      {zoom >= 2 && d.ids.length === 1 && <text x={d.x} y={d.y + d.r + 12} class="globe-label">{countryById(d.ids[0])?.name}</text>}
                    </g>
                  ))}
                  <path class="globe-rim" d={view.sphere} />
                </>
              ) : (
                <circle cx={size / 2} cy={size / 2} r={size / 2 - 2} class="globe-sea" />
              )}
            </svg>
            <div class="globe-zoom glass">
              <button onClick={() => { spinning.current = false; setZoom((z) => clampZoom(z * 1.6)); }} aria-label="Hineinzoomen" disabled={zoom >= MAX_ZOOM}>+</button>
              <button onClick={() => setZoom((z) => clampZoom(z / 1.6))} aria-label="Herauszoomen" disabled={zoom <= 1}>−</button>
            </div>
          </div>

          {onUkraine && (
            <button class="tile glass ua-tile" onClick={onUkraine}>
              <span class="tile-title">Krieg in der Ukraine</span>
              <span class="muted small">Frontverlauf und Top-Meldungen</span>
            </button>
          )}
          {picked ? (
            <section class="wx-panel glass globe-list">
              <div class="globe-list-head">
                <h2 class="group-title">{countryById(picked)?.name} · {list.length} {list.length === 1 ? 'Meldung' : 'Meldungen'}</h2>
                <button class="btn" onClick={() => setPicked(null)}>Alle Länder</button>
              </div>
              {list.map((a) => (
                <button key={a.id} class="perspective" onClick={() => onOpen(a)}>
                  <span class="meta">{sourceById(a.sourceId)?.name} · {timeAgo(a.date)}</span>
                  <span class="perspective-title">{a.title}</span>
                </button>
              ))}
            </section>
          ) : (
            <section class="wx-panel glass globe-list">
              <h2 class="group-title">Meiste Meldungen</h2>
              {byCountry.length === 0 && <p class="muted small">Noch keine Meldungen geladen.</p>}
              {byCountry.slice(0, 20).map(([id, l]) => (
                <button key={id} class="globe-row" onClick={() => turnTo(id)}>
                  <span>{countryById(id)?.name}</span>
                  <span class="globe-count">{l.length}</span>
                </button>
              ))}
            </section>
          )}
          <p class="muted small credit">Karte: Natural Earth (gemeinfrei). Länder werden an Namen in den Schlagzeilen erkannt und können danebenliegen.</p>
        </div>
      </div>
    </div>
  );
}

