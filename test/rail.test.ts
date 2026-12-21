import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS build script
import { kindOf, pickColumns, pickMonth, tally } from '../scripts/fetch-rail.mjs';

describe('rail data', () => {
  it('takes the newest complete month', () => {
    const p = pickMonth(['data/2026-10.parquet', 'data/2026-11.parquet', 'data/2026-12.parquet', 'README.md'], new Date('2026-12-21'));
    expect(p).toEqual({ month: '2026-11', files: ['data/2026-11.parquet'] });
  });
  it('finds columns by name', () => {
    expect(pickColumns(['station_name', 'train_type', 'train_name', 'delay_in_min', 'is_canceled', 'time'])).toEqual({
      delay: 'delay_in_min', canceled: 'is_canceled', station: 'station_name', type: 'train_type', line: 'train_name', time: 'time'
    });
  });
  it('groups train types', () => {
    expect([kindOf('ICE'), kindOf('re'), kindOf('S'), kindOf('Bus')]).toEqual(['fern', 'regio', 's', 'other']);
  });
  it('counts punctuality like DB (under 6 minutes) and cancellations apart', () => {
    const t = tally();
    t.add({ delay: 2, canceled: false, station: 'Köln Hbf', type: 'ICE', line: 'ICE 1', day: '2026-11-01' });
    t.add({ delay: 12, canceled: false, station: 'Köln Hbf', type: 'ICE', line: 'ICE 1', day: '2026-11-01' });
    t.add({ delay: 0, canceled: true, station: 'Köln Hbf', type: 'RE', line: 'RE 5', day: '2026-11-02' });
    const r = t.result();
    expect(r.all).toEqual({ stops: 3, onTime: 50, canceled: 33.3, avgDelay: 7 });
    expect(r.kinds.fern.onTime).toBe(50);
    expect(r.days).toEqual([['2026-11-01', 50], ['2026-11-02', null]]);
  });
});

// @ts-ignore plain JS build script
import { toRow } from '../scripts/fetch-rail.mjs';
describe('rail rows', () => {
  it('names lines with their train type', () => {
    const c = { delay: 'delay_in_min', canceled: 'arrival_is_canceled', station: 'station_name', type: 'train_type', line: 'line_number', time: 'time' };
    const r = toRow({ delay_in_min: 4, arrival_is_canceled: false, station_name: 'Köln Hbf', train_type: 'RE', line_number: '1', time: new Date('2026-11-03T08:00:00Z') }, c);
    expect(r).toMatchObject({ line: 'RE 1', day: '2026-11-03', canceled: false, delay: 4 });
  });
});
