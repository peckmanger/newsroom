import { useEffect, useMemo, useState } from 'preact/hooks';
import { clusterArticles, type Entry } from './cluster';
import { ClusterCard, HeroCard, RowCard } from './components/Cards';
import { IconBolt, IconBookmark, IconFeed, IconRefresh, IconSettings, IconStar } from './components/Icons';
import { Reader } from './components/Reader';
import { Settings } from './components/Settings';
import { UpdateBanner } from './components/UpdateBanner';
import { placeFor, WeatherCard, WeatherSheet } from './components/Weather';
import { useFeeds } from './feeds';
import { muteFilter } from './filter';
import { BUNDESLAENDER, sourceById } from './sources';
import { store, useStore } from './storage';
import { topEntries } from './top';
import type { Article } from './types';
import { timeAgo, todayLabel } from './util';
import { isWeatherReport } from './weather';

type Tab = 'top' | 'feed' | 'breaking' | 'saved' | 'settings';
const TABS: Tab[] = ['top', 'feed', 'breaking', 'saved', 'settings'];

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
  const [tab, setTab] = useState<Tab>(() => (TABS.includes(location.hash.slice(1) as Tab) ? (location.hash.slice(1) as Tab) : 'top'));
  const [chip, setChip] = useState<string>('all');
  const [open, setOpen] = useState<Article | null>(null);
  const [weatherOpen, setWeatherOpen] = useState(false);

  const allIds = useMemo(() => [...new Set([...settings.homeSources, ...settings.tabSources])], [settings.homeSources.join(), settings.tabSources.join()]);
  const feed = useFeeds(allIds, settings.proxyUrl, settings.region);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.size = settings.textSize;
  }, [settings.theme, settings.textSize]);

  useEffect(() => {
    if (chip !== 'all' && chip !== 'region' && !settings.tabSources.includes(chip)) setChip('all');
    if (chip === 'region' && !settings.region) setChip('all');
  }, [settings.tabSources.join(), settings.region]);

  const muted = useMemo(() => muteFilter(settings.muteSport, settings.mutedWords), [settings.muteSport, settings.mutedWords.join('|')]);
  // Tagesschau weather reports get their own section instead of filling the feed.
  const reports = useMemo(() => feed.articles.filter(isWeatherReport), [feed.articles]);
  const visible = useMemo(() => feed.articles.filter((a) => !muted(a) && !isWeatherReport(a)), [feed.articles, muted]);
  const place = placeFor(settings.region, settings.weatherPlace);
  const homeItems = useMemo(() => visible.filter((a) => settings.homeSources.includes(a.sourceId)), [visible, settings.homeSources.join()]);
  const clustered = useMemo(() => clusterArticles(homeItems), [homeItems]);

  const home = useMemo(() => {
    if (chip === 'all') return clustered;
    const items = chip === 'region' ? visible.filter((a) => a.regional) : visible.filter((a) => a.sourceId === chip);
    return items.map((lead) => ({ lead, related: [] }));
  }, [visible, clustered, chip]);

  const top = useMemo(() => topEntries(clustered), [clustered]);

  const breaking = useMemo(() => {
    const recent = Date.now() - 3 * 60 * 60 * 1000;
    return clustered.filter((e) => [e.lead, ...e.related].some((a) => a.breaking) || (e.related.length >= 2 && e.lead.date > recent));
  }, [clustered]);

  const errorCount = Object.keys(feed.errors).length;

  const go = (t: Tab) => {
    setTab(t);
    setOpen(null);
    setWeatherOpen(false);
    history.replaceState(null, '', t === 'top' ? location.pathname : `#${t}`);
    window.scrollTo({ top: 0 });
  };

  const status = !feed.online ? (
    <div class="status offline">Offline · {feed.updatedAt ? `zuletzt geladen ${timeAgo(feed.updatedAt)}` : 'noch nichts geladen'}</div>
  ) : feed.updatedAt ? (
    <div class="status muted small">
      Aktualisiert {timeAgo(feed.updatedAt)}
      {errorCount ? ` · ${errorCount} ${errorCount === 1 ? 'Quelle' : 'Quellen'} nicht erreichbar` : ''}
    </div>
  ) : null;

  const header = (title: string, withRefresh = true) => (
    <header class="top">
      <div>
        <div class="date">{todayLabel()}</div>
        <h1 class="big-title">{title}</h1>
      </div>
      {withRefresh && (
        <button class={`round-btn glass-btn ${feed.loading ? 'spin' : ''}`} onClick={() => feed.refresh(true)} aria-label="Aktualisieren">
          <IconRefresh />
        </button>
      )}
    </header>
  );

  const loadingOrEmpty = (text: string) => <Empty title={feed.loading ? 'Lädt …' : 'Noch keine Nachrichten'} text={feed.loading ? '' : text} />;

  return (
    <div class="app">
      <UpdateBanner />
      <main class="main">
        {tab === 'top' && (
          <>
            {header('Top-News')}
            {status}
            <WeatherCard place={place} onOpen={() => setWeatherOpen(true)} />
            <p class="muted small pad intro">Die wichtigsten Meldungen: Eilmeldungen, die Top-Themen der Tagesschau und Geschichten, über die mehrere Quellen berichten.</p>
            {top.length ? <EntryList entries={top} readIds={readIds} onOpen={setOpen} /> : loadingOrEmpty('Sobald Nachrichten geladen sind, stehen hier die wichtigsten.')}
          </>
        )}

        {tab === 'feed' && (
          <>
            {header('Newsroom')}
            <nav class="chips glass-bar" aria-label="Quellen">
              <button class={`chip ${chip === 'all' ? 'on' : ''}`} onClick={() => setChip('all')} aria-pressed={chip === 'all'}>Alle</button>
              {settings.region > 0 && (
                <button class={`chip ${chip === 'region' ? 'on' : ''}`} onClick={() => setChip('region')} aria-pressed={chip === 'region'}>{BUNDESLAENDER[settings.region - 1]}</button>
              )}
              {settings.tabSources.map((id) => (
                <button key={id} class={`chip ${chip === id ? 'on' : ''}`} onClick={() => setChip(id)} aria-pressed={chip === id}>
                  {sourceById(id)?.name}
                </button>
              ))}
            </nav>
            {status}
            {home.length ? <EntryList entries={home} readIds={readIds} onOpen={setOpen} /> : loadingOrEmpty('Wähle Quellen in den Einstellungen oder prüfe die Verbindung.')}
          </>
        )}

        {tab === 'breaking' && (
          <>
            {header('Eilmeldungen')}
            <p class="muted small pad intro">Eilmeldungen der Tagesschau und Themen, über die in den letzten drei Stunden mehrere Quellen berichten.</p>
            {breaking.length ? <EntryList entries={breaking} readIds={readIds} onOpen={setOpen} hero={false} /> : <Empty title="Ruhige Lage" text="Gerade gibt es keine Eilmeldungen." />}
          </>
        )}

        {tab === 'saved' && (
          <>
            {header('Gespeichert', false)}
            {saved.length ? <EntryList entries={saved.map((lead) => ({ lead, related: [] }))} readIds={[]} onOpen={setOpen} hero={false} /> : <Empty title="Noch nichts gemerkt" text="Tippe im Artikel auf das Lesezeichen. Gemerkte Artikel sind auch offline verfügbar." />}
          </>
        )}

        {tab === 'settings' && <Settings errors={feed.errors} fromCopy={feed.fromCopy} />}
      </main>

      {weatherOpen && <WeatherSheet place={place} reports={reports} onClose={() => setWeatherOpen(false)} onOpenReport={setOpen} />}
      {open && <Reader article={open} onClose={() => setOpen(null)} />}

      <nav class="tabbar glass" aria-label="Hauptnavigation">
        <button class={tab === 'top' ? 'on' : ''} onClick={() => go('top')} aria-current={tab === 'top' ? 'page' : undefined}><IconStar />Top</button>
        <button class={tab === 'feed' ? 'on' : ''} onClick={() => go('feed')} aria-current={tab === 'feed' ? 'page' : undefined}><IconFeed />Feed</button>
        <button class={tab === 'breaking' ? 'on' : ''} onClick={() => go('breaking')} aria-current={tab === 'breaking' ? 'page' : undefined}>
          <span class="icon-wrap"><IconBolt />{breaking.some((e) => [e.lead, ...e.related].some((a) => a.breaking)) && <span class="tab-dot" />}</span>Eilmeldungen
        </button>
        <button class={tab === 'saved' ? 'on' : ''} onClick={() => go('saved')} aria-current={tab === 'saved' ? 'page' : undefined}><IconBookmark />Gespeichert</button>
        <button class={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')} aria-current={tab === 'settings' ? 'page' : undefined}><IconSettings />Einstellungen</button>
      </nav>
    </div>
  );
}
