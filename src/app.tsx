import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useBack } from './back';
import { articlesOf, clusterArticles, outletCount, type Entry } from './cluster';
import { StoryCard } from './components/Cards';
import { EntryList } from './components/EntryList';
import { ConflictList, ConflictMapCard, ConflictSheet, ConflictsPane, ConflictsSheet, CONFLICT_ACCENT, useShown } from './components/Conflicts';
import { countryPoints, GlobePane, GlobeSheet, NEWS_CREDIT, storiesByCountry } from './components/Globe';
import { PollsSheet } from './components/Polls';
import { EnergyLine, EnergySheet } from './components/Energy';
import { SectionTile, WorldButton } from './components/Hero';
import { RailLine, RailSheet } from './components/Rail';
import { ElectionBanner, ElectionSheet, pickElection } from './components/Election';
import { OutletButtons, OutletSheet } from './components/Outlet';
import { TsExpanded, TsList } from './components/TsTop';
import { SportHome, SportSheet, type SportPageId } from './components/Sport';
import { IconBack, IconTrophy, IconBolt, IconBookmark, IconFeed, IconGlobe, IconRefresh, IconSearch, IconSettings, IconStar } from './components/Icons';
import { Reader } from './components/Reader';
import { SearchSheet } from './components/Search';
import { Settings } from './components/Settings';
import { Sidebar } from './components/Sidebar';
import { UpdateBanner } from './components/UpdateBanner';
import { placeFor, WeatherCard, WeatherSheet } from './components/Weather';
import { conflictEntries, newsCounts, useConflicts } from './conflicts';
import { useFeeds } from './feeds';
import { isSport, muteFilter } from './filter';
import { countryById, regionOf } from './geo';
import { breakingSince, remember, useHistory } from './history';
import { BUNDESLAENDER, REGION_LABEL, SOURCES, sourceById, type Region } from './sources';
import { SPORT_FEEDS } from './sportfeeds';
import { rankSports, sportNews, useSports } from './sports';
import { useStatusBar } from './statusbar';
import { MAX_FAVORITES, store, useStore } from './storage';
import { tagesschauEntries, topEntries, without } from './top';
import { TOPICS, topicsOf } from './topics';
import type { Article } from './types';
import { timeAgo, todayLabel } from './util';
import { isWeatherReport } from './weather';
import { InPane, useWide } from './wide';

