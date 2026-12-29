import { countriesOf, mentionedAt } from './geo.ts';
import type { Article } from './types';

/**
 * What the app knows about wars and conflicts that a data source does not say in German: names, a short
 * background, how to recognise their stories and which part of the map to show. Used by the app and by
 * scripts/fetch-conflicts.mjs.
 *
 * Being on this list does not make a conflict appear. That depends on recent events and news (see
 * `isActive`). Conflicts missing here still show up, with a name made from their countries.
 */
export interface Party { name: string; colors: string[] }
export interface Known {
  id: string;
  name: string;
  /** Label on the globe and in narrow places. */
  short: string;
  /** `inter`: between states. `civil`: everything else. */
  kind: 'inter' | 'civil';
  since: number;
  about: string;
  /** Marker on the globe: longitude, latitude. */
  at: [number, number];
  /** Countries at the centre of the map (ISO numbers, as in world-atlas). */
  geo: string[];
  /** Map section west, south, east, north, where the countries themselves are not the right one. */
  box?: [number, number, number, number];
  cities: [name: string, lon: number, lat: number][];
  /** Which stories belong to it: countries named (one of them, or all), and whether a word of war is needed too. */
  news: { any?: string[]; all?: string[]; war: boolean };
  /** Countries in UCDP's data whose events count here. */
  ucdp?: string[];
  /** Leave out events between unidentified groups: here they are mostly gang crime. */
  identified?: boolean;
  /** Map of who holds which town, kept by volunteers as a Wikipedia module. At most three groups, so the colours stay apart. */
  control?: { module: string; parties: Party[] };
  links: [name: string, about: string, url: string][];
}

const wiki = (title: string): [string, string, string] => ['Wikipedia', 'Hintergrund und Verlauf, englisch', `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`];
const cfr = (slug: string): [string, string, string] => ['Global Conflict Tracker', 'Council on Foreign Relations, englisch', `https://www.cfr.org/global-conflict-tracker/conflict/${slug}`];

