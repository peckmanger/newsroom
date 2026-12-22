import { checkValue, masterKey, open } from './crypto';

/**
 * Access code. The build encrypts the feed copies and the search archive with a key made from the code
 * (see src/crypto.ts); the app asks for the code once per device and keeps the key there.
 *
 * The app holds only a check value. Knowing it opens nothing: without the code the copies stay unreadable.
 * The app's own code and the open data (polls, front line, energy, rail, symbol pictures) are public.
 */
const CHECK: string = import.meta.env.VITE_ACCESS_CHECK ?? '';
const KEY = 'nr.key';

export const gateEnabled = () => !!CHECK;

/** True when this device holds the key for the current code. */
export async function isUnlocked(): Promise<boolean> {
  if (!CHECK) return true;
  localStorage.removeItem('nr.access'); // from the earlier code check, which protected nothing
  const master = localStorage.getItem(KEY);
  return !!master && (await checkValue(master)) === CHECK;
}

export async function unlock(code: string): Promise<boolean> {
  const master = await masterKey(code);
  if ((await checkValue(master)) !== CHECK) return false;
  localStorage.setItem(KEY, master);
  return true;
}

/** Address of a feed copy: encrypted (.enc) when an access code is set, plain otherwise (local development). */
export const copyUrl = (name: string) => `${import.meta.env.BASE_URL}feeds/${CHECK ? `${name}.enc` : name}`;

/** Reads the body of a feed copy, decrypting it when an access code is set. */
export async function readCopy(name: string, res: Response): Promise<string> {
  if (!CHECK) return res.text();
  const master = localStorage.getItem(KEY);
  if (!master) throw new Error('Zugangscode fehlt');
  return open(master, name, await res.arrayBuffer());
}
