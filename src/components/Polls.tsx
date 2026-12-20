import { useEffect, useState } from 'preact/hooks';
import { BUNDESLAENDER } from '../sources';
import { IconBack } from './Icons';

interface Result { party: string; value: number }
interface Parliament { id: string; name: string; shortcut: string; election: string; polls: number; newest: string; average: Result[]; surveys: { institute: string; date: string; persons?: number; results: Result[] }[] }
interface Polls { at: number; parliaments: Parliament[] }

/** Conventional party colours (no logos). CDU/CSU uses the text colour so it shows in dark mode. */
const COLORS: Record<string, string> = {
  'CDU/CSU': 'var(--ink)', CDU: 'var(--ink)', CSU: 'var(--ink)', SPD: '#e3000f', 'Grüne': '#46962b', GRÜNE: '#46962b', FDP: '#ffcc00', AfD: '#009ee0',
  Linke: '#be3075', 'Die Linke': '#be3075', BSW: '#7d254f', FW: '#f7a800', 'Freie Wähler': '#f7a800', SSW: '#003c8f', 'Sonstige': '#9aa0a6'
};
const color = (p: string) => COLORS[p] ?? '#9aa0a6';
const short = (p: string) => ({ 'CDU/CSU': 'Union', Sonstige: 'Sonst.', 'Freie Wähler': 'FW', 'Die Linke': 'Linke' })[p] ?? p;
const day = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

let cache: Promise<Polls | null> | null = null;
const loadPolls = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/polls.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

function Bars({ results }: { results: Result[] }) {
  const max = Math.max(35, ...results.map((r) => r.value));
  return (
    <div class="poll-bars" role="img" aria-label={results.map((r) => `${r.party} ${r.value} Prozent`).join(', ')}>
      {results.map((r) => (
        <div key={r.party} class="poll-col">
          <span class="poll-val">{r.value.toLocaleString('de-DE')}</span>
          <span class="poll-bar" style={{ height: `${(r.value / max) * 100}%`, background: color(r.party) }} />
          <span class="poll-party">{short(r.party)}</span>
        </div>
      ))}
    </div>
  );
}

/** Election polls: own charts from the open DAWUM database. */
export function PollsSheet({ region, onClose }: { region: number; onClose: () => void }) {
  const [data, setData] = useState<Polls | null | undefined>(undefined);
  const [pick, setPick] = useState<string>('');
  useEffect(() => {
    loadPolls().then((d) => {
      setData(d);
      if (d?.parliaments.length) setPick(d.parliaments[0].id);
    });
  }, []);
  const p = data?.parliaments.find((x) => x.id === pick);
  const land = region > 0 ? data?.parliaments.find((x) => x.name.includes(BUNDESLAENDER[region - 1])) : undefined;

  return (
    <div class="reader polls-sheet" role="dialog" aria-modal="true" aria-label="Umfragen">
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="reader-content">
          <h1 class="globe-title">Umfragen</h1>
          {data === undefined && <p class="muted">Lädt …</p>}
          {data === null && <p class="muted">Die Umfragedaten sind gerade nicht verfügbar.</p>}
          {data && (
            <>
              <div class="poll-pick">
                {data.parliaments[0] && <button class={`topic ${pick === data.parliaments[0].id ? 'on' : ''}`} onClick={() => setPick(data.parliaments[0].id)}>{data.parliaments[0].shortcut}</button>}
                {land && land !== data.parliaments[0] && <button class={`topic ${pick === land.id ? 'on' : ''}`} onClick={() => setPick(land.id)}>{land.name}</button>}
                <select class="select" value={pick} onChange={(e) => setPick((e.target as HTMLSelectElement).value)} aria-label="Parlament">
                  {data.parliaments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
              {p && (
                <>
                  <section class="wx-panel glass">
                    <h2 class="group-title">{p.name}: Durchschnitt</h2>
                    <Bars results={p.average} />
                    <p class="muted small">
                      Mittel der jeweils neuesten Umfrage von {p.polls} {p.polls === 1 ? 'Institut' : 'Instituten'} (neueste vom {day(p.newest)}).
                      {p.election ? ` Nächste Wahl: ${new Date(p.election).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}
                    </p>
                  </section>
                  <section class="wx-panel glass">
                    <h2 class="group-title">Einzelne Umfragen</h2>
                    {p.surveys.map((s) => (
                      <div key={s.institute + s.date} class="poll-row">
                        <div class="poll-row-head"><strong>{s.institute}</strong><span class="muted small">{day(s.date)}{s.persons ? ` · ${s.persons.toLocaleString('de-DE')} Befragte` : ''}</span></div>
                        <div class="poll-strip" aria-label={s.results.map((r) => `${r.party} ${r.value} Prozent`).join(', ')}>
                          {s.results.map((r) => <span key={r.party} style={{ width: `${r.value}%`, background: color(r.party) }} title={`${r.party} ${r.value} %`} />)}
                        </div>
                        <div class="poll-nums small">{s.results.filter((r) => r.party !== 'Sonstige').map((r) => <span key={r.party}><i style={{ background: color(r.party) }} />{r.party} {r.value.toLocaleString('de-DE')}</span>)}</div>
                      </div>
                    ))}
                  </section>
                </>
              )}
              <p class="muted small credit">
                Daten von <a href="https://dawum.de/" target="_blank" rel="noopener">dawum.de</a>, <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License</a>. Umfragen sind Momentaufnahmen mit einer Fehlerspanne von meist 2 bis 3 Prozentpunkten.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
