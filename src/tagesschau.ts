import type { Article, Block } from './types';

// Shapes of the Tagesschau API (https://github.com/bundesAPI/tagesschau-api), only the fields we use.
// The list shows headline, teaser and link; the article text is loaded from `details` when opened (no images).
interface TsContent {
  type: string;
  value?: string;
  quotation?: { text?: string };
  list?: { items?: string[] };
}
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
  details?: string;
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
    detailsUrl: /^https:\/\/www\.tagesschau\.de\/api2u\//.test(item.details ?? '') ? item.details : undefined
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Turns API content blocks into reader blocks: text, headings, quotes and lists only. */
export function tsBlocks(content: TsContent[] | undefined): Block[] {
  const out: Block[] = [];
  for (const c of content ?? []) {
    if (c.type === 'text' && c.value) out.push({ kind: 'p', html: c.value });
    else if (c.type === 'headline' && c.value) out.push({ kind: 'h', html: c.value.replace(/<\/?h\d[^>]*>/g, '') });
    else if (c.type === 'quotation' && c.quotation?.text) out.push({ kind: 'quote', html: escapeHtml(c.quotation.text) });
    else if (c.type === 'list' && c.list?.items?.length) out.push({ kind: 'list', html: c.list.items.map((i) => `<li>${i}</li>`).join('') });
  }
  return out;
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
