import type { Entry } from './cluster';
import { sourceById, type Region } from './sources.ts';
import type { Article } from './types';

/**
 * A small gazetteer: which countries a headline is about, found by German and English names
 * (word stems, so "ukrainisch" and "Ukrainian" both count). Used for the Top-News regions and the globe.
 */
export interface Country {
  id: string;
  name: string;
  lat: number;
  lon: number;
  region: Region;
  match: RegExp;
}

const c = (id: string, name: string, lat: number, lon: number, region: Region, stems: string): Country => ({
  id, name, lat, lon, region,
  match: new RegExp(`(?:^|[^\\p{L}])(?:${stems})`, 'iu')
});

export const COUNTRIES: Country[] = [
  c('de', 'Deutschland', 51.2, 10.4, 'de',
    'deutschland|germany|german|deutsche[nrs]?\\b|bundestag|bundesregierung|bundesrat\\b|bundeswehr|kanzler|berlin|münchen|munich|hamburg|köln|cologne|frankfurt|stuttgart|düsseldorf|dresden|leipzig|hannover|bremen|nrw\\b|nordrhein|bayern|bavaria|sachsen|saxony|thüringen|hessen|niedersachsen|brandenburg|baden-württemberg|rheinland|saarland|schleswig|mecklenburg|ampel|cdu\\b|csu\\b|spd\\b|afd\\b|fdp\\b|grünen|bsw\\b|deutsche bahn|lufthansa'),
  // Europe
  c('fr', 'Frankreich', 46.6, 2.4, 'eu', 'frankreich|france|französ|french|paris|macron'),
  c('gb', 'Großbritannien', 54, -2, 'eu', 'großbritannien|britain|british|britisch|england|english channel|london|scotland|schottland|wales|uk\\b|starmer|downing street'),
  c('ie', 'Irland', 53.3, -8, 'eu', 'irland|ireland|irish|irisch|dublin'),
  c('it', 'Italien', 42.8, 12.6, 'eu', 'italien|italy|italian|rom\\b|rome|mailand|milan|meloni|vatikan|vatican|papst|pope'),
  c('es', 'Spanien', 40.2, -3.6, 'eu', 'spanien|spain|spanish|spanisch|madrid|barcelona|katalon|catalan|mallorca'),
  c('pt', 'Portugal', 39.6, -8, 'eu', 'portugal|portugies|portuguese|lissabon|lisbon'),
  c('nl', 'Niederlande', 52.2, 5.5, 'eu', 'niederlande|netherlands|niederländ|dutch|holland|amsterdam|den haag|the hague'),
  c('be', 'Belgien', 50.6, 4.6, 'eu', 'belgien|belgium|belgian|brüssel|brussels'),
  c('lu', 'Luxemburg', 49.8, 6.1, 'eu', 'luxemburg|luxembourg'),
  c('ch', 'Schweiz', 46.8, 8.2, 'eu', 'schweiz|switzerland|swiss|zürich|zurich|genf|geneva|bern\\b'),
  c('at', 'Österreich', 47.6, 14.1, 'eu', 'österreich|austria|wien\\b|vienna'),
  c('pl', 'Polen', 52, 19.4, 'eu', 'polen|poland|polish|polnisch|warschau|warsaw|tusk'),
  c('cz', 'Tschechien', 49.8, 15.5, 'eu', 'tschech|czech|prag\\b|prague'),
  c('sk', 'Slowakei', 48.7, 19.7, 'eu', 'slowak|slovak'),
  c('hu', 'Ungarn', 47.2, 19.4, 'eu', 'ungarn|hungar|ungarisch|budapest|orbán|orban'),
  c('ro', 'Rumänien', 45.9, 25, 'eu', 'rumän|romania|bukarest|bucharest'),
  c('bg', 'Bulgarien', 42.7, 25.5, 'eu', 'bulgar'),
  c('gr', 'Griechenland', 39.1, 22, 'eu', 'griechenland|greece|griech|greek|athen'),
  c('hr', 'Kroatien', 45.1, 15.2, 'eu', 'kroatien|croatia|kroat|croat'),
  c('rs', 'Serbien', 44, 20.9, 'eu', 'serbien|serbia|serb|belgrad'),
  c('ba', 'Bosnien', 43.9, 17.7, 'eu', 'bosnien|bosnia|sarajevo'),
  c('xk', 'Kosovo', 42.6, 20.9, 'eu', 'kosovo'),
  c('si', 'Slowenien', 46.1, 14.9, 'eu', 'slowenien|slovenia'),
  c('dk', 'Dänemark', 56.2, 9.5, 'eu', 'dänemark|denmark|dänisch|danish|kopenhagen|copenhagen|grönland|greenland'),
  c('se', 'Schweden', 62, 15, 'eu', 'schweden|sweden|swedish|schwedisch|stockholm'),
  c('no', 'Norwegen', 61, 9, 'eu', 'norwegen|norway|norweg|oslo'),
  c('fi', 'Finnland', 64, 26, 'eu', 'finnland|finland|finnish|finnisch|helsinki'),
  c('ee', 'Estland', 58.6, 25, 'eu', 'estland|estonia'),
  c('lv', 'Lettland', 56.9, 24.6, 'eu', 'lettland|latvia'),
  c('lt', 'Litauen', 55.2, 23.9, 'eu', 'litauen|lithuania'),
  c('ua', 'Ukraine', 49, 31.4, 'eu', 'ukrain|kyjiw|kiew|kyiv|kiev|selenskyj|zelensky|charkiw|kharkiv|odessa|cherson|kherson|donbas|donezk|donetsk|krim\\b|crimea'),
  c('ru', 'Russland', 61.5, 90, 'eu', 'russland|russia|russisch|kreml|kremlin|moskau|moscow|putin'),
  c('by', 'Belarus', 53.7, 28, 'eu', 'belarus|weißrussland|lukaschenko|lukashenko|minsk'),
  c('md', 'Moldau', 47.4, 28.4, 'eu', 'moldau|moldova|moldawien'),
  c('ge', 'Georgien', 42.3, 43.4, 'eu', 'georgien|tiflis|tbilisi'),
  c('am', 'Armenien', 40.2, 44.8, 'eu', 'armeni|eriwan|jerewan|yerevan'),
  c('az', 'Aserbaidschan', 40.4, 47.8, 'eu', 'aserbaidschan|azerbaijan|baku\\b|bergkarabach|karabakh'),
  c('tr', 'Türkei', 39, 35.2, 'eu', 'türkei|turkey|türkiye|türkisch|turkish|erdoğan|erdogan|istanbul|ankara'),
  c('eu', 'EU', 50.8, 4.4, 'eu', 'eu\\b|eu-|europäische union|european union|von der leyen|europaparlament|european parliament|eu-kommission|european commission|nato'),
  // World
  c('us', 'USA', 39.8, -98.6, 'world', 'usa\\b|us-|u\\.s\\.|amerika|america|vereinigte staaten|united states|washington|weißes haus|white house|trump|kongress|congress|senat\\b|senate|new york|kalifornien|california|texas|florida|pentagon'),
  c('ca', 'Kanada', 56, -106, 'world', 'kanada|canada|canadian|kanadisch|ottawa|toronto'),
  c('mx', 'Mexiko', 23.6, -102.5, 'world', 'mexiko|mexico|mexican|mexikan'),
  c('br', 'Brasilien', -14.2, -51.9, 'world', 'brasilien|brazil|brasilian|lula'),
  c('ar', 'Argentinien', -38.4, -63.6, 'world', 'argentin|milei|buenos aires'),
  c('ve', 'Venezuela', 6.4, -66.6, 'world', 'venezuela|caracas|maduro'),
  c('co', 'Kolumbien', 4.6, -74.3, 'world', 'kolumbien|colombia|kolumbian|colombian|bogotá'),
  c('ec', 'Ecuador', -1.4, -78.4, 'world', 'ecuador|quito\\b'),
  c('cl', 'Chile', -35.7, -71.5, 'world', 'chile\\b|chilen'),
  c('pe', 'Peru', -9.2, -75, 'world', 'peru\\b|perua'),
  c('cu', 'Kuba', 21.5, -77.8, 'world', 'kuba|cuba|havanna|havana'),
  c('ht', 'Haiti', 19, -72.3, 'world', 'haiti'),
  c('il', 'Israel', 31.5, 34.9, 'world', 'israel|netanjahu|netanyahu|tel aviv|jerusalem'),
  c('ps', 'Gaza / Westjordanland', 31.7, 34.9, 'world', 'gaza|palästin|palestin|westjordanland|west bank|hamas'),
  c('lb', 'Libanon', 33.9, 35.9, 'world', 'libanon|lebanon|lebanes|libanes|beirut|hisbollah|hezbollah'),
  c('sy', 'Syrien', 34.8, 39, 'world', 'syrien|syria|syrisch|syrian|damaskus|damascus'),
  c('iq', 'Irak', 33.2, 43.7, 'world', 'irak|iraq|bagdad|baghdad'),
  c('ir', 'Iran', 32.4, 53.7, 'world', 'iran|teheran|tehran'),
  c('sa', 'Saudi-Arabien', 23.9, 45.1, 'world', 'saudi'),
  c('ye', 'Jemen', 15.6, 48.5, 'world', 'jemen|yemen|huthi|houthi|sanaa\\b'),
  c('ae', 'Emirate', 23.4, 53.8, 'world', 'emirate|emirates|dubai|abu dhabi'),
  c('qa', 'Katar', 25.4, 51.2, 'world', 'katar|qatar|doha'),
  c('jo', 'Jordanien', 30.6, 36.2, 'world', 'jordanien|jordan\\b'),
  c('eg', 'Ägypten', 26.8, 30.8, 'world', 'ägypten|egypt|ägypt|kairo|cairo'),
  c('ly', 'Libyen', 26.3, 17.2, 'world', 'libyen|libya'),
  c('tn', 'Tunesien', 33.9, 9.5, 'world', 'tunesien|tunisia'),
  c('dz', 'Algerien', 28, 1.7, 'world', 'algerien|algeria'),
  c('ma', 'Marokko', 31.8, -7.1, 'world', 'marokko|morocco'),
  c('sd', 'Sudan', 12.9, 30.2, 'world', '(?<!south[ -])sudan|khartum|khartoum|darfur|rsf\\b'),
  c('ss', 'Südsudan', 7.3, 30.3, 'world', 'südsudan|south[ -]sudan|juba\\b|salva kiir|machar\\b'),
  c('er', 'Eritrea', 15.3, 38.9, 'world', 'eritrea|asmara'),
  c('et', 'Äthiopien', 9.1, 40.5, 'world', 'äthiopien|ethiopia|äthiop'),
  c('so', 'Somalia', 5.2, 46.2, 'world', 'somalia'),
  c('ke', 'Kenia', -0.02, 37.9, 'world', 'kenia|kenya|nairobi'),
  c('ng', 'Nigeria', 9.1, 8.7, 'world', 'nigeria'),
  c('ml', 'Mali', 17.6, -4, 'world', 'mali\\b|malisch|malian\\b|bamako'),
  c('ne', 'Niger', 17.6, 8.1, 'world', 'niger\\b'),
  c('bf', 'Burkina Faso', 12.3, -1.6, 'world', 'burkina|ouagadougou'),
  c('td', 'Tschad', 15.4, 18.7, 'world', 'tschad|chad\\b|n.?djamena'),
  c('cm', 'Kamerun', 5.7, 12.7, 'world', 'kamerun|cameroon'),
  c('cf', 'Zentralafrikanische Republik', 6.6, 20.9, 'world', 'zentralafrikan|central african|bangui\\b'),
  c('rw', 'Ruanda', -1.9, 29.9, 'world', 'ruand|rwand|kigali'),
  c('ug', 'Uganda', 1.3, 32.3, 'world', 'uganda'),
  c('mz', 'Mosambik', -17.3, 35.5, 'world', 'mosambik|mozambi|cabo delgado'),
  c('cd', 'Kongo', -4, 21.8, 'world', 'kongo|congo|kinshasa|goma\\b'),
  c('za', 'Südafrika', -30.6, 22.9, 'world', 'südafrika|south africa|johannesburg|kapstadt|cape town'),
  c('cn', 'China', 35.9, 104.2, 'world', 'china|chines|peking|beijing|shanghai|xi jinping|hongkong|hong kong'),
  c('tw', 'Taiwan', 23.7, 121, 'world', 'taiwan|taipeh|taipei'),
  c('jp', 'Japan', 36.2, 138.3, 'world', 'japan|tokio|tokyo'),
  c('kr', 'Südkorea', 35.9, 127.8, 'world', 'südkorea|south korea|seoul'),
  c('kp', 'Nordkorea', 40.3, 127.5, 'world', 'nordkorea|north korea|pjöngjang|pyongyang|kim jong'),
  c('in', 'Indien', 20.6, 79, 'world', 'indien|india\\b|indian(?!apolis)|indisch|kaschmir|kashmir|modi\\b|neu-delhi|new delhi|mumbai'),
  c('pk', 'Pakistan', 30.4, 69.3, 'world', 'pakistan|islamabad'),
  c('af', 'Afghanistan', 33.9, 67.7, 'world', 'afghanistan|afghan|kabul|taliban'),
  c('bd', 'Bangladesch', 23.7, 90.4, 'world', 'bangladesch|bangladesh'),
  c('mm', 'Myanmar', 21.9, 95.9, 'world', 'myanmar|birma|burma'),
  c('th', 'Thailand', 15.9, 100.9, 'world', 'thailand|bangkok'),
  c('kh', 'Kambodscha', 12.6, 104.9, 'world', 'kambodscha|cambodia|phnom penh'),
  c('vn', 'Vietnam', 14.1, 108.3, 'world', 'vietnam'),
  c('ph', 'Philippinen', 12.9, 121.8, 'world', 'philippinen|philippines|manila'),
  c('id', 'Indonesien', -0.8, 113.9, 'world', 'indonesien|indonesia|jakarta|bali\\b'),
  c('au', 'Australien', -25.3, 133.8, 'world', 'australien|australia|sydney|melbourne'),
  c('nz', 'Neuseeland', -40.9, 174.9, 'world', 'neuseeland|new zealand')
];

