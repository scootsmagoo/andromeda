import { clamp, lerp, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { SMALL, planSmall, type Small } from './underhollow';

/**
 * Countries under the ground: eight sorts of them, each worked out from a seed. Nothing here draws anything or takes any time; `dig` in
 * underdig.ts does. Room axes: metres, +Y up, the way in at z 0 looking along -z from high up in one end wall, so that the first thing
 * anybody sees is all of it at once.
 */
export const SORTS = ['glowwood', 'stillsea', 'chime', 'hanging', 'age', 'chasm', 'salt', 'fog'] as const;
export type Big = (typeof SORTS)[number];
/** The eight, and the ones no larger than a house: see underhollow.ts. */
export type Sort = Big | Small;
export type P3 = [number, number, number];
/** Something that shines and stays where it is. `size`: how many metres off it is still half as bright. */
export interface Lamp { x: number; y: number; z: number; c: Rgb; reach: number; size: number }
/** A way: its middle, `w` metres to either side. `thin`: nothing holds it up but itself. */
export interface Road { at: P3[]; w: number; thin?: number }
export interface Pad { x: number; y: number; z: number; r: number; deep: number; high: number }
/** Something put down by hand. `y` left out: on the floor under `from`. */
export interface Put { id: string; x: number; z: number; y?: number; from?: number; r?: number; s: number | P3; tint?: Rgb; glow?: Rgb; tilt?: number; /** To be walked into: how wide, and how high. */ wall?: [number, number] }
/** Things strewn about. */
export interface Strew { id: string; n: number; s: [number, number]; tall?: [number, number]; tint: Rgb[]; glow?: number | Rgb; on?: 'floor' | 'roof'; /** Least upness of the ground. */ flat?: number; y?: [number, number]; lean?: number; ok?: (x: number, z: number, r: Rng) => boolean; /** Metres kept from any way. */ off?: number; wall?: [number, number]; sink?: number }
/** Air that goes up, and takes people with it. */
export interface Lift { x: number; z: number; r: number; y0: number; y1: number }
export interface Under {
  sort: Sort; seed: number; /** Which way round it is. */ m: 1 | -1; min: P3; max: P3; cell: number; door: P3; A: number; B: number; zc: number;
  roads: Road[]; pads: Pad[]; /** By name: where something happens. y NaN: on the floor. */ spots: Record<string, P3>; lamps: Lamp[]; puts: Put[]; strew: Strew[]; lifts: Lift[];
  sea?: number; /** Metres a second a second, where things are lighter than they should be. */ gravity?: number; /** Floor and roof before anything is added. */ h(x: number, z: number): number; t(x: number, z: number): number; wall(x: number, z: number): number; more?(x: number, y: number, z: number, d: number): number; rough: number;
  /** How many lights there are in the roof. */ worms: number;
}
/** Which of them a world has: no two of the same. */
export function sortOf(world: number, nth: number): Big { const r = new Rng(hash32(world, 0x0de7)), l = [...SORTS]; for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i), q = l[i]!; l[i] = l[j]!; l[j] = q; } return l[nth % l.length]!; }

export const smin = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
const N0 = NaN;

/** From the ledge down the wall until there is a floor to step off onto. */
export function wind(p: Pick<Under, 'A' | 'B' | 'zc' | 'h'>, y: number, side: number, fall = 0.34, k = 0.84): P3[] {
  const out: P3[] = []; let a = 0, x = 0, z = p.zc + p.B * k; out.push([x, y, z]);
  for (let i = 0; i < 90; i++) { a += 7 / Math.hypot(p.A * k * Math.cos(a), p.B * k * Math.sin(a)); const nx = Math.sin(a) * p.A * k * side, nz = p.zc + Math.cos(a) * p.B * k; y -= Math.hypot(nx - x, nz - z) * fall * (i % 7 === 6 ? 0.1 : 1); x = nx; z = nz; const f = p.h(x, z); if (y <= f + 0.4) { out.push([x, f + 0.1, z]); break; } out.push([x, y, z]); }
  const e = out[out.length - 1]!; out.push([e[0] * 0.84, p.h(e[0] * 0.84, lerp(e[2], p.zc, 0.1)) + 0.1, lerp(e[2], p.zc, 0.1)]); return out;
}

