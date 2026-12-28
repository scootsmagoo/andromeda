import * as THREE from 'three';
import { TAU, clamp } from '../core/math';
import { Noise } from '../core/noise';
import { Rng } from '../core/rng';
import { S, moundAt, type Art, type Mound, type Piece } from '../universe/ruinplan';
import type { PlanetType } from '../universe/types';
import { patchLit, type LitUniforms } from './lit';
import type { World } from './world';

/** The surveyors' stone: shapes out of a plan's pieces, one material for all of it, and the carving. Ruins, shrines and vaults share it. */

type Rgb3 = readonly [number, number, number];
interface Look { pale: Rgb3; dark: Rgb3; slab: Rgb3; /** What settles on ledges, and how much of it. */ cover: Rgb3; lie: number }
/** By sort of world. Whatever was nearest to hand, cut square. */
const LOOKS: Partial<Record<PlanetType, Look>> = {
  terran: { pale: [0.34, 0.31, 0.25], dark: [0.06, 0.062, 0.066], slab: [0.12, 0.125, 0.13], cover: [0.075, 0.115, 0.03], lie: 0.75 },
  ocean: { pale: [0.4, 0.37, 0.3], dark: [0.055, 0.062, 0.07], slab: [0.12, 0.13, 0.14], cover: [0.07, 0.12, 0.05], lie: 0.7 },
  desert: { pale: [0.42, 0.28, 0.16], dark: [0.075, 0.055, 0.045], slab: [0.17, 0.12, 0.085], cover: [0.42, 0.29, 0.16], lie: 0.85 },
  ice: { pale: [0.27, 0.31, 0.36], dark: [0.04, 0.05, 0.064], slab: [0.1, 0.12, 0.145], cover: [0.72, 0.78, 0.84], lie: 1 },
  barren: { pale: [0.25, 0.235, 0.215], dark: [0.045, 0.045, 0.048], slab: [0.11, 0.108, 0.105], cover: [0.2, 0.185, 0.165], lie: 0.7 },
  molten: { pale: [0.13, 0.115, 0.11], dark: [0.03, 0.028, 0.03], slab: [0.075, 0.07, 0.07], cover: [0.045, 0.042, 0.042], lie: 0.8 },
  toxic: { pale: [0.27, 0.27, 0.17], dark: [0.05, 0.056, 0.045], slab: [0.12, 0.13, 0.1], cover: [0.21, 0.23, 0.05], lie: 0.75 },
  exotic: { pale: [0.27, 0.23, 0.32], dark: [0.05, 0.045, 0.064], slab: [0.13, 0.11, 0.155], cover: [0.1, 0.2, 0.21], lie: 0.7 },
};
export const lookOf = (t: PlanetType): Look => LOOKS[t] ?? LOOKS.barren!;
/** Most channels of light a place can have. */
export const CHANNELS = 48;
/** Cold light, and warm. */
export const COLD: Rgb3 = [0.3, 0.86, 1], WARM: Rgb3 = [1, 0.62, 0.28];

// ---- Carving

