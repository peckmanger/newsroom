// Draws the app icons (black tile with three white feed lines) as PNGs, with no image libraries.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function icon(size, rounded) {
  const bg = [0x11, 0x11, 0x11];
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = rounded ? size * 0.22 : 0;
  // Three bars: full, full, two-thirds. Thickness 9% of size, rounded ends.
  const bars = [
    [0.24, 0.76, 0.33],
    [0.24, 0.76, 0.5],
    [0.24, 0.58, 0.67]
  ];
  const t = size * 0.045;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      // Rounded tile mask.
      let inside = true;
      if (r) {
        const cx = x < r ? r : x > size - r ? size - r : x;
        const cy = y < r ? r : y > size - r ? size - r : y;
        inside = (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
      }
      let white = false;
      for (const [x0, x1, yc] of bars) {
        const px = Math.min(Math.max(x, x0 * size), x1 * size);
        if ((x - px) ** 2 + (y - yc * size) ** 2 <= t * t) white = true;
      }
      const c = white ? [255, 255, 255] : bg;
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; raw[i + 3] = inside ? 255 : 0;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
  ]);
}

// iOS rounds the home screen icon itself, so the touch icon and maskable icon are square.
writeFileSync('public/apple-touch-icon.png', icon(180, false));
writeFileSync('public/icon-192.png', icon(192, false));
writeFileSync('public/icon-512.png', icon(512, false));
writeFileSync('public/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#111111"/><path d="M24 33H76M24 50H76M24 67H58" stroke="#fff" stroke-width="9" stroke-linecap="round"/></svg>\n`);
console.log('icons written');
