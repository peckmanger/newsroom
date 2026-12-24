import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceOf, skipInstallPage, wantsInstallPage } from '../src/install';

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});

describe('install page', () => {
  it('opens on the first start in a browser, until it is skipped', () => {
    expect(wantsInstallPage(false)).toBe(true);
    skipInstallPage();
    expect(wantsInstallPage(false)).toBe(false);
  });
  it('stays away in the installed app and on devices that have used a code', () => {
    expect(wantsInstallPage(true)).toBe(false);
    data.set('nr.key', 'old');
    expect(wantsInstallPage(false)).toBe(false);
  });
  it('knows the device', () => {
    const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
    expect(deviceOf(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) ${safari}`, 5)).toBe('iphone');
    expect(deviceOf(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`, 5)).toBe('ipad');
    expect(deviceOf(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`, 0)).toBe('mac-safari');
    expect(deviceOf('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36', 5)).toBe('android');
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 0)).toBe('chromium');
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', 0)).toBe('other');
  });
});
