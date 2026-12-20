import { describe, expect, it } from 'vitest';
import { currentElection, type Election } from '../src/elections';
import { eligible, sainteLague } from '../src/seats';

describe('sainteLague', () => {
  it('distributes all seats proportionally', () => {
    const s = sainteLague({ A: 40, B: 35, C: 25 }, 100);
    expect(s).toEqual({ A: 40, B: 35, C: 25 });
  });
  it('rounds by highest averages', () => {
    const s = sainteLague({ A: 50, B: 30, C: 20 }, 7);
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(7);
    expect(s.A).toBe(4);
  });
  it('drops parties below 5 % and Sonstige', () => {
    expect(Object.keys(eligible([{ party: 'A', value: 30 }, { party: 'B', value: 4.5 }, { party: 'Sonstige', value: 9 }]))).toEqual(['A']);
  });
});

describe('currentElection', () => {
  const list: Election[] = [{ id: 'x', name: 'Testwahl', date: '2027-04-18', kind: 'land', colors: ['#000'], results: [] }];
  const at = (s: string) => new Date(s).getTime();
  it('is quiet long before', () => expect(currentElection(at('2027-04-10T12:00:00'), list)).toBeNull());
  it('announces three days before', () => expect(currentElection(at('2027-04-15T12:00:00'), list)).toMatchObject({ phase: 'soon', days: 3 }));
  it('is live on the day', () => expect(currentElection(at('2027-04-18T19:00:00'), list)?.phase).toBe('today'));
  it('shows results after', () => expect(currentElection(at('2027-04-20T09:00:00'), list)?.phase).toBe('after'));
  it('ends after three days', () => expect(currentElection(at('2027-04-22T09:00:00'), list)).toBeNull());
});

import { stateName } from '../src/components/Polls';
describe('stateName', () => {
  it('keeps Sachsen and Sachsen-Anhalt apart', () => {
    expect(stateName({ name: 'Sachsen-Anhalt', shortcut: 'Sachsen-Anhalt' })).toBe('Sachsen-Anhalt');
    expect(stateName({ name: 'Landtag Sachsen-Anhalt', shortcut: 'LSA' })).toBe('Sachsen-Anhalt');
    expect(stateName({ name: 'Sachsen', shortcut: 'Sachsen' })).toBe('Sachsen');
    expect(stateName({ name: 'Bundestag', shortcut: 'Bundestag' })).toBeUndefined();
  });
});
