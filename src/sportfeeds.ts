import type { Source } from './sources.ts';

/** News feeds read only by the Sport tab. They are not offered as sources for the feed. */
export type SportId = 'football' | 'biathlon' | 'jumping' | 'handball' | 'hockey' | 'basketball' | 'alpine' | 'crosscountry';
export interface SportFeed extends Source {
  /** The sport all its articles belong to; none for a mixed feed, whose articles are sorted by their words. */
  sport?: SportId;
}

const sportschau = (id: string, path: string, sport?: SportId): SportFeed =>
  ({ id: `sport-${id}`, name: 'Sportschau', region: 'de', lang: 'de', kind: 'rss', url: `https://www.sportschau.de/${path}/index~rss2.xml`, defaultOn: false, sport });
const bbc = (id: string, path: string, sport?: SportId): SportFeed =>
  ({ id: `sport-bbc-${id}`, name: 'BBC Sport', region: 'eu', lang: 'en', kind: 'rss', url: `https://feeds.bbci.co.uk/sport/${path}rss.xml`, defaultOn: false, sport });

export const SPORT_FEEDS: SportFeed[] = [
  sportschau('fussball', 'fussball', 'football'),
  sportschau('bundesliga', 'fussball/bundesliga', 'football'),
  sportschau('bundesliga2', 'fussball/bundesliga2', 'football'),
  sportschau('nationalelf', 'fussball/nationalmannschaft', 'football'),
  sportschau('biathlon', 'wintersport/biathlon', 'biathlon'),
  sportschau('skispringen', 'wintersport/skispringen', 'jumping'),
  sportschau('alpin', 'wintersport/ski-alpin', 'alpine'),
  sportschau('langlauf', 'wintersport/langlauf', 'crosscountry'),
  sportschau('handball', 'handball', 'handball'),
  sportschau('eishockey', 'eishockey', 'hockey'),
  sportschau('basketball', 'basketball', 'basketball'),
  bbc('top', ''),
  bbc('football', 'football/', 'football'),
  bbc('winter', 'winter-sports/'),
  bbc('basketball', 'basketball/', 'basketball'),
  bbc('hockey', 'ice-hockey/', 'hockey')
];
