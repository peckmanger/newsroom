import { useEffect, useMemo, useState } from 'preact/hooks';
import { ELECTIONS } from '../elections';
import { eligible, sainteLague } from '../seats';
import { BUNDESLAENDER } from '../sources';
import { IconBack } from './Icons';

export interface Result { party: string; value: number }
export interface Parliament { id: string; name: string; shortcut: string; election: string; polls: number; newest: string; average: Result[]; surveys: { institute: string; date: string; persons?: number; results: Result[] }[] }
interface Polls { at: number; parliaments: Parliament[] }

/** Conventional party colours (no logos). CDU/CSU uses the text colour so it shows in dark mode. */
const COLORS: Record<string, string> = {
  'CDU/CSU': 'var(--ink)', CDU: 'var(--ink)', CSU: 'var(--ink)', SPD: '#e3000f', 'Grüne': '#46962b', GRÜNE: '#46962b', FDP: '#ffcc00', AfD: '#009ee0',
  Linke: '#be3075', 'Die Linke': '#be3075', BSW: '#7d254f', FW: '#f7a800', 'Freie Wähler': '#f7a800', SSW: '#003c8f', Sonstige: '#9aa0a6'
};
export const partyColor = (p: string) => COLORS[p] ?? '#9aa0a6';
const SOLID: Record<string, string> = { 'CDU/CSU': 'var(--union)', CDU: 'var(--union)', CSU: 'var(--union)' };
const solid = (p: string) => SOLID[p] ?? partyColor(p);
const short = (p: string) => ({ 'CDU/CSU': 'Union', Sonstige: 'Sonst.', 'Freie Wähler': 'FW', 'Die Linke': 'Linke' })[p] ?? p;
const day = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const longDay = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const BY_LENGTH = [...BUNDESLAENDER].sort((a, b) => b.length - a.length);
/** The Land a parliament belongs to; longest name first so Sachsen-Anhalt is not taken for Sachsen. */
export const stateName = (p: Pick<Parliament, 'name' | 'shortcut'>) =>
  BY_LENGTH.find((b) => p.shortcut === b || p.name === b) ?? BY_LENGTH.find((b) => p.name.includes(b) || p.shortcut.startsWith(b));

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}/.test(s);
/** Next election date: DAWUM only names the election, so dates come from the confirmed list in elections.ts. */
export function nextElection(p: Parliament): string | undefined {
  if (isDate(p.election) && Date.parse(p.election) > Date.now()) return p.election;
  const land = stateName(p);
  return ELECTIONS.find((e) => (land ? e.parliament === land : e.kind === 'bund' && /bundestag/i.test(p.name)) && Date.parse(e.date) > Date.now() - 86400000)?.date;
}

let cache: Promise<Polls | null> | null = null;
export const loadPolls = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/polls.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

export function Bars({ results }: { results: Result[] }) {
  const max = Math.max(35, ...results.map((r) => r.value));
  return (
    <div class="poll-bars" role="img" aria-label={results.map((r) => `${r.party} ${r.value} Prozent`).join(', ')}>
      {results.map((r) => (
        <div key={r.party} class="poll-col">
          <span class="poll-val">{r.value.toLocaleString('de-DE')}</span>
          <span class="poll-bar" style={{ height: `${(r.value / max) * 100}%`, background: partyColor(r.party) }} />
          <span class="poll-party">{short(r.party)}</span>
        </div>
      ))}
    </div>
  );
}

/** Parliament as a half circle of seats, left to right in the order given. */
export function Hemicycle({ seats, total, note }: { seats: [string, number][]; total: number; note: string }) {
  const dots = useMemo(() => {
    const rows = total > 300 ? 11 : total > 120 ? 8 : 6;
    const r0 = 40, r1 = 100;
    const radii = Array.from({ length: rows }, (_, i) => r0 + ((r1 - r0) * i) / (rows - 1));
    const sum = radii.reduce((a, b) => a + b, 0);
    const per = radii.map((r) => Math.round((r / sum) * total));
    per[per.length - 1] += total - per.reduce((a, b) => a + b, 0);
    const pos: { x: number; y: number; a: number }[] = [];
    radii.forEach((r, i) => {
      for (let j = 0; j < per[i]; j++) {
        const a = Math.PI * (1 - (per[i] === 1 ? 0.5 : j / (per[i] - 1)));
        pos.push({ x: 110 + r * Math.cos(a), y: 108 - r * Math.sin(a), a });
      }
    });
    pos.sort((p, q) => q.a - p.a);
    const colors = seats.flatMap(([p, n]) => Array(n).fill(solid(p)));
    const size = total > 300 ? 2.3 : total > 120 ? 3.6 : 5;
    return pos.map((p, i) => ({ ...p, c: colors[i] ?? 'var(--line)', size }));
  }, [seats, total]);
  const majority = Math.floor(total / 2) + 1;
  return (
    <div class="hemi">
      <svg viewBox="0 0 220 116" role="img" aria-label={seats.map(([p, n]) => `${p} ${n}`).join(', ')}>
        {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.size} fill={d.c} />)}
        <text x="110" y="100" class="hemi-total">{total}</text>
        <text x="110" y="112" class="hemi-sub">Mehrheit: {majority}</text>
      </svg>
      <div class="hemi-legend small">{seats.map(([p, n]) => <span key={p}><i style={{ background: solid(p) }} />{short(p)} {n}</span>)}</div>
      <p class="muted small">{note}</p>
    </div>
  );
}

