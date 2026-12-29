import { useEffect, useMemo, useState } from 'preact/hooks';
import { ART } from './components/SportArt';
import { conceptOf, tokens } from './cluster';
import { isSport } from './filter';
import { countriesOf } from './geo';
import { sourceById } from './sources';
import { sportOf } from './sports';
import type { Article, Picture } from './types';

// Pictures for stories without their own: freely licensed photos from Wikimedia Commons
// (scripts/fetch-symbols.mjs) of a person, institution or thing the headline names, and the app's
// own drawings for sports. Anything less specific gets no picture. The article page names author
// and licence. Left out where a wrong picture could mislead.

export interface Symbol { src: string; author: string; licence: string; licenceUrl?: string; page?: string; alt: string }
type Symbols = Record<string, Symbol>;

/** Stories where a generic picture would be tasteless or misleading: violence, crime, accidents, deaths. */
const SENSITIVE = new Set(['~tote', '~verletzte', '~explosion', '~anschlag', '~festnahme', '~unfall', '~geisel', '~erdbeben', '~uberschwemmung', '~sturm', '~feuer', '~angriff', '~drohne', '~rakete', '~polizei']);
const SENSITIVE_WORDS = /mord|tötet|getötet|leiche|vergewalt|missbrauch|messer|schüsse|erschossen|amok|absturz|stirbt|gestorben|kill|murder|shooting|stabb|abuse|rape|crash|dies\b|died|suicide|suizid|totschlag|opfer|victim|getöteter|verletzt|terror|entführ|kidnap|assault|übergriff/i;
/**
 * People whose portrait is shown when the headline names them. The patterns see the headline with
 * its capitals but without accents ("Söder" is "Soder"); where a surname alone is ambiguous, the
 * pattern asks for more. With several people, the one named first wins.
 */
const PEOPLE: Record<string, RegExp> = {
  merz: /Merz/,
  klingbeil: /Klingbeil/,
  soeder: /Soder|Soeder/,
  steinmeier: /Steinmeier/,
  pistorius: /(?<!Oscar )Pistorius/,
  wadephul: /Wadephul/,
  dobrindt: /Dobrindt/,
  'baerbel-bas': /Barbel Bas/,
  reiche: /Katherina Reiche|(?:Wirtschafts|Energie)ministerin Reiche/,
  spahn: /Spahn/,
  weidel: /Weidel/,
  chrupalla: /Chrupalla/,
  scholz: /Scholz/,
  merkel: /Merkel/,
  habeck: /Habeck/,
  baerbock: /Baerbock/,
  kloeckner: /Klockner/,
  reichinnek: /Reichinnek/,
  wagenknecht: /Wagenknecht/,
  wuest: /Wust/,
  prien: /Karin Prien|ministerin Prien/,
  warken: /Warken/,
  hubig: /Hubig/,
  linnemann: /Linnemann/,
  lauterbach: /Lauterbach/,
  hoecke: /Hocke/,
  oezdemir: /Ozdemir/,
  kretschmann: /Kretschmann/,
  trump: /(?<!Melania |Eric |Barron |Ivanka |Lara |Mary )Trump(?! (?:Jr|Tower|junior))/,
  vance: /Vance/,
  rubio: /Rubio/,
  hegseth: /Hegseth/,
  biden: /(?<!Hunter |Jill )Biden/,
  harris: /Kamala Harris/,
  obama: /(?<!Michelle )Obama/,
  musk: /Musk/,
  zuckerberg: /Zuckerberg/,
  altman: /Sam Altman/,
  newsom: /Newsom/,
  mamdani: /Mamdani/,
  kennedy: /RFK Jr|Robert F\. Kennedy|Kennedy Jr/,
  powell: /Jerome Powell|Fed-Chef Powell/,
  selenskyj: /Selenskyj|Zelensky\w*|Selenski/,
  putin: /Putin/,
  lawrow: /Lawrow|Lavrov/,
  lukaschenko: /Lukaschenko|Lukashenko/,
  macron: /(?<!Brigitte )Macron/,
  'le-pen': /(?<!Jean-Marie )Le Pen/,
  bardella: /Bardella/,
  starmer: /Starmer/,
  burnham: /Burnham/,
  farage: /Farage/,
  badenoch: /Badenoch/,
  charles: /(?:King|Konig) Charles/,
  meloni: /Meloni/,
  sanchez: /Pedro Sanchez/,
  tusk: /Tusk/,
  nawrocki: /Nawrocki/,
  orban: /Orban/,
  magyar: /Peter Magyar|Magyar/,
  fico: /Fico/,
  vucic: /Vucic/,
  erdogan: /Erdogan/,
  imamoglu: /Imamoglu/,
  netanjahu: /(?<!Sara |Yair )(?:Netanjahu|Netanyahu)/,
  xi: /Xi/,
  modi: /Modi/,
  kim: /Kim Jong[- ][Uu]n/,
  takaichi: /Takaichi/,
  lee: /Lee Jae[- ][Mm]yung/,
  carney: /Carney/,
  lula: /Lula/,
  milei: /Milei/,
  maduro: /Maduro/,
  machado: /Maria Corina Machado/,
  sheinbaum: /Sheinbaum/,
  'von-der-leyen': /[Vv]on der Leyen/,
  kallas: /Kallas/,
  lagarde: /Lagarde/,
  metsola: /Metsola/,
  rutte: /Rutte/,
  papst: /(?:Papst|Pope)(?! (?:Franz|Franc|Bened|Joh|John|Pius|Paul))/,
  scharaa: /al-(?:Scharaa|Sharaa|Schara)/,
  'bin-salman': /[Bb]in Salman/,
  ramaphosa: /Ramaphosa/,
  albanese: /(?<!Francesca )Albanese/,
  wilders: /Wilders/,
  jetten: /Jetten/,
  frederiksen: /Frederiksen/,
  stubb: /Stubb/,
  stocker: /Christian Stocker|Kanzler Stocker/,
  kickl: /Kickl/,
  thunberg: /Thunberg/,
  swift: /Taylor Swift/
};
/**
 * Named institutions, places and things, most specific first; whole words in topline and headline.
 * General topics (rent, the economy, health) have no entry on purpose: no picture is better than a
 * vague one. `home`: not if the story names a foreign country. `german`: only for German outlets.
 */
