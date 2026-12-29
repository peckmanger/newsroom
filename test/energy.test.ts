import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS build script
import { days, fromSmard, installed, loadGap, mix, supply } from '../scripts/fetch-energy.mjs';
// @ts-ignore plain JS build script
import { fuel } from '../scripts/fetch-fuel.mjs';
import { pct, shareAt } from '../src/components/Energy';

const t0 = Date.parse('2026-12-01T23:00:00Z') / 1000; // midnight in Berlin
const hours = (n: number) => Array.from({ length: n }, (_, i) => t0 + i * 3600);
const type = (name: string, data: (number | null)[]) => ({ name, data });
const rep = (n: number, v: number) => Array.from({ length: n }, () => v);
const total = (use: Record<string, number>) => Object.values(use).reduce((a, b) => a + b, 0);

describe('electricity used, by origin', () => {
  it('stays below 100 % on a day with more renewable power than consumption', () => {
    // 90 GW renewable and 10 GW gas for a consumption of 80 GW: "105 % and more" by the usual figure.
    const json = { unix_seconds: hours(1), production_types: [
      type('Wind onshore', [90000]), type('Fossil gas', [10000]), type('Cross border electricity trading', [-20000]),
      type('Load', [80000]), type('Renewable share of load', [112.5])
    ] };
    const [r] = supply(json);
    expect(r.used).toBeCloseTo(80);
    expect(r.exported).toBe(20);
    expect(r.use.wind).toBeCloseTo(72);
    expect(r.use.gas).toBeCloseTo(8);
    expect(shareAt(mix([r]), 0)).toBeCloseTo(90);
    expect(loadGap(json, [r])).toBe(0);
    json.production_types[2].data = [20000]; // trade with the wrong sign must stand out
    expect(loadGap(json, supply(json))).toBe(40);
  });
  it('counts net imports and pumped storage as their own origin, not as renewable', () => {
    const [r] = supply({ unix_seconds: hours(1), production_types: [
      type('Wind offshore', [30000]), type('Hydro Run-of-River', [2000]), type('Hydro pumped storage', [3000]), type('Fossil oil', [1000]),
      type('Fossil brown coal / lignite', [14000]), type('Cross border electricity trading', [10000]), type('Hydro pumped storage consumption', [-6000])
    ] });
    expect(r.used).toBeCloseTo(54);
    expect(total(r.use)).toBeCloseTo(54);
    expect(shareAt(mix([r]), 0)).toBeCloseTo((32 / 60) * 100, 0);
    expect(shareAt(mix([r]), 0, 'fossil')).toBeCloseTo((15 / 60) * 100, 0);
  });
  it('weights a day by the electricity used in each hour, so surplus wind does not cancel out coal', () => {
    const n = 24;
    const wind = Array.from({ length: n }, (_, i) => (i < 12 ? 90000 : 10000));
    const rows = supply({ unix_seconds: hours(n), production_types: [
      type('Wind onshore', wind), type('Fossil hard coal', rep(n, 40000)), type('Cross border electricity trading', wind.map((w) => (w > 50000 ? -80000 : 0)))
    ] });
    const d = days(rows);
    expect(d.days).toHaveLength(1);
    expect(d.days[0][0]).toBe('2026-12-02');
    // 12 h x 50 GW at 69.2 % and 12 h x 50 GW at 20 %
    expect(d.days[0][1]).toBeCloseTo(44.6, 1);
    expect(d.days[0][1] + d.days[0][2]).toBeCloseTo(100);
    expect(d.total).toEqual([d.days[0][1], d.days[0][2]]);
  });
  it('leaves out hours without solar readings by day, but not by night', () => {
    const n = 48;
    const day = (i: number) => i % 24 >= 9 && i % 24 <= 15;
    const solar = Array.from({ length: n }, (_, i) => (i < 24 ? (day(i) ? 8000 : 0) : null));
    const rows = supply({ unix_seconds: hours(n), production_types: [type('Solar', solar), type('Fossil gas', rep(n, 40000)), type('Cross border electricity trading', rep(n, 0))] });
    expect(rows).toHaveLength(48 - 7);
    expect(days(rows).days.map((d: any) => d[0])).toEqual(['2026-12-02']);
    expect(mix(rows).t).toHaveLength(8); // the unbroken hours after the gap
  });
  it('rejects unexpected shapes and data without trade', () => {
    expect(() => supply({ foo: 1 })).toThrow(/unexpected shape/);
    expect(() => supply({ unix_seconds: hours(1), production_types: [type('Solar', [1])] })).toThrow(/trade/);
  });
  it('never rounds up to 100 %', () => {
    expect(pct(99.7)).toBe('99 %');
    expect(pct(100)).toBe('100 %');
    expect(pct(0.3)).toBe('< 1 %');
    expect(pct(71.6)).toBe('72 %');
  });
  it('reads SMARD as the backup, working out net trade from the load', () => {
    const at = [t0 * 1000, (t0 + 3600) * 1000];
    const s = (a: number | null, b: number | null) => [[at[0], a], [at[1], b]];
    const json = fromSmard({ 4067: s(60000, null), 4068: s(0, 0), 4071: s(10000, 9000), 1227: s(2000, 2000), 4070: s(0, 0), 4387: s(4000, 0), 410: s(50000, 50000) });
    expect(json.production_types.at(-1).data).toEqual([-18000, null]);
    const rows = supply(json);
    expect(rows).toHaveLength(1); // the hour without wind is left out
    expect(rows[0].used).toBeCloseTo(50);
    expect(shareAt(mix(rows), 0)).toBeCloseTo((60 / 72) * 100, 0);
    expect(() => fromSmard({ 4067: s(1, 1) })).toThrow(/SMARD/);
  });
  it('reads installed capacity', () => {
    const r = installed({ time: ['2024', '2025'], production_types: [type('Solar', [90.1, 107.44]), type('Wind onshore', [61, 64]), type('Wind offshore', [9, 9.5])] });
    expect(r[1]).toEqual({ year: '2025', solar: 107.4, windOn: 64, windOff: 9.5 });
  });
});

describe('fuel', () => {
  it('averages open stations', () => {
    const f = fuel([{ e5: 1.8, e10: 1.74, diesel: 1.65, isOpen: true }, { e5: 1.9, e10: 1.8, diesel: false, isOpen: true }, { e5: 1.5, isOpen: false }]);
    expect(f.e5).toMatchObject({ mean: 1.85, n: 2 });
    expect(f.diesel.n).toBe(1);
  });
});