export const KNOWN: Known[] = [
  {
    id: 'ukraine', name: 'Krieg in der Ukraine', short: 'Ukraine', kind: 'inter', since: 2014,
    about: 'Russland hat 2014 die Krim annektiert und führt seit dem 24. Februar 2022 einen Angriffskrieg gegen die gesamte Ukraine.',
    at: [34.5, 48.4], geo: ['804'], cities: [['Kyjiw', 30.52, 50.45]],
    news: { any: ['ua'], war: false }, ucdp: ['Ukraine'],
    links: [['DeepStateMap', 'ukrainisches Analyseprojekt, täglich', 'https://deepstatemap.live/'], ['Institute for the Study of War', 'tägliche Lageberichte mit Karten', 'https://understandingwar.org/']]
  },
  {
    id: 'iran', name: 'USA und Israel gegen Iran', short: 'Iran', kind: 'inter', since: 2026,
    about: 'Seit dem 28. Februar 2026 führen die USA und Israel Krieg gegen Iran. Iran antwortete mit Raketen und Drohnen auf Israel und Golfstaaten und blockierte die Straße von Hormus.',
    at: [53.7, 32.4], geo: ['364'], box: [33, 22.5, 64, 40.5], cities: [['Teheran', 51.39, 35.69], ['Isfahan', 51.67, 32.65], ['Bandar Abbas', 56.28, 27.18]],
    news: { any: ['ir'], war: true },
    links: [wiki('2026 Iran war')]
  },
  {
    id: 'kuba', name: 'USA gegen Kuba', short: 'Kuba', kind: 'inter', since: 2026,
    about: 'Nach einer monatelangen Treibstoffblockade griffen die USA am 28. Dezember 2026 den Hafen von Havanna aus der Luft an. Es ist der direkteste Angriff auf Kuba seit der Invasion in der Schweinebucht 1961.',
    at: [-79.5, 22.2], geo: ['192'], box: [-86.5, 18.5, -72.5, 27.5], cities: [['Havanna', -82.38, 23.13], ['Santiago de Cuba', -75.82, 20.02], ['Miami', -80.19, 25.77]],
    news: { any: ['cu'], war: true },
    links: [wiki('2026 United States attack on Cuba')]
  },
  {
    id: 'afpak', name: 'Afghanistan und Pakistan', short: 'Afghanistan / Pakistan', kind: 'inter', since: 2026,
    about: 'Seit Februar 2026 bekämpfen sich Pakistan und das Afghanistan der Taliban offen an der Grenze. In Pakistan kämpfen zugleich die pakistanischen Taliban und belutschische Gruppen gegen den Staat.',
    at: [68.8, 32.6], geo: ['586', '004'], cities: [['Kabul', 69.17, 34.53], ['Islamabad', 73.05, 33.69], ['Quetta', 67.01, 30.18], ['Karatschi', 67.01, 24.86]],
    news: { any: ['pk', 'af'], war: true }, ucdp: ['Afghanistan', 'Pakistan'],
    links: [wiki('2026 Afghanistan–Pakistan war')]
  },
  {
    id: 'kaschmir', name: 'Indien und Pakistan', short: 'Kaschmir', kind: 'inter', since: 1947,
    about: 'Beide Atommächte beanspruchen Kaschmir. Im Mai 2025 beschossen sie sich vier Tage lang mit Raketen und Drohnen und einigten sich dann auf eine Waffenruhe.',
    at: [75.3, 34.4], geo: ['356', '586'], box: [70, 29.5, 81, 37.5], cities: [['Srinagar', 74.8, 34.08], ['Islamabad', 73.05, 33.69], ['Lahore', 74.34, 31.55]],
    news: { all: ['in', 'pk'], war: true },
    links: [wiki('Kashmir conflict')]
  },
  {
    id: 'gaza', name: 'Krieg in Gaza', short: 'Gaza', kind: 'civil', since: 2023,
    about: 'Der Krieg begann mit dem Angriff der Hamas auf Israel am 7. Oktober 2023. Seit dem 10. Oktober 2025 gilt ein Abkommen über eine Waffenruhe, die Gewalt geht dennoch weiter, auch im Westjordanland.',
    at: [34.4, 31.4], geo: ['275', '376'], box: [33.6, 30.6, 36.2, 32.9], cities: [['Gaza-Stadt', 34.46, 31.5], ['Jerusalem', 35.21, 31.77], ['Tel Aviv', 34.78, 32.08]],
    news: { any: ['ps'], war: false }, ucdp: ['Israel', 'Palestine'],
    links: [['OCHA', 'Lageberichte der UN zu den palästinensischen Gebieten', 'https://www.ochaopt.org/'], wiki('Gaza war')]
  },
  {
    id: 'libanon', name: 'Israel und die Hisbollah', short: 'Libanon', kind: 'civil', since: 2023,
    about: 'Seit dem 2. März 2026 kämpfen Israel und die Hisbollah wieder in großem Umfang. Israelische Truppen rückten in den Süden des Libanon ein, mehr als eine Million Menschen mussten fliehen.',
    at: [35.8, 33.8], geo: ['422'], box: [34.6, 32.6, 37, 34.9], cities: [['Beirut', 35.5, 33.89], ['Tyros', 35.2, 33.27], ['Haifa', 34.99, 32.79]],
    news: { any: ['lb'], war: true }, ucdp: ['Lebanon'],
    links: [wiki('2026 Lebanon war')]
  },
  {
    id: 'sudan', name: 'Bürgerkrieg im Sudan', short: 'Sudan', kind: 'civil', since: 2023,
    about: 'Seit dem 15. April 2023 kämpft die Armee unter General Burhan gegen die Miliz Rapid Support Forces (RSF) unter General Hemeti. Mehr als 14 Millionen Menschen wurden vertrieben.',
    at: [29.5, 15], geo: ['729'], cities: [['Khartum', 32.56, 15.5], ['Port Sudan', 37.22, 19.62], ['Al-Faschir', 25.35, 13.63], ['Al-Ubaid', 30.22, 13.18], ['Nyala', 24.88, 12.05]],
    news: { any: ['sd'], war: false }, ucdp: ['Sudan'],
    control: {
      module: '2023 Sudanese Clashes detailed map',
      parties: [{ name: 'Armee (SAF)', colors: ['red'] }, { name: 'RSF, mit Verbündeten', colors: ['blue', 'orange'] }, { name: 'Weitere Gruppen (SPLM-N, SLM)', colors: ['yellow', 'purple'] }]
    },
    links: [wiki('Sudanese civil war (2023–present)')]
  },
  {
    id: 'suedsudan', name: 'Konflikt im Südsudan', short: 'Südsudan', kind: 'civil', since: 2013,
    about: 'Auf den Bürgerkrieg von 2013 bis 2018 folgte ein brüchiges Abkommen zwischen Präsident Kiir und seinem Rivalen Machar. Seit Anfang 2025 kämpfen Regierung und Opposition wieder, dazu kommt Gewalt zwischen Volksgruppen.',
    at: [31, 7.3], geo: ['728'], cities: [['Juba', 31.58, 4.85], ['Malakal', 31.66, 9.53], ['Bor', 31.56, 6.21], ['Wau', 27.99, 7.7]],
    news: { any: ['ss'], war: false }, ucdp: ['South Sudan'],
    links: [cfr('civil-war-south-sudan'), wiki('South Sudanese Civil War')]
  },
  {
    id: 'jemen', name: 'Krieg im Jemen', short: 'Jemen', kind: 'civil', since: 2014,
    about: 'Die Huthi halten seit 2014 die Hauptstadt Sanaa und den Nordwesten. Die international anerkannte Regierung wird von Saudi-Arabien gestützt. Eine Waffenruhe von 2022 hielt weitgehend bis 2026.',
    at: [45.5, 15.6], geo: ['887'], box: [41.5, 11.9, 54, 19.2], cities: [['Sanaa', 44.21, 15.35], ['Aden', 45.03, 12.79], ['Hudaida', 42.95, 14.8], ['Mukalla', 49.12, 14.54]],
    news: { any: ['ye'], war: false }, ucdp: ['Yemen'],
    control: { module: 'Yemeni Civil War detailed map', parties: [{ name: 'Regierung, mit Verbündeten', colors: ['red'] }, { name: 'Huthi', colors: ['green', 'lime'] }, { name: 'Dschihadisten', colors: ['grey', 'black'] }] },
    links: [wiki('Yemeni civil war (2014–present)')]
  },
  {
    id: 'myanmar', name: 'Bürgerkrieg in Myanmar', short: 'Myanmar', kind: 'civil', since: 2021,
    about: 'Nach dem Putsch vom 1. Februar 2021 griffen Demokratiebewegung und ethnische Armeen zu den Waffen. Sie halten große Teile der Grenzregionen, das Militär die meisten großen Städte.',
    at: [96, 21], geo: ['104'], cities: [['Naypyidaw', 96.13, 19.76], ['Rangun', 96.16, 16.84], ['Mandalay', 96.08, 21.97], ['Sittwe', 92.9, 20.15], ['Myitkyina', 97.4, 25.38]],
    news: { any: ['mm'], war: true }, ucdp: ['Myanmar'],
    control: {
      module: 'Myanmar Civil War detailed map',
      parties: [{ name: 'Militär, mit Verbündeten', colors: ['red', 'deeppink', 'lightgrey', 'teal'] }, { name: 'Widerstand und ethnische Armeen', colors: ['green', 'blue', 'magenta', 'orange', 'black', 'cyan', 'grey', 'yellow', 'purple', 'darkslategray', 'coral', 'bisque', 'ochre200'] }]
    },
    links: [wiki('Myanmar civil war (2021–present)')]
  },
  {
    id: 'kongo', name: 'Krieg im Ostkongo', short: 'Kongo', kind: 'civil', since: 2022,
    about: 'Im Osten der Demokratischen Republik Kongo kämpft die von Ruanda unterstützte Miliz M23 gegen die Armee. Anfang 2025 nahm sie die Städte Goma und Bukavu ein. Auch die ADF und weitere Milizen greifen dort an.',
    at: [28.6, -1.2], geo: ['180'], box: [24.5, -6, 32.5, 3.5], cities: [['Goma', 29.23, -1.67], ['Bukavu', 28.86, -2.5], ['Bunia', 30.25, 1.56], ['Kisangani', 25.19, 0.52]],
    news: { any: ['cd'], war: true }, ucdp: ['DR Congo', 'Rwanda', 'Burundi', 'Uganda'],
    links: [wiki('M23 campaign (2022–present)')]
  },
  {
    id: 'sahel', name: 'Krieg im Sahel', short: 'Sahel', kind: 'civil', since: 2012,
    about: 'In Mali, Burkina Faso und Niger kämpfen die Al-Qaida-nahe JNIM und der Islamische Staat gegen Militärregierungen. Im Norden Malis kämpfen zudem Tuareg für einen eigenen Staat.',
    at: [-1.5, 15], geo: ['466', '854', '562'], box: [-12.5, 9, 12, 21], cities: [['Bamako', -8, 12.64], ['Ouagadougou', -1.52, 12.37], ['Niamey', 2.11, 13.51], ['Gao', -0.05, 16.27]],
    news: { any: ['ml', 'bf', 'ne'], war: true }, ucdp: ['Mali', 'Burkina Faso', 'Niger', 'Benin', 'Togo'],
    control: { module: 'Mali War detailed map', parties: [{ name: 'Regierungen, mit Verbündeten', colors: ['red'] }, { name: 'JNIM (Al-Qaida)', colors: ['grey'] }, { name: 'Weitere (Tuareg, IS, Milizen)', colors: ['green', 'yellow', 'black'] }] },
    links: [wiki('War in the Sahel')]
  },
  {
    id: 'somalia', name: 'Krieg in Somalia', short: 'Somalia', kind: 'civil', since: 2009,
    about: 'Die Islamistenmiliz Al-Schabaab kämpft gegen die Regierung und hält Teile des Südens. Im Norden bekämpft die Region Puntland einen Ableger des Islamischen Staats.',
    at: [45, 4], geo: ['706'], box: [40.5, -2, 52, 12.5], cities: [['Mogadischu', 45.32, 2.04], ['Kismayo', 42.55, -0.36], ['Bosaso', 49.18, 11.28], ['Hargeisa', 44.07, 9.56]],
    news: { any: ['so'], war: true }, ucdp: ['Somalia'],
    control: { module: 'Somali Civil War detailed map', parties: [{ name: 'Regierung und Regionen', colors: ['red', 'green', 'purple'] }, { name: 'Al-Schabaab', colors: ['grey'] }, { name: 'Weitere (Somaliland, IS, lokal)', colors: ['yellow', 'black', 'blue'] }] },
    links: [wiki('Somali Civil War (2009–present)')]
  },
  {
    id: 'nigeria', name: 'Konflikte in Nigeria', short: 'Nigeria', kind: 'civil', since: 2009,
    about: 'Im Nordosten kämpfen Boko Haram und der Islamische Staat gegen die Armee, im Nordwesten überfallen bewaffnete Banden Dörfer. In der Mitte des Landes gibt es Gewalt zwischen Hirten und Bauern.',
    at: [8.7, 10.5], geo: ['566'], cities: [['Abuja', 7.49, 9.06], ['Lagos', 3.38, 6.52], ['Maiduguri', 13.16, 11.83], ['Kano', 8.52, 12]],
    news: { any: ['ng'], war: true }, ucdp: ['Nigeria'],
    links: [wiki('Boko Haram insurgency')]
  },
  {
    id: 'aethiopien', name: 'Konflikte in Äthiopien', short: 'Äthiopien', kind: 'civil', since: 2018,
    about: 'Auf den Krieg in Tigray von 2020 bis 2022 folgten Kämpfe der Armee gegen die Fano-Milizen in Amhara und gegen die Oromo-Befreiungsarmee.',
    at: [39.2, 10], geo: ['231'], cities: [['Addis Abeba', 38.75, 9.02], ['Mekele', 39.47, 13.5], ['Bahir Dar', 37.39, 11.59]],
    news: { any: ['et', 'er'], war: true }, ucdp: ['Ethiopia', 'Eritrea'],
    links: [wiki('Ethiopian civil conflict (2018–present)')]
  },
  {
    id: 'syrien', name: 'Konflikt in Syrien', short: 'Syrien', kind: 'civil', since: 2011,
    about: 'Im Dezember 2024 stürzten Rebellen Machthaber Assad. Seither gab es Kämpfe der neuen Regierung mit kurdischen, drusischen und alawitischen Gruppen sowie israelische Angriffe.',
    at: [38.5, 35], geo: ['760'], cities: [['Damaskus', 36.29, 33.51], ['Aleppo', 37.16, 36.2], ['Rakka', 39.01, 35.95], ['Suweida', 36.57, 32.71]],
    news: { any: ['sy'], war: true }, ucdp: ['Syria'],
    links: [cfr('conflict-syria'), wiki('Aftermath of the Syrian civil war')]
  },
  {
    id: 'haiti', name: 'Bandenkrieg in Haiti', short: 'Haiti', kind: 'civil', since: 2018,
    about: 'Verbündete Banden kontrollieren große Teile der Hauptstadt Port-au-Prince und kämpfen gegen Polizei, Bürgerwehren und eine internationale Truppe.',
    at: [-72.4, 18.9], geo: ['332'], cities: [['Port-au-Prince', -72.34, 18.54], ['Cap-Haïtien', -72.2, 19.76], ['Gonaïves', -72.69, 19.45]],
    news: { any: ['ht'], war: true }, ucdp: ['Haiti'],
    links: [wiki('Haitian crisis')]
  },
  {
    id: 'kolumbien', name: 'Konflikt in Kolumbien', short: 'Kolumbien', kind: 'civil', since: 1964,
    about: 'Nach dem Friedensschluss mit der FARC 2016 kämpfen die ELN, abtrünnige FARC-Gruppen und Drogenbanden weiter, gegen den Staat und gegeneinander.',
    at: [-73.8, 4.8], geo: ['170'], cities: [['Bogotá', -74.07, 4.71], ['Cali', -76.53, 3.45], ['Cúcuta', -72.5, 7.89], ['Medellín', -75.56, 6.24]],
    news: { any: ['co'], war: true }, ucdp: ['Colombia'], identified: true,
    links: [wiki('Colombian conflict')]
  },
  {
    id: 'kamerun', name: 'Konflikte in Kamerun', short: 'Kamerun', kind: 'civil', since: 2017,
    about: 'In den englischsprachigen Regionen im Westen kämpfen Separatisten für einen eigenen Staat namens Ambazonien. Im äußersten Norden greifen Boko Haram und der Islamische Staat an.',
    at: [10.8, 6], geo: ['120'], cities: [['Yaoundé', 11.52, 3.87], ['Douala', 9.7, 4.05], ['Bamenda', 10.15, 5.96], ['Maroua', 14.32, 10.59]],
    news: { any: ['cm'], war: true }, ucdp: ['Cameroon'],
    links: [wiki('Anglophone Crisis')]
  },
  {
    id: 'zar', name: 'Zentralafrikanische Republik', short: 'Zentralafrika', kind: 'civil', since: 2012,
    about: 'Rebellengruppen kämpfen seit 2012 gegen die Regierung, die von Ruanda und russischen Söldnern gestützt wird.',
    at: [20.9, 6.6], geo: ['140'], cities: [['Bangui', 18.56, 4.36], ['Bambari', 20.67, 5.77], ['Birao', 22.79, 10.28]],
    news: { any: ['cf'], war: true }, ucdp: ['Central African Republic'],
    links: [wiki('Central African Republic Civil War')]
  },
  {
    id: 'mosambik', name: 'Aufstand in Mosambik', short: 'Mosambik', kind: 'civil', since: 2017,
    about: 'In der Provinz Cabo Delgado im Norden greifen Kämpfer des Islamischen Staats seit 2017 Dörfer und Sicherheitskräfte an. Ruandische Truppen unterstützen die Armee.',
    at: [39.8, -12.3], geo: ['508'], box: [34.5, -16.5, 42, -9.5], cities: [['Pemba', 40.52, -12.97], ['Palma', 40.35, -10.78], ['Nampula', 39.27, -15.12]],
    news: { any: ['mz'], war: true }, ucdp: ['Mozambique'],
    links: [wiki('Insurgency in Cabo Delgado')]
  },
  {
    id: 'irak', name: 'Konflikt im Irak', short: 'Irak', kind: 'civil', since: 2003,
    about: 'Zellen des Islamischen Staats sind weiter aktiv. Im Krieg der USA und Israels gegen Iran wurde auch der Irak zum Schauplatz.',
    at: [43.7, 33.8], geo: ['368'], cities: [['Bagdad', 44.36, 33.31], ['Mossul', 43.13, 36.34], ['Erbil', 44.01, 36.19], ['Basra', 47.78, 30.51]],
    news: { any: ['iq'], war: true }, ucdp: ['Iraq'],
    links: [wiki('Iraqi conflict')]
  },
  {
    id: 'libyen', name: 'Konflikt in Libyen', short: 'Libyen', kind: 'civil', since: 2011,
    about: 'Seit dem Sturz Gaddafis 2011 ist das Land geteilt: eine international anerkannte Regierung in Tripolis, im Osten die Kräfte von General Haftar.',
    at: [17.5, 28.5], geo: ['434'], cities: [['Tripolis', 13.19, 32.89], ['Bengasi', 20.07, 32.12], ['Sebha', 14.43, 27.04]],
    news: { any: ['ly'], war: true }, ucdp: ['Libya'],
    links: [wiki('Libyan crisis')]
  }
];

