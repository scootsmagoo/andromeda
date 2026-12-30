import type { Rgb } from '../core/math';
import { TAU, lerp } from '../core/math';
import { Rng } from '../core/rng';
import type { Prop, PropKind } from '../universe/openplan';
import { solidify } from '../universe/openplan';
import type { PeopleId } from '../universe/peoples';
import { PEOPLES } from '../universe/peoples';
import { Solids, outOf } from '../universe/solids';
import type { Lamp, Spark } from './colonykit';
import { cloth, type Look } from './openkit';
import { K, Kit } from './stationkit';

/** Things built beside country roads are drawn and made solid in one breath, so that what is seen and what is bumped into are the same thing. Patch metres, y up, the road towards +z. */

export type P3 = [number, number, number];
export interface Spin { kit: Kit; at: P3; /** Turn about up of the whole, and what it goes round once it stands so. */ r: number; axis: 'x' | 'y' | 'z'; speed: number; tag?: string }
export const WARM: Rgb = [1, 0.7, 0.38], COOL: Rgb = [0.72, 0.88, 1], WOOD: Rgb = [0.2, 0.125, 0.07], PALE: Rgb = [0.52, 0.5, 0.46], STONE: Rgb = [0.24, 0.23, 0.21];
export const dull = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Yard {
  readonly k = new Kit(); /** See-through. */ readonly glass = new Kit();
  readonly props: Prop[] = []; readonly spins: Spin[] = []; readonly bare: { x: number; z: number; r: number }[] = [];
  /** Spots that somebody who builds the doings wants to know about, by name. */ readonly spots: Record<string, { x: number; y: number; z: number; r: number }[]> = {};
  constructor(readonly S: Solids, readonly ground: (x: number, z: number) => number, readonly L: Look, readonly rng: Rng, readonly lamps: Lamp[], readonly sparks: Spark[], readonly sky: { air: boolean; type: string; green: Rgb; night: boolean }) {}
  /** Draws with the ground at a spot as nought. */
  at(x: number, z: number, r: number, fn: (y: number) => void, y = this.ground(x, z)) { this.k.at(x, y, z, () => this.glass.at(x, y, z, () => fn(y), r), r); }
  /** The highest ground under a footprint, and the lowest. */
  span(x: number, z: number, r: number, hx: number, hz: number): [number, number] { let lo = 1e9, hi = -1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const h = this.ground(...outOf({ x, z, r }, u * hx, v * hz)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; }
  solid(x: number, z: number, r: number, hx: number, hz: number, h: number, o: { top?: boolean; y?: number; id?: string } = {}) { const g = o.y ?? this.ground(x, z); this.S.box({ x, z, r, hx, hz, y0: o.y === undefined ? g - 3 : g, y1: g + h, top: o.top ?? true, id: o.id }); }
  /** In the axes of a thing that stands at `p`. */
  part(p: { x: number; z: number; r: number }, u: number, v: number, turn: number, hx: number, hz: number, y0: number, y1: number, top = false) { const [x, z] = outOf(p, u, v); this.S.box({ x, z, r: p.r + turn, hx, hz, y0, y1, top }); }
  /** Something round, near enough: three boxes across one another. */
  round(x: number, z: number, R: number, y0: number, y1: number, top = true) { for (const [a, b] of [[0.95, 0.5], [0.5, 0.95], [0.77, 0.77]] as const) this.S.box({ x, z, r: 0, hx: R * a, hz: R * b, y0, y1, top }); }
  lamp(x: number, y: number, z: number, o: { c?: Rgb; p?: number; r?: number; far?: boolean; s?: number; k?: number } = {}) { const c = o.c ?? this.L.light; this.lamps.push({ x, y, z, c, p: o.p ?? 5, r: o.r ?? 11, far: o.far ?? true }); this.sparks.push({ x, y, z, s: o.s ?? 0.9, c: [c[0] * 1.5, c[1] * 1.5, c[2] * 1.5], k: o.k ?? 0 }); }
  prop(k: PropKind, x: number, z: number, r: number, n = 0) { const p: Prop = { k, x, z, r, n, seed: this.rng.seed() }; this.props.push(p); solidify(this.S, p, this.ground); return p; }
  spot(name: string, x: number, z: number, r = 0, y = this.ground(x, z)) { (this.spots[name] ??= []).push({ x, y, z, r }); }
  /** Nothing grows here. */
  plot(x: number, z: number, r: number) { this.bare.push({ x, z, r }); }

  // ---- What nearly everybody has

  /** A lamp on a post, bent over the way it looks. */
  post(x: number, z: number, r: number, h = 4.2, c: Rgb = this.L.light) {
    const { k, L } = this; this.at(x, z, r, () => { k.mat(L.steel, K.metal, 1).rod([0, -0.4, 0], [0, h, 0], 0.07, 7, 0.05); k.rod([0, h - 0.05, 0], [0, h + 0.12, 0.7], 0.04, 6); k.mat(L.dark).box(0, h + 0.06, 0.85, 0.34, 0.1, 0.5, 0.03); k.glow(c, 6).box(0, h + 0.02, 0.85, 0.26, 0.05, 0.4); });
    const [u, v] = outOf({ x, z, r }, 0, 0.85); this.lamp(u, this.ground(x, z) + h - 0.1, v, { c, p: 7, r: 13 }); this.solid(x, z, r, 0.1, 0.1, h, { top: false });
  }
  /** Posts and two rails, following the ground. */
  fence(line: readonly (readonly [number, number])[], o: { h?: number; col?: Rgb; rails?: number } = {}) {
    const { k } = this, h = o.h ?? 1.05, col = o.col ?? WOOD;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1]!, [bx, bz] = line[i]!, l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.6)), r = Math.atan2(bx - ax, bz - az);
      for (let j = 0; j <= n; j++) { const x = lerp(ax, bx, j / n), z = lerp(az, bz, j / n), y = this.ground(x, z); k.mat(col, K.leaf, j).box(x, y - 0.3, z, 0.11, h + 0.36, 0.11, 0.015); if (j) { const px = lerp(ax, bx, (j - 1) / n), pz = lerp(az, bz, (j - 1) / n), py = this.ground(px, pz); for (let q = 0; q < (o.rails ?? 2); q++) { const e = h * (0.42 + q * 0.45); k.bar([px, py + e, pz], [x, y + e, z], 0.06, 0.1); } } }
      const m = this.ground((ax + bx) / 2, (az + bz) / 2); for (let j = 0; j < Math.ceil(l / 9); j++) { const t = (j + 0.5) / Math.ceil(l / 9), x = lerp(ax, bx, t), z = lerp(az, bz, t); this.solid(x, z, r, 0.1, l / Math.ceil(l / 9) / 2, h + Math.max(0, m - this.ground(x, z)) * 0.2, { top: false }); }
    }
  }
  /** Leaves on a heap, or a bush: cards thick on a ball. */
  bush(x: number, y: number, z: number, r: number, col: readonly Rgb[], n: number, size = 0.35, flat = 0.75) {
    const { k, rng } = this;
    for (let i = 0; i < n; i++) {
      const u = rng.range(-0.55, 1), a = rng.range(0, TAU), q = Math.sqrt(Math.max(0, 1 - u * u)), e = r * (0.62 + 0.4 * rng.next()), px = x + Math.cos(a) * q * e, py = y + u * e * flat, pz = z + Math.sin(a) * q * e, b = rng.range(0, TAU), s = size * rng.range(0.7, 1.3), c = Math.cos(b) * s, d = Math.sin(b) * s, t = rng.range(-0.5, 0.5) * s;
      k.mat(dull(rng.pick(col), 0.62 + 0.5 * Math.max(0, u)), K.leaf, i); k.quad([px - c, py - t, pz - d], [px + d * 0.7, py - s * 0.4, pz - c * 0.7], [px + c, py + t, pz + d], [px - d * 0.7, py + s * 0.5, pz + c * 0.7]);
    }
  }
  tree(x: number, z: number, h: number, col: readonly Rgb[], fruit?: Rgb) {
    const { k, rng } = this, y = this.ground(x, z), l = rng.range(-0.25, 0.25), m = rng.range(-0.25, 0.25), r = h * 0.3;
    k.mat(WOOD, K.leaf, 2).rod([x, y - 0.3, z], [x + l, y + h * 0.5, z + m], h * 0.032, 7, h * 0.02); for (let i = 0; i < 4; i++) { const a = i * 1.7 + l * 9; k.rod([x + l, y + h * 0.42, z + m], [x + l + Math.cos(a) * r * 0.7, y + h * 0.68, z + m + Math.sin(a) * r * 0.7], h * 0.016, 5, 0.02); }
    this.bush(x + l, y + h * 0.7, z + m, r, col, 80, h * 0.085, 0.8);
    if (fruit) for (let i = 0; i < 9; i++) { const a = rng.range(0, TAU), q = r * rng.range(0.75, 1.02), v = rng.range(-0.4, 0.3); k.glow(fruit, 0.9).ball(x + l + Math.cos(a) * q, y + h * 0.7 + v * r, z + m + Math.sin(a) * q, 0.07, 6); }
    this.solid(x, z, 0, 0.16, 0.16, h * 0.5, { top: false });
  }
  /** Rows of something growing, on the lie of the land. */
  *crop(x: number, z: number, r: number, hx: number, hz: number, sort: 'grain' | 'greens' | 'lamps' | 'tall', row = 1.5) {
    const { k, rng } = this, tone: Record<string, readonly Rgb[]> = { grain: [[0.42, 0.3, 0.09], [0.5, 0.37, 0.13], [0.36, 0.27, 0.08]], greens: [[0.07, 0.17, 0.04], [0.1, 0.22, 0.05], [0.05, 0.13, 0.05]], lamps: [[0.06, 0.11, 0.08], [0.09, 0.15, 0.1]], tall: [[0.08, 0.2, 0.05], [0.12, 0.24, 0.06]] }, h = { grain: 0.85, greens: 0.4, lamps: 0.7, tall: 1.9 }[sort];
    const soil = dull(this.L.earth, 0.5), rows = Math.floor((hx * 2) / row);
    for (let i = 0; i <= rows; i++) {
      const u = -hx + i * row; let was: P3[] | null = null;
      for (let j = 0, n = Math.ceil((hz * 2) / 3); j <= n; j++) { const v = -hz + (j / n) * hz * 2, P = [-0.55, 0, 0.55].map((e): P3 => { const [a, b] = outOf({ x, z, r }, u + e * row * 0.86, v); return [a, this.ground(a, b) + (e ? -0.05 : 0.16), b]; }); if (was) { k.mat(soil, K.leaf, i); k.quad(was[0]!, P[0]!, P[1]!, was[1]!); k.quad(was[1]!, P[1]!, P[2]!, was[2]!); } was = P; }
      const gap = sort === 'grain' ? 0.62 : sort === 'greens' ? 0.8 : 1.15;
      for (let v = -hz; v < hz; v += gap) {
        const [a, b] = outOf({ x, z, r }, u + rng.range(-0.12, 0.12), v + rng.range(-0.2, 0.2)), g = this.ground(a, b) + 0.1, e = h * rng.range(0.8, 1.15), w = sort === 'greens' ? 0.42 : sort === 'tall' ? 0.5 : 0.34;
        for (const q of [0, 1]) { const t = rng.range(0, Math.PI) + q * 1.57, c = Math.cos(t) * w, s = Math.sin(t) * w, m = 1.25; k.mat(rng.pick(tone[sort]!), K.leaf, i + q); k.quad([a - c * 0.45, g, b - s * 0.45], [a + c * 0.45, g, b + s * 0.45], [a + c * m, g + e, b + s * m], [a - c * m, g + e * 0.92, b - s * m]); }
        if (sort === 'lamps' && rng.chance(0.7)) k.glow([1, 0.24, 0.34], 1.7).ball(a, g + e * 0.7, b, 0.07, 6);
      }
      if (i % 2) yield;
    }
  }
  /** A pile of loose stuff, good to climb on, or it is no use at all. */
  heap(x: number, z: number, rad: number, h: number, col: Rgb, kind: number = K.leaf) {
    const { k, rng } = this, y = this.ground(x, z), n = 18, rings: P3[][] = [], ph = rng.range(0, 9); let low = y; for (let i = 0; i < 8; i++) low = Math.min(low, this.ground(x + Math.cos(i * 0.8) * rad, z + Math.sin(i * 0.8) * rad));
    for (let j = 0; j <= 6; j++) { const t = j / 6, q = rad * (1 - t) ** 0.85, e = h * (1 - (1 - t) ** 1.15); rings.push(Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU, w = 1 + 0.13 * Math.sin(a * 3 + ph + t * 2) + 0.07 * Math.sin(a * 7 + ph * 2); return [x + Math.cos(a) * q * w, j ? y + e + 0.12 * Math.sin(a * 5 + j) : low - 0.6, z + Math.sin(a) * q * w] as P3; })); }
    k.mat(col, kind, ph).loft(rings, { crease: 1.4 });
    for (let j = 0; j < 7; j++) { const t = j / 7, q = rad * (1 - t) ** 0.85 * 0.72; this.S.box({ x, z, r: 0.4 * j, hx: q, hz: q, y0: low - 1, y1: y + h * (1 - (1 - (j + 0.5) / 7) ** 1.15), top: true }); }
    this.plot(x, z, rad);
  }
  rock(x: number, z: number, r: number, col: Rgb = this.L.rock, tall = 0.8) {
    const { k, rng } = this, y = this.ground(x, z), n = 7, ph = rng.range(0, 9), rings = [0, 0.35, 0.75, 1].map((t) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU + ph, q = r * [1, 1.08, 0.78, 0.3][Math.round(t * 3)]! * (1 + 0.2 * Math.sin(i * 2.6 + ph + t)); return [x + Math.cos(a) * q, y - 0.4 + t * (r * tall * 2 + 0.4) * (1 + 0.1 * Math.sin(i + ph)), z + Math.sin(a) * q] as P3; }));
    k.mat(col, K.leaf, ph).loft(rings, { crease: 0.3, caps: true }); { const g = this.ground(x, z); this.round(x, z, r * 0.98, g - 3, g + r * tall * 1.35); this.solid(x, z, ph, r * 0.7, r * 0.7, r * tall * 1.9); }
  }
  /** Cloth strung between two points, with little flags on it. */
  flags(a: P3, b: P3, col: readonly Rgb[], sag = 0.7, n = 14) {
    const { k } = this, p = (t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l;
    for (let i = 0; i < n; i++) { const u = p(i / n), v = p((i + 1) / n), m = p((i + 0.5) / n); k.mat([0.3, 0.27, 0.22]).rod(u, v, 0.012, 3); k.mat(col[i % col.length]!, K.leaf, i); k.quad([m[0] - dx * 0.16, m[1] - 0.42, m[2] - dz * 0.16], [m[0] + dx * 0.16, m[1] - 0.4, m[2] + dz * 0.16], [m[0] + dx * 0.16, m[1], m[2] + dz * 0.16], [m[0] - dx * 0.16, m[1], m[2] - dz * 0.16]); }
  }
  /** A lit pane in its frame, on whatever wall faces +z here. */
  window(x: number, y: number, z: number, w: number, h: number, c: Rgb = this.L.light, frame: Rgb = this.L.dark, power = 1.5) { const { k } = this; k.mat(frame, K.metal, 1).box(x, y - 0.07, z, w + 0.16, h + 0.14, 0.09, 0.015); k.glow(c, power).box(x, y, z + 0.03, w, h, 0.05); k.mat(frame).box(x, y, z + 0.07, 0.05, h, 0.03); k.box(x, y + h * 0.5, z + 0.07, w, 0.05, 0.03); if (power >= 1.5 && this.sparks.length < 70) { const [px, py, pz] = k.place(x, y + h * 0.5, z + 0.2); this.sparks.push({ x: px, y: py, z: pz, s: 1 + w * 0.7, c: [c[0] * 0.32, c[1] * 0.32, c[2] * 0.32], k: 0 }); } }
  door(x: number, y: number, z: number, col: Rgb, w = 0.95, h = 2.05) { const { k, L } = this; k.mat(L.dark, K.metal, 1).box(x, y, z, w + 0.2, h + 0.1, 0.1, 0.02); k.mat(col, K.leaf, 4).box(x, y + 0.03, z + 0.03, w, h, 0.09, 0.02); k.mat(L.steel).ball(x + w * 0.36, y + h * 0.48, z + 0.12, 0.04, 6); }
  /** Glass hoops on a low wall, with things growing inside and a way through from end to end. Sealed at the ends where there is no air. */
  hoops(x: number, z: number, r: number, hx: number, hz: number, plant: 'greens' | 'lamps' | 'tall' = 'greens') {
    const { k, glass, L, rng, sky } = this, p = { x, z, r }, [lo, hi] = this.span(x, z, r, hx, hz), y = hi + 0.12, H = 1.35, top = hx * 0.82, n = Math.round(hz / 1.6), glow: Rgb = plant === 'lamps' ? [1, 0.5, 0.75] : [0.9, 0.78, 1];
    const arc = (t: number): [number, number] => [-Math.cos(t * Math.PI) * hx, H + Math.sin(t * Math.PI) * top];
    this.at(x, z, r, () => {
      const b = lo - y - 0.5; k.mat(PALE, K.wall, 2); for (const s of [-1, 1]) k.box(s * (hx - 0.1), b, 0, 0.22, 0.9 - b, hz * 2, 0.02); for (const e of [-1, 1]) for (const s of [-1, 1]) k.box(s * (hx / 2 + 0.35), b, e * (hz - 0.1), hx - 0.75, 0.9 - b, 0.22, 0.02);
      k.mat(dull(L.earth, 0.55), K.leaf).box(0, b, 0, hx * 2 - 0.3, -b - 0.02, hz * 2 - 0.2); k.mat(L.steel, K.deck).box(0, -0.03, 0, 1.3, 0.05, hz * 2 + 1.4);
      for (let i = 0; i <= n; i++) { const v = -hz + (i / n) * hz * 2; k.mat(i % 3 ? [0.4, 0.4, 0.39] : L.trim, K.metal, i); let q: P3 | null = null; for (let t = 0; t <= 10; t++) { const [a, e] = arc(t / 10), m: P3 = [a, e, v]; if (q) k.bar(q, m, 0.09, 0.09); q = m; } for (const s of [-1, 1]) k.box(s * hx, 0.85, v, 0.09, H - 0.85, 0.09); }
      for (const t of [0.25, 0.5, 0.75]) { const [a, e] = arc(t); k.mat([0.4, 0.4, 0.39]).bar([a, e, -hz], [a, e, hz], 0.06); }
      glass.mat([0.5, 0.62, 0.6]); for (let t = 0; t < 10; t++) { const [a, e] = arc(t / 10), [c, f] = arc((t + 1) / 10); glass.quad([a, e, hz], [a, e, -hz], [c, f, -hz], [c, f, hz]); for (const s of [-1, 1]) { const m = Math.abs((a + c) / 2) < 0.75 ? 2.3 : 0.9; glass.quad([a, m, s * hz], [c, m, s * hz], [c, Math.max(m, f), s * hz], [a, Math.max(m, e), s * hz]); } }
      for (const s of [-1, 1]) glass.quad([s * hx, 0.85, hz], [s * hx, 0.85, -hz], [s * hx, H, -hz], [s * hx, H, hz]);
      for (const s of [-1, 1]) {
        k.mat(blend(WOOD, L.steel, 0.4), K.metal, 3).box(s * (hx * 0.56), 0, 0, hx * 0.56, 0.62, hz * 2 - 1.4, 0.03); k.mat(dull(L.earth, 0.4), K.leaf).box(s * (hx * 0.56), 0.6, 0, hx * 0.5, 0.05, hz * 2 - 1.6);
        for (let v = -hz + 1.2; v < hz - 1; v += 0.62) for (const u of [0.42, 0.7]) { const px = s * hx * u + rng.range(-0.1, 0.1), e = { greens: 0.45, lamps: 0.6, tall: 1.3 }[plant] * rng.range(0.7, 1.2), w = 0.3; for (const q of [0, 1]) { const t = rng.range(0, 3.1) + q * 1.57, c = Math.cos(t) * w, d = Math.sin(t) * w; k.mat(rng.pick([[0.08, 0.24, 0.05], [0.12, 0.3, 0.07], [0.06, 0.18, 0.08]] as Rgb[]), K.leaf, v).quad([px - c * 0.4, 0.62, v - d * 0.4], [px + c * 0.4, 0.62, v + d * 0.4], [px + c * 1.2, 0.62 + e, v + d * 1.2], [px - c * 1.2, 0.62 + e, v - d * 1.2]); } if (plant === 'lamps' && rng.chance(0.6)) k.glow([1, 0.24, 0.34], 1.8).ball(px, 0.62 + e * 0.8, v, 0.06, 6); }
        k.glow(glow, 5).box(s * hx * 0.5, H + top * 0.55, 0, 0.1, 0.05, hz * 1.8);
      }
      if (!sky.air) for (const e of [-1, 1]) k.at(0, 0, e * (hz + 0.9), () => { k.mat([0.42, 0.41, 0.39], K.wall, 5); for (const s of [-1, 1]) k.box(s * 0.95, b, 0, 0.16, 2.4 - b, 1.7, 0.03); k.box(0, 2.35, 0, 2.1, 0.18, 1.8, 0.04); k.mat(L.trim, K.hazard).box(0, 2.1, 0.9, 1.75, 0.24, 0.08); k.glow([0.3, 1, 0.5], 4).box(0, 2.42, 0.93, 0.3, 0.08, 0.05); }, e < 0 ? Math.PI : 0);
    }, y);
    for (const s of [-1, 1]) { this.part(p, s * (hx - 0.1), 0, 0, 0.2, hz, lo - 2, y + H + 0.7); this.part(p, s * (hx * 0.56), 0, 0, hx * 0.28, hz - 0.7, lo - 2, y + 0.62, true); for (const e of [-1, 1]) this.part(p, s * (hx / 2 + 0.35), e * (hz - 0.1), 0, (hx - 0.75) / 2, 0.16, lo - 2, y + H + 1); }
    this.S.slab({ x, z, r, hx: hx - 0.1, hz: hz + 0.6, y }); this.S.lid({ x, z, r, hx, hz, y: y + H + top * 0.7 }); for (const e of [-1, 1]) { const [a, b] = outOf(p, 0, e * (hz + 1.3)), g = this.ground(...outOf(p, 0, e * (hz + 2))); this.S.slab({ x: a, z: b, r, hx: 0.9, hz: 0.8, y: (y + g) / 2, sz: (-e * (y - g)) / 1.6 }); }
    for (const v of [-0.6, 0, 0.6]) { const [a, b] = outOf(p, 0, v * hz); this.lamps.push({ x: a, y: y + H + top * 0.4, z: b, c: glow, p: 9, r: 9, far: v === 0 }); this.sparks.push({ x: a, y: y + H, z: b, s: 2.4, c: dull(glow, 0.22), k: 0 }); }
    this.plot(x, z, Math.hypot(hx, hz) * 0.72); for (const e of [-1, 1]) this.plot(...outOf(p, 0, e * hz * 0.7), hx + 1);
  }
}

