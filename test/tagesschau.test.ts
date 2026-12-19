import { describe, expect, it } from 'vitest';
import { parseTagesschau, tsBlocks } from '../src/tagesschau';

describe('Tagesschau API mapping', () => {
  it('maps stories with full text and the breaking flag', () => {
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
          details: 'https://www.tagesschau.de/api2u/inland/haushalt-100.json',
          type: 'story',
          teaserImage: { imageVariants: { '16x9-640': 'https://images.tagesschau.de/a.jpg' } },
          content: [
            { type: 'text', value: '<p>Erster Absatz.</p>' },
            { type: 'headline', value: '<h2>Zwischentitel</h2>' },
            { type: 'video', value: 'ignored' }
          ]
        },
        { sophoraId: 'video-1', title: 'Video', type: 'video' }
      ]
    });
    expect(a.id).toBe('tagesschau:haushalt-100');
    expect(a.breaking).toBe(true);
    expect(a.image).toBe('https://images.tagesschau.de/a.jpg');
    expect(a.body).toEqual([{ kind: 'p', html: '<p>Erster Absatz.</p>' }, { kind: 'h', html: 'Zwischentitel' }]);
    expect(a.detailsUrl).toContain('/api2u/');
  });

  it('skips videos and duplicates', () => {
    const items = parseTagesschau({ news: [{ sophoraId: 'x', title: 'A', type: 'story' }], regional: [{ sophoraId: 'x', title: 'A', type: 'story' }, { title: 'V', type: 'video' }] });
    expect(items).toHaveLength(1);
  });

  it('escapes quotations', () => {
    expect(tsBlocks([{ type: 'quotation', quotation: { text: 'a <b>' } }])[0].html).toBe('a &lt;b&gt;');
  });
});