export const knownById = (id: string) => KNOWN.find((k) => k.id === id);

// ---- Stories ----

const WAR_STEMS =
  'krieg|kämpf|gefecht|angriff|angegriffen|greift|greifen|luftschl|luftangr|rakete|drohne|miliz|rebell|armee|militär|soldat|truppen|offensive|waffen|feuerpause|front\\b|beschuss|beschoss|bomb|tote|getötet|terror|anschl[aä]g|geisel|blockade|invasion|besatz|einmarsch|explosion|vertrieb|' +
  'war\\b|wars\\b|warfare|fight|clash|attack|strike|airstrike|struck|missile|drone|militia|rebel|army|military|troops|soldier|ceasefire|cease-fire|truce|shelling|killed|insurg|jihad|dschihad|hostage|gunm[ae]n|siege|displaced|warship|navy';
const WAR = new RegExp(`(?:^|[^\\p{L}])(?:${WAR_STEMS})`, 'iu');
const inCompound = /(?<!handels|zoll|preis|rosen)krieg|(?:luft|raketen|drohnen|us|militär|terror)-?(?:angriff|schl[aä]g)/iu;

type Text = Pick<Article, 'title' | 'topline' | 'summary'>;
export const isWarText = (t: string) => WAR.test(t) || inCompound.test(t);

