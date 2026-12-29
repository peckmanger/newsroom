import { useEffect, useMemo, useState } from 'preact/hooks';
import { ART } from './components/SportArt';
import { conceptOf, tokens } from './cluster';
import { isSport } from './filter';
import { countriesOf } from './geo';
import { sourceById } from './sources';
import { sportOf } from './sports';
import type { Article, Picture } from './types';

// Symbol pictures for stories without their own picture: freely licensed photos from Wikimedia
// Commons (scripts/fetch-symbols.mjs), per country and per topic, and the app's own drawings for
// sports. They are labelled as symbol pictures with author and licence, and left out where a wrong
// picture could mislead.

export interface Symbol { src: string; author: string; licence: string; licenceUrl?: string; page?: string; alt: string }
type Symbols = Record<string, Symbol>;

/** Stories where a generic picture would be tasteless or misleading: violence, crime, accidents, deaths. */
const SENSITIVE = new Set(['~tote', '~verletzte', '~explosion', '~anschlag', '~festnahme', '~unfall', '~geisel', '~erdbeben', '~uberschwemmung', '~sturm', '~feuer', '~angriff', '~drohne', '~rakete', '~polizei']);
const SENSITIVE_WORDS = /mord|tötet|getötet|leiche|vergewalt|missbrauch|messer|schüsse|erschossen|amok|absturz|stirbt|gestorben|kill|murder|shooting|stabb|abuse|rape|crash|dies\b|died|suicide|suizid|totschlag|opfer|victim|getöteter|verletzt|terror|entführ|kidnap|assault|übergriff/i;
/**
 * Topics with symbol pictures of their own, most specific first; the first one found in topline and
 * headline wins. Those marked `home` give way to the country if the story names a foreign one.
 * Those marked `german` show German places and count only for German outlets.
 */