const CELLS = 8;
const waveAt = (n: number) => (n < 4 ? 28 : 32) + n;
const cellOf = (art: Art): number => {
  if (art[0] === 'e' && art !== 'eye') return +art.slice(1);
  const i = ['dot', 'circle', 'eye', 'key', 'beam'].indexOf(art);
  if (i >= 0) return 12 + i;
  return art[0] === 'n' ? 16 + +art.slice(1) : waveAt(+art.slice(1));
};
let carved: { atlas: THREE.CanvasTexture; script: THREE.CanvasTexture } | null = null;
/** Signs, counts, waves and a chart on one sheet; writing, which repeats, on the other. Red is the cut, green a soft copy of it. Drawn once and kept. */
export function carving() {
  if (carved) return carved;
  const sheet = (n: number, draw: (g: CanvasRenderingContext2D) => void, wrap: boolean, soft: number) => {
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; }, a = mk(), g = a.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
    draw(g);
    const b = mk(), h = b.getContext('2d')!;
    h.fillStyle = '#000'; h.fillRect(0, 0, n, n); h.filter = `blur(${soft}px)`; h.drawImage(a, 0, 0); h.filter = 'none';
    const p = g.getImageData(0, 0, n, n), q = h.getImageData(0, 0, n, n);
    for (let i = 0; i < p.data.length; i += 4) { p.data[i + 1] = q.data[i]!; p.data[i + 2] = 0; }
    g.putImageData(p, 0, 0);
    const t = new THREE.CanvasTexture(a);
    t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const rng = new Rng(1507), line = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i]!, p[i + 1]!); else g.moveTo(p[0]!, p[1]!); g.stroke(); };
  const ring = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0, b = TAU) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }, dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const atlas = sheet(1024, (g) => {
    const C = 1024 / CELLS, on = (i: number, f: () => void) => { g.save(); g.translate(((i % CELLS) + 0.5) * C, (Math.floor(i / CELLS) + 0.5) * C); g.lineWidth = 7; f(); g.restore(); };
    // Twelve signs that nobody could take for one another.
    const signs: (() => void)[] = [
      () => { ring(g, 0, 0, 44); dot(g, 0, 0, 12); },
      () => { line(g, 0, -48, 42, 26, -42, 26, 0, -48); dot(g, 0, 4, 9); },
      () => { ring(g, 14, 0, 44, 0.9, TAU - 0.9); ring(g, 34, 0, 34, 1.35, TAU - 1.35); },
      () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; line(g, 0, 0, Math.cos(a) * 46, Math.sin(a) * 46); } },
      () => { for (const y of [-26, 0, 26]) { g.beginPath(); for (let x = -46; x <= 46; x += 4) g.lineTo(x, y + Math.sin(x * 0.11) * 9); g.stroke(); } },
      () => { line(g, -40, -40, 40, -40, 40, 40, -40, 40, -40, -40); line(g, -16, -16, 16, -16, 16, 16, -16, 16, -16, -16); },
      () => { line(g, 0, 48, 0, -44); line(g, -34, -12, 0, -46, 34, -12); line(g, -28, 22, 28, 22); },
      () => { ring(g, -20, 0, 26); ring(g, 20, 0, 26); },
      () => { line(g, 0, -48, 48, 0, 0, 48, -48, 0, 0, -48); line(g, 0, -48, 0, 48); },
      () => { ring(g, 0, -14, 28, Math.PI, TAU); line(g, -28, -14, -28, 44); line(g, 28, -14, 28, 44); line(g, -44, 44, 44, 44); dot(g, 0, 14, 9); },
      () => { g.beginPath(); for (let a = 0; a < 15; a += 0.2) g.lineTo(Math.cos(a) * (4 + a * 2.9), Math.sin(a) * (4 + a * 2.9)); g.stroke(); },
      () => { line(g, -40, -40, 0, 0, -40, 40); line(g, 40, -40, 0, 0, 40, 40); dot(g, 0, -34, 10); dot(g, 0, 34, 10); },
    ];
    signs.forEach((f, i) => on(i, f));
    on(12, () => dot(g, 0, 0, 40));
    on(13, () => { g.lineWidth = 5; ring(g, 0, 0, 60); });
    on(14, () => { g.beginPath(); g.moveTo(-52, 0); g.quadraticCurveTo(0, -52, 52, 0); g.quadraticCurveTo(0, 52, -52, 0); g.stroke(); ring(g, 0, 0, 17); dot(g, 0, 0, 8); });
    on(15, () => { line(g, -30, -50, 30, -50, 44, 14, 0, 50, -44, 14, -30, -50); line(g, 0, -28, 0, 20); ring(g, 0, -10, 15); });
    // Light coming in, meeting something, and going off to one side.
    on(16, () => { line(g, -56, 34, 0, 34); line(g, 0, 34, 0, -34); line(g, -13, -20, 0, -36, 13, -20); g.lineWidth = 12; line(g, -20, 54, 22, 12); });
    for (let n = 1; n <= 12; n++) on(16 + n, () => { const across = n > 9 ? 4 : n > 4 ? 3 : n > 1 ? 2 : 1, rows = Math.ceil(n / across), d = 30; for (let i = 0; i < n; i++) { const r = Math.floor(i / across), m = Math.min(across, n - r * across); dot(g, ((i % across) - (m - 1) / 2) * d, (r - (rows - 1) / 2) * d, 10.5); } });
    // Waves: the more of them, the higher the note. That many bars under them, for the hard of hearing.
    for (let n = 1; n <= 5; n++) on(waveAt(n), () => { g.beginPath(); for (let x = -50; x <= 50; x += 1.5) g.lineTo(x, -14 + Math.sin(((x + 50) / 100) * TAU * n) * 26); g.stroke(); for (let i = 0; i < n; i++) line(g, (i - (n - 1) / 2) * 17, 34, (i - (n - 1) / 2) * 17, 50); });
    // The chart: rings, stars, and lines between the ones they liked.
    g.save(); g.translate(256, 768); g.lineWidth = 4;
    for (const [r, w] of [[222, 5], [160, 3.5], [96, 3.5], [40, 3]] as const) { g.lineWidth = w; const a = rng.range(0, 6); ring(g, 0, 0, r, a, a + rng.range(4.6, 6.1)); }
    g.lineWidth = 3;
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, k = i % 6 ? 232 : 246; line(g, Math.cos(a) * 224, Math.sin(a) * 224, Math.cos(a) * k, Math.sin(a) * k); }
    const st = Array.from({ length: 26 }, () => { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 210; return [Math.cos(a) * r, Math.sin(a) * r] as const; });
    st.forEach((p, i) => { dot(g, p[0], p[1], i % 5 ? rng.range(3, 5) : 9); if (i % 4) { const q = st[i - 1]!; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 190) line(g, ...p, ...q); } });
    g.restore();
  }, false, 7);
  const script = sheet(512, (g) => {
    const signs = Array.from({ length: 16 }, () => { const a0 = rng.range(0, TAU), arc = rng.range(1.6, 5), r = rng.range(0.24, 0.42), stem = rng.int(0, 3), dots = rng.int(0, 3), da = rng.range(0, TAU), half = rng.chance(0.5) ? 1 : 0; return (x: number, y: number, s: number) => { ring(g, x, y, r * s, a0, a0 + arc); if (stem) { const a = (stem * Math.PI) / 4; line(g, x - Math.cos(a) * s * 0.48, y - Math.sin(a) * s * 0.48, x + Math.cos(a) * s * 0.48 * half, y + Math.sin(a) * s * 0.48 * half); } for (let i = 0; i < dots; i++) dot(g, x + Math.cos(da + i * 1.3) * s * 0.5, y + Math.sin(da + i * 1.3) * s * 0.5, s * 0.06); }; });
    g.lineWidth = 4.4;
    for (let c = 0; c < 8; c++) for (let r = 0; r < 9; r++) if (!rng.chance(0.09)) rng.pick(signs)(32 + c * 64, 28 + r * 56.9, rng.range(38, 46));
  }, true, 5);
  return (carved = { atlas, script });
}

// ---- Shapes

