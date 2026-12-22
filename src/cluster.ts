import { countriesOf } from './geo';
import { sourceById } from './sources';
import type { Article } from './types';

export interface Entry {
  lead: Article;
  /** The same story from other outlets. */
  related: Article[];
}

const STOP = new Set(
  ('der die das und oder aber nicht mit von für auf aus bei nach über unter gegen eine einer einen eines dem den des ist sind wird werden hat haben nach wie was wer neue neuer neues mehr ' +
    'the and for with from that this into over after about what when have has will were been their they more news says said ' +
    'les des une pour dans avec sur est sont aux par plus')
    .split(' ')
);

export function tokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9äöüß ]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
  );
}

export function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  a.forEach((w) => b.has(w) && shared++);
  return shared / Math.min(a.size, b.size);
}

/**
 * A small German-English news vocabulary. Words on one line mean the same thing; each line becomes
 * one shared concept, so "Waffenruhe" and "ceasefire" match. Written without umlauts (as tokens()
 * normalises them). German compounds match by their beginning ("waffenstillstands…").
 */
const LEXICON = `
waffenruhe waffenstillstand feuerpause ceasefire truce
krieg war wars
frieden friedens peace
verhandlung verhandlungen gesprache gesprach talks negotiations negotiation
angriff angriffe attack attacks strike strikes
drohne drohnen drone drones
rakete raketen missile missiles rocket rockets
tote toten getotet tot dead killed deaths death
verletzte verletzt injured wounded
explosion explosionen blast explosion
anschlag attentat terror terrorist terrorism
wahl wahlen election elections vote voting
wahlsieg sieg gewinnt win wins victory
niederlage verliert loses defeat
prasident prasidentin president
kanzler kanzlerin chancellor
regierung government
minister ministerin
parlament parliament
gesetz law bill
haushalt budget
steuer steuern tax taxes
zoll zolle tariff tariffs
sanktion sanktionen sanctions
gipfel summit
treffen meeting meets
abkommen vereinbarung deal agreement accord
einigung einigen einigt agree agrees agreed
rucktritt rucktritte zurucktreten resigns resignation
festnahme festgenommen verhaftet arrested arrest
gericht court
urteil verdict ruling
klage lawsuit sues
prozess trial
polizei police
armee militar military army
soldaten soldier soldiers troops
fluchtlinge gefluchtete refugees migrants migranten migration
grenze border
erdbeben earthquake
uberschwemmung hochwasser flut flood floods flooding
sturm storm hurricane
feuer brand waldbrand wildfire fire fires
hitze hitzewelle heatwave
klima climate
streik strike strikes
inflation
zinsen zins interest
wirtschaft economy economic
borse aktien stocks markets
unfall crash accident
flugzeug plane aircraft
geisel geiseln hostage hostages
waffen weapons arms
hilfe aid
atom nuklear nuclear
energie energy
papst pope
konig king
abschiebung abschiebungen deportation deportations
proteste protest protests demonstranten protesters
umfrage poll polls
nato
selenskyj selensky zelensky zelenskyy
putin
trump
kiew kyiv kiev
moskau moscow
peking beijing
washington
brussel brussels
`;

const CONCEPT = new Map<string, string>();
const STEMS: [string, string][] = [];
for (const line of LEXICON.trim().split('\n')) {
  const words = line.trim().split(/\s+/);
  for (const w of words) {
    CONCEPT.set(w, `~${words[0]}`);
    if (w.length >= 5) STEMS.push([w, `~${words[0]}`]);
  }
}

/** Shared concept for a word, if the vocabulary knows it (also as the start of a compound). */
export function conceptOf(word: string): string | undefined {
  return CONCEPT.get(word) ?? STEMS.find(([stem]) => word.startsWith(stem) && word.length - stem.length <= 8)?.[1];
}

/** Language-independent features of a headline: concepts, words not in the vocabulary (names), countries. */
export function features(a: Article): Set<string> {
  const out = new Set<string>();
  for (const w of tokens(a.title)) out.add(conceptOf(w) ?? w);
  for (const id of countriesOf({ ...a, summary: undefined })) out.add(`@${id}`);
  return out;
}

const langOf = (a: Article) => sourceById(a.sourceId)?.lang ?? 'de';

const WINDOW = 18 * 60 * 60 * 1000;

/**
 * Groups headlines about the same story from different outlets, across German and English: words
 * are compared directly within one language, and through shared concepts, names and countries
 * across languages. Input must be sorted newest first.
 */
export function clusterArticles(articles: Article[], threshold = 0.5): Entry[] {
  type Group = Entry & { t: Set<string>; f: Set<string>; lang: string; sources: Set<string> };
  const entries: Group[] = [];
  const matches = (e: Group, a: Article, t: Set<string>, f: Set<string>) => {
    if (e.sources.has(a.sourceId) || Math.abs(e.lead.date - a.date) >= WINDOW) return false;
    if (similarity(e.t, t) >= threshold || similarity(e.f, f) >= threshold + 0.1) return t.size >= 2;
    // Across languages headlines share fewer words, so ask for three shared features instead.
    if (e.lang !== langOf(a)) {
      let shared = 0;
      f.forEach((x) => e.f.has(x) && shared++);
      return shared >= 3 && similarity(e.f, f) >= 0.45;
    }
    return false;
  };
  for (const a of articles) {
    const t = tokens(a.title);
    const f = features(a);
    const match = entries.find((e) => matches(e, a, t, f));
    if (match) {
      match.related.push(a);
      match.sources.add(a.sourceId);
    } else {
      entries.push({ lead: a, related: [], t, f, lang: langOf(a), sources: new Set([a.sourceId]) });
    }
  }
  return entries.map(({ lead, related }) => ({ lead, related }));
}
