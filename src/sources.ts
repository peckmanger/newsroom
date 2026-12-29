import { SPORT_FEEDS } from './sportfeeds.ts';

export type Region = 'de' | 'eu' | 'world';

export interface Source {
  id: string;
  name: string;
  region: Region;
  lang: string;
  /** "tagesschau" uses the JSON API with full text, "rss" any RSS or Atom feed. */
  kind: 'tagesschau' | 'rss';
  url: string;
  /** Shown on by default for new users. */
  defaultOn?: boolean;
  /** Some articles need a subscription. */
  paywall?: boolean;
  /** Every item of this feed is a breaking news alert. */
  breaking?: boolean;
  /** Added in this settings version; switched on once for people who already use the app. */
  since?: number;
}

/** Bump when new default sources should be switched on for existing users too. */
export const SOURCES_VERSION = 6;

// Feed URLs are the outlets' public endpoints. If one stops working, change it here
// and add its host to the proxy allowlist in worker/src/index.ts.
/** Only German and English sources are used. */
export const LANGUAGES = ['de', 'en'];
export const LANGUAGE_LABEL: Record<string, string> = { de: 'Deutsch', en: 'Englisch' };

const ALL_SOURCES: Source[] = [
  { id: 'tagesschau', name: 'Tagesschau', region: 'de', lang: 'de', kind: 'tagesschau', url: 'https://www.tagesschau.de/api2u/homepage/', defaultOn: true },
  { id: 'wdr', name: 'WDR', region: 'de', lang: 'de', kind: 'rss', url: 'https://www1.wdr.de/uebersicht-100.feed', defaultOn: true },
  { id: 'zdf', name: 'ZDFheute', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.zdf.de/rss/zdf/nachrichten', defaultOn: true },
  { id: 'dlf', name: 'Deutschlandfunk', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.deutschlandfunk.de/nachrichten-100.rss', defaultOn: true },
  // NDR's old feed address answers 404; replace it once a current one is known.
  { id: 'ndr', name: 'NDR', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.ndr.de/nachrichten/index-rss.xml' },
  { id: 'br24', name: 'BR24', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.br.de/nachrichten/meldungen/nachrichten-bayerischer-rundfunk100~newsRss.xml' },
  { id: 'dw', name: 'DW', region: 'de', lang: 'de', kind: 'rss', url: 'https://rss.dw.com/rdf/rss-de-all' },
  { id: 'spiegel', name: 'Spiegel', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.spiegel.de/schlagzeilen/index.rss', paywall: true, defaultOn: true, since: 4 },
  { id: 'sz', name: 'Süddeutsche', region: 'de', lang: 'de', kind: 'rss', url: 'https://rss.sueddeutsche.de/rss/Topthemen', paywall: true, defaultOn: true, since: 4 },
  { id: 'sz-eil', name: 'SZ Eilmeldungen', region: 'de', lang: 'de', kind: 'rss', url: 'https://rss.sueddeutsche.de/rss/Eilmeldungen', breaking: true, defaultOn: true, since: 4 },
  { id: 'tagesspiegel', name: 'Tagesspiegel', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.tagesspiegel.de/contentexport/feed/home', paywall: true, defaultOn: true, since: 4 },
  { id: 'zeit', name: 'Zeit', region: 'de', lang: 'de', kind: 'rss', url: 'https://newsfeed.zeit.de/index', paywall: true },
  { id: 'sportschau', name: 'Sportschau', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.sportschau.de/index~rss2.xml', defaultOn: true, since: 6 },
  { id: 'orf', name: 'ORF', region: 'eu', lang: 'de', kind: 'rss', url: 'https://rss.orf.at/news.xml' },
  { id: 'srf', name: 'SRF', region: 'eu', lang: 'de', kind: 'rss', url: 'https://www.srf.ch/news/bnf/rss/1646' },
  { id: 'nzz', name: 'NZZ', region: 'eu', lang: 'de', kind: 'rss', url: 'https://www.nzz.ch/startseite.rss', paywall: true, defaultOn: true, since: 5 },
  { id: 'bbc', name: 'BBC News', region: 'eu', lang: 'en', kind: 'rss', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', defaultOn: true },
  { id: 'guardian', name: 'The Guardian', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.theguardian.com/world/rss', defaultOn: true },
  // Le Monde diplomatique: the English feed works. The German site (monde-diplomatique.de) currently offers no RSS feed,
  // so that entry stays off by default until a working address turns up.
  { id: 'lmd-de', name: 'Le Monde diplomatique', region: 'eu', lang: 'de', kind: 'rss', url: 'https://monde-diplomatique.de/rss', paywall: true },
  { id: 'lmd-en', name: 'Le Monde diplomatique (EN)', region: 'eu', lang: 'en', kind: 'rss', url: 'https://mondediplo.com/backend', defaultOn: true, paywall: true },
  { id: 'france24', name: 'France 24', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.france24.com/en/rss' },
  { id: 'euronews', name: 'Euronews', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.euronews.com/rss' },
  { id: 'aljazeera', name: 'Al Jazeera', region: 'world', lang: 'en', kind: 'rss', url: 'https://www.aljazeera.com/xml/rss/all.xml', defaultOn: true },
  // AP closed its own RSS feeds in 2024. This is AP's verified Flipboard account, which publishes its top stories.
  { id: 'ap', name: 'AP News', region: 'world', lang: 'en', kind: 'rss', url: 'https://flipboard.com/@associatedpress/top-stories-u7govdf1z.rss', defaultOn: true, since: 4 },
  { id: 'npr', name: 'NPR', region: 'world', lang: 'en', kind: 'rss', url: 'https://feeds.npr.org/1001/rss.xml' },
  // CNN's RSS feeds are poorly maintained and may be out of date.
  { id: 'cnn', name: 'CNN', region: 'world', lang: 'en', kind: 'rss', url: 'http://rss.cnn.com/rss/edition_world.rss' }
];

export const SOURCES = ALL_SOURCES.filter((s) => LANGUAGES.includes(s.lang));

/** Bundesländer as numbered by the Tagesschau API. */
export const BUNDESLAENDER = [
  'Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg', 'Bremen', 'Hamburg', 'Hessen', 'Mecklenburg-Vorpommern',
  'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland', 'Sachsen', 'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen'
];

export const REGION_LABEL: Record<Region, string> = { de: 'Deutschland', eu: 'Europa', world: 'International' };

/** An outlet, or a feed of the Sport tab. */
export const sourceById = (id: string): Source | undefined => SOURCES.find((s) => s.id === id) ?? SPORT_FEEDS.find((s) => s.id === id);