const n3 = new THREE.Vector3(), v3 = new THREE.Vector3(), E0 = new THREE.Euler(0, 0, 0, 'YXZ');
/** No courses on this. */
const PLAIN = -999;

/** Turns pieces into triangles. Metres of wherever the plan was drawn. */
export class StoneWork {
  private p: number[] = []; private n: number[] = []; private s: number[] = []; private u: number[] = []; private i: number[] = [];
  private noise: Noise; private rnd = 0; private kind = 0; private ch = -1; private m = new THREE.Matrix4();
  /** `ground` is what weathers the foot of a wall; without it there is no weather. */
  constructor(seed: number, private ground: ((x: number, z: number) => number) | null) { this.noise = new Noise(seed); }
  get empty() { return !this.i.length; }
  private start(k: number, x: number, y: number, z: number, r: number, rx = 0, rz = 0, ch = -1) {
    this.kind = k; this.ch = ch; this.rnd = Math.abs(Math.sin(x * 12.9 + z * 78.2 + y * 3.7) * 43758.5) % 1;
    this.m.makeRotationFromEuler(E0.set(rx, r, rz, 'YXZ')).setPosition(x, y, z);
  }
  /** A vertex in the piece's own metres. */
  private put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    v3.set(x, y, z).applyMatrix4(this.m); n3.set(nx, ny, nz).transformDirection(this.m);
    this.p.push(v3.x, v3.y, v3.z); this.n.push(n3.x, n3.y, n3.z);
    this.s.push(this.kind, this.rnd, this.ground ? v3.y - this.ground(v3.x, v3.z) : 9, this.ch); this.u.push(u, v);
    return this.p.length / 3 - 1;
  }
  private quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }

  /** A block round its own middle, bevelled, with the corners knocked about by `wear`. */
  private box(hx: number, hy: number, hz: number, bevel: number, wear: number, fine: number, course: boolean, at: readonly [number, number, number], skip = 0) {
    const b = Math.min(bevel, hx * 0.45, hy * 0.45, hz * 0.45), N = this.noise, off = [at[0] * 1.31, at[1] * 1.31, at[2] * 1.31];
    const line = (h: number) => { if (b <= 0) return [-h, h]; const n = Math.max(1, Math.min(26, Math.round((2 * (h - b)) / fine))), l = [-h]; for (let i = 0; i <= n; i++) l.push(-h + b + (2 * (h - b) * i) / n); l.push(h); return l; };
    const X = line(hx), Y = line(hy), Z = line(hz);
    const spot = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
      const cx = clamp(x, -hx + b, hx - b), cy = clamp(y, -hy + b, hy - b), cz = clamp(z, -hz + b, hz - b);
      let dx = x - cx, dy = y - cy, dz = z - cz, l = Math.hypot(dx, dy, dz);
      if (l > 1e-6) { dx /= l; dy /= l; dz /= l; } else { dx = nx; dy = ny; dz = nz; l = 0; }
      const edge = l > b * 1.2 ? 1 : 0, wx = x + off[0]!, wy = y + off[1]!, wz = z + off[2]!;
      // Faces have worn a little and edges a lot, in some places more than in others.
      const q = N.get(wx * 0.5, wy * 0.5, wz * 0.5), f = N.get(wx * 1.7, wy * 1.7, wz * 1.7), cut = wear * ((0.5 + 0.5 * f) * 0.05 + edge * Math.max(0, q * 0.9 + f * 0.35 + 0.1) * Math.min(0.62, Math.min(hx, hy, hz) * 0.7));
      return this.put(cx + dx * (b - cut), cy + dy * (b - cut), cz + dz * (b - cut), dx, dy, dz, course ? u : PLAIN, v);
    };
    const face = (A: number[], B: number[], f: (a: number, b: number) => number, flip: boolean) => {
      const s = this.p.length / 3; for (const a of A) for (const c of B) f(a, c);
      const w = B.length;
      for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j + 1 < w; j++) { const o = s + i * w + j; if (flip) this.quad(o, o + 1, o + w + 1, o + w); else this.quad(o, o + w, o + w + 1, o + 1); }
    };
    const h = at[1];
    face(X, Y, (x, y) => spot(x, y, hz, 0, 0, 1, x, y + h), false); face(X, Y, (x, y) => spot(x, y, -hz, 0, 0, -1, -x, y + h), true);
    face(Z, Y, (z, y) => spot(hx, y, z, 1, 0, 0, -z, y + h), true); face(Z, Y, (z, y) => spot(-hx, y, z, -1, 0, 0, z, y + h), false);
    face(X, Z, (x, z) => spot(x, hy, z, 0, 1, 0, x, z), true); if (!skip) face(X, Z, (x, z) => spot(x, -hy, z, 0, -1, 0, PLAIN, z), false);
  }

  piece(q: Piece) {
    if (q.t === 'block') {
      const big = q.sx * q.sy * q.sz, tilt = !!(q.rx || q.rz);
      // Tilted ones turn about their middle, as they would have.
      this.start(q.k, q.x, q.y + q.sy / 2, q.z, q.r, q.rx, q.rz);
      const course = !tilt && q.k !== S.slab && q.k !== S.void && Math.max(q.sx, q.sz) > 1.9 && (q.sy > 1.5 || q.k === S.pave);
      if (q.k === S.void) this.box(q.sx / 2, q.sy / 2, q.sz / 2, 0, 0, 99, false, [q.x, q.y, q.z]);
      else this.box(q.sx / 2, q.sy / 2, q.sz / 2, q.b ?? (big < 3 ? 0.07 : 0.11), q.wear, big < 3 ? 9 : big < 60 ? 1.3 : 2, course, [q.x, q.y + q.sy / 2, q.z], tilt ? 0 : 1);
    } else if (q.t === 'steps') {
      const n = Math.max(2, Math.round(q.drop / 0.29)), run = q.run / n, sl = q.drop / q.run, low = Math.min(q.lo, q.y - q.drop - 0.3);
      for (let i = 0; i < n; i++) {
        // Each tread is level with the ramp half way along it, so that feet and stone agree.
        const top = q.y - (i + 0.5) * run * sl, foot = Math.max(low, top - 1.1), z = (i + 0.5) * run, c = Math.cos(q.r), s = Math.sin(q.r), x = q.x + s * z, zz = q.z + c * z;
        this.start(q.k, x, (top + foot) / 2, zz, q.r);
        this.box(q.w / 2, (top - foot) / 2, run / 2 + 0.05, 0.035, 0.45, 1.6, false, [x, top, zz], 1);
      }
      // What holds them up, seen from the side.
      this.start(q.k, q.x, q.y, q.z, q.r);
      for (const e of [-1, 1]) { const x = (e * q.w) / 2 - e * 0.06, a = this.put(x, -0.5, 0, e, 0, 0, 0, q.y - 0.5), b = this.put(x, -q.drop - 0.5, q.run, e, 0, 0, q.run, q.y - q.drop - 0.5), c = this.put(x, low - q.y, q.run, e, 0, 0, q.run, low), d = this.put(x, low - q.y, 0, e, 0, 0, 0, low); if (e > 0) this.quad(a, d, c, b); else this.quad(a, b, c, d); }
    } else if (q.t === 'drum') {
      this.start(q.k, q.x, q.y, q.z, q.r, q.rx, q.rz);
      const N = this.noise, flute = q.n >= 8 && q.r0 > 0.45 && q.r0 < 3 && q.k === S.pale, n = q.r0 > 5 ? q.n * 2 : flute ? q.n * 2 : q.n * 2, rows = Math.max(1, Math.min(18, Math.round(q.h / (q.r0 > 5 ? 2.4 : 1.6)))), lying = !!q.rz, base = this.p.length / 3, course = q.r0 > 0.45 && q.k !== S.brass && q.k !== S.light;
      const lip = Math.min(0.07, q.h * 0.2);
      const hs = [0, ...Array.from({ length: rows }, (_, i) => ((i + 1) / rows) * q.h - (i === rows - 1 ? lip : 0)), q.h];
      hs.forEach((h, j) => { for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), t = h / q.h, end = j === hs.length - 1;
        let R = q.r0 + (q.r1 - q.r0) * t - (end ? lip : 0), y = h;
        // Broken off: the top slants, and is not smooth.
        if (q.broken && j >= hs.length - 2) { y -= (0.5 + 0.5 * Math.sin(a + q.x)) * Math.min(q.h * 0.3, q.r0 * 1.3) + (0.5 + 0.5 * N.get(c * 2 + q.x, s * 2 + q.z, 0.5)) * 0.5 * Math.min(1, q.h * 0.3); }
        if (flute && i & 1) R *= 0.945;
        R -= q.wear * Math.max(0, N.get(c * R * 0.7 + q.x, y * 0.6 + q.y, s * R * 0.7 + q.z) - 0.12) * Math.min(0.3, q.r0 * 0.24);
        const k = (q.r0 - q.r1) / q.h; this.put(c * R, y, s * R, c, end ? 0.7 : k, s, course ? a * (q.r0 > 5 ? q.r0 : 0.0001) : PLAIN, lying ? y : q.y + y);
      } });
      for (let j = 0; j + 1 < hs.length; j++) for (let i = 0; i < n; i++) { const o = base + j * (n + 1) + i; this.quad(o, o + n + 1, o + n + 2, o + 1); }
      const cap = (row: number, up: number) => { const o = base + row * (n + 1); let y = 0; for (let i = 0; i < n; i++) y += this.p.length ? hs[row]! : 0; y /= n; const c = this.put(0, q.broken && up > 0 ? y - Math.min(q.h * 0.15, q.r0 * 0.7) : y, 0, 0, up, 0, PLAIN, 0); const e: number[] = []; for (let i = 0; i <= n; i++) { v3.fromArray(this.p, (o + i) * 3); n3.set(0, up, 0).transformDirection(this.m); this.p.push(v3.x, v3.y, v3.z); this.n.push(n3.x, n3.y, n3.z); this.s.push(...this.s.slice((o + i) * 4, (o + i) * 4 + 4)); this.u.push(PLAIN, 0); e.push(this.p.length / 3 - 1); } for (let i = 0; i < n; i++) if (up > 0) this.i.push(c, e[i + 1]!, e[i]!); else this.i.push(c, e[i]!, e[i + 1]!); };
      cap(hs.length - 1, 1); if (lying) cap(0, -1);
    } else if (q.t === 'arc') {
      this.start(q.k, q.x, q.y, q.z, q.r, q.rx, q.rz, q.ch ?? -1);
      const full = q.a1 - q.a0 > TAU - 0.01, n = Math.max(8, Math.min(64, Math.ceil(((q.a1 - q.a0) * q.R) / (q.R > 4 ? 1 : 0.18)))), base = this.p.length / 3, hw = q.w / 2, hd = q.d / 2, N = this.noise, wear = q.R > 4 ? 0.16 : 0;
      // Four faces, each with its own edge, so that the corners are corners.
      const F = [[1, -1, 1, 1, 1, 0], [1, 1, -1, 1, 0, 1], [-1, 1, -1, -1, -1, 0], [-1, -1, 1, -1, 0, -1]] as const;
      for (const [r0, z0, r1, z1, nr, nz] of F) for (let i = 0; i <= n; i++) {
        const a = q.a0 + ((q.a1 - q.a0) * i) / n, c = Math.cos(a), s = Math.sin(a), k = wear * (N.get(c * q.R * 0.5 + q.x, s * q.R * 0.5, nr) + 0.2);
        for (const [r, z] of [[r0, z0], [r1, z1]] as const) this.put(c * (q.R + r * (hw - k)), s * (q.R + r * (hw - k)), z * hd, c * nr, s * nr, nz, q.R > 4 ? a * q.R : PLAIN, q.R > 4 ? r * hw : r === r0 && z === z0 ? -1 : 1);
      }
      for (let f = 0; f < 4; f++) for (let i = 0; i < n; i++) { const o = base + f * (n + 1) * 2 + i * 2; this.quad(o, o + 2, o + 3, o + 1); }
      if (!full) for (const [a, e] of [[q.a0, -1], [q.a1, 1]] as const) { const c = Math.cos(a), s = Math.sin(a), l = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([r, z]) => this.put(c * (q.R + r! * hw), s * (q.R + r! * hw), z! * hd, -s * e, c * e, 0, PLAIN, 0)); if (e > 0) this.quad(l[0]!, l[3]!, l[2]!, l[1]!); else this.quad(l[0]!, l[1]!, l[2]!, l[3]!); }
    } else if (q.t === 'arch') {
      this.start(q.k, q.x, q.y, q.z, q.r);
      const R = q.ow / 2, W = q.w / 2, hd = q.d / 2, N = this.noise, us = [-W, -(W + R) / 2, -R - 0.001, ...Array.from({ length: 17 }, (_, i) => -Math.cos((i / 16) * Math.PI) * R), R + 0.001, (W + R) / 2, W], low = (u: number) => (Math.abs(u) > R ? 0 : q.os + Math.sqrt(Math.max(0, R * R - u * u))), rows = 6;
      const worn = (u: number, y: number, z: number) => q.wear * (0.08 + 0.12 * N.get(u * 0.5 + q.x, y * 0.5, z + q.z));
      for (const e of [-1, 1]) for (let i = 0; i + 1 < us.length; i++) {
        const a = us[i]!, b = us[i + 1]!; if (b - a < 0.01) continue;
        const la = low(Math.abs(a) >= R && Math.abs(b) < R + 0.0001 ? Math.sign(a) * R * 0.99999 : a), lb = low(Math.abs(b) >= R && Math.abs(a) < R + 0.0001 ? Math.sign(b) * R * 0.99999 : b), solid = Math.abs(a) >= R - 1e-6 && Math.abs(b) >= R - 1e-6 && a * b > 0, s = this.p.length / 3;
        for (let j = 0; j <= rows; j++) for (const [u, l] of [[a, solid ? 0 : la], [b, solid ? 0 : lb]] as const) { const y = l + (q.h - l) * (j / rows); this.put(u, y, e * (hd - worn(u, y, e)), 0, 0, e, u * e, q.y + y); }
        for (let j = 0; j < rows; j++) { const o = s + j * 2; if (e > 0) this.quad(o, o + 1, o + 3, o + 2); else this.quad(o, o + 2, o + 3, o + 1); }
      }
      // Under the arch, up its sides, over the top and round the ends.
      const strip = (pts: [number, number, number, number][], flip: boolean) => { const s = this.p.length / 3; let run = 0; pts.forEach(([u, y, nu, ny], i) => { if (i) run += Math.hypot(u - pts[i - 1]![0], y - pts[i - 1]![1]); for (const z of [-hd + 0.06, hd - 0.06]) this.put(u, y, z, nu, ny, 0, z, run); }); for (let i = 0; i + 1 < pts.length; i++) { const o = s + i * 2; if (flip) this.quad(o, o + 2, o + 3, o + 1); else this.quad(o, o + 1, o + 3, o + 2); } };
      strip([[-R, 0, 1, 0], [-R, q.os, 1, 0], ...Array.from({ length: 15 }, (_, i): [number, number, number, number] => { const a = Math.PI - ((i + 1) / 16) * Math.PI; return [Math.cos(a) * R, q.os + Math.sin(a) * R, -Math.cos(a), -Math.sin(a)]; }), [R, q.os, -1, 0], [R, 0, -1, 0]], false);
      strip([[-W, 0, -1, 0], [-W, q.h, -1, 0]], true); strip([[-W, q.h, 0, 1], [0, q.h, 0, 1], [W, q.h, 0, 1]], true); strip([[W, q.h, 1, 0], [W, 0, 1, 0]], true);
      // The stones that do the work stand out a little.
      const rib = Math.min(0.9, R * 0.22); this.piece({ t: 'arc', x: q.x, y: q.y + q.os, z: q.z, r: q.r, k: q.k === S.dark ? S.pale : S.dark, R: R + rib / 2 - 0.02, w: rib, d: q.d + 0.24, a0: 0, a1: Math.PI, rx: 0, rz: 0 });
      this.kind = q.k;
    }
  }
  /** Carving goes on its own sheet. `aUV` is where on it; a kind of 20 is writing, 21 anything else. */
  mark(q: Extract<Piece, { t: 'mark' }>) {
    this.start(q.art === 'script' ? 20 : 21, q.x, q.y, q.z, q.r, q.rx ?? 0, 0, q.ch);
    let u0: number, v0: number, u1: number, v1: number;
    if (q.art === 'script') { const s = q.w < 1.2 ? 2.1 : q.w < 3 ? 3.4 : 4.8; u0 = Math.round(this.rnd * 8) / 8; u1 = u0 + Math.max(1, Math.round((q.w / s) * 8)) / 8; v0 = Math.round(this.rnd * 63 % 9) / 9; v1 = v0 + Math.max(1, Math.round((q.h / s) * 9)) / 9; }
    else if (q.art === 'chart') { const k = Math.max(q.w, q.h), a = (0.25 * q.w) / k, b = (0.25 * q.h) / k; u0 = 0.25 - a; u1 = 0.25 + a; v0 = 0.25 - b; v1 = 0.25 + b; }
    else { const c = cellOf(q.art), e = 0.004; u0 = (c % CELLS) / CELLS + e; u1 = u0 + 1 / CELLS - e * 2; v1 = 1 - Math.floor(c / CELLS) / CELLS - e; v0 = v1 - 1 / CELLS + e * 2; }
    const w = q.w / 2, a = this.put(-w, 0, 0, 0, 0, 1, u0, v0), b = this.put(w, 0, 0, 0, 0, 1, u1, v0), c = this.put(w, q.h, 0, 0, 0, 1, u1, v1), d = this.put(-w, q.h, 0, 0, 0, 1, u0, v1);
    this.quad(a, b, c, d);
  }
  /** A drift, as a sheet over whatever is under it. */
  mound(m: Mound, dry: (x: number, z: number) => boolean) {
    this.start(S.earth, 0, 0, 0, 0);
    const n = 18, rings = 9, s = this.p.length / 3, c = Math.cos(m.r), k = Math.sin(m.r), out: boolean[] = [];
    const add = (u: number, v: number) => { const x = m.x + u * m.a * c + v * m.b * k, z = m.z - u * m.a * k + v * m.b * c, h = Math.max(moundAt(m, x, z), m.y - 0.02), e = 0.2, dx = (Math.max(moundAt(m, x + e, z), m.y) - Math.max(moundAt(m, x - e, z), m.y)) / (2 * e), dz = (Math.max(moundAt(m, x, z + e), m.y) - Math.max(moundAt(m, x, z - e), m.y)) / (2 * e); n3.set(-dx, 1, -dz).normalize(); out.push(dry(x, z)); this.put(x, h, z, n3.x, n3.y, n3.z, PLAIN, 0); };
    add(0, 0);
    for (let j = 1; j <= rings; j++) for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = j / rings; add(Math.cos(a) * r, Math.sin(a) * r); }
    const tri = (a: number, b: number, d: number) => { if (!out[a] || !out[b] || !out[d]) this.i.push(s + a, s + b, s + d); }, at = (j: number, i: number) => 1 + (j - 1) * n + (i % n);
    for (let i = 0; i < n; i++) { tri(0, at(1, i + 1), at(1, i)); for (let j = 1; j < rings; j++) { tri(at(j, i), at(j, i + 1), at(j + 1, i + 1)); tri(at(j, i), at(j + 1, i + 1), at(j + 1, i)); } }
  }
  get size() { return this.p.length / 3; }
  /** `shade` says how much of the lamps' light gets to a point, for under roofs where there is no sun to cast shadows. */
  *build(shade?: (p: THREE.Vector3, n: THREE.Vector3) => number): Generator<void, THREE.BufferGeometry> {
    const g = new THREE.BufferGeometry(), N = this.size, n = new Int8Array(N * 3), a = new Float32Array(N).fill(1);
    for (let i = 0; i < N * 3; i++) n[i] = Math.round(clamp(this.n[i]!, -1, 1) * 127);
    if (shade) for (let i = 0; i < N; i++) { a[i] = shade(v3.fromArray(this.p, i * 3), n3.fromArray(this.n, i * 3)); if (i % 40 === 39) yield; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Int8BufferAttribute(n, 3, true));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 4)); g.setAttribute('aUV', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aLit', new THREE.BufferAttribute(a, 1));
    g.setIndex(this.i); g.computeBoundingSphere();
    this.p = []; this.n = []; this.s = []; this.u = []; this.i = [];
    return g;
  }
  now(): THREE.BufferGeometry { const g = this.build(); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
}

