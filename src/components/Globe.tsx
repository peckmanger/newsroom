import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { countriesOf, countryById } from '../geo';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack } from './Icons';

type GeoLib = typeof import('d3-geo');
interface Shapes { land: GeoJSON.Feature | GeoJSON.FeatureCollection; borders: GeoJSON.MultiLineString }

const DAY = 24 * 60 * 60 * 1000;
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
  const [lib, setLib] = useState<{ geo: GeoLib; shapes: Shapes } | null>(null);
  const [rot, setRot] = useState<[number, number]>([-10, -35]);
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
    spinning.current = false;
    setPicked(id);
    const from = rot;
    const to: [number, number] = [-c.lon, -Math.max(-60, Math.min(60, c.lat))];
    let dl = to[0] - from[0];
    dl = ((dl + 540) % 360) - 180;
    if (reduceMotion()) return setRot(to);
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      setRot([from[0] + dl * e, from[1] + (to[1] - from[1]) * e]);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const onDown = (e: PointerEvent) => {
    spinning.current = false;
    drag.current = { x: e.clientX, y: e.clientY, r: rot };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const k = 180 / size;
    setRot([d.r[0] + (e.clientX - d.x) * k, Math.max(-80, Math.min(80, d.r[1] - (e.clientY - d.y) * k))]);
  };
  const onUp = () => (drag.current = null);

  const view = useMemo(() => {
    if (!lib) return null;
    const { geo } = lib;
    const projection = geo.geoOrthographic().scale(size / 2 - 2).translate([size / 2, size / 2]).rotate([rot[0], rot[1], 0]).clipAngle(90);
    const path = geo.geoPath(projection);
    const center: [number, number] = [-rot[0], -rot[1]];
    const dots = byCountry
      .map(([id, list]) => {
        const c = countryById(id)!;
        if (geo.geoDistance([c.lon, c.lat], center) > Math.PI / 2 - 0.05) return null;
        const [x, y] = projection([c.lon, c.lat])!;
        return { id, x, y, r: 4 + Math.sqrt(list.length) * 3, breaking: list.some((a) => a.breaking) };
      })
      .filter(Boolean) as { id: string; x: number; y: number; r: number; breaking: boolean }[];
    return { sphere: path({ type: 'Sphere' }) ?? '', land: path(lib.shapes.land as any) ?? '', borders: path(lib.shapes.borders) ?? '', dots };
  }, [lib, rot, byCountry, size]);

  const list = picked ? byCountry.find(([id]) => id === picked)?.[1] ?? [] : [];

  return (
    <div class="reader globe-sheet" role="dialog" aria-modal="true" aria-label="Globus">
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="reader-content">
          <h1 class="globe-title">Weltlage</h1>
          <p class="muted small">Wo die Meldungen der letzten 24 Stunden spielen. Dreh die Kugel mit dem Finger, tippe auf einen Punkt oder ein Land.</p>
          <div class="globe-wrap">
            <svg class="globe" width={size} height={size} viewBox={`0 0 ${size} ${size}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="img" aria-label="Globus mit Meldungen nach Land">
              {view ? (
                <>
                  <path class="globe-sea" d={view.sphere} />
                  <path class="globe-land" d={view.land} />
                  <path class="globe-borders" d={view.borders} />
                  {view.dots.map((d) => (
                    <g key={d.id} class={`globe-dot ${d.breaking ? 'is-breaking' : ''} ${picked === d.id ? 'on' : ''}`} onClick={() => turnTo(d.id)}>
                      <circle cx={d.x} cy={d.y} r={d.r + 8} class="hit" />
                      <circle cx={d.x} cy={d.y} r={d.r} class="pulse" />
                      <circle cx={d.x} cy={d.y} r={d.r} />
                    </g>
                  ))}
                  <path class="globe-rim" d={view.sphere} />
                </>
              ) : (
                <circle cx={size / 2} cy={size / 2} r={size / 2 - 2} class="globe-sea" />
              )}
            </svg>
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

