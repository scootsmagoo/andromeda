import { TAU, mixRgb, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { K, type Kit } from '../stationkit';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** A tortoise with a hill on it, and on the hill what is left of a village. */
export const SIZE = 13, NECK = 4, N0 = 9, HEAD = N0 + NECK, TAIL = HEAD + 1, JAW = TAIL + 2;
export const HIP: readonly P3[] = [[1.1, 1.05, 1.35], [-1.1, 1.05, 1.35], [1.1, 1.05, -1.35], [-1.1, 1.05, -1.35]], FOOT: readonly P3[] = HIP.map(([x, , z]) => [x * 1.32, 0, z * 1.08]);
const KNEE = HIP.map((h, i): P3 => { const f = FOOT[i]!; return [(h[0] + f[0]) * 0.56, 0.55, (h[2] + f[2]) * 0.5 + Math.sign(h[2]) * 0.06]; });
const neckAt = (t: number): P3 => [0, 1.2 + 0.55 * t * t, 1.95 + 1.15 * t], tailAt = (t: number): P3 => [0, 1.05 - 0.45 * t, -2.05 - 1.0 * t];
/** The ground on its back, body units over the middle of the shell, or null off the edge of it. Gentle on top, and then not. */
export const TOP = 2.3, WIDE = 1.42, LONG = 1.85;
export function backAt(x: number, z: number, seed: number): number | null { const q = Math.hypot(x / WIDE, z / LONG), e = 1 + 0.05 * Math.sin(Math.atan2(x, z) * 5 + seed); if (q > e) return null; const k = q / e; return TOP + 0.06 * Math.sin(x * 2.6 + seed) * Math.cos(z * 2.1 - seed) + 0.05 * (1 - k) - 0.5 * Math.pow(k, 7); }
const scute = (c: Rgb): Rgb => [c[0] * 1.25, c[1] * 1.15, c[2] * 0.95];
export function walkerShape(hide: GiantHide, seed: number): GiantShape {
  const r = new Rng(hash32(seed, 0x7a)), horn = r.chance(0.5), beard = r.int(4, 8), bone: Rgb = mixRgb([0.42, 0.36, 0.26], hide.a, 0.25), eye: Rgb = r.pick([[0.62, 0.36, 0.06], [0.2, 0.42, 0.36], [0.5, 0.5, 0.2]] as Rgb[]), ph = seed % 6, soil = hide.cover;
  return {
    size: SIZE, cell: 0.062, hide,
    bones: [{ a: [0, 1.3, 0], b: [0, 1.3, 1] }, ...HIP.flatMap((h, i) => [{ a: h, b: KNEE[i]!, up: [h[0], 0, 0.3] as P3 }, { a: KNEE[i]!, b: [FOOT[i]![0], 0.1, FOOT[i]![2]] as P3, up: [h[0], 0, 0.3] as P3 }]), ...chain(NECK, neckAt), { a: neckAt(1), b: [0, 1.78, 3.75] }, ...chain(2, tailAt), { a: [0, 1.66, 3.2], b: [0, 1.58, 3.75] }],
    build(c) {
      // The shell: a low dome with a hard rim, and a softer belly slung under it.
      c.egg(0, [0, 1.52, 0], [1.72, 0.86, 2.16], { k: 0.12, grain: 0.35 }).egg(0, [0, 1.35, 0], [1.9, 0.26, 2.34], { k: 0.16, c: scute(hide.a), skin: 0.6, grain: 0.3 }).egg(0, [0, 1.02, 0], [1.28, 0.44, 1.75], { k: 0.2, skin: 0.9 });
      c.egg(0, [0, 2.0, 0], [1.36, 0.34, 1.78], { k: 0.2, c: soil, skin: 0, grain: 0.8 });
      // Great scutes round the side, each with its years on it.
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + 0.09, s = Math.sin(a), k = Math.cos(a), x = s * 1.66, z = k * 2.08; c.ball(0, [x, 1.62, z], [0.3 + 0.05 * Math.abs(k), 0.3, 0.3 + 0.05 * Math.abs(s)], { c: mixRgb(scute(hide.a), hide.b, (i % 3) * 0.16), grain: 0.45, skin: 0.3 }, 14); if (i % 2) c.cone(0, [s * 1.84, 1.34, k * 2.26], [s * 2.1, 1.24, k * 2.54], 0.12, 0.03, { c: bone, grain: 0.3, gloss: 0.3 }, 9); }
      // The ground on top of it, as one would find it anywhere.
      c.sheet(c.far ? 16 : 44, c.far ? 8 : 24, (u, v, out) => { const a = u * TAU, q = v * (1 + 0.05 * Math.sin(a * 5 + ph)) * 0.995, x = Math.sin(a) * WIDE * q, z = Math.cos(a) * LONG * q; out.set(x, backAt(x, z, ph) ?? TOP - 0.5, z); }, 0, (_u, v) => ({ c: v > 0.9 ? mixRgb(soil, hide.a, 0.5) : soil, grain: 0.55, gloss: 0 }));
      HIP.forEach((h, i) => {
        const b = 1 + i * 2, k = KNEE[i]!, f = FOOT[i]!, s = Math.sign(h[0]); c.limb(b, h, k, 0.46, 0.36, { k: 0.16 }).limb([b, b + 1], k, [f[0], 0.3, f[2]], 0.37, 0.33, { k: 0.14 }).egg(b + 1, [f[0], 0.13, f[2]], [0.42, 0.17, 0.45], { k: 0.12 });
        for (let j = 0; j < 4; j++) { const a = (j / 3 - 0.5) * 1.5 + (s > 0 ? 0.25 : -0.25) + (h[2] < 0 ? 0 : 0); c.cone(b + 1, [f[0] + Math.sin(a) * 0.33, 0.13, f[2] + Math.cos(a) * 0.36], [f[0] + Math.sin(a) * 0.55, 0.02, f[2] + Math.cos(a) * 0.6], 0.1, 0.03, { c: bone, gloss: 0.35, grain: 0.2 }, 8); }
        if (!c.far) for (let j = 0; j < 9; j++) { const a = j * 2.4, y = 0.35 + (j % 4) * 0.15; c.ball(y > 0.55 ? b : b + 1, [f[0] + Math.sin(a) * 0.35, y, f[2] + Math.cos(a) * 0.34], [0.07, 0.05, 0.07], { c: bone, grain: 0.7, skin: 0.4 }, 7); }
        // Where the leg goes in, and nothing covers it.
        c.egg(b, [h[0] * 1.24, h[1] + 0.02, h[2] * 1.16], [0.2, 0.2, 0.2], { k: 0.1, glow: -1, c: [0.34, 0.2, 0.15] });
      });
      c.limb(N0, [0, 1.2, 1.7], neckAt(0.3), 0.56, 0.42, { k: 0.2 }); for (let i = 0; i < NECK; i++) c.limb(i < NECK - 1 ? [N0 + i, N0 + i + 1] : N0 + i, neckAt(i / NECK), neckAt((i + 1) / NECK), 0.42 - i * 0.03, 0.39 - i * 0.03, { k: 0.14 });
      if (!c.far) for (let i = 0; i < 9; i++) { const p = neckAt(0.1 + i * 0.1), w = 0.4 - i * 0.012; c.tube(N0 + Math.min(NECK - 1, Math.floor((0.1 + i * 0.1) * NECK)), [[-w * 0.8, p[1] - 0.16, p[2]], [0, p[1] - w * 1.13, p[2] - 0.05], [w * 0.8, p[1] - 0.16, p[2]]], 0.055, { sides: 7, sub: 5 }); }
      c.egg(N0 + 1, [0, 0.99, 2.45], [0.17, 0.15, 0.3], { k: 0.12, glow: -1, c: [0.36, 0.2, 0.15] });
      // A blunt, patient face.
      c.egg(HEAD, [0, 1.86, 3.3], [0.37, 0.34, 0.46], { k: 0.14 }).egg(HEAD, [0, 1.8, 3.62], [0.26, 0.21, 0.3], { k: 0.12 }).cone(HEAD, [0, 1.84, 3.78], [0, 1.64, 4.0], 0.2, 0.05, { c: bone, gloss: 0.35, grain: 0.3 }, 12); c.egg(JAW, [0, 1.58, 3.5], [0.27, 0.11, 0.38], { k: 0.05 });
      c.both((s) => { c.egg(HEAD, [s * 0.27, 1.98, 3.42], [0.13, 0.08, 0.17], { k: 0.06 }); c.eye(HEAD, [s * 0.3, 1.88, 3.45], 0.105, [s * 0.9, 0.08, 0.42], eye); if (horn) c.cone(HEAD, [s * 0.22, 2.12, 3.15], [s * 0.42, 2.42, 2.9], 0.1, 0.02, { c: bone, gloss: 0.3, grain: 0.4 }, 9); });
      for (let i = 0; i < beard; i++) { const t = i / (beard - 1) - 0.5; c.tube(JAW, [[t * 0.34, 1.52, 3.4], [t * 0.42, 1.28, 3.42], [t * 0.4, 1.02 - 0.12 * (i % 2), 3.34]], [0.035, 0.025, 0.01], { sides: 5, sub: 3, c: mixRgb(soil, hide.b, 0.5) }); }
      c.limb(TAIL, [0, 1.1, -1.9], tailAt(0.5), 0.3, 0.19, { k: 0.15 }).limb(TAIL + 1, tailAt(0.5), tailAt(1), 0.19, 0.06, { k: 0.06 }); for (let i = 0; i < 4; i++) { const p = tailAt(0.25 + i * 0.22); c.cone(i < 1 ? TAIL : TAIL + 1, [0, p[1] + 0.1, p[2]], [0, p[1] + 0.34, p[2] - 0.14], 0.08, 0.01, { c: bone }, 7); }
    },
  };
}
export const walkerParts: Part[] = [
  { bone: 0, a: [0, 1.45, 0.75], b: [0, 1.45, -0.75], r: 1.28, soft: 0.12 }, { bone: HEAD, a: [0, 1.84, 3.3], b: [0, 1.76, 3.65], r: 0.36, soft: 1.1, id: 'head' }, { bone: N0 + 1, a: neckAt(0.1), b: neckAt(0.8), r: 0.42, soft: 1.8, id: 'neck' }, { bone: TAIL, a: tailAt(0), b: tailAt(1), r: 0.2, soft: 0.6, id: 'tail' },
  ...HIP.flatMap((h, i): Part[] => [{ bone: 1 + i * 2, a: [h[0] * 1.2, h[1], h[2] * 1.14], b: KNEE[i]!, r: 0.42, soft: 1.7, id: `hip${i}` }, { bone: 2 + i * 2, a: KNEE[i]!, b: [FOOT[i]![0], 0.25, FOOT[i]![2]], r: 0.37, soft: 0.3, id: `leg${i}` }]),
];

