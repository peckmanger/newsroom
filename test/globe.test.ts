import { describe, expect, it } from 'vitest';
import { cluster } from '../src/components/Globe';

const p = (id: string, x: number, n: number) => ({ id, x, y: 100, lon: 0, lat: 0, n, breaking: false });

describe('globe clusters', () => {
  it('merges overlapping countries into one bigger dot', () => {
    const d = cluster([p('de', 100, 9), p('at', 118, 4), p('fr', 200, 2)], 1);
    expect(d).toHaveLength(2);
    expect(d[0].ids).toEqual(['de', 'at']);
    expect(d[0].n).toBe(13);
  });
  it('splits them again when zoomed in far enough', () => {
    // At zoom 3 the same countries are three times further apart on screen.
    expect(cluster([p('de', 300, 9), p('at', 354, 4)], 3)).toHaveLength(2);
  });
});
