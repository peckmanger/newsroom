import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Entry } from '../cluster';
import { countriesOf, countryById } from '../geo';
import type { Region } from '../sources';

type Geo = typeof import('d3-geo');
interface World { geo: Geo; countries: GeoJSON.Feature[] }

let world: Promise<World> | null = null;
const loadWorld = () =>
  (world ??= Promise.all([import('d3-geo'), import('topojson-client'), import('world-atlas/countries-110m.json')]).then(([geo, topo, w]) => {
    const t = (w as any).default ?? w;
    return { geo, countries: (topo.feature(t, t.objects.countries) as any).features as GeoJSON.Feature[] };
  }));

const EU = new Set(['040', '056', '100', '191', '196', '203', '208', '233', '246', '250', '276', '300', '348', '372', '380', '428', '440', '442', '470', '528', '616', '620', '642', '703', '705', '724', '752']);
const id3 = (f: GeoJSON.Feature) => String(f.id ?? '').padStart(3, '0');

const TEXT: Record<Region, [string, string]> = {
  de: ['Deutschland', 'Bund, Länder und was das Land bewegt'],
  eu: ['Europa', 'Die EU und ihre Nachbarn'],
  world: ['International', 'Was in der Welt passiert']
};

/** Header for a Top-News region: own map in the region's colours, with dots where the stories are. */
export function RegionBanner({ area, entries }: { area: Region; entries: Entry[] }) {
  const [w, setW] = useState<World | null>(null);
  useEffect(() => {
    loadWorld().then(setW).catch(() => undefined);
  }, []);
  const W = 150, H = 130;

  const map = useMemo(() => {
    if (!w) return null;
    const { geo, countries } = w;
    const ids = new Map<string, number>();
    for (const e of entries) for (const id of new Set([e.lead, ...e.related].flatMap(countriesOf))) ids.set(id, (ids.get(id) ?? 0) + 1);
    if (area === 'de') {
      const de = countries.find((f) => id3(f) === '276')!;
      const pr = geo.geoMercator().fitExtent([[6, 4], [W - 6, H - 4]], de);
      return { shapes: [{ d: geo.geoPath(pr)(de) ?? '', cls: 'rb-de' }], dots: [] as { x: number; y: number; r: number }[] };
    }
    if (area === 'eu') {
      const pr = geo.geoConicConformal().rotate([-12, 0]).parallels([40, 60]).fitExtent([[0, 0], [W, H]], { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: [[-10, 36], [30, 36], [-10, 64], [32, 66]] } } as any);
      const path = geo.geoPath(pr);
      const shapes = countries.map((f) => ({ d: path(f) ?? '', cls: EU.has(id3(f)) ? 'rb-eu-in' : 'rb-eu-out' }));
      const dots = [...ids.entries()].flatMap(([id, n]) => {
        const c = countryById(id);
        if (!c || c.region !== 'eu') return [];
        const p = pr([c.lon, c.lat]);
        return p && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H ? [{ x: p[0], y: p[1], r: 2.5 + Math.sqrt(n) * 1.6 }] : [];
      });
      return { shapes, dots };
    }
    const pr = geo.geoNaturalEarth1().fitExtent([[2, 10], [W - 2, H - 10]], { type: 'Sphere' } as any);
    const path = geo.geoPath(pr);
    const shapes = [{ d: path({ type: 'Sphere' } as any) ?? '', cls: 'rb-sea' }, ...countries.map((f) => ({ d: path(f) ?? '', cls: 'rb-world' }))];
    const dots = [...ids.entries()].flatMap(([id, n]) => {
      const c = countryById(id);
      if (!c || c.id === 'eu') return [];
      const p = pr([c.lon, c.lat]);
      return p ? [{ x: p[0], y: p[1], r: 2 + Math.sqrt(n) * 1.5 }] : [];
    });
    return { shapes, dots };
  }, [w, area, entries]);

  const [title, sub] = TEXT[area];
  return (
    <section class={`region-banner rb-${area}`} aria-label={title}>
      <div class="rb-text">
        <div class="rb-title">{title}</div>
        <div class="rb-sub">{sub}</div>
        <div class="rb-count">{entries.length} {entries.length === 1 ? 'Top-Meldung' : 'Top-Meldungen'}</div>
      </div>
      <svg class="rb-map" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {area === 'de' && (
          <defs>
            <linearGradient id="rb-flag" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#1a1a1a" /><stop offset="0.333" stop-color="#1a1a1a" />
              <stop offset="0.333" stop-color="#dd0000" /><stop offset="0.666" stop-color="#dd0000" />
              <stop offset="0.666" stop-color="#ffce00" /><stop offset="1" stop-color="#ffce00" />
            </linearGradient>
          </defs>
        )}
        {map?.shapes.map((s, i) => <path key={i} d={s.d} class={s.cls} />)}
        {area === 'eu' && (
          <g class="rb-stars" transform={`translate(${W - 26} 24)`}>
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * Math.PI * 2;
              return <circle key={i} cx={Math.cos(a) * 15} cy={Math.sin(a) * 15} r="1.8" />;
            })}
          </g>
        )}
        {map?.dots.map((d, i) => <circle key={i} class="rb-dot" cx={d.x} cy={d.y} r={d.r} />)}
      </svg>
    </section>
  );
}