/** How a story is recognised. `words`: names of countries the gazetteer in geo.ts does not have. */
export interface NewsRule { any?: string[]; all?: string[]; war: boolean; words?: string[] }

const known = new WeakMap<object, { found: string[]; text: string; war: boolean }>();
function featuresOf(a: Text) {
  let f = known.get(a);
  if (!f) {
    const text = `${a.topline ?? ''} ${a.title} ${a.summary ?? ''}`;
    f = { found: countriesOf(a), text: text.toLowerCase(), war: isWarText(text) };
    known.set(a, f);
  }
  return f;
}

export function matchesNews(rule: NewsRule, a: Text): boolean {
  const { found, text, war } = featuresOf(a);
  if (rule.war && !war) return false;
  return (rule.any?.some((id) => found.includes(id)) ?? false)
    || (!!rule.all?.length && rule.all.every((id) => found.includes(id)))
    || (rule.words?.some((w) => text.includes(w.toLowerCase())) ?? false);
}

// ---- When a conflict is shown ----

export const DAY = 86400000;
/** Without news or events for five months a conflict leaves the map. */
export const KEEP_DAYS = 150;

export interface Activity {
  /** Deaths in the last KEEP_DAYS days (UCDP). */
  deaths: number;
  /** Last day on which several outlets reported on the fighting. */
  lastNews?: number;
}

