import { useEffect, useMemo, useState } from 'preact/hooks';
import { clusterArticles, type Entry } from './cluster';
import { FeedCard, StoryCard } from './components/Cards';
import { GlobeSheet } from './components/Globe';
import { PollsSheet } from './components/Polls';
import { EnergyLine, EnergySheet } from './components/Energy';
import { SectionTile } from './components/Hero';
import { RailLine, RailSheet } from './components/Rail';
import { ElectionBanner, ElectionSheet, pickElection } from './components/Election';
import { UkraineSheet } from './components/Ukraine';
import { TsTopButton, TsTopSheet } from './components/TsTop';
import { IconBolt, IconBookmark, IconFeed, IconGlobe, IconRefresh, IconSearch, IconSettings, IconStar } from './components/Icons';
import { Reader } from './components/Reader';
import { SearchSheet } from './components/Search';
import { Settings } from './components/Settings';
import { UpdateBanner } from './components/UpdateBanner';
import { placeFor, WeatherCard, WeatherSheet } from './components/Weather';
import { useFeeds } from './feeds';
import { muteFilter } from './filter';
import { regionOf } from './geo';
import { breakingSince, remember, useHistory } from './history';
import { BUNDESLAENDER, REGION_LABEL, SOURCES, sourceById, type Region } from './sources';
import { store, useStore } from './storage';
import { topEntries } from './top';
import { TOPICS, topicsOf } from './topics';
import type { Article } from './types';
import { timeAgo, todayLabel } from './util';
import { isWeatherReport } from './weather';

type Tab = 'top' | 'feed' | 'breaking' | 'saved' | 'settings';
const TABS: Tab[] = ['top', 'feed', 'breaking', 'saved', 'settings'];
type Sheet = null | 'weather' | 'search' | 'globe' | 'ukraine' | 'polls' | 'tstop' | 'election' | 'energy' | 'rail';
const HOUR = 60 * 60 * 1000;

const sectionOf = (t: number, now: number) => {
  if (now - t < HOUR) return 'Letzte Stunde';
  const d = new Date(t).toDateString();
  if (d === new Date(now).toDateString()) return 'Heute';
  if (d === new Date(now - 86400000).toDateString()) return 'Gestern';
  return 'Älter';
};

/** Feed: one card per story, under time headings, so each item stands apart. */
function EntryList({ entries, readIds, onOpen, sections = true, ranks }: { entries: Entry[]; readIds: string[]; onOpen: (a: Article) => void; sections?: boolean; ranks?: Map<string, number> }) {
  const now = Date.now();
  let last = '';
  return (
    <div class="stack feed-stack">
      {entries.map((e) => {
        const label = sections ? sectionOf(e.lead.date, now) : '';
        const head = label !== last ? <h2 key={`h-${label}`} class="stack-head">{label}</h2> : null;
        last = label;
        return [head, <FeedCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} num={ranks?.get(e.lead.id)} />];
      })}
    </div>
  );
}

/** Each story as its own card, so it is clear which headlines belong together. */
function StoryStack({ entries, readIds, onOpen }: { entries: Entry[]; readIds: string[]; onOpen: (a: Article) => void }) {
  return (
    <div class="stack">
      {entries.map((e, i) => <StoryCard key={e.lead.id} entry={e} readIds={readIds} onOpen={onOpen} big={i === 0} />)}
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

function Segments<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div class={`segments glass seg-${value}`} role="tablist" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} role="tab" aria-selected={value === v} class={`${value === v ? 'on' : ''} seg-opt-${v}`} onClick={() => onChange(v)}>{name}</button>
      ))}
    </div>
  );
}

