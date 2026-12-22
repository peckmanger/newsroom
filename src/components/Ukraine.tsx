import { useSwipeBack } from '../swipe';
import { Illustration, SectionHero } from './Hero';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { clusterArticles, type Entry } from '../cluster';
import { countriesOf } from '../geo';
import { topScore } from '../top';
import type { Article } from '../types';
import { IconBack, IconExternal } from './Icons';
import { StoryCard } from './Cards';
import { InPane } from '../wide';

/** Built by scripts/fetch-front.mjs from VIINA (ODbL). Grid cells of `cell` degrees, south-west corners. */
interface Front { date: string; cell: number; ru: [number, number][]; contested: [number, number][] }

export const isUkraineStory = (a: Article) => countriesOf(a).includes('ua');

type Geo = typeof import('d3-geo');

function cellsToGeo(cells: [number, number][], size: number): GeoJSON.MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: cells.map(([x, y]) => [[[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]])
  };
}

function FrontMap() {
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

/** The top stories on the war of the last three days. */
export function ukraineEntries(articles: Article[], now = Date.now()): Entry[] {
  return clusterArticles(articles.filter(isUkraineStory))
    .filter((e) => now - e.lead.date < 3 * 24 * 60 * 60 * 1000)
    .sort((a, b) => topScore(b, now) - topScore(a, now))
    .slice(0, 15);
}

/** Desktop: stays on top of the Ukraine list and shows the map in the article column. */
export function UkraineMapCard({ selected, onOpen }: { selected: boolean; onOpen: () => void }) {
  return (
    <div class="ua-pin">
      <button class={`section-tile ua-map-card ${selected ? 'is-selected' : ''}`} style={{ '--accent-c': '#2563eb' } as any} aria-current={selected ? 'true' : undefined} onClick={onOpen}>
        <span class="ua-map-card-text">
          <span class="tile-title">Karte und Überblick</span>
          <span class="tile-sub">Frontverlauf und detaillierte Karten</span>
        </span>
        <Illustration art="ukraine" class="tile-illu" />
      </button>
    </div>
  );
}

/**
 * Section on the war in Ukraine: own map, the top stories on it, links to detailed maps.
 * On the desktop the stories are in the list column, so this page leaves them out.
 */
export function UkraineSheet({ articles, readIds, onClose, onOpen }: { articles: Article[]; readIds: string[]; onClose: () => void; onOpen: (a: Article) => void }) {
  const swipe = useSwipeBack(onClose);
  const inPane = useContext(InPane);
  const stories = useMemo(() => (inPane ? [] : ukraineEntries(articles)), [articles, inPane]);

  return (
    <div class="reader ua-sheet" role="dialog" aria-modal="true" aria-label="Krieg in der Ukraine" {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker={`Lage am ${new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`} title="Krieg in der Ukraine" sub={inPane ? 'Frontverlauf aus offenen Daten.' : 'Frontverlauf aus offenen Daten und die wichtigsten Meldungen deiner Quellen.'} art="ukraine" accent="#2563eb" />
        <div class="reader-content">
          <FrontMap />
          {!inPane && <h2 class="section-h2">Top-Meldungen</h2>}
        </div>
        {inPane ? null : stories.length ? (
          <div class="stack">{stories.map((e, i) => <StoryCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} big={i === 0} />)}</div>
        ) : (
          <p class="muted pad">Gerade keine Meldungen zur Ukraine in deinen Quellen.</p>
        )}
        <div class="reader-content">
          <section class="wx-panel glass">
            <h2 class="group-title">Detaillierte Karten</h2>
            <a class="ua-link" href="https://deepstatemap.live/" target="_blank" rel="noopener">DeepStateMap <span class="muted small">ukrainisches Analyseprojekt, täglich</span><IconExternal /></a>
            <a class="ua-link" href="https://understandingwar.org/" target="_blank" rel="noopener">Institute for the Study of War <span class="muted small">tägliche Lageberichte mit Karten</span><IconExternal /></a>
          </section>
        </div>
      </div>
    </div>
  );
}
