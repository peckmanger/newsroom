import { useContext, useMemo, useState } from 'preact/hooks';
import { conflictEntries, rankConflicts, useDetail, type Conflict, type ConflictState, type Detail } from '../conflicts';
import { store, useStore } from '../storage';
import { useSwipeBack } from '../swipe';
import type { Article } from '../types';
import { InPane } from '../wide';
import { StoryCard } from './Cards';
import { ConflictMap, ConflictThumb } from './ConflictMap';
import { Globe, GlobePane, type GlobePoint } from './Globe';
import { SectionHero } from './Hero';
import { IconBack, IconExternal } from './Icons';
import { FrontMap } from './Ukraine';

export const CONFLICT_ACCENT = '#a8443a';
const CREDIT = 'Karte: Natural Earth (gemeinfrei). Todesopfer: UCDP, Universität Uppsala (CC BY 4.0), vorläufig und etwa einen Monat alt.';
const num = (n: number) => n.toLocaleString('de-DE');
const monthLabel = (m: string, style: 'long' | 'short' | 'narrow' = 'long') => new Date(`${m}-15T12:00:00`).toLocaleDateString('de-DE', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}) });
const reports = (n: number) => `${n} ${n === 1 ? 'Meldung' : 'Meldungen'} heute`;

export function setHidden(id: string, hidden: boolean) {
  const now = store.settings().hiddenConflicts;
  store.setSettings({ hiddenConflicts: hidden ? [...new Set([...now, id])] : now.filter((x) => x !== id) });
}

/** The conflicts that are not hidden, the most important first. */
export function useShown(list: Conflict[], counts: Map<string, number>) {
  const hidden = useStore(store.settings).hiddenConflicts;
  return useMemo(() => {
    const ranked = rankConflicts(list, counts);
    return { shown: ranked.filter((c) => !hidden.includes(c.id)), hidden: ranked.filter((c) => hidden.includes(c.id)) };
  }, [list, counts, hidden.join()]);
}

/** Dots and tinted countries for the globe. */
export function useMarks(shown: Conflict[]) {
  return useMemo(() => ({
    points: shown.map((c): GlobePoint => { const d = c.data?.deaths ?? 0; return { id: c.id, lon: c.at[0], lat: c.at[1], n: d > 3000 ? 5 : d > 1000 ? 3 : d > 300 ? 1.6 : 0.8, breaking: !!c.data?.fresh, label: c.short }; }),
    areas: [...new Set(shown.flatMap((c) => c.geo))]
  }), [shown]);
}

function line(c: Conflict, today: number) {
  const parts = [];
  if (c.data?.deaths) parts.push(`${num(c.data.deaths)} Tote in fünf Monaten`);
  if (today) parts.push(reports(today));
  return parts.join(' · ') || (c.since ? `seit ${c.since}` : '');
}

