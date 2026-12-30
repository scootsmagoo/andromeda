import type { Rgb } from '../core/math';
import { TAU, clamp, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { DARK, STEEL, type Relief, type Slice } from './outskirts-wild';
import { COOL, STONE, WARM, blend, dull, type P3, type Yard } from './outskirts-yard';
import type { PlanetBody } from './planet';
import type { Seat } from './seat';
import { K } from './stationkit';

/** What only a small world with no air has: a course that takes thirty metres to a bound, cracks that throw a sea at the stars, and holes with something still in them. */

// ---- The leaping course

export interface Stand { x: number; z: number; /** Top, patch metres. */ y: number; r: number }
export interface Hoop { x: number; y: number; z: number; r: number }
export const PLATE = 2.7;
/** How high one jumps, how long one is up and how far that takes one, running, when landing `rise` higher. Goes by what walker.ts gives. */
export const bound = (g: number, rise = 0) => { const v = Math.min(5.2, Math.sqrt(3 * g) + 0.6), t = (v + Math.sqrt(Math.max(0, v * v - 2 * g * rise))) / g; return { high: (v * v) / (2 * g), t, far: 9.5 * t }; };
/** Where the pillars go: most of the way round, up and then down again, never further apart than one can jump. The hoops hang where somebody who set off properly will be. */
export function course(seed: number, g: number, ground: (x: number, z: number) => number): { stands: Stand[]; steps: Stand[]; hoops: Hoop[]; crew: number } {
  const r = new Rng(seed ^ 0x1ea9), R = 52, rise = 1.15, gap = clamp(bound(g, rise).far * 0.62, 9, 24), n = Math.max(8, Math.floor((R * TAU * 0.86) / gap)) + 1, from = r.range(0, TAU), way = r.chance(0.5) ? 1 : -1, stands: Stand[] = [];
  for (let i = 0; i < n; i++) { const a = from + (way * i * gap) / R, q = R + (i % 2 ? 1 : -1) * r.range(0, 3), x = Math.sin(a) * q, z = Math.cos(a) * q; stands.push({ x, z, r: a, y: ground(x, z) + 1.4 + 9 * Math.sin((i / (n - 1)) * Math.PI) ** 1.3 }); }
  for (let i = n - 2; i >= 0; i--) stands[i]!.y = Math.max(stands[i]!.y, stands[i + 1]!.y - rise);
  // Something to climb up to the first of them by.
  const s = stands[0]!, steps: Stand[] = [], out = Math.atan2(s.x, s.z); for (let y = s.y, k = 1; k < 18; k++) { const q = Math.hypot(s.x, s.z) - PLATE - 1.4 - (k - 1) * 2.6, x = Math.sin(out) * q, z = Math.cos(out) * q, g = ground(x, z); if (y - g < 1.5) break; y = Math.max(y - 1.2, g + 0.3); steps.push({ x, z, r: out, y }); }
  const hoops = stands.slice(1).map((b, i): Hoop => { const a = stands[i]!, d = Math.hypot(b.x - a.x, b.z - a.z) - PLATE, f = 0.5, t = (d * f) / 9, v = Math.min(5.2, Math.sqrt(3 * g) + 0.6); return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + 0.9 + v * t - 0.5 * g * t * t, r: Math.atan2(b.x - a.x, b.z - a.z) }; });
  let long = 0; for (let i = 1; i < n; i++) long += Math.hypot(stands[i]!.x - stands[i - 1]!.x, stands[i]!.z - stands[i - 1]!.z);
  return { stands, steps, hoops, crew: Math.round((long / 9.5) * 1.35 + n * 0.5) };
}
export const leap = (y: Yard, _s: Seat, body: PlanetBody, seed: number): Slice[] => {
  const { k, L } = y, C = course(seed, body.def.gravity, y.ground), plate = (s: Stand, wide: number, i: number) => {
    const g = y.ground(s.x, s.z); y.at(s.x, s.z, s.r, () => { const h = s.y - g; k.mat(STONE, K.leaf, i).box(0, -0.8, 0, wide * 0.8, 1.05, wide * 0.8, 0.1); if (wide > 2 && h > 1.6) k.mat(i % 2 ? L.trim : STEEL, K.metal, 1).truss([0, 0.2, 0], [0, h - 0.3, 0], 1.3, 0.13); else k.mat(STEEL, K.metal, i).rod([0, 0, 0], [0, h - 0.2, 0], 0.16, 7);
      k.mat([0.3, 0.29, 0.28], K.deck, i).at(0, h - 0.34, 0, () => k.lathe([[0, 0], [wide * 0.72, 0], [wide, 0.2], [wide, 0.34], [0, 0.34]], 8, { flat: true })); k.glow(i ? COOL : WARM, 1.5).at(0, h - 0.17, 0, () => k.lathe([[wide + 0.01, 0], [wide + 0.01, 0.13]], 8, { flat: true })); /* and lit from below, or nobody finds the edge at night */ k.at(0, h - 0.35, 0, () => k.lathe([[wide * 0.8, 0], [wide * 0.74, 0]], 8, { flat: true })); k.glow(i ? COOL : WARM, 2.2).at(0, h + 0.005, 0, () => k.lathe([[wide * 0.8, 0], [wide * 0.8, 0.03], [wide * 0.88, 0.03], [wide * 0.88, 0]].reverse() as [number, number][], 8, { flat: true })); });
    y.S.box({ x: s.x, z: s.z, r: s.r, hx: wide * 0.9, hz: wide * 0.9, y0: s.y - 0.34, y1: s.y, top: true }); y.S.box({ x: s.x, z: s.z, r: s.r, hx: wide > 2 ? 0.72 : 0.2, hz: wide > 2 ? 0.72 : 0.2, y0: g - 2, y1: s.y - 0.34 }); y.sparks.push({ x: s.x, y: s.y - 0.1, z: s.z, s: 1.6, c: i ? [0.4, 0.6, 0.9] : [1.4, 0.8, 0.3], k: 0 });
  };
  return [...C.stands.map((s, i) => () => { plate(s, PLATE, i); if (i % 3 === 0) y.lamp(s.x, s.y + 1, s.z, { c: i ? COOL : WARM, p: 5, r: 12, s: 0.01 }); }), () => { for (const s of C.steps) plate(s, 1.1, 1); },
    () => { for (const [i, h] of C.hoops.entries()) { k.at(h.x, h.y, h.z, () => { k.mat(i % 2 ? L.trim : [0.6, 0.6, 0.58], K.metal, i).lathe([[2.32, 0], [2.4, -0.09], [2.5, 0], [2.4, 0.09], [2.32, 0]], 26); }, h.r, Math.PI / 2); const g = y.ground(h.x, h.z), o = Math.sin(h.r), c = Math.cos(h.r); for (const e of [-1, 1]) k.mat(STEEL, K.metal, 2).rod([h.x + c * e * 2.45, g - 0.4, h.z - o * e * 2.45], [h.x + c * e * 2.45, h.y, h.z - o * e * 2.45], 0.05, 5); } },
    () => { y.prop('hab', 0, -6, 0.2); y.prop('bench', 6, 3, 0.6); y.prop('bench', 9, 0, 0.9); y.prop('stack', -9, 4, 0.3); y.prop('rover', -12, -4, 1.1); y.prop('genny', 5, -11, 0.3); y.post(4, 5, 2.4); y.post(-5, 5, -2.6); y.spot('talk', 1.6, 4.4, 0.4);
      // The board with the times on, kept up to date by somebody who has never been near the top of it.
      y.at(-4, 9, 0.2, () => { k.mat(STEEL, K.metal, 1); for (const e of [-1, 1]) k.rod([e * 1.2, -0.4, 0], [e * 1.2, 2.6, 0], 0.05, 6); k.mat(DARK, K.tile, 2).box(0, 1, 0, 2.7, 1.6, 0.1, 0.02); for (let i = 0; i < 5; i++) k.glow(i ? COOL : WARM, 1.6).box(-0.25 + (i % 2) * 0.1, 1.2 + (4 - i) * 0.27, 0.06, 1.7 - i * 0.12, 0.08, 0.02); }); y.solid(-4, 9, 0.2, 1.35, 0.1, 2.6, { top: false }); y.spot('board', -4 + Math.sin(0.2), 9 + Math.cos(0.2)); }];
};

