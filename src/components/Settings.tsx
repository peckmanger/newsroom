import { useState } from 'preact/hooks';
import { useConflicts } from '../conflicts';
import { cleanProxy } from '../feeds';
import { SPORT_WORDS } from '../filter';
import { setHidden } from './Conflicts';
import { InstallSteps } from './Install';
import { isAndroid, isInstalled, isIOS, useInstall } from '../platform';
import { BUNDESLAENDER, LANGUAGES, REGION_LABEL, SOURCES, type Region } from '../sources';
import { TOPICS } from '../topics';
import { MAX_FAVORITES, store, useStore, type Settings as S } from '../storage';

function toggle(list: string[], id: string, on: boolean) {
  return on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id);
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} class={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Settings({ errors, fromCopy }: { errors: Record<string, string>; fromCopy: boolean }) {
  const s = useStore(store.settings);
  const set = (p: Partial<S>) => store.setSettings(p);
  const [words, setWords] = useState(s.mutedWords.join(', '));
  const [proxyDraft, setProxyDraft] = useState(s.proxyUrl);
  const saveProxy = () => set({ proxyUrl: cleanProxy(proxyDraft) });
  const saveWords = () => set({ mutedWords: words.split(',').map((w) => w.trim()).filter(Boolean) });

  const exportFile = () => {
    const blob = new Blob([store.exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `newsroom-einstellungen-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    // Chrome on Android starts the download a moment later.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  };
  const importFile = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      store.importAll(await file.text());
      alert('Einstellungen übernommen.');
    } catch (err) {
      alert(`Import fehlgeschlagen: ${err instanceof Error ? err.message : err}`);
    }
  };

  const favorites = s.favorites.slice(0, MAX_FAVORITES);
  const favoriteOptions = SOURCES.filter((x) => !x.breaking && (s.languages.includes(x.lang) || favorites.includes(x.id)));
  const pickFavorite = (i: number, id: string) => {
    const next = [...favorites];
    next[i] = id;
    set({ favorites: next.filter(Boolean) });
  };

  const moveTab = (id: string, dir: -1 | 1) => {
    const t = [...s.tabSources];
    const i = t.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= t.length) return;
    [t[i], t[j]] = [t[j], t[i]];
    set({ tabSources: t });
  };

  return (
    <div class="page settings">
      <h1 class="page-title">Einstellungen</h1>

      <section class="card group">
        <h2 class="group-title">Lieblingsquellen</h2>
        <p class="muted small">Bis zu drei. Sie stehen im Feed ganz vorn und bekommen auf der Top-Seite einen Knopf zu ihrer eigenen Seite.</p>
        {Array.from({ length: MAX_FAVORITES }, (_, i) => (
          <label key={i} class="field">
            <span>{i + 1}. Quelle</span>
            <select class="select" value={favorites[i] ?? ''} disabled={i > favorites.length} onChange={(e) => pickFavorite(i, (e.target as HTMLSelectElement).value)}>
              <option value="">Keine</option>
              {favoriteOptions.filter((x) => x.id === favorites[i] || !favorites.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        ))}
      </section>

      <section class="card group">
        <h2 class="group-title">Sprachen</h2>
        <div class="field">
          <span>
            Nachrichten auf
            <span class="muted small block">Quellen in anderen Sprachen werden nicht geladen und nicht durchsucht.</span>
          </span>
          <Segmented label="Sprachen" value={s.languages.length === LANGUAGES.length ? 'both' : s.languages[0] === 'en' ? 'en' : 'de'} onChange={(v) => set({ languages: v === 'both' ? [...LANGUAGES] : [v] })} options={[['both', 'Beide'], ['de', 'Deutsch'], ['en', 'Englisch']]} />
        </div>
      </section>

      <section class="card group">
        <h2 class="group-title">Themen im Feed</h2>
        <p class="muted small">Diese Themen erscheinen im Feed als Auswahl unter den Quellen.</p>
        {TOPICS.map((t) => (
          <label key={t.id} class="field">
            <span>{t.name}{t.id === 'sport' && s.muteSport ? <span class="muted small block">Sport ist gerade ausgeblendet.</span> : null}</span>
            <input type="checkbox" class="switch" checked={s.topics.includes(t.id)} onChange={(e) => set({ topics: toggle(s.topics, t.id, (e.target as HTMLInputElement).checked) })} />
          </label>
        ))}
      </section>

      <section class="card group">
        <h2 class="group-title">Themen ausblenden</h2>
        <label class="field">
          <span>
            Fußball und Sport
            <span class="muted small block">Blendet Artikel aus, deren Titel oder Rubrik nach Sport aussieht (Bundesliga, DFB, Champions League, Bayern, Dortmund …). Gilt für Top-News, Feed und Eilmeldungen, nicht für den Tab Sport.</span>
          </span>
          <input type="checkbox" class="switch" checked={s.muteSport} onChange={(e) => set({ muteSport: (e.target as HTMLInputElement).checked })} />
        </label>
        <label class="field col">
          <span>Eigene Stichwörter</span>
          <input class="text-input" type="text" placeholder="z. B. Promi, Royals, Horoskop" value={words} onInput={(e) => setWords((e.target as HTMLInputElement).value)} onBlur={saveWords} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          <span class="muted small">Durch Kommas getrennt. Artikel, die eines davon im Titel oder Anriss haben, werden ausgeblendet.</span>
        </label>
        <details class="muted small">
          <summary>Welche Wörter gelten als Sport?</summary>
          <p>{SPORT_WORDS.join(', ')}</p>
        </details>
      </section>

      <ConflictSettings hidden={s.hiddenConflicts} />

      <section class="card group">
        <h2 class="group-title">Regionales</h2>
        <label class="field">
          <span>
            Bundesland
            <span class="muted small block">Regionalnachrichten der Tagesschau, als eigener Tab im Feed.</span>
          </span>
          <select class="select" value={String(s.region)} onChange={(e) => set({ region: Number((e.target as HTMLSelectElement).value) })}>
            <option value="0">Keins</option>
            {BUNDESLAENDER.map((name, i) => <option key={name} value={String(i + 1)}>{name}</option>)}
          </select>
        </label>
      </section>

      <section class="card group">
        <h2 class="group-title">Wetter</h2>
        <label class="field">
          <span>
            Wetter anzeigen
            <span class="muted small block">Vorhersage auf der Top-Seite, mit den Wetterberichten der Tagesschau.</span>
          </span>
          <input type="checkbox" class="switch" checked={s.showWeather} onChange={(e) => set({ showWeather: (e.target as HTMLInputElement).checked })} />
        </label>
      </section>

      {(['de', 'eu', 'world'] as Region[]).map((r) => (
        <section key={r} class="card group">
          <h2 class="group-title">{REGION_LABEL[r]}</h2>
          <div class="src-head" aria-hidden="true"><span /><span>Feed</span><span>Tab</span></div>
          {SOURCES.filter((src) => src.region === r && s.languages.includes(src.lang)).map((src) => (
            <div key={src.id} class="src-row">
              <div class="src-name">
                <div>
                  <div>{src.name}</div>
                  <div class="muted small">
                    {src.breaking ? 'Nur Eilmeldungen' : 'Schlagzeile und Anriss, dann Link'} · {src.lang.toUpperCase()}
                    {src.paywall ? ' · teils Abo' : ''}
                    {errors[src.id] ? ` · nicht erreichbar` : ''}
                  </div>
                </div>
              </div>
              <input type="checkbox" class="switch" aria-label={`${src.name} im Feed`} checked={s.homeSources.includes(src.id)} onChange={(e) => set({ homeSources: toggle(s.homeSources, src.id, (e.target as HTMLInputElement).checked) })} />
              <input type="checkbox" class="switch" aria-label={`${src.name} als Tab`} checked={s.tabSources.includes(src.id)} onChange={(e) => set({ tabSources: toggle(s.tabSources, src.id, (e.target as HTMLInputElement).checked) })} />
            </div>
          ))}
        </section>
      ))}

      {s.tabSources.length > 1 && (
        <section class="card group">
          <h2 class="group-title">Reihenfolge der Tabs</h2>
          {s.tabSources.map((id, i) => (
            <div key={id} class="order-row">
              <span class="grow">{SOURCES.find((x) => x.id === id)?.name}</span>
              <button class="small-btn" disabled={i === 0} onClick={() => moveTab(id, -1)} aria-label="Nach vorne">↑</button>
              <button class="small-btn" disabled={i === s.tabSources.length - 1} onClick={() => moveTab(id, 1)} aria-label="Nach hinten">↓</button>
            </div>
          ))}
        </section>
      )}

      <section class="card group">
        <h2 class="group-title">Darstellung</h2>
        <div class="field"><span>Design</span><Segmented label="Design" value={s.theme} onChange={(v) => set({ theme: v })} options={[['system', 'System'], ['light', 'Hell'], ['dark', 'Dunkel']]} /></div>
        <div class="field"><span>Schriftgröße</span><Segmented label="Schriftgröße" value={s.textSize} onChange={(v) => set({ textSize: v })} options={[['m', 'Normal'], ['l', 'Groß'], ['xl', 'Sehr groß']]} /></div>
      </section>

      <section class="card group">
        <h2 class="group-title">Daten</h2>
        <p class="muted small">Alles wird nur auf diesem Gerät gespeichert. Sichere es ab und zu als Datei, denn {isIOS ? 'iOS' : 'der Browser'} kann Daten von Web-Apps löschen.</p>
        <div class="btn-row">
          <button class="btn" onClick={exportFile}>Exportieren</button>
          <label class="btn">Importieren<input type="file" accept="application/json,.json" onChange={importFile} hidden /></label>
          <button class="btn danger" onClick={() => confirm('Alle Einstellungen, Merkliste und Gelesen-Status löschen?') && store.reset()}>Zurücksetzen</button>
        </div>

      </section>

      <section class="card group">
        <h2 class="group-title">Erweitert</h2>
        <p class="muted small">
          Du musst hier nichts einstellen. Die App holt alle Feeds automatisch: die Tagesschau direkt, alle anderen
          Quellen als Kopie, die GitHub etwa stündlich neu abruft.{fromCopy ? ' Das läuft gerade.' : ''}
        </p>
        <details>
          <summary class="small">Eigener Feed-Proxy für Meldungen ohne Verzögerung</summary>
          <p class="muted small">
            Nur für Bastler: Wer die Meldungen ohne die Verzögerung will, richtet einmalig einen kleinen
            Cloudflare-Dienst ein (Anleitung im README, Abschnitt „How the feeds are loaded“). Hier kommt dann genau die eine
            Adresse hin, die Cloudflare dabei anzeigt, zum Beispiel https://newsroom-proxy.name.workers.dev. Keine Adressen
            von Nachrichtenseiten oder RSS-Feeds eintragen.
          </p>
          <input class="text-input" type="url" inputMode="url" autoCapitalize="off" placeholder="https://newsroom-proxy.name.workers.dev" value={proxyDraft} onInput={(e) => setProxyDraft((e.target as HTMLInputElement).value)} onBlur={saveProxy} aria-label="Adresse des eigenen Feed-Proxys" />
          {proxyDraft.trim() && !cleanProxy(proxyDraft) && <p class="small warn">Das ist keine Proxy-Adresse und wird ignoriert. Erwartet wird eine https-Adresse ohne Pfad, etwa https://newsroom-proxy.name.workers.dev.</p>}
          {s.proxyUrl && <button class="btn" onClick={() => { setProxyDraft(''); set({ proxyUrl: '' }); }}>Proxy entfernen</button>}
        </details>
      </section>

      <InstallHelp />
    </div>
  );
}

/** Which conflicts appear on the globe and in the list. New ones are on until switched off. */
function ConflictSettings({ hidden }: { hidden: string[] }) {
  const { list } = useConflicts(true);
  const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <section class="card group">
      <h2 class="group-title">Konflikte &amp; Kriege</h2>
      <p class="muted small">Ausgeblendete Konflikte fehlen auf dem Globus und in der Liste. Meldungen dazu bleiben im Feed.</p>
      <details>
        <summary class="small">{list.length - list.filter((c) => hidden.includes(c.id)).length} von {list.length} werden gezeigt</summary>
        {sorted.map((c) => (
          <label key={c.id} class="field">
            <span>{c.name}</span>
            <input type="checkbox" class="switch" checked={!hidden.includes(c.id)} onChange={(e) => setHidden(c.id, !(e.target as HTMLInputElement).checked)} />
          </label>
        ))}
      </details>
    </section>
  );
}

/** How to install the app on this device; nothing once it runs installed (except on iOS, where the hint always shows). */
function InstallHelp() {
  const install = useInstall();
  if (isInstalled() && !isIOS) return null;
  return (
    <section class="card group">
      <h2 class="group-title">{isAndroid ? 'Auf Android installieren' : isIOS ? 'Auf dem iPhone installieren' : 'App installieren'}</h2>
      {install ? (
        <>
          <p class="muted small">Newsroom bekommt ein eigenes Symbol und öffnet sich ohne Browserleiste.</p>
          <div class="btn-row"><button class="btn" onClick={install}>Installieren</button></div>
        </>
      ) : (
        <>
          <InstallSteps />
          {isIOS && <p class="muted small">Öffne die App danach immer vom Home-Bildschirm: Safari und die installierte App speichern Einstellungen getrennt.</p>}
        </>
      )}
    </section>
  );
}
