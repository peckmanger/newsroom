import { isSport, wordMatcher } from './filter';
import type { Article } from './types';

/**
 * Topic sections, found from the outlet's own section names (categories) and the link path,
 * with a few keywords as a fallback. An article can belong to several topics.
 */
export interface Topic {
  id: string;
  name: string;
  sections: string[];
  words: string[];
}

export const TOPICS: Topic[] = [
  {
    id: 'politik', name: 'Politik',
    sections: ['politik', 'politics', 'inland', 'ausland', 'world', 'europe', 'europa', 'us', 'election', 'wahl', 'deutschland', 'international'],
    words: ['regierung', 'government', 'minister', 'kanzler', 'chancellor', 'präsident', 'president', 'parlament', 'parliament', 'bundestag', 'wahl', 'election', 'partei', 'koalition', 'coalition', 'senat', 'congress', 'nato', 'krieg', 'war ', 'diplomat']
  },
  {
    id: 'wirtschaft', name: 'Wirtschaft',
    sections: ['wirtschaft', 'business', 'economy', 'finanzen', 'finance', 'money', 'geld', 'markets', 'börse', 'unternehmen'],
    words: ['wirtschaft', 'economy', 'inflation', 'zinsen', 'interest rate', 'börse', 'stock', 'dax', 'konjunktur', 'arbeitsmarkt', 'unternehmen', 'konzern', 'zölle', 'zoll', 'tariff', 'haushalt', 'budget', 'steuer', 'tax', 'ezb', 'ecb', 'rente', 'pension', 'insolvenz', 'gewinn', 'profit']
  },
  {
    id: 'tech', name: 'Tech',
    sections: ['digital', 'technologie', 'technology', 'tech', 'netzwelt', 'computer', 'internet'],
    words: ['künstliche intelligenz', ' ki ', 'ki-', 'artificial intelligence', ' ai ', 'ai-', 'openai', 'chatgpt', 'software', 'smartphone', 'iphone', 'apple', 'google', 'microsoft', 'meta', 'tiktok', 'cyber', 'hacker', 'datenschutz', 'chip', 'halbleiter', 'semiconductor', 'tesla', 'musk']
  },
  {
    id: 'wissen', name: 'Wissen',
    sections: ['wissen', 'wissenschaft', 'science', 'forschung', 'health', 'gesundheit', 'environment', 'umwelt', 'klima', 'climate'],
    words: ['studie', 'study', 'forscher', 'researchers', 'wissenschaft', 'scientist', 'klima', 'climate', 'raumfahrt', 'nasa', 'esa', 'weltall', 'space', 'medizin', 'gesundheit', 'health', 'virus', 'impf', 'vaccine', 'umwelt', 'artensterben']
  },
  {
    id: 'kultur', name: 'Kultur',
    sections: ['kultur', 'culture', 'feuilleton', 'arts', 'entertainment', 'film', 'musik', 'music', 'books', 'bücher', 'kino'],
    words: ['film', 'kino', 'museum', 'ausstellung', 'exhibition', 'roman', 'novel', 'konzert', 'concert', 'festival', 'theater', 'oper', 'opera', 'musik', 'band', 'schauspieler', 'actor', 'oscar', 'grammy', 'netflix']
  },
  { id: 'sport', name: 'Sport', sections: [], words: [] }
];

const prepared = TOPICS.map((t) => ({ ...t, re: wordMatcher(t.words) }));

export function topicsOf(a: Article): string[] {
  const cats = (a.categories ?? []).map((c) => c.toLowerCase());
  const path = (() => { try { return new URL(a.link).pathname.toLowerCase(); } catch { return ''; } })();
  const text = ` ${a.topline ?? ''} ${a.title} ${a.summary ?? ''} `;
  return prepared
    .filter((t) => {
      if (t.id === 'sport') return isSport(a);
      if (cats.some((c) => t.sections.includes(c))) return true;
      if (t.sections.some((s) => path.startsWith(`/${s}/`) || path.includes(`/${s}/`))) return true;
      return !!t.re && t.re.test(text);
    })
    .map((t) => t.id);
}
