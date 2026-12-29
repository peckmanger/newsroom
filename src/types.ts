// Only what a headline list needs. Article text stays with the outlets; only Tagesschau text is loaded on the device when opened.
export interface Article {
  /** Stable id: source id plus the article link or API id. */
  id: string;
  sourceId: string;
  title: string;
  topline?: string;
  summary?: string;
  link: string;
  date: number;
  breaking?: boolean;
  /** Sections and tags from the source, used by the topic filter. */
  categories?: string[];
  /** Position in the source's own list (0 = its top story). */
  rank?: number;
  /** Regional news for the chosen Bundesland. */
  regional?: boolean;
  /** Tagesschau API address of the full text, loaded on the device when the article is opened. */
  detailsUrl?: string;
  /** The outlet's own picture (Tagesschau only), with its credit. */
  image?: Picture;
}

/** A picture with its credit: the outlet's own, or one from Wikimedia Commons or the app (`symbol`: how it is labelled, Archivbild for people). */
export interface Picture { src: string; alt: string; credit: string; link?: string; licence?: string; licenceUrl?: string; symbol?: 'Symbolbild' | 'Archivbild' }

/** One part of a Tagesschau article. Text `html` is sanitised before it is shown. */
export type Block =
  | { kind: 'p' | 'h' | 'quote' | 'list'; html: string }
  | { kind: 'img'; src: string; alt: string; caption?: string }
  | { kind: 'video'; src: string; poster?: string; title?: string };
