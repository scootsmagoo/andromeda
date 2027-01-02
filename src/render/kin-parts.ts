import { smoothstep } from '../core/math';
import type { PeopleId } from '../universe/peoples';
import { EXTRA, PART, v, type Build, type Clay, type Hold, type Snip, type Touch, type V3 } from './kin-clay';

/** What the peoples have from the neck down that nobody else does, and how their bodies are proportioned. Everything here is in the axes of a body already pulled into shape; `q` takes a place on the ordinary pattern to where that is on theirs. */
export type Place = (bone: number, x: number, y: number, z: number) => V3;
export interface Body { /** Which dressed body it starts from. */ from: string; build: Build; snip: Snip | null; /** Skirts taken up: from what height, and how much of what hung below is left. */ short?: readonly [number, number]; /** A wide neckline, to be filled. */ open?: boolean; /** How much larger than usual the head, and the neck's girth at the shoulders and under the jaw. */ head: number; neck: readonly [number, number]; add: (c: Clay, J: readonly V3[], q: Place, /** Bare legs. */ short: boolean) => void }
const T = (part: number, on: Touch['on'], o: Partial<Touch> = {}): Touch => ({ part, on, ...o });
const quill = (w: number, top = 0.6) => (t: number) => w * (t < top ? 0.4 + 0.6 * Math.sin((t / top) * Math.PI * 0.5) : Math.sqrt(Math.max(0, 1 - ((t - top) / (1 - top)) ** 2)));
/** Bones of a side: collar, arm, forearm, hand, fingers, thigh, shin, foot, toe. */
const side = (s: 1 | -1) => (s > 0 ? [5, 6, 7, 8, 9, 15, 16, 17, 18] : [10, 11, 12, 13, 14, 19, 20, 21, 22]) as [number, number, number, number, number, number, number, number, number];
const bare = (...bones: number[]): Snip => (p, b) => (p === 0 && bones.includes(b)) || p === 4;
const HEADED = [3, 4];

type Foot = 'web' | 'talon' | 'claw' | 'stone' | 'root' | 'split';
/** Feet that never saw a shoe. */
function feet(c: Clay, J: readonly V3[], kind: Foot, k = 1) {
  c.both((s) => {
    const [, , , , , , shin, foot, toe] = side(s), A = J[foot]!, B = J[toe]!, K = J[shin]!, up = v.unit(v.sub(K, A)), f = v.unit([B[0] - A[0], 0, B[2] - A[2]]), x = v.unit(v.cross([0, 1, 0], f)), low = (p: V3, y: number): V3 => [p[0], y, p[2]], F = T(PART.hide, foot), ball = low(v.add(A, f, 0.085 * k), 0.03 * k);
    const thin = { web: 0.03, talon: 0.021, claw: 0.038, stone: 0.06, root: 0.036, split: 0.027 }[kind] * k, legs: Hold = [[shin, 1]];
    c.tube([v.add(A, up, 0.17), v.add(A, up, 0.05), low(v.add(A, f, 0.012), 0.045 * k)], [thin * 1.1, thin, thin * 1.15], T(PART.hide, (_x, y) => (y > A[1] ? legs : [[foot, 1]])), { n: 10, smooth: 2 });
    c.ball(low(v.add(A, f, -0.012 * k), 0.034 * k), [thin * 1.15, 0.034 * k, thin * 1.5], F, { n: 10 });
    c.tube([low(A, 0.045 * k), ball], [[thin * 1.05, 0.035 * k], [thin * (kind === 'talon' || kind === 'split' ? 1.15 : 1.5), 0.026 * k]], F, { n: 10, up: [0, 1, 0] });
    const n = kind === 'split' ? 2 : kind === 'root' ? 4 : 3, wide = { web: 0.5, talon: 0.62, claw: 0.42, stone: 0.3, root: 0.55, split: 0.26 }[kind], L = { web: 0.125, talon: 0.13, claw: 0.095, stone: 0.075, root: 0.105, split: 0.11 }[kind] * k, r = { web: 0.0105, talon: 0.0125, claw: 0.0175, stone: 0.03, root: 0.0125, split: 0.017 }[kind] * k, tips: V3[] = [], G = T(PART.hide, toe);
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2 * wide, d = v.unit(v.add(v.mul(f, Math.cos(a)), x, Math.sin(a))), len = L * (1 - Math.abs(a) * 0.25) * (kind === 'root' ? 0.85 + 0.3 * ((i * 7) % 3) / 2 : 1), root = low(v.add(ball, x, Math.sin(a) * thin * 1.6), 0.028 * k), mid = low(v.add(root, d, len * 0.5), (kind === 'talon' || kind === 'split' ? 0.036 : 0.026) * k), tip = low(v.add(root, d, len), r * 0.75);
      tips.push(tip);
      if (kind === 'stone') { c.box(low(v.mix(root, tip, 0.6), 0.026 * k), [r * 0.92, 0.026 * k, len * 0.62], T(PART.horn, toe), { rot: [0, Math.atan2(-d[0], -d[2]), 0], bevel: 0.008 }); continue; }
      c.tube([root, mid, tip], [r * 1.15, r, r * (kind === 'root' ? 0.35 : 0.75)], G, { n: 7, smooth: c.lod ? 1 : 2 });
      if (kind === 'talon' || kind === 'claw' || kind === 'split') c.tube([v.add(tip, d, -r * 0.5), v.add(v.add(tip, d, r * 1.3), [0, r * 0.35, 0]), low(v.add(tip, d, r * 3), 0.002)], [r * 0.72, r * 0.5, 0.0008], T(PART.horn, toe), { n: 6, smooth: 2 });
    }
    if (kind === 'web') c.sheet([[low(ball, 0.02), low(ball, 0.02), low(ball, 0.02), low(ball, 0.02), low(ball, 0.02)], [tips[0]!, v.mix(v.mix(tips[0]!, tips[1]!, 0.5), ball, 0.14), tips[1]!, v.mix(v.mix(tips[1]!, tips[2]!, 0.5), ball, 0.14), tips[2]!].map((p) => low(p, 0.009))], T(PART.vane, toe));
    if (kind === 'talon') { const d = v.mul(f, -1), root = low(A, 0.03); c.tube([root, low(v.add(root, d, 0.055), 0.022), low(v.add(root, d, 0.1), 0.002)], [0.013, 0.01, 0.001], F, { n: 6, smooth: 2 }); }
  });
}
/** Legs, for those whose clothes stop short of them. Thickness at hip, knee, calf and ankle. */
function legs(c: Clay, J: readonly V3[], r: readonly [number, number, number, number]) {
  c.both((s) => { const [, , , , , th, sh, ft] = side(s), A = v.add(J[th]!, [0, -0.06, 0]), K = J[sh]!, F = J[ft]!; c.tube([A, v.mix(A, K, 0.55), K, v.add(v.mix(K, F, 0.3), [0, 0, 0.012]), v.mix(K, F, 0.75)], [r[0], (r[0] + r[1]) / 2, r[1], r[2], r[3]], T(PART.hide, (_x, y) => { const t = smoothstep(K[1] + 0.06, K[1] - 0.06, y); return [[th, 1 - t], [sh, t]]; }), { n: 12, smooth: 3 }); });
}
/** A sheet that hangs from the shoulders, open in front by `gap` radians either side of straight ahead. Rows: height, half width, half depth, how far back. Bound to whatever is under it. */
function mantle(c: Clay, rows: readonly (readonly [number, number, number, number])[], gap: number, t: Touch, dag = 0) {
  const n = c.few(26, 10), at = rows.map(([y, rx, rz, z], j) => Array.from({ length: n + 1 }, (_, i): V3 => { const a = Math.PI + gap + ((Math.PI * 2 - 2 * gap) * i) / n; return [Math.sin(a) * rx * -1, y - (j === rows.length - 1 ? dag * Math.abs(Math.sin(i * 1.57)) : 0), z + Math.cos(a) * rz]; }));
  c.sheet(at, t); return at;
}
const shawl = (J: readonly V3[]) => (x: number, y: number): Hold => { const a = Math.abs(x), w = smoothstep(0.12, 0.26, a) * 0.55 * smoothstep(J[2]![1] - 0.1, J[2]![1] + 0.05, y), S = side(x > 0 ? 1 : -1); return [[2, 1 - w], [S[0], w * 0.45], [S[1], w * 0.55]]; };
/** Points along a limb, in from the first joint. */
const on = (J: readonly V3[], a: number, b: number, t: number): V3 => v.mix(J[a]!, J[b]!, t);