export function seatsFrom(results: Result[], total: number): [string, number][] {
  const s = sainteLague(eligible(results), total);
  return results.filter((r) => s[r.party]).map((r) => [r.party, s[r.party]]);
}

type GeoLib = typeof import('d3-geo');

/** Map of the Länder, each in the colour of the party ahead in its polls. */
function StatesMap({ lands, picked, onPick }: { lands: Map<string, Parliament>; picked: string; onPick: (name: string) => void }) {
  const [lib, setLib] = useState<{ geo: GeoLib; states: GeoJSON.Feature[] } | null>(null);
  useEffect(() => {
    Promise.all([import('d3-geo'), import('../data/de-states.json')]).then(([geo, d]) => {
      const fc = ((d as any).default ?? d) as GeoJSON.FeatureCollection;
      // d3 wants clockwise rings; the source data is counter-clockwise.
      for (const f of fc.features) if (geo.geoArea(f) > 2 * Math.PI) (f.geometry as GeoJSON.MultiPolygon).coordinates.forEach((poly) => poly.forEach((ring) => ring.reverse()));
      setLib({ geo, states: fc.features });
    });
  }, []);
  const W = 300, H = 380;
  const paths = useMemo(() => {
    if (!lib) return [];
    const pr = lib.geo.geoMercator().fitExtent([[6, 6], [W - 6, H - 6]], { type: 'FeatureCollection', features: lib.states } as any);
    const path = lib.geo.geoPath(pr);
    return lib.states.map((f) => {
      const name = String(f.properties?.name);
      const p = lands.get(name);
      const ranked = (p?.average ?? []).filter((r) => r.party !== 'Sonstige');
      const margin = ranked.length > 1 ? ranked[0].value - ranked[1].value : 0;
      return { name, d: path(f) ?? '', c: ranked[0] ? solid(ranked[0].party) : 'var(--soft)', o: ranked[0] ? Math.min(1, 0.45 + margin / 20) : 1, lead: ranked[0] };
    });
  }, [lib, lands]);
  return (
    <svg class="states-map" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Karte der Bundesländer">
      {paths.map((p) => (
        <path key={p.name} d={p.d} fill={p.c} fill-opacity={p.o} class="state" onClick={() => onPick(p.name)} role="button" aria-label={`${p.name}${p.lead ? `, vorn: ${p.lead.party} ${p.lead.value} Prozent` : ''}`} />
      ))}
      {paths.filter((p) => p.name === picked).map((p) => <path key="sel" d={p.d} class="state-sel" />)}
    </svg>
  );
}

export function ParliamentView({ p, seats, title }: { p: Parliament; seats?: number; title?: string }) {
  const total = seats ?? 100;
  return (
    <>
      <section class="wx-panel glass">
        <h2 class="group-title">{title ?? p.name}: Durchschnitt</h2>
        <Bars results={p.average} />
        <p class="muted small">
          Mittel der jeweils neuesten Umfrage von {p.polls} {p.polls === 1 ? 'Institut' : 'Instituten'} (neueste vom {day(p.newest)}).
          {nextElection(p) ? ` Nächste Wahl: ${longDay(nextElection(p)!)}.` : ''}
        </p>
      </section>
      <section class="wx-panel glass">
        <h2 class="group-title">{seats ? 'Sitze, wenn heute gewählt würde' : 'Sitzanteile, wenn heute gewählt würde'}</h2>
        <Hemicycle
          seats={seatsFrom(p.average, total)}
          total={total}
          note={seats ? `Rechnung aus dem Umfrage-Durchschnitt: ${seats} Sitze nach Sainte-Laguë, 5-%-Hürde, ohne Grundmandate.` : 'Rechnung aus dem Umfrage-Durchschnitt mit 5-%-Hürde, auf 100 Sitze. Die echte Größe des Landtags hängt vom Wahlergebnis ab.'}
        />
      </section>
      <section class="wx-panel glass">
        <h2 class="group-title">Einzelne Umfragen</h2>
        {p.surveys.map((s) => (
          <div key={s.institute + s.date} class="poll-row">
            <div class="poll-row-head"><strong>{s.institute}</strong><span class="muted small">{day(s.date)}{s.persons ? ` · ${s.persons.toLocaleString('de-DE')} Befragte` : ''}</span></div>
            <div class="poll-strip">{s.results.map((r) => <span key={r.party} style={{ width: `${r.value}%`, background: partyColor(r.party) }} />)}</div>
            <div class="poll-nums small">{s.results.filter((r) => r.party !== 'Sonstige').map((r) => <span key={r.party}><i style={{ background: partyColor(r.party) }} />{short(r.party)} {r.value.toLocaleString('de-DE')}</span>)}</div>
          </div>
        ))}
      </section>
    </>
  );
}

