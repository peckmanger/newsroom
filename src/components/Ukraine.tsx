import { useEffect, useMemo, useState } from 'preact/hooks';

/** Built by scripts/fetch-front.mjs from VIINA (ODbL). Grid cells of `cell` degrees, south-west corners. */
interface Front { date: string; cell: number; ru: [number, number][]; contested: [number, number][] }

type Geo = typeof import('d3-geo');

function cellsToGeo(cells: [number, number][], size: number): GeoJSON.MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: cells.map(([x, y]) => [[[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]])
  };
}

/** The front line in Ukraine. */
export function FrontMap() {
  const [state, setState] = useState<{ geo: Geo; region: GeoJSON.FeatureCollection; front: Front | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([
      import('d3-geo'),
      import('../data/ua-region.json'),
      fetch(`${import.meta.env.BASE_URL}feeds/front.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    ])
      .then(([geo, region, front]) => setState({ geo, region: ((region as any).default ?? region) as GeoJSON.FeatureCollection, front }))
      .catch(() => setFailed(true));
  }, []);

  const W = 360, H = 250;
  const view = useMemo(() => {
    if (!state) return null;
    const { geo, region, front } = state;
    const ukraine = region.features.find((f) => String(f.id) === '804') ?? region.features[0];
    const projection = geo.geoConicConformal().parallels([45, 50]).rotate([-31, 0]).fitExtent([[8, 8], [W - 8, H - 8]], ukraine);
    const path = geo.geoPath(projection);
    return {
      neighbours: region.features.filter((f) => f !== ukraine).map((f) => path(f) ?? ''),
      ukraine: path(ukraine) ?? '',
      ru: front ? path(cellsToGeo(front.ru, front.cell)) ?? '' : '',
      contested: front ? path(cellsToGeo(front.contested, front.cell)) ?? '' : '',
      kyiv: projection([30.52, 50.45]),
      date: front?.date
    };
  }, [state]);

  if (failed) return null;
  return (
    <section class="ua-map wx-panel glass">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Karte der Ukraine mit den von Russland besetzten und umkämpften Gebieten">
        {view && (
          <>
            {view.neighbours.map((d, i) => <path key={i} class="ua-nb" d={d} />)}
            <path class="ua-land" d={view.ukraine} />
            <path class="ua-ru" d={view.ru} />
            <path class="ua-con" d={view.contested} />
            <path class="ua-border" d={view.ukraine} />
            {view.kyiv && (
              <g class="ua-city">
                <circle cx={view.kyiv[0]} cy={view.kyiv[1]} r="3" />
                <text x={view.kyiv[0] + 6} y={view.kyiv[1] + 4}>Kyjiw</text>
              </g>
            )}
          </>
        )}
      </svg>
      <div class="ua-legend small">
        <span><i class="ua-sw ru" />Von Russland kontrolliert</span>
        <span><i class="ua-sw con" />Umkämpft</span>
      </div>
      <p class="muted small">
        {view?.date ? `Stand ${new Date(view.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}. ` : state && !state.front ? 'Die Frontdaten sind gerade nicht verfügbar. ' : ''}
        Ortschaften nach Kontrolle, Mehrheit aus mehreren Quellen. Daten: <a href="https://github.com/zhukovyuri/VIINA" target="_blank" rel="noopener">VIINA</a> (Zhukov, University of Michigan), <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener">ODbL</a>; Orte: GeoNames (CC BY 4.0); Karte: Natural Earth. Grobe Übersicht, keine taktische Lage.
      </p>
    </section>
  );
}