type Tab = 'top' | 'feed' | 'breaking' | 'sport' | 'saved' | 'settings';
const TABS: Tab[] = ['top', 'feed', 'breaking', 'sport', 'saved', 'settings'];
const SPORT_FEED_IDS = SPORT_FEEDS.map((f) => f.id);
const NO_IDS: string[] = [];
type Sheet = null | 'weather' | 'search' | 'globe' | 'conflicts' | 'conflict' | 'polls' | 'tstop' | 'election' | 'energy' | 'rail' | 'outlet' | 'sport';
const HOUR = 60 * 60 * 1000;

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
  /** The favourite whose own page is open (sheet 'outlet'). */
  const [outlet, setOutlet] = useState('');
  /** The page of the Sport tab that is open (sheet 'sport'; on the desktop always one). */
  const [sportPage, setSportPage] = useState<{ id: SportPageId; league?: string; team?: string } | null>(null);
  /** The tab the saved articles were opened from. */
  const [savedFrom, setSavedFrom] = useState<Tab>('top');
  /** The conflict whose page is open (sheet 'conflict'). */
  const [conflictId, setConflictId] = useState('');
  const election = useMemo(() => pickElection(), []);
  const wide = useWide();
  /** Desktop globe: the chosen countries, and those in sight while it is zoomed in. */
  const [globePick, setGlobePick] = useState<string[]>([]);
  const [globeView, setGlobeView] = useState<string[] | null>(null);
  const main = useRef<HTMLElement>(null);

  const langOk = (id: string) => settings.languages.includes(sourceById(id)?.lang ?? '');
  const homeIds = settings.homeSources.filter(langOk);
  const favoriteIds = settings.favorites.slice(0, MAX_FAVORITES).filter(langOk);
  /** Source tabs: the favourites first, then the others. */
  const otherTabIds = settings.tabSources.filter((id) => langOk(id) && !favoriteIds.includes(id));
  const tabIds = [...favoriteIds, ...otherTabIds];
  const allIds = useMemo(() => [...new Set([...homeIds, ...tabIds])], [homeIds.join(), tabIds.join()]);
  const feed = useFeeds(allIds, settings.proxyUrl, settings.region);
  // The Sport tab has its own feeds and data, loaded when it is opened. The switch that hides sport does not apply there.
  const inSport = tab === 'sport';
  const sportFeed = useFeeds(inSport ? SPORT_FEED_IDS : NO_IDS, settings.proxyUrl, 0);
  const { data: sports, checked: sportsChecked } = useSports(inSport);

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
  const mutedByWord = useMemo(() => muteFilter(false, settings.mutedWords), [settings.mutedWords.join('|')]);
  const sportItems = useMemo(() => {
    if (!inSport) return [];
    const ok = (a: Article) => !mutedByWord(a) && langOk(a.sourceId);
    return sportNews(feed.articles.filter((a) => isSport(a) && !isWeatherReport(a) && ok(a)), sportFeed.articles.filter(ok));
  }, [inSport, feed.articles, sportFeed.articles, mutedByWord, settings.languages.join()]);
  const place = placeFor(settings.region, settings.weatherPlace);
  const homeItems = useMemo(() => visible.filter((a) => homeIds.includes(a.sourceId)), [visible, homeIds.join()]);
  const clustered = useMemo(() => clusterArticles(homeItems), [homeItems]);
  const everything = useMemo(() => clusterArticles(visible), [visible]);

  const topicIds = useMemo(() => new Map(visible.map((a) => [a.id, topicsOf(a)])), [visible]);
  const offeredTopics = TOPICS.filter((t) => settings.topics.includes(t.id) && !(t.id === 'sport' && settings.muteSport));
  useEffect(() => {
    if (topic !== 'all' && !offeredTopics.some((t) => t.id === topic)) setTopic('all');
  }, [offeredTopics.map((t) => t.id).join()]);

  // The Tagesschau homepage order (its "Top-Meldungen"): start of Top-News on the phone, own list on the desktop, and "Top n" marks in the feed.
  // The other outlets' versions come from the sources chosen for the feed.
  const tsEntries = useMemo(() => {
    const ranked = visible.filter((a) => a.sourceId === 'tagesschau' && !a.regional && a.rank !== undefined).sort((a, b) => a.rank! - b.rank!);
    return tagesschauEntries(ranked, everything).map((e) => ({ ...e, related: e.related.filter((a) => homeIds.includes(a.sourceId)) }));
  }, [visible, everything, homeIds.join()]);
  const tsTop = useMemo(() => tsEntries.map((e) => e.lead), [tsEntries]);
  const tsRanks = useMemo(() => new Map(tsTop.map((a, i) => [a.id, i + 1])), [tsTop]);

  const home = useMemo(() => {
    const inTopic = (a: Article) => topic === 'all' || topicIds.get(a.id)?.includes(topic);
    if (chip === 'all') {
      if (topic === 'all') return clustered;
      return clustered.filter((e) => articlesOf(e).some(inTopic));
    }
    const items = (chip === 'region' ? visible.filter((a) => a.regional) : visible.filter((a) => a.sourceId === chip)).filter(inTopic);
    return items.map((lead) => ({ lead, related: [] }));
  }, [visible, clustered, chip, topic, topicIds]);

  const top = useMemo(() => topEntries(clustered, 60), [clustered]);
  const regions = useMemo(() => new Map(top.map((e) => [e.lead.id, regionOf(e)])), [top]);
  // The phone shows the Tagesschau stories first, so they are left out of the list below them.
  const topRest = useMemo(() => (wide ? top : without(top, tsEntries)), [wide, top, tsEntries]);
  const topShown = useMemo(() => (area === 'all' ? topRest : topRest.filter((e) => regions.get(e.lead.id) === area)).slice(0, 25), [topRest, area, regions]);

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
    const inBreaking = new Set(breaking.flatMap(articlesOf).map((a) => a.id));
    return clustered.filter((e) => outletCount(e) >= 3 && now - e.lead.date < 24 * HOUR && !articlesOf(e).some((a) => inBreaking.has(a.id))).slice(0, 15);
  }, [clustered, breaking]);
  const breakingNow = breaking.some((e) => Date.now() - e.lead.date < 3 * HOUR);

  /** The same story from other outlets, for the preview. */
  const othersFor = (a: Article): Article[] => {
    if (inSport) return [];
    const e = everything.find((x) => x.lead.id === a.id || x.related.some((r) => r.id === a.id));
    return e ? articlesOf(e).filter((x) => x.id !== a.id) : [];
  };

  const errorCount = Object.keys(feed.errors).length;

  const go = (t: Tab) => {
    if (t === 'saved' && tab !== 'saved') setSavedFrom(tab);
    setTab(t);
    setOpen(null);
    setSheet(null);
    window.scrollTo({ top: 0 });
    main.current?.scrollTo({ top: 0 });
  };

  // Desktop: list and article sit side by side. Section pages use the article column, the search uses the list column.
  // Conflicts, globe and Tagesschau fill both: their stories in the list, the map, globe or chosen story beside it.
  const listSheet = wide && (sheet === 'conflicts' || sheet === 'conflict' || sheet === 'globe' || sheet === 'tstop') ? sheet : null;
  const view = listSheet ?? tab;
  const paneSheet = sheet === 'search' || listSheet === 'tstop' ? null : sheet;
  const inConflicts = sheet === 'conflicts' || sheet === 'conflict';
  const conflicts = useConflicts(inConflicts);
  const conflictCounts = useMemo(() => (inConflicts ? newsCounts(conflicts.list, visible) : new Map<string, number>()), [inConflicts, conflicts.list, visible]);
  const { shown: shownConflicts, hidden: hiddenConflicts } = useShown(conflicts.list, conflictCounts);
  const conflict = sheet === 'conflict' ? conflicts.list.find((c) => c.id === conflictId) : undefined;
  // It may have left the list since.
  useEffect(() => {
    if (sheet === 'conflict' && conflicts.loaded && !conflict) setSheet('conflicts');
  }, [sheet, conflicts.loaded, conflict]);
  const conflictList = view === 'conflict';
  const conflictStories = useMemo(() => (conflictList && conflict ? conflictEntries(conflict, visible) : []), [conflictList, conflict, visible]);
  const openConflict = (id: string) => {
    setOpen(null);
    setConflictId(id);
    setSheet('conflict');
  };
  const byCountry = useMemo(() => (view === 'globe' ? storiesByCountry(visible) : []), [view, visible]);
  const newsPoints = useMemo(() => countryPoints(byCountry), [byCountry]);
  const globeIds = globePick.length ? globePick : globeView;
  const globeStories = useMemo(() => {
    const lists = globeIds ? byCountry.filter(([id]) => globeIds.includes(id)) : byCountry;
    return clusterArticles([...new Set(lists.flatMap(([, l]) => l))]).slice(0, 60);
  }, [byCountry, globeIds?.join()]);
  useLayoutEffect(() => main.current?.scrollTo({ top: 0 }), [view, conflictId, globeIds?.join()]);
  const first = { top: topShown[0]?.lead, feed: home[0]?.lead, breaking: (breaking[0] ?? bigStories[0])?.lead, saved: saved[0], sport: undefined, settings: undefined, tstop: tsTop[0], conflicts: undefined, conflict: undefined, globe: undefined }[view];
  // Until a story is chosen, the first one of the list is shown.
  const shown = open ?? (paneSheet ? null : first ?? null);
  const selectedId = wide && !paneSheet ? shown?.id : undefined;
  const openFromList = (a: Article) => {
    if (wide) setSheet(null);
    setOpen(a);
  };
  const pin = () => { if (!open && shown) setOpen(shown); };
  const pickOnGlobe = (ids: string[]) => {
    setGlobePick(ids);
    setOpen(null);
  };
  const openSection = (s: Sheet) => {
    if (tab === 'settings') go('top');
    if (s !== 'search') setOpen(null);
    if (s === 'globe') pickOnGlobe([]);
    setSheet(s);
  };
  // Pages that exist in one layout only close when the window changes to the other, or when switched off.
  useEffect(() => {
    if (sheet === (wide ? 'outlet' : 'tstop') || (sheet === 'weather' && !settings.showWeather)) setSheet(null);
  }, [wide, sheet, settings.showWeather]);
  /** The page beside the list on the desktop: the chosen one, else the sport that counts most now. */
  const topSport = useMemo(() => (inSport && wide ? rankSports(sports, settings.sportFavorites)[0].sport.id : null), [inSport, wide, sports, settings.sportFavorites]);
  const openSport = (id: SportPageId, league?: string, team?: string) => {
    setOpen(null);
    setSportPage({ id, league, team });
    setSheet('sport');
  };
  const openSource = (id: string) => {
    go('feed');
    setChip(id);
    setTopic('all');
  };
  // Pages on top of the tab, for the back gesture. On the desktop an article beside its list covers nothing.
  const articleOnTop = !!open && (!wide || (!!paneSheet && !conflictList));
  const savedOnTop = tab === 'saved' && !wide ? 1 : 0;
  useBack(
    savedOnTop + (sheet ? 1 : 0) + (sheet === 'conflict' ? 1 : 0) + (articleOnTop ? 1 : 0),
    (n) => {
      if (articleOnTop) setOpen(null);
      if (n <= savedOnTop) setSheet(null);
      else if (n === savedOnTop + 1 && sheet === 'conflict') setSheet('conflicts');
      if (n < savedOnTop) go(savedFrom);
    },
    tab === 'top' ? location.pathname : `#${tab}`
  );
  useStatusBar([settings.theme, tab, sheet, open?.id, wide]);
  useLayoutEffect(() => {
    if (!wide) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSection('search');
        document.querySelector<HTMLInputElement>('.search-input')?.focus();
      } else if (e.key === 'Escape') {
        if (open && paneSheet) setOpen(null);
        else if (view === 'globe' && globePick.length) setGlobePick([]);
        else if (sheet === 'conflict') setSheet('conflicts');
        else if (sheet) setSheet(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const status = !feed.online ? (
    <div class="status offline">Offline · {feed.updatedAt ? `zuletzt geladen ${timeAgo(feed.updatedAt)}` : 'noch nichts geladen'}</div>
  ) : feed.updatedAt ? (
    <div class="status muted small">
      Aktualisiert {timeAgo(feed.updatedAt)}
      {errorCount ? ` · ${errorCount} ${errorCount === 1 ? 'Quelle' : 'Quellen'} nicht erreichbar` : ''}
    </div>
  ) : null;

  const header = (title: string, wanted: ('globe' | 'saved' | 'search' | 'refresh')[] = ['search', 'refresh']) => {
    // On the desktop, globe and search are in the sidebar.
    const buttons = wide ? wanted.filter((b) => b === 'refresh') : wanted;
    return (
      <header class="top">
        <div>
          <div class="date">{todayLabel()}</div>
          <h1 class="big-title">{title}</h1>
        </div>
        <div class="top-actions">
          {buttons.includes('globe') && <button class="round-btn glass-btn" onClick={() => setSheet('globe')} aria-label="Globus"><IconGlobe /></button>}
          {buttons.includes('saved') && <button class="round-btn glass-btn" onClick={() => go('saved')} aria-label="Gespeichert"><IconBookmark /></button>}
          {buttons.includes('search') && <button class="round-btn glass-btn" onClick={() => setSheet('search')} aria-label="Suchen"><IconSearch /></button>}
          {buttons.includes('refresh') && (
            <button class={`round-btn glass-btn ${feed.loading || (inSport && sportFeed.loading) ? 'spin' : ''}`} onClick={() => { feed.refresh(true); if (inSport) sportFeed.refresh(true); }} aria-label="Aktualisieren"><IconRefresh /></button>
          )}
        </div>
      </header>
    );
  };

  const loadingOrEmpty = (text: string) => <Empty title={feed.loading ? 'Lädt …' : 'Noch keine Nachrichten'} text={feed.loading ? '' : text} />;
  const searchIds = useMemo(() => new Set(SOURCES.filter((s) => settings.languages.includes(s.lang)).map((s) => s.id)), [settings.languages.join()]);

  /** Stories of the Top and breaking lists: full cards on the phone, compact ones beside the article. */
  const stories = (entries: Entry[]) =>
    wide ? (
      <EntryList entries={entries} readIds={readIds} onOpen={openFromList} sections={false} selectedId={selectedId} />
    ) : (
      <StoryStack entries={entries} readIds={readIds} onOpen={setOpen} />
    );

  const searchSheet = sheet === 'search' && <SearchSheet history={history} sourceIds={searchIds} onClose={() => setSheet(null)} onOpen={setOpen} />;
  const article = wide ? shown : open;
  const pages = (
    <>
      {sheet === 'weather' && <WeatherSheet place={place} reports={reports} onClose={() => setSheet(null)} onOpenReport={setOpen} />}
      {view === 'globe' && <GlobePane title="Weltlage" text="Ziehen dreht die Kugel, Scrollen zoomt. Ein Klick auf einen Punkt zeigt links die Meldungen von dort." credit={NEWS_CREDIT} label="Globus mit Meldungen nach Land" points={newsPoints} picked={globePick} onPick={pickOnGlobe} onView={setGlobeView} onClose={() => setSheet(null)} />}
      {sheet === 'globe' && !wide && <GlobeSheet articles={visible} onClose={() => setSheet(null)} onOpen={setOpen} onConflicts={() => setSheet('conflicts')} />}
      {sheet === 'conflicts' && (wide
        ? <ConflictsPane state={conflicts} counts={conflictCounts} onOpen={openConflict} onClose={() => setSheet(null)} />
        : <ConflictsSheet state={conflicts} counts={conflictCounts} onOpen={openConflict} onClose={() => setSheet(null)} />)}
      {conflict && <ConflictSheet key={conflict.id} conflict={conflict} months={conflicts.months} articles={visible} readIds={readIds} onClose={() => setSheet('conflicts')} onOpen={setOpen} />}
      {sheet === 'outlet' && !wide && <OutletSheet key={outlet} id={outlet} items={visible.filter((a) => a.sourceId === outlet && !a.regional)} topics={offeredTopics} topicIds={topicIds} readIds={readIds} loading={feed.loading} onClose={() => setSheet(null)} onOpen={setOpen} />}
      {sheet === 'election' && election && <ElectionSheet e={election} onClose={() => setSheet(null)} />}
      {sheet === 'energy' && <EnergySheet onClose={() => setSheet(null)} />}
      {sheet === 'rail' && <RailSheet onClose={() => setSheet(null)} />}
      {(sheet === 'sport' || (inSport && wide && !sheet && !open && topSport)) && (sportPage ?? topSport) && (
        <SportSheet
          key={sheet === 'sport' ? sportPage?.id : topSport} page={sheet === 'sport' ? sportPage!.id : topSport!} league={sheet === 'sport' ? sportPage?.league : undefined} team={sheet === 'sport' ? sportPage?.team : undefined}
          data={sports} checked={sportsChecked} news={sportItems} loading={sportFeed.loading || feed.loading} readIds={readIds} onClose={() => setSheet(null)} onPage={openSport} onArticle={setOpen}
        />
      )}
      {sheet === 'polls' && <PollsSheet region={settings.region} onClose={() => setSheet(null)} />}
      {article && <Reader key={article.id} article={article} others={othersFor(article)} preview={!open} onClose={() => setOpen(null)} onOpen={setOpen} />}
    </>
  );

  return (
    <div class={`app tab-${tab} ${wide ? 'wide' : ''}`}>
      <UpdateBanner />
      {wide && (
        <Sidebar
          tab={tab} section={sheet} chip={chip} favoriteIds={favoriteIds} sourceIds={otherTabIds} showWeather={settings.showWeather} region={settings.region} place={place} breakingNow={breakingNow} hasTsTop={tsTop.length > 0}
          onTab={go} onSection={openSection} onSource={openSource}
        />
      )}
      <main class="main" ref={main}>
        {view === 'conflicts' && (
          <>
            {header('Konflikte & Kriege')}
            <ConflictList shown={shownConflicts} hidden={hiddenConflicts} counts={conflictCounts} loaded={conflicts.loaded} onOpen={openConflict} />
          </>
        )}

        {view === 'conflict' && conflict && (
          <>
            <button class="sp-backline" onClick={() => { setOpen(null); setSheet('conflicts'); }}><IconBack />Alle Konflikte</button>
            {header(conflict.short)}
            {status}
            <ConflictMapCard conflict={conflict} selected={!open} onOpen={() => setOpen(null)} />
            {conflictStories.length ? (
              <EntryList entries={conflictStories} readIds={readIds} onOpen={setOpen} sections={false} selectedId={open?.id} />
            ) : (
              <Empty title={feed.loading ? 'Lädt …' : 'Keine Meldungen'} text={feed.loading ? '' : 'Gerade keine Meldungen dazu in deinen Quellen.'} />
            )}
          </>
        )}

        {view === 'globe' && (
          <>
            {header(globePick.length === 1 ? countryById(globePick[0])?.name ?? 'Globus' : globeIds ? 'Ausschnitt' : 'Weltweit')}
            <p class="muted small pad intro">Meldungen der letzten 24 Stunden{globeIds && globePick.length !== 1 && globeIds.length ? `: ${byCountry.filter(([id]) => globeIds.includes(id)).slice(0, 6).map(([id]) => countryById(id)?.name).join(', ')}${globeIds.length > 6 ? ' …' : ''}` : ''}</p>
            <nav class="topics globe-chips" aria-label="Länder">
              <button class={`topic ${globeIds ? '' : 'on'}`} onClick={() => pickOnGlobe([])} aria-pressed={!globeIds}>Alle</button>
              {byCountry.filter(([id], i) => i < 8 || globePick.includes(id)).map(([id, l]) => (
                <button key={id} class={`topic ${globePick.includes(id) ? 'on' : ''}`} onClick={() => pickOnGlobe([id])} aria-pressed={globePick.includes(id)}>{countryById(id)?.name} {l.length}</button>
              ))}
            </nav>
            {globeStories.length ? (
              <EntryList entries={globeStories} readIds={readIds} onOpen={setOpen} selectedId={open?.id} />
            ) : (
              <Empty title={feed.loading ? 'Lädt …' : 'Keine Meldungen'} text={feed.loading ? '' : 'Aus diesem Ausschnitt gibt es gerade keine Meldungen.'} />
            )}
          </>
        )}

        {view === 'tstop' && (
          <>
            {header('Tagesschau-Top')}
            <p class="muted small pad intro">Die Startseite der Tagesschau in der Reihenfolge der Redaktion.</p>
            <TsList items={tsTop} readIds={readIds} onOpen={setOpen} selectedId={selectedId} />
          </>
        )}

        {view === 'top' && (
          <>
            {header('Top-News', ['globe', 'saved', 'search', 'refresh'])}
            {status}
            {!wide && tsEntries.length > 0 && <TsExpanded entries={tsEntries} readIds={readIds} onOpen={setOpen} />}
            {!wide && <WorldButton onOpen={() => setSheet('globe')} />}
            {!wide && <OutletButtons ids={favoriteIds} articles={visible} onOpen={(id) => { setOutlet(id); setSheet('outlet'); }} />}
            {election && <ElectionBanner e={election} onOpen={() => openSection('election')} />}
            {!wide && settings.showWeather && <WeatherCard place={place} onOpen={() => setSheet('weather')} />}
            {!wide && <div class="tiles tiles-4">
              <SectionTile art="conflict" accent={CONFLICT_ACCENT} title="Konflikte &amp; Kriege" onOpen={() => setSheet('conflicts')} />
              <SectionTile art="polls" accent="#7c3aed" title="Umfragen" sub="Bund und Länder" onOpen={() => setSheet('polls')} />
              <SectionTile art="energy" accent="#0d9488" title="Energie" sub={<EnergyLine />} onOpen={() => setSheet('energy')} />
              <SectionTile art="rail" accent="#d97706" title="Bahn" sub={<RailLine />} onOpen={() => setSheet('rail')} />
            </div>}
            {!wide && tsEntries.length > 0 && <h2 class="section-title">Weitere Top-News</h2>}
            <Segments label="Region" value={area} onChange={setArea} options={[['all', 'Alle'], ['de', REGION_LABEL.de], ['eu', REGION_LABEL.eu], ['world', REGION_LABEL.world]]} />
            {topShown.length ? (
              stories(topShown)
            ) : topRest.length && area !== 'all' ? (
              <Empty title="Gerade nichts Wichtiges" text={`Für ${REGION_LABEL[area]} gibt es gerade keine Top-Meldung.`} />
            ) : (
              loadingOrEmpty('Sobald Nachrichten geladen sind, stehen hier die wichtigsten.')
            )}
          </>
        )}

        {view === 'feed' && (
          <>
            {header(!wide ? 'Newsroom' : chip === 'all' ? 'Feed' : chip === 'region' ? BUNDESLAENDER[settings.region - 1] ?? 'Feed' : sourceById(chip)?.name ?? 'Feed', ['saved', 'search', 'refresh'])}
            <div class="sticky-head glass-bar">
              {!wide && <nav class="chips" aria-label="Quellen">
                <button class={`chip ${chip === 'all' ? 'on' : ''}`} onClick={() => setChip('all')} aria-pressed={chip === 'all'}>Alle</button>
                {settings.region > 0 && (
                  <button class={`chip ${chip === 'region' ? 'on' : ''}`} onClick={() => setChip('region')} aria-pressed={chip === 'region'}>{BUNDESLAENDER[settings.region - 1]}</button>
                )}
                {tabIds.map((id) => (
                  <button key={id} class={`chip ${chip === id ? 'on' : ''}`} onClick={() => setChip(id)} aria-pressed={chip === id}>
                    {sourceById(id)?.name}
                  </button>
                ))}
              </nav>}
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
              <button class="ts-link glass" onClick={() => (wide ? openSection('tstop') : go('top'))}>
                <span><strong>Top-Meldungen</strong> <span class="muted">der Tagesschau-Startseite</span></span><span class="chev" aria-hidden="true">›</span>
              </button>
            )}
            {home.length ? <EntryList entries={home} readIds={readIds} onOpen={openFromList} ranks={tsRanks} selectedId={selectedId} /> : topic !== 'all' && visible.length ? <Empty title="Nichts zu diesem Thema" text="Probier ein anderes Thema oder eine andere Quelle." /> : loadingOrEmpty('Wähle Quellen in den Einstellungen oder prüfe die Verbindung.')}
          </>
        )}

        {view === 'breaking' && (
          <>
            {header('Eilmeldungen')}
            <p class="muted small pad intro">Eilmeldungen der letzten 24 Stunden, auch wenn die Redaktionen sie schon nicht mehr als solche markieren.</p>
            {breaking.length ? stories(breaking) : <Empty title="Ruhige Lage" text="In den letzten 24 Stunden gab es keine Eilmeldung." />}
            {bigStories.length > 0 && (
              <>
                <h2 class="section-title">Große Themen des Tages</h2>
                <p class="muted small pad">Geschichten, über die mindestens drei Quellen berichten.</p>
                {stories(bigStories)}
              </>
            )}
          </>
        )}

        {view === 'sport' && (
          <>
            {header('Sport', ['saved', 'search', 'refresh'])}
            <SportHome data={sports} news={sportItems} loading={sportFeed.loading || feed.loading} readIds={readIds} active={wide && !open ? sportPage?.id ?? topSport ?? undefined : undefined} selectedId={wide ? open?.id : undefined} onPage={openSport} onArticle={wide ? openFromList : setOpen} />
          </>
        )}

        {view === 'saved' && (
          <>
            {!wide && <button class="sp-backline" onClick={() => go(savedFrom)}><IconBack />Zurück</button>}
            {header('Gespeichert', ['search'])}
            <p class="muted small pad intro">Zum späteren Lesen gemerkt. Die Liste bleibt auf diesem Gerät, auch offline.</p>
            {saved.length ? <EntryList entries={saved.map((lead) => ({ lead, related: [] }))} readIds={[]} onOpen={openFromList} sections={false} selectedId={selectedId} /> : <Empty title="Noch nichts gemerkt" text="Tippe in der Vorschau eines Artikels auf das Lesezeichen." />}
          </>
        )}

        {view === 'settings' && <Settings errors={feed.errors} fromCopy={feed.fromCopy} />}
      </main>

      {wide ? (
        <InPane.Provider value={true}>
          {searchSheet && <div class="search-col">{searchSheet}</div>}
          {tab !== 'settings' && (
            // Scrolling or clicking in the first story counts as choosing it, so a refresh does not replace it.
            <section class={`pane ${paneSheet && !conflictList && article ? 'stacked' : ''}`} aria-label="Artikel" onWheel={() => pin()} onPointerDown={() => pin()}>
              {pages}
              {!paneSheet && !article && !(inSport && topSport) && <Empty title={feed.loading ? 'Lädt …' : 'Keine Meldung ausgewählt'} text="" />}
            </section>
          )}
        </InPane.Provider>
      ) : (
        <>{searchSheet}{pages}</>
      )}

      {!wide && <nav class="tabbar glass" aria-label="Hauptnavigation">
        <button class={tab === 'top' ? 'on' : ''} onClick={() => go('top')} aria-current={tab === 'top' ? 'page' : undefined}><IconStar />Top</button>
        <button class={tab === 'feed' ? 'on' : ''} onClick={() => go('feed')} aria-current={tab === 'feed' ? 'page' : undefined}><IconFeed />Feed</button>
        <button class={tab === 'breaking' ? 'on' : ''} onClick={() => go('breaking')} aria-current={tab === 'breaking' ? 'page' : undefined}>
          <span class="icon-wrap"><IconBolt />{breakingNow && <span class="tab-dot" />}</span>Eilmeldungen
        </button>
        <button class={tab === 'sport' ? 'on' : ''} onClick={() => go('sport')} aria-current={tab === 'sport' ? 'page' : undefined}><IconTrophy />Sport</button>
        <button class={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')} aria-current={tab === 'settings' ? 'page' : undefined}><IconSettings />Einstellungen</button>
      </nav>}
    </div>
  );
}