/** The list under (phone) or beside (desktop) the globe. */
export function ConflictList({ shown, hidden, counts, loaded, onOpen }: { shown: Conflict[]; hidden: Conflict[]; counts: Map<string, number>; loaded: boolean; onOpen: (id: string) => void }) {
  const groups = [['Kriege zwischen Staaten', shown.filter((c) => c.kind === 'inter')], ['Bürgerkriege und weitere Konflikte', shown.filter((c) => c.kind === 'civil')]] as const;
  return (
    <div class="cf-list">
      {!loaded && <p class="muted small">Lädt …</p>}
      {groups.map(([title, list]) => list.length > 0 && (
        <section key={title}>
          <h2 class="stack-head">{title}</h2>
          <div class="cf-rows glass">
            {list.map((c) => (
              <button key={c.id} class="cf-row" onClick={() => onOpen(c.id)}>
                <ConflictThumb conflict={c} />
                <span class="cf-row-text">
                  <span class="cf-row-title">{c.name}{c.data?.fresh && <span class="cf-new">Neu</span>}</span>
                  <span class="muted small">{line(c, counts.get(c.id) ?? 0)}</span>
                </span>
                <span class="chev" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {hidden.length > 0 && (
        <details class="cf-hidden">
          <summary class="small">{hidden.length} ausgeblendet</summary>
          {hidden.map((c) => <div key={c.id} class="cf-hidden-row"><span>{c.name}</span><button class="btn" onClick={() => setHidden(c.id, false)}>Einblenden</button></div>)}
        </details>
      )}
      <p class="muted small cf-note">Neue Kriege und Konflikte erscheinen von selbst. Wer fünf Monate lang weder in den Nachrichten noch in den Ereignisdaten vorkommt, verschwindet wieder.</p>
    </div>
  );
}

interface OverviewProps { state: ConflictState; counts: Map<string, number>; onOpen: (id: string) => void; onClose: () => void }
const START: [number, number] = [-35, -18];

/** Phone: the globe with all conflict zones, below it the list. */
export function ConflictsSheet({ state, counts, onOpen, onClose }: OverviewProps) {
  const swipe = useSwipeBack(onClose);
  const { shown, hidden } = useShown(state.list, counts);
  const { points, areas } = useMarks(shown);
  const size = Math.min(360, window.innerWidth - 40);
  return (
    <div class="reader globe-sheet cf-overview" role="dialog" aria-modal="true" aria-label="Konflikte und Kriege" {...swipe}>
      <div class="reader-bar"><button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button></div>
      <div class="reader-scroll">
        <div class="reader-content">
          <h1 class="globe-title">Konflikte &amp; Kriege</h1>
          <p class="muted small">Tippe auf einen Punkt oder unten auf einen Eintrag.</p>
          <div class="globe-wrap"><Globe points={points} areas={areas} start={START} label="Globus mit Konfliktgebieten" width={size} height={size} radius={size / 2 - 2} picked={[]} onPick={(ids) => ids.length === 1 && onOpen(ids[0])} /></div>
          <ConflictList shown={shown} hidden={hidden} counts={counts} loaded={state.loaded} onOpen={onOpen} />
          <p class="muted small credit">{CREDIT}</p>
        </div>
      </div>
    </div>
  );
}

/** Desktop: the globe in the article column. */
export function ConflictsPane({ state, counts, onOpen, onClose }: OverviewProps) {
  const { shown } = useShown(state.list, counts);
  const { points, areas } = useMarks(shown);
  return <GlobePane title="Konflikte &amp; Kriege" text="Ziehen dreht die Kugel, Scrollen zoomt. Ein Klick auf einen Punkt öffnet den Konflikt." credit={CREDIT} label="Globus mit Konfliktgebieten" points={points} areas={areas} start={START} picked={[]} onPick={(ids) => ids.length === 1 && onOpen(ids[0])} onClose={onClose} />;
}

/** Deaths a month as bars; the chosen month is written out above them. */
function Months({ months, values }: { months: string[]; values: number[] }) {
  const [at, setAt] = useState<number | null>(null);
  const i = at ?? values.length - 1;
  const max = Math.max(1, ...values);
  return (
    <section class="wx-panel glass">
      <h2 class="group-title">Todesopfer je Monat</h2>
      <p class="cf-month" aria-live="polite"><b>{num(values[i])}</b> <span class="muted small">{monthLabel(months[i])}</span></p>
      <div class="cf-bars" onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
        {values.map((v, k) => (
          <button key={months[k]} class={k === i ? 'on' : ''} aria-label={`${monthLabel(months[k])}: ${num(v)}`} onClick={() => setAt(k)} onFocus={() => setAt(k)} onPointerEnter={(e) => e.pointerType === 'mouse' && setAt(k)}>
            <span class="cf-bar-box"><i style={{ height: `${v ? Math.max(1.5, (v / max) * 100) : 0}%` }} /></span>
            <span class="cf-bar-m" aria-hidden="true">{monthLabel(months[k], 'narrow')}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Figures({ conflict: c, detail, months }: { conflict: Conflict; detail: Detail | null | undefined; months: string[] }) {
  const d = c.data;
  if (!d?.events && !detail?.parties.length) return null;
  return (
    <>
      {d && d.events > 0 && (
        <div class="data-stats cf-stats">
          <div class="data-stat"><b>{num(d.deaths)}</b><span>Tote in den letzten fünf Monaten</span></div>
          <div class="data-stat"><b>{num(d.events)}</b><span>Ereignisse mit Toten oder Kämpfen</span></div>
          {d.lastEvent && <div class="data-stat"><b>{new Date(`${d.lastEvent}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</b><span>Letztes erfasstes Ereignis</span></div>}
        </div>
      )}
      {d && months.length > 1 && d.months.length === months.length && d.months.some((x) => x > 0) && <Months months={months} values={d.months} />}
      {detail && detail.parties.length > 0 && (
        <section class="wx-panel glass">
          <h2 class="group-title">Wer gegen wen</h2>
          <ul class="cf-table">{detail.parties.map(([a, b, n]) => <li key={a + b}><span>{a}{b && <> <span class="muted">gegen</span> {b}</>}</span><b>{num(n)}</b></li>)}</ul>
          <p class="muted small">Todesopfer der letzten zwölf Monate. „Noch nicht zugeordnet“: UCDP prüft noch, wer beteiligt war.</p>
        </section>
      )}
      {detail && detail.places.length > 0 && (
        <section class="wx-panel glass">
          <h2 class="group-title">Am stärksten betroffene Orte</h2>
          <ul class="cf-table">{detail.places.map((p) => <li key={p.name}><span>{p.name}</span><b>{num(p.n)}</b></li>)}</ul>
          <p class="muted small">Todesopfer der letzten fünf Monate, wo der Ort bekannt ist. Daten: <a href="https://ucdp.uu.se/" target="_blank" rel="noopener">UCDP Candidate Events</a>, Universität Uppsala, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Vorläufige Mindestzahlen, die wirklichen sind oft höher.</p>
        </section>
      )}
    </>
  );
}

/** Desktop: stays on top of a conflict's stories and leads back to its map. */
export function ConflictMapCard({ conflict, selected, onOpen }: { conflict: Conflict; selected: boolean; onOpen: () => void }) {
  return (
    <div class="ua-pin">
      <button class={`section-tile ua-map-card ${selected ? 'is-selected' : ''}`} style={{ '--accent-c': CONFLICT_ACCENT } as any} aria-current={selected ? 'true' : undefined} onClick={onOpen}>
        <span class="ua-map-card-text">
          <span class="tile-title">Karte und Überblick</span>
          <span class="tile-sub">{conflict.id === 'ukraine' ? 'Frontverlauf und Zahlen' : 'Lage und Zahlen'}</span>
        </span>
        <ConflictThumb conflict={conflict} />
      </button>
    </div>
  );
}

/**
 * Page of one conflict: map, background, figures, its top stories and links.
 * On the desktop the stories are in the list column, so this page leaves them out.
 */
export function ConflictSheet({ conflict: c, months, articles, readIds, onClose, onOpen }: { conflict: Conflict; months: string[]; articles: Article[]; readIds: string[]; onClose: () => void; onOpen: (a: Article) => void }) {
  const swipe = useSwipeBack(onClose);
  const inPane = useContext(InPane);
  const detail = useDetail(c.id);
  const stories = useMemo(() => (inPane ? [] : conflictEntries(c, articles)), [articles, inPane, c]);
  const hide = () => { setHidden(c.id, true); onClose(); };
  return (
    <div class="reader ua-sheet" role="dialog" aria-modal="true" aria-label={c.name} {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <SectionHero kicker={`Lage am ${new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`} title={c.name} sub={c.about ?? 'Dieser Konflikt wurde automatisch aus aktuellen Meldungen und Ereignisdaten erkannt.'} visual={<ConflictThumb conflict={c} class="section-thumb" />} accent={CONFLICT_ACCENT} />
        <div class="reader-content">
          {c.id === 'ukraine' ? <FrontMap /> : <ConflictMap key={c.id} conflict={c} detail={detail} latest={months.at(-1)} />}
          {!inPane && <h2 class="section-h2">Top-Meldungen</h2>}
        </div>
        {inPane ? null : stories.length ? (
          <div class="stack">{stories.map((e, i) => <StoryCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} big={i === 0} />)}</div>
        ) : (
          <p class="muted pad">Gerade keine Meldungen dazu in deinen Quellen.</p>
        )}
        <div class="reader-content">
          <Figures conflict={c} detail={detail} months={months} />
          {c.links.length > 0 && (
            <section class="wx-panel glass">
              <h2 class="group-title">Mehr dazu</h2>
              {c.links.map(([name, about, href]) => <a key={href} class="ua-link" href={href} target="_blank" rel="noopener">{name} <span class="muted small">{about}</span><IconExternal /></a>)}
            </section>
          )}
          <button class="btn cf-hide" onClick={hide}>Diesen Konflikt ausblenden</button>
        </div>
      </div>
    </div>
  );
}
