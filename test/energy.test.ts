import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS build script
import { installed, mix, renShare } from '../scripts/fetch-energy.mjs';

import { shareAt } from '../src/components/Energy';

const t0 = 1797800400; // a full hour
const q = (n: number) => Array.from({ length: n }, (_, i) => t0 + i * 900);

describe('energy', () => {
  it('groups the mix into hourly GW', () => {
    const m = mix({
      unix_seconds: q(8),
      production_types: [
        { name: 'Wind onshore', data: [10000, 10000, 10000, 10000, 12000, 12000, 12000, 12000] },
        { name: 'Wind offshore', data: [2000, 2000, 2000, 2000, null, null, null, null] },
        { name: 'Solar', data: [0, 0, 0, 0, 1000, 1000, 1000, 1000] },
        { name: 'Fossil brown coal / lignite', data: [5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000] },
        { name: 'Load', data: [60000, 60000, 60000, 60000, 60000, 60000, 60000, 60000] },
        { name: 'Renewable share of generation', data: [60, 61, 62, 63, null, null, null, null] },
        { name: 'Renewable share of load', data: [104, 105, 106, 107.8, null, null, null, null] }
      ]
    });
    expect(m.t).toEqual([t0, t0 + 3600]);
    expect(m.groups.wind).toEqual([12, 12]);
    expect(m.groups.solar).toEqual([0, 1]);
    expect(m.groups.lignite).toEqual([5, 5]);
    expect(m.share).toBe(107.8);
    expect(m.types).not.toContain('Load');
  });
  it('works out the share of generation, not of consumption', () => {
    const groups = { wind: [47.7], solar: [0], hydro: [1.9], bio: [4.3], gas: [4.7], coal: [3.1], lignite: [4.2], other: [2.1] };
    expect(Math.round(shareAt({ t: [t0], groups, share: 107.8 }, 0)!)).toBe(79);
  });
  it('drops hours with no readings yet', () => {
    const m = mix({ unix_seconds: q(8), production_types: [{ name: 'Solar', data: [1000, 1000, 1000, 1000, null, null, null, null] }] });
    expect(m.t).toHaveLength(1);
  });
  it('keeps the last 30 days of the renewable share', () => {
    const days = Array.from({ length: 40 }, (_, i) => `${String((i % 28) + 1).padStart(2, '0')}.0${1 + Math.floor(i / 28)}.2026`);
    const r = renShare({ days, data: days.map((_, i) => 50 + i / 3) });
    expect(r).toHaveLength(30);
    expect(r[0][0]).toMatch(/^2026-0\d-\d\d$/);
  });
  it('reads installed capacity', () => {
    const r = installed({ time: ['2024', '2025'], production_types: [{ name: 'Solar', data: [90.1, 107.44] }, { name: 'Wind onshore', data: [61, 64] }, { name: 'Wind offshore', data: [9, 9.5] }] });
    expect(r[1]).toEqual({ year: '2025', solar: 107.4, windOn: 64, windOff: 9.5 });
  });
  it('rejects unexpected shapes', () => expect(() => mix({ foo: 1 })).toThrow(/unexpected shape/));
});

// @ts-ignore plain JS build script
import { fuel, gas } from '../scripts/fetch-gasfuel.mjs';
describe('gas and fuel', () => {
  it('sorts storage days', () => {
    const r = gas({ data: [{ gasDayStart: '2026-12-19', full: '71.2', gasInStorage: '175.1', trend: '-0.4' }, { gasDayStart: '2026-12-18', full: '71.6', gasInStorage: '176', trend: '-0.3' }] });
    expect(r.map((x: any) => x.day)).toEqual(['2026-12-18', '2026-12-19']);
    expect(r[1].full).toBe(71.2);
  });
  it('averages open stations', () => {
    const f = fuel([{ e5: 1.8, e10: 1.74, diesel: 1.65, isOpen: true }, { e5: 1.9, e10: 1.8, diesel: false, isOpen: true }, { e5: 1.5, isOpen: false }]);
    expect(f.e5).toMatchObject({ mean: 1.85, n: 2 });
    expect(f.diesel.n).toBe(1);
  });
});