/**
 * Large and current: at least 100 deaths in the last five months, or 25 in fighting between states (what UCDP
 * asks of an armed conflict in a year), or several outlets reporting on it in that time.
 */
export function isActive(kind: 'inter' | 'civil', x: Activity, now: number): boolean {
  if (x.lastNews && now - x.lastNews < KEEP_DAYS * DAY) return true;
  return x.deaths >= (kind === 'inter' ? 25 : 100);
}

/** News counts as a sign of a conflict only when several outlets carry it. */
export const isReported = (headlines: { s: string }[], min = 3, outlets = 2) => headlines.length >= min && new Set(headlines.map((h) => h.s)).size >= outlets;

// ---- New conflicts between states, from headlines ----

const STRIKE = new RegExp(
  '(?:^|[^\\p{L}])(?:' +
    'luftangriff|luftschl[aä]g|militärschl[aä]g|präzisionsschl[aä]g|raketenangriff|drohnenangriff|us-angriff|us-schl[aä]g|angriffe? auf|greif(?:t|en) .{2,60}? an\\b|bombardier|einmarsch|invasion|krieg (?:gegen|mit|zwischen)|grenzgefecht|gefechte|beschieß|' +
    'air ?strikes?|strikes? (?:on|against|in|near|inside)\\b|struck\\b|strikes (?!deal|a |an |new |trade|back)|missile (?:attack|strike)|drone (?:attack|strike)|bomb(?:ed|ing|ardment)|invade|attacks? on|attacked|(?<!trade )war (?:with|on|against|between)|border clash' +
    ')', 'iu');
