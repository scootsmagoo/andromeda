import { clamp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';

/** Where the tracks go. Sums only: the drawing is in render/wilds/prix-*.ts, the racing in sim.ts. Metres, round the middle of the circuit. */

export type Theme = 'ember' | 'scrap' | 'glass' | 'moon' | 'clock';
export const THEMES: readonly Theme[] = ['ember', 'scrap', 'glass', 'clock', 'moon'];
/** Edge light, second light, and the paint of the road. */
export const LOOK: Record<Theme, { a: Rgb; b: Rgb; road: Rgb; name: string; say: string }> = {
  ember: { a: [1, 0.27, 0.03], b: [1, 0.62, 0.12], road: [0.05, 0.043, 0.04], name: 'The Ember Circuit', say: 'a working foundry, and it is working today' },
  scrap: { a: [0.12, 0.95, 0.72], b: [1, 0.72, 0.1], road: [0.052, 0.05, 0.046], name: 'Neck or Nothing', say: 'the breakers’ yard, where good ships go to be parts' },
  glass: { a: [1, 0.1, 0.55], b: [0.16, 0.75, 1], road: [0.03, 0.032, 0.055], name: 'The Corkscrew', say: 'the crystal beds, every inch of it sharp' },
  clock: { a: [1, 0.72, 0.2], b: [0.25, 1, 0.55], road: [0.05, 0.042, 0.03], name: 'The Widowmaker Cup', say: 'the great clock, which has never once been told to stop' },
  moon: { a: [0.35, 0.6, 1], b: [1, 0.95, 0.75], road: [0.046, 0.05, 0.058], name: 'The Moonlight Mile', say: 'a small moon with a hole through the middle of it' },
};

type P3 = readonly [number, number, number];
/** `at` counts corner points: 2.5 is half way from the second to the third. */
interface Trick { k: 'loop' | 'screw'; at: number; /** Metres of the way it uses up. */ d: number; r: number; n?: number }
interface Zone { k: 'tunnel' | 'gap' | 'stand'; at: number; len: number }
export type SetKind = 'kiln' | 'pour' | 'stacks' | 'ribs' | 'hulk' | 'heaps' | 'spires' | 'tube' | 'prisms' | 'gears' | 'bell' | 'pend' | 'domes' | 'posts' | 'bore';
interface Piece { k: SetKind; at: number }
interface Shape { pts: readonly P3[]; tricks: readonly Trick[]; zones: readonly Zone[]; sets: readonly Piece[]; moon?: { c: P3; r: number }; /** Which look from which corner point on. */ looks?: readonly [number, Theme][] }

/** Corners in kilometres. The first straight has the start in it, and everybody leaves along -Z. */
const SHAPES: Record<Theme | 'final', Shape> = {
  ember: {
    pts: [[0, 0, 2.6], [0, 0, 0], [0, 0, -2.6], [0, 0.2, -5], [2, 0.8, -7.4], [5.2, 1.6, -7.4], [7.4, 1.2, -4.9], [6, -0.2, -2.4], [4.4, -1.3, 0.4], [6.4, -1.7, 3.2], [6.6, -0.8, 6.2], [3.4, 0, 7.8], [0.6, 0, 5.8]],
    tricks: [{ k: 'loop', at: 4.6, d: 1150, r: 640 }, { k: 'screw', at: 8.6, d: 2000, r: 120 }],
    zones: [{ k: 'tunnel', at: 6.7, len: 1500 }, { k: 'gap', at: 10.5, len: 620 }],
    sets: [{ k: 'stacks', at: 2.6 }, { k: 'pour', at: 3.5 }, { k: 'kiln', at: 6.7 }, { k: 'stacks', at: 7.7 }, { k: 'pour', at: 9.4 }, { k: 'stacks', at: 10.9 }, { k: 'pour', at: 11.6 }],
  },
  scrap: {
    pts: [[0, 0, 2.6], [0, 0, 0], [0, 0, -2.6], [-0.6, 0, -4.6], [-3.4, 0.5, -6], [-6.4, 1.3, -4.6], [-5.8, 1.5, -1.6], [-3.4, 0.9, 0.3], [-5, 0, 2.6], [-8.4, -0.7, 2.8], [-9.6, -0.6, 5.8], [-6.6, 0, 8], [-3.2, 0.7, 7.2], [-0.8, 0.2, 5.6]],
    tricks: [{ k: 'screw', at: 9.1, d: 1900, r: 110 }],
    zones: [{ k: 'tunnel', at: 5.5, len: 1300 }, { k: 'gap', at: 11.5, len: 560 }],
    sets: [{ k: 'heaps', at: 2.7 }, { k: 'hulk', at: 4.1 }, { k: 'ribs', at: 5.5 }, { k: 'heaps', at: 6.8 }, { k: 'hulk', at: 8 }, { k: 'heaps', at: 10.1 }, { k: 'hulk', at: 11.5 }, { k: 'heaps', at: 12.6 }],
  },
  glass: {
    pts: [[0, 0, 2.6], [0, 0, 0], [0, 0, -2.6], [0, 0, -5.4], [1.6, 0.5, -8.2], [5, 1.1, -8.6], [7, 1.6, -6.2], [7.2, 1.8, -3], [7.2, 1.6, 0.2], [7.2, 1.2, 3.4], [6.4, 0.6, 6.4], [3.4, 0.2, 7.6], [0.7, 0, 5.8]],
    tricks: [{ k: 'screw', at: 3.35, d: 3100, r: 115, n: 2 }, { k: 'loop', at: 6.9, d: 1150, r: 640 }, { k: 'screw', at: 8.7, d: 3300, r: 120, n: 2 }],
    zones: [{ k: 'tunnel', at: 5.4, len: 1500 }, { k: 'tunnel', at: 11.2, len: 1100 }],
    sets: [{ k: 'spires', at: 2.6 }, { k: 'prisms', at: 4.5 }, { k: 'tube', at: 5.4 }, { k: 'spires', at: 6.3 }, { k: 'prisms', at: 7.7 }, { k: 'spires', at: 9.8 }, { k: 'tube', at: 11.2 }, { k: 'spires', at: 12.1 }],
  },
  clock: {
    pts: [[0, 0, 2.6], [0, 0, 0], [0, 0, -2.6], [0.6, 0.1, -5], [3.2, 0.5, -6.8], [6, 1.3, -5.2], [5.8, 1.9, -2.2], [2.9, 2.4, -0.2], [-1.8, 2.6, 0.7], [-5, 2.2, -0.7], [-6.9, 1.3, -3.6], [-9.2, 0.6, -1.6], [-8.8, 0, 2], [-5.8, -0.4, 4.7], [-2.6, -0.2, 6.4], [-0.3, 0, 5.2]],
    tricks: [{ k: 'loop', at: 9.6, d: 1150, r: 640 }, { k: 'screw', at: 12.5, d: 2100, r: 120 }],
    zones: [{ k: 'gap', at: 8.1, len: 640 }, { k: 'tunnel', at: 5.5, len: 1000 }],
    sets: [{ k: 'gears', at: 2.7 }, { k: 'pend', at: 3.8 }, { k: 'gears', at: 5.5 }, { k: 'bell', at: 7 }, { k: 'gears', at: 8.6 }, { k: 'pend', at: 11 }, { k: 'gears', at: 13.3 }, { k: 'bell', at: 14.3 }],
  },
  moon: {
    pts: [[0, 0, 2.8], [0, 0, 0.6], [0, 0, -1.8], [0.1, 0, -4.4], [1.7, 0, -6.6], [4, -0.2, -6.4], [4.6, -0.5, -4.2], [4.6, -0.5, -2], [4.6, -0.5, 0], [4.6, -0.5, 2], [5, -0.4, 4.2], [7.4, 0, 5.2], [9, 0.6, 2.9], [9, 1.2, 0], [7.6, 2, -2.1], [4.9, 2.8, -1.7], [2.8, 2.5, 0.6], [2.5, 1.6, 3.2], [2.2, 0.7, 5.8], [0.5, 0.1, 5.4]],
    tricks: [], moon: { c: [4.6, -0.5, -1], r: 2500 },
    zones: [{ k: 'gap', at: 11.4, len: 560 }, { k: 'tunnel', at: 8, len: 5300 }],
    sets: [{ k: 'posts', at: 3.4 }, { k: 'bore', at: 8 }, { k: 'domes', at: 13.1 }, { k: 'domes', at: 14.6 }, { k: 'posts', at: 11.8 }, { k: 'domes', at: 16 }, { k: 'posts', at: 17.6 }],
  },
  final: {
    pts: [[0, 0, 3], [0, 0, 0], [0, 0, -3], [0, 0, -6.2], [1.8, 0.7, -9.4], [6, 1.8, -10.4], [9.4, 2.8, -8.4], [9.8, 3.1, -5], [7.8, 2.6, -2.2], [8.6, 1.2, 0.8], [11.4, 0, 2], [12.4, -1, 4.2], [12.4, -1, 6.2], [12.4, -1, 8.2], [12, -0.8, 10.6], [9.4, 0, 13], [6, 1.3, 12.4], [3.8, 2.8, 9.8], [1.2, 3.5, 7.8], [-2.2, 3.5, 7.4], [-5.4, 2.8, 8.8], [-8.8, 1.6, 7.8], [-9.8, 0.6, 4.6], [-8.4, -0.2, 1.4], [-5.2, -0.5, 0.8], [-3.3, -0.5, 3.6], [-2.4, -0.3, 6.8], [-0.3, 0, 6.8]],
    tricks: [{ k: 'loop', at: 3.4, d: 1150, r: 640 }, { k: 'screw', at: 7.4, d: 2300, r: 130 }, { k: 'loop', at: 15.6, d: 1150, r: 640 }, { k: 'screw', at: 19.2, d: 3400, r: 125, n: 2 }, { k: 'loop', at: 22.4, d: 1150, r: 640 }],
    moon: { c: [12.4, -1, 6.2], r: 1750 },
    zones: [{ k: 'tunnel', at: 6, len: 1400 }, { k: 'tunnel', at: 12, len: 3700 }, { k: 'gap', at: 10, len: 640 }, { k: 'gap', at: 17.6, len: 900 }, { k: 'tunnel', at: 25.4, len: 1200 }, { k: 'tunnel', at: 21, len: 1000 }],
    looks: [[0, 'clock'], [4.2, 'ember'], [9.6, 'moon'], [15, 'glass'], [20.2, 'scrap'], [24.4, 'clock']],
    sets: [{ k: 'gears', at: 2.4 }, { k: 'pour', at: 4.8 }, { k: 'kiln', at: 6 }, { k: 'stacks', at: 8.4 }, { k: 'pour', at: 9 }, { k: 'bore', at: 12 }, { k: 'posts', at: 14 }, { k: 'spires', at: 16.6 }, { k: 'prisms', at: 18.4 }, { k: 'spires', at: 19.9 }, { k: 'ribs', at: 21 }, { k: 'hulk', at: 21.9 }, { k: 'heaps', at: 23.4 }, { k: 'gears', at: 25.4 }, { k: 'bell', at: 26.4 }],
  },
};

export interface Pad { s: number; x: number }
export interface Hoop { s: number; x: number; y: number }
export interface Crate { s: number; x: number }
/** Something that swings across the road: x = c + a sin(w t + ph). Anything within `hw` of that is hit, up to `top` metres. */
export interface Hazard { s: number; c: number; a: number; w: number; ph: number; hw: number; top: number; look: Theme }
export const swing = (h: Hazard, t: number) => h.c + h.a * Math.sin(h.w * t + h.ph);

/** What there is at one place along the way. */
export interface Spot { px: number; py: number; pz: number; tx: number; ty: number; tz: number; ux: number; uy: number; uz: number; rx: number; ry: number; rz: number }
export const spot = (): Spot => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: -1, ux: 0, uy: 1, uz: 0, rx: 1, ry: 0, rz: 0 });

