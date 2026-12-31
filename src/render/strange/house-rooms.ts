import type * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { F, WIDE } from '../../game/strange/house/plan';
import { bays, DOOR_X, FLIGHT, LINEN, SHAFT, TURN_UP, VOID } from '../../game/strange/house/rooms';
import { GOLD, OAK, PALE } from './house-hall';
import { Joiner } from './house-kit';
import { candle, leaf } from './house-things';

type P3 = readonly [number, number, number];
const lamp = (J: Joiner, x: number, y: number, z: number, k = 3.4) => { J.mat('gilt', GOLD); J.at(x, y, z, () => { J.lathe([[0.09, -0.3], [0.03, -0.2], [0.03, 0], [0.12, 0.05], [0.13, 0.09]], 8); J.mat('plain', [1, 0.72, 0.4], { glow: k }); J.ball(0, 0.24, 0, 0.17, 10); }); };
/** The way through a wall, from a mouth at 0 inwards along +z. It is the same from both ends, and it is in two places. */
export function passage(long: number, wide: number, tall: number): THREE.BufferGeometry {
  const J = new Joiner(), w = wide / 2, m = long / 2, half = () => {
    // From the middle to the mouth, along +z.
    for (const s of [-1, 1]) J.at(s * w, 0, m / 2, () => { J.mat('paper', [0.3, 0.07, 0.08]); J.quad([-m / 2, 1.05, 0], [m / 2, 1.05, 0], [m / 2, tall, 0], [-m / 2, tall, 0], 1); J.mat('wood', OAK, { gloss: 0.6 }); J.quad([-m / 2, 0, 0.01], [m / 2, 0, 0.01], [m / 2, 1.05, 0.01], [-m / 2, 1.05, 0.01], 1, undefined, true); J.box(0, 1.0, 0.03, m, 0.09, 0.06, 0.02, 'zxX'); J.box(0, 0, 0.03, m, 0.2, 0.05, 0.01, 'zxX'); J.box(0, tall - 0.14, 0.05, m, 0.14, 0.1, 0.03, 'zxX'); for (const x of [-1.2, 0.2]) { J.mat('gilt', GOLD); J.box(x, 1.5, 0.03, 0.62, 0.78, 0.05, 0.02, 'z'); J.mat('picture'); J.quad([x - 0.25, 1.56, 0.056], [x + 0.25, 1.56, 0.056], [x + 0.25, 2.22, 0.056], [x - 0.25, 2.22, 0.056], 9, s > 0 ? [0.01, 0.51, 0.49, 0.99] : [0.51, 0.01, 0.99, 0.49]); } }, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    J.mat('parquet', [0.4, 0.24, 0.12]); J.quad([-w, 0, m], [w, 0, m], [w, 0, 0], [-w, 0, 0], 1); J.mat('runner', [0.42, 0.028, 0.045]); J.quad([-0.6, 0.015, m - 0.3], [0.6, 0.015, m - 0.3], [0.6, 0.015, 0], [-0.6, 0.015, 0], 1, [0, 0, 1, 2]); J.mat('plain', PALE); J.quad([-w, tall, 0], [w, tall, 0], [w, tall, m], [-w, tall, m], 1);
  };
  J.at(0, 0, m, () => { half(); J.at(0, 0, 0, half, Math.PI); J.mat('gilt', GOLD); J.rod([0, tall, 0], [0, tall - 0.5, 0], 0.02, 0.02, 5); J.mat('plain', [1, 0.72, 0.42], { glow: 3.5 }); J.ball(0, tall - 0.66, 0, 0.17, 12); });
  return J.build();
}
/** The far doors of it, which never open, because by then one is somewhere else. */
export function farDoors(long: number, wide: number, tall: number): THREE.BufferGeometry { const J = new Joiner(); J.at(0, 0, long - 0.14, () => { J.at(-wide / 2, 0, 0, () => leaf(J, wide / 2, tall)); J.at(wide / 2, 0, 0, () => leaf(J, wide / 2, tall), Math.PI); }); return J.build(); }
export function caseOf(J: Joiner) { J.mat('wood', OAK, { gloss: 0.6 }); for (const s of [-1, 1]) J.box(s * 1.28, 0, 0.1, 0.34, 3.3, 0.34, 0.04, 'y'); J.box(0, 3.2, 0.1, 3.1, 0.36, 0.4, 0.05); J.box(0, 3.56, 0.14, 3.4, 0.14, 0.52, 0.05); J.mat('gilt', GOLD); J.at(0, 3.7, 0.12, () => J.lathe([[0, 0], [0.5, 0], [0.42, 0.18], [0.2, 0.3], [0.08, 0.5], [0, 0.55]], 10)); }

/** One turn of the stair. */
export function turnOfStair(): THREE.BufferGeometry {
  const J = new Joiner(), m = (VOID + SHAFT) / 2, h = SHAFT - VOID, C: Rgb = [0.16, 0.24, 0.26], D: Rgb = [0.34, 0.42, 0.42];
  for (let i = 0; i < 4; i++) J.at(0, i * 3, 0, () => {
    // Landing in the corner at +x +z, and a flight from it along -x.
    J.mat('marble', [0.72, 0.7, 0.64]); J.box(m, -0.35, m, h, 0.35, h, 0, 'yXZ', 1.2); J.mat('plain', PALE); J.quad([VOID, -0.35, VOID], [SHAFT, -0.35, VOID], [SHAFT, -0.35, SHAFT], [VOID, -0.35, SHAFT], 1.2);
    for (let k = 0; k < FLIGHT; k++) { const w = (2 * VOID) / FLIGHT, x = VOID - k * w, y = (k * 3) / FLIGHT, t = y + 3 / FLIGHT; J.mat('stone', PALE, { gloss: 0.3 }); J.quad([x, y, SHAFT], [x, y, VOID], [x, t, VOID], [x, t, SHAFT], 1.2); J.quad([x - w, t, SHAFT], [x + 0.03, t, SHAFT], [x + 0.03, t, VOID], [x - w, t, VOID], 1.2); J.mat('runner', [0.05, 0.13, 0.15]); J.quad([x + 0.005, y, SHAFT - 0.8], [x + 0.005, y, VOID + 0.8], [x + 0.005, t, VOID + 0.8], [x + 0.005, t, SHAFT - 0.8], 9, [0, k * 0.4, 1, k * 0.4 + 0.13]); J.quad([x - w, t + 0.008, SHAFT - 0.8], [x + 0.03, t + 0.008, SHAFT - 0.8], [x + 0.03, t + 0.008, VOID + 0.8], [x - w, t + 0.008, VOID + 0.8], 9, [0, k * 0.4, 1, k * 0.4 + 0.27]); J.mat('stone', PALE); J.quad([x - w, t - 0.6, VOID], [x, y - 0.6, VOID], [x, t, VOID], [x - w, t, VOID], 9); J.mat('gilt', [0.16, 0.13, 0.1]); J.rod([x - w / 2, t, VOID + 0.07], [x - w / 2, t + 0.92, VOID + 0.07], 0.018, 0.018, 5, false); J.at(x - w / 2, t + 0.5, VOID + 0.07, () => J.ball(0, 0, 0, 0.045, 6)); }
    J.mat('plain', PALE); J.quad([-VOID, 2.4, VOID], [VOID, -0.6, VOID], [VOID, -0.6, SHAFT], [-VOID, 2.4, SHAFT], 1.2); J.mat('wood', OAK, { gloss: 0.75 }); J.toward([VOID, 1.05 + 0.1, VOID + 0.07], [-VOID, 4.05 + 0.1, VOID + 0.07], (l) => J.box(0, 0, 0, 0.09, l, 0.11, 0.03)); J.mat('wood', OAK, { gloss: 0.6 }); J.box(VOID + 0.07, 0, VOID + 0.07, 0.24, 1.35, 0.24, 0.03); J.mat('gilt', GOLD); J.ball(VOID + 0.07, 1.5, VOID + 0.07, 0.15, 10);
    // The wall: dado, paper, and a lamp on every landing.
    J.mat('paper', C); const a = DOOR_X - 1.1, b = DOOR_X + 1.1, wall = (x0: number, x1: number, lo: number, hi: number) => J.quad([x1, lo, SHAFT], [x0, lo, SHAFT], [x0, hi, SHAFT], [x1, hi, SHAFT], 1.3); if (i) wall(-SHAFT, SHAFT, -3, 9); else { wall(-SHAFT, a, -3, 9); wall(b, SHAFT, -3, 9); wall(a, b, -3, 0); wall(a, b, 3.2, 9); } J.mat('wood', D, { gloss: 0.4 }); J.quad([VOID, 0.0, SHAFT - 0.04], [-VOID, 3.0, SHAFT - 0.04], [-VOID, 4.0, SHAFT - 0.04], [VOID, 1.0, SHAFT - 0.04], 1.2); if (i) J.quad([SHAFT, 0, SHAFT - 0.04], [VOID, 0, SHAFT - 0.04], [VOID, 1, SHAFT - 0.04], [SHAFT, 1, SHAFT - 0.04], 1.2); J.quad([SHAFT - 0.04, 0, VOID], [SHAFT - 0.04, 0, SHAFT], [SHAFT - 0.04, 1, SHAFT], [SHAFT - 0.04, 1, VOID], 1.2); J.mat('gilt', GOLD); J.rod([VOID, 1.03, SHAFT - 0.04], [-VOID, 4.03, SHAFT - 0.04], 0.03, 0.03, 5, false);
    lamp(J, SHAFT - 0.35, 2.3, SHAFT - 0.35, 4);
  }, [0, -Math.PI / 2, Math.PI, Math.PI / 2][i]!);
  // The same door, on every turn.
  J.at(DOOR_X, 0, SHAFT, () => caseOf(J), Math.PI); return J.build();
}
/** The doors on the turns above and below, shut. */
export function shutDoors(): THREE.BufferGeometry { const J = new Joiner(); J.at(DOOR_X, 0, SHAFT - 0.02, () => { J.at(-1.1, 0, 0, () => leaf(J, 1.1, 3.2)); J.at(1.1, 0, 0, () => leaf(J, 1.1, 3.2), Math.PI); }); return J.build(); }

/** The linen cupboard, which has weather. */
export function* linen(): Generator<void, THREE.BufferGeometry> {
  const J = new Joiner(), r = new Rng(0x11e2), { half: X, high: Y, long: Z, at } = LINEN, WOOD: Rgb = [0.5, 0.42, 0.33];
  J.mat('parquet', [0.62, 0.45, 0.28]); J.quad([-X, 0, Z], [X, 0, Z], [X, 0, 0], [-X, 0, 0], 3); J.mat('plain', [0.75, 0.8, 0.86]); J.quad([-X, Y, 0], [X, Y, 0], [X, Y, Z], [-X, Y, Z], 3); J.mat('paper', [0.42, 0.55, 0.66]); J.quad([-X, 0, 0], [-X, 0, Z], [-X, Y, Z], [-X, Y, 0], 3); J.quad([X, 0, Z], [X, 0, 0], [X, Y, 0], [X, Y, Z], 3); J.quad([X, 0, 0], [1.1, 0, 0], [1.1, Y, 0], [X, Y, 0], 3); J.quad([-1.1, 0, 0], [-X, 0, 0], [-X, Y, 0], [-1.1, Y, 0], 3); J.quad([1.1, 3.2, 0], [-1.1, 3.2, 0], [-1.1, Y, 0], [1.1, Y, 0], 3);
  J.at(0, 0, 0, () => caseOf(J)); yield;
  // The end of it: a window with a hill of cloud behind, seen through muslin.
  J.at(0, 0, Z, () => { J.mat('paper', [0.42, 0.55, 0.66]); const R = 8.5, cy = 11.5; J.sheet(48, 3, (a, b) => { const t = a * TAU, c = Math.cos(t), s = Math.sin(t), k = Math.min(X / Math.max(Math.abs(c), 1e-3), (s > 0 ? Y - cy : cy) / Math.max(Math.abs(s), 1e-3)), q = R + (k - R) * b; return { p: [-c * q, cy + s * q, 0], n: [0, 0, -1], u: c * q, v: s * q }; }); J.mat('plain', [0.8, 0.93, 1.0], { glow: 1.7 }); J.at(0, cy, 0.4, () => J.lathe([[R, 0], [0, 0]], 40), 0, -Math.PI / 2); J.mat('stone', PALE); J.at(0, cy, 0, () => { J.lathe([[R + 0.6, 0], [R + 0.6, 0.35], [R, 0.35], [R, -0.5]], 48); J.lathe([[4.4, -0.3], [4.4, 0.15], [4.1, 0.15], [4.1, -0.3]], 40); }, 0, -Math.PI / 2); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; J.rod([Math.cos(a) * 4.3, cy + Math.sin(a) * 4.3, 0], [Math.cos(a) * R, cy + Math.sin(a) * R, 0], 0.16, 0.16, 6); } });
  // Shelves to the ceiling, and what is on them.
  const dye: Rgb[] = [[0.92, 0.9, 0.85], [0.94, 0.92, 0.88], [0.62, 0.74, 0.82], [0.9, 0.78, 0.6], [0.86, 0.62, 0.62], [0.72, 0.82, 0.7], [0.93, 0.86, 0.66], [0.7, 0.66, 0.82]];
  for (const s of [-1, 1]) for (const z of bays(s)) {
    const cut = s > 0 && z < at && z + 6 > at - 4.6, z1 = Math.min(z + 6, cut ? at - 4 : z + 6, Z - 4); J.mat('wood', WOOD, { gloss: 0.35 }); J.box(s * (X - 1.5), 0, z, 3, 19, 0.5, 0.05, 'y', 3, true); J.box(s * (X - 1.5), 19, z, 3.3, 0.4, 0.9, 0.08, '', 9);
    for (const y of [0.2, 3.9, 7.6, 11.3, 15, 18.7]) { J.mat('wood', WOOD, { gloss: 0.35 }); if (z1 - z > 0.8) J.box(s * (X - 1.4), y, (z + z1) / 2, 2.8, 0.3, z1 - z, 0.03, '', 4, true); if (y > 18) continue; for (let q = z + 0.8; q < z1 - 0.9; q += 1.18) { const n = r.int(2, 6), c = r.pick(dye); for (let k = 0; k < n; k++) { J.mat('cloth', k % 3 === 2 ? r.pick(dye) : c); J.at(s * (X - 1.3) + r.range(-0.1, 0.1), y + 0.3 + k * 0.47, q, () => J.box(0, 0, 0, 1.9 - k * 0.05, 0.45, 1.0, 0.16, 'y', 9), r.range(-0.05, 0.05)); } } } yield;
  }
  // A ladder on rails, tables for folding, and sheets that nobody has got round to.
  J.mat('wood', OAK); for (const x of [0, 0.7]) J.rod([-X + 3.9, 0, 21 + x], [-X + 3.1, 14, 21 + x], 0.06, 0.05, 6); for (let i = 1; i < 28; i++) J.rod([-X + 3.9 - (i / 28) * 0.8, i / 2, 21], [-X + 3.9 - (i / 28) * 0.8, i / 2, 21.7], 0.03, 0.03, 5, false);
  for (const z of [14, 30]) { J.mat('wood', OAK, { gloss: 0.5 }); J.box(0, 0.86, z, 4, 0.14, 8, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) J.box(a * 1.8, 0, z + b * 3.7, 0.24, 0.86, 0.24, 0.03); for (let i = 0; i < 4; i++) { J.mat('cloth', dye[(i * 3 + z) % 8]!); J.at(-0.6 + (i % 2) * 1.2, 1, z - 2.6 + i * 1.6, () => { for (let k = 0; k <= i % 3; k++) J.box(0, k * 0.3, 0, 1.1, 0.29, 0.8, 0.1, 'y', 9); }, r.range(-0.2, 0.2)); } }
  for (const [x, z, w, y] of [[-6, 11, 5, 16], [5.5, 18, 6, 18], [-5, 27, 6.5, 19], [6, 35, 5, 17], [-3, 57, 7, 20]] as const) { J.mat('cloth', dye[Math.round(z) % 8]!); const h = 8 + (z % 4); for (const f of [1, -1]) J.sheet(16, 12, (a, b) => { const q = ((f > 0 ? a : 1 - a) - 0.5) * w, k = Math.sin(q * 1.6 + b * 2 + z) * 0.6 * (0.3 + b), d = Math.cos(q * 1.6 + b * 2 + z) * 0.96 * (0.3 + b); return { p: [x + q, y - b * h, z + k + f * 0.01], n: [-d * f, 0.1, f], u: q, v: b * h }; }); J.mat('wood', OAK); J.rod([x - w / 2 - 0.3, y, z + Math.sin(-w * 0.8 + z) * 0.18], [x + w / 2 + 0.3, y, z + Math.sin(w * 0.8 + z) * 0.18], 0.06, 0.06, 6); J.mat('gilt', GOLD); for (const e of [-1, 1]) J.rod([x + (e * w) / 2, y, z], [x + (e * w) / 2, Y, z], 0.015, 0.015, 4, false); } yield;
  // The carpet: across the floor, up the wall, over the ceiling to the chest where the good things are kept.
  const strip = (f: (d: number, side: number) => { p: P3; n: P3 }, len: number) => { J.mat('runner', [0.42, 0.028, 0.045]); J.sheet(4, Math.ceil(len), (a, b) => { const q = f(b * len, (0.5 - a) * 4.4); return { ...q, u: a, v: (b * len) / 2.2 }; }); };
  const bend = (cx: number, cy: number, a0: number) => { strip((d, s) => { const t = a0 + d / F, c = Math.cos(t), n = Math.sin(t); return { p: [cx + c * (F - 0.03), cy + n * (F - 0.03), at - s], n: [-c, -n, 0] }; }, (F * Math.PI) / 2); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const t0 = a0 + ((i / 12) * Math.PI) / 2, t1 = a0 + (((i + 1) / 12) * Math.PI) / 2, r0 = F - 0.85, k = (t: number) => { const c = Math.cos(t), n = Math.sin(t), m = F / Math.max(Math.abs(c), Math.abs(n)); return [cx + c * m, cy + n * m] as const; }, i0 = [cx + Math.cos(t0) * r0, cy + Math.sin(t0) * r0] as const, i1 = [cx + Math.cos(t1) * r0, cy + Math.sin(t1) * r0] as const, o0 = k(t0), o1 = k(t1), q = (A: P3, B: P3, C: P3, D: P3) => (s > 0 ? J.quad(A, B, C, D, 9) : J.quad(B, A, D, C, 9)); J.mat('wood', WOOD, { gloss: 0.4 }); for (const [z, f] of [[at + s * (WIDE + 0.3), 1], [at + s * WIDE, -1]] as const) { if (f > 0) q([o0[0], o0[1], z], [o1[0], o1[1], z], [i1[0], i1[1], z], [i0[0], i0[1], z]); else q([o1[0], o1[1], z], [o0[0], o0[1], z], [i0[0], i0[1], z], [i1[0], i1[1], z]); } J.mat('wood', OAK, { gloss: 0.7 }); q([i0[0], i0[1], at + s * (WIDE + 0.35)], [i1[0], i1[1], at + s * (WIDE + 0.35)], [i1[0], i1[1], at + s * (WIDE - 0.05)], [i0[0], i0[1], at + s * (WIDE - 0.05)]); } };
  strip((d, s) => ({ p: [-6 + d, 0.03, at - s], n: [0, 1, 0] }), X - F + 6); bend(X - F, F, -Math.PI / 2); strip((d, s) => ({ p: [X - 0.03, F + d, at - s], n: [-1, 0, 0] }), Y - 2 * F); bend(X - F, Y - F, 0); strip((d, s) => ({ p: [X - F - d, Y - 0.03, at - s], n: [0, -1, 0] }), X - F + 7);
  const [cx, cz] = LINEN.chest; J.at(cx, Y, cz, () => { J.mat('wood', OAK, { gloss: 0.7 }); J.box(0, 0, 0, 2.6, 0.95, 1.6, 0.05); J.box(0, 0.95, 0, 2.75, 0.14, 1.75, 0.05); J.mat('gilt', GOLD); for (const x of [-0.9, 0, 0.9]) J.box(x, 0, 0, 0.14, 1.11, 1.66, 0.01, 'y'); J.at(-2.4, 0, 0, () => { J.mat('gilt', GOLD); J.lathe([[0.2, 0], [0.04, 0.08], [0.03, 1.3], [0.12, 1.34]], 10); candle(J, 0, 1.34, 0, 0.3); }); }, 0, 0, Math.PI);
  // Lamps that stand on the ceiling, because somebody did not know.
  for (const [x, z] of [[-9, 10], [8, 24], [-8, 38], [7, 60]] as const) J.at(x, Y, z, () => { J.mat('gilt', GOLD); J.lathe([[0.4, 0], [0.4, 0.08], [0.06, 0.2], [0.05, 3], [0.1, 3.1]], 10); J.mat('plain', [1, 0.78, 0.5], { glow: 3 }); J.ball(0, 3.35, 0, 0.32, 12); }, 0, 0, Math.PI);
  yield; return J.build();
}
export { TURN_UP };
