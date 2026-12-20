import type { Article } from './types';

// Shapes of the Tagesschau API (https://github.com/bundesAPI/tagesschau-api), only the fields we use.
// Only headline, teaser sentence, date and link are used; the article itself opens on tagesschau.de.
export interface TsItem {
  sophoraId?: string;
  externalId?: string;
  title?: string;
  topline?: string;
  firstSentence?: string;
  date?: string;
  breakingNews?: boolean;
  shareURL?: string;
  detailsweb?: string;
  type?: string;
  ressort?: string;
  tags?: { tag?: string }[];
}

export function mapTagesschau(item: TsItem, sourceId = 'tagesschau', rank?: number): Article | null {
  if (!item.title || (item.type && !['story', 'webview'].includes(item.type))) return null;
  const link = item.shareURL ?? item.detailsweb ?? 'https://www.tagesschau.de/';
  return {
    id: `${sourceId}:${item.sophoraId ?? item.externalId ?? link}`,
    sourceId,
    title: item.title,
    topline: item.topline,
    summary: item.firstSentence,
    link,
    date: item.date ? Date.parse(item.date) : Date.now(),
    breaking: !!item.breakingNews,
    categories: [item.ressort, ...(item.tags ?? []).map((t) => t.tag)].filter((c): c is string => !!c),
    rank,
  };
}

export function parseTagesschau(json: unknown, sourceId = 'tagesschau', regional = false): Article[] {
  const j = json as { news?: TsItem[]; regional?: TsItem[] };
  // The homepage's own "regional" list is a mix of all states, so it is skipped; the chosen Bundesland is fetched separately.
  const items = j.news ?? [];
  const seen = new Set<string>();
  const out: Article[] = [];
  items.forEach((it, i) => {
    const a = mapTagesschau(it, sourceId, regional ? undefined : i);
    if (a && !seen.has(a.id)) {
      seen.add(a.id);
      out.push(regional ? { ...a, regional: true } : a);
    }
  });
  return out;
}