// ---- Ice jets

/** Two long lips of pushed-up ice with a crack between them, along x. */
export const CRACK = { long: 52, apart: 8.5 };
export function lips(seed: number): Relief {
  const r = new Rng(seed ^ 0x1c3), p = [r.range(0, 9), r.range(0, 9), r.range(0, 9)] as const;
  return { R: 58, ice: true, h: (x, z) => { const end = 1 - smoothstep(CRACK.long * 0.55, CRACK.long, Math.abs(x)), bend = 2.4 * Math.sin(x / 19 + p[0]), d = Math.abs(z - bend), h = (2.9 + 0.8 * Math.sin(x / 11 + p[1])) * Math.exp(-(((d - CRACK.apart) / 4.6) ** 2)) + 0.5 * Math.exp(-(((d - 21) / 5) ** 2)) + 0.04; return end * h; }, tone: (_x, z, h) => (Math.abs(z) < CRACK.apart ? 0.85 : 1) + h * 0.03, tint: (x, z, h) => [0.55, 0.72, 0.82, clamp(0.25 + h * 0.4, 0, 0.92) * (1 - smoothstep(24, 57, Math.hypot(x * 0.8, z)))] };
}
/** The middle of the crack at a point along it. */
export const crackAt = (seed: number, x: number) => 2.4 * Math.sin(x / 19 + new Rng(seed ^ 0x1c3).range(0, 9));
export const MOUTHS = [0, -19, 17, -34, 33] as const;
export const jets = (y: Yard, _s: Seat, _b: PlanetBody, seed: number): Slice[] => {
  const { k, rng } = y, ice: Rgb = [0.42, 0.6, 0.7]; return [
    () => { let was: [P3, P3] | null = null; for (let i = 0; i <= 44; i++) { // The crack itself: dark in the middle, lit from a long way down.
      const x = -CRACK.long * 0.9 + (i / 44) * CRACK.long * 1.8, z = crackAt(seed, x), w = 0.24 + 0.5 * (1 - Math.abs(x) / CRACK.long) * (0.6 + 0.4 * Math.sin(i * 1.9)), g = y.ground(x, z) + 0.035, a: P3 = [x, g, z - w], b: P3 = [x, g, z + w]; if (was) { k.mat([0.01, 0.03, 0.05], K.tile, i).quad(was[0], was[1], b, a); k.glow([0.12, 0.5, 0.8], 0.8 + 0.5 * Math.sin(i * 2.7)); k.quad([was[0][0], was[0][1] + 0.01, (was[0][2] + was[1][2]) / 2 - 0.07], [was[1][0], was[1][1] + 0.01, (was[0][2] + was[1][2]) / 2 + 0.07], [x, g + 0.01, z + 0.07], [x, g + 0.01, z - 0.07]); } was = [a, b]; } },
    () => { MOUTHS.forEach((x, m) => { const z = crackAt(seed, x), R = m ? 0.7 : 1.5, tall = m ? 0.4 : 0.55; y.at(x, z, 0, () => { k.mat(blend(ice, [0.85, 0.92, 0.96], 0.5), K.tile, m).lathe([[R * 2.3, -0.4], [R * 1.9, tall * 0.5], [R * 1.25, tall], [R * 0.98, tall * 0.7], [R * 0.8, -0.3]], 18, { crease: 0.5 }); k.mat([0.005, 0.02, 0.035], K.tile).lathe([[R * 0.9, 0.05], [0, 0.03]], 18); k.glow([0.15, 0.65, 1], m ? 1 : 1.8).lathe([[R * 0.55, 0.08], [0, 0.07]].reverse() as [number, number][], 14); }); y.lamp(x, y.ground(x, z) + 1.4, z, { c: [0.25, 0.65, 1], p: m ? 4 : 10, r: m ? 9 : 17, s: 0.01 }); y.spot('mouth', x, z); }); },
    () => { for (let i = 0; i < 46; i++) { const x = rng.range(-46, 46), e = rng.chance(0.5) ? 1 : -1, z = crackAt(seed, x) + e * rng.range(12, 30), s = rng.range(0.4, 1.9), h = s * rng.range(1.2, 2.4), t = rng.range(0, 6), g = y.ground(x, z); k.at(x, g - 0.4, z, () => { k.mat(blend(ice, [0.82, 0.9, 0.95], rng.range(0.1, 0.8)), K.tile, i).loft([[0, 1], [h * 0.6, 0.8], [h, 0.18]].map(([v, q]) => Array.from({ length: 5 }, (_, j) => { const b = -(j / 5) * TAU; return [Math.cos(b) * s * 0.5 * q!, v!, Math.sin(b) * s * 0.4 * q!] as P3; })), { crease: 0.2, caps: true }); }, t, rng.range(-0.35, 0.35) + e * 0.1, rng.range(-0.3, 0.3)); y.solid(x, z, t, s * 0.46, s * 0.37, Math.max(0.3, h * 0.55 - 0.4)); y.solid(x, z, t, s * 0.36, s * 0.3, h * 0.85 - 0.4); } },
    () => { // Somebody measures it. Somebody always does.
      const x = 6, z = crackAt(seed, 6) + 27; y.prop('hut', x, z, Math.PI); y.prop('antenna', x + 7, z + 2, 0); y.prop('genny', x - 6, z + 3, 0.5); y.post(x - 3, z - 5, Math.PI); y.spot('talk', x - 1.6, z - 4.4, Math.PI); const m = y.ground(x + 4, z - 5); y.at(x + 4, z - 5, Math.PI, () => { k.mat(STEEL, K.metal, 1); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([Math.cos(a) * 0.55, -0.2, Math.sin(a) * 0.55], [0, 1.2, 0], 0.03, 5); } k.mat(DARK, K.metal, 2).box(0, 1.15, 0, 0.6, 0.4, 0.4, 0.04); k.glow([0.3, 0.9, 1], 3).box(0, 1.25, 0.21, 0.42, 0.18, 0.02); }); y.solid(x + 4, z - 5, 0, 0.35, 0.35, 1.5, { top: false }); y.spot('gauge', x + 4, z - 5, 0, m); }];
};

