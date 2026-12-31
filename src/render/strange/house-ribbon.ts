import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { ARC, along, BEND, LEG, ROUND } from '../../game/strange/house/plan';
import { GOLD, PALE } from './house-hall';
import { Joiner } from './house-kit';
import { chair } from './house-things';

/** What goes all the way round the house: the carpet, and then the table. Both are drawn in order from where they start, so any length of them can be shown. */
const v = (p: readonly number[]) => new THREE.Vector3(...(p as [number, number, number]));
/** The carpet's axes at a place on it: x to the left, y off the floor, z the way it goes. */
export function frame(s: number, side = 0, up = 0): THREE.Matrix4 { const q = along(s, side, up), x = v(along(s, 1).p).sub(v(along(s, 0).p)).normalize(); return new THREE.Matrix4().makeBasis(x, v(q.up), v(q.dir)).setPosition(v(q.p)); }
export const CARPET = 2.2;

/** Whole carpet, `upto[i]` indices for each `STEP` metres of it. */
export const STEP = 0.5;
export function* carpet(): Generator<void, { geo: THREE.BufferGeometry; upto: number[] }> {
  const J = new Joiner(), upto = [0], n = Math.round(ROUND / STEP), rows = 4; J.mat('runner', [0.42, 0.028, 0.045]);
  for (let i = 0; i < n; i++) {
    const s0 = (i / n) * ROUND, s1 = ((i + 1) / n) * ROUND, at = J.count;
    for (const s of [s0, s1]) { const q = [-1, 0, 0, 0, 1].map((_, j) => { const x = CARPET - (j / rows) * 2 * CARPET; return along(s, x, 0.03); }), u = along(s).up; q.forEach((e, j) => J.vert(...e.p, ...u, j / rows, s / 2.2)); for (const x of [CARPET, -CARPET]) { const a = along(s, x, 0.03), b = along(s, x, 0); J.vert(...a.p, ...u, x > 0 ? 0.01 : 0.99, s / 2.2); J.vert(...b.p, ...u, x > 0 ? 0 : 1, s / 2.2); } }
    // Left for right on every other floor, so the way round is asked for each time.
    const flip = along(s0 + STEP / 2).floor % 2 === 1, f = (a: number, b: number, c: number) => (flip ? J.i.push(at + a, at + c, at + b) : J.i.push(at + a, at + b, at + c)), w = rows + 5;
    for (let j = 0; j < rows; j++) { f(j, j + 1, j + 1 + w); f(j, j + 1 + w, j + w); } for (const [a, b] of [[rows + 2, rows + 1], [rows + 3, rows + 4]] as const) { f(a, b, b + w); f(a, b + w, a + w); }
    upto.push(J.i.length); if (i % 40 === 39) yield;
  }
  return { geo: J.build(), upto };
}

