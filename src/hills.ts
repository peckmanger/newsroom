import raw from './data/hills.json';
import type { Hill } from './hillinfo';

/**
 * The four hills of the Vierschanzentournee as 3D models. Profile and tower heights come from each hill's published
 * measurements (skisprungschanzen.com, 2026); the land around them is real terrain (Terrain Tiles on AWS), see
 * scripts/build-sport-maps.py. Towers are simplified by hand from their basic shape; trees are placed freely.
 */
const RAD = Math.PI / 180;
type P2 = [number, number];
type V3 = [number, number, number];

export interface Profile { inrun: P2[]; landing: P2[]; /** Point on the slope at a jump length. */ at: (m: number) => P2; bottom: number }

/** Side view with the edge of the take-off at 0/0; x runs along the jump, y is height. */
export function profileOf(h: Hill): Profile {
  // Inrun, from the edge upwards: straight table, curve, straight slope.
  const inrun: P2[] = [[0, 0]];
  let x = 0, y = 0;
  const step = 1.5;
  const curve = 92 * (h.gamma - h.alpha) * RAD;
  for (let s = step; s <= h.inrun + h.table; s += step) {
    const a = s < h.table ? h.alpha : Math.min(h.gamma, h.alpha + ((s - h.table) / curve) * (h.gamma - h.alpha));
    x -= Math.cos(a * RAD) * step;
    y += Math.sin(a * RAD) * step;
    inrun.push([x, y]);
  }
  inrun.reverse();
  // Landing slope: a cubic from below the edge to the K point, then the curve out to the flat.
  const phi = Math.atan(0.56 + (h.beta - 33) * 0.008);
  const kx = h.k * Math.cos(phi), ky = -h.k * Math.sin(phi);
  const landing: P2[] = [];
  const m0 = -Math.tan(6 * RAD) * kx, m1 = -Math.tan(h.beta * RAD) * kx;
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const t = i / n, t2 = t * t, t3 = t2 * t;
    landing.push([t * kx, (2 * t3 - 3 * t2 + 1) * -h.lift + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * ky + (t3 - t2) * m1]);
  }
  [x, y] = landing[n];
  let a = h.beta;
  const flat = h.hs - h.k;
  for (let s = 0; a > 0.2; s += step) {
    a = s < flat ? h.beta - (s / flat) * 3 : a - (step / 105) / RAD;
    x += Math.cos(a * RAD) * step;
    y -= Math.sin(a * RAD) * step;
    landing.push([x, y]);
  }
  const bottom = y;
  const rise = h.id === 'innsbruck' ? 9 : 2;
  for (let s = 0; s < 80; s += 4) landing.push([x + s + 4, bottom + rise * ((s + 4) / 80) ** 2]);
  const at = (m: number): P2 => {
    for (let i = 1; i < landing.length; i++) {
      const d = Math.hypot(...landing[i]);
      if (d >= m) {
        const d0 = Math.hypot(...landing[i - 1]);
        const f = (m - d0) / (d - d0 || 1);
        return [landing[i - 1][0] + f * (landing[i][0] - landing[i - 1][0]), landing[i - 1][1] + f * (landing[i][1] - landing[i - 1][1])];
      }
    }
    return landing[landing.length - 1];
  };
  return { inrun, landing, at, bottom };
}

/** A flight as a smooth line from the edge to the landing point; drawn, not measured. */
export function flight(p: Profile, metres: number): P2[] {
  const [ex, ey] = p.at(metres);
  const out: P2[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    // Leaves the edge slightly downwards and lands a little flatter than the slope.
    out.push([ex * t, ey * (0.3 * t + 0.7 * t * t)]);
  }
  return out;
}

const yAt = (line: P2[], x: number) => {
  if (x <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) if (x <= line[i][0]) { const [a, b] = [line[i - 1], line[i]]; return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]); }
  return line[line.length - 1][1];
};

export interface Model { vertices: Float32Array; count: number; centre: V3; radius: number; profile: Profile }