// ---- A fresh crater

/** Which of three things is at the bottom. */
export const inside = (seed: number) => (['stone', 'probe', 'ball'] as const)[hash32(seed, 0xc07e) % 3]!;
export const RIM = 31;
export function bowl(seed: number): Relief {
  const r = new Rng(seed ^ 0xb0), p = [r.range(0, 9), r.range(0, 9), r.range(0, 9)] as const, gap = r.range(0, TAU);
  return { R: 74, h: (x, z) => { const d = Math.hypot(x, z), a = Math.atan2(x, z), w = 1 + 0.16 * Math.sin(a * 3 + p[0]) + 0.08 * Math.sin(a * 7 + p[1]), low = 1 - 0.62 * Math.exp(-((((((a - gap) % TAU) + TAU * 1.5) % TAU) - Math.PI) ** 2) / 0.1), top = 7.4 * w * low, e = RIM + 1.6 * Math.sin(a * 5 + p[2]); if (d > 74) return 0;
    // Steepish inside, long and streaked outside, a little heap in the very middle where it bounced.
    const ray = 0.35 * Math.max(0, Math.sin(a * 23 + p[0]) * Math.sin(a * 11 + p[1])) * smoothstep(e, e + 6, d) * (1 - smoothstep(60, 73, d)), wall = d < e ? top * smoothstep(11, e, d) ** 1.5 : top * (1 - smoothstep(e - 6, e + 27, d)) / (1 - smoothstep(e - 6, e + 27, e)); return Math.max(0, wall) + ray; }, tone: (x, z, h) => { const d = Math.hypot(x, z), a = Math.atan2(x, z); return d < RIM - 4 ? 0.72 + 0.03 * h : 1.06 + 0.13 * Math.max(0, Math.sin(a * 23 + p[0]) * Math.sin(a * 11 + p[1])) * (1 - smoothstep(50, 74, d)) + 0.012 * h; } };
}
export const strike = (y: Yard, _s: Seat, _b: PlanetBody, seed: number): Slice[] => {
  const { k, rng, L } = y, B = bowl(seed), what = inside(seed), rock = dull(L.rock, 0.9);
  return [() => { // Blocks thrown out, bigger the nearer.
      for (let i = 0; i < 44; i++) { const a = rng.range(0, TAU), d = rng.range(RIM - 1, 72), s = rng.range(0.35, 2.3) * (1.35 - d / 90), x = Math.sin(a) * d, z = Math.cos(a) * d, h = B.h(x, z), g = y.ground(x, z) + h, t = rng.range(0, 6); if (s < 0.3) continue; k.at(x, g - s * 0.35, z, () => k.mat(dull(rock, rng.range(0.7, 1.15)), K.leaf, i).loft([[0, 0.8], [0.45, 1.08], [1.1, 0.86], [1.45, 0.3]].map(([v, q]) => Array.from({ length: 7 }, (_, j) => { const b = -(j / 7) * TAU, w = 1 + 0.22 * Math.sin(j * 2.6 + i + v! * 2); return [Math.cos(b) * s * q! * w, v! * s, Math.sin(b) * s * q! * w * 0.86] as P3; })), { crease: 0.3, caps: true }), t, rng.range(-0.3, 0.3)); y.S.box({ x, z, r: t, hx: s * 0.94, hz: s * 0.8, y0: g - 2, y1: g + s * 0.6, top: true }); y.S.box({ x, z, r: t, hx: s * 0.75, hz: s * 0.64, y0: g - 2, y1: g + s * 1, top: true }); } },
    () => { // Ground that ran, and set.
      for (let i = 0; i < 26; i++) { const a = rng.range(0, TAU), d = rng.range(3.4, 15), x = Math.sin(a) * d, z = Math.cos(a) * d, g = y.ground(x, z) + B.h(x, z), s = rng.range(0.5, 1.8); k.mat([0.02, 0.018, 0.02], K.tile, i).at(x, g - 0.05, z, () => k.lathe([[s, 0], [s * 0.8, 0.08], [s * 0.3, 0.14], [0, 0.15]], 9, { crease: 1 }), a); if (what === 'stone' && d < 8) k.glow([1, 0.24, 0.04], 1.2).at(x, g + 0.03, z, () => k.box(0, 0, 0, s * 1.3, 0.09, 0.05), a * 3); } },
    () => { const g = y.ground(0, 0) + B.h(0, 0);
      if (what === 'stone') { const s = 2.1; k.at(0, g - 0.8, 0, () => { const ring = (v: number, q: number) => Array.from({ length: 11 }, (_, j) => { const b = -(j / 11) * TAU, w = 1 + 0.2 * Math.sin(j * 2.1 + v * 1.4) + 0.09 * Math.sin(j * 5 + v * 3); return [Math.cos(b) * s * q * w, v * s, Math.sin(b) * s * q * w * 0.8] as P3; }); k.mat([0.035, 0.03, 0.03], K.metal, 3).loft([ring(0, 0.8), ring(0.4, 1.1), ring(0.9, 1.06), ring(1.35, 0.72), ring(1.6, 0.25)], { crease: 0.5, caps: true }); for (let i = 0; i < 15; i++) { const b = rng.range(0, TAU), v = rng.range(0.4, 1.2), q = 1.02 * s; k.glow([1, 0.3, 0.05], rng.range(1.5, 4)).at(Math.cos(b) * q, v * s, Math.sin(b) * q * 0.8, () => k.box(0, -0.2, 0, 0.07, rng.range(0.4, 1.1), 0.2), -b, 0, rng.range(-0.6, 0.6)); } }); for (const [e, a, b, h] of [[0, 2.25, 1.35, 1.4], [0, 1.6, 1.85, 1.4], [0, 1.9, 1.5, 2.1], [0, 1, 0.8, 2.6]] as const) y.S.box({ x: 0, z: 0, r: e, hx: a, hz: b, y0: g - 2, y1: g + h, top: true }); y.lamp(0, g + 2.6, 0, { c: [1, 0.35, 0.1], p: 14, r: 17, s: 2.6 }); }
      if (what === 'probe') { k.at(0, g, 0, () => { k.mat([0.46, 0.36, 0.14], K.metal, 2).loft([[0, 0.7], [0.5, 1.25], [1.9, 1.25], [2.3, 0.8]].map(([v, q]) => Array.from({ length: 8 }, (_, j) => { const b = -((j + 0.5) / 8) * TAU; return [Math.cos(b) * q!, v!, Math.sin(b) * q!] as P3; })), { crease: 0.2, caps: true }); k.mat([0.5, 0.5, 0.47], K.hull, 1).at(0, 2.5, 0, () => k.lathe([[0, 0], [0.7, 0.12], [1.5, 0.55], [1.9, 1], [1.84, 1], [1.4, 0.62], [0.6, 0.2], [0, 0.12]], 22, { crease: 0.7 })); k.mat([0.02, 0.03, 0.07], K.solar, 1); k.box(2.9, 1.2, 0, 3.2, 0.05, 1.3, 0.01); k.at(-1.6, 1.2, 0.2, () => k.box(-0.8, 0, 0, 1.7, 0.05, 1.3, 0.01), 0.2, 0, -0.75); k.mat(STEEL, K.metal, 1).rod([0.2, 3.1, 0], [0.7, 6.2, 0.4], 0.035, 5); k.mat(DARK).box(0, 0.9, 1.2, 0.8, 0.7, 0.12, 0.03); k.glow([0.3, 1, 0.5], 4).box(0.26, 1.42, 1.27, 0.08, 0.08, 0.03); }, 0.5, 0.24, 0.13); const P = { x: 0, z: 0, r: 0.5 }; y.part(P, 0, 0.1, 0, 1.4, 1.5, g - 2, g + 2.4, true); y.part(P, -0.35, 0.65, 0, 1.6, 1.6, g + 2.4, g + 3.5, true); y.part(P, 2.95, 0.2, 0, 1.65, 0.75, g + 0.9, g + 1.85); y.part(P, -2.1, 0.3, 0, 0.9, 0.8, g - 1, g + 1.9); y.part(P, -2.9, 0.3, 0, 0.45, 0.8, g - 1, g + 2.6); y.lamp(0.6, g + 2.4, 1.9, { c: [0.35, 1, 0.55], p: 4, r: 9, s: 1.2, k: 1.2 }); }
      y.spot('core', 0, what === 'probe' ? 1.6 : 0, 0, g); }];
};
