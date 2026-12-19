import { useState } from 'preact/hooks';
import { SPORT_WORDS } from '../filter';
import { BUNDESLAENDER, REGION_LABEL, SOURCES, type Region } from '../sources';
import { store, useStore, type Settings as S } from '../storage';
import { Badge } from './Badge';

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
  const saveWords = () => set({ mutedWords: words.split(',').map((w) => w.trim()).filter(Boolean) });

  const exportFile = () => {
    const blob = new Blob([store.exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `newsroom-einstellungen-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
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
        <h2 class="group-title">Themen ausblenden</h2>
        <label class="field">
          <span>
            Fußball und Sport
            <span class="muted small block">Blendet Artikel aus, deren Titel oder Rubrik nach Sport aussieht (Bundesliga, DFB, Champions League, Bayern, Dortmund …).</span>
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

      {(['de', 'eu', 'world'] as Region[]).map((r) => (
        <section key={r} class="card group">
          <h2 class="group-title">{REGION_LABEL[r]}</h2>
          <div class="src-head" aria-hidden="true"><span /><span>Feed</span><span>Tab</span></div>
          {SOURCES.filter((src) => src.region === r).map((src) => (
            <div key={src.id} class="src-row">
              <div class="src-name">
                <Badge sourceId={src.id} size={24} />
                <div>
                  <div>{src.name}</div>
                  <div class="muted small">
                    {src.kind === 'tagesschau' ? 'Volltext in der App' : 'Kurzfassung, dann Link'} · {src.lang.toUpperCase()}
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
              <Badge sourceId={id} size={22} />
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
        <p class="muted small">Alles wird nur auf diesem Gerät gespeichert. Sichere es ab und zu als Datei, denn iOS kann Daten von Web-Apps löschen.</p>
        <div class="btn-row">
          <button class="btn" onClick={exportFile}>Exportieren</button>
          <label class="btn">Importieren<input type="file" accept="application/json" onChange={importFile} hidden /></label>
          <button class="btn danger" onClick={() => confirm('Alle Einstellungen, Merkliste und Gelesen-Status löschen?') && store.reset()}>Zurücksetzen</button>
        </div>
        <label class="field col">
          <span>Eigener Feed-Proxy (optional)</span>
          <input class="text-input" type="url" placeholder="https://newsroom-proxy.…workers.dev" value={s.proxyUrl} onChange={(e) => set({ proxyUrl: (e.target as HTMLInputElement).value.trim() })} />
          <span class="muted small">
            Ohne Proxy liest die App eine Kopie der Feeds, die GitHub alle 15 Minuten neu abholt. Mit eigenem Proxy sind die Meldungen sofort aktuell. Anleitung im README.
            {fromCopy && !s.proxyUrl ? ' Gerade aktiv: Kopie von GitHub.' : ''}
          </span>
        </label>
      </section>

      <section class="card group">
        <h2 class="group-title">Auf dem iPhone installieren</h2>
        <p class="muted small">In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach die App immer vom Home-Bildschirm öffnen: Safari und die installierte App speichern Einstellungen getrennt.</p>
      </section>
    </div>
  );
}
