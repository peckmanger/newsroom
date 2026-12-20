import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build script
import { slimFeed, slimItems } from '../scripts/fetch-feeds.mjs';

const rss = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>X</title>
<item><title>Headline &amp; more</title><link>https://example.org/a</link><pubDate>Sun, 20 Dec 2026 09:00:00 GMT</pubDate>
<description><![CDATA[<p>Short <b>teaser</b> text.</p><img src="https://example.org/i.jpg">]]></description>
<content:encoded><![CDATA[<p>The whole article text that must not be copied.</p>]]></content:encoded>
<media:content url="https://example.org/big.jpg" medium="image"/><category>Politik</category></item></channel></rss>`;

describe('feed copies', () => {
  it('keep only headline, link, date, short teaser and categories', () => {
    const items = slimItems(rss);
    expect(items).toEqual([{ title: 'Headline & more', link: 'https://example.org/a', date: 'Sun, 20 Dec 2026 09:00:00 GMT', teaser: 'Short teaser text.', categories: ['Politik'] }]);
    const xml = slimFeed({ name: 'Example', url: 'https://example.org/feed.xml' }, items);
    expect(xml).not.toMatch(/whole article|img|jpg|content:encoded|media:/);
    expect(xml).toContain('<source url="https://example.org/feed.xml">Example</source>');
  });
  it('reads Atom', () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A</title><link rel="alternate" href="https://example.org/x"/><updated>2026-12-20T09:00:00Z</updated><summary>Sum</summary></entry></feed>`;
    expect(slimItems(atom)[0]).toMatchObject({ title: 'A', link: 'https://example.org/x', teaser: 'Sum' });
  });
});
