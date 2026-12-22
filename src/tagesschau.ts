import type { Article, Block, Picture } from './types';

// Shapes of the Tagesschau API (https://github.com/bundesAPI/tagesschau-api), only the fields we use.
// The list shows headline, teaser and link; the article text is loaded from `details` when opened (no images).
interface TsImage { alttext?: string; title?: string; copyright?: string; imageVariants?: Record<string, string> }
interface TsVideo { title?: string; streams?: Record<string, string>; teaserImage?: TsImage }
interface TsContent {
  type: string;
  value?: string;
  quotation?: { text?: string };
  list?: { items?: string[] };
  gallery?: TsImage[];
  image?: TsImage;
  video?: TsVideo;
}

const https = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);
/** Picks a phone-sized 16:9 variant of a Tagesschau image. */
export function tsImageUrl(img?: TsImage): string | undefined {
  const v = img?.imageVariants;
  if (!v) return undefined;
  return https(v['16x9-960'] ?? v['16x9-640'] ?? v['16x9-1280'] ?? Object.values(v)[0]);
}
const imageBlock = (img?: TsImage): Block | null => {
  const src = tsImageUrl(img);
  if (!src) return null;
  const caption = [img?.title, img?.copyright ? `Bild: ${img.copyright}` : ''].filter(Boolean).join(' · ');
  return { kind: 'img', src, alt: img?.alttext ?? img?.title ?? '', caption: caption || undefined };
};
const videoBlock = (v?: TsVideo): Block | null => {
  const s = v?.streams ?? {};
  // Plain MP4 plays inline on iPhone; HLS (adaptivestreaming) works in Safari too.
  const src = https(s.h264m ?? s.h264l ?? s.h264s ?? s.adaptivestreaming);
  return src ? { kind: 'video', src, poster: tsImageUrl(v?.teaserImage), title: v?.title } : null;
};
const tsPicture = (img?: TsImage): Picture | undefined => {
  const src = tsImageUrl(img);
  return src ? { src, alt: img?.alttext ?? img?.title ?? '', credit: img?.copyright ? `Bild: ${img.copyright}` : 'Bild: tagesschau.de' } : undefined;
};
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
  teaserImage?: TsImage;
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
    image: tsPicture(item.teaserImage),
    detailsUrl: /^https:\/\/www\.tagesschau\.de\/api2u\//.test(item.details ?? '') ? item.details : undefined
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Turns an article from the API into reader blocks: lead image, text, images and videos. */
export function tsArticle(json: { content?: TsContent[]; teaserImage?: TsImage }): Block[] {
  const lead = imageBlock(json.teaserImage);
  const body = tsBlocks(json.content);
  return lead && !body.some((b) => b.kind === 'img' && b.src === (lead as { src: string }).src) ? [lead, ...body] : body;
}

/** Turns API content blocks into reader blocks. */
export function tsBlocks(content: TsContent[] | undefined): Block[] {
  const out: Block[] = [];
  const push = (b: Block | null) => b && out.push(b);
  for (const c of content ?? []) {
    if (c.type === 'image_gallery') { push(imageBlock(c.gallery?.[0])); continue; }
    if (c.type === 'image') { push(imageBlock(c.image)); continue; }
    if (c.type === 'video') { push(videoBlock(c.video)); continue; }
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
