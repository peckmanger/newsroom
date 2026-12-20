import { describe, expect, it } from 'vitest';
import { parseTagesschau } from '../src/tagesschau';

describe('Tagesschau API mapping', () => {
  it('keeps headline, teaser, date, link and breaking flag only', () => {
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
