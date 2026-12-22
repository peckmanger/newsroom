/**
 * Locks the feed copies with the access code. Used by the build scripts (Node) and by the app, so both
 * sides always agree. Only Web Crypto and compression streams, which Node and Safari 16.4+ both have.
 *
 * code --PBKDF2--> master key (stays on the device) --HMAC--> AES key for the copies
 *                                                   --HMAC--> check value (public, in the app)
 * The check value only tells whether a code is right. It does not lead back to the master key.
 */
const ITERATIONS = 600_000;
const SALT = 'newsroom-access-v2';
const enc = new TextEncoder();

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));

/** The master key for a code, as hex. Slow on purpose, to make guessing expensive. */
export async function masterKey(code: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', enc.encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(SALT), iterations: ITERATIONS, hash: 'SHA-256' }, base, 256));
}

async function derive(master: string, purpose: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', unhex(master), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(purpose));
}

/** Public value that tells whether a master key is the right one. */
export const checkValue = async (master: string) => hex(await derive(master, 'check'));

const aesKey = async (master: string) => crypto.subtle.importKey('raw', await derive(master, 'feeds'), 'AES-GCM', false, ['encrypt', 'decrypt']);

const pipe = (data: BlobPart, through: CompressionStream | DecompressionStream) => new Response(new Blob([data]).stream().pipeThrough(through));

/** Compresses and encrypts a text: 12 random bytes, then the AES-GCM result. `name` ties it to its file. */
export async function seal(master: string, name: string, text: string): Promise<Uint8Array> {
  const packed = await pipe(text, new CompressionStream('gzip')).arrayBuffer();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, await aesKey(master), packed));
  const out = new Uint8Array(iv.length + body.length);
  out.set(iv);
  out.set(body, iv.length);
  return out;
}

/** Reverses `seal`. Throws when the key is wrong or the file was changed. */
export async function open(master: string, name: string, data: ArrayBuffer): Promise<string> {
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12), additionalData: enc.encode(name) }, await aesKey(master), data.slice(12));
  return pipe(packed, new DecompressionStream('gzip')).text();
}