const THINGS: { id: string; re: RegExp; home?: boolean; german?: boolean }[] = [
  { id: 'bundestag', re: /bundestag\w*|reichstag\w*/ },
  { id: 'kanzleramt', re: /bundesregierung|kanzleramt\w*|bundeskanzler\w*/, home: true, german: true },
  { id: 'bundesrat', re: /bundesrat/, home: true, german: true },
  { id: 'bellevue', re: /bundespräsident\w*|schloss bellevue/, home: true, german: true },
  { id: 'verfassungsgericht', re: /bundesverfassungsgericht\w*|verfassungsgericht|verfassungsrichter\w*/, home: true, german: true },
  { id: 'bgh', re: /bgh|bundesgerichtshof/ },
  { id: 'eugh', re: /eugh|europäische[rn]? gerichtshof|european court of justice/ },
  { id: 'icc', re: /istgh|internationale[rn]? strafgerichtshof|international criminal court/ },
  { id: 'ezb', re: /ezb(-\w+)?|europäische zentralbank|ecb|european central bank/ },
  { id: 'bundesbank', re: /bundesbank\w*/ },
  { id: 'fed', re: /the fed|us-notenbank|federal reserve|fed-\w+/ },
  { id: 'bank-of-england', re: /bank of england/ },
  { id: 'weisses-haus', re: /weiße[sn]? haus(es)?|white house/ },
  { id: 'supreme-court', re: /us supreme court|us-supreme-court|oberstes us-gericht/ },
  { id: 'us', re: /us-kongress\w*|us-senat\w*|us-repräsentantenhaus|us congress|us senate|us-kapitol|us capitol/ },
  { id: 'pentagon', re: /pentagon\w*/ },
  { id: 'ru', re: /kreml\w*/ },
  { id: 'downing-street', re: /downing street/ },
  { id: 'gb', re: /house of commons|house of lords|britische[sn]? unterhaus(es)?|westminster/ },
  { id: 'elysee', re: /élysée|elysee|élysée-palast/ },
  { id: 'buckingham', re: /buckingham[- ]palace|buckingham-palast/ },
  { id: 'il', re: /knesset/ },
  { id: 'vatikan', re: /vatikan\w*|vatican|petersdom/ },
  { id: 'europaparlament', re: /europaparlament\w*|eu-parlament\w*|european parliament|europawahl\w*/ },
  { id: 'uno', re: /uno|un|un-\w+|uno-\w+|vereinte\w* nationen|united nations/ },
  { id: 'nato', re: /nato|nato-\w+/ },
  { id: 'bahn', re: /deutsche[nr]? bahn|bahn(chef|streik|verkehr)\w*|ice-(z[uü]g|strecke)\w*/, home: true, german: true },
  { id: 'stuttgart-hbf', re: /stuttgart 21/ },
  { id: 'volkswagen', re: /volkswagen|vw|vw-\w+/ },
  { id: 'bmw', re: /bmw|bmw-\w+/ },
  { id: 'tesla', re: /tesla|tesla-\w+|teslas/ },
  { id: 'airbus', re: /airbus|airbus-\w+/ },
  { id: 'boeing', re: /boeing|boeing-\w+/ },
  { id: 'lufthansa', re: /lufthansa|lufthansa-\w+/ },
  { id: 'ber', re: /flughafen ber|ber|hauptstadtflughafen/ },
  { id: 'google', re: /google|google-\w+/ },
  { id: 'apple', re: /apple|apple-\w+/ },
  { id: 'microsoft', re: /microsoft|microsoft-\w+/ },
  { id: 'nvidia', re: /nvidia|nvidia-\w+/ },
  { id: 'dax', re: /dax|frankfurter börse/ },
  { id: 'wall-street', re: /wall street|new york stock exchange/ },
  { id: 'iss', re: /iss|raumstation|space station/ },
  { id: 'webb', re: /james[- ]webb\S*|webb telescope|webb-teleskop/ },
  { id: 'starship', re: /starship/ },
  { id: 'spacex', re: /spacex|spacex-\w+|falcon 9/ },
  { id: 'mond', re: /mond|vollmond|mondfinsternis|mondlandung\w*|mondmission\w*|the moon|moon landing|lunar/ },
  { id: 'wolf', re: /wölfe\w*|wolfs(rudel|abschuss|jagd|risse?)\w*|wolves/ },
  { id: 'braunbaer', re: /braunbär\w*|brown bears?/ },
  { id: 'leopard', re: /leopard[- ]2\w*|leopard-panzer\w*|kampfpanzer\w*/ },
  { id: 'taurus', re: /taurus|taurus-\w+/ },
  { id: 'patriot', re: /patriot-\w+|patriots/ },
  { id: 'eurofighter', re: /eurofighter\w*/ },
  { id: 'f35', re: /f-35\S*/ },
  { id: 'hamburger-hafen', re: /hamburger hafen|port of hamburg/ },
  { id: 'koelner-dom', re: /kölner dom|cologne cathedral/ },
  { id: 'notre-dame', re: /notre[- ]dame/ },
  { id: 'eiffelturm', re: /eiffelturm|eiffel tower/ },
  { id: 'louvre', re: /louvre/ },
  { id: 'brandenburger-tor', re: /brandenburger tor|brandenburg gate/ },
  { id: 'elbphilharmonie', re: /elbphilharmonie|elphi/ },
  { id: 'semperoper', re: /semperoper/ },
  { id: 'museumsinsel', re: /museumsinsel|pergamonmuseum/ },
  { id: 'oktoberfest', re: /oktoberfest|wiesn/ },
  { id: 'buchmesse', re: /frankfurter buchmesse|frankfurt book fair/ },
  { id: 'eu', re: /eu|eu-\w+|brüssel|brussels|europäische[rn]? (union|kommission)|european (union|commission)/ }
];
/** A country gets the seat of its parliament or government, and only for stories about its politics. */
const POLITICS = /\b(\w*wahl(en|kampf|sieg|ergebnis\w*)?|\w*regierung\w*|\w*parlament\w*|\w*praesident(in|en)?|\w*premier\w*|\w*minister\w*|abgeordnete\w*|kabinett\w*|koalition\w*|opposition\w*|senat|elections?|governments?|parliament\w*|presidents?|presidential|prime minister|ministers?|lawmakers?|mps?|senate|coalition)\b/;

