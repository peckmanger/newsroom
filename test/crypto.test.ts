import { beforeAll, describe, expect, it } from 'vitest';
import { checkValue, masterKey, open, seal } from '../src/crypto';

const buffer = (b: Uint8Array) => b.slice().buffer as ArrayBuffer;

describe('encrypted feed copies', () => {
  let key = '', other = '';
  beforeAll(async () => {
    key = await masterKey('vier zufällige lange wörter');
    other = await masterKey('ein anderer code');
  });
  it('opens with the code, ignoring case and outer spaces', async () => {
    expect(await masterKey('  Vier Zufällige lange Wörter ')).toBe(key);
    expect(await open(key, 'bbc.xml', buffer(await seal(key, 'bbc.xml', 'Schlagzeile äöü')))).toBe('Schlagzeile äöü');
  });
  it('stays closed with a wrong code or under another name', async () => {
    const data = buffer(await seal(key, 'bbc.xml', 'Schlagzeile'));
    await expect(open(other, 'bbc.xml', data)).rejects.toThrow();
    await expect(open(key, 'zdf.xml', data)).rejects.toThrow();
  });
  it('does not open with the public check value', async () => {
    const check = await checkValue(key);
    expect(check).not.toBe(key);
    expect(await checkValue(check)).not.toBe(check);
    await expect(open(check, 'bbc.xml', buffer(await seal(key, 'bbc.xml', 'x')))).rejects.toThrow();
  });
  it('never repeats the same encrypted bytes', async () => {
    expect(await seal(key, 'a', 'x')).not.toEqual(await seal(key, 'a', 'x'));
  });
});