/** Somebody's house, the way their people build one, on a base that takes up the slope. The door looks along +z. Returns how far from its middle its walls are. */
export function cottage(y: Yard, x: number, z: number, r: number, who: PeopleId | null, big = false): number {
  const { k, L, rng } = y, P = who ? PEOPLES[who] : null, wall: Rgb = P ? rng.pick(P.walls) as Rgb : rng.pick([[0.46, 0.41, 0.33], [0.36, 0.2, 0.14], [0.3, 0.33, 0.33], [0.5, 0.47, 0.42]] as Rgb[]), hang: Rgb = P ? rng.pick(P.cloth) as Rgb : rng.pick(L.cloth), lit: Rgb = P ? rng.pick(P.light) as Rgb : L.light, s = (big ? 1.35 : 1) * rng.range(0.94, 1.08), W = 2.7 * s, D = 2.5 * s, [lo, hi] = y.span(x, z, r, W, D), top = hi + 0.18, b = lo - hi - 0.8;
  const eave = (h: number) => { const [u, v] = [x + Math.sin(r) * (D + 0.5), z + Math.cos(r) * (D + 0.5)]; y.lamp(u, top + h, v, { c: lit, p: 4.5, r: 9, s: 0.7 }); }, ring = (n: number, rad: number, h: number, off = 0): P3[] => Array.from({ length: n }, (_, i) => { const a = -((i + off) / n) * TAU; return [Math.cos(a) * rad, h, Math.sin(a) * rad]; });
  let hard = 3;
  const step = () => { k.mat(STONE, K.leaf, 3).box(0, b, D + 0.35, 1.5, -b - 0.06, 0.9, 0.04); };
  y.at(x, z, r, () => {
    if (!y.sky.air) {
      // Nobody's grandmother's house, but it holds air: a dome over a drum, the lock in front, and the family's own colours on it.
      k.mat(blend(wall, PALE, 0.5), K.wall, 2).lathe([[W * 1.02, b], [W * 1.02, 1.15]], 20); k.mat(wall, K.hull, rng.next() * 9); k.fine = 1.6; k.lathe(Array.from({ length: 8 }, (_, i) => [Math.cos((i / 7) * 1.5708) * W * 1.02, 1.15 + Math.sin((i / 7) * 1.5708) * W * 0.72] as [number, number]), 20, { crease: 1 }); k.fine = 1;
      k.mat(hang, K.metal, 1).lathe([[W * 1.05, 1.05], [W * 1.05, 1.3]], 20); for (const a of [0.9, 2.24, 3.8, 5.3]) k.at(Math.cos(a) * W, 0, Math.sin(a) * W, () => y.window(0, 0.42, 0, 0.8, 0.5, lit), Math.PI / 2 - a);
      k.mat([0.42, 0.41, 0.39], K.wall, 5); for (const e of [-1, 1]) k.box(e * 0.8, b, D + 0.5, 0.16, 2.3 - b, 1.6, 0.03); k.box(0, 2.22, D + 0.5, 1.8, 0.18, 1.7, 0.05); y.door(0, 0, D + 1.2, hang); k.glow([0.3, 1, 0.5], 4).box(0, 2.42, D + 1.32, 0.24, 0.07, 0.04);
      k.mat(L.steel, K.metal, 3); for (const e of [0.4, 1.1]) k.at(-W * 0.95 - 0.5, 0, -e, () => k.lathe([[0.3, b], [0.3, 1.25], [0.15, 1.45], [0, 1.5]], 10)); k.rod([W * 0.3, W * 0.72 + 1, -0.4], [W * 0.3, W * 0.72 + 2.6, -0.4], 0.03, 5); hard = 1.15 + W * 0.5; return;
    }
    switch (who) {
      case 'veshi': { // On stilts over a little water of their own, with a roof turned up at the ends to let the rain say hello.
        k.mat([0.16, 0.1, 0.07], K.leaf, 1); for (const e of [-1, 1]) for (const v of [-1, 0, 1]) k.rod([e * W * 0.85, b, v * D * 0.85], [e * W * 0.85, 0.7, v * D * 0.85], 0.12, 6); k.box(0, 0.56, 0.3, W * 2.1, 0.14, D * 2.6, 0.02); for (let i = 0; i < 3; i++) k.box(0, 0.14 * i + 0.02, D + 1.9 - i * 0.32, 1.3, 0.1, 0.34);
        k.mat(wall, K.leaf, 2).box(0, 0.7, 0, W * 1.75, 2.1, D * 1.7, 0.04); k.mat([0.16, 0.1, 0.07], K.leaf, 5); for (const e of [-1, 0, 1]) for (const v of [-1, 1]) k.box(e * W * 0.86, 0.7, v * D * 0.86, 0.14, 2.2, 0.14); y.door(0, 0.7, D * 0.86, hang); for (const e of [-1, 1]) y.window(e * W * 0.52, 1.35, D * 0.86, 0.75, 0.85, lit, [0.16, 0.1, 0.07]);
        for (const e of [-1, 1]) { k.mat(blend(wall, [0.16, 0.13, 0.08], 0.55), K.leaf, 6); cloth(k, 8, 8, (u, v) => { const q = v * 2 - 1, up = Math.abs(q) ** 3 * 0.75; return [e * u * W * 1.25, 4.35 - 1.65 * u ** 0.8 + up + (u > 0.8 ? (u - 0.8) * 1.6 : 0), (e > 0 ? -q : q) * D * 1.3]; }); } k.mat(hang, K.metal, 1).rod([0, 5.1, -D * 1.33], [0, 4.4, -D * 0.8], 0.07, 5); k.rod([0, 5.1, D * 1.33], [0, 4.4, D * 0.8], 0.07, 5); k.rod([0, 4.42, -D], [0, 4.42, D], 0.08, 5);
        for (const e of [-1, 1]) { k.mat(L.dark).rod([e * W * 0.9, 3.1, D * 1.2], [e * W * 0.9, 2.75, D * 1.2], 0.01, 3); k.glow(lit, 3).at(e * W * 0.9, 2.4, D * 1.2, () => k.lathe([[0.02, 0], [0.16, 0.08], [0.18, 0.2], [0.1, 0.34], [0, 0.36]], 9)); } hard = 2.9; break; }
      case 'korrum': { // Cut, not built: battered walls a yard thick, a slab for a lid, and a chimney that has never been cold.
        k.mat(wall, K.leaf, 2).loft([[b, 1.12], [0.4, 1.06], [2, 0.92], [2.25, 0.9]].map(([h, q]) => [[W * q!, h!, D * q!], [W * q!, h!, -D * q!], [-W * q!, h!, -D * q!], [-W * q!, h!, D * q!]] as P3[]), { crease: 0.2 }); k.mat(dull(wall, 0.75), K.leaf, 4).box(0, 2.2, 0, W * 2.05, 0.38, D * 2.05, 0.08); k.box(0, 2.56, 0, W * 1.4, 0.22, D * 1.4, 0.06);
        k.mat(dull(wall, 0.6), K.leaf, 3).box(0, 0, D * 0.96, 1.75, 1.95, 0.5, 0.08); k.mat([0.32, 0.14, 0.05], K.metal, 2).box(0, 0, D * 0.96 + 0.2, 1.05, 1.6, 0.14, 0.02); for (const e of [-1, 1]) { k.glow(lit, 2.6).box(e * W * 0.62, 1, D * 0.99, 0.5, 0.3, 0.1); k.mat(dull(wall, 0.6), K.leaf).box(e * W * 0.62, 1.32, D * 1.02, 0.8, 0.16, 0.24, 0.03); }
        k.mat(dull(wall, 0.8), K.leaf, 5).box(-W * 0.6, 2.4, -D * 0.4, 0.95, 1.7, 0.95, 0.06); k.glow([1, 0.32, 0.07], 4).box(-W * 0.6, 4.1, -D * 0.4, 0.6, 0.05, 0.6); y.sparks.push({ x: x - Math.cos(r) * W * 0.6, y: top + 4.3, z: z + Math.sin(r) * W * 0.6, s: 1.6, c: [1.5, 0.5, 0.12], k: 0 }); hard = 2.4; break; }
      case 'ithiri': { // Up instead of along, on poles, with something to catch the wind.
        const H = 6.4 * s; k.mat(wall, K.wall, 2).loft([[b, 0.62], [1, 0.56], [H * 0.6, 0.5], [H * 0.62, 0.74], [H, 0.8]].map(([h, q]) => ring(8, W * q! * 1.05, h!, 0.5)), { crease: 0.3 }); k.mat(hang, K.leaf, 3).loft([[H - 0.1, 0.98], [H + 0.5, 0.7], [H + 2.4, 0.05]].map(([h, q]) => ring(8, W * q! * 1.05, h!, 0.5)), { crease: 0.3 }); y.door(0, 0, W * 0.57, hang, 0.85, 1.95);
        for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => y.window(0, H * 0.72, W * 0.76, 0.75, 1, lit, [0.2, 0.13, 0.08]), i * 1.5708); k.mat([0.2, 0.13, 0.08], K.leaf); for (const a of [0.8, 2.4, 3.9, 5.5]) k.rod([Math.cos(a) * W, b, Math.sin(a) * W], [Math.cos(a) * W * 0.6, H * 0.66, Math.sin(a) * W * 0.6], 0.08, 6); k.rod([0, H + 2, 0], [0, H + 4.2, 0], 0.035, 5);
        for (const e of [0, 1, 2]) { k.mat(P!.cloth[e % P!.cloth.length] as Rgb, K.leaf, e); cloth(k, 7, 2, (u, v) => [u * 1.5 + 0.03, H + 4 - e * 0.55 - v * 0.4 - u * 0.15, Math.sin(u * 5 + e) * 0.16 * u]); } hard = H; break; }
      case 'tessar': { // A thick white cube, a cool blue lid, and shade hung out in front.
        const H = 3.1; k.mat(wall, K.leaf, 2).box(0, b, 0, W * 2, H - b, D * 2, 0.12); k.box(0, H - 0.05, 0, W * 2.08, 0.34, D * 2.08, 0.05); k.mat([0.1, 0.27, 0.42], K.tile, 3).at(-W * 0.3, H + 0.2, -D * 0.25, () => k.lathe([[W * 0.62, 0], [W * 0.62, 0.35], ...Array.from({ length: 7 }, (_, i) => [Math.cos((i / 6) * 1.57) * W * 0.6, 0.35 + Math.sin((i / 6) * 1.57) * W * 0.6] as [number, number])], 18, { crease: 0.8 }));
        k.mat([0.1, 0.27, 0.42], K.tile, 1).box(0, 0, D + 0.02, 1.7, 2.7, 0.08, 0.02); y.door(0, 0, D + 0.06, [0.16, 0.1, 0.05]); for (const e of [-1, 1]) for (const h of [0.95, 1.95]) k.glow(lit, 1.7).box(e * W * 0.62, h, D + 0.02, 0.42, 0.7, 0.06);
        k.mat(hang, K.leaf, 5); cloth(k, 10, 6, (u, v) => [lerp(-W, W, u), H - 0.1 - v * 0.6 - 0.22 * Math.sin(v * Math.PI) * (0.6 + 0.4 * Math.sin(u * Math.PI)), D + v * 2.4]); k.mat([0.2, 0.13, 0.08], K.leaf); for (const e of [-1, 1]) k.rod([e * W, b, D + 2.4], [e * W, H - 0.65, D + 2.4], 0.05, 6); hard = H + 0.3; break; }
      case 'nuumi': { // A cap on a stalk that glows underneath, dim enough to be polite.
        const cap = rng.pick([[0.12, 0.09, 0.2], [0.09, 0.14, 0.2], [0.2, 0.1, 0.24]] as Rgb[]); k.mat(wall, K.leaf, 2).lathe([[W * 0.95, b], [W * 0.8, 0.8], [W * 0.72, 2.1], [W * 0.95, 2.6]], 18, { crease: 1 }); k.mat(cap, K.leaf, 4).lathe([[W * 1.5, 2.15], [W * 1.52, 2.35], [W * 1.3, 3.1], [W * 0.85, 3.75], [W * 0.3, 4.1], [0, 4.15]], 22, { crease: 1.2 }); k.mat(dull(wall, 1.3), K.leaf, 1).lathe([[W * 0.9, 2.5], [W * 1.5, 2.17]], 22); k.glow(lit, 1.5).lathe([[W * 1.44, 2.13], [W * 1.32, 2.16]], 22);
        for (let i = 0; i < 9; i++) { const a = rng.range(0, TAU), q = rng.range(0.4, 0.85); k.glow(lit, 1.4).ball(Math.cos(a) * W * 1.45 * q, 2.3 + (1 - q * q) * 1.95, Math.sin(a) * W * 1.45 * q, 0.1 + rng.next() * 0.1, 7, 0.06); } y.door(0, 0, W * 0.84, blend(wall, hang, 0.6), 0.85, 1.75); for (const a of [0.9, -0.9]) k.at(Math.sin(a) * W * 0.8, 1.2, Math.cos(a) * W * 0.8, () => k.glow(lit, 2).ball(0, 0, 0, 0.27, 12), a); hard = 3.2; break; }
      case 'thessil': { // Planted, and waited for.
        const H = 3.6 * s, bark = P!.walls[rng.int(0, 3)] as Rgb; k.mat(bark, K.leaf, 2).loft([[b, 1.35], [0.1, 1.05], [1.2, 0.86], [2.4, 0.84], [H, 0.62], [H + 0.6, 0.3]].map(([h, q], j) => Array.from({ length: 16 }, (_, i) => { const a = -(i / 16) * TAU, w = 1 + 0.09 * Math.sin(a * 5 + j * 0.5) * (j < 2 ? 1.8 : 1); return [Math.cos(a) * W * q! * w, h!, Math.sin(a) * W * q! * w] as P3; })), { crease: 1.2, caps: true });
        k.mat(dull(bark, 0.6), K.leaf, 3).at(0, 0, W * 0.88, () => k.box(0, 0, 0, 1.4, 2.25, 0.3, 0.12)); y.door(0, 0, W * 0.96, hang, 0.9, 1.95); for (const a of [0.95, -0.95, 2.6]) k.at(Math.sin(a) * W * 0.87, 1.5, Math.cos(a) * W * 0.87, () => { k.mat(dull(bark, 0.7), K.leaf).ball(0, 0, -0.06, 0.42, 10); k.glow(lit, 1.8).ball(0, 0, 0.08, 0.32, 10); }, a);
        for (let i = 0; i < 5; i++) { const a = i * 1.26 + rng.next(), q = W * 0.9; k.mat(bark, K.leaf).rod([Math.cos(a) * W * 0.3, H - 0.2, Math.sin(a) * W * 0.3], [Math.cos(a) * q, H + 1.1, Math.sin(a) * q], 0.15, 6, 0.05); y.bush(Math.cos(a) * q, H + 1.5, Math.sin(a) * q, 1.35 * s, [[0.12, 0.2, 0.05], [0.18, 0.27, 0.07], [0.09, 0.16, 0.05]], 46, 0.34); } y.bush(0, H + 1.7, 0, 1.7 * s, [[0.12, 0.2, 0.05], [0.2, 0.3, 0.08]], 50, 0.36); hard = H; break; }
      case 'kyth': { // Three cells of a comb, every door open to the next.
        for (const [u, v, q, h] of [[0, 0.35, 0.86, 3.1], [-0.78, -0.6, 0.66, 2.5], [0.8, -0.62, 0.7, 3.8]] as const) k.at(u * W, 0, v * D, () => { const R = W * q; k.mat(wall, K.leaf, u).loft([[b, 1], [h * 0.55, 1.06], [h, 0.92], [h + 0.5, 0.55], [h + 0.62, 0]].map(([e, w]) => ring(6, R * Math.max(0.02, w!), e!)), { crease: 0.25 }); k.mat(dull(wall, 0.6), K.leaf).loft([[h * 0.5, 1.12], [h * 0.6, 1.12]].map(([e, w]) => ring(6, R * w!, e!)), { crease: 0.2, caps: true }); for (let i = 0; i < 6; i++) if (i !== 1 || u) k.at(0, 0, 0, () => { k.glow(lit, 1.5).at(0, h * 0.74, R * 0.86, () => k.lathe([[0.3, 0], [0, 0.06]], 6), 0, Math.PI / 2); }, (i + 0.5) * (TAU / 6) + 0); });
        y.door(0, 0, D * 0.35 + W * 0.78, [0.2, 0.12, 0.04], 0.95, 1.95); hard = 3.4; break; }
      case 'unowned': { // Two standard modules, one standard roof, and a perfectly square doormat.
        k.mat([0.4, 0.41, 0.42], K.wall, 1).box(0, b, 0, W * 2.05, -b, D * 1.75, 0.02); k.mat(wall, K.hull, 3); k.fine = 1.5; k.box(0, 0.02, 0, W * 2, 2.55, D * 1.7, 0.07); k.mat(P!.walls[1] as Rgb, K.hull, 5).box(W * 0.32, 2.66, 0, W * 1.3, 2.3, D * 1.55, 0.07); k.fine = 1; k.mat(L.dark).box(0, 2.55, 0, W * 1.96, 0.12, D * 1.6); y.door(-W * 0.45, 0.02, D * 0.86, [0.42, 0.43, 0.44]); k.glow(lit, 3).box(-W * 0.45, 2.25, D * 0.87, 0.9, 0.06, 0.05);
        y.window(W * 0.45, 0.95, D * 0.86, 1.5, 0.85, lit); y.window(W * 0.35, 3.45, D * 0.785, 2.2, 0.7, lit); k.mat(L.steel, K.solar).at(-W * 0.62, 2.72, 0, () => k.box(0, 0, 0, W * 0.6, 0.06, D * 1.3), 0, 0, -0.18); for (let i = 0; i < 7; i++) k.mat(L.steel).box(-W * 1.02, 0.3 + i * 0.33, -D * 0.4, 0.08, 0.04, 0.6); hard = 5; break; }
      default: { // Boards, a porch, a chimney that leans the way the wind goes.
        const H = 2.5; k.mat(STONE, K.leaf, 1).box(0, b, 0, W * 2.02, -b + 0.05, D * 2.02, 0.03); k.mat(wall, K.leaf, 2).box(0, 0, 0, W * 1.92, H, D * 1.92, 0.03); for (let i = 1; i < 8; i++) k.mat(dull(wall, 0.72), K.leaf, i).box(0, i * 0.32, 0, W * 1.94, 0.03, D * 1.94); const roof: Rgb = rng.pick([[0.12, 0.13, 0.15], [0.24, 0.09, 0.06], [0.15, 0.17, 0.11]] as Rgb[]);
        for (const e of [-1, 1]) { k.mat(wall, K.leaf, 2).tri([-e * W * 0.96, H, e * D * 0.96], [e * W * 0.96, H, e * D * 0.96], [0, H + 1.75, e * D * 0.96]); k.mat(roof, K.box, 4); cloth(k, 1, 1, (u, v) => [e * u * W * 1.18, H + 1.85 - u * 2.15, (e > 0 ? 1 - v * 2 : v * 2 - 1) * D * 1.14]); } k.mat(dull(roof, 0.7)).rod([0, H + 1.86, -D * 1.14], [0, H + 1.86, D * 1.14], 0.07, 6);
        y.door(-W * 0.3, 0, D * 0.96, hang); y.window(W * 0.42, 0.85, D * 0.96, 1.05, 0.95, lit, PALE); k.at(0, 0, 0, () => y.window(0, 0.9, W * 0.96, 1, 0.9, lit, PALE), Math.PI / 2); k.at(0, 0, 0, () => y.window(0, 0.9, W * 0.96, 1, 0.9, lit, PALE), -Math.PI / 2); k.mat(STONE, K.leaf, 6).at(W * 0.55, H, -D * 0.3, () => k.box(0, 0, 0, 0.62, 2.3, 0.62, 0.05), 0, 0, 0.03);
        k.mat(roof, K.box, 2).at(-W * 0.3, H - 0.1, D * 0.96, () => k.box(0, 0, 0.7, 2.3, 0.06, 1.5), 0, 0.16); k.mat(WOOD, K.leaf); for (const e of [-1, 1]) k.rod([-W * 0.3 + e, b, D + 1.25], [-W * 0.3 + e, H - 0.25, D + 1.25], 0.05, 6); hard = H + 1; }
    }
    step();
  }, top);
  const box = who === 'ithiri' ? 0.7 : who === 'nuumi' || (who && !y.sky.air) ? 0.9 : who === 'veshi' ? 0.88 : 1; if (y.sky.air) y.S.box({ x, z, r, hx: W * box, hz: D * box, y0: lo - 2, y1: top + (who ? hard : 2.6), top: true });
  else { y.round(x, z, W * 1.03, lo - 2, top + 1.3); for (const [a, q] of [[0.3, 0.98], [0.55, 0.9], [0.8, 0.76], [1, 0.45]] as const) y.round(x, z, W * q, top + 1, top + 1.15 + W * 0.72 * a); y.part({ x, z, r }, -W * 0.95 - 0.5, -0.75, 0, 0.32, 0.7, lo - 2, top + 1.45); }
  // Eaves reach out over whoever stands at the wall: heads and jetpacks find them, and so does an eye that hangs back. Half width, half depth, underside, top.
  const eaves: (readonly [number, number, number, number])[] = !y.sky.air ? [] : !who ? [[1.16, 1.12, 2.2, 2.75], [0.85, 1.12, 2.7, 3.3], [0.5, 1.12, 3.1, 3.9], [0.2, 1.12, 3.6, 4.3]] : who === 'veshi' ? [[1.22, 1.24, 2.75, 3.25], [0.8, 1.24, 3, 3.7], [0.35, 1.24, 3.4, 4.3]] : who === 'nuumi' ? [[1.4, 1.4, 2.2, 3], [1, 1, 2.9, 3.7]] : who === 'korrum' ? [[1.02, 1.02, 2.2, 2.6]] : []; for (const [u, v, a, b] of eaves) y.S.box({ x, z, r, hx: W * u, hz: (who === 'nuumi' ? W : D) * v, y0: top + a, y1: top + b, top: true });
  if (y.sky.air && who === 'veshi') y.S.slab({ x, z, r, hx: W, hz: D * 1.3, y: top + 0.7 }); if (!y.sky.air) y.part({ x, z, r }, 0, D + 0.6, 0, 0.9, 0.8, lo - 2, top + 2.3);
  eave(2.5); y.plot(x, z, W + 2); return Math.max(W, D);
}