const TOPICS: { id: string; re: RegExp; home?: boolean; german?: boolean }[] = [
  { id: 'papst', re: /\b(papst\w*|vatikan\w*|pope|vatican)\b/ },
  { id: 'kirche', re: /\b(\w*kirche\w*|bisch[oö]f\w*|church|bishop)\b/ },
  { id: 'weltraum', re: /\b(raumfahrt\w*|nasa|esa|weltall|weltraum\w*|asteroid\w*|astronaut\w*|mond|mondmission|spacex|space station|telescope|teleskop\w*|satellit\w*)\b/ },
  { id: 'ki', re: /\b(ki|ki-\w+|künstliche[rn]? intelligenz|ai|artificial intelligence|openai|chatgpt|rechenzentr\w*|data cent(er|re)s?|halbleiter\w*|chips?|chipmaker\w*|semiconductor\w*)\b/ },
  { id: 'handy', re: /\b(smartphones?|handys?|handyverbot|iphones?|social media|soziale[nr]? (medien|netzwerke?n?)|tiktok|instagram|whatsapp)\b/ },
  { id: 'cyber', re: /\b(cyber\w*|hacker\w*|software\w*|datenschutz\w*|datenleck|internet\w*|microsoft|google)\b/ },
  { id: 'bahn', re: /\b(bahn|deutsche bahn|bahn(chef|verkehr|streik|hof|strecke)\w*|züge|zugverkehr|regionalzug|s-bahn|railways?)\b/, home: true, german: true },
  { id: 'auto', re: /\b(autos?|auto(bauer|industrie|konzern|hersteller)\w*|e-autos?|elektroautos?|volkswagen|vw|bmw|mercedes|porsche|audi|opel|tesla|carmakers?|electric (cars?|vehicles?)|führerschein\w*)\b/ },
  { id: 'verkehr', re: /\b(autobahn\w*|tempolimit|stau(s)?|maut|tankstelle\w*|benzin\w*|diesel\w*|sprit\w*|spritpreise?)\b/, home: true, german: true },
  { id: 'luftfahrt', re: /\b(flughäfen|flughafen\w*|lufthansa|airlines?|airports?|flugverkehr|fluggesellschaft\w*|ryanair|boeing|airbus)\b/ },
  { id: 'schiff', re: /\b(häfen|hafen|containerschiff\w*|reederei\w*|frachter|shipping|zölle|zoll\w*|tariffs?|exporte?|außenhandel)\b/ },
  { id: '~energie', re: /\b(\w*kraftwerk\w*|energie\w*|strom(preis|netz|bedarf|kosten)?\w*|windkraft|windräder|solar\w*|photovoltaik|wärmepumpe\w*|heizung\w*|energy|power (grid|plants?)|electricity)\b/ },
  { id: '~klima', re: /\b(klima\w*|climate|gletscher\w*|erderwärmung|treibhausgas\w*|co2\w*|emissions?)\b/ },
  { id: '~borse', re: /\b(börse\w*|dax|aktien\w*|wall street|stock markets?|stocks)\b/ },
  { id: 'justiz', re: /\b(\w*gericht\w*|bgh|urteil\w*|klage\w*|klagt|verklagt|prozess\w*|justiz\w*|richter\w*|staatsanwalt\w*|court|judges?|ruling|lawsuits?|sues|trial)\b/, home: true },
  { id: 'gesundheit', re: /\b(krankenh[aä]us\w*|klinik\w*|krankenkasse\w*|ärzte\w*|ärztin\w*|arzt\w*|medikament\w*|medizin\w*|gesundheit\w*|patient\w*|hospitals?|nhs|doctors?|health)\b/, home: true },
  { id: 'impfung', re: /\b(impf\w*|vaccin\w*|grippe\w*|corona\w*|virus|viren|masern)\b/ },
  { id: 'pflege', re: /\b(pflege\w*|altenheim\w*)\b/, home: true },
  { id: 'schule', re: /\b(schul(e|en|er|jahr|pflicht|system)\w*|schüler\w*|lehrer\w*|lehrkr\w*|abitur\w*|pisa|kitas?|kitaplätze|schools?|teachers?|pupils)\b/, home: true },
  { id: 'uni', re: /\b(universität\w*|hochschul\w*|studierende\w*|studenten|bafög|universit(y|ies))\b/, home: true },
  { id: 'forschung', re: /\b(forsch(er|ung|ende)\w*|studie|wissenschaft\w*|nobelpreis\w*|scientists?|researchers?)\b/ },
  { id: 'wohnen', re: /\b(miet(e|en|er|preis|recht)\w*|wohnung\w*|wohnungsbau|immobilien\w*|bauen|baubranche|housing|mortgages?|rents?)\b/, home: true },
  { id: 'arbeit', re: /\b(streik\w*|warnstreik\w*|gewerkschaft\w*|tarif(e|verhandlung|streit|runde)\w*|arbeitslos\w*|arbeitsmarkt|mindestlohn\w*|stellenabbau|industrie\w*|stahl\w*)\b/, home: true },
  { id: 'geld', re: /\b(steuer(n|reform|zahler|senkung|erhöhung)?|haushalt\w*|bundeshaushalt|inflation\w*|zins\w*|ezb|schulden\w*|bürgergeld|rente\w*|rentner\w*|altersvorsorge|pensions?|preise|kosten|budget|taxe?s?|interest rates?|banken?|sparkasse\w*)\b/, home: true },
  { id: 'einkauf', re: /\b(supermarkt\w*|supermärkte|einzelhandel\w*|lebensmittel\w*|aldi|lidl|rewe|edeka|verbraucher\w*|supermarkets?|retailers?)\b/, home: true },
  { id: 'landwirtschaft', re: /\b(landwirt\w*|bauern\w*|ernte\w*|agrar\w*|farmers?|harvest)\b/, home: true },
  { id: 'natur', re: /\b(wald|wälder\w*|waldsterben|artenschutz|naturschutz\w*|artensterben|forests?|biodiversity|wildlife)\b/ },
  { id: 'wolf', re: /\b(wolf|wölfe\w*|wolves)\b/ },
  { id: 'bundeswehr', re: /\b(bundeswehr\w*|wehrpflicht\w*|wehrdienst\w*|musterung)\b/, home: true, german: true },
  { id: 'film', re: /\b(film\w*|kino\w*|oscars?|berlinale|netflix|movies?|cinema|box office)\b/ },
  { id: 'musik', re: /\b(konzert\w*|musik\w*|sänger\w*|album|songs?|orchester|oper\w*|singer|concerts?|music)\b/ },
  { id: 'buch', re: /\b(bücher|buch|buchmesse|roman|literatur\w*|autorin|novels?|books?|bookshops?)\b/ },
  { id: 'museum', re: /\b(museum\w*|museen|ausstellung\w*|gemälde|galerie|museums?|exhibition|paintings?)\b/ },
  { id: 'theater', re: /\b(theater\w*|schauspielhaus|theatre)\b/ },
  { id: 'eu', re: /\b(eu|eu-\w+|brüssel\w*|europaparlament|europäische\w* union|european (union|commission))\b/ },
  { id: 'uno', re: /\b(uno|un|un-\w+|vereinte\w* nationen|united nations)\b/ },
  { id: 'nato', re: /\b(nato|nato-\w+)\b/ },
  { id: 'bundestag', re: /\b((bundestags|landtags|kommunal|bürgermeister)?wahl(en|kampf|recht|abend|umfrage\w*)?|bundestag\w*|bundesregierung|bundesrat|koalition\w*|kanzler\w*|bundeskanzler\w*|\w*minister(in|ien|ium)?|merz|klingbeil|söder|spd\S*|cdu\S*|csu\S*|unionsfraktion|fdp|grünen?|linkspartei|linken-\w+|afd\S*|bsw|bundespräsident\w*|steinmeier|gesetz\w*)\b/, home: true, german: true }
];

