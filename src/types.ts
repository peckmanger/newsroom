export interface Block {
  kind: 'p' | 'h' | 'quote' | 'list';
  /** Sanitised HTML. */
  html: string;
}

export interface Article {
  /** Stable id: source id plus the article link or API id. */
  id: string;
  sourceId: string;
  title: string;
  topline?: string;
  summary?: string;
  link: string;
  date: number;
  image?: string;
  breaking?: boolean;
  /** Full text when the source provides it. */
  body?: Block[];
  /** API address of the full article (Tagesschau), loaded when the cached copy has no body. */
  detailsUrl?: string;
}