// ---- What it looks like

export interface StoneSkin {
  body: THREE.MeshStandardMaterial; marks: THREE.MeshStandardMaterial;
  /** How bright each channel is, 0 to 1 and over. */ glow: Float32Array;
  /** By how much all glowing is turned up: more in daylight, or nobody would see it. */ gain: { value: number };
  dispose(): void;
}
/** `ground` is the colour of what blows about. `polish` is for floors that are still swept. */
export function stoneSkin(world: World, lit: LitUniforms, type: PlanetType, ground: THREE.Color, o: { indoors?: boolean } = {}): StoneSkin {
  const L = lookOf(type), glow = new Float32Array(CHANNELS), gain = { value: 1 }, C = (c: Rgb3) => new THREE.Color(c[0], c[1], c[2]), art = carving();
  const cover = C(L.cover); if (type !== 'ice' && type !== 'terran' && type !== 'ocean') cover.lerp(ground, 0.65);
  const u = { uDetail: { value: world.tex.detail }, uPale: { value: C(L.pale) }, uDark: { value: C(L.dark).multiplyScalar(o.indoors ? 1.9 : 1) }, uSlab: { value: C(L.slab) }, uCover: { value: new THREE.Vector4(cover.r, cover.g, cover.b, o.indoors ? 0.12 : L.lie) }, uGround: { value: ground }, uGlow: { value: glow }, uGain: gain, uAtlas: { value: art.atlas }, uScript: { value: art.script }, uCold: { value: C(COLD) }, uWarm: { value: C(WARM) }, uIn: { value: o.indoors ? 1 : 0 } };
  const vert = { vertPars: `attribute vec4 aS; attribute vec2 aUV; attribute float aLit; uniform float uGlow[${CHANNELS}]; varying vec3 vSP, vSN; varying vec4 vS; varying vec2 vUV2; varying float vLitK, vGl;`, vertBegin: 'vSP = position; vSN = normal; vS = aS; vUV2 = aUV; vLitK = aLit; vGl = aS.w < -0.5 ? 0.0 : uGlow[int(aS.w + 0.5)];' };
  const pars = /* glsl */ `
    uniform sampler2D uDetail, uAtlas, uScript; uniform vec3 uPale, uDark, uSlab, uGround, uCold, uWarm; uniform vec4 uCover; uniform float uGain, uIn; uniform mat3 normalMatrix;
    varying vec3 vSP, vSN; varying vec4 vS; varying vec2 vUV2; varying float vLitK, vGl;
    vec3 gBump; float gRough, gMetal, gWetS; vec3 gGlowS;
    vec3 triG(vec3 p, vec3 w, out float h) {
      vec4 a = texture2D(uDetail, p.zy), b = texture2D(uDetail, p.xz), c = texture2D(uDetail, p.xy); h = a.r * w.x + b.r * w.y + c.r * w.z;
      return vec3(0.0, a.b - 0.5, a.g - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z;
    }
    float hashS(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    /** The stone itself at a spot, before anything is cut in it. */
    vec3 stoneAt(vec3 n) {
      vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; float h0, h1, h2, h3, d = length(vViewPosition);
      vec3 b0 = triG(vSP * 0.92, w, h0), b1 = triG(vSP * 0.21, w, h1), b2 = triG(vSP * 0.043 + 3.1, w, h2); h3 = texture2D(uDetail, vec2(vSP.x + vSP.z, vSP.y * 0.07) * 0.19).r;
      float near = 1.0 - smoothstep(8.0, 60.0, d), mid = 1.0 - smoothstep(60.0, 420.0, d), k = vS.x;
      gBump = b0 * 0.75 * near + b1 * 0.6 * mid + b2 * 0.4; gRough = 0.9; gMetal = 0.0; gWetS = 0.0;
      vec3 base = k < 0.5 || (k > 4.5 && k < 5.5) ? uPale : k < 1.5 ? uDark : uSlab;
      if (k > 4.5 && k < 5.5) base = mix(uPale, uSlab, 0.35);
      if (k > 19.0) base = uDark;
      float tint = vS.y; vec3 c = base * (0.72 + 0.4 * tint);
      // Courses: a running bond, every stone a little different from the next, and dark between them.
      float seam = 0.0;
      if (vUV2.x > -900.0) {
        bool flat_ = abs(n.y) > 0.7; vec2 size = k > 4.5 ? vec2(1.7, 1.7) : k > 0.5 && k < 1.5 ? vec2(3.2, 1.6) : vec2(2.3, 1.0); if (flat_) size = vec2(1.7, 1.7);
        vec2 q = vUV2 / size; float row = floor(q.y);
        // Walls go up in courses of two heights, and no two stones in one are of a length.
        if (!flat_ && k < 0.5) { float m = fract(q.y * 0.5) * 2.0, lo = step(m, 0.72); row = floor(q.y * 0.5) * 2.0 + 1.0 - lo; q.y = row + (lo > 0.5 ? m / 0.72 : (m - 0.72) / 1.28); size.y *= lo > 0.5 ? 0.72 : 1.28; }
        q.x = q.x * (0.75 + 0.5 * hashS(vec2(row, 7.0))) + 0.5 * mod(row, 2.0) + 0.3 * hashS(vec2(row, 3.0)); vec2 id = vec2(floor(q.x), row), f = fract(q), e = min(f, 1.0 - f) * size;
        float px = max(fwidth(vUV2.x) + fwidth(vUV2.y), 0.001), wide = 0.004 + 0.02 * h0 * h0, r = hashS(id + floor(tint * 97.0));
        // Upright joints on a round column would be one long scratch.
        if (fwidth(vUV2.x) < 1e-6) e.x = 9.0;
        seam = (1.0 - smoothstep(wide, wide + 0.02 + px, min(e.x, e.y))) * clamp(0.15 / px, 0.0, 1.0);
        c *= mix(1.0, 0.84 + 0.32 * r, clamp(1.1 / px * 0.5, 0.0, 1.0));
        gRough -= 0.12 * step(0.8, r);
      }
      c *= clamp(0.55 + 0.5 * h1 + 0.55 * h2 + (h0 - 0.5) * 0.7 * near, 0.4, 1.6);
      // Pits, and the marks of rain running down.
      c *= 1.0 - 0.24 * smoothstep(0.62, 0.85, triG_a(w)) * near;
      if (k < 19.0) c *= mix(1.0, 0.52 + 0.85 * h3, (1.0 - abs(n.y)) * (1.0 - uIn) * 0.75);
      c *= 1.0 - 0.6 * seam; gBump *= 1.0 - 0.5 * seam;
      if (k > 2.5 && k < 3.5) { c = mix(vec3(0.3, 0.17, 0.06), vec3(0.05, 0.13, 0.1), smoothstep(0.42, 0.62, h1 * 0.5 + h0 * 0.5) * (1.0 - 0.6 * uIn)); gRough = 0.42 + 0.3 * h0; gMetal = 0.8; gBump *= 0.35; }
      if (k > 3.5 && k < 4.5) { c = uGround * (0.75 + 0.5 * h0); gRough = 0.97; }
      // What the wind left on every ledge, thickest at the foot of things.
      float lie = smoothstep(0.45, 0.9, n.y) * smoothstep(0.38, 0.6, h1 * 0.6 + h2 * 0.55 - 0.08 + 0.2 * uCover.w), foot = smoothstep(0.9, 0.0, vS.z + (h1 - 0.5) * 1.3) * (1.0 - uIn);
      if (k < 2.5 || k > 4.5) {
        float side = smoothstep(0.56, 0.72, h2 * 0.7 + h1 * 0.4) * (1.0 - abs(n.y)) * smoothstep(0.25, -0.45, n.x) * 0.5;
        if (k < 19.0) { c = mix(c, uCover.rgb * (0.65 + 0.7 * h0), clamp((lie + side) * uCover.w, 0.0, 0.94)); c = mix(c, uGround * (0.6 + 0.6 * h0), foot * 0.85); gBump *= 1.0 - 0.4 * lie; }
        if (uIn > 0.5 && k > 4.5) { float p = smoothstep(0.35, 0.6, h1 + (h2 - 0.5)); gRough = mix(0.62, 0.2, p); gWetS = 0.5 * p * (1.0 - seam); gBump *= 0.25; }
      }
      return c;
    }`.replace('triG_a(w)', '(texture2D(uDetail, vSP.zy * 0.7).a * w.x + texture2D(uDetail, vSP.xz * 0.7).a * w.y + texture2D(uDetail, vSP.xy * 0.7).a * w.z)');
  const normal = '{ vec3 ln = normalize(normalize(vSN) * (gl_FrontFacing ? 1.0 : -1.0) - gBump * 1.15); normal = normalize(normalMatrix * ln); metalnessFactor = gMetal; }';
  const shade = `diffuseColor.rgb *= ${o.indoors ? 'mix(0.2, 1.0, vLitK)' : 'vLitK'};`;
  const body = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9 }), lit, {
    key: `ruin${o.indoors ? 'in' : ''}`, uniforms: u, ...vert, fragPars: pars,
    color: `{ if (vS.x > 6.5 && vS.x < 7.5) { diffuseColor.rgb = vec3(0.002); gBump = vec3(0.0); gRough = 1.0; gGlowS = vec3(0.0); } else if (vS.x > 5.5 && vS.x < 6.5) { diffuseColor.rgb = vec3(0.2); gBump = vec3(0.0); gRough = 0.5; gGlowS = vS.w < -0.5 ? uWarm * 9.0 : mix(uCold, vec3(1.0, 0.36, 0.1), smoothstep(1.2, 1.7, vGl)) * (0.05 + vGl) * 4.5; } else { diffuseColor.rgb = stoneAt(normalize(vSN)); gGlowS = vS.w > -0.5 ? uCold * vGl * uGain * 2.2 * smoothstep(0.62, 0.3, abs(vUV2.y)) : vec3(0.0); } ${shade} }`,
    normal, rough: 'roughnessFactor = gRough;',
    emissive: 'totalEmissiveRadiance += gGlowS;',
    ...(o.indoors ? { wet: 'gWetS * step(0.9, vSN.y)' } : {}),
  });
  const marks = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), lit, {
    key: `ruinmark${o.indoors ? 'in' : ''}`, uniforms: u, ...vert, fragPars: pars,
    color: `{ vec4 t = vS.x > 20.5 ? texture2D(uAtlas, vUV2) : texture2D(uScript, vUV2); vec3 st = stoneAt(normalize(vSN));
      float worn = texture2D(uDetail, vSP.xy * 0.13 + vSP.z * 0.13).r, keep = vS.x > 20.5 ? 1.0 : smoothstep(0.34, 0.46, worn), cut = smoothstep(0.35, 0.6, t.r) * keep, halo = t.g * keep;
      if (max(cut, halo * step(0.02, vGl)) < 0.06) discard;
      diffuseColor.rgb = st * 0.4; gBump *= 0.4; gRough = 0.6; gGlowS = uCold * uGain * vGl * (cut * 1.9 + halo * 0.55); diffuseColor.a = 1.0; ${shade}
      // Round the edges of a cut only its light shows, so it is let through half the time.
      if (cut < 0.5) { diffuseColor.rgb = st; gGlowS *= 0.9; } }`,
    normal, rough: 'roughnessFactor = gRough;', emissive: 'totalEmissiveRadiance += gGlowS;',
  });
  return { body, marks, glow, gain, dispose() { body.dispose(); marks.dispose(); } };
}

/** The stone and the carving of a list of pieces, as two meshes. */
export function* raise(skin: StoneSkin, seed: number, pieces: readonly Piece[], ground: ((x: number, z: number) => number) | null, o: { mounds?: readonly Mound[]; dry?: (x: number, z: number) => boolean; shade?: (p: THREE.Vector3, n: THREE.Vector3) => number } = {}): Generator<void, THREE.Group> {
  const w = new StoneWork(seed, ground), m = new StoneWork(seed, null), g = new THREE.Group();
  let n = 0;
  for (const p of pieces) { if (p.t === 'mark') m.mark(p); else w.piece(p); if (++n % 3 === 0) yield; }
  for (const q of o.mounds ?? []) { w.mound(q, o.dry ?? (() => false)); yield; }
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean) => { const x = new THREE.Mesh(geo, mat); x.castShadow = cast; x.receiveShadow = true; g.add(x); };
  if (!w.empty) add(yield* w.build(o.shade), skin.body, !o.shade);
  if (!m.empty) add(yield* m.build(o.shade), skin.marks, false);
  return g;
}
export const strike = (g: THREE.Object3D) => g.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