/** Metres between the points a track is kept as, and how much room there is above the road. */
export const STEP = 12, HIGH = 118;
export const enum Z { open = 0, tunnel = 1, gap = 2, trick = 4 }

export class Track {
  readonly n: number; readonly L: number; readonly ds: number;
  readonly p: Float64Array; readonly t: Float32Array; readonly u: Float32Array;
  /** Bend to the right, bend upward (one over metres), and half the width of the road. */
  readonly kr: Float32Array; readonly ku: Float32Array; readonly w: Float32Array;
  readonly zone: Uint8Array; /** Which look, as a number in THEMES. */ readonly look: Uint8Array;
  pads: Pad[] = []; hoops: Hoop[] = []; crates: Crate[] = []; hazards: Hazard[] = [];
  sets: { k: SetKind; s: number; len: number; look: Theme }[] = [];
  moon: { c: [number, number, number]; r: number; /** Where the hole through it is, along the lap, and nine points down the middle of it. */ s: number; len: number; path: [number, number, number][] } | null = null;
  constructor(readonly key: Theme | 'final', readonly theme: Theme, readonly seed: number) {
    const S = SHAPES[key], rng = new Rng(hash32(seed, 0x9a11)), flip = key !== 'final' && rng.chance(0.5) ? -1 : 1, q = rng.range(0, 6.283), cq = Math.cos(q), sq = Math.sin(q);
    const pts = S.pts.map(([x, y, z], i) => { const j = i < 3 || i === S.pts.length - 1 || S.moon ? 0 : 0.28; return [(x * flip + rng.range(-j, j)) * 1e3, (y + rng.range(-j, j) * 0.6) * 1e3, (z + rng.range(-j, j)) * 1e3] as [number, number, number]; });
    const mid = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k]!, 0) / pts.length);
    const put = (x: number, y: number, z: number): [number, number, number] => { x -= mid[0]!; y -= mid[1]!; z -= mid[2]!; return [x * cq - z * sq, y, x * sq + z * cq]; };
    // A smooth way through the corners, first as finely as need be.
    const M = pts.length * 160, bx = new Float64Array(M), by = new Float64Array(M), bz = new Float64Array(M), at = new Float64Array(M + 1);
    for (let i = 0; i < M; i++) {
      const g = i / 160, k = Math.floor(g), f = g - k, f2 = f * f, f3 = f2 * f, w0 = (1 - f) ** 3 / 6, w1 = (3 * f3 - 6 * f2 + 4) / 6, w2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, w3 = f3 / 6, N = pts.length;
      const a = pts[(k + N - 1) % N]!, b = pts[k]!, c = pts[(k + 1) % N]!, d = pts[(k + 2) % N]!, v = [0, 1, 2].map((e) => a[e]! * w0 + b[e]! * w1 + c[e]! * w2 + d[e]! * w3);
      [bx[i], by[i], bz[i]] = put(v[0]!, v[1]!, v[2]!);
    }
    for (let i = 0; i < M; i++) { const j = (i + 1) % M; at[i + 1] = at[i]! + Math.hypot(bx[j]! - bx[i]!, by[j]! - by[i]!, bz[j]! - bz[i]!); }
    const LB = at[M]!, arc = (c: number) => { const g = (((c % pts.length) + pts.length) % pts.length) * 160, i = Math.floor(g); return lerp(at[i]!, at[i + 1]!, g - i); };
    // Then every ten metres, with which way is up: away from the ground of a moon if there is one near, and leaning into the bends.
    const B = Math.round(LB / 10), db = LB / B, P = new Float64Array(B * 3), T = new Float64Array(B * 3), U = new Float64Array(B * 3), K = new Float64Array(B);
    for (let i = 0, j = 0; i < B; i++) { const s = i * db; while (at[j + 1]! < s) j++; const f = (s - at[j]!) / Math.max(at[j + 1]! - at[j]!, 1e-9), k = (j + 1) % M; P[i * 3] = lerp(bx[j]!, bx[k]!, f); P[i * 3 + 1] = lerp(by[j]!, by[k]!, f); P[i * 3 + 2] = lerp(bz[j]!, bz[k]!, f); }
    if (S.moon) { const c = put(S.moon.c[0] * 1e3 * flip, S.moon.c[1] * 1e3, S.moon.c[2] * 1e3); this.moon = { c, r: S.moon.r, s: 0, len: 0, path: [] }; }
    along(P, T, B);
    for (let i = 0; i < B; i++) {
      let x = 0, y = 1, z = 0;
      if (this.moon) { const m = this.moon, dx = P[i * 3]! - m.c[0], dy = P[i * 3 + 1]! - m.c[1], dz = P[i * 3 + 2]! - m.c[2], d = Math.hypot(dx, dy, dz) || 1, on = Math.abs(dx * T[i * 3]! + dy * T[i * 3 + 1]! + dz * T[i * 3 + 2]!) / d, k = smoothstep(m.r * 1.75, m.r * 1.3, d) * smoothstep(0.75, 0.35, on) * smoothstep(m.r * 0.9, m.r * 1.05, d); x = (dx / d) * k; y = 1 - k + (dy / d) * k; z = (dz / d) * k; }
      const l = Math.hypot(x, y, z) || 1; U[i * 3] = x / l; U[i * 3 + 1] = y / l; U[i * 3 + 2] = z / l;
    }
    square(U, T, B); soften(U, 3, B, 60); square(U, T, B);
    for (let i = 0; i < B; i++) { const a = ((i + B - 6) % B) * 3, b = ((i + 6) % B) * 3, o = i * 3, [rx, ry, rz] = right(T, U, o); K[i] = ((T[b]! - T[a]!) * rx + (T[b + 1]! - T[a + 1]!) * ry + (T[b + 2]! - T[a + 2]!) * rz) / (12 * db); }
    soften(K, 1, B, 34);
    for (let i = 0; i < B; i++) { const o = i * 3, [rx, ry, rz] = right(T, U, o), b = clamp(K[i]! * 1150, -0.95, 0.95), c = Math.cos(b), s = Math.sin(b); U[o] = U[o]! * c + rx * s; U[o + 1] = U[o + 1]! * c + ry * s; U[o + 2] = U[o + 2]! * c + rz * s; }
    // Loops and corkscrews are laid over that.
    const Q = P.slice(), H = U.slice(), trick = new Uint8Array(B);
    for (const k of S.tricks) {
      const c = arc(k.at), i0 = Math.round((c - k.d / 2) / db), nn = Math.round(k.d / db), lead = 70, wide = 380 * (rng.chance(0.5) ? 1 : -1);
      for (let i = k.k === 'loop' ? -lead : 0; i <= nn + (k.k === 'loop' ? lead : 0); i++) {
        const o = ((((i0 + i) % B) + B) % B) * 3, u = clamp(i / nn, 0, 1), [rx, ry, rz] = right(T, U, o), S1 = u * u * u * (u * (u * 6 - 15) + 10);
        let a = 0, b = 0, e = 0, n0 = 1, n1 = 0, n2 = 0;
        if (k.k === 'loop') {
          const th = 6.283185307 * S1; a = Math.sin(th) * k.r; b = (1 - Math.cos(th)) * k.r; n0 = Math.cos(th); n1 = -Math.sin(th);
          e = i < 0 ? -0.5 * smoothstep(-lead, 0, i) : i > nn ? 0.5 * (1 - smoothstep(nn, nn + lead, i)) : S1 - 0.5; e *= wide;
        } else { const ph = 6.283185307 * (k.n ?? 1) * S1; b = (1 - Math.cos(ph)) * k.r; e = Math.sin(ph) * k.r; n0 = Math.cos(ph); n2 = -Math.sin(ph); }
        for (let q = 0; q < 3; q++) { const r = [rx, ry, rz][q]!; Q[o + q] = P[o + q]! + T[o + q]! * a + U[o + q]! * b + r * e; H[o + q] = U[o + q]! * n0 + T[o + q]! * n1 + r * n2; }
        if (i >= 0 && i <= nn) trick[o / 3] = 1;
      }
    }
    // And for good: even steps along what came of it.
    const cum = new Float64Array(B + 1); for (let i = 0; i < B; i++) { const a = i * 3, b = ((i + 1) % B) * 3; cum[i + 1] = cum[i]! + Math.hypot(Q[b]! - Q[a]!, Q[b + 1]! - Q[a + 1]!, Q[b + 2]! - Q[a + 2]!); }
    this.L = cum[B]!; const n = (this.n = Math.round(this.L / STEP)); this.ds = this.L / n;
    this.p = new Float64Array(n * 3); this.zone = new Uint8Array(n); this.look = new Uint8Array(n); this.w = new Float32Array(n).fill(128); this.kr = new Float32Array(n); this.ku = new Float32Array(n);
    const t = new Float64Array(n * 3), u = new Float64Array(n * 3);
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * this.ds; while (cum[j + 1]! < s) j++; const f = (s - cum[j]!) / Math.max(cum[j + 1]! - cum[j]!, 1e-9), k = (j + 1) % B;
      for (let q = 0; q < 3; q++) { this.p[i * 3 + q] = lerp(Q[j * 3 + q]!, Q[k * 3 + q]!, f); u[i * 3 + q] = lerp(H[j * 3 + q]!, H[k * 3 + q]!, f); }
      if (trick[j]) this.zone[i] = Z.trick;
    }
    soften(this.p, 3, n, 3); along(this.p, t, n); soften(t, 3, n, 2); square(u, t, n); soften(u, 3, n, 5); square(u, t, n); for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(t[i]!, t[i + 1]!, t[i + 2]!) || 1; t[i]! /= l; t[i + 1]! /= l; t[i + 2]! /= l; }
    this.t = Float32Array.from(t); this.u = Float32Array.from(u);
    for (let i = 0; i < n; i++) { const a = ((i + n - 3) % n) * 3, b = ((i + 3) % n) * 3, o = i * 3, [rx, ry, rz] = right(t, u, o), dx = t[b]! - t[a]!, dy = t[b + 1]! - t[a + 1]!, dz = t[b + 2]! - t[a + 2]!, l = 6 * this.ds; this.kr[i] = (dx * rx + dy * ry + dz * rz) / l; this.ku[i] = (dx * u[o]! + dy * u[o + 1]! + dz * u[o + 2]!) / l; }
    soften(this.kr, 1, n, 9); soften(this.ku, 1, n, 9);
    // The start is where the first straight begins: turn everything so that it is nought.
    const sOf = (c: number) => { const g = arc(c) / db, i = Math.floor(g) % B; return cum[i]! + (cum[i + 1]! - cum[i]!) * (g - Math.floor(g)); };
    this.start = sOf(1); this.shift(Math.round(this.start / this.ds)); const S0 = Math.round(this.start / this.ds) * this.ds, rel = (c: number) => this.wrap(sOf(c) - S0);
    for (const z of S.zones) this.mark(rel(z.at), z.len, (i, k) => { if (z.k === 'gap') { this.zone[i]! |= Z.gap; } else { if (Math.abs(k) < 1) this.zone[i]! |= Z.tunnel; } });
    const looks = S.looks ?? [[0, theme] as const]; for (let i = 0; i < n; i++) { const s = i * this.ds; let v = looks[looks.length - 1]![1] as Theme; let best = -1; for (const [c, l] of looks) { const e = c === 0 ? 0 : rel(c); if (s >= e && e >= best) { best = e; v = l; } } this.look[i] = THEMES.indexOf(v); }
    // The hole goes where the road does: from where that comes near the ground to where it is well out again.
    if (this.moon) {
      const h = this.moon, far = (s: number) => { const i = this.i(s) * 3; return Math.hypot(this.p[i]! - h.c[0], this.p[i + 1]! - h.c[1], this.p[i + 2]! - h.c[2]); }, c = rel(S.sets.find((q) => q.k === 'bore')!.at); let m = c; for (let d = -3000; d <= 3000; d += 60) if (far(c + d) < far(m)) m = c + d;
      let a = m, b = m; while (far(a) < h.r * 1.09 && m - a < 9000) a -= 40; while (far(b) < h.r * 1.09 && b - m < 9000) b += 40; h.s = this.wrap((a + b) / 2); h.len = b - a; this.mark(h.s, h.len, (i) => { this.zone[i]! |= Z.tunnel; });
      for (let q = 0; q <= 8; q++) { const i = this.i(a - 200 + ((b - a + 400) * q) / 8) * 3; h.path.push([this.p[i]!, this.p[i + 1]!, this.p[i + 2]!]); }
    }
    // Wider at the start, where they are eight abreast, and in the bends.
    this.mark(0, 2600, (i, k) => { this.w[i]! += 42 * (1 - smoothstep(0.6, 1, Math.abs(k))); });
    for (let i = 0; i < n; i++) { if (this.zone[i]! & Z.tunnel) this.w[i] = Math.min(this.w[i]!, 116); this.w[i]! += 26 * smoothstep(1 / 2600, 1 / 1100, Math.abs(this.kr[i]!)) * (this.zone[i]! & Z.tunnel ? 0 : 1); } soften(this.w, 1, n, 16);
    for (const e of S.sets) { const s = rel(e.at), z = S.zones.find((q) => q.at === e.at && q.k === 'tunnel'); this.sets.push({ k: e.k, s, len: z?.len ?? 0, look: THEMES[this.look[this.i(s)]!]! }); }
    if (this.moon) { const b = this.sets.find((q) => q.k === 'bore')!; b.s = this.moon.s; b.len = this.moon.len; }
    this.furnish(rng);
  }
  private start: number;
  private mark(s: number, len: number, f: (i: number, k: number) => void) { const m = Math.round(len / 2 / this.ds), c = Math.round(s / this.ds); for (let k = -m; k <= m; k++) f((((c + k) % this.n) + this.n) % this.n, k / Math.max(m, 1)); }
  private shift(k: number) { for (const [a, w] of [[this.p, 3], [this.t, 3], [this.u, 3], [this.kr, 1], [this.ku, 1], [this.zone, 1]] as const) { const c = a.slice(), m = this.n * w; for (let i = 0; i < m; i++) a[i] = c[(i + k * w) % m]!; } }
  wrap(s: number) { s %= this.L; return s < 0 ? s + this.L : s; }
  /** The shortest way from a to b along the lap: less than nothing if it is behind. */
  ahead(a: number, b: number) { let d = (b - a) % this.L; if (d > this.L / 2) d -= this.L; else if (d < -this.L / 2) d += this.L; return d; }
  /** Metres from the middle of the hole through the moon. */
  bore(x: number, y: number, z: number) { let g = 1e9; const P = this.moon?.path ?? []; for (let i = 0; i + 1 < P.length; i++) { const a = P[i]!, b = P[i + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1); g = Math.min(g, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t)); } return g; }
  i(s: number) { return Math.floor(this.wrap(s) / this.ds) % this.n; }
  num(a: Float32Array, s: number) { const g = this.wrap(s) / this.ds, i = Math.floor(g) % this.n, f = g - Math.floor(g); return lerp(a[i]!, a[(i + 1) % this.n]!, f); }
  kind(s: number) { return this.zone[this.i(s)]!; }
  at(s: number, o: Spot): Spot {
    const g = this.wrap(s) / this.ds, k = Math.floor(g), i = (k % this.n) * 3, j = ((k + 1) % this.n) * 3, f = g - k, f2 = f * f, f3 = f2 * f, a = 2 * f3 - 3 * f2 + 1, b = (f3 - 2 * f2 + f) * this.ds, c = 3 * f2 - 2 * f3, d = (f3 - f2) * this.ds, { p, t, u } = this;
    o.px = p[i]! * a + t[i]! * b + p[j]! * c + t[j]! * d; o.py = p[i + 1]! * a + t[i + 1]! * b + p[j + 1]! * c + t[j + 1]! * d; o.pz = p[i + 2]! * a + t[i + 2]! * b + p[j + 2]! * c + t[j + 2]! * d;
    let x = lerp(t[i]!, t[j]!, f), y = lerp(t[i + 1]!, t[j + 1]!, f), z = lerp(t[i + 2]!, t[j + 2]!, f), l = Math.hypot(x, y, z) || 1; o.tx = x /= l; o.ty = y /= l; o.tz = z /= l;
    let X = lerp(u[i]!, u[j]!, f), Y = lerp(u[i + 1]!, u[j + 1]!, f), W = lerp(u[i + 2]!, u[j + 2]!, f); const e = X * x + Y * y + W * z; X -= x * e; Y -= y * e; W -= z * e; l = Math.hypot(X, Y, W) || 1; o.ux = X /= l; o.uy = Y /= l; o.uz = W /= l;
    o.rx = y * W - z * Y; o.ry = z * X - x * W; o.rz = x * Y - y * X; return o;
  }
  /** Where along it the nearest part of the road to a point is. `near` says where to look first, or nothing to look everywhere. */
  nearest(x: number, y: number, z: number, near = -1): { s: number; d: number } {
    let best = Infinity, at = 0; const { p, n } = this, go = (a: number, b: number, st: number) => { for (let k = a; k <= b; k += st) { const i = ((k % n) + n) % n, o = i * 3, d = (p[o]! - x) ** 2 + (p[o + 1]! - y) ** 2 + (p[o + 2]! - z) ** 2; if (d < best) { best = d; at = i; } } };
    if (near >= 0) { const c = Math.round(near / this.ds); go(c - 30, c + 30, 1); } else { go(0, n - 1, 6); const c = at; go(c - 6, c + 6, 1); }
    return { s: at * this.ds, d: Math.sqrt(best) };
  }
  /** Boost pads, hoops, crates and what swings about. */
  private furnish(rng: Rng) {
    const big = this.key === 'final'; let s = 1500, n = 0;
    const calm = (at: number, len: number) => { for (let d = -len; d <= len; d += 60) { const z = this.kind(at + d); if (z & (Z.trick | Z.gap)) return false; } return true; };
    while (s < this.L - 900) {
      const w = this.num(this.w, s), k = Math.abs(this.num(this.kr, s)), z = this.kind(s), what = n++ % 6;
      if (what === 0 || what === 3) { const x = k < 1 / 3000 ? rng.pick([-0.55, 0, 0.55]) * w : Math.sign(this.num(this.kr, s)) * w * 0.55; this.pads.push({ s, x }); if (rng.chance(0.55)) this.pads.push({ s: s + 260, x }); }
      else if (what === 1) { if (z & Z.gap) { s += 200; n--; continue; } for (let i = 0; i < 4; i++) this.crates.push({ s, x: (i - 1.5) * w * 0.44 }); }
      else if (what === 2 || what === 5) { const c = rng.range(-0.5, 0.5) * w, d = rng.range(-0.35, 0.35) * w; if (!(z & Z.tunnel)) for (let i = 0; i < 4; i++) this.hoops.push({ s: s + i * 170, x: c + d * (i / 3 - 0.5), y: 34 + 44 * Math.sin(((i + 0.6) / 4.2) * Math.PI) }); }
      else if (what === 4 && calm(s, 420) && k < 1 / 1700) { const h = this.hazards.length, look = THEMES[this.look[this.i(s)]!]!; this.hazards.push({ s, c: 0, a: w * 0.62, w: 0.75 + 0.2 * (h % 3), ph: rng.range(0, 6.28), hw: 30, top: HIGH, look }); if (big || rng.chance(0.5)) this.hazards.push({ s: s + 420, c: 0, a: w * 0.62, w: 0.75 + 0.2 * (h % 3), ph: rng.range(0, 6.28), hw: 30, top: HIGH, look }); }
      s += rng.range(big ? 620 : 520, big ? 900 : 780);
    }
    // A jump has hoops all the way over it.
    for (let i = 1; i < this.n; i++) if (this.zone[i]! & Z.gap && !(this.zone[i - 1]! & Z.gap)) { const a = i * this.ds; this.pads.push({ s: a - 330, x: 0 }); for (let q = 0; q < 3; q++) this.hoops.push({ s: a + 120 + q * 170, x: 0, y: 40 + 26 * Math.sin(((q + 1) / 4) * Math.PI) }); }
    this.pads.sort((a, b) => a.s - b.s); this.hoops.sort((a, b) => a.s - b.s);
  }
}
const right = (t: ArrayLike<number>, u: ArrayLike<number>, o: number): [number, number, number] => [t[o + 1]! * u[o + 2]! - t[o + 2]! * u[o + 1]!, t[o + 2]! * u[o]! - t[o]! * u[o + 2]!, t[o]! * u[o + 1]! - t[o + 1]! * u[o]!];
function along(p: Float64Array, t: Float64Array, n: number) { for (let i = 0; i < n; i++) { const a = ((i + n - 1) % n) * 3, b = ((i + 1) % n) * 3, o = i * 3, x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, z = p[b + 2]! - p[a + 2]!, l = Math.hypot(x, y, z) || 1; t[o] = x / l; t[o + 1] = y / l; t[o + 2] = z / l; } }
/** Up made square to the way ahead, and one metre long. */
function square(u: Float64Array, t: Float64Array, n: number) { for (let i = 0; i < n * 3; i += 3) { const d = u[i]! * t[i]! + u[i + 1]! * t[i + 1]! + u[i + 2]! * t[i + 2]!; u[i]! -= t[i]! * d; u[i + 1]! -= t[i + 1]! * d; u[i + 2]! -= t[i + 2]! * d; const l = Math.hypot(u[i]!, u[i + 1]!, u[i + 2]!) || 1; u[i]! /= l; u[i + 1]! /= l; u[i + 2]! /= l; } }
/** A running average over `r` either side, twice, round and round. */
function soften(a: Float32Array | Float64Array, w: number, n: number, r: number) {
  for (let pass = 0; pass < 2; pass++) for (let q = 0; q < w; q++) {
    const c = new Float64Array(n); let s = 0; for (let k = -r; k <= r; k++) s += a[(((k % n) + n) % n) * w + q]!;
    for (let i = 0; i < n; i++) { c[i] = s / (2 * r + 1); s += a[((i + r + 1) % n) * w + q]! - a[((i - r + n) % n) * w + q]!; }
    for (let i = 0; i < n; i++) a[i * w + q] = c[i]!;
  }
}
/** Names go by the seed, and so does what is there. */
export const themeOf = (name: string, seed: number): Theme => THEMES.find((t) => LOOK[t].name === name) ?? THEMES[seed % THEMES.length]!;