/** What a story without its own picture shows, if anything: a person, institution or thing its headline names. */
export function symbolKey(a: Article): string | undefined {
  const text = `${a.topline ?? ''} ${a.title}`;
  // Brandenburg is no fire, though it starts like one.
  const concepts = [...tokens(text)].filter((w) => !w.startsWith('brandenburg')).map((w) => conceptOf(w) ?? w);
  if (SENSITIVE_WORDS.test(`${text} ${a.summary ?? ''}`) || concepts.some((c) => SENSITIVE.has(c) && !MILITARY.has(c))) return undefined;
  if (isSport(a)) {
    const sport = sportOf(a) ?? (CLUBS.test(text) ? 'football' : null);
    if (sport === 'jumping') return /bergisel|innsbruck/i.test(text) ? 'bergisel' : undefined;
    return sport ? `sport:${sport}` : undefined;
  }
  const person = personIn(text);
  if (person) return `p-${person}`;
  if (concepts.some((c) => SENSITIVE.has(c))) return undefined;
  const foreign = countriesOf({ ...a, summary: undefined }).filter((c) => c !== 'de' && c !== 'eu');
  // \b and \w only know a to z, so umlauts are spelled out for matching, in the patterns too.
  const plain = letters(text.toLowerCase());
  const german = a.sourceId !== 'nzz' && sourceById(a.sourceId)?.lang === 'de';
  const thing = MATCHERS.find((t) => t.re.test(plain) && !(t.home && foreign.length) && !(t.german && !german));
  return thing?.id ?? (foreign.length === 1 && POLITICS.test(plain) ? foreign[0] : undefined);
}
/** Talk of attacks and weapons rules out a building, but not the portrait of the person who talks. */
const MILITARY = new Set(['~angriff', '~drohne', '~rakete']);

