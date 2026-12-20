import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { buildFront, readPlaces } from '../scripts/fetch-front.mjs';
// @ts-expect-error plain JS module
import { summarize } from '../scripts/fetch-polls.mjs';

describe('front line data', () => {
  it('uses each place on the newest date and groups places into cells', async () => {
    const places = readPlaces('geonameid,lon,lat\n1,37.80,48.00\n2,37.81,48.01\n3,30.52,50.45\n4,37.5,47.1\n');
    const csv = ['"geonameid","date","status"', '1,20261219,UA', '1,20261220,RU', '2,20261220,RU', '3,20261220,UA', '4,20261220,CONTESTED', '4,20261218,RU'];
    const f = await buildFront(csv, places);
    expect(f.date).toBe('2026-12-20');
    expect(f.ru).toHaveLength(1);
    expect(f.contested).toEqual([[37.5, 47.1]]);
  });
});

describe('polls', () => {
  it('averages the newest poll per institute', () => {
    const db = {
      Parliaments: { '0': { Shortcut: 'Bundestag', Name: 'Bundestag', Election: '2029-09-23' }, '10': { Shortcut: 'NRW', Name: 'Nordrhein-Westfalen' } },
      Institutes: { '1': { Name: 'Forsa' }, '2': { Name: 'INSA' } },
      Parties: { '1': { Shortcut: 'CDU/CSU' }, '2': { Shortcut: 'SPD' }, '0': { Shortcut: 'Sonstige' } },
      Surveys: {
        a: { Parliament_ID: '0', Institute_ID: '1', Date: '2026-12-18', Results: { '1': 30, '2': 16, '0': 54 } },
        b: { Parliament_ID: '0', Institute_ID: '2', Date: '2026-12-17', Results: { '1': 28, '2': 18, '0': 54 } },
        c: { Parliament_ID: '0', Institute_ID: '1', Date: '2026-12-01', Results: { '1': 10, '2': 10, '0': 80 } },
        d: { Parliament_ID: '10', Institute_ID: '1', Date: '2026-11-01', Results: { '1': 35, '2': 25 } }
      }
    };
    const s = summarize(db, 0);
    expect(s.parliaments[0].shortcut).toBe('Bundestag');
    expect(s.parliaments[0].average).toEqual([{ party: 'CDU/CSU', value: 29 }, { party: 'SPD', value: 17 }, { party: 'Sonstige', value: 54 }]);
    expect(s.parliaments[0].polls).toBe(2);
    expect(s.parliaments[1].name).toBe('Nordrhein-Westfalen');
  });
});
