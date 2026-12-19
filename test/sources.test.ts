import { describe, expect, it } from 'vitest';
import { LANGUAGES, SOURCES } from '../src/sources';

describe('sources', () => {
  it('only uses German and English sources', () => {
    expect(SOURCES.every((s) => LANGUAGES.includes(s.lang))).toBe(true);
  });
  it('has unique ids', () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
  });
});

import { readFileSync } from 'node:fs';

describe('feed proxy allowlist', () => {
  it('covers every source host', () => {
    const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
    for (const s of SOURCES) expect(worker).toContain(`'${new URL(s.url).hostname}'`);
  });
});