/** Where people sit: on the corner side of the table, looking in at the middle of the house. */
export const SEATS = 5, seatAt = (i: number) => ARC / 2 + (i - 2) * 1.55, SEAT_SIDE = 1.32, TABLE = { half: 0.66, high: 0.78, from: ARC / 2 - 6, part: 1.2 };
const CLOTH: Rgb = [0.9, 0.88, 0.82];
/** The table with everything on it. `upto[i]` indices for each `part` metres on from where it starts. */
export function* feast(): Generator<void, { geo: THREE.BufferGeometry; upto: number[] }> {
  const J = new Joiner(), r = new Rng(0xd1e), upto = [0], n = Math.round(ROUND / TABLE.part), W = TABLE.half, H = TABLE.high, d = ROUND / n;
  const plate = (x: number, z: number) => J.at(x, H + 0.012, z, () => { J.mat('plain', [0.92, 0.91, 0.88], { gloss: 0.9 }); J.lathe([[0.135, 0.022], [0.085, 0.006], [0, 0.006]], 16); J.mat('gilt', GOLD); J.lathe([[0.138, 0.018], [0.135, 0.023]], 16); });
  const food: ((x: number, z: number) => void)[] = [
    (x, z) => { J.mat('cloth', [0.62, 0.34, 0.11], { size: 0.5 }); J.at(x, H + 0.08, z, () => J.ball(0, 0, 0, 0.17, 12, 0.6)); },
    (x, z) => { J.mat('gilt', [0.75, 0.72, 0.66]); J.at(x, H + 0.01, z, () => { J.lathe([[0.1, 0], [0.03, 0.03], [0.03, 0.12], [0.2, 0.17], [0.22, 0.2], [0, 0.18]], 14); for (let i = 0; i < 9; i++) { J.mat('plain', ([[0.7, 0.06, 0.04], [0.8, 0.5, 0.06], [0.3, 0.45, 0.06]] as Rgb[])[i % 3]!, { gloss: 0.7 }); const a = i * 2.4; J.ball(Math.cos(a) * 0.1 * (i > 6 ? 0.3 : 1), 0.23 + (i > 6 ? 0.08 : 0), Math.sin(a) * 0.1 * (i > 6 ? 0.3 : 1), 0.055, 8); } }); },
    (x, z) => { J.at(x, H + 0.01, z, () => { J.mat('plain', [0.55, 0.62, 0.8], { gloss: 0.9 }); J.lathe([[0.07, 0], [0.13, 0.05], [0.14, 0.11], [0.08, 0.18], [0.085, 0.19], [0.02, 0.215], [0.02, 0.24], [0, 0.245]], 14); J.rod([0.12, 0.08, 0], [0.24, 0.18, 0], 0.028, 0.016, 7); J.rod([-0.12, 0.06, 0], [-0.2, 0.11, 0], 0.014, 0.014, 5); J.rod([-0.2, 0.11, 0], [-0.11, 0.17, 0], 0.014, 0.014, 5); }); },
    (x, z) => { J.at(x, H + 0.01, z, () => { J.mat('plain', [0.86, 0.84, 0.78], { gloss: 0.8 }); J.lathe([[0.16, 0], [0.22, 0.07], [0.2, 0.07]], 16); J.mat('cloth', [0.7, 0.42, 0.16], { size: 0.4, gloss: 0.4 }); J.lathe([[0.21, 0.07], [0.12, 0.13], [0, 0.14]], 16); for (let i = 0; i < 5; i++) J.at(0, 0.12, 0, () => J.box(0.09, 0, 0, 0.1, 0.02, 0.025, 0.005), i * 1.256); }); },
    (x, z) => { J.at(x, H + 0.01, z, () => { J.mat('plain', [0.9, 0.5, 0.56], { gloss: 0.8 }); J.lathe([[0.19, 0], [0.18, 0.05], [0.13, 0.13], [0.12, 0.15], [0.05, 0.2], [0, 0.2]], 12); J.mat('gilt', GOLD); J.lathe([[0.24, -0.004], [0.24, 0.008], [0, 0.008]], 16); }); },
  ];
  for (let i = 0; i < n; i++) {
    const s0 = TABLE.from + i * d, m = 3, T = [[W + 0.05, -0.4], [W + 0.03, -0.02], [W, 0], [0, 0], [-W, 0], [-W - 0.03, -0.02], [-W - 0.05, -0.4]] as const, at = J.count; J.mat('cloth', CLOTH);
    for (let k = 0; k <= m; k++) { const s = s0 + (k / m) * d; T.forEach(([x, y], j) => { const w = y < -0.1 ? Math.sin(s * 5.1) * 0.035 : 0, a = along(s, x + Math.sign(x) * w, H + y), l = v(along(s, 1).p).sub(v(along(s, 0).p)).normalize(), o = j < 2 ? l : j > 4 ? l.negate() : v(a.up), t = Math.abs(x) > W ? 1 : 0; void t; J.vert(...a.p, o.x, o.y, o.z, x, s); }); }
    const flip = along(s0 + d / 2).floor % 2 === 1, w = T.length; for (let k = 0; k < m; k++) for (let j = 0; j + 1 < w; j++) { const a = at + k * w + j, q = flip ? [a, a + w + 1, a + 1, a, a + w, a + w + 1] : [a, a + 1, a + w + 1, a, a + w + 1, a + w]; J.i.push(...q); }
    // A hem, two legs, and what people are going to eat.
    J.in(frame(s0 + d / 2), () => {
      const t = (((s0 + d / 2) % ROUND) + ROUND) % ROUND % LEG, flat = t < ARC - 0.6 && t > 0.6; J.mat('wood', [0.3, 0.15, 0.06], { gloss: 0.6 }); if (i % 2 === 0) for (const x of [-0.5, 0.5]) J.at(x, 0, 0, () => J.lathe([[0.06, 0], [0.075, 0.04], [0.03, 0.12], [0.055, 0.45], [0.045, H - 0.04]], 7)); J.mat('cloth', [0.42, 0.028, 0.045]); J.box(0, H + 0.002, 0, 0.36, 0.004, flat ? d : d * 0.8, 0, 'yxXzZ');
      for (const [x, z] of [[0.45, -0.28], [-0.45, -0.28], [0.45, 0.32], [-0.45, 0.32]] as const) { plate(x, z); J.mat('gilt', [0.8, 0.78, 0.72]); for (const e of [-0.18, 0.18]) J.box(x, H + 0.008, z + e, 0.2, 0.006, 0.02); J.mat('plain', [0.35, 0.42, 0.4], { gloss: 1 }); J.at(x - Math.sign(x) * 0.2, H + 0.005, z + 0.15, () => J.lathe([[0.035, 0], [0.006, 0.01], [0.006, 0.07], [0.035, 0.1], [0.032, 0.16]], 8)); }
      if (i % 3 === 0) { J.mat('gilt', GOLD); J.at(0, H, 0, () => { J.lathe([[0.1, 0], [0.03, 0.04], [0.025, 0.3], [0.05, 0.32], [0, 0.33]], 10); J.rod([-0.16, 0.24, 0], [0.16, 0.24, 0], 0.012, 0.012, 5); for (const x of [-0.16, 0, 0.16]) { const y = x ? 0.24 : 0.32; J.mat('plain', PALE); J.rod([x, y, 0], [x, y + 0.16, 0], 0.016, 0.014, 6); J.mat('plain', [1, 0.68, 0.28], { glow: 8 }); J.ball(x, y + 0.2, 0, 0.022, 6, 2); J.mat('gilt', GOLD); } }); } else r.pick(food)(0, r.range(-0.2, 0.2));
      for (let q = 0; q < 6; q++) { const x = seatAt(q); if (q < SEATS && Math.abs(t - x) < d / 2 && flat) J.at(SEAT_SIDE, 0, x - t, () => chair(J), -Math.PI / 2); }
    });
    upto.push(J.i.length); if (i % 3 === 2) yield;
  }
  return { geo: J.build(), upto };
}
export { BEND, TAU };