/** Election polls: own charts and maps from the open DAWUM database. */
export function PollsSheet({ region, onClose }: { region: number; onClose: () => void }) {
  const [data, setData] = useState<Polls | null | undefined>(undefined);
  const [tab, setTab] = useState<'bund' | 'laender' | 'europa'>('bund');
  const [state, setState] = useState(region > 0 ? BUNDESLAENDER[region - 1] : 'Nordrhein-Westfalen');
  useEffect(() => void loadPolls().then(setData), []);

  const bund = data?.parliaments.find((p) => /bundestag/i.test(p.name));
  const eu = data?.parliaments.find((p) => /europ/i.test(p.name));
  const lands = useMemo(() => new Map((data?.parliaments ?? []).flatMap((p) => { const n = stateName(p); return n ? [[n, p] as const] : []; })), [data]);
  const upcoming = ELECTIONS.filter((e) => e.kind === 'land' && e.parliament && Date.parse(e.date) > Date.now() - 86400000);
  const abroad = ELECTIONS.filter((e) => e.kind === 'national' && new Date(e.date).getTime() > Date.now() - 86400000);

  return (
    <div class="reader polls-sheet" role="dialog" aria-modal="true" aria-label="Umfragen">
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="reader-content">
          <div class="polls-kicker">Wahlen und Umfragen</div>
          <h1 class="globe-title">Umfragen</h1>
          <div class={`segments glass polls-tabs seg-${tab}`} role="tablist" aria-label="Ebene">
            {([['bund', 'Bund'], ['laender', 'Länder'], ['europa', 'Europa und Welt']] as const).map(([v, n]) => (
              <button key={v} role="tab" aria-selected={tab === v} class={tab === v ? 'on' : ''} onClick={() => setTab(v)}>{n}</button>
            ))}
          </div>
          {data === undefined && <p class="muted">Lädt …</p>}
          {data === null && <p class="muted">Die Umfragedaten sind gerade nicht verfügbar.</p>}

          {data && tab === 'bund' && bund && <ParliamentView p={bund} seats={630} title="Bundestag" />}

          {data && tab === 'laender' && (
            <>
              <section class="wx-panel glass states-panel">
                <h2 class="group-title">Wer vorne liegt</h2>
                <StatesMap lands={lands} picked={state} onPick={setState} />
                <p class="muted small">Farbe: Partei mit dem höchsten Umfragewert, kräftiger bei größerem Vorsprung. Tippe auf ein Land.</p>
              </section>
              {upcoming.length > 0 && (
                <section class="wx-panel glass">
                  <h2 class="group-title">Nächste Landtagswahlen</h2>
                  {upcoming.slice(0, 6).map((e) => (
                    <button key={e.id} class="globe-row poll-next" onClick={() => setState(e.parliament!)}>
                      <span class="flag-dot" style={{ background: `linear-gradient(90deg, ${e.colors.join(', ')})` }} />
                      <span class="grow">{e.parliament}</span><span class="muted">{longDay(e.date)}</span>
                    </button>
                  ))}
                </section>
              )}
              {lands.get(state) ? <ParliamentView p={lands.get(state)!} title={state} /> : <p class="muted">Für {state} gibt es gerade keine Umfrage.</p>}
            </>
          )}

          {data && tab === 'europa' && (
            <>
              {eu && <ParliamentView p={eu} title="Europawahl in Deutschland" seats={96} />}
              <section class="wx-panel glass">
                <h2 class="group-title">Wahltermine im Ausland</h2>
                {abroad.map((e) => (
                  <div key={e.id} class="globe-row poll-next">
                    <span class="flag-dot" style={{ background: `linear-gradient(90deg, ${e.colors.join(', ')})` }} />
                    <span class="grow">{e.name}</span><span class="muted">{longDay(e.date)}</span>
                  </div>
                ))}
                <p class="muted small">Für andere Länder gibt es keine offene Umfrage-Datenbank wie DAWUM. Die App zeigt deshalb nur die Termine.</p>
              </section>
            </>
          )}

          <p class="muted small credit">
            Umfragen: <a href="https://dawum.de/" target="_blank" rel="noopener">dawum.de</a>, <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License</a>. Karte: Natural Earth. Umfragen sind Momentaufnahmen mit einer Fehlerspanne von meist 2 bis 3 Prozentpunkten.
          </p>
        </div>
      </div>
    </div>
  );
}