const hex = (c: string): V3 => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as V3;
const smoothstep = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Builds the triangles: position, normal and colour per corner, glow in the last value. */
export function buildModel(h: Hill): Model {
  const g = (raw as Record<string, { length: number; x0: number; z0: number; n: number; step: number; base: number; h: string }>)[h.id];
  const bytes = Uint8Array.from(atob(g.h), (c) => c.charCodeAt(0));
  const dem = new Uint16Array(bytes.buffer);
  const p = profileOf(h);
  const out: number[] = [];
  const tri = (a: V3, b: V3, c: V3, col: V3, glow = 0) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const q of [a, b, c]) out.push(q[0], q[1], q[2], nx / l, ny / l, nz / l, col[0], col[1], col[2], glow);
  };
  const quad = (a: V3, b: V3, c: V3, d: V3, col: V3, glow = 0) => { tri(a, b, c, col, glow); tri(a, c, d, col, glow); };

  const start = p.inrun[0][0];
  const flatFrom = p.landing[p.landing.length - 21][0];
  // Terrain in the model's coordinates: along the axis the lowest ground is where the outrun ends.
  const axis = (g.n - 1) / 2;
  let low = Infinity;
  for (let i = 0; i < g.n; i++) { const x = g.x0 + i * g.step + start; if (x > 20) low = Math.min(low, dem[i * g.n + axis] / 10); }
  const ground = (i: number, j: number) => dem[i * g.n + j] / 10 - low + p.bottom;
  const X = (i: number) => g.x0 + i * g.step + start;
  const Z = (j: number) => g.z0 + j * g.step;
  const half = (x: number) => (x < 0 ? 4 : x < 30 ? 5 + x / 10 : x < flatFrom ? 8 + ((x - 30) / (flatFrom - 30)) * 9 : 17 + Math.min(16, (x - flatFrom) / 2.4));
  const endX = p.landing[p.landing.length - 1][0];
  const H: number[] = [];
  for (let i = 0; i < g.n; i++) for (let j = 0; j < g.n; j++) {
    const x = X(i), z = Math.abs(Z(j));
    let y = ground(i, j);
    if (x > 2 && x < endX + 25) {
      const wanted = yAt(p.landing, Math.min(x, endX)) - 0.9;
      const k = smoothstep(half(x) + 3, half(x) + 46, z) ;
      y = wanted * (1 - k) + y * k;
    } else if (x <= 2) {
      const top = yAt(p.inrun, Math.max(x, start));
      const under = h.style === 'slope' ? top - 1.1 : Math.min(y, top - 5);
      const k = smoothstep(8, h.style === 'slope' ? 44 : h.style === 'column' ? 75 : 40, z);
      const fade = h.style === 'slope' ? smoothstep(start - 45, start - 4, x) : 1;
      y = y + (under - y) * (1 - k) * fade;
    }
    H.push(y);
  }
  const hAt = (x: number, z: number) => {
    const fi = Math.max(0, Math.min(g.n - 1.001, (x - X(0)) / g.step)), fj = Math.max(0, Math.min(g.n - 1.001, (z - Z(0)) / g.step));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    return H[i * g.n + j] * (1 - u) * (1 - v) + H[(i + 1) * g.n + j] * u * (1 - v) + H[i * g.n + j + 1] * (1 - u) * v + H[(i + 1) * g.n + j + 1] * u * v;
  };
  let seed = h.k * 7919 + h.hs;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  // A round piece of land with a skirt below its edge.
  const cx = (start + endX) / 2, R = Math.min(g.x0 + g.step * (g.n - 1) / 2 + g.step * (g.n - 1) / 2, g.step * axis) - 4;
  const mid = X(axis);
  const inside = (x: number, z: number) => Math.hypot(x - mid, z) < R;
  const snow = hex('#c3d3e4'), rock = hex('#76899d');
  const floor = Math.min(...H) - 14;
  for (let i = 0; i < g.n - 1; i++) for (let j = 0; j < g.n - 1; j++) {
    const c: V3[] = [[X(i), H[i * g.n + j], Z(j)], [X(i), H[i * g.n + j + 1], Z(j + 1)], [X(i + 1), H[(i + 1) * g.n + j + 1], Z(j + 1)], [X(i + 1), H[(i + 1) * g.n + j], Z(j)]];
    if (!c.every((q) => inside(q[0], q[2]))) continue;
    const steep = Math.max(...c.map((q) => q[1])) - Math.min(...c.map((q) => q[1]));
    const mix = smoothstep(7, 13, steep) * 0.7;
    const col = snow.map((s, k) => s * (1 - mix) + rock[k] * mix) as V3;
    quad(c[0], c[1], c[2], c[3], col);
    for (const [a, b, di, dj] of [[0, 1, -1, 0], [1, 2, 0, 1], [2, 3, 1, 0], [3, 0, 0, -1]] as const) {
      const n = [X(i + di), X(i + di + 1)], m = [Z(j + dj), Z(j + dj + 1)];
      if (n.every((x) => m.every((z) => inside(x, z)))) continue;
      quad(c[b], c[a], [c[a][0], floor, c[a][2]], [c[b][0], floor, c[b][2]], hex('#5d7488'));
    }
  }
  // Trees on the slopes beside the hill.
  const green = hex('#2c5a49'), dark = hex('#21463c'), tip = hex('#cfe0e6');
  for (let n = 0; n < 5200; n++) {
    const x = X(0) + rnd() * g.step * (g.n - 1), z = Z(0) + rnd() * g.step * (g.n - 1);
    if (!inside(x * 1.0, z * 1.03)) continue;
    const clear = x < start - 6 ? 14 : x < 0 ? 24 : half(x) + 13;
    if (Math.abs(z) < clear && x > start - 22 && x < endX + 30) continue;
    const slope = Math.hypot(hAt(x + 6, z) - hAt(x - 6, z), hAt(x, z + 6) - hAt(x, z - 6)) / 12;
    // Woods grow in patches and hardly on the valley floor.
    const patch = Math.sin(x / 31 + h.k) + Math.sin(z / 23 + h.hs) + Math.sin((x + z) / 47);
    if (slope < 0.16 || rnd() > 0.35 + patch * 0.3 + slope * 0.5) continue;
    const y = hAt(x, z) - 0.6, t = 6 + rnd() * 6, w = t * 0.21, turn = rnd() * 2;
    const c = rnd() < 0.5 ? green : dark;
    for (let k = 0; k < 5; k++) {
      const a0 = turn + (k / 5) * 2 * Math.PI, a1 = turn + ((k + 1) / 5) * 2 * Math.PI;
      const lerp = 0.62;
      const A: V3 = [x + Math.cos(a0) * w, y, z + Math.sin(a0) * w], B: V3 = [x + Math.cos(a1) * w, y, z + Math.sin(a1) * w];
      const C: V3 = [x + Math.cos(a1) * w * (1 - lerp), y + t * lerp, z + Math.sin(a1) * w * (1 - lerp)], D: V3 = [x + Math.cos(a0) * w * (1 - lerp), y + t * lerp, z + Math.sin(a0) * w * (1 - lerp)];
      quad(B, A, D, C, c);
      tri(C, D, [x, y + t, z], tip);
    }
  }
  const ribbon = (line: P2[], w: (x: number) => number, lift: number, col: V3, from = -Infinity, to = Infinity, glow = 0, offset = 0) => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      if (b[0] < from || a[0] > to) continue;
      quad([a[0], a[1] + lift, offset - w(a[0])], [a[0], a[1] + lift, offset + w(a[0])], [b[0], b[1] + lift, offset + w(b[0])], [b[0], b[1] + lift, offset - w(b[0])], col, glow);
    }
  };
  const box = (c: V3, s: V3, col: V3, glow = 0, top: V3 = [1, 0, 1]) => {
    const q = (sx: number, sy: number, sz: number): V3 => [c[0] + sx * s[0] * (sy > 0 ? top[0] : 1), c[1] + sy * s[1], c[2] + sz * s[2] * (sy > 0 ? top[2] : 1)];
    quad(q(-1, 1, -1), q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), col, glow);
    quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), col, glow);
    quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), col, glow);
    quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), col, glow);
    quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), col, glow);
  };
  const beam = (a: V3, b: V3, r: number, col: V3) => {
    // A square bar between two points, wide enough to read as a strut.
    const up: P2 = [r, r];
    quad([a[0] - up[0], a[1], a[2] - r], [a[0] - up[0], a[1], a[2] + r], [b[0] - up[0], b[1], b[2] + r], [b[0] - up[0], b[1], b[2] - r], col);
    quad([a[0] + up[0], a[1], a[2] + r], [a[0] + up[0], a[1], a[2] - r], [b[0] + up[0], b[1], b[2] - r], [b[0] + up[0], b[1], b[2] + r], col);
    quad([a[0] - r, a[1], a[2] + r], [a[0] + r, a[1], a[2] + r], [b[0] + r, b[1], b[2] + r], [b[0] - r, b[1], b[2] + r], col);
    quad([a[0] + r, a[1], a[2] - r], [a[0] - r, a[1], a[2] - r], [b[0] - r, b[1], b[2] - r], [b[0] + r, b[1], b[2] - r], col);
  };

  // Landing slope with its marks.
  const white = hex('#ffffff'), blue = hex('#2563eb'), red = hex('#e11d48'), greenLine = hex('#16a34a');
  ribbon(p.landing, half, 0.3, white, 0, Infinity, 0.45);
  const across = (m: number, col: V3, width = 1) => {
    const [x, y] = p.at(m), [x1, y1] = p.at(m + width);
    const w = half(x) - 0.6;
    quad([x, y + 0.55, -w], [x, y + 0.55, w], [x1, y1 + 0.55, w], [x1, y1 + 0.55, -w], col, 0.5);
  };
  for (let m = 60; m < h.hs; m += 10) if (Math.abs(m - h.k) > 3) across(m, blue, 0.45);
  across(h.k, red, 1.3);
  across(h.hs, greenLine, 1.3);

  // The edge rows of small firs that mark the slope.
  for (const s of [-1, 1]) for (let m = 40; m < h.hs + 14; m += 5) { const [x, y] = p.at(m); box([x, y + 0.9, s * (half(x) - 0.4)], [0.35, 0.7, 0.35], m <= h.k ? hex('#1e40af') : red, 0.2); }
  // Board around the outrun.
  for (const s of [-1, 1]) for (let i = p.landing.length - 20; i < p.landing.length; i++) {
    const [a, b] = [p.landing[i - 1], p.landing[i]];
    const za = s * half(a[0]), zb = s * half(b[0]);
    const f: V3[] = [[a[0], a[1], za], [b[0], b[1], zb], [b[0], b[1] + 2, zb], [a[0], a[1] + 2, za]];
    if (s > 0) quad(f[0], f[1], f[2], f[3], hex('#1d4e89')); else quad(f[1], f[0], f[3], f[2], hex('#1d4e89'));
    if (s > 0) quad(f[1], f[0], f[3], f[2], hex('#1d4e89')); else quad(f[0], f[1], f[2], f[3], hex('#1d4e89'));
  }

  // Inrun and tower.
  const steel = hex('#7d93a8'), concrete = hex('#c3ccd4'), glass = hex('#8fd3ff'), deep = hex('#3f566d');
  const wide = h.style === 'wing' ? 3.4 : 2.9;
  const thick = (x: number) => (h.style === 'slope' ? 1.6 : h.style === 'wing' ? 3 + 3.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - start) / -start)) ** 0.8) : h.style === 'column' ? 2.2 : 3.2);
  for (let i = 1; i < p.inrun.length; i++) {
    const [a, b] = [p.inrun[i - 1], p.inrun[i]];
    const [ta, tb] = [thick(a[0]), thick(b[0])];
    const wall = h.style === 'wing' ? hex(i % 2 ? '#bfe0f5' : '#a9d3ee') : h.style === 'column' ? concrete : h.style === 'slope' ? hex('#a98b6d') : hex(i % 4 < 2 ? '#8ea4b8' : '#7b92a7');
    const glow = h.style === 'wing' ? 0.35 : 0;
    quad([a[0], a[1], wide], [b[0], b[1], wide], [b[0], b[1] + 0.9, wide], [a[0], a[1] + 0.9, wide], hex('#dce6ee'));
    quad([b[0], b[1], -wide], [a[0], a[1], -wide], [a[0], a[1] + 0.9, -wide], [b[0], b[1] + 0.9, -wide], hex('#dce6ee'));
    quad([a[0], a[1] - ta, wide], [b[0], b[1] - tb, wide], [b[0], b[1], wide], [a[0], a[1], wide], wall, glow);
    quad([b[0], b[1] - tb, -wide], [a[0], a[1] - ta, -wide], [a[0], a[1], -wide], [b[0], b[1], -wide], wall, glow);
    quad([a[0], a[1] - ta, -wide], [b[0], b[1] - tb, -wide], [b[0], b[1] - tb, wide], [a[0], a[1] - ta, wide], deep);
  }
  ribbon(p.inrun, () => wide, 0.05, white, -Infinity, 0.1, 0.15);
  for (const z of [-0.45, 0.45]) ribbon(p.inrun, () => 0.12, 0.2, hex('#4b86c2'), -Infinity, 0.1, 0.1, z);
  const lip = p.inrun[p.inrun.length - 1];
  quad([lip[0], lip[1] - h.lift, -wide], [lip[0], lip[1] - h.lift, wide], [lip[0], lip[1], wide], [lip[0], lip[1], -wide], deep);
  // The take-off table stands on a solid base.
  box([-h.table / 2 - 1, -h.lift / 2 - 2.6, 0], [h.table / 2 + 1, h.lift / 2 + 1.4, wide], concrete);
  const top = p.inrun[0];
  const under = hAt(start, 0);
  const legs = (at: number, spread: number, r: number, col: V3, lean = 0) => {
    const x = start * at, y = yAt(p.inrun, x) - thick(x);
    for (const s of [-1, 1]) { const gx = x + lean, gy = hAt(gx, s * spread) - 1; if (y - gy > 1) beam([gx, gy, s * spread], [x, y, s * (wide - 0.6)], r, col); }
  };
  if (h.style === 'pylons') {
    for (const at of [0.28, 0.5, 0.74]) legs(at, 3.6, 0.55, steel, 1.5);
    const height = top[1] + 5 - under;
    box([start - 3.2, under + height / 2 - 1, 0], [2.6, height / 2 + 1, 3.4], hex('#94a9bb'));
    for (let y = under + 5; y < top[1]; y += 5) box([start - 3.2, y, 0], [2.7, 0.35, 3.5], deep);
    box([start - 2.6, top[1] + 5.6, 0], [4, 1.8, 4.2], glass, 0.55);
    box([start - 2.6, top[1] + 7.8, 0], [4.6, 0.4, 4.8], hex('#e8eef3'));
  } else if (h.style === 'wing') {
    legs(0.42, 4.4, 1.2, hex('#b8c8d6'), 7);
    legs(0.6, 4.2, 0.8, hex('#b8c8d6'), 14);
    box([start - 1.5, top[1] + 1.6, 0], [3, 2.6, 3.6], hex('#cfe8f7'), 0.5);
    box([start - 3.5, top[1] - 2.2, 0], [1.4, 3.2, 3.3], hex('#a9d3ee'), 0.35);
  } else if (h.style === 'column') {
    const base = under - 1, head = top[1] + 1;
    box([start - 6, (base + head) / 2, 0], [3.5, (head - base) / 2, 3.5], concrete);
    // The head: terrace, glazed café and roof, wider than the shaft and leaning towards the valley.
    box([start - 5, head + 1.2, 0], [6, 1.2, 5.2], hex('#e3e9ee'), 0, [1.18, 0, 1.12]);
    box([start - 5, head + 4.2, 0], [6.6, 1.8, 5.4], glass, 0.6);
    box([start - 4.6, head + 6.7, 0], [7.4, 0.7, 6], hex('#f1f5f8'));
    box([start - 7, head + 9.2, 0], [2.6, 1.8, 2.6], concrete);
    legs(0.45, 2.4, 0.9, concrete, 0);
  } else {
    box([start - 3, top[1] + 1.6, 0], [2.6, 2.4, 3.4], hex('#a9744f'), 0.1);
    box([start - 3, top[1] + 4.4, 0], [3.2, 0.4, 4], hex('#eef5fb'));
    box([-34, yAt(p.inrun, -34) + 1.6, 8.6], [4, 3.4, 2.2], hex('#a9744f'), 0.1);
    box([-34, yAt(p.inrun, -34) + 5.3, 8.6], [4.5, 0.35, 2.7], hex('#eef5fb'));
  }
  // Judges' tower beside the landing slope.
  const jx = p.at(h.k * 0.8)[0], jz = -(half(jx) + 11), jy = hAt(jx, jz);
  box([jx, jy + 6, jz], [6, 7, 2.6], hex('#b9c6d1'));
  box([jx, jy + 10.6, jz + 2.7], [5.6, 1.4, 0.2], glass, 0.6);
  void cx;
  return { vertices: new Float32Array(out), count: out.length / 10, centre: [(start * 0.75 + flatFrom) / 2, (top[1] + p.bottom) / 2, 0], radius: 172, profile: p };
}
