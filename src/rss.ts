import type { Article } from './types';

const textOf = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

/** First child element matching one of the qualified names (works for namespaced tags like content:encoded). */
function child(el: Element, names: string[]): Element | null {
  for (const n of names) {
    const found = el.getElementsByTagName(n)[0];
    if (found) return found;
  }
  return null;
}

/** Plain text from an HTML snippet, without running it. */
export function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function imageOf(item: Element, html: string): string | undefined {
  for (const name of ['media:content', 'media:thumbnail', 'enclosure']) {
    for (const el of Array.from(item.getElementsByTagName(name))) {
      const url = el.getAttribute('url');
      const type = el.getAttribute('type') ?? '';
      const medium = el.getAttribute('medium') ?? '';
      if (url && (name !== 'enclosure' || type.startsWith('image')) && (!medium || medium === 'image')) return url;
    }
  }
  const m = html.match(/<img[^>]+src="([^"]+)"/i);
  return m?.[1];
}

/** Parses RSS 2.0, RSS 1.0 (RDF) and Atom into articles. Full text is kept when the feed carries enough of it. */
export function parseFeed(xml: string, sourceId: string): Article[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Feed konnte nicht gelesen werden');
  const items = [...Array.from(doc.getElementsByTagName('item')), ...Array.from(doc.getElementsByTagName('entry'))];
  const out: Article[] = [];
  for (const [rank, item] of items.entries()) {
    const title = stripHtml(textOf(child(item, ['title'])));
    const linkEl = child(item, ['link']);
    const link = (linkEl?.getAttribute('href') || textOf(linkEl) || textOf(child(item, ['guid']))).trim();
    if (!title || !link) continue;
    const dateText = textOf(child(item, ['pubDate', 'published', 'updated', 'dc:date']));
    const date = Date.parse(dateText) || Date.now();
    const descHtml = textOf(child(item, ['description', 'summary']));
    const contentHtml = textOf(child(item, ['content:encoded', 'content']));
    const summary = stripHtml(descHtml).slice(0, 400);
    const full = contentHtml && stripHtml(contentHtml).length > 1200 ? contentHtml : '';
    out.push({
      id: `${sourceId}:${link}`,
      sourceId,
      title,
      summary: summary || undefined,
      link,
      date,
      image: imageOf(item, contentHtml || descHtml),
      body: full ? [{ kind: 'p', html: full }] : undefined,
      categories: Array.from(item.getElementsByTagName('category')).map((c) => textOf(c)).filter(Boolean),
      rank
    });
  }
  return out;
}
