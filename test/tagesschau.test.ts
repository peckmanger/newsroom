import { describe, expect, it } from 'vitest';
import { parseTagesschau } from '../src/tagesschau';

describe('Tagesschau API mapping', () => {
  it('keeps headline, teaser, date, link, breaking flag and teaser picture', () => {
    const [a] = parseTagesschau({
      news: [
        {
          sophoraId: 'haushalt-100',
          title: 'Haushalt beschlossen',
          topline: 'Bundestag',
          firstSentence: 'Der Bundestag hat abgestimmt.',
          date: '2026-12-19T20:00:00.000+01:00',
          breakingNews: true,
          shareURL: 'https://www.tagesschau.de/inland/haushalt-100.html',
          type: 'story',
          ressort: 'inland',
          teaserImage: { imageVariants: { '16x9-640': 'https://images.tagesschau.de/a.jpg' } },
          content: [{ type: 'text', value: '<p>Erster Absatz.</p>' }]
        },
        { sophoraId: 'video-1', title: 'Video', type: 'video' }
      ]
    });
    expect(a).toEqual({
      id: 'tagesschau:haushalt-100',
      sourceId: 'tagesschau',
      title: 'Haushalt beschlossen',
      topline: 'Bundestag',
      summary: 'Der Bundestag hat abgestimmt.',
      link: 'https://www.tagesschau.de/inland/haushalt-100.html',
      image: { src: 'https://images.tagesschau.de/a.jpg', alt: '', credit: 'Bild: tagesschau.de' },
      date: Date.parse('2026-12-19T20:00:00.000+01:00'),
      breaking: true,
      categories: ['inland'],
      rank: 0
    });
  });

  it('skips videos and duplicates', () => {
    const items = parseTagesschau({ news: [{ sophoraId: 'x', title: 'A', type: 'story' }, { sophoraId: 'x', title: 'A', type: 'story' }, { title: 'V', type: 'video' }] });
    expect(items).toHaveLength(1);
  });
});

import { mapTagesschau as mapTs, tsBlocks } from '../src/tagesschau';
describe('Tagesschau full text', () => {
  it('keeps text, headings, quotes and lists, nothing else', () => {
    const b = tsBlocks([
      { type: 'text', value: '<strong>Berlin.</strong> Erster Absatz.' },
      { type: 'headline', value: '<h2>Zwischentitel</h2>' },
      { type: 'image_gallery' },
      { type: 'quotation', quotation: { text: 'Zitat <b>x</b>' } },
      { type: 'list', list: { items: ['eins', 'zwei'] } }
    ] as any);
    expect(b.map((x) => x.kind)).toEqual(['p', 'h', 'quote', 'list']);
    expect(b[1].html).toBe('Zwischentitel');
    expect(b[2].html).toContain('&lt;b&gt;');
  });
  it('only takes details addresses from the Tagesschau API', () => {
    expect(mapTs({ title: 'a', details: 'https://www.tagesschau.de/api2u/inland/x.json' })?.detailsUrl).toBe('https://www.tagesschau.de/api2u/inland/x.json');
    expect(mapTs({ title: 'a', details: 'https://evil.example/x.json' })?.detailsUrl).toBeUndefined();
  });
});

import { tsArticle } from '../src/tagesschau';
describe('Tagesschau images and videos', () => {
  it('puts the teaser image first and keeps videos', () => {
    const b = tsArticle({
      teaserImage: { title: 'Plenarsaal', copyright: 'dpa', imageVariants: { '16x9-960': 'https://images.tagesschau.de/a.jpg' } },
      content: [
        { type: 'text', value: 'Absatz' },
        { type: 'video', video: { title: 'Bericht', streams: { h264m: 'https://media.tagesschau.de/v.mp4' }, teaserImage: { imageVariants: { '16x9-640': 'https://images.tagesschau.de/p.jpg' } } } },
        { type: 'image_gallery', gallery: [{ alttext: 'Bild', imageVariants: { '16x9-960': 'http://insecure/x.jpg' } }] }
      ]
    } as any);
    expect(b.map((x) => x.kind)).toEqual(['img', 'p', 'video']);
    expect(b[0]).toMatchObject({ src: 'https://images.tagesschau.de/a.jpg', caption: 'Plenarsaal · Bild: dpa' });
    expect(b[2]).toMatchObject({ src: 'https://media.tagesschau.de/v.mp4', poster: 'https://images.tagesschau.de/p.jpg' });
  });
});