const ADD: Record<PeopleId, Body['add']> = {
  veshi(c, J, q, short) {
    feet(c, J, 'web'); if (short) legs(c, J, [0.07, 0.045, 0.048, 0.031]);
    // Fins on the forearms, a low one down the back, webs between the fingers.
    c.both((s) => {
      const [, , fore, hand, fing] = side(s), m = c.few(8, 3), rows: V3[][] = [[], [], []]; for (let i = 0; i <= m; i++) { const t = i / m, p = on(J, fore, hand, t * 0.92), h = 0.075 * Math.sin(Math.PI * (0.12 + t * 0.8)) * (1 - 0.22 * (i % 2)); rows[0]!.push(p); rows[1]!.push(v.add(p, [s * 0.015, 0, 1], h * 0.6 + 0.012)); rows[2]!.push(v.add(p, [s * 0.04, -0.05, 1], h + 0.02)); }
      c.sheet(rows, T(PART.vane, fore, { sway: (t) => t * 0.25 }));
      const d = v.unit(v.sub(J[fing]!, J[hand]!)), z: V3 = v.unit(v.cross(d, [0, 0, 1])); c.leaf(v.add(J[hand]!, d, 0.05), d, z, 0.13, (t) => 0.026 + t * 0.02, T(PART.vane, fing), { m: 2 });
      c.tube([on(J, fore, hand, 0.78), on(J, fore, hand, 0.86)], [0.038, 0.037], T(PART.metal, fore, { who: 16 | 64 }), { n: 12 });
    });
    const m = c.few(12, 5), rows: V3[][] = [[], []]; for (let i = 0; i <= m; i++) { const t = i / m, y = 1.4 - t * 0.5, p = q(2, 0, y, 0.105 - Math.sin(t * 3.1) * 0.02); rows[0]!.push(v.add(p, [0, 0, -0.03])); rows[1]!.push(v.add(p, [0, 0.012, 1], 0.055 * Math.sin(Math.PI * (0.1 + t * 0.85)) * (1 - 0.2 * (i % 2)))); }
    c.sheet(rows, T(PART.vane, [[2, 0.7], [1, 0.3]], { sway: (t) => t * 0.15 }));
    // A collar of plaited reed, or a string of floats, or a scarf against the dry.
    const n = J[3]!; c.tube(Array.from({ length: c.few(17, 9) }, (_, i, ) => { const a = (i / (c.few(17, 9) - 1)) * Math.PI * 2; return v.add(n, [Math.sin(a) * 0.088, -0.012 - 0.035 * Math.cos(a), -0.012 - Math.cos(a) * 0.08]); }), Array(c.few(17, 9)).fill(0.0115), T(PART.metal, 2, { who: 16 }), { n: 6, caps: false });
    for (let i = 0; i < c.few(9, 5); i++) { const a = -1.5 + (i / 8) * 3; c.ball(v.add(n, [Math.sin(a) * 0.1, -0.05 - 0.05 * Math.cos(a), -0.03 - Math.cos(a) * 0.105]), [0.015, 0.018, 0.015], T(i % 2 ? PART.sash : PART.glow, 2, { who: 32 }), { n: 8 }); }
    mantle(c, [[J[3]![1] + 0.035, 0.075, 0.072, J[3]![2] - 0.004], [J[3]![1] - 0.01, 0.115, 0.1, J[3]![2] - 0.008], [J[3]![1] - 0.065, 0.165, 0.135, J[3]![2] + 0.0]], 0.02, T(PART.sash, shawl(J), { who: 64 }));
  },
  korrum(c, J, q, short) {
    feet(c, J, 'stone', 1.3); if (short) legs(c, J, [0.12, 0.095, 0.1, 0.078]);
    c.both((s) => {
      const [cla, arm, fore, hand, fing] = side(s), a = J[arm]!, d = v.unit(v.sub(J[fore]!, a)), out = v.unit(v.add([s * 0.7, 0.7, 0], d, 0)), S = T(PART.horn, arm);
      // Slabs over the shoulders, laid like roof tiles.
      for (let i = 0; i < 3; i++) { const p = v.add(v.add(a, d, 0.0 + i * 0.062), out, 0.079 - i * 0.008); c.box(p, [0.07 - i * 0.008, 0.022, 0.1 - i * 0.012], S, { rot: [0, 0, s * (-0.86 - i * 0.06)], bevel: 0.01, taper: 0.15 }); }
      if (short) return; const e = v.unit(v.sub(J[hand]!, J[fore]!)), z: V3 = [0, 0, 1], w = v.unit(v.cross(e, z));
      c.box(v.add(v.add(on(J, fore, hand, 0.5), z, 0.052), w, 0), [0.036, 0.078, 0.014], T(PART.horn, fore), { rot: [0, 0, s * Math.atan2(Math.abs(e[0]), Math.abs(e[1]))], bevel: 0.007 });
      c.tube([on(J, fore, hand, 0.74), on(J, fore, hand, 0.93)], [0.066, 0.064], T(PART.metal, fore, { who: 32 | 64 }), { n: 12 }); void cla; void fing;
    });
    // An apron of leather with an iron buckle; or a chain of office; or a plain band with a coal in it.
    const w = 0.13, front = (y: number, b: number, z: number) => [-1, -0.5, 0, 0.5, 1].map((x) => q(b, x * w, y, z + Math.abs(x) * 0.035)); c.sheet([front(1.3, 2, -0.098), front(1.18, 2, -0.122), front(1.05, 1, -0.142), front(0.95, 0, -0.142)], T(PART.dark, (_x, y) => (y > J[1]![1] ? [[1, 0.5], [2, 0.5]] : [[0, 0.7], [1, 0.3]]), { who: 16 | 128 }));
    c.box(q(0, 0, 0.965, -0.142), [0.055, 0.042, 0.016], T(PART.metal, 0), { bevel: 0.007 });
    for (let i = 0; i < c.few(11, 6); i++) { const a = -1.15 + (i / 10) * 2.3; c.box(q(2, Math.sin(a) * 0.115, 1.44 - 0.14 * Math.cos(a), -0.075 - 0.05 * Math.cos(a)), [0.019, 0.013, 0.009], T(PART.metal, 2, { who: 64 }), { rot: [0, 0, a * 0.8], bevel: 0.003 }); }
    c.box(q(2, 0, 1.285, -0.133), [0.03, 0.03, 0.01], T(PART.glow, 2, { who: 64 }), { rot: [0, 0, 0.785], bevel: 0.006 });
  },
  ithiri(c, J, q, short) {
    feet(c, J, 'talon', 1.05); if (short) legs(c, J, [0.062, 0.038, 0.034, 0.022]);
    c.both((s) => {
      const [, arm, fore, hand] = side(s), row = (a: number, b: number, n: number, L: number, t0: number, t1: number) => { const d = v.unit(v.sub(J[b]!, J[a]!)); for (let i = 0; i < c.few(n, 4); i++) { const t = i / (c.few(n, 4) - 1), p = on(J, a, b, t0 + (t1 - t0) * t); c.leaf(v.add(p, [0, 0, 1], 0.012), v.unit(v.add(v.mul(d, 0.75), [s * 0.12, 0, 1], 0.72)), v.unit(v.cross(d, [0, 0, 1])), L * (0.8 + 0.35 * Math.sin(t * 2.6)), quill(0.021 * (c.lod ? 1.4 : 1), 0.7), T(PART.vane, a, { sway: (x) => x * x * 0.45 }), { m: 5, curl: -0.25, cup: 0.2 }); } };
      row(fore, hand, 9, 0.19, 0.02, 0.98); row(arm, fore, 7, 0.14, 0.3, 0.95);
      c.tube([on(J, fore, hand, 0.8), on(J, fore, hand, 0.9)], [0.027, 0.026], T(PART.metal, fore, { who: 16 | 128 }), { n: 10 });
    });
    // A ruff, and a tail to steer with.
    const N = J[3]!; for (let k = 0; k < 2; k++) for (let i = 0; i < c.few(15, 8); i++) { const a = (i / c.few(15, 8)) * Math.PI * 2 + k * 0.2, x = Math.sin(a), z = Math.cos(a); c.leaf([N[0] + x * 0.036, N[1] + 0.035 - k * 0.022, N[2] - 0.004 + z * 0.036], [x, -0.75 - k * 0.5, z], [x * 0.7, 0.7, z * 0.7], 0.1 + k * 0.03, quill(0.025, 0.6), T(k ? PART.vane : PART.second, 2, { sway: 0.08 }), { m: 3, n: 1, curl: -0.25, cup: 0.3 }); }
    for (let i = -2; i <= 2; i++) c.leaf(q(0, i * 0.022, 0.96, 0.115), [i * 0.17, -0.95, 0.42], [0, 0.35, 0.9], 0.46 - Math.abs(i) * 0.05, quill(0.034, 0.8), T(PART.vane, 0, { sway: (t) => t * 0.35 }), { m: 6, curl: 0.4, cup: -0.15 });
    // A sash of banner cloth, tails and all, or a harness for the ropes.
    const band = (y0: number, x0: number, y1: number, x1: number, z: number, who: number, w: number, part: number) => { const m = 8, rows: V3[][] = [[], []]; for (let i = 0; i <= m; i++) { const t = i / m, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, zz = z * Math.sqrt(Math.max(0.06, 1 - (x / 0.19) ** 2)) - (z < 0 ? 0.006 : -0.004); rows[0]!.push(q(2, x - w * 0.7, y + w, zz)); rows[1]!.push(q(2, x + w * 0.7, y - w, zz)); } c.sheet(rows, T(part, [[2, 0.6], [1, 0.4]], { who })); };
    band(1.41, -0.12, 1.04, 0.14, -0.142, 32 | 64, 0.036, PART.sash); band(1.41, 0.12, 1.04, -0.14, -0.142, 16, 0.016, PART.dark); band(1.41, -0.12, 1.04, 0.14, -0.142, 16, 0.016, PART.dark); c.ball(q(2, 0, 1.23, -0.147), [0.026, 0.026, 0.009], T(PART.metal, 2, { who: 16 }), { n: 12 });
  },
  tessar(c, J, q, short) {
    feet(c, J, 'claw', 1.1); if (short) legs(c, J, [0.085, 0.056, 0.06, 0.042]);
    // The tail: three bones of its own, so that it can follow a moment late.
    const P = tail(J, q), R = [0.072, 0.056, 0.04, 0.026, 0.0035], hold = (i: number): Hold => (i < 0.5 ? [[0, 1]] : i < 1.5 ? [[EXTRA[0], 1.5 - i], [EXTRA[1], i - 0.5]] : i < 2.5 ? [[EXTRA[1], 2.5 - i], [EXTRA[2], i - 1.5]] : [[EXTRA[2], 1]]), near = (_x: number, y: number, z: number): Hold => { let best = 9, at = 0; for (let i = 0; i + 1 < P.length; i++) { const d = v.sub(P[i + 1]!, P[i]!), t = Math.min(1, Math.max(0, v.dot(v.sub([0, y, z], P[i]!), d) / v.dot(d, d))), l = v.len(v.sub([0, y, z], v.mix(P[i]!, P[i + 1]!, t))); if (l < best) { best = l; at = i + t; } } return at < 0.35 ? [[0, 1]] : hold(at + 0.2); };
    c.tube(P, R, T(PART.hide, near), { n: 10, smooth: 5 });
    if (c.lod < 2) for (let i = 0; i < c.few(13, 6); i++) { const t = i / 13, k = t * 4, j = Math.floor(k), p = v.mix(P[j]!, P[j + 1]!, k - j), d = v.unit(v.sub(P[j + 1]!, P[j]!)), up = v.unit(v.cross(d, [1, 0, 0])), r = (R[j]! + (R[j + 1]! - R[j]!) * (k - j)); c.leaf(v.add(p, up, r * 0.8), v.add(up, d, 0.9), [1, 0, 0], 0.05 - t * 0.025, (x) => 0.016 * (1 - x), T(PART.horn, near), { m: 1, n: 1 }); }
    // Shade for the shoulders, a wide collar of tiles and gilt, or a satchel of samples.
    const y = J[3]![1], z = J[3]![2]; mantle(c, [[y + 0.012, 0.085, 0.082, z], [y - 0.02, 0.16, 0.135, z + 0.004], [y - 0.07, 0.25, 0.168, z + 0.006], [y - 0.22, 0.325, 0.195, z + 0.01]], 0.55, T(PART.sash, shawl(J), { who: 16 | 128 }), 0.02);
    const M = mantle(c, [[y + 0.004, 0.088, 0.085, z - 0.002], [y - 0.024, 0.138, 0.125, z], [y - 0.062, 0.176, 0.15, z - 0.002]], 0, T(PART.metal, shawl(J), { who: 32 })); if (!c.lod) for (let i = 0; i < M[1]!.length; i += 2) c.ball(v.mix(M[1]![i]!, M[2]![i]!, 0.45), [0.0105, 0.0105, 0.0105], T(PART.sash, 2, { who: 32 }), { n: 6 });
    c.box(q(0, -0.2, 0.93, 0.0), [0.035, 0.075, 0.075], T(PART.dark, 0, { who: 64 }), { bevel: 0.012 });
  },
  nuumi(c, J, q) {
    // A little cape with a high soft collar, and lamps no brighter than they need to be.
    const y = J[3]![1], z = J[3]![2]; mantle(c, [[y + 0.075, 0.115, 0.108, z + 0.018], [y + 0.03, 0.09, 0.09, z + 0.006], [y - 0.02, 0.13, 0.115, z + 0.002], [y - 0.09, 0.215, 0.15, z + 0.004], [y - 0.25, 0.275, 0.18, z + 0.008]], 0.42, T(PART.sash, shawl(J), { who: 16 | 64 | 128 }), 0.03);
    c.both((s) => { c.ball(v.add(J[3]!, [s * 0.048, -0.045, -0.105]), [0.013, 0.013, 0.013], T(PART.glow, 2, { who: 16 | 64 }), { n: 10 }); const [, , fore, hand] = side(s); for (let i = 0; i < 3; i++) c.tube([on(J, fore, hand, 0.62 + i * 0.12), on(J, fore, hand, 0.645 + i * 0.12)], [0.031, 0.031], T(PART.glow, fore, { who: 32 }), { n: 9 }); });
    // Mushrooms, for the pot or for company, on the shoulder of those who garden.
    for (const [x, h, r, a] of [[0.15, 0.06, 0.034, 0.1], [0.185, 0.045, 0.026, 0.4], [0.12, 0.035, 0.02, -0.2]] as const) { const p = q(5, x, 1.43 - a * 0.05, 0.0 + a * 0.09); c.tube([p, v.add(p, [a * 0.02, h, 0])], [0.0065, 0.005], T(PART.second, 5, { who: 128 }), { n: 6 }); c.ball(v.add(p, [a * 0.02, h, 0]), [r, r * 0.65, r], T(PART.glow, 5, { who: 128 }), { n: 12, cap: 0.55 }); }
  },
  thessil(c, J, q, short) {
    feet(c, J, 'root', 1.15); if (short) legs(c, J, [0.075, 0.05, 0.052, 0.042]);
    c.both((s) => {
      const [cla, arm, fore, hand] = side(s), out: V3 = [s * 0.72, 0.68, 0], d = v.unit(v.sub(J[fore]!, J[arm]!));
      // Bark in plates down the arms, one lapping the next, and something growing on the shoulder.
      for (let i = 0; i < 4; i++) c.leaf(v.add(v.add(J[arm]!, d, -0.045 + i * 0.058), out, 0.052 - i * 0.003), v.add(d, out, 0.16), out, 0.105, (t) => 0.05 * Math.sqrt(Math.max(0, 1 - t ** 3)) * (0.8 + 0.2 * t), T(PART.horn, arm), { m: 3, n: 2, cup: -0.75, curl: 0.12 });
      const e = v.unit(v.sub(J[hand]!, J[fore]!)); for (let i = 0; i < 2; i++) c.leaf(v.add(v.add(on(J, fore, hand, 0.08 + i * 0.36), [0, 0, 1], 0.034), e, 0), v.add(e, [0, 0, 1], 0.05), [0, 0, 1], 0.12, (t) => 0.032 * Math.sqrt(Math.max(0, 1 - t ** 3)), T(PART.horn, fore), { m: 3, n: 2, cup: -0.8 });
      for (let i = 0; i < c.few(12, 5); i++) { const a = i * 2.4, p = q(cla, s * (0.13 + 0.022 * Math.sin(a) + (i % 3) * 0.018), 1.435 - (i % 3) * 0.012, 0.012 + Math.cos(a) * 0.035); c.leaf(p, [Math.sin(a) + s * 0.35, 0.75, Math.cos(a)], [-Math.sin(a), 0.7, -Math.cos(a)], (0.062 + (i % 4) * 0.012) * (c.lod ? 1.3 : 1), (t) => (c.lod ? 0.024 : 0.017) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), T(PART.second, cla, { who: s > 0 ? 16 | 64 : 64 | 128, sway: (t) => 0.4 * t }), { m: 3, n: 1, curl: -0.9 }); }
    });
    // A vine across the chest, in flower or not; or a gourd at the hip.
    const pts = Array.from({ length: 9 }, (_, i): V3 => { const t = i / 8, x = -0.135 + t * 0.28; return q(2, x, 1.42 - t * 0.4 + 0.012 * Math.sin(i * 2.3), -0.145 * Math.sqrt(Math.max(0.12, 1 - (x / 0.18) ** 2)) - 0.006); }); c.tube(pts, Array(9).fill(0.0075), T(PART.hide, [[2, 0.6], [1, 0.4]], { who: 32 }), { n: 6, smooth: 2 });
    for (let i = 0; i < 9; i++) { const p = pts[i]!, a = i * 2.1; c.leaf(p, [Math.sin(a), Math.cos(a), -0.45], [0, 0.3, -1], 0.055, (t) => 0.016 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), T(i % 4 === 1 ? PART.glow : PART.second, [[2, 0.6], [1, 0.4]], { who: 32, sway: 0.1 }), { m: 2, n: 1, curl: -0.4 }); }
    c.ball(q(0, 0.2, 0.92, -0.02), [0.05, 0.062, 0.05], T(PART.sash, 0, { who: 128 }), { n: 12 }).ball(q(0, 0.2, 1.0, -0.02), [0.026, 0.03, 0.026], T(PART.sash, 0, { who: 128 }), { n: 10 });
  },
  kyth(c, J, q, short) {
    feet(c, J, 'split', 1.1); if (short) legs(c, J, [0.068, 0.036, 0.046, 0.028]);
    if (short) c.both((s) => { const [, , , , , th, sh] = side(s); c.ball(v.add(J[sh]!, [0, 0.005, -0.008]), [0.045, 0.055, 0.045], T(PART.horn, [[th, 0.5], [sh, 0.5]]), { n: 10 }); });
    // A yoke of shell, and wing cases that have not opened in a thousand generations.
    const y = J[3]![1], z = J[3]![2]; mantle(c, [[y + 0.03, 0.062, 0.062, z + 0.012], [y + 0.034, 0.1, 0.1, z + 0.018], [y - 0.008, 0.185, 0.152, z + 0.016], [y - 0.075, 0.228, 0.165, z + 0.012], [y - 0.13, 0.226, 0.158, z + 0.01]], 0.5, T(PART.horn, shawl(J)));
    c.both((s) => {
      const m = c.few(12, 5), n = 5, rows: V3[][] = []; for (let j = 0; j <= m; j++) { const t = j / m, w = 0.155 * (0.62 + 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.72 + 0.16))) * Math.sqrt(Math.max(0, 1 - t ** 5)), row: V3[] = []; for (let i = 0; i <= n; i++) { const u = i / n, b = q(1, s * (0.006 + w * u), 0, 0); row.push([b[0], y - 0.06 - t * 0.66, z + 0.125 + 0.052 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) * (1 - u * u * 0.9) - u * u * 0.075 + t * 0.035]); } rows.push(row); }
      c.sheet(rows, T(PART.horn, [[2, 0.75], [1, 0.25]], { who: 0 }));
      const [, arm, fore, hand, fing] = side(s), G = T(PART.horn, arm), d = v.unit(v.sub(J[hand]!, J[fore]!));
      c.ball(v.add(J[arm]!, [s * 0.02, 0.012, 0]), [0.066, 0.062, 0.066], G, { n: 12 }); c.tube([on(J, fore, hand, 0.06), on(J, fore, hand, 0.2), on(J, fore, hand, 0.8), on(J, fore, hand, 0.92)], [0.026, 0.045, 0.036, 0.024], T(PART.horn, fore), { n: 10, smooth: 2 });
      // Two fingers and a thumb will do, if there are four hands of them.
      const h = J[hand]!, x = v.unit(v.cross(d, [0, 0, 1])); c.tube([v.add(h, d, -0.02), v.add(h, d, 0.03), v.add(h, d, 0.07)], [0.02, 0.026, 0.02], T(PART.hide, hand), { n: 8, smooth: 2 });
      for (const k of [-1, 1, 0]) { const r = v.add(v.add(h, d, 0.06), [0, 0, 1], k * 0.015), b = v.add(v.add(r, d, 0.052), k ? [0, 0, k] : x, k ? 0.01 : s * 0.03), e = v.add(b, d, k ? 0.055 : 0.035); c.tube([r, b, e], [0.0115, 0.0095, 0.002], T(PART.horn, k ? fing : hand), { n: 6, smooth: 2 }); }
      // The other pair, kept folded in front unless there is work.
      const L = lower(J, q, s), E = s > 0 ? [EXTRA[0], EXTRA[1]] as const : [EXTRA[2], EXTRA[3]] as const; c.ball(L[0], [0.042, 0.04, 0.042], T(PART.horn, 2), { n: 10 }); c.tube([L[0], v.mix(L[0], L[1], 0.5), L[1]], [0.027, 0.03, 0.022], T(PART.hide, E[0]), { n: 9 });
      c.ball(L[1], [0.028, 0.028, 0.028], T(PART.horn, E[0]), { n: 9 }); c.tube([L[1], v.mix(L[1], L[2], 0.35), L[2]], [0.02, 0.031, 0.015], T(PART.horn, E[1]), { n: 9, smooth: 2 }); const g = v.unit(v.sub(L[2], L[1]));
      for (const k of [-1, 0, 1]) c.tube([L[2], v.add(v.add(L[2], g, 0.045), [0, k ? k * 0.8 : 0.2, k ? 0 : -1], 0.014), v.add(v.add(L[2], g, 0.088), [0, k, 0], 0.006)], [0.011, 0.0085, 0.0016], T(PART.hide, E[1]), { n: 6, smooth: 2 });
    });
    for (let i = 0; i < 3; i++) c.box(q(0, (i - 1) * 0.085, 0.955, -0.135 + Math.abs(i - 1) * 0.02), [0.034, 0.034, 0.012], T(PART.metal, 0, { who: 16 | 64 }), { bevel: 0.01 });
    c.box(q(2, 0.075, 1.3, -0.145), [0.026, 0.026, 0.008], T(PART.glow, 2, { who: 32 }), { rot: [0, 0, 0.52], bevel: 0.007 });
  },
  unowned(c, J, q) { machine(c, J, q, true); },
};
/** Where a tail goes when it is not going anywhere. */
export const tail = (J: readonly V3[], q: Place): V3[] => { const r = q(0, 0, 0.965, 0.085), l = r[1]; return [r, [0, l - 0.1, r[2] + 0.13], [0, l - 0.33, r[2] + 0.27], [0, l - 0.62, r[2] + 0.44], [0, Math.max(0.06, l - 0.76), r[2] + 0.8]]; void J; };
/** Shoulder, elbow and wrist of a lower arm, folded. */
export const lower = (_J: readonly V3[], q: Place, s: 1 | -1): [V3, V3, V3] => { const a = q(2, s * 0.145, 1.17, -0.025); return [a, v.add(a, [s * 0.085, -0.165, -0.03]), v.add(a, [s * -0.045, -0.1, -0.235])]; };

