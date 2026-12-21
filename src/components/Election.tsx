import { useSwipeBack } from '../swipe';
import { useEffect, useState } from 'preact/hooks';
import { currentElection, ELECTIONS, type Election } from '../elections';
import { IconBack } from './Icons';
import { loadPolls, ParliamentView, stateName, type Parliament } from './Polls';

export type CurrentElection = NonNullable<ReturnType<typeof currentElection>>;

/** The election to show now. `?wahl=<id>` previews one as if it were election day. */
export function pickElection(): CurrentElection | null {
  const preview = new URLSearchParams(location.search).get('wahl');
  const e = preview ? ELECTIONS.find((x) => x.id === preview) : undefined;
  if (e) return { ...e, phase: 'today', days: 0 };
  return currentElection();
}

const gradient = (e: Election) => `linear-gradient(115deg, ${e.colors.map((c, i) => `${c} ${Math.round((i / Math.max(1, e.colors.length - 1)) * 100)}%`).join(', ')})`;

function status(e: CurrentElection, now = new Date()) {
  if (e.phase === 'soon') return e.days <= 1 ? 'Morgen ist Wahl' : `In ${e.days} Tagen`;
  if (e.phase === 'after') return 'Ergebnisse und Einordnung';
  const german = e.kind !== 'national';
  if (german) return now.getHours() < 18 ? 'Heute · Wahllokale bis 18 Uhr' : 'Heute · Prognose und Auszählung laufen';
  return 'Heute wird gewählt';
}

function usePoll(e: Election) {
  const [p, setP] = useState<Parliament | null | undefined>(e.parliament ? undefined : null);
  useEffect(() => {
    if (!e.parliament) return;
    void loadPolls().then((d) => setP(d?.parliaments.find((x: Parliament) => stateName(x) === e.parliament || x.name === e.parliament) ?? null));
  }, [e.id]);
  return p;
}

/** Banner at the top of Top-News around an election, in the flag colours. */
export function ElectionBanner({ e, onOpen }: { e: CurrentElection; onOpen: () => void }) {
  const p = usePoll(e);
  const lead = p?.average.filter((r) => r.party !== 'Sonstige').slice(0, 3);
  return (
    <button class={`election-banner phase-${e.phase}`} onClick={onOpen} style={{ '--flag': gradient(e) } as any}>
      <span class="eb-flag" aria-hidden="true" />
      <span class="eb-body">
        <span class="eb-kicker">{e.phase === 'today' && <i class="eb-live" />}{status(e)}</span>
        <span class="eb-title">{e.name}</span>
        {lead && lead.length > 0 && <span class="eb-sub">Letzte Umfragen: {lead.map((r) => `${r.party} ${r.value.toLocaleString('de-DE')} %`).join(' · ')}</span>}
        <span class="eb-cta">{e.phase === 'soon' ? 'Umfragen und Sitze ansehen' : 'Zu den Ergebnissen'}</span>
      </span>
    </button>
  );
}

export function ElectionSheet({ e, onClose }: { e: CurrentElection; onClose: () => void }) {
  const swipe = useSwipeBack(onClose);
  const p = usePoll(e);
  const german = e.kind !== 'national';
  return (
    <div class="reader election-sheet" role="dialog" aria-modal="true" aria-label={e.name} {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
      </div>
      <div class="reader-scroll">
        <div class="election-hero" style={{ background: gradient(e) }}>
          <div class="election-hero-in">
            <div class="eb-kicker">{e.phase === 'today' && <i class="eb-live" />}{status(e)}</div>
            <h1>{e.name}</h1>
            <div class="muted-on-flag">{new Date(`${e.date}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          </div>
        </div>
        <div class="reader-content">
          <section class="wx-panel glass">
            <h2 class="group-title">Live-Ergebnisse</h2>
            {german && (
              <p class="small">
                Um 18 Uhr veröffentlichen ARD und ZDF ihre Prognosen (Infratest dimap, Forschungsgruppe Wahlen), danach Hochrechnungen. Das vorläufige amtliche
                Ergebnis kommt im Lauf des Abends von der Wahlleitung. Die Zahlen gibt es dort, die App verlinkt sie.
              </p>
            )}
            {e.results.map((r) => (
              <a key={r.url} class="el-link" href={r.url} target="_blank" rel="noopener"><span>{r.label}</span><span aria-hidden="true">↗</span></a>
            ))}
          </section>
          {p === undefined && <p class="muted small">Umfragen werden geladen …</p>}
          {p && <ParliamentView p={p} seats={e.seats} title={e.parliament} />}
          <p class="muted small credit">
            {p ? 'Umfragen: dawum.de (ODbL). ' : ''}Sitze aus Umfragen sind eine Rechnung, kein Ergebnis.
          </p>
        </div>
      </div>
    </div>
  );
}
