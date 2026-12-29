import { describe, expect, it } from 'vitest';
import { LANGUAGES, SOURCES } from '../src/sources';
import { SPORT_FEEDS } from '../src/sportfeeds';

describe('sources', () => {
  it('only uses German and English sources', () => {
    expect(SOURCES.every((s) => LANGUAGES.includes(s.lang))).toBe(true);
  });
  it('has unique ids', () => {
    const all = [...SOURCES, ...SPORT_FEEDS];
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  });
});

import { readFileSync } from 'node:fs';

describe('feed proxy allowlist', () => {
  it('covers every source host', () => {
    const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
    for (const s of [...SOURCES, ...SPORT_FEEDS]) expect(worker).toContain(`'${new URL(s.url).hostname}'`);
  });
});
