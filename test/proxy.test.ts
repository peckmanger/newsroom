import { describe, expect, it } from 'vitest';
import { cleanProxy } from '../src/feeds';

describe('proxy setting', () => {
  it('accepts a worker address', () => {
    expect(cleanProxy(' https://newsroom-proxy.paul.workers.dev ')).toBe('https://newsroom-proxy.paul.workers.dev/');
  });
  it('ignores feed addresses, plain words and http', () => {
    expect(cleanProxy('https://feeds.bbci.co.uk/news/world/rss.xml')).toBe('');
    expect(cleanProxy('BBC')).toBe('');
    expect(cleanProxy('http://example.workers.dev')).toBe('');
    expect(cleanProxy('')).toBe('');
  });
});