/** Limbs from a catalogue. `whole` leaves nothing to be covered by clothes. */
function machine(c: Clay, J: readonly V3[], q: Place, whole: boolean) {
  const P = (b: number, o: Partial<Touch> = {}) => T(PART.panel, b, o), D = (b: number, o: Partial<Touch> = {}) => T(PART.dark, b, o), M = (b: number, o: Partial<Touch> = {}) => T(PART.metal, b, o);
  c.both((s) => {
    const [, arm, fore, hand, fing, thigh, shin, foot, toe] = side(s), d = v.unit(v.sub(J[hand]!, J[fore]!)), tilt = s * Math.atan2(Math.abs(d[0]), Math.abs(d[1])), x: V3 = [0, 0, 1], w = v.unit(v.cross(d, x));
    if (whole) {
      c.ball(J[arm]!, [0.07, 0.07, 0.07], P(arm), { n: 14 }); c.tube([J[arm]!, J[fore]!], [0.026, 0.026], M(arm), { n: 8 }); c.tube([on(J, arm, fore, 0.3), on(J, arm, fore, 0.36), on(J, arm, fore, 0.8), on(J, arm, fore, 0.86)], [0.034, 0.046, 0.042, 0.032], P(arm), { n: 12 });
      c.tube([v.add(J[thigh]!, [s * -0.02, 0.02, 0]), on(J, thigh, shin, 0.99)], [0.034, 0.03], M(thigh), { n: 8 }); c.tube([on(J, thigh, shin, 0.08), on(J, thigh, shin, 0.14), on(J, thigh, shin, 0.75), on(J, thigh, shin, 0.82)], [0.055, 0.078, 0.06, 0.046], P(thigh), { n: 14 });
      c.tube([v.add(J[shin]!, [-0.05, 0, 0]), v.add(J[shin]!, [0.05, 0, 0])], [0.047, 0.047], D(shin), { n: 14 }); c.tube([J[shin]!, J[foot]!], [0.027, 0.024], M(shin), { n: 8 }); c.tube([on(J, shin, foot, 0.14), on(J, shin, foot, 0.22), on(J, shin, foot, 0.7), on(J, shin, foot, 0.86)], [0.044, 0.062, 0.05, 0.057], P(shin), { n: 14 });
      c.box(v.add(on(J, shin, foot, 0.42), [0, 0, -0.05]), [0.03, 0.09, 0.02], T(PART.sash, shin, { who: 32 | 128 }), { bevel: 0.008 });
    }
    c.tube([v.add(J[fore]!, w, -0.036), v.add(J[fore]!, w, 0.036)], [0.037, 0.037], D(fore), { n: 12 }); c.tube([J[fore]!, J[hand]!], [0.02, 0.018], M(fore), { n: 8 });
    c.tube([on(J, fore, hand, 0.16), on(J, fore, hand, 0.24), on(J, fore, hand, 0.8), on(J, fore, hand, 0.9)], [[0.03, 0.03], [0.045, 0.045], [0.052, 0.046], [0.036, 0.034]], P(fore), { n: 12 }); c.tube([on(J, fore, hand, 0.66), on(J, fore, hand, 0.73)], [0.0525, 0.0525], T(PART.sash, fore), { n: 12 });
    // Three fingers, two joints each: enough to shake hands with.
    const h = J[hand]!; c.box(v.add(h, d, 0.045), [0.022, 0.04, 0.036], D(hand), { rot: [0, 0, tilt], bevel: 0.007 }); for (const k of [-1, 0, 1]) { const r = v.add(v.add(h, d, 0.085), x, k * 0.024), m = v.add(r, d, 0.042); c.tube([r, m], [0.0095, 0.009], P(fing), { n: 7 }); c.ball(m, [0.0105, 0.0105, 0.0105], D(fing), { n: 7 }); c.tube([m, v.add(v.add(m, d, 0.038), w, s * -0.006)], [0.0085, 0.006], P(fing), { n: 7 }); }
    { const r = v.add(v.add(h, d, 0.03), x, -0.034), m = v.add(v.add(r, d, 0.028), x, -0.022); c.tube([r, m, v.add(m, d, 0.034)], [0.0095, 0.009, 0.006], P(hand), { n: 7 }); }
    const A = J[foot]!, B = J[toe]!, f = v.unit([B[0] - A[0], 0, B[2] - A[2]]), ry = Math.atan2(-f[0], -f[2]); c.ball(A, [0.04, 0.04, 0.04], D(foot), { n: 10 }); c.box([A[0] + f[0] * 0.045, 0.036, A[2] + f[2] * 0.045], [0.05, 0.034, 0.1], P(foot), { rot: [0, ry, 0], bevel: 0.014, taper: 0.22 }); c.box([B[0] + f[0] * 0.035, 0.026, B[2] + f[2] * 0.035], [0.051, 0.024, 0.036], D(toe), { rot: [0, ry, 0], bevel: 0.01 });
  });
  if (!whole) return;
  // Trunk: a chest like a cabinet, a waist of bellows, a hip block. What is on the front of the cabinet is their own affair.
  const ch = q(2, 0, 1.31, -0.012); c.box(ch, [0.152, 0.125, 0.098], P(2), { bevel: 0.03 }).box(v.add(ch, [0, 0.118, 0]), [0.105, 0.022, 0.072], D(2), { bevel: 0.01 });
  for (let i = 0; i < 4; i++) { const p = v.mix(q(0, 0, 1.0, 0.0), v.add(ch, [0, -0.118, 0]), (i + 0.5) / 4); c.tube([v.add(p, [0, -0.02, 0]), p, v.add(p, [0, 0.02, 0])], [0.074, 0.085, 0.074], D(i < 2 ? 0 : 1), { n: 14 }); }
  c.box(q(0, 0, 0.95, 0.0), [0.118, 0.058, 0.082], P(0), { bevel: 0.02 });
  c.box(v.add(ch, [0, 0.03, -0.096]), [0.1, 0.05, 0.007], D(2, { who: 16 | 32 }), { bevel: 0.004 }); for (let i = 0; i < 5; i++) c.box(v.add(ch, [-0.066 + i * 0.033, 0.03 + ((i * 7) % 3) * 0.007 - 0.007, -0.104]), [0.0105, 0.012 + ((i * 5) % 4) * 0.006, 0.002], T(PART.glow, 2, { who: 16 }), { bevel: 0 });
  c.eye(v.add(ch, [0, 0.03, -0.092]), 0.03, [0, 0, -1], 2, { who: 32, flat: 0.4 }); c.box(v.add(ch, [0, -0.01, -0.095]), [0.022, 0.118, 0.006], T(PART.sash, 2, { who: 64 }), { bevel: 0.003 }); c.box(v.add(ch, [0.075, 0.055, -0.097]), [0.026, 0.016, 0.004], T(PART.glow, 2, { who: 64 }), { bevel: 0.002 });
  c.sheet([-1, 0, 1].map((k) => k).length ? [[-0.13, -0.05, 0.05, 0.13].map((a) => v.add(ch, [a, -0.03, -0.106 + Math.abs(a) * 0.12])), [-0.14, -0.05, 0.05, 0.14].map((a) => v.add(ch, [a, -0.2, -0.112 + Math.abs(a) * 0.14])), [-0.165, -0.06, 0.06, 0.165].map((a) => v.add(ch, [a, -0.5, -0.14 + Math.abs(a) * 0.12]))] : [], T(PART.sash, (_x, y) => (y > J[1]![1] ? [[2, 1]] : [[0, 1]]), { who: 128 }));
  // A pack of what keeps them going.
  c.box(v.add(ch, [0, 0.0, 0.128]), [0.1, 0.1, 0.034], D(2), { bevel: 0.012 }); c.both((s) => c.tube([v.add(ch, [s * 0.05, -0.07, 0.165]), v.add(ch, [s * 0.05, 0.1, 0.165])], [0.03, 0.03], T(s > 0 ? PART.panel : PART.metal, 2), { n: 12 }));
}

