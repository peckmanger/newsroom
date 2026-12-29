import type { Article } from './types';

/** Words that mark football and other sport. Matched as whole words or word starts, case-insensitive. */
export const SPORT_WORDS = [
  'fußball', 'fussball', 'bundesliga', 'dfb', 'dfl', 'champions league', 'championsleague', 'europa league', 'conference league',
  'pokal', 'bayern münchen', 'fc bayern', 'borussia', 'bvb', 'dortmund', 'schalke', 'leverkusen', 'rb leipzig', 'eintracht frankfurt',
  'vfb', 'werder', 'hsv', 'union berlin', 'hertha', 'nationalmannschaft', 'nationalelf', 'torwart', 'elfmeter',
  'wm-', 'em-', 'uefa', 'fifa', 'premier league', 'la liga', 'serie a', 'formel 1', 'formula 1', 'football', 'soccer', 'tennis',
  'handball', 'basketball', 'eishockey', 'olympia', 'olympische', 'biathlon', 'skispringen', 'bundestrainer', 'cheftrainer'
];

/** Section names that mean sport. */
const SPORT_SECTIONS = ['sport', 'sports', 'fußball', 'fussball', 'football', 'soccer'];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function wordMatcher(words: string[]): RegExp | null {
  const clean = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!clean.length) return null;
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${clean.map(escape).join('|')})`, 'iu');
}

const sportRe = wordMatcher(SPORT_WORDS)!;

export function isSport(a: Article): boolean {
  // Sportschau and the feeds of the Sport tab carry nothing else.
  if (a.sourceId.startsWith('sport')) return true;
  if (a.categories?.some((c) => SPORT_SECTIONS.includes(c.toLowerCase()))) return true;
  if (/\/sport(s)?\//i.test(a.link)) return true;
  return sportRe.test(`${a.topline ?? ''} ${a.title}`);
}

/** Returns a test that hides muted articles. */
export function muteFilter(muteSport: boolean, mutedWords: string[]): (a: Article) => boolean {
  const custom = wordMatcher(mutedWords);
  return (a) => (muteSport && isSport(a)) || (!!custom && custom.test(`${a.topline ?? ''} ${a.title} ${a.summary ?? ''}`));
}