/** What a plan is put together with. */
export interface Bench { base(o: { A: number; B: number; pow?: number; roof: number; low: number; Hd: number; rough?: number; h(x: number, z: number): number; t?(x: number, z: number): number; rim?: number; worms?: number; cell?: number }): Under; put(u: Under, id: string, x: number, z: number, s: number | P3, o?: Partial<Put>): void; lamp(u: Under, x: number, y: number, z: number, c: Rgb, size?: number, reach?: number): void; spot(u: Under, k: string, x: number, z: number, y?: number): void; nook(u: Under, k: string, a: number, y: number): void; N: Noise; r: Rng; m: 1 | -1; hill(x: number, z: number, w: number, a: number): number }
export function planUnder(sort: Sort, seed: number): Under {
  const r = new Rng(hash32(seed, 0x0de5, SORTS.indexOf(sort as Big))), N = new Noise(hash32(seed, 0x51)), m: 1 | -1 = r.chance(0.5) ? 1 : -1, hill = (x: number, z: number, w: number, a: number) => N.fbm(x, 3.7, z, w, 3, 4) * a;
  const shape = (A: number, B: number, pow = 2) => { const zc = -4 - B; return { A, B, zc, rho: (x: number, z: number) => Math.pow(Math.pow(Math.abs(x) / A, pow) + Math.pow(Math.abs(z - zc) / B, pow), 1 / pow) }; };
  const base = (o: { A: number; B: number; pow?: number; roof: number; low: number; Hd: number; rough?: number; h(x: number, z: number): number; t?(x: number, z: number): number; rim?: number; worms?: number; cell?: number }) => {
    const s = shape(o.A, o.B, o.pow), { rho } = s, rim = o.rim ?? 9;
    const u: Under = {
      sort, seed, m, min: [-o.A - 9, o.low - 9, 2 * s.zc - 2], max: [o.A + 9, o.roof + 13, 13], cell: o.cell ?? 1.5, door: [0, o.Hd, 0], A: o.A, B: o.B, zc: s.zc, roads: [], pads: [{ x: 0, y: o.Hd, z: -15, r: 8.5, deep: 9, high: 9 }], spots: {}, lamps: [], puts: [], strew: [], lifts: [], rough: o.rough ?? 1.6, worms: o.worms ?? 0,
      h: (x, z) => { const q = Math.min(1.1, rho(x, z)); return o.h(x, z) + rim * Math.pow(q, 7); }, t: (x, z) => { const q = Math.min(1, rho(x, z)); return o.low + ((o.t?.(x, z) ?? o.roof) - o.low) * Math.sqrt(Math.max(0.02, 1 - Math.pow(q, 9))); },
      wall: (x, z) => (1 - rho(x, z)) * Math.min(o.A, o.B) + N.fbm(x, 31, z, 34, 2, 6) * 5,
    }; return u;
  };
  const put = (u: Under, id: string, x: number, z: number, s: number | P3, o: Partial<Put> = {}) => { u.puts.push({ id, x, z, s, r: r.range(0, 6.28), ...o }); };
  const lamp = (u: Under, x: number, y: number, z: number, c: Rgb, size = 9, reach = size * 5) => { u.lamps.push({ x, y, z, c, size, reach }); };
  const spot = (u: Under, k: string, x: number, z: number, y = N0) => { u.spots[k] = [x, y, z]; };
  /** A hole in the wall at the end of a crawl, with something in it. */
  const nook = (u: Under, k: string, a: number, y: number, deep = 11) => { const c = Math.sin(a), d = Math.cos(a), x0 = c * u.A * 0.8, z0 = u.zc + d * u.B * 0.8, x1 = c * (u.A - 2), z1 = u.zc + d * (u.B - 2); void deep; u.roads.push({ at: [[x0, y, z0], [(x0 + x1) / 2, y + 0.2, (z0 + z1) / 2], [x1, y + 0.4, z1]], w: 2 }); u.pads.push({ x: x1, y: y + 0.4, z: z1, r: 4.5, deep: 5, high: 5 }); spot(u, k, x1, z1, y + 0.45); };
  const camp = (u: Under, x: number, z: number, c: Rgb = [7, 3.2, 1.1]) => { spot(u, 'camp', x, z); put(u, 'fire', x, z, 1, { glow: [1, 1, 1] }); put(u, 'tent', x + 3.4, z - 1.5, 1, { r: -1.9, wall: [1.1, 1.7] }); put(u, 'roll', x - 2.2, z + 1.2, 1, { r: 0.7 }); put(u, 'post', x - 4.2, z - 2.4, 1, { r: 0.5, glow: [1, 1, 1] }); spot(u, 'bell', x - 4.2, z - 2.4); lamp(u, x, u.h(x, z) + 1.4, z, c, 4, 26); };
  const ledge = (u: Under) => { const y = u.door[1]; u.roads.push({ at: [[0, y, 1], [0, y, -14]], w: 1.8, thin: 5 }); for (const e of [-1, 1]) { put(u, 'post', e * 2.4, -7.5, 1, { y, glow: [1, 1, 1], r: 0 }); } lamp(u, 0, y + 3, -9, [3.2, 2, 1.1], 5, 24); };

  if ((SMALL as readonly string[]).includes(sort)) return planSmall(sort as Small, { base, put, lamp, spot, nook, N, r, m, hill });
  switch (sort) {
    case 'glowwood': {
      const u = base({ A: 104, B: 112, roof: 60, low: 0, Hd: 30, worms: 5200, h: (x, z) => hill(x, z, 52, 7) + 3 + 9 * Math.exp(-(((x + 30 * m) ** 2 + (z + 160) ** 2) / 700)), t: (x, z) => 60 + hill(z, x, 40, 7) }); ledge(u); u.roads.push({ at: wind(u, 30, m), w: 2.7 });
      // The three great ones, and a stair of lesser ones up to each that throws whoever lands on it.
      const big: [number, number, number, number][] = [[-34 * m, -82, 13, 9], [44 * m, -150, 19, 11], [-36 * m, -188, 25, 13]];
      big.forEach(([x, z, y, w], i) => { const f = u.h(x, z); put(u, 'great', x, z, [w, y, w], { glow: [0.35, 0.8, 1], wall: [w * 0.16, y * 0.8] }); spot(u, `w${i}`, x, z, f + y * 1.02); for (let j = 0; j < 2 + i; j++) { const a = j * 2.1 + i * 2 + 0.6, q = w * (1.32 - j * 0.07), sy = y * ((j + 0.75) / (3.1 + i)), s = 3.9; put(u, 'spring', x + Math.cos(a) * q, z + Math.sin(a) * q, [s, sy, s], { glow: [1, 0.4, 0.75], r: 0 }); } lamp(u, x, f + y * 0.72, z, [1.6, 4.4, 5.6], 13, 62); });
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.4, q = 0.35 + 0.42 * ((i * 0.618) % 1), x = Math.sin(a) * u.A * q, z = u.zc + Math.cos(a) * u.B * q; lamp(u, x, u.h(x, z) + 4, z, i % 3 ? [1, 3.6, 3.4] : [4.2, 1.4, 3.4], 9, 42); }
      spot(u, 'who', 12 * m, -78); spot(u, 'end', -30 * m, -160); camp(u, 20 * m, -66); nook(u, 's0', 2.2 * m, 9); nook(u, 's1', -1.1 * m, 16); spot(u, 's2', 70 * m, -120);
      u.strew.push({ id: 'cap0', n: 90, s: [5, 11], tall: [7, 17], tint: [[0.5, 0.2, 0.34], [0.26, 0.24, 0.5], [0.5, 0.36, 0.2]], glow: [0.3, 1, 0.95], off: 5, wall: [0.11, 0.8], sink: 0.2 }, { id: 'cap1', n: 190, s: [1.6, 4], tall: [2, 5.5], tint: [[0.55, 0.3, 0.2], [0.3, 0.42, 0.5], [0.5, 0.2, 0.42]], glow: [0.8, 0.55, 1], off: 3.4, sink: 0.1 }, { id: 'cap2', n: 420, s: [0.35, 1.1], tint: [[0.5, 0.5, 0.42], [0.55, 0.3, 0.3]], glow: [0.4, 1, 0.8], off: 2.6 }, { id: 'frond', n: 420, s: [0.8, 2], tint: [[0.1, 0.24, 0.22], [0.2, 0.16, 0.3]], glow: [0.1, 0.5, 0.5], off: 3 }, { id: 'hang', n: 130, s: [0.6, 1], tall: [6, 17], tint: [[0.4, 0.42, 0.5]], glow: [0.5, 0.9, 1], on: 'roof' }); return u;
    }
    case 'stillsea': {
      const isle = [6 * m, -138] as const, u = base({ A: 118, B: 122, roof: 50, low: -13, Hd: 23, rim: 12, worms: 900, h: (x, z) => { const shore = smoothstep(-66, -34, z) * 8 + smoothstep(-208, -232, z) * 6, i = Math.hypot(x - isle[0], (z - isle[1]) * 1.15), reef = Math.hypot(x + 62 * m, z + 168); return -9 + shore + 1.5 * hill(x, z, 30, 1.2) + 21 * Math.pow(smoothstep(40, 6, i), 1.25) + 8.2 * smoothstep(26, 12, reef); }, t: (x, z) => 50 + hill(z, x, 36, 9) - 8 * smoothstep(20, 90, Math.abs(x)) }); u.sea = 0;
      ledge(u); u.roads.push({ at: wind(u, 23, m, 0.34), w: 2.7 }); camp(u, 12 * m, -33); spot(u, 'who', 2 * m, -43); spot(u, 'boat', -4 * m, -62, 0.1); spot(u, 'w0', -62 * m, -168); spot(u, 'w1', 70 * m, -150, 0.1); spot(u, 'w2', isle[0] + 9 * m, isle[1] + 10); spot(u, 'end', isle[0], isle[1]);
      put(u, 'tower', isle[0], isle[1], 1, { r: Math.PI * 0.5, wall: [2.6, 11] }); put(u, 'hull', -66 * m, -172, 1, { r: 0.7, tilt: 0.35 }); put(u, 'jetty', -1 * m, -56, 1, { y: 0.5, r: 0 }); put(u, 'hut', 14 * m, -45, 1, { r: 3.3, glow: [1, 0.6, 0.3], wall: [2.6, 4] }); put(u, 'net', 6 * m, -49, 1, { r: 0.4 });
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, x = Math.sin(a) * 86, z = -130 + Math.cos(a) * 76; lamp(u, x, -5, z, i % 2 ? [0.4, 3, 3.6] : [0.6, 1.6, 4.4], 16, 70); } lamp(u, isle[0], 24, isle[1], [5.5, 3.4, 1.5], 16, 90); lamp(u, 14 * m, 4, -45, [5, 2.4, 0.9], 5, 26);
      spot(u, 'slow', isle[0] - 46 * m, isle[1] + 26); spot(u, 's0', 0, -228); nook(u, 's1', 1.6 * m, 4); spot(u, 's2', -38 * m, -98, -9.1); u.pads.push({ x: -38 * m, y: -9.2, z: -98, r: 5, deep: 3, high: 4 });
      u.strew.push({ id: 'spike', n: 210, s: [2, 6], tall: [6, 24], tint: [[0.3, 0.34, 0.36], [0.24, 0.3, 0.34]], on: 'roof' }, { id: 'kelp', n: 260, s: [0.8, 1.3], tall: [3, 7.5], tint: [[0.05, 0.3, 0.28], [0.1, 0.22, 0.36]], glow: [0.1, 0.9, 1], y: [-14, -3] }, { id: 'cap1', n: 60, s: [0.8, 2.4], tint: [[0.4, 0.5, 0.5], [0.5, 0.4, 0.3]], glow: [0.3, 0.8, 1], y: [0.6, 20], off: 3 }, { id: 'rock', n: 150, s: [0.5, 2.6], tint: [[0.14, 0.16, 0.17]], off: 3, sink: 0.3 }, { id: 'frond', n: 160, s: [0.7, 1.6], tint: [[0.1, 0.24, 0.2]], glow: [0.1, 0.5, 0.6], y: [0.4, 20], off: 2.8 }); return u;
    }
    case 'chime': {
      const mid = (z: number) => m * 30 * Math.sin((z + 20) / 33), u = base({ A: 100, B: 120, roof: 70, low: 0, Hd: 34, rough: 2, rim: 3, worms: 500, h: (x, z) => { const d = Math.abs(x - mid(z)) + N.fbm(x, 9, z, 26, 2, 6) * 6; return 1.2 + 15 * smoothstep(13, 19, d) + 15 * smoothstep(30, 37, d) + hill(x, z, 20, 1.6) + 8 * smoothstep(60, 95, d); }, t: (x, z) => 70 + hill(z, x, 30, 9) }); ledge(u); u.roads.push({ at: wind(u, 34, m, 0.36, 0.86), w: 2.7 });
      // Down from the top of it to the bottom in two turns, and two spans across.
      const A: P3 = [mid(-70) + 26 * m, 31, -70], ramp: P3[] = []; for (let i = 0; i <= 11; i++) { const z = -62 - i * 6.5; ramp.push([mid(z) + m * lerp(40, 11, i / 11), lerp(31, 1.4, i / 11), z]); } void A; u.roads.push({ at: ramp, w: 2.4 });
      for (const [z, y] of [[-92, 31], [-176, 30]] as const) { const x = mid(z); u.roads.push({ at: [-44, -30, -15, 0, 15, 30, 44].map((d): P3 => [x + d, y + 2.4 * (1 - (d / 44) ** 2), z + d * 0.14]), w: 1.9, thin: 2.6 }); }
      const five: [number, number, number][] = [[-52, 0, 1], [-90, -4, 0], [-128, 5, 0], [-164, -4, 0], [-204, 4, 1]]; five.forEach(([z, d], i) => { const x = mid(z) + d, hi = i === 0 || i === 4; spot(u, `c${i}`, hi ? mid(z) - 46 * m : x, z); const q = u.spots[`c${i}`]!, tint = [[1, 0.3, 0.35], [1, 0.7, 0.2], [0.4, 1, 0.45], [0.3, 0.75, 1], [0.75, 0.4, 1]][i] as Rgb; put(u, 'prism', q[0], q[2], [3.2, 9 + i, 3.2], { tint, glow: [tint[0] * 0.5, tint[1] * 0.5, tint[2] * 0.5], wall: [1.5, 8] }); lamp(u, q[0], u.h(q[0], q[2]) + 5, q[2], [tint[0] * 5, tint[1] * 5, tint[2] * 5], 11, 52); });
      spot(u, 'end', mid(-220), -220); put(u, 'heart', mid(-220), -221, 5, { tint: [1, 0.95, 0.85], glow: [0.5, 0.45, 0.4], wall: [2.2, 7] }); lamp(u, mid(-220), 7, -218, [5, 4.6, 4], 12, 54); for (let i = 0; i < 6; i++) { const z = -40 - i * 34, e = i % 2 ? 1 : -1; lamp(u, mid(z) + e * 54, 44, z, i % 3 === 0 ? [1, 2.4, 4.4] : [3, 1.6, 4], 15, 70); }
      spot(u, 'who', 8 * m, -44); camp(u, -12 * m, -50); nook(u, 's0', 1.7 * m, 32); spot(u, 's1', mid(-150), -150); spot(u, 's2', mid(-176), -176, 33);
      u.strew.push({ id: 'crystal0', n: 210, s: [2, 7], tint: [[0.5, 0.75, 1], [0.85, 0.55, 1], [1, 0.75, 0.55]], glow: 0.35, off: 3.6, lean: 0.35, sink: 0.05 }, { id: 'crystal1', n: 260, s: [0.6, 2.2], tint: [[0.6, 0.85, 1], [0.95, 0.6, 0.9]], glow: 0.3, off: 2.8, lean: 0.5 }, { id: 'crystal2', n: 150, s: [3, 9], tint: [[0.55, 0.7, 1], [0.8, 0.6, 1]], glow: 0.35, on: 'roof', lean: 0.3 }, { id: 'rock', n: 120, s: [0.4, 1.8], tint: [[0.16, 0.14, 0.2]], off: 3, sink: 0.3 }); return u;
    }
    case 'hanging': {
      const R = (y: number) => 5 + 30 * Math.pow(clamp((y + 30) / 88, 0, 1), 1.25), zs = -116, u = base({ A: 96, B: 112, roof: 62, low: -48, Hd: 24, rim: 14, worms: 1700, h: (x, z) => -46 + hill(x, z, 40, 5), t: () => 62 });
      u.more = (x, y, z, d) => { const q = Math.hypot(x, z - zs), a = Math.atan2(x, z - zs), w = R(y) + Math.sin(a * 5 + y * 0.07) * 1.6 + N.fbm(x, y, z, 15, 2, 4) * 2.4; return smin(d, y < -30 ? Math.hypot(q - 0, y + 30) - 4 : (q - w) * 0.9, 7); }; ledge(u);
      const way: P3[] = [], pads: [number, number, number, number][] = []; let a = 0; for (let i = 0; i <= 78; i++) { const y = lerp(27, -25, i / 78), q = R(y) + 3; if (i) a += 6.5 / q; way.push([Math.sin(a) * q * m, y, zs + Math.cos(a) * q]); if (i % 7 === 3) pads.push([Math.sin(a) * (q + 6.4) * m, y, zs + Math.cos(a) * (q + 6.4), a]); } const up: P3[] = []; { let b = 0; for (let i = 0; i < 26; i++) { const y = 27 + i * 0.9, q = R(y) + 3; if (i) b -= 6.5 / q; up.push([Math.sin(b) * q * m, y, zs + Math.cos(b) * q]); } }
      u.roads.push({ at: way, w: 2.6, thin: 4 }, { at: up, w: 2.4, thin: 4 }); const gate = way[0]!; u.roads.push({ at: [[0, 24, -18], [1, 25.6, -30], [0.6, 27, -44], [0, 27.6, -56], [0, 27.2, gate[2] + 1]], w: 2, thin: 3 });
      pads.forEach(([x, y, z, b], i) => { u.pads.push({ x, y, z, r: 5, deep: 3.4, high: 7 }); const s = 0.95; put(u, i % 3 === 1 ? 'pod1' : 'pod0', x, z, s, { y, r: b * m + Math.PI, glow: [1, 0.62, 0.34], wall: [2.5, 4] }); lamp(u, x, y + 2.4, z, [4.6, 2.5, 1.1], 5, 27); });
      way.forEach((p, i) => { if (i % 7 === 0) { put(u, 'post', p[0] + Math.sin(i) * 0.1, p[2], 1, { y: p[1], glow: [1, 1, 1], r: 0 }); lamp(u, p[0], p[1] + 2.4, p[2], [7, 4.1, 1.9], 6, 28); } }); const W = (i: number): P3 => way[i]!; u.spots.w0 = W(18); u.spots.w1 = W(44); u.spots.w2 = W(66); u.spots.who = W(3); u.spots.end = way[78]!; u.spots.camp = W(31); u.spots.shop = W(10); u.spots.bell = W(33); u.spots.slowly = [0, -33, zs]; put(u, 'roll', W(31)[0], W(31)[2], 1, { y: W(31)[1] });
      for (const k of ['w0', 'w1', 'w2']) { const p = u.spots[k]!; put(u, 'winch', p[0], p[2], 1, { y: p[1], r: Math.atan2(p[0], p[2] - zs) }); }
      // Whoever falls off lands in something soft, and there is warm air to come back on.
      for (let i = 0; i < 4; i++) { const b = 0.7 + i * 1.57, x = Math.sin(b) * 62, z = zs + Math.cos(b) * 62; u.lifts.push({ x, z, r: 6.5, y0: -60, y1: 32 }); lamp(u, x, -38, z, [3.6, 1.6, 0.6], 9, 46); put(u, 'vent', x, z, 1.5, { glow: [1, 0.5, 0.2] }); } for (let i = 0; i < 5; i++) { const b = i * 1.26, x = Math.sin(b) * 34, z = zs + Math.cos(b) * 40; lamp(u, x, -38, z, [0.5, 2.4, 3], 13, 60); }
      spot(u, 's0', 0, zs - 30); u.spots.s1 = up[24]!; nook(u, 's2', 2.2, -36); u.roads.push({ at: wind(u, 24, -m, 0.37, 0.87), w: 2.3 });
      u.strew.push({ id: 'cap0', n: 90, s: [5, 11], tall: [5, 12], tint: [[0.3, 0.3, 0.5], [0.2, 0.4, 0.42]], glow: [0.2, 0.8, 1], y: [-60, -28], wall: [0.11, 0.8], off: 4 }, { id: 'cap2', n: 300, s: [0.4, 1.6], tint: [[0.4, 0.45, 0.5]], glow: [0.3, 0.9, 1], off: 2.4, y: [-60, -20] }, { id: 'spike', n: 200, s: [2, 6], tall: [5, 19], tint: [[0.34, 0.31, 0.27]], on: 'roof' }, { id: 'hang', n: 70, s: [0.6, 1], tall: [6, 16], tint: [[0.5, 0.45, 0.4]], glow: [1, 0.7, 0.4], on: 'roof' }); return u;
    }
    case 'age': {
      const u = base({ A: 112, B: 118, roof: 72, low: 0, Hd: 32, rim: 12, h: (x, z) => { const lake = Math.hypot((x + 34 * m) / 1.3, z + 128), ring = Math.hypot(x - 48 * m, z + 176); return 3.5 + hill(x, z, 46, 5) - 5 * smoothstep(27, 12, lake) + 10 * smoothstep(34, 12, ring); }, t: (x, z) => 72 + hill(z, x, 50, 6) }); u.more = (x, y, z, d) => smin(d, Math.hypot(x + 62 * m, z + 66) - 6.5 - 3.5 * Math.exp(-(y - 2) / 5) + (y > 16 ? (y - 16) * 2.5 : 0), 4);
      ledge(u); u.roads.push({ at: wind(u, 32, m), w: 2.7 }); lamp(u, 0, 60, -122, [0, 0, 0], 30, 10); spot(u, 'sun', 0, -122, 62); camp(u, 34 * m, -58); spot(u, 'who', 28 * m, -64); spot(u, 'end', 48 * m, -176); spot(u, 'w0', -34 * m, -112); spot(u, 'w1', -10 * m, -190); spot(u, 'w2', -62 * m, -66, 15.6);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; if (i !== 4) put(u, 'stone', 48 * m + Math.cos(a) * 11, -176 + Math.sin(a) * 11, [1.2, r.range(3.6, 5.6), 0.9], { r: -a, wall: [0.9, 5] }); } put(u, 'altar', 48 * m, -176, 1, { r: 0 }); put(u, 'nest', -62 * m, -66, 1.5, { y: 15.4 }); put(u, 'hut', 30 * m, -52, 1, { r: 2.6, glow: [1, 0.6, 0.3], wall: [2.6, 4] });
      nook(u, 's0', -2.1 * m, 9); spot(u, 's1', -40 * m, -130); nook(u, 's2', 1.9 * m, 15); u.lifts.push({ x: -62 * m + 11 * m, z: -66, r: 4, y0: -5, y1: 20 }); put(u, 'vent', -51 * m, -66, 1, { glow: [0.5, 0.25, 0.1] });
      u.strew.push({ id: 'cycad', n: 120, s: [5, 9], tall: [6, 14], tint: [[0.13, 0.24, 0.06], [0.2, 0.27, 0.07], [0.1, 0.21, 0.1]], off: 5, wall: [0.06, 0.7], ok: (x, z) => Math.hypot(x - 48 * m, z + 176) > 20 }, { id: 'horsetail', n: 130, s: [1.6, 3], tall: [6, 13], tint: [[0.18, 0.28, 0.08], [0.22, 0.25, 0.06]], off: 3.5, ok: (x, z) => Math.hypot(x - 48 * m, z + 176) > 18 }, { id: 'fern', n: 560, s: [1.2, 3.4], tint: [[0.13, 0.27, 0.05], [0.2, 0.3, 0.06], [0.28, 0.24, 0.07]], off: 2.4, y: [-0.5, 40] }, { id: 'flower', n: 180, s: [0.5, 1.2], tint: [[0.8, 0.25, 0.1], [0.75, 0.6, 0.1], [0.6, 0.2, 0.5]], off: 2, y: [0, 30] }, { id: 'rock', n: 60, s: [0.6, 2.4], tint: [[0.24, 0.2, 0.15]], sink: 0.3, off: 3 }); return u;
    }
    case 'chasm': {
      const mid = (z: number) => 10 * m * Math.sin((z + 10) / 38), u = base({ A: 50, B: 122, pow: 3, roof: 92, low: 0, Hd: 46, rim: 4, rough: 2.4, h: (x, z) => 2 + hill(x, z, 26, 2.4) - 2.6 * smoothstep(7, 2, Math.abs(x - mid(z) - 6)) + 4 * smoothstep(-180, -215, z), t: (x, z) => 92 + hill(z, x, 30, 6) });
      // Shelves along both walls, at heights of their own, and a crack in the roof with the sky in it.
      const W0 = u.wall; u.wall = (x, z) => W0(x, z) * 1; u.more = (x, y, z, d) => { const w = 50 * (1 - Math.pow(Math.abs(x) / 50, 3)) * 0.5, e = Math.sign(x) || 1; for (let i = 0; i < 4; i++) { const yy = 12 + i * 15 + (e > 0 ? 7 : 0) + 3 * Math.sin(z * 0.05 + i * 2 + e), deep = 7 + 6 * N.get(z * 0.03, i * 3.1, e * 5); d = smin(d, Math.max(Math.abs(y - yy) - 1.6, Math.abs(50 - Math.abs(x)) - 6 - deep), 3); } void w; return Math.max(d, Math.min(4.2 + 2 * Math.sin(z * 0.06) - Math.abs(x - 7 * m), y - 74, Math.min(-34 - z, z + 206))); }; u.max[1] = 100;
      ledge(u); u.roads.push({ at: wind(u, 46, m, 0.37, 0.8), w: 2.5 }); camp(u, -12 * m, -58); spot(u, 'who', -6 * m, -66); const X = [[14, -84, 2], [-22, -128, 14.5], [20, -166, 24]] as const; X.forEach(([x, z, y], i) => { u.pads.push({ x: x * m, y: i ? y : u.h(x * m, z), z, r: 5, deep: 6, high: 7 }); spot(u, `w${i}`, x * m, z, i ? y + 0.1 : u.h(x * m, z) + 0.1); put(u, 'mirror', x * m, z, 1, { y: i ? y : u.h(x * m, z), r: 0 }); });
      for (const i of [1, 2]) { const p = u.spots[`w${i}`]!, e = Math.sign(p[0]); u.roads.push({ at: Array.from({ length: 9 }, (_, j): P3 => { const q = j / 8; return [lerp(p[0], mid(p[2] + 46) + e * 9, q ** 0.7), lerp(p[1], u.h(mid(p[2] + 46) + e * 9, p[2] + 46) + 0.1, q), p[2] + q * (34 + i * 12)]; }), w: 2 }); }
      spot(u, 'end', 0, -214); put(u, 'pod2', 0, -218, 1, { r: 0, glow: [0.3, 1, 0.5] }); spot(u, 's0', mid(-192) + 6, -192); nook(u, 's1', 2.5 * m, 14); spot(u, 's2', 14 * m, -40, 57); u.pads.push({ x: 14 * m, y: 57, z: -40, r: 5, deep: 5, high: 6 }); u.lifts.push({ x: 2, z: -104, r: 5, y0: -5, y1: 58 }); put(u, 'vent', 2, -104, 1.2, { glow: [0.5, 0.3, 0.1] });
      for (let i = 0; i < 5; i++) lamp(u, mid(-50 - i * 36) * 0.5, 5, -50 - i * 36, [0.3, 0.9, 0.7], 8, 34);
      u.strew.push({ id: 'fern', n: 950, s: [1.2, 4.6], tint: [[0.1, 0.27, 0.06], [0.16, 0.33, 0.07], [0.07, 0.22, 0.1]], off: 2.4, flat: 0.55 }, { id: 'cycad', n: 46, s: [5, 8], tall: [6, 13], tint: [[0.1, 0.25, 0.07]], off: 4.5, wall: [0.06, 0.7], y: [0, 12] }, { id: 'vine', n: 190, s: [0.9, 1.6], tall: [8, 30], tint: [[0.1, 0.24, 0.07], [0.14, 0.28, 0.08]], on: 'roof' }, { id: 'flower', n: 170, s: [0.5, 1.3], tint: [[0.8, 0.75, 0.9], [0.9, 0.5, 0.3]], off: 2 }, { id: 'rock', n: 90, s: [0.5, 2.4], tint: [[0.2, 0.19, 0.16]], sink: 0.3, off: 3 }); return u;
    }
    case 'salt': {
      const rows = [-52, -82, -112, -142, -172, -202], u = base({ A: 66, B: 118, pow: 4, roof: 64, low: 0, Hd: 16, rim: 0, rough: 0.9, h: (x, z) => 1 + 2.4 * smoothstep(-196, -204, z) + hill(x, z, 30, 0.5) - 2.2 * smoothstep(8, 6.5, Math.hypot(x * 0.5, (z + 127) * 0.55)), t: (x, z) => 64 - 17 * (Math.abs(x) > 24 ? 1 - 0.5 * ((Math.abs(x) - 45) / 21) ** 2 + 0.3 : (x / 24) ** 2) - 5 * Math.pow(Math.abs(Math.sin(((z + 37) / 30) * Math.PI)), 0.6) * -1 });
      u.more = (x, y, z, d) => { const ax = Math.abs(x); for (const c of rows) { if (Math.abs(z - c) > 26) continue; const q = Math.hypot(ax - 24, z - c), a = Math.atan2(z - c, ax - 24), w = 3.1 + 5.5 * Math.exp(-Math.max(0, y - 1) / 2.6) + 15 * Math.exp(-Math.max(0, 50 - y) / 7.5) + 0.35 * Math.cos(a * 8); d = smin(d, (q - w) * 0.82, 2.4); } for (let i = 0; i < 4; i++) d = Math.min(d, Math.max(Math.abs(x) - 13 + i * 2.2, -(z + 199 + i * 2.4), y - 3.4 - 0 - i * 0.9, z + 199 - 30)); return d; };
      ledge(u); u.roads.push({ at: [[0, 16, -18], [0, 11, -32], [0, 6, -44], [0, 1.1, -56]], w: 6.5 }); camp(u, 42 * m, -60); spot(u, 'who', 5 * m, -62); [[-42, -84], [43, -128], [-43, -172]].forEach(([x, z], i) => { spot(u, `w${i}`, x! * m, z!); put(u, 'sluice', x! * m, z!, 1, { r: (x! * m > 0 ? -1 : 1) * 1.57 }); });
      spot(u, 'end', 0, -208); put(u, 'organ', 0, -222, 1, { r: 0, from: 20 }); for (let i = 0; i < 12; i++) { const e = i % 2 ? 1 : -1; put(u, 'saint', e * (12.4 + (i % 4 > 1 ? 0 : 0.4)), -66 - Math.floor(i / 2) * 24, [1, 1, 1], { r: -e * 1.57, wall: [0.7, 3] }); }
      rows.forEach((z, i) => { for (const e of [-1, 1]) { put(u, 'candle', e * 18.6, z, 1, { glow: [1, 0.8, 0.5], r: 0 }); lamp(u, e * 17.6, 3.6, z, [5, 3.1, 1.5], 6, 34); } if (i % 2 === 0) lamp(u, (i % 4 ? 1 : -1) * 55, 26, z, [1.5, 2.5, 3.6], 15, 60); }); lamp(u, 0, 26, -216, [4.4, 3.2, 2.2], 15, 74); lamp(u, 0, 40, -60, [1.6, 2.1, 2.8], 20, 80);
      nook(u, 's0', 1.3, 1.6); nook(u, 's1', -2.25, 2.5); spot(u, 's2', 0, -127); u.lifts.push({ x: -45 * m, z: -104, r: 4, y0: -5, y1: 38 }); u.pads.push({ x: -54 * m, y: 33, z: -118, r: 6, deep: 4, high: 6 }); put(u, 'vent', -45 * m, -104, 1, { glow: [0.4, 0.4, 0.5] }); spot(u, 's3', -54 * m, -118, 33.1);
      u.strew.push({ id: 'cube', n: 420, s: [0.5, 2.4], tint: [[0.8, 0.78, 0.74], [0.85, 0.7, 0.62], [0.72, 0.78, 0.82]], lean: 0.25, sink: 0.25, off: 5, ok: (x) => Math.abs(x) > 15 }, { id: 'spike', n: 170, s: [1.4, 3.6], tall: [3, 11], tint: [[0.8, 0.77, 0.72]], on: 'roof' }); return u;
    }
    default: {
      const mid = (z: number) => m * (34 * Math.sin((z + 30) / 46)), u = base({ A: 108, B: 122, roof: 56, low: -11, Hd: 27, rim: 12, worms: 1300, h: (x, z) => { const d = Math.abs(x - mid(z)) + N.fbm(x, 9, z, 30, 2, 6) * 5; return -9 + 15 * smoothstep(20, 44, d) + hill(x, z, 34, 3.4) + 5 * smoothstep(-204, -226, z); }, t: (x, z) => 56 + hill(z, x, 40, 8) });
      const stacks = Array.from({ length: 9 }, (_, i) => { const z = -62 - i * 17, e = i % 2 ? 1 : -1, x = mid(z) + e * r.range(3, 12); return { x: [-70, -128, -182].some((w, k) => Math.hypot(x - mid(w) - (k - 1) * 6, z - w) < 11) ? mid(z) + e * 17 : x, z, r: r.range(3, 5.5), y: r.range(1.4, 6) }; }); u.more = (x, y, z, d) => { for (const s of stacks) d = smin(d, Math.max(Math.hypot(x - s.x, z - s.z) - s.r - 2 * Math.exp(-(y + 9) / 4), y - s.y), 2.2); return d; };
      ledge(u); u.roads.push({ at: wind(u, 27, m), w: 2.7 }); camp(u, 62 * m, -66); spot(u, 'who', 55 * m, -72); [[-70], [-128], [-182]].forEach(([z], i) => { spot(u, `w${i}`, mid(z!) + (i - 1) * 6, z!); }); spot(u, 'end', mid(-210) + 2, -213); put(u, 'weir', mid(-210), -216, 1, { r: 0, from: 20 }); spot(u, 'fold', 48 * m, -84); put(u, 'pen', 48 * m, -84, 1, { r: 0.5 });
      for (let i = 0; i < 6; i++) { const z = -98 - (i % 3) * 9, x = mid(z) + (i > 2 ? 9 : -9); put(u, 'hut', x, z, 0.9, { r: i * 1.1, glow: [0.15, 0.25, 0.3], wall: [2.4, 3.4] }); } for (let i = 0; i < 7; i++) { const z = -52 - i * 25, x = mid(z); put(u, 'buoy', x, z, 1, { glow: [1, 0.7, 0.3] }); lamp(u, x, 2.5, z, [4.4, 2.6, 1], 8, 40); } for (let i = 0; i < 7; i++) { const z = -40 - i * 30, e = i % 2 ? 1 : -1; lamp(u, mid(z) + e * 52, 12, z, i % 3 ? [1, 2.3, 3.6] : [2.4, 1.5, 3.4], 13, 58); }
      nook(u, 's0', -1.5 * m, 8); spot(u, 's1', mid(-107), -107); spot(u, 's2', stacks[6]!.x, stacks[6]!.z, stacks[6]!.y + 0.2);
      u.strew.push({ id: 'reed', n: 520, s: [0.9, 1.7], tall: [2.4, 6.5], tint: [[0.3, 0.32, 0.2], [0.24, 0.3, 0.3]], glow: [0.3, 0.6, 0.8], off: 2.6, y: [-8, 3] }, { id: 'cap1', n: 120, s: [1.5, 5], tall: [2, 7], tint: [[0.34, 0.36, 0.46], [0.46, 0.4, 0.34]], glow: [0.5, 0.75, 1], off: 4, y: [2, 30] }, { id: 'frond', n: 240, s: [0.8, 1.8], tint: [[0.12, 0.22, 0.24]], glow: [0.1, 0.4, 0.5], off: 3, y: [1, 30] }, { id: 'spike', n: 170, s: [2, 6], tall: [5, 18], tint: [[0.3, 0.32, 0.38]], on: 'roof' }, { id: 'rock', n: 80, s: [0.6, 2.4], tint: [[0.2, 0.21, 0.24]], sink: 0.3, off: 3 }); return u;
    }
  }
}