const slim: Build = { hips: [0.9, 1, 0.92], spine: [0.86, 1.06, 0.92], chest: [0.88, 1.03, 0.92], neck: [0.95, 1.3, 0.95], arm: [1.06, 0.86], fore: [1.12, 0.88], hand: [1.22, 0.95], fing: [1.5, 0.85], thigh: [1.05, 0.88], shin: [1.08, 0.86], foot: [1, 1, 1] };
const heavy: Build = { hips: [1.5, 0.96, 1.4], spine: [1.6, 0.92, 1.5], chest: [1.62, 1.0, 1.5], neck: [1.5, 0.5, 1.5], cla: [1.6, 1, 1.4], arm: [1.02, 1.75], fore: [1.2, 1.95], hand: [1.35, 1.75], fing: [1.1, 1.85], thigh: [0.72, 1.62], shin: [0.72, 1.7], foot: [1.5, 1.15, 1.25] };
const reed: Build = { hips: [0.72, 1, 0.82], spine: [0.68, 1.02, 0.82], chest: [0.74, 1.0, 0.94], neck: [0.85, 2.0, 0.85], cla: [0.76, 1, 0.9], arm: [1.12, 0.68], fore: [1.3, 0.68], hand: [1.1, 0.8], fing: [1.25, 0.8], thigh: [1.08, 0.72], shin: [1.38, 0.62], foot: [0.9, 1.1, 1] };
const broad: Build = { hips: [1.0, 1, 1.02], spine: [1.0, 1.04, 1.04], chest: [1.1, 1.05, 1.1], neck: [1.2, 1.35, 1.2], cla: [1.12, 1, 1.1], arm: [1.04, 1.08], fore: [1.06, 1.1], hand: [1.05, 1.1], thigh: [0.92, 1.05], shin: [0.94, 1], foot: [1, 1, 1] };
const small: Build = { hips: [0.92, 0.92, 0.95], spine: [0.86, 0.9, 0.92], chest: [0.84, 0.9, 0.88], neck: [0.78, 0.9, 0.78], cla: [0.84, 1, 0.9], arm: [0.94, 0.8], fore: [0.98, 0.82], hand: [1.05, 0.88], thigh: [0.84, 0.9], shin: [0.84, 0.9], foot: [0.9, 0.95, 0.88] };
const trunk: Build = { hips: [0.95, 1, 0.98], spine: [0.9, 1.1, 0.96], chest: [1.04, 1.06, 1.0], neck: [1.05, 1.5, 1.05], cla: [1.1, 1, 1], arm: [1.16, 0.92], fore: [1.32, 0.95], hand: [1.3, 0.9], fing: [1.65, 0.78], thigh: [1.06, 0.92], shin: [1.1, 0.95], foot: [1, 1.05, 1] };
const shell: Build = { hips: [0.9, 0.95, 0.95], spine: [0.78, 1.0, 0.82], chest: [1.02, 1.0, 1.08], neck: [0.85, 1.15, 0.85], cla: [1.08, 1, 1.05], arm: [1.06, 0.74], fore: [1.14, 0.78], hand: [1, 0.9], thigh: [1.02, 0.86], shin: [1.1, 0.74], foot: [0.95, 1, 1] };
const hide = bare(...HEADED), /** Skin nobody sees under long sleeves, which would show through them now that both have been pulled about. */ sleeved: Snip = (p, b, x, y, z) => hide(p, b, x, y, z) || (p === 0 && ([1, 5, 6, 10, 11].includes(b) || (b === 2 && Math.abs(x) > 0.085)));
export const BODIES: Record<PeopleId, readonly [Body, Body]> = {
  veshi: [{ from: 'f-flapper', build: slim, snip: hide, head: 1.04, neck: [0.066, 0.05], add: ADD.veshi }, { from: 'm-tee', build: { ...slim, chest: [0.86, 1.03, 0.9] }, snip: hide, open: true, head: 1.06, neck: [0.07, 0.054], add: ADD.veshi }],
  korrum: [{ from: 'm-work', build: heavy, snip: hide, head: 1.32, neck: [0.15, 0.12], add: ADD.korrum }, { from: 'm-robe', build: heavy, snip: sleeved, short: [0.85, 0.72], head: 1.3, neck: [0.15, 0.12], add: ADD.korrum }],
  ithiri: [{ from: 'f-flapper', build: reed, snip: hide, head: 1.06, neck: [0.042, 0.033], add: ADD.ithiri }, { from: 'm-vest', build: reed, snip: sleeved, head: 1.08, neck: [0.045, 0.034], add: ADD.ithiri }],
  tessar: [{ from: 'm-robe', build: broad, snip: sleeved, head: 1.14, neck: [0.082, 0.06], add: ADD.tessar }, { from: 'f-robe', build: { ...broad, chest: [1.02, 1.05, 1.04] }, snip: sleeved, short: [0.85, 0.55], head: 1.12, neck: [0.076, 0.056], add: ADD.tessar }],
  nuumi: [{ from: 'f-robe', build: small, snip: (p, b) => p === 0 && HEADED.includes(b), head: 1.26, neck: [0.046, 0.037], add: ADD.nuumi }, { from: 'm-stripes', build: small, snip: (p, b) => p === 0 && HEADED.includes(b), head: 1.28, neck: [0.048, 0.038], add: ADD.nuumi }],
  thessil: [{ from: 'f-tall', build: trunk, snip: hide, head: 1.12, neck: [0.066, 0.05], add: ADD.thessil }, { from: 'm-robe', build: trunk, snip: sleeved, short: [0.85, 0.42], head: 1.08, neck: [0.066, 0.05], add: ADD.thessil }],
  kyth: [{ from: 'm-work', build: shell, snip: bare(...HEADED, 8, 9, 13, 14), head: 1.12, neck: [0.05, 0.036], add: ADD.kyth }, { from: 'f-flapper', build: shell, snip: bare(...HEADED, 8, 9, 13, 14), short: [0.85, 0.36], head: 1.12, neck: [0.05, 0.036], add: ADD.kyth }],
  unowned: [{ from: 'm-tee', build: {}, snip: () => true, head: 1.05, neck: [0.032, 0.026], add: ADD.unowned }, { from: 'm-jacket', build: { arm: [1, 0.95], fore: [1, 0.95] }, snip: (p) => p === 0 || p === 4, head: 1.05, neck: [0.032, 0.026], add: (c, J, q) => machine(c, J, q, false) }],
};