/** Which symbol picture fits a story, if any: a topic it is clearly about, else the one foreign country it names. */
export function symbolKey(a: Article): string | undefined {
  const text = `${a.topline ?? ''} ${a.title}`;
  const concepts = [...tokens(text)].map((w) => conceptOf(w) ?? w);
  if (concepts.some((c) => SENSITIVE.has(c)) || SENSITIVE_WORDS.test(`${text} ${a.summary ?? ''}`)) return undefined;
  if (isSport(a)) {
    const sport = sportOf(a) ?? (CLUBS.test(text) ? 'football' : null);
    if (sport === 'jumping') return 'skispringen';
    return sport ? `sport:${sport}` : undefined;
  }
  const foreign = countriesOf({ ...a, summary: undefined }).filter((c) => c !== 'de' && c !== 'eu');
  // \b and \w only know a to z, so umlauts are spelled out for matching, in the patterns too.
  const plain = letters(text.toLowerCase());
  const german = a.sourceId !== 'nzz' && sourceById(a.sourceId)?.lang === 'de';
  const topic = MATCHERS.find((t) => t.re.test(plain) && !(t.home && foreign.length) && !(t.german && !german));
  return topic?.id ?? (foreign.length === 1 ? foreign[0] : undefined);
}
/** Football news often names only the club or the competition. */
const CLUBS = /\b(BVB|Schalke|Leverkusen|Leipzig|Dortmund|HSV|VfB|Werder|Union Berlin|Hertha|Nagelsmann|Nationalelf|UEFA|FIFA|Premier[- ]League|Serie A|La Liga|DFB\S*)\b/;
const letters = (t: string) => t.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[éè]/g, 'e');
export const TOPIC_IDS = [...TOPICS.map((t) => t.id), 'skispringen'];
const MATCHERS = TOPICS.map((t) => ({ ...t, re: new RegExp(letters(t.re.source.replace('[oö]', '(o|ö)').replace('[aä]', '(a|ä)'))) }));

/** A topic can have several pictures ("ki", "ki-2", …); each story keeps the one its id picks. */
export function pickSymbol(symbols: Symbols, key: string, id: string): Symbol | undefined {
  const own = Object.keys(symbols).filter((k) => k === key || (k.startsWith(`${key}-`) && /^\d+$/.test(k.slice(key.length + 1)))).sort();
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return symbols[own[h % own.length]];
}

let cache: Promise<Symbols | null> | null = null;
const load = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/symbols.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

/** The story's own picture, or a symbol picture, as something a card or the reader can show. */
export function usePicture(a: Article): Picture | undefined {
  const [symbols, setSymbols] = useState<Symbols | null>(null);
  const key = useMemo(() => (a.image ? undefined : symbolKey(a)), [a]);
  const sport = key?.startsWith('sport:') ? ART[key.slice(6) as keyof typeof ART] : undefined;
  useEffect(() => { if (key && !sport) load().then(setSymbols); }, [key]);
  if (a.image) return a.image;
  if (sport) return { src: sport.src, alt: '', credit: 'Symbolbild: eigene Zeichnung', symbol: true };
  const s = key && symbols ? pickSymbol(symbols, key, a.id) : undefined;
  if (!s) return undefined;
  return { src: `${import.meta.env.BASE_URL}feeds/${s.src}`, alt: s.alt, credit: `Symbolbild: ${s.author}, ${s.licence}, Wikimedia Commons`, link: s.page ?? s.licenceUrl, licence: s.licence, licenceUrl: s.licenceUrl, symbol: true };
}
