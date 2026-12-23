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

interface Item { a: Article; t: Set<string>; f: Set<string>; lang: string }

/** Share of a group's articles an article must match, so one loose link does not chain unrelated stories. */
const SHARE = 1 / 3;

function sameStory(x: Item, y: Item, threshold: number): boolean {
  if (Math.min(x.t.size, y.t.size) < 2 || Math.abs(x.a.date - y.a.date) >= WINDOW) return false;
  let words = 0;
  x.t.forEach((w) => y.t.has(w) && words++);
  let shared = 0;
  x.f.forEach((w) => y.f.has(w) && shared++);
  const byWords = words / Math.min(x.t.size, y.t.size);
  const byFeatures = shared / Math.min(x.f.size, y.f.size);
  // One outlet often runs several pieces on one topic, so its own headlines must be closer.
  if (x.a.sourceId === y.a.sourceId) return words >= 3 && byWords >= threshold + 0.1;
  if (byWords >= threshold || byFeatures >= threshold + 0.1) return true;
  // Across languages headlines share fewer words, so ask for three shared features instead.
  return x.lang !== y.lang && shared >= 3 && byFeatures >= 0.45;
}

/**
 * Groups headlines about the same story, across outlets and across German and English: words are
 * compared directly within one language, and through shared concepts, names and countries across
 * languages. Every article ends up in exactly one entry. Groups that turn out to tell the same
 * story are merged, so a story does not show up once as a group and again on its own.
 * Input must be sorted newest first; the newest article leads its group.
 */
export function clusterArticles(articles: Article[], threshold = 0.5): Entry[] {
  const items: Item[] = articles.map((a) => ({ a, t: tokens(a.title), f: features(a), lang: langOf(a) }));

  // Compare only headlines that share a word or feature.
  const links = items.map(() => new Set<number>());
  const index = new Map<string, number[]>();
  items.forEach((x, i) => {
    const near = new Set<number>();
    for (const w of new Set([...x.t, ...x.f])) {
      const list = index.get(w);
      if (list) {
        list.forEach((j) => near.add(j));
        list.push(i);
      } else index.set(w, [i]);
    }
    for (const j of near) {
      if (sameStory(items[j], x, threshold)) {
        links[i].add(j);
        links[j].add(i);
      }
    }
  });

  const share = (g: number[], h: number[]) => {
    let n = 0;
    for (const i of g) for (const j of h) if (links[i].has(j)) n++;
    return n / (g.length * h.length);
  };
  const near = (g: number[], h: number[]) => Math.abs(items[g[0]].a.date - items[h[0]].a.date) < WINDOW;

  let groups: number[][] = [];
  items.forEach((_, i) => {
    const match = links[i].size ? groups.find((g) => near(g, [i]) && (links[i].has(g[0]) || share(g, [i]) >= SHARE)) : undefined;
    if (match) match.push(i);
    else groups.push([i]);
  });

  // An article can link two groups that started apart: merge them until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    const groupOf = new Map<number, number[]>();
    groups.forEach((g) => g.forEach((i) => groupOf.set(i, g)));
    for (const g of groups) {
      if (!g.length) continue;
      const linked = new Set(g.flatMap((i) => [...links[i]].map((j) => groupOf.get(j)!)));
      for (const h of linked) {
        if (h === g || !h.length || !near(g, h) || share(g, h) < SHARE) continue;
        const [into, from] = g[0] < h[0] ? [g, h] : [h, g];
        for (const i of from) groupOf.set(i, into);
        into.push(...from);
        into.sort((x, y) => x - y);
        from.length = 0;
        changed = true;
        if (from === g) break;
      }
    }
    groups = groups.filter((g) => g.length);
  }
  return groups.map(([lead, ...rest]) => ({ lead: items[lead].a, related: byOutlet(items[lead].a, rest.map((i) => items[i].a)) }));
}

/** Other outlets' versions first (one each), then further articles of outlets already named. */
function byOutlet(lead: Article, related: Article[]): Article[] {
  const seen = new Set([lead.sourceId]);
  const first: Article[] = [];
  const more: Article[] = [];
  for (const a of related) {
    (seen.has(a.sourceId) ? more : first).push(a);
    seen.add(a.sourceId);
  }
  return [...first, ...more];
}

/** How many different outlets report the story. */
export const outletCount = (e: Entry): number => new Set([e.lead, ...e.related].map((a) => a.sourceId)).size;

export const articlesOf = (e: Entry): Article[] => [e.lead, ...e.related];
