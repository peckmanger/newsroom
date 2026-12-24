/** Set once the install page was skipped, so it does not come back on this device. */
const SEEN = 'nr.install';

/**
 * The install page opens only on the very first start in a browser: not inside the installed app,
 * not after "Im Browser weiter", and not on a device that has already used an access code.
 */
export const wantsInstallPage = (installed: boolean): boolean =>
  !installed && !localStorage.getItem(SEEN) && !localStorage.getItem('nr.key');

export const skipInstallPage = () => localStorage.setItem(SEEN, '1');

export type Device = 'iphone' | 'ipad' | 'android' | 'mac-safari' | 'chromium' | 'other';

/** Which way of installing fits this browser. */
export function deviceOf(ua: string, touchPoints: number): Device {
  if (/iP(hone|od)/.test(ua)) return 'iphone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ipad';
  if (/Android/.test(ua)) return 'android';
  if (/Chrome\//.test(ua)) return 'chromium';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Firefox/.test(ua)) return 'mac-safari';
  return 'other';
}
