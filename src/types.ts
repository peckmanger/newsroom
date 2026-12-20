// Only what a headline list needs. Article text and images stay with the outlets; the app links to them.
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
}
