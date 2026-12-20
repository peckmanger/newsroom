/**
 * Optional access code. The build puts a salted PBKDF2 hash of the code into the app (see vite.config.ts);
 * the app asks for the code once per device and remembers the hash.
 *
 * This is a soft gate: it keeps strangers out of the app, but the app files and the headline copies on
 * GitHub Pages stay publicly reachable for anyone who looks for them.
 */
const HASH: string = import.meta.env.VITE_ACCESS_HASH ?? '';
const KEY = 'nr.access';

export const gateEnabled = () => !!HASH;
export const isUnlocked = () => !HASH || localStorage.getItem(KEY) === HASH;

export async function hashCode(code: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('newsroom-access-v1'), iterations: 210000, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function unlock(code: string): Promise<boolean> {
  if ((await hashCode(code)) !== HASH) return false;
  localStorage.setItem(KEY, HASH);
  return true;
}
