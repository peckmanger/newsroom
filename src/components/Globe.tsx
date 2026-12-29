import { useSwipeBack } from '../swipe';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { countriesOf, countryById } from '../geo';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack } from './Icons';

type GeoLib = typeof import('d3-geo');
interface Shapes { land: GeoJSON.Feature | GeoJSON.FeatureCollection; borders: GeoJSON.MultiLineString; countries: GeoJSON.Feature[] }

const DAY = 24 * 60 * 60 * 1000;
const MAX_ZOOM = 6;

interface Point { id: string; x: number; y: number; lon: number; lat: number; n: number; breaking: boolean }
export interface Dot { ids: string[]; x: number; y: number; lon: number; lat: number; n: number; r: number; breaking: boolean }

/** Dot size grows with the number of stories, a little with zoom too. `scale` enlarges it on a big globe. */
export const dotRadius = (n: number, zoom: number, scale = 1) => scale * (4 + Math.sqrt(n) * 3) * (0.9 + 0.1 * Math.min(zoom, 4));

/**
 * Merges dots that would overlap on screen into one bigger dot, biggest first. Zooming in spreads
 * the countries apart, so clusters split up on their own.
 */
export function cluster(points: Point[], zoom: number, scale = 1): Dot[] {
  const out: Dot[] = [];
  for (const p of [...points].sort((a, b) => b.n - a.n)) {
    const r = dotRadius(p.n, zoom, scale);
    const hit = out.find((d) => Math.hypot(d.x - p.x, d.y - p.y) < (d.r + r) * 0.85);
    if (hit) {
      hit.ids.push(p.id);
      hit.n += p.n;
      hit.r = dotRadius(hit.n, zoom, scale);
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
      borders: topo.mesh(t, t.objects.countries, (a: unknown, b: unknown) => a !== b) as GeoJSON.MultiLineString,
      countries: (topo.feature(t, t.objects.countries) as unknown as GeoJSON.FeatureCollection).features
    }
  };
}

/** Stories of the last 24 hours by country, the country with the most first. */
export function storiesByCountry(articles: Article[], now = Date.now()): [string, Article[]][] {
  const m = new Map<string, Article[]>();
  for (const a of articles) {
    if (now - a.date > DAY) continue;
    for (const id of countriesOf(a)) m.set(id, [...(m.get(id) ?? []), a]);
  }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}

/** A place to mark: `n` sets the size of its dot. */
export interface GlobePoint { id: string; lon: number; lat: number; n: number; breaking: boolean; label: string }

/** One dot for each country with stories. */
export const countryPoints = (byCountry: [string, Article[]][]): GlobePoint[] =>
  byCountry.map(([id, list]) => { const c = countryById(id)!; return { id, lon: c.lon, lat: c.lat, n: list.length, breaking: list.some((a) => a.breaking), label: c.name }; });

interface GlobeProps {
  points: GlobePoint[];
  label: string;
  /** Marks conflicts: calmer dots, a number only where several share one, and these countries tinted (ISO numbers). */
  areas?: string[];
  /** Rotation at the start. */
  start?: [number, number];
  width: number;
  height: number;
  /** Radius of the globe before zooming. */
  radius: number;
  /** Chosen countries. A single one is turned to the front. */
  picked: string[];
  /** A dot was chosen; it stands for several countries when they are too close to tell apart. */
  onPick: (ids: string[]) => void;
  /** Reports the countries in sight once the globe is zoomed in, null when all of it shows. */
  onView?: (ids: string[] | null) => void;
}