export function App() {
  const settings = useStore(store.settings);
  const readIds = useStore(store.read);
  const saved = useStore(store.saved);
  const history = useHistory();
  const [tab, setTab] = useState<Tab>(() => (TABS.includes(location.hash.slice(1) as Tab) ? (location.hash.slice(1) as Tab) : 'top'));
  const [chip, setChip] = useState<string>('all');
  const [topic, setTopic] = useState<string>('all');
  const [area, setArea] = useState<'all' | Region>('all');
  const [open, setOpen] = useState<Article | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const election = useMemo(() => pickElection(), []);

  const langOk = (id: string) => settings.languages.includes(sourceById(id)?.lang ?? '');
  const homeIds = settings.homeSources.filter(langOk);
  const tabIds = settings.tabSources.filter(langOk);
  const allIds = useMemo(() => [...new Set([...homeIds, ...tabIds])], [homeIds.join(), tabIds.join()]);
  const feed = useFeeds(allIds, settings.proxyUrl, settings.region);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.size = settings.textSize;
  }, [settings.theme, settings.textSize]);

  useEffect(() => {
    if (chip !== 'all' && chip !== 'region' && !tabIds.includes(chip)) setChip('all');
    if (chip === 'region' && !settings.region) setChip('all');
  }, [tabIds.join(), settings.region]);

  // Keep a week of headlines on the device for the search and the breaking-news history.
  useEffect(() => {
    remember(feed.articles.filter((a) => !isWeatherReport(a)));
  }, [feed.articles]);

  const muted = useMemo(() => muteFilter(settings.muteSport, settings.mutedWords), [settings.muteSport, settings.mutedWords.join('|')]);
  // Tagesschau weather reports get their own section instead of filling the feed.
  const reports = useMemo(() => feed.articles.filter(isWeatherReport), [feed.articles]);
  const visible = useMemo(() => feed.articles.filter((a) => !muted(a) && !isWeatherReport(a)), [feed.articles, muted]);
  const place = placeFor(settings.region, settings.weatherPlace);
  const homeItems = useMemo(() => visible.filter((a) => homeIds.includes(a.sourceId)), [visible, homeIds.join()]);
  const clustered = useMemo(() => clusterArticles(homeItems), [homeItems]);
  const everything = useMemo(() => clusterArticles(visible), [visible]);

  const topicIds = useMemo(() => new Map(visible.map((a) => [a.id, topicsOf(a)])), [visible]);
  const offeredTopics = TOPICS.filter((t) => settings.topics.includes(t.id) && !(t.id === 'sport' && settings.muteSport));
  useEffect(() => {
    if (topic !== 'all' && !offeredTopics.some((t) => t.id === topic)) setTopic('all');
  }, [offeredTopics.map((t) => t.id).join()]);

  // The Tagesschau homepage order (its "Top-Meldungen"): own page, and "Top n" marks in the feed.
  const tsTop = useMemo(
    () => visible.filter((a) => a.sourceId === 'tagesschau' && !a.regional && a.rank !== undefined).sort((a, b) => a.rank! - b.rank!).slice(0, 10),
    [visible]
  );
  const tsRanks = useMemo(() => new Map(tsTop.map((a, i) => [a.id, i + 1])), [tsTop]);

  const home = useMemo(() => {
    const inTopic = (a: Article) => topic === 'all' || topicIds.get(a.id)?.includes(topic);
    if (chip === 'all') {
      if (topic === 'all') return clustered;
      return clustered.filter((e) => [e.lead, ...e.related].some(inTopic));
    }
    const items = (chip === 'region' ? visible.filter((a) => a.regional) : visible.filter((a) => a.sourceId === chip)).filter(inTopic);
    return items.map((lead) => ({ lead, related: [] }));
  }, [visible, clustered, chip, topic, topicIds]);

  const top = useMemo(() => topEntries(clustered, 60), [clustered]);
  const regions = useMemo(() => new Map(top.map((e) => [e.lead.id, regionOf(e)])), [top]);
  const topShown = useMemo(() => (area === 'all' ? top.slice(0, 25) : top.filter((e) => regions.get(e.lead.id) === area).slice(0, 25)), [top, area, regions]);

  // Breaking news of the last 24 hours, also those the outlets no longer flag, grouped with other outlets' versions.
  const breaking = useMemo(() => {
    const now = Date.now();
    const sources = new Set(homeIds);
    const flagged = breakingSince(history, now).filter((a) => sources.has(a.sourceId) && !muted(a));
    const ids = new Set(flagged.map((a) => a.id));
    const live = visible.filter((a) => a.breaking && !ids.has(a.id) && now - a.date < 24 * HOUR);
    return clusterArticles([...flagged, ...live]);
  }, [history, visible, homeIds.join(), muted]);
  const bigStories = useMemo(() => {
    const now = Date.now();
    const inBreaking = new Set(breaking.flatMap((e) => [e.lead, ...e.related]).map((a) => a.id));
    return clustered.filter((e) => e.related.length >= 2 && now - e.lead.date < 24 * HOUR && ![e.lead, ...e.related].some((a) => inBreaking.has(a.id))).slice(0, 15);
  }, [clustered, breaking]);
  const breakingNow = breaking.some((e) => Date.now() - e.lead.date < 3 * HOUR);

  /** The same story from other outlets, for the preview. */
  const othersFor = (a: Article): Article[] => {
    const e = everything.find((x) => x.lead.id === a.id || x.related.some((r) => r.id === a.id));
    return e ? [e.lead, ...e.related].filter((x) => x.id !== a.id) : [];
  };

  const errorCount = Object.keys(feed.errors).length;

  const go = (t: Tab) => {
    setTab(t);
    setOpen(null);
    setSheet(null);
    history_replace(t);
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

  const header = (title: string, buttons: ('globe' | 'search' | 'refresh')[] = ['search', 'refresh']) => (
    <header class="top">
      <div>
        <div class="date">{todayLabel()}</div>
        <h1 class="big-title">{title}</h1>
      </div>
      <div class="top-actions">
        {buttons.includes('globe') && <button class="round-btn glass-btn" onClick={() => setSheet('globe')} aria-label="Globus"><IconGlobe /></button>}
        {buttons.includes('search') && <button class="round-btn glass-btn" onClick={() => setSheet('search')} aria-label="Suchen"><IconSearch /></button>}
        {buttons.includes('refresh') && (
          <button class={`round-btn glass-btn ${feed.loading ? 'spin' : ''}`} onClick={() => feed.refresh(true)} aria-label="Aktualisieren"><IconRefresh /></button>
        )}
      </div>
    </header>
  );

  const loadingOrEmpty = (text: string) => <Empty title={feed.loading ? 'Lädt …' : 'Noch keine Nachrichten'} text={feed.loading ? '' : text} />;
  const searchIds = useMemo(() => new Set(SOURCES.filter((s) => settings.languages.includes(s.lang)).map((s) => s.id)), [settings.languages.join()]);

  return (
    <div class={`app tab-${tab}`}>
      <UpdateBanner />
      <main class="main">
        {tab === 'top' && (
          <>
            {header('Top-News', ['globe', 'search', 'refresh'])}
            {status}
            {election && <ElectionBanner e={election} onOpen={() => setSheet('election')} />}
            {tsTop.length > 0 && <TsTopButton items={tsTop} onOpen={() => setSheet('tstop')} />}
            <WeatherCard place={place} onOpen={() => setSheet('weather')} />
            <div class="tiles tiles-4">
              <SectionTile art="ukraine" accent="#2563eb" title="Ukraine" sub="Karte und Lage" onOpen={() => setSheet('ukraine')} />
              <SectionTile art="polls" accent="#7c3aed" title="Umfragen" sub="Bund und Länder" onOpen={() => setSheet('polls')} />
              <SectionTile art="energy" accent="#0d9488" title="Energie" sub={<EnergyLine />} onOpen={() => setSheet('energy')} />
              <SectionTile art="rail" accent="#d97706" title="Bahn" sub={<RailLine />} onOpen={() => setSheet('rail')} />
            </div>
            <Segments label="Region" value={area} onChange={setArea} options={[['all', 'Alle'], ['de', REGION_LABEL.de], ['eu', REGION_LABEL.eu], ['world', REGION_LABEL.world]]} />
            {topShown.length ? (
              <StoryStack entries={topShown} readIds={readIds} onOpen={setOpen} />
            ) : top.length ? (
              <Empty title="Gerade nichts Wichtiges" text={`Für ${REGION_LABEL[area as Region]} gibt es gerade keine Top-Meldung.`} />
            ) : (
              loadingOrEmpty('Sobald Nachrichten geladen sind, stehen hier die wichtigsten.')
            )}
          </>
        )}

        {tab === 'feed' && (
          <>
            {header('Newsroom')}
            <div class="sticky-head glass-bar">
              <nav class="chips" aria-label="Quellen">
                <button class={`chip ${chip === 'all' ? 'on' : ''}`} onClick={() => setChip('all')} aria-pressed={chip === 'all'}>Alle</button>
                {settings.region > 0 && (
                  <button class={`chip ${chip === 'region' ? 'on' : ''}`} onClick={() => setChip('region')} aria-pressed={chip === 'region'}>{BUNDESLAENDER[settings.region - 1]}</button>
                )}
                {tabIds.map((id) => (
                  <button key={id} class={`chip ${chip === id ? 'on' : ''}`} onClick={() => setChip(id)} aria-pressed={chip === id}>
                    {sourceById(id)?.name}
                  </button>
                ))}
              </nav>
              {offeredTopics.length > 0 && (
                <nav class="topics" aria-label="Themen">
                  <button class={`topic ${topic === 'all' ? 'on' : ''}`} onClick={() => setTopic('all')} aria-pressed={topic === 'all'}>Alle Themen</button>
                  {offeredTopics.map((t) => (
                    <button key={t.id} class={`topic ${topic === t.id ? 'on' : ''}`} onClick={() => setTopic(t.id)} aria-pressed={topic === t.id}>{t.name}</button>
                  ))}
                </nav>
              )}
            </div>
            {status}
            {chip === 'tagesschau' && tsTop.length > 0 && (
              <button class="ts-link glass" onClick={() => setSheet('tstop')}>
                <span><strong>Top-Meldungen</strong> <span class="muted">der Tagesschau-Startseite</span></span><span class="chev" aria-hidden="true">›</span>
              </button>
            )}
            {home.length ? <EntryList entries={home} readIds={readIds} onOpen={setOpen} ranks={tsRanks} /> : topic !== 'all' && visible.length ? <Empty title="Nichts zu diesem Thema" text="Probier ein anderes Thema oder eine andere Quelle." /> : loadingOrEmpty('Wähle Quellen in den Einstellungen oder prüfe die Verbindung.')}
          </>
        )}

        {tab === 'breaking' && (
          <>
            {header('Eilmeldungen')}
            <p class="muted small pad intro">Eilmeldungen der letzten 24 Stunden, auch wenn die Redaktionen sie schon nicht mehr als solche markieren.</p>
            {breaking.length ? <StoryStack entries={breaking} readIds={readIds} onOpen={setOpen} /> : <Empty title="Ruhige Lage" text="In den letzten 24 Stunden gab es keine Eilmeldung." />}
            {bigStories.length > 0 && (
              <>
                <h2 class="section-title">Große Themen des Tages</h2>
                <p class="muted small pad">Geschichten, über die mindestens drei Quellen berichten.</p>
                <StoryStack entries={bigStories} readIds={readIds} onOpen={setOpen} />
              </>
            )}
          </>
        )}

        {tab === 'saved' && (
          <>
            {header('Gespeichert', ['search'])}
            <p class="muted small pad intro">Zum späteren Lesen gemerkt. Die Liste bleibt auf diesem Gerät, auch offline.</p>
            {saved.length ? <EntryList entries={saved.map((lead) => ({ lead, related: [] }))} readIds={[]} onOpen={setOpen} sections={false} /> : <Empty title="Noch nichts gemerkt" text="Tippe in der Vorschau eines Artikels auf das Lesezeichen." />}
          </>
        )}

        {tab === 'settings' && <Settings errors={feed.errors} fromCopy={feed.fromCopy} />}
      </main>

      {sheet === 'weather' && <WeatherSheet place={place} reports={reports} onClose={() => setSheet(null)} onOpenReport={setOpen} />}
      {sheet === 'search' && <SearchSheet history={history} sourceIds={searchIds} onClose={() => setSheet(null)} onOpen={setOpen} />}
      {sheet === 'globe' && <GlobeSheet articles={visible} onClose={() => setSheet(null)} onOpen={setOpen} onUkraine={() => setSheet('ukraine')} />}
      {sheet === 'ukraine' && <UkraineSheet articles={visible} readIds={readIds} onClose={() => setSheet(null)} onOpen={setOpen} />}
      {sheet === 'tstop' && <TsTopSheet items={tsTop} readIds={readIds} onClose={() => setSheet(null)} onOpen={setOpen} />}
      {sheet === 'election' && election && <ElectionSheet e={election} onClose={() => setSheet(null)} />}
      {sheet === 'energy' && <EnergySheet onClose={() => setSheet(null)} />}
      {sheet === 'rail' && <RailSheet onClose={() => setSheet(null)} />}
      {sheet === 'polls' && <PollsSheet region={settings.region} onClose={() => setSheet(null)} />}
      {open && <Reader key={open.id} article={open} others={othersFor(open)} onClose={() => setOpen(null)} onOpen={setOpen} />}

      <nav class="tabbar glass" aria-label="Hauptnavigation">
        <button class={tab === 'top' ? 'on' : ''} onClick={() => go('top')} aria-current={tab === 'top' ? 'page' : undefined}><IconStar />Top</button>
        <button class={tab === 'feed' ? 'on' : ''} onClick={() => go('feed')} aria-current={tab === 'feed' ? 'page' : undefined}><IconFeed />Feed</button>
        <button class={tab === 'breaking' ? 'on' : ''} onClick={() => go('breaking')} aria-current={tab === 'breaking' ? 'page' : undefined}>
          <span class="icon-wrap"><IconBolt />{breakingNow && <span class="tab-dot" />}</span>Eilmeldungen
        </button>
        <button class={tab === 'saved' ? 'on' : ''} onClick={() => go('saved')} aria-current={tab === 'saved' ? 'page' : undefined}><IconBookmark />Gespeichert</button>
        <button class={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')} aria-current={tab === 'settings' ? 'page' : undefined}><IconSettings />Einstellungen</button>
      </nav>
    </div>
  );
}

const history_replace = (t: Tab) => window.history.replaceState(null, '', t === 'top' ? location.pathname : `#${t}`);