/** Metres to rock: all of it put together. `H` and `T`, `W` are the floor, roof and wall looked up rather than worked out. */
export function shapeOf(u: Under): { at(x: number, y: number, z: number): number } {
  const N = new Noise(hash32(u.seed, 0x77)), c = 2, x0 = u.min[0] - c, z0 = u.min[2] - c, nx = Math.ceil((u.max[0] - x0) / c) + 3, nz = Math.ceil((u.max[2] - z0) / c) + 3, G = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * c, z = z0 + j * c, o = (i + j * nx) * 3; G[o] = u.h(x, z); G[o + 1] = u.t(x, z); G[o + 2] = u.wall(x, z); }
  const segs = u.roads.flatMap((q) => q.at.slice(1).map((b, i) => { const a = q.at[i]!, dx = b[0] - a[0], dz = b[2] - a[2]; return { x: a[0], y: a[1], z: a[2], dx, dz, dy: b[1] - a[1], l: dx * dx + dz * dz || 1e-6, w: q.w, thin: q.thin ?? 0, mx: a[0] + dx / 2, mz: a[2] + dz / 2, r: Math.sqrt(dx * dx + dz * dz) / 2 }; })), Hd = u.door[1];
  // Which ways there are near a spot, so that nobody asks all of them.
  const C = 8, cx = Math.ceil((u.max[0] - x0) / C) + 1, cz = Math.ceil((u.max[2] - z0) / C) + 1, near: number[][] = Array.from({ length: cx * cz }, () => []); segs.forEach((s, k) => { const R = s.r + s.w + (s.thin ? 10 : 24); for (let j = Math.max(0, Math.floor((s.mz - R - z0) / C)); j <= Math.min(cz - 1, Math.floor((s.mz + R - z0) / C)); j++) for (let i = Math.max(0, Math.floor((s.mx - R - x0) / C)); i <= Math.min(cx - 1, Math.floor((s.mx + R - x0) / C)); i++) near[i + j * cx]!.push(k); });
  return { at(x, y, z) {
    const fx = clamp((x - x0) / c, 0, nx - 1.01), fz = clamp((z - z0) / c, 0, nz - 1.01), i = fx | 0, j = fz | 0, p = fx - i, q = fz - j, o = (i + j * nx) * 3, g = (k: number) => lerp(lerp(G[o + k]!, G[o + 3 + k]!, p), lerp(G[o + nx * 3 + k]!, G[o + nx * 3 + 3 + k]!, p), q);
    const f = y - g(0), w = g(2), t = g(1) - y; let d = smin(smin(f * 0.9, t * 0.85, 4), w, 7);
    if (u.more) d = u.more(x, y, z, d);
    if (Math.abs(d) < 9 && u.rough) { const k = f < 3 ? smoothstep(0.3, 3, f) : 1; d += (N.fbm(x, y * 1.25, z, 17, 3, 3.5) * u.rough + (0.5 - Math.abs(N.get(x * 0.09, y * 0.14, z * 0.09))) * u.rough * 0.7) * k; }
    const l = near[clamp(Math.floor((x - x0) / C), 0, cx - 1) + clamp(Math.floor((z - z0) / C), 0, cz - 1) * cx]!; let cut = -99;
    for (const k of l) { const s = segs[k]!, a = clamp(((x - s.x) * s.dx + (z - s.z) * s.dz) / s.l, 0, 1), e = Math.hypot(x - s.x - s.dx * a, z - s.z - s.dz * a), yr = s.y + s.dy * a, under = yr - y; if (under > -7 && e < s.w + 24) d = Math.min(d, s.thin ? Math.max(e - s.w - 0.9 + 0.25 * Math.max(0, under), -under, under - s.thin) : Math.max((e - s.w - 0.8 - 0.55 * Math.max(0, under)) * 0.87, -under)); cut = Math.max(cut, Math.min(s.w + 0.2 - e, -under, yr + 4.4 - y)); }
    for (const s of u.pads) { const e = Math.hypot(x - s.x, z - s.z), under = s.y - y; if (e > s.r + 12) continue; d = Math.min(d, Math.max(e - s.r - 0.6 + Math.max(0, under) * (s.r / (s.deep + s.r)), -under, under - s.deep)); cut = Math.max(cut, Math.min(s.r - Math.hypot(e, Math.max(0, -under - s.high * 0.45) * (s.r / (s.high * 0.55))), -under)); }
    // The way in.
    if (z > -12 && Math.abs(x) < 12) cut = Math.max(cut, Math.min(3.1 - Math.hypot(x, Math.max(0, y - Hd - 1.7)), y - Hd, 3.4 - z));
    return Math.max(d, cut);
  } };
}
