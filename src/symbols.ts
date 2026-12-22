import { useEffect, useState } from 'preact/hooks';
import { conceptOf, tokens } from './cluster';
import { countriesOf } from './geo';
import type { Article, Picture } from './types';

// Symbol pictures for stories without their own picture: freely licensed photos from Wikimedia
// Commons (scripts/fetch-symbols.mjs), one per country and a few topics. They are labelled as
// symbol pictures with author and licence, and left out where a wrong picture could mislead.

export interface Symbol { src: string; author: string; licence: string; licenceUrl?: string; page?: string; alt: string }
type Symbols = Record<string, Symbol>;

/** Stories where a generic picture would be tasteless or misleading: violence, crime, accidents, deaths. */
const SENSITIVE = new Set(['~tote', '~verletzte', '~explosion', '~anschlag', '~festnahme', '~gericht', '~urteil', '~klage', '~prozess', '~unfall', '~geisel', '~erdbeben', '~uberschwemmung', '~sturm', '~feuer', '~angriff', '~drohne', '~rakete', '~polizei']);
const SENSITIVE_WORDS = /mord|tötet|getötet|leiche|vergewalt|missbrauch|messer|schüsse|erschossen|amok|absturz|stirbt|gestorben|kill|murder|shooting|stabb|abuse|rape|crash|dies\b|died|suicide|suizid/i;
const TOPICS = ['~wahl', '~energie', '~klima', '~borse'];

/** Which symbol picture fits a story, if any: a topic it is clearly about, else the one foreign country it names. */
export function symbolKey(a: Article): string | undefined {
  const text = `${a.topline ?? ''} ${a.title}`;
  const concepts = new Set([...tokens(text)].map((w) => conceptOf(w) ?? w));
  if ([...concepts].some((c) => SENSITIVE.has(c)) || SENSITIVE_WORDS.test(`${text} ${a.summary ?? ''}`)) return undefined;
  const topic = TOPICS.find((t) => concepts.has(t));
  if (topic) return topic;
  const foreign = countriesOf({ ...a, summary: undefined }).filter((c) => c !== 'de' && c !== 'eu');
  return foreign.length === 1 ? foreign[0] : undefined;
}

let cache: Promise<Symbols | null> | null = null;
const load = () => (cache ??= fetch(`${import.meta.env.BASE_URL}feeds/symbols.json`).then((r) => (r.ok ? r.json() : null)).catch(() => ((cache = null), null)));

/** The story's own picture, or a symbol picture, as something a card or the reader can show. */
export function usePicture(a: Article): Picture | undefined {
  const [symbols, setSymbols] = useState<Symbols | null>(null);
  const key = a.image ? undefined : symbolKey(a);
  useEffect(() => { if (key) load().then(setSymbols); }, [key]);
  if (a.image) return a.image;
  const s = key ? symbols?.[key] : undefined;
  if (!s) return undefined;
  return { src: `${import.meta.env.BASE_URL}feeds/${s.src}`, alt: s.alt, credit: `Symbolbild: ${s.author}, ${s.licence}, Wikimedia Commons`, link: s.page ?? s.licenceUrl, licence: s.licence, licenceUrl: s.licenceUrl, symbol: true };
}