/** What is left of the village, in metres round the middle of its back. `high` is the ground there. */
export interface Ruin { x: number; z: number; r: number; hx: number; hz: number; h: number }
export function walkerRuins(seed: number): { walls: Ruin[]; tower: { x: number; z: number; R: number; h: number }; bell: { x: number; z: number }; hut: { x: number; z: number; r: number }; trees: { x: number; z: number; h: number }[]; stones: { x: number; z: number }[] } {
  const r = new Rng(hash32(seed, 0x4b1)), walls: Ruin[] = []; for (const [x, z, t] of [[-8.5, 7.5, 0.3], [8.8, 2.5, -0.2], [-8.8, -5, 1.4]] as const) for (let i = 0; i < 4; i++) { if (r.chance(0.16)) continue; const a = t + (i * Math.PI) / 2, w = i % 2 ? 2.3 : 2.9; walls.push({ x: x + Math.sin(a) * (i % 2 ? 2.9 : 2.3), z: z + Math.cos(a) * (i % 2 ? 2.9 : 2.3), r: a, hx: w * (i === 1 ? 0.5 : 1), hz: 0.28, h: r.range(0.9, 3.1) }); }
  return { walls, tower: { x: 1.5, z: -14.5, R: 2.7, h: r.range(7, 10.5) }, bell: { x: 0.4, z: 15.6 }, hut: { x: 8.6, z: -7.4, r: -0.9 }, trees: [[-4, -12.5], [10.2, 8.4], [-11.5, 1.2], [4.6, 9.5], [-3.4, 17]].map(([x, z]) => ({ x: x!, z: z!, h: r.range(4, 7.5) })), stones: Array.from({ length: 13 }, (_, i) => ({ x: Math.sin(i * 0.9 + 0.4) * 1.1 + (i - 6) * 0.12, z: 13 - i * 2.05 })) };
}
type Lie = (x: number, z: number) => number;
export function drawRuins(k: Kit, seed: number, high: Lie, rock: Rgb, leaf: Rgb): void {
  const R = walkerRuins(seed), r = new Rng(seed ^ 0x77), pale: Rgb = [rock[0] * 0.8 + 0.1, rock[1] * 0.8 + 0.095, rock[2] * 0.8 + 0.08], wood: Rgb = [0.17, 0.11, 0.06];
  for (const w of R.walls) k.at(w.x, high(w.x, w.z) - 0.5, w.z, () => { const n = Math.round(w.hx * 2 / 0.95); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, h = 0.5 + w.h * (0.55 + 0.45 * Math.sin(u * 5 + w.x) * r.range(0.6, 1)); for (let y = 0; y < h; y += 0.55) { const s = r.range(0.82, 1.06); k.mat([pale[0] * s, pale[1] * s, pale[2] * s], K.leaf).box((u - 0.5) * 2 * w.hx + r.range(-0.03, 0.03), y, r.range(-0.03, 0.03), 0.93, 0.54, 0.54, 0.05); } } }, w.r);
  k.at(R.tower.x, high(R.tower.x, R.tower.z) - 0.6, R.tower.z, () => { const n = 15; for (let y = 0; y < R.tower.h; y += 0.6) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (y % 1.2 > 0.5 ? 0.2 : 0), broken = R.tower.h * (0.62 + 0.38 * Math.sin(a * 1.3 + 1)); if (y > broken || (Math.cos(a - 0) > 0.86 && y < 2.6)) continue; const s = r.range(0.78, 1.05); k.at(Math.sin(a) * R.tower.R, y, Math.cos(a) * R.tower.R, () => k.mat([pale[0] * s, pale[1] * s, pale[2] * s], K.leaf).box(0, 0, 0, 1.08, 0.59, 0.6, 0.06), a); } });
  for (const s of R.stones) k.mat([pale[0] * 0.85, pale[1] * 0.85, pale[2] * 0.85], K.leaf).at(s.x, high(s.x, s.z) - 0.1, s.z, () => k.lathe([[0.62, 0], [0.58, 0.16], [0, 0.17]], 7, { flat: true }), r.range(0, 6));
  // The bell, which still has its rope.
  k.at(R.bell.x, high(R.bell.x, R.bell.z), R.bell.z, () => { k.mat(wood, K.leaf); for (const s of [-1, 1]) { k.bar([s * 1.15, -0.3, 0], [s * 0.95, 3.5, 0], 0.24); k.bar([s * 1.05, 0.2, -0.85], [s * 1.02, 2, 0], 0.14); k.bar([s * 1.05, 0.2, 0.85], [s * 1.02, 2, 0], 0.14); } k.box(0, 3.4, 0, 2.9, 0.26, 0.3, 0.04); k.mat([0.42, 0.28, 0.1], K.metal).at(0, 2.05, 0, () => k.lathe([[0.66, 0], [0.6, 0.1], [0.44, 0.55], [0.36, 0.95], [0.16, 1.16], [0, 1.2]], 18)); k.mat([0.4, 0.33, 0.2], K.leaf).rod([0, 0.75, 0.1], [0, 2.1, 0], 0.025, 5); });
  // Somebody lives up here.
  k.at(R.hut.x, high(R.hut.x, R.hut.z) - 0.2, R.hut.z, () => { k.mat([0.36, 0.3, 0.22], K.leaf).box(0, 0, 0, 3.6, 2.3, 3, 0.08); k.mat([leaf[0] * 1.1 + 0.05, leaf[1] * 0.9 + 0.05, leaf[2] + 0.02], K.leaf); for (const s of [-1, 1]) k.quad([-2.1, 2.1, s * 1.9], [2.1, 2.1, s * 1.9], [2.1, 3.7, 0], [-2.1, 3.7, 0]); for (const s of [-1, 1]) k.quad([2.1, 2.1, s * 1.9], [-2.1, 2.1, s * 1.9], [-2.1, 3.7, 0], [2.1, 3.7, 0]); k.mat([0.36, 0.3, 0.22], K.leaf); for (const s of [-1, 1]) { k.tri([s * 1.8, 2.25, -1.55], [s * 1.8, 2.25, 1.55], [s * 1.8, 3.6, 0]); k.tri([s * 1.8, 2.25, 1.55], [s * 1.8, 2.25, -1.55], [s * 1.8, 3.6, 0]); } k.mat(wood, K.leaf).box(0.5, 0.2, 1.52, 0.95, 1.9, 0.08); k.glow([1, 0.72, 0.38], 2.2, K.lamp).box(-0.95, 1, 1.5, 0.6, 0.6, 0.06); k.mat([0.2, 0.19, 0.18], K.metal).rod([1.2, 3, -0.6], [1.2, 4.3, -0.6], 0.12, 8); }, R.hut.r);
  for (const t of R.trees) k.at(t.x, high(t.x, t.z) - 0.3, t.z, () => { const lean = r.range(-0.6, 0.6); k.mat(wood, K.leaf).rod([0, 0, 0], [lean, t.h * 0.6, 0.2], 0.24, 7, 0.14); for (let i = 0; i < 6; i++) { const a = i * 2.4, q = 0.55 + 0.45 * (i % 3) / 2, s = r.range(0.8, 1.25); k.mat([leaf[0] * s + 0.01, leaf[1] * s + 0.01, leaf[2] * s], K.leaf).at(lean + Math.sin(a) * t.h * 0.2 * q, t.h * (0.55 + 0.08 * i * 0.9), Math.cos(a) * t.h * 0.2 * q, () => { const w = t.h * (0.27 - i * 0.018); k.lathe([[0.05, -w * 0.6], [w * 0.9, -w * 0.3], [w, w * 0.1], [w * 0.55, w * 0.62], [0, w * 0.75]], 8); }, a); } });
  // Rope ladder over the stern.
  const z0 = -LONG * SIZE * 0.93; k.mat([0.4, 0.33, 0.2], K.leaf); for (const s of [-0.35, 0.35]) k.rod([s, high(0, z0 + 1) + 0.1, z0 + 1], [s, -23, z0 - 9.5], 0.035, 4); k.mat(wood, K.leaf); for (let i = 1; i < 40; i++) { const t = i / 40, y = (high(0, z0 + 1)) * (1 - t) - 23 * t, z = (z0 + 1) * (1 - t) + (z0 - 9.5) * t; k.bar([-0.42, y, z], [0.42, y, z], 0.06); }
}
