import { beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../src/storage';

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) });
});

describe('settings of people who already use the app', () => {
  it('switches the NZZ and Sportschau on once, keeps weather off and starts without favourites', () => {
    data.set('nr.settings', JSON.stringify({ homeSources: ['tagesschau'], tabSources: ['tagesschau'], sourcesVersion: 4 }));
    const s = store.settings();
    expect(s.homeSources).toEqual(['tagesschau', 'sportschau', 'nzz']);
    expect(s.tabSources).toEqual(['tagesschau', 'sportschau', 'nzz']);
    expect(s.showWeather).toBe(false);
    expect(s.favorites).toEqual([]);
    store.setSettings({ homeSources: ['tagesschau'] });
    expect(store.settings().homeSources).toEqual(['tagesschau']);
  });
});