const NOT_WAR = /zoll|zölle|tariff|trade|handels|fußball|soccer|football|world cup|\bwm\b|\bem\b|cyber|hacker|verbal|kritik|critici/i;

export interface Headline { s: string; t: string; d: number }

/**
 * Pairs of countries that several outlets report as fighting each other. Only headlines that name exactly
 * two countries and a word for an armed attack count; the country named first in most of them leads.
 */
export function newPairs(headlines: Headline[], min = 6, outlets = 4): { a: string; b: string; n: number; last: number }[] {
  const pairs = new Map<string, { list: Headline[]; first: Map<string, number> }>();
  for (const h of headlines) {
    if (!STRIKE.test(h.t) || NOT_WAR.test(h.t)) continue;
    const ids = countriesOf({ title: h.t }).filter((id) => id !== 'eu');
    if (ids.length !== 2) continue;
    const key = [...ids].sort().join('-');
    const p = pairs.get(key) ?? { list: [] as Headline[], first: new Map<string, number>() };
    p.list.push(h);
    const lead = mentionedAt(h.t, ids[0]) <= mentionedAt(h.t, ids[1]) ? ids[0] : ids[1];
    p.first.set(lead, (p.first.get(lead) ?? 0) + 1);
    pairs.set(key, p);
  }
  return [...pairs].filter(([, p]) => isReported(p.list, min, outlets)).map(([key, p]) => {
    const [x, y] = key.split('-');
    const [a, b] = (p.first.get(x) ?? 0) >= (p.first.get(y) ?? 0) ? [x, y] : [y, x];
    return { a, b, n: p.list.length, last: Math.max(...p.list.map((h) => h.d)) };
  });
}

/** Countries whose wars are already listed: a new pair with one of them is part of that war, not a new one. */
const COVERED = new Set(['ru', 'ua', 'il', 'ps', 'ir', 'lb', ...KNOWN.filter((k) => k.kind === 'civil' || k.id === 'kuba').flatMap((k) => k.news.any ?? [])]);
export const isCovered = (a: string, b: string) => COVERED.has(a) || COVERED.has(b) || KNOWN.some((k) => k.kind === 'inter' && [a, b].every((x) => (k.news.any ?? k.news.all ?? []).includes(x)));
