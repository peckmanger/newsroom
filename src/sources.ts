export type Region = 'de' | 'eu' | 'world';

export interface Source {
  id: string;
  name: string;
  /** Short label for the round badge. */
  badge: string;
  /** Badge colour. */
  color: string;
  region: Region;
  lang: string;
  /** "tagesschau" uses the JSON API with full text, "rss" any RSS or Atom feed. */
  kind: 'tagesschau' | 'rss';
  url: string;
  /** Shown on by default for new users. */
  defaultOn?: boolean;
  /** Some articles need a subscription. */
  paywall?: boolean;
}

// Feed URLs are the outlets' public endpoints. If one stops working, change it here
// and add its host to the proxy allowlist in worker/src/index.ts.
/** Only German and English sources are used. */
export const LANGUAGES = ['de', 'en'];

const ALL_SOURCES: Source[] = [
  { id: 'tagesschau', name: 'Tagesschau', badge: 'ts', color: '#0B3D91', region: 'de', lang: 'de', kind: 'tagesschau', url: 'https://www.tagesschau.de/api2u/homepage/', defaultOn: true },
  { id: 'wdr', name: 'WDR', badge: 'W', color: '#00549F', region: 'de', lang: 'de', kind: 'rss', url: 'https://www1.wdr.de/uebersicht-100.feed', defaultOn: true },
  { id: 'zdf', name: 'ZDFheute', badge: 'Z', color: '#E8590C', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.zdf.de/rss/zdf/nachrichten', defaultOn: true },
  { id: 'dlf', name: 'Deutschlandfunk', badge: 'DLF', color: '#2E7D6B', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.deutschlandfunk.de/nachrichten-100.rss', defaultOn: true },
  // NDR's old feed address answers 404; replace it once a current one is known.
  { id: 'ndr', name: 'NDR', badge: 'N', color: '#0C4DA2', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.ndr.de/nachrichten/index-rss.xml' },
  { id: 'br24', name: 'BR24', badge: 'BR', color: '#1E3A5F', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.br.de/nachrichten/meldungen/nachrichten-bayerischer-rundfunk100~newsRss.xml' },
  { id: 'dw', name: 'DW', badge: 'DW', color: '#05141F', region: 'de', lang: 'de', kind: 'rss', url: 'https://rss.dw.com/rdf/rss-de-all' },
  { id: 'spiegel', name: 'Spiegel', badge: 'S', color: '#C4000E', region: 'de', lang: 'de', kind: 'rss', url: 'https://www.spiegel.de/schlagzeilen/index.rss', paywall: true },
  { id: 'zeit', name: 'Zeit', badge: 'Z', color: '#1A1A1A', region: 'de', lang: 'de', kind: 'rss', url: 'https://newsfeed.zeit.de/index', paywall: true },
  { id: 'orf', name: 'ORF', badge: 'O', color: '#B4171D', region: 'eu', lang: 'de', kind: 'rss', url: 'https://rss.orf.at/news.xml' },
  { id: 'srf', name: 'SRF', badge: 'S', color: '#AF001E', region: 'eu', lang: 'de', kind: 'rss', url: 'https://www.srf.ch/news/bnf/rss/1646' },
  { id: 'bbc', name: 'BBC News', badge: 'B', color: '#A3141E', region: 'eu', lang: 'en', kind: 'rss', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', defaultOn: true },
  { id: 'guardian', name: 'The Guardian', badge: 'G', color: '#052962', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.theguardian.com/world/rss', defaultOn: true },
  // Le Monde diplomatique: the English feed works. The German site (monde-diplomatique.de) currently offers no RSS feed,
  // so that entry stays off by default until a working address turns up.
  { id: 'lmd-de', name: 'Le Monde diplomatique', badge: 'LMd', color: '#1D1D1B', region: 'eu', lang: 'de', kind: 'rss', url: 'https://monde-diplomatique.de/rss', paywall: true },
  { id: 'lmd-en', name: 'Le Monde diplomatique (EN)', badge: 'LMd', color: '#3A3A3A', region: 'eu', lang: 'en', kind: 'rss', url: 'https://mondediplo.com/backend', defaultOn: true, paywall: true },
  { id: 'france24', name: 'France 24', badge: 'F', color: '#0F3E7C', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.france24.com/en/rss' },
  { id: 'euronews', name: 'Euronews', badge: 'E', color: '#003B71', region: 'eu', lang: 'en', kind: 'rss', url: 'https://www.euronews.com/rss' },
  { id: 'aljazeera', name: 'Al Jazeera', badge: 'AJ', color: '#C77700', region: 'world', lang: 'en', kind: 'rss', url: 'https://www.aljazeera.com/xml/rss/all.xml', defaultOn: true },
  { id: 'npr', name: 'NPR', badge: 'N', color: '#3C3C3C', region: 'world', lang: 'en', kind: 'rss', url: 'https://feeds.npr.org/1001/rss.xml' },
  // CNN's RSS feeds are poorly maintained and may be out of date.
  { id: 'cnn', name: 'CNN', badge: 'C', color: '#CC0000', region: 'world', lang: 'en', kind: 'rss', url: 'http://rss.cnn.com/rss/edition_world.rss' }
];

export const SOURCES = ALL_SOURCES.filter((s) => LANGUAGES.includes(s.lang));

/** Bundesländer as numbered by the Tagesschau API. */
export const BUNDESLAENDER = [
  'Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg', 'Bremen', 'Hamburg', 'Hessen', 'Mecklenburg-Vorpommern',
  'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland', 'Sachsen', 'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen'
];

export const REGION_LABEL: Record<Region, string> = { de: 'Deutschland', eu: 'Europa', world: 'Welt' };

export const sourceById = (id: string) => SOURCES.find((s) => s.id === id);
