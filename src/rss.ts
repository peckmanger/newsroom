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

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', euro: '€', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à', ccedil: 'ç' };

/** Decodes HTML character references (named, decimal and hex). Unknown ones stay as they are. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

/**
 * Plain text from an HTML snippet. Tags are dropped and entities decoded without building a DOM,
 * and the result is only ever shown as text (Preact escapes it), never inserted as HTML.
 */
export function stripHtml(html: string): string {
  const noTags = html
    .replace(/<(script|style)[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, ' ');
  return decodeEntities(noTags).replace(/\s+/g, ' ').trim();
}

/** Cuts text at a word boundary so teasers stay short. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).trim()} …`;
}

/** Parses RSS 2.0, RSS 1.0 (RDF) and Atom into articles. Only headline, short teaser, date, link and categories are kept. */
export function parseFeed(xml: string, sourceId: string): Article[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || !['rss', 'feed', 'RDF'].includes(doc.documentElement?.localName ?? '')) throw new Error('Kein Feed');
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
    const summary = shorten(stripHtml(descHtml), 240);
    out.push({
      id: `${sourceId}:${link}`,
      sourceId,
      title,
      summary: summary || undefined,
      link,
      date,
      categories: Array.from(item.getElementsByTagName('category')).map((c) => textOf(c)).filter(Boolean),
      rank
    });
  }
  return out;
}