export const countryById = (id: string) => COUNTRIES.find((x) => x.id === id);

/** "US" in capitals is the country; the stems ignore case and would also find the word "us". */
const spellUs = (t: string) => t.replace(/(?<![\p{L}\p{N}])US(?![\p{L}\p{N}])/gu, 'U.S.');

const textOf = (a: Pick<Article, 'title' | 'topline' | 'summary'>) => spellUs(`${a.topline ?? ''} ${a.title} ${a.summary ?? ''}`);

/** Countries an article mentions, in gazetteer order. */
export function countriesOf(a: Pick<Article, 'title' | 'topline' | 'summary'>): string[] {
  const t = textOf(a);
  return COUNTRIES.filter((x) => x.match.test(t)).map((x) => x.id);
}

/** Where in a headline a country is named first; far behind the end when it is not. */
export const mentionedAt = (title: string, id: string) => countryById(id)?.match.exec(spellUs(title))?.index ?? 999;

/** Where a story belongs: Germany, Europe or the rest of the world. */
export function regionOf(e: Entry): Region {
  const all = [e.lead, ...e.related];
  const found = new Set(all.flatMap(countriesOf));
  const foreign = [...found].filter((id) => id !== 'de').map((id) => countryById(id)!);
  // The Tagesschau files stories under "inland" (Germany) and "ausland" (abroad).
  const inland = all.some((a) => a.categories?.includes('inland'));
  if (inland || (found.has('de') && foreign.length === 0)) return 'de';
  if (foreign.some((x) => x.region === 'world')) return 'world';
  if (foreign.length) return 'eu';
  // Nothing recognised: go by the outlet, but German outlets' "ausland" stories are not German news.
  const ausland = all.some((a) => a.categories?.includes('ausland'));
  const region = sourceById(e.lead.sourceId)?.region ?? 'world';
  return region === 'de' && ausland ? 'world' : region;
}
