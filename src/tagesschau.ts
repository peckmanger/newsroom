import type { Article, Block } from './types';

// Shapes of the Tagesschau API (https://github.com/bundesAPI/tagesschau-api), only the fields we use.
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
  teaserImage?: { imageVariants?: Record<string, string> };
  content?: TsContent[];
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Turns API content blocks into reader blocks. HTML is sanitised later, when shown. */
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

export function tsImage(item: TsItem): string | undefined {
  const v = item.teaserImage?.imageVariants;
  if (!v) return undefined;
  return v['16x9-960'] ?? v['16x9-640'] ?? v['16x9-1280'] ?? Object.values(v)[0];
}

export function mapTagesschau(item: TsItem, sourceId = 'tagesschau', rank?: number): Article | null {
  if (!item.title || (item.type && !['story', 'webview'].includes(item.type))) return null;
  const link = item.shareURL ?? item.detailsweb ?? 'https://www.tagesschau.de/';
  const body = tsBlocks(item.content);
  return {
    id: `${sourceId}:${item.sophoraId ?? item.externalId ?? link}`,
    sourceId,
    title: item.title,
    topline: item.topline,
    summary: item.firstSentence,
    link,
    date: item.date ? Date.parse(item.date) : Date.now(),
    image: tsImage(item),
    breaking: !!item.breakingNews,
    categories: [item.ressort, ...(item.tags ?? []).map((t) => t.tag)].filter((c): c is string => !!c),
    rank,
    body: body.length ? body : undefined,
    detailsUrl: item.details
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