function personIn(text: string): string | undefined {
  const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let best: string | undefined, at = Infinity;
  for (const [id, re] of NAMES) {
    const i = re.exec(t)?.index ?? Infinity;
    if (i < at) [best, at] = [id, i];
  }
  return best;
}
const NAMES = Object.entries(PEOPLE).map(([id, re]) => [id, new RegExp(`(?<![A-Za-z])(?:${re.source})s?(?![A-Za-z])`)] as const);

/** Football news often names only the club or the competition. */
const CLUBS = /\b(BVB|Schalke|Leverkusen|Leipzig|Dortmund|HSV|VfB|Werder|Union Berlin|Hertha|Nagelsmann|Nationalelf|UEFA|FIFA|Premier[- ]League|Serie A|La Liga|DFB\S*)\b/;
const letters = (t: string) => t.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[éè]/g, 'e');
/** Every key the matching can ask for; the catalogue must have an article for each. */
export const SYMBOL_IDS = [...Object.keys(PEOPLE).map((id) => `p-${id}`), ...THINGS.map((t) => t.id), 'bergisel'];
const MATCHERS = THINGS.map((t) => ({ ...t, re: new RegExp(`(?<![a-z0-9-])(?:${letters(t.re.source).replace('[uue]', '(u|ue)')})(?![a-z0-9])`) }));

let cache: Promise<Symbols | null> | null = null;
const load = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/symbols.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

/** The story's own picture, or a symbol picture, as something a card or the reader can show. */
export function usePicture(a: Article): Picture | undefined {
  const [symbols, setSymbols] = useState<Symbols | null>(null);
  const key = useMemo(() => (a.image ? undefined : symbolKey(a)), [a]);
  const sport = key?.startsWith('sport:') ? ART[key.slice(6) as keyof typeof ART] : undefined;
  useEffect(() => { if (key && !sport) load().then(setSymbols); }, [key]);
  if (a.image) return a.image;
  if (sport) return { src: sport.src, alt: '', credit: 'eigene Zeichnung', symbol: 'Symbolbild' };
  const s = key ? symbols?.[key] : undefined;
  if (!s) return undefined;
  return { src: `${import.meta.env.BASE_URL}feeds/${s.src}`, alt: s.alt, credit: `${s.author}, ${s.licence}, Wikimedia Commons`, link: s.page ?? s.licenceUrl, licence: s.licence, licenceUrl: s.licenceUrl, symbol: key!.startsWith('p-') ? 'Archivbild' : 'Symbolbild' };
}