/** The globe itself with its zoom buttons. It may be larger than its box; the box is the window onto it. */
export function Globe({ points: places, label, areas, start = [-10, -35], width, height, radius, picked, onPick, onView }: GlobeProps) {
  const [lib, setLib] = useState<{ geo: GeoLib; shapes: Shapes } | null>(null);
  const [rot, setRot] = useState<[number, number]>(start);
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const drag = useRef<{ x: number; y: number; r: [number, number] } | null>(null);
  /** Turning the globe ends in a click too, which must not choose a dot. */
  const moved = useRef(false);
  const spinning = useRef(!reduceMotion());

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

  useEffect(() => {
    const c = picked.length === 1 ? places.find((p) => p.id === picked[0]) ?? countryById(picked[0]) : undefined;
    if (c) rotateTo(c.lon, c.lat);
    // Beside a list that follows the view, choosing nothing means the whole world.
    else if (onView && !picked.length) setZoom(1);
  }, [picked]);

  const clampZoom = (z: number) => Math.max(1, Math.min(MAX_ZOOM, z));
  const onDown = (e: PointerEvent) => {
    spinning.current = false;
    if (pointers.current.size === 0) moved.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      moved.current = true;
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag.current = null;
    } else drag.current = { x: e.clientX, y: e.clientY, r: rot };
  };
  const onMove = (e: PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    if (e.buttons === 0) return onUp(e); // released outside the globe
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      setZoom(clampZoom(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.d))));
      return;
    }
    const d = drag.current;
    if (!d) return;
    // Capture only once it is a turn: a captured pointer sends its click to the globe instead of the dot.
    if (!moved.current && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) {
      moved.current = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    const k = 90 / radius / zoom;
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
    const projection = geo.geoOrthographic().scale(radius * zoom).translate([width / 2, height / 2]).rotate([rot[0], rot[1], 0]).clipAngle(90);
    const path = geo.geoPath(projection);
    const center: [number, number] = [-rot[0], -rot[1]];
    const points = places
      .map((c) => {
        if (geo.geoDistance([c.lon, c.lat], center) > Math.PI / 2 - 0.05) return null;
        const [x, y] = projection([c.lon, c.lat])!;
        if (x < -20 || y < -20 || x > width + 20 || y > height + 20) return null;
        return { id: c.id, x, y, lon: c.lon, lat: c.lat, n: c.n, breaking: c.breaking };
      })
      .filter(Boolean) as Point[];
    return { sphere: path({ type: 'Sphere' }) ?? '', land: path(lib.shapes.land as any) ?? '', borders: path(lib.shapes.borders) ?? '', areas: areas ? lib.shapes.countries.filter((f) => areas.includes(String(f.id))).map((f) => path(f as any) ?? '').join('') : '', dots: cluster(points, zoom, Math.max(1, Math.min(1.5, radius / 200))) };
  }, [lib, rot, places, areas, width, height, radius, zoom]);

  const tapDot = (d: Dot) => {
    if (moved.current) return;
    // Several countries share this dot: zoom in until they separate.
    if (d.ids.length > 1) rotateTo(d.lon, d.lat, Math.min(MAX_ZOOM, Math.max(zoom * 2.2, 2.5)));
    onPick(d.ids);
  };

  // Wait until the globe rests, so the list beside it does not flicker while it turns.
  const inView = view && zoom > 1.3 ? view.dots.flatMap((d) => d.ids).sort().join() : null;
  useEffect(() => {
    if (!onView) return;
    const t = setTimeout(() => onView(inView === null ? null : inView.split(',').filter(Boolean)), 250);
    return () => clearTimeout(t);
  }, [inView]);

  return (
    <>
      <svg class={`globe ${areas ? 'conflicts' : ''}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} role="img" aria-label={label}>
        {view ? (
          <>
            <path class="globe-sea" d={view.sphere} />
            <path class="globe-land" d={view.land} />
            {view.areas && <path class="globe-area" d={view.areas} />}
            <path class="globe-borders" d={view.borders} />
            {view.dots.map((d) => (
              <g key={d.ids.join()} class={`globe-dot ${d.breaking ? 'is-breaking' : ''} ${d.ids.some((id) => picked.includes(id)) ? 'on' : ''}`} onClick={() => tapDot(d)}>
                <circle cx={d.x} cy={d.y} r={d.r + 8} class="hit" />
                <circle cx={d.x} cy={d.y} r={d.r} class="pulse" />
                <circle cx={d.x} cy={d.y} r={d.r} />
                {areas ? d.ids.length > 1 && <text x={d.x} y={d.y + 4} class="globe-n">{d.ids.length}</text> : d.r >= 11 && <text x={d.x} y={d.y + 4} class="globe-n">{d.n}</text>}
                {zoom >= (areas ? 1.5 : 2) && d.ids.length === 1 && <text x={d.x} y={d.y + d.r + 12} class="globe-label">{places.find((p) => p.id === d.ids[0])?.label}</text>}
              </g>
            ))}
            <path class="globe-rim" d={view.sphere} />
          </>
        ) : (
          <circle cx={width / 2} cy={height / 2} r={radius} class="globe-sea" />
        )}
      </svg>
      <div class="globe-zoom glass">
        <button onClick={() => { spinning.current = false; setZoom((z) => clampZoom(z * 1.6)); }} aria-label="Hineinzoomen" disabled={zoom >= MAX_ZOOM}>+</button>
        <button onClick={() => setZoom((z) => clampZoom(z / 1.6))} aria-label="Herauszoomen" disabled={zoom <= 1}>−</button>
      </div>
    </>
  );
}

export const NEWS_CREDIT = 'Karte: Natural Earth (gemeinfrei). Länder werden an Namen in den Schlagzeilen erkannt und können danebenliegen.';

/** Desktop: the globe fills the article column. What belongs to it is in the list column. */
export function GlobePane({ title, text, credit, onClose, ...globe }: Omit<GlobeProps, 'width' | 'height' | 'radius'> & { title: string; text: string; credit: string; onClose: () => void }) {
  const page = useSwipeBack(onClose);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div class="reader globe-sheet globe-pane" aria-label={title} {...page}>
      <div class="globe-stage" ref={box}>
        {size && <Globe {...globe} width={size.w} height={size.h} radius={Math.max(80, Math.min(size.w, size.h) / 2 - 48)} />}
      </div>
      <div class="globe-intro">
        <h1 class="globe-title">{title}</h1>
        <p class="muted small">{text}</p>
      </div>
      <p class="muted small globe-credit">{credit}</p>
    </div>
  );
}

/** Side view: where today's stories happen, as dots on a globe you can turn. */
export function GlobeSheet({ articles, onClose, onOpen, onConflicts }: { articles: Article[]; onClose: () => void; onOpen: (a: Article) => void; onConflicts?: () => void }) {
  const swipe = useSwipeBack(onClose);
  const [picked, setPicked] = useState<string[]>([]);
  const size = Math.min(360, (typeof window !== 'undefined' ? window.innerWidth : 390) - 40);
  const byCountry = useMemo(() => storiesByCountry(articles), [articles]);
  const points = useMemo(() => countryPoints(byCountry), [byCountry]);
  // A dot for several countries only zooms in here; the list below shows one country.
  const country = picked.length === 1 ? picked[0] : null;
  const list = country ? byCountry.find(([id]) => id === country)?.[1] ?? [] : [];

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
            <Globe points={points} label="Globus mit Meldungen nach Land" width={size} height={size} radius={size / 2 - 2} picked={picked} onPick={(ids) => setPicked(ids.length === 1 ? ids : [])} />
          </div>

          {onConflicts && (
            <button class="tile glass ua-tile" onClick={onConflicts}>
              <span class="tile-title">Konflikte &amp; Kriege</span>
              <span class="muted small">Übersicht und Karten</span>
            </button>
          )}
          {country ? (
            <section class="wx-panel glass globe-list">
              <div class="globe-list-head">
                <h2 class="group-title">{countryById(country)?.name} · {list.length} {list.length === 1 ? 'Meldung' : 'Meldungen'}</h2>
                <button class="btn" onClick={() => setPicked([])}>Alle Länder</button>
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
                <button key={id} class="globe-row" onClick={() => setPicked([id])}>
                  <span>{countryById(id)?.name}</span>
                  <span class="globe-count">{l.length}</span>
                </button>
              ))}
            </section>
          )}
          <p class="muted small credit">{NEWS_CREDIT}</p>
        </div>
      </div>
    </div>
  );
}

