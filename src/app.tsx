import { useEffect, useMemo, useState } from 'preact/hooks';
import { clusterArticles, type Entry } from './cluster';
import { ClusterCard, HeroCard, RowCard } from './components/Cards';
import { IconBolt, IconBookmark, IconFeed, IconRefresh, IconSettings } from './components/Icons';
import { Reader } from './components/Reader';
import { Settings } from './components/Settings';
import { useFeeds } from './feeds';
import { sourceById } from './sources';
import { store, useStore } from './storage';
import type { Article } from './types';
import { timeAgo, todayLabel } from './util';

type Tab = 'feed' | 'breaking' | 'saved' | 'settings';

function EntryList({ entries, readIds, onOpen, hero = true }: { entries: Entry[]; readIds: string[]; onOpen: (a: Article) => void; hero?: boolean }) {
  return (
    <div class="list">
      {entries.map((e, i) =>
        e.related.length ? (
          <ClusterCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} />
        ) : hero && i === 0 ? (
          <HeroCard key={e.lead.id} article={e.lead} read={readIds.includes(e.lead.id)} onOpen={onOpen} />
        ) : (
          <RowCard key={e.lead.id} article={e.lead} read={readIds.includes(e.lead.id)} onOpen={onOpen} />
        )
      )}
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div class="empty">
      <div class="empty-title">{title}</div>
      <p class="muted">{text}</p>
    </div>
  );
}

export function App() {
  const settings = useStore(store.settings);
  const readIds = useStore(store.read);
  const saved = useStore(store.saved);
  const [tab, setTab] = useState<Tab>(() => (['feed', 'breaking', 'saved', 'settings'].includes(location.hash.slice(1)) ? (location.hash.slice(1) as Tab) : 'feed'));
  const [chip, setChip] = useState<string>('all');
  const [open, setOpen] = useState<Article | null>(null);

  const allIds = useMemo(() => [...new Set([...settings.homeSources, ...settings.tabSources])], [settings.homeSources.join(), settings.tabSources.join()]);
  const feed = useFeeds(allIds, settings.proxyUrl);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.size = settings.textSize;
  }, [settings.theme, settings.textSize]);

  useEffect(() => {
    if (chip !== 'all' && !settings.tabSources.includes(chip)) setChip('all');
  }, [settings.tabSources.join()]);

  const home = useMemo(() => {
    const items = chip === 'all' ? feed.articles.filter((a) => settings.homeSources.includes(a.sourceId)) : feed.articles.filter((a) => a.sourceId === chip);
    return chip === 'all' ? clusterArticles(items) : items.map((lead) => ({ lead, related: [] }));
  }, [feed.articles, chip, settings.homeSources.join()]);

  const breaking = useMemo(() => {
    const recent = Date.now() - 3 * 60 * 60 * 1000;
    return clusterArticles(feed.articles).filter((e) => [e.lead, ...e.related].some((a) => a.breaking) || (e.related.length >= 2 && e.lead.date > recent));
  }, [feed.articles]);

  const errorCount = Object.keys(feed.errors).length;
  const noProxy = !settings.proxyUrl && errorCount > 0;

  const go = (t: Tab) => {
    setTab(t);
    setOpen(null);
    history.replaceState(null, '', t === 'feed' ? location.pathname : `#${t}`);
    window.scrollTo({ top: 0 });
  };

  return (
    <div class="app">
      <main class="main">
        {tab === 'feed' && (
          <>
            <header class="top">
              <div>
                <div class="date">{todayLabel()}</div>
                <h1 class="big-title">Newsroom</h1>
              </div>
              <button class={`round-btn ${feed.loading ? 'spin' : ''}`} onClick={() => feed.refresh(true)} aria-label="Aktualisieren"><IconRefresh /></button>
            </header>
            <nav class="chips" aria-label="Quellen">
              <button class={`chip ${chip === 'all' ? 'on' : ''}`} onClick={() => setChip('all')} aria-pressed={chip === 'all'}>Alle</button>
              {settings.tabSources.map((id) => (
                <button key={id} class={`chip ${chip === id ? 'on' : ''}`} onClick={() => setChip(id)} aria-pressed={chip === id}>
                  {sourceById(id)?.name}
                </button>
              ))}
            </nav>
            {noProxy && (
              <button class="notice" onClick={() => go('settings')}>
                {errorCount} Quellen nicht erreichbar. Richte den Feed-Proxy in den Einstellungen ein.
              </button>
            )}
            {feed.updatedAt && <div class="updated muted small">Aktualisiert {timeAgo(feed.updatedAt)}{errorCount && !noProxy ? ` · ${errorCount} Quellen gerade nicht erreichbar` : ''}</div>}
            {home.length ? <EntryList entries={home} readIds={readIds} onOpen={setOpen} /> : <Empty title={feed.loading ? 'Lädt …' : 'Noch keine Nachrichten'} text={feed.loading ? '' : 'Wähle Quellen in den Einstellungen oder prüfe die Verbindung.'} />}
          </>
        )}

        {tab === 'breaking' && (
          <>
            <header class="top"><div><div class="date">{todayLabel()}</div><h1 class="big-title">Eilmeldungen</h1></div></header>
            <p class="muted small pad">Eilmeldungen der Tagesschau und Themen, über die gerade mehrere Quellen berichten.</p>
            {breaking.length ? <EntryList entries={breaking} readIds={readIds} onOpen={setOpen} hero={false} /> : <Empty title="Ruhige Lage" text="Gerade gibt es keine Eilmeldungen." />}
          </>
        )}

        {tab === 'saved' && (
          <>
            <header class="top"><div><h1 class="big-title">Gespeichert</h1></div></header>
            {saved.length ? <EntryList entries={saved.map((lead) => ({ lead, related: [] }))} readIds={[]} onOpen={setOpen} hero={false} /> : <Empty title="Noch nichts gemerkt" text="Tippe im Artikel auf das Lesezeichen. Gemerkte Artikel sind auch offline verfügbar." />}
          </>
        )}

        {tab === 'settings' && <Settings errors={feed.errors} />}
      </main>

      {open && <Reader article={open} onClose={() => setOpen(null)} />}

      <nav class="tabbar" aria-label="Hauptnavigation">
        <button class={tab === 'feed' ? 'on' : ''} onClick={() => go('feed')} aria-current={tab === 'feed' ? 'page' : undefined}><IconFeed />Feed</button>
        <button class={tab === 'breaking' ? 'on' : ''} onClick={() => go('breaking')} aria-current={tab === 'breaking' ? 'page' : undefined}>
          <span class="icon-wrap"><IconBolt />{breaking.some((e) => e.lead.breaking) && <span class="tab-dot" />}</span>Eilmeldungen
        </button>
        <button class={tab === 'saved' ? 'on' : ''} onClick={() => go('saved')} aria-current={tab === 'saved' ? 'page' : undefined}><IconBookmark />Gespeichert</button>
        <button class={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')} aria-current={tab === 'settings' ? 'page' : undefined}><IconSettings />Einstellungen</button>
      </nav>
    </div>
  );
}

