import { TAU, clamp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { Tint, bond, type Flesh, type Mould, type P3 } from './swarm-sculpt';

/** Everything the flock knows how to be. Forward (or towards whoever is looking) is +Z and up is +Y; one unit is about a kilometre by the time it is flown at. */
export type FigureId = 'hand' | 'bird' | 'horse' | 'city' | 'people' | 'map' | 'dragon' | 'face' | 'door' | 'wings';
/** Name, the one it hangs from (-1 for none), and where it turns. */
export type Joint = readonly [string, number, number, number, number];
export interface Figure { joints: readonly Joint[]; mould(): Mould }

interface Ways { tint?: number; flat?: P3; k?: number; dense?: number; cut?: boolean; alone?: boolean; only?(p: P3): boolean; hue?(p: P3): number }
class Clay {
  readonly flesh: Flesh[] = [];
  /** A limb from here to there. */
  rod(bone: number, a: P3, b: P3, r: number, s = r, w: Ways = {}) { this.flesh.push({ a, b, r, s, bone, tint: Tint.gold, k: 1, dense: 1, ...w }); return this; }
  ball(bone: number, a: P3, r: number, w: Ways = {}) { return this.rod(bone, a, [a[0], a[1] + 1e-3, a[2]], r, r, w); }
  slab(bone: number, a: P3, b: P3, r = 0.02, w: Ways = {}) { return this.rod(bone, a, b, r, r, { slab: true, ...w } as Ways); }
  /** Through several places, getting thinner. */
  line(bones: readonly number[], pts: readonly P3[], rs: readonly number[], w: Ways = {}) { for (let i = 0; i + 1 < pts.length; i++) this.rod(bones[Math.min(i, bones.length - 1)]!, pts[i]!, pts[i + 1]!, rs[i]!, rs[i + 1]!, w); return this; }
}
const UP: P3 = [0, 1, 0], SIDE: P3 = [1, 0, 0], FRONT: P3 = [0, 0, 1], TWO = [-1, 1] as const;

// ------------------------------------------------------------ a hand: hers

const FX = [-1.24, -0.42, 0.4, 1.18], FY = [4.3, 4.6, 4.5, 4.05], FL = [3.1, 3.55, 3.25, 2.5], SPLAY = [-0.17, -0.05, 0.07, 0.2];
/** The three joints of a finger, and its tip. */
const finger = (i: number): P3[] => [0, 0.44, 0.75, 1].map((t) => [FX[i]! + Math.sin(SPLAY[i]!) * FL[i]! * t, FY[i]! + Math.cos(SPLAY[i]!) * FL[i]! * t, 0.02 + 0.12 * Math.sin(t * 3)]);
const THUMB: P3[] = [[-0.85, 2.1, 0.25], [-1.95, 3.0, 0.62], [-2.75, 3.95, 0.8], [-3.15, 4.8, 0.82]];
const hand: Figure = {
  joints: [['wrist', -1, 0, 0.6, 0], ...[0, 1, 2, 3].flatMap((i): Joint[] => { const p = finger(i), o = 1 + i * 3; return [[`f${i}a`, 0, ...p[0]!], [`f${i}b`, o, ...p[1]!], [`f${i}c`, o + 1, ...p[2]!]]; }), ['ta', 0, ...THUMB[0]!], ['tb', 13, ...THUMB[1]!], ['tc', 14, ...THUMB[2]!]],
  mould() {
    const m = new Clay(), F: Ways = { flat: FRONT, k: 0.72 }; m.rod(0, [0, -1.3, 0], [0, 1.4, 0], 0.98, 0.9, F).rod(0, [0, -2.3, 0], [0, -1.1, 0], 1.5, 1.35, { flat: FRONT, k: 0.8, alone: true, tint: Tint.silver, dense: 1.3 });
    for (let i = 0; i < 4; i++) { m.rod(0, [FX[i]! * 0.5, 1.6, 0], [FX[i]!, FY[i]!, 0], 0.66, 0.46, F); const p = finger(i), r = [0.41, 0.375, 0.335, 0.26].map((q) => q * (i === 3 ? 0.86 : 1)); m.line([1 + i * 3, 2 + i * 3, 3 + i * 3], p, r); for (const j of [1, 2]) m.ball(j + i * 3 + 1, p[j]!, r[j]! * 1.08); m.ball(3 + i * 3, [p[3]![0], p[3]![1] - 0.12, p[3]![2] - 0.17], 0.17, { tint: Tint.silver, flat: FRONT, k: 0.6, dense: 2 }); }
    m.ball(0, [-0.95, 2.35, 0.32], 0.78, { flat: FRONT, k: 0.85 }).ball(0, [0.92, 2.3, 0.22], 0.72, { flat: FRONT, k: 0.8 }).line([13, 14, 15], THUMB, [0.6, 0.48, 0.42, 0.3]);
    // The lines in the palm of it.
    for (const [a, b] of [[[-1.35, 3.55, 0.62], [0.2, 3.35, 0.6]], [[0.2, 3.35, 0.6], [1.45, 3.75, 0.6]], [[-1.2, 3.2, 0.72], [-0.1, 2.5, 0.74]], [[-0.1, 2.5, 0.74], [0.05, 1.6, 0.68]]] as [P3, P3][]) m.rod(0, a, b, 0.09, 0.09, { cut: true });
    return { flesh: m.flesh, melt: 0.13 };
  },
};

// ------------------------------------------------------------ a bird: the first thing she made

const wing = (m: Clay, s: number, o: number) => {
  const A: P3[] = [[s * 0.45, 0.28, 0.9], [s * 2.5, 0.5, 1.45], [s * 4.5, 0.42, 0.75], [s * 6.2, 0.34, -0.6]]; m.line([o, o + 1, o + 2], A, [0.42, 0.29, 0.2, 0.06], { flat: UP, k: 0.62 });
  const q = (i: number, t: number): P3 => [lerp(A[i]![0], A[i + 1]![0], t), lerp(A[i]![1], A[i + 1]![1], t) - 0.03, lerp(A[i]![2], A[i + 1]![2], t)];
  const F: Ways = { flat: UP, k: 0.13, dense: 1.1 };
  for (let i = 0; i < 6; i++) { const p = q(0, (i + 0.4) / 6), l = 2.0 + 0.15 * i; m.rod(o, p, [p[0] + s * 0.18, p[1] - 0.16, p[2] - l], 0.17, 0.2, F); }
  for (let i = 0; i < 6; i++) { const p = q(1, (i + 0.3) / 6), a = 0.1 + i * 0.09, l = 2.65 - 0.05 * i; m.rod(o + 1, p, [p[0] + s * Math.sin(a) * l, p[1] - 0.16, p[2] - Math.cos(a) * l], 0.16, 0.17, F); }
  for (let i = 0; i < 6; i++) { const p = q(2, i / 6), a = 0.66 + i * 0.12, l = 2.6 - 0.18 * i; m.rod(o + 2, p, [p[0] + s * Math.sin(a) * l, p[1] - 0.1, p[2] - Math.cos(a) * l], 0.13, 0.09, F); }
};
const WINGS: Joint[] = [-1, 1].flatMap((s, i): Joint[] => [[`w${i}a`, 0, s * 0.45, 0.28, 0.9], [`w${i}b`, 3 + i * 3, s * 2.5, 0.5, 1.45], [`w${i}c`, 4 + i * 3, s * 4.5, 0.42, 0.75]]);
const bird: Figure = {
  joints: [['body', -1, 0, 0, 0], ['head', 0, 0, 0.2, 1.9], ['tail', 0, 0, 0, -1.4], ...WINGS],
  mould() {
    const m = new Clay(); m.rod(0, [0, 0, -1.7], [0, -0.05, 0.7], 0.3, 0.76).rod(0, [0, -0.05, 0.7], [0, 0.22, 1.9], 0.74, 0.42).ball(1, [0, 0.45, 2.4], 0.5).rod(1, [0, 0.4, 2.75], [0, 0.26, 3.5], 0.19, 0.03, { tint: Tint.ember, dense: 2.5 });
    for (const s of TWO) m.ball(1, [s * 0.34, 0.6, 2.62], 0.12, { tint: Tint.lamp, dense: 7, alone: true });
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) / 2.5; m.rod(2, [x * 0.14, 0, -1.5], [x * 1.55, 0.02, -3.9 - Math.abs(x) * 1.5], 0.16, 0.24 - 0.12 * Math.abs(x), { flat: UP, k: 0.16, dense: 1.1 }); }
    wing(m, -1, 3); wing(m, 1, 6); return { flesh: m.flesh, melt: 0.1 };
  },
};
/** Only the wings of it, for somebody else to wear. */
const wings: Figure = { joints: bird.joints, mould: () => { const m = new Clay(); wing(m, -1, 3); wing(m, 1, 6); return { flesh: m.flesh, melt: 0.1 }; } };

// ------------------------------------------------------------ a horse, and who rides it

const LEG = (s: number, hind: boolean): P3[] => (hind ? [[s * 0.52, 4.75, -1.85], [s * 0.6, 3.1, -1.45], [s * 0.56, 1.85, -2.35], [s * 0.56, 0.35, -2.15]] : [[s * 0.5, 4.5, 1.65], [s * 0.54, 3.35, 1.45], [s * 0.52, 1.9, 1.6], [s * 0.52, 0.35, 1.5]]);
const LEGS = [LEG(-1, false), LEG(1, false), LEG(-1, true), LEG(1, true)];
const horse: Figure = {
  joints: [['body', -1, 0, 5, 0], ['neck', 0, 0, 5.4, 1.9], ['head', 1, 0, 7.75, 3.45], ['tail', 0, 0, 5.4, -2.6], ['tip', 3, 0, 4.6, -3.7], ...LEGS.flatMap((p, i): Joint[] => [[`l${i}a`, 0, ...p[0]!], [`l${i}b`, 5 + i * 3, ...p[1]!], [`l${i}c`, 6 + i * 3, ...p[2]!]]), ['child', 0, 0, 6.05, 0.1], ['arms', 17, 0, 7.45, 0.2], ['hair', 17, 0, 8.3, 0.1]],
  mould() {
    const m = new Clay(); m.rod(0, [0, 5.05, -1.75], [0, 4.85, 0.1], 1.12, 0.98).rod(0, [0, 4.85, 0.1], [0, 4.95, 1.55], 0.98, 1.08).ball(0, [0, 5.1, -2.05], 1.0);
    m.rod(1, [0, 5.3, 1.75], [0, 7.6, 3.3], 0.95, 0.5, { flat: SIDE, k: 0.72 }).rod(2, [0, 7.75, 3.35], [0, 6.85, 4.55], 0.56, 0.36, { flat: SIDE, k: 0.78 }).rod(2, [0, 6.85, 4.55], [0, 6.45, 5.05], 0.34, 0.3, { flat: SIDE, k: 0.85 });
    for (const s of TWO) m.rod(2, [s * 0.22, 8.1, 3.2], [s * 0.3, 8.85, 3.15], 0.16, 0.03).ball(2, [s * 0.4, 7.6, 3.85], 0.11, { tint: Tint.lamp, dense: 6, alone: true });
    LEGS.forEach((p, i) => { const o = 5 + i * 3, h = i > 1; m.line([o, o + 1, o + 2], p, h ? [0.86, 0.46, 0.27, 0.19] : [0.66, 0.38, 0.25, 0.18]); m.rod(o + 2, [p[3]![0], 0.42, p[3]![2] + 0.04], [p[3]![0], 0.02, p[3]![2] + 0.16], 0.22, 0.31, { tint: Tint.silver, dense: 1.5 }); });
    for (let i = 0; i < 9; i++) { const t = i / 8, y = lerp(5.7, 8.15, t), z = lerp(1.1, 2.95, t); m.rod(1, [0, y, z], [i % 2 ? 0.25 : -0.2, y - 0.25, z - 1.15 + 0.3 * t], 0.24, 0.06, { flat: SIDE, k: 0.4, tint: Tint.silver, dense: 1.2 }); }
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.16; m.rod(3, [x * 0.4, 5.6, -2.75], [x, 4.9, -3.8], 0.24, 0.3, { tint: Tint.silver }).rod(4, [x, 4.9, -3.8], [x * 2.6, 3.2 + 0.3 * (i % 2), -5.0 - 0.3 * (i % 3)], 0.3, 0.06, { tint: Tint.silver }); }
    // Somebody small, holding on.
    m.rod(17, [0, 6.1, 0], [0, 7.25, 0.12], 0.42, 0.36, { tint: Tint.rose, dense: 2 }).ball(17, [0, 8.0, 0.25], 0.45, { dense: 2 }).rod(19, [0, 8.25, 0.05], [0, 8.0, -0.75], 0.3, 0.05, { tint: Tint.silver, dense: 2 });
    for (const s of TWO) m.rod(18, [s * 0.34, 7.25, 0.15], [s * 0.22, 6.75, 1.25], 0.14, 0.1, { dense: 2 }).line([17], [[s * 0.35, 6.1, 0.05], [s * 1.0, 5.6, 0.55], [s * 1.12, 4.75, 0.35]], [0.24, 0.2, 0.13], { dense: 1.5, tint: Tint.rose });
    return { flesh: m.flesh, melt: 0.2 };
  },
};

// ------------------------------------------------------------ the town they lived in

interface Tower { x: number; z: number; w: number; d: number; h: number; ring: number; top: 0 | 1 | 2 }
/** Where the little house is. */
export const HOUSE: P3 = [0.9, 0, 5.1];
export function towers(): Tower[] {
  const r = new Rng(0x70a), out: Tower[] = [{ x: 0, z: -0.2, w: 0.62, d: 0.62, h: 6.4, ring: 0, top: 2 }];
  for (let i = 0; i < 1500 && out.length < 92; i++) { const a = r.range(0, TAU), q = 0.9 + 6.1 * Math.sqrt(r.next()), x = Math.cos(a) * q, z = Math.sin(a) * q * 0.86, w = r.range(0.2, 0.46), d = r.range(0.2, 0.46); if (out.some((o) => Math.abs(o.x - x) < o.w + w + 0.24 && Math.abs(o.z - z) < o.d + d + 0.24) || (Math.abs(x - HOUSE[0]) < 1 && z > 3.6)) continue; out.push({ x, z, w, d, h: (4.9 * Math.exp(-((q / 3.4) ** 2)) + 0.55) * r.range(0.55, 1.2), ring: Math.min(7, Math.floor(q)), top: r.chance(0.2) ? 2 : r.chance(0.35) ? 1 : 0 }); }
  return out;
}
const city: Figure = {
  joints: [0, 1, 2, 3, 4, 5, 6, 7].map((i): Joint => [`r${i}`, -1, 0, 0, 0]),
  mould: () => {
    const T = towers(), sum: number[] = []; let all = 0; for (const t of T) sum.push(all += (t.w + t.d) * 4 * t.h + t.w * t.d * 4);
    const put = (o: Float32Array, x: number, y: number, z: number, ring: number, nx: number, ny: number, nz: number, tint: number) => { o[0] = x; o[1] = y; o[2] = z; o[3] = bond(ring, ring, 1); o[4] = nx; o[5] = ny; o[6] = nz; o[7] = tint; };
    return { flesh: [], melt: 0, loose: { share: 1, make(r, o) {
      const q = r.next();
      if (q < 0.1) { // Streets, going out from the middle, and round.
        const ring = r.chance(0.5), a = ring ? r.range(0, TAU) : (r.int(0, 11) / 12) * TAU + 0.13, d = ring ? r.int(1, 7) : r.range(0.8, 7.2); return put(o, Math.cos(a) * d + r.range(-0.03, 0.03), 0, Math.sin(a) * d * 0.86 + r.range(-0.03, 0.03), Math.min(7, Math.floor(d)), 0, 1, 0, r.chance(0.3) ? Tint.window : Tint.gold); }
      if (q < 0.135) { // One small house, with a garden, a pointed roof and a light on.
        const [hx, , hz] = HOUSE, s = r.next(), u = r.range(-1, 1), v = r.next(); if (s < 0.35) return put(o, hx + u * 0.42, v * 0.5, hz + 0.34, 5, 0, 0, 1, Math.abs(u) < 0.2 && v < 0.75 ? Tint.lamp : Tint.gold); if (s < 0.6) { const e = r.chance(0.5) ? 1 : -1; return put(o, hx + e * 0.42, v * 0.5, hz + u * 0.34, 5, e, 0, 0, Tint.gold); }
        if (s < 0.95) { const e = r.chance(0.5) ? 1 : -1; return put(o, hx + e * 0.52 * (1 - v), 0.45 + 0.45 * v, hz + u * 0.42, 5, e * 0.7, 0.7, 0, Tint.rose); } return put(o, hx + 0.22 + u * 0.05, 0.6 + v * 0.55, hz - 0.1, 5, 0, 0, 1, Tint.silver); }
      const w = r.next() * all; let i = 0; while (i < sum.length - 1 && sum[i]! < w) i++; const t = T[i]!, side = r.next() * ((t.w + t.d) * 4 * t.h + t.w * t.d * 4), u = r.range(-1, 1);
      if (side > (t.w + t.d) * 4 * t.h || (t.top && r.chance(0.12))) { const v = r.next(); if (t.top === 2) { const a = r.range(0, TAU), k = 1 - v; return put(o, t.x + Math.cos(a) * t.w * k * 0.9, t.h + v * t.w * 3.2, t.z + Math.sin(a) * t.d * k * 0.9, t.ring, Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95, v > 0.96 ? Tint.lamp : Tint.silver); } if (t.top === 1) { const a = r.range(0, TAU), k = Math.sqrt(1 - v * v); return put(o, t.x + Math.cos(a) * t.w * k, t.h + v * t.w, t.z + Math.sin(a) * t.d * k, t.ring, Math.cos(a) * k, v, Math.sin(a) * k, Tint.silver); } return put(o, t.x + u * t.w, t.h, t.z + r.range(-1, 1) * t.d, t.ring, 0, 1, 0, Tint.gold); }
      // Windows in rows, edges in gold.
      const face = r.next() * (t.w + t.d) < t.d, e = r.chance(0.5) ? 1 : -1, edge = r.chance(0.22), lit = !edge && r.chance(0.8), wide = face ? t.d : t.w, U = edge ? Math.sign(u) : (Math.floor(((u + 1) / 2) * wide * 17) + 0.5) / (wide * 17) * 2 - 1 + r.range(-0.06, 0.06), y = edge ? r.next() * t.h : (Math.floor(r.next() * t.h * 6.5) + 0.5) / 6.5 + r.range(-0.03, 0.03);
      if (face) put(o, t.x + e * t.w, y, t.z + clamp(U, -1, 1) * t.d, t.ring, e, 0, 0, lit ? Tint.window : Tint.gold); else put(o, t.x + clamp(U, -1, 1) * t.w, y, t.z + e * t.d, t.ring, 0, 0, e, lit ? Tint.window : Tint.gold);
    } } };
  },
};

// ------------------------------------------------------------ two people, and a very small ship

const people: Figure = {
  joints: [['dress', -1, -1.3, 0, 0], ['waist', -1, -1.3, 3.5, 0], ['head', 1, -1.25, 5.35, 0], ['ra', 1, -1.2, 4.95, 0.62], ['rb', 3, -1.12, 3.9, 0.78], ['la', 1, -1.2, 4.95, -0.62], ['lb', 5, -1.12, 3.9, -0.78], ['kl', 9, 1, 1.4, 0.22], ['kr', 9, 1, 1.4, -0.22], ['kid', -1, 1, 1.4, 0], ['khead', 9, 1, 2.75, 0], ['ka', 9, 1, 2.45, 0.42], ['kb', 9, 1, 2.45, -0.42], ['ship', -1, 5.4, 0, 0], ['fire', 13, 5.4, 0.5, 0], ['ground', -1, 0, 0, 0]],
  mould() {
    const m = new Clay(); m.rod(0, [-1.3, 0.1, 0], [-1.3, 3.5, 0], 1.45, 0.6, { dense: 0.9, only: (p) => p[1] > -0.06 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; m.rod(0, [-1.3 + Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5], [-1.3 + Math.cos(a) * 0.62, 3.2, Math.sin(a) * 0.62], 0.17, 0.05, { only: (p) => p[1] > -0.06 }); }
    m.rod(1, [-1.3, 3.45, 0], [-1.24, 4.75, 0], 0.58, 0.66, { flat: SIDE, k: 0.8 }).rod(2, [-1.24, 5.2, 0], [-1.18, 5.7, 0], 0.26, 0.24).ball(2, [-1.08, 6.2, 0], 0.62).ball(2, [-0.5, 6.12, 0], 0.13).ball(2, [-1.26, 6.36, 0], 0.62, { tint: Tint.silver }).ball(2, [-1.86, 6.62, 0], 0.38, { tint: Tint.silver, dense: 1.3 });
    for (const s of TWO) { const o = s > 0 ? 3 : 5; m.rod(o, [-1.2, 4.95, s * 0.62], [-1.12, 3.9, s * 0.78], 0.27, 0.21).rod(o + 1, [-1.12, 3.9, s * 0.78], [-0.9, 2.95, s * 0.76], 0.21, 0.15).ball(o + 1, [-0.86, 2.75, s * 0.76], 0.2); m.rod(s > 0 ? 7 : 8, [1, 1.35, s * 0.22], [1, 0.15, s * 0.24], 0.23, 0.17, { dense: 1.5 }).rod(s > 0 ? 7 : 8, [1, 0.12, s * 0.24], [0.76, 0.1, s * 0.24], 0.16, 0.13, { dense: 1.5 }); m.rod(s > 0 ? 11 : 12, [1, 2.45, s * 0.42], [0.9, 1.45, s * 0.56], 0.17, 0.11, { dense: 1.8 }); }
    m.rod(9, [1, 1.35, 0], [1, 2.45, 0], 0.56, 0.38, { tint: Tint.rose, dense: 1.6 }).ball(10, [0.94, 3.3, 0], 0.54, { dense: 1.6 }).ball(10, [0.44, 3.24, 0], 0.1).ball(10, [1.12, 3.46, 0], 0.52, { tint: Tint.silver, dense: 1.6 }).rod(10, [1.5, 3.6, 0], [2.0, 3.25, 0], 0.22, 0.05, { tint: Tint.silver, dense: 1.6 });
    m.rod(13, [5.4, 0.9, 0], [5.4, 2.7, 0], 0.68, 0.62, { tint: Tint.silver, dense: 1.5 }).rod(13, [5.4, 2.7, 0], [5.4, 4.2, 0], 0.62, 0.05, { tint: Tint.ember, dense: 1.5 }).ball(13, [5.4, 2.5, 0.52], 0.26, { tint: Tint.lamp, dense: 4, alone: true }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); m.rod(13, [5.4 + c * 0.6, 1.3, s * 0.6], [5.4 + c * 1.35, 0.1, s * 1.35], 0.26, 0.12, { tint: Tint.ember, dense: 1.5 }); }
    const hill = (x: number, z: number) => -0.02 * (x * x + z * z) + 0.12 * Math.sin(x * 1.3) * Math.cos(z * 1.7);
    return { flesh: m.flesh, melt: 0.13, loose: { share: 0.13, make(r, o, t) { if (t < 0.2) { const a = r.range(0, TAU), q = r.next(); o.set([5.4 + Math.cos(a) * 0.4 * (1 - q), 0.75 - q * 2.2, Math.sin(a) * 0.4 * (1 - q), bond(14, 14, 1), Math.cos(a), 0, Math.sin(a), Tint.lamp]); return; } const a = r.range(0, TAU), q = 9.5 * Math.sqrt(r.next()), x = Math.cos(a) * q + 1, z = Math.sin(a) * q * 0.55, blade = r.chance(0.3) ? r.next() * 0.35 : 0; o.set([x, hill(x, z) + blade, z, bond(15, 15, 1), 0, 1, 0, r.chance(0.04) ? Tint.rose : Tint.gold]); } } };
  },
};

// ------------------------------------------------------------ a map of stars, with a road missing

/** Star to star: from where the little ship is, to the house. */
export const ROAD: readonly P3[] = [[5.0, -3.2, 0.6], [3.0, -0.7, -0.5], [4.3, 2.3, 0.3], [1.1, 3.7, 0.9], [-0.5, 0.7, -0.6], [-3.4, 2.1, 0.4], [-4.5, -2.3, 0]];
const map: Figure = {
  joints: [['sky', -1, 0, 0, 0], ...ROAD.slice(0, -1).map((p, i): Joint => [`s${i}`, 0, ...p])],
  mould: () => {
    const g = new Rng(0x57a2), S = Array.from({ length: 150 }, () => { const a = g.range(0, TAU), q = 6.3 * Math.sqrt(g.next()); return { x: Math.cos(a) * q, y: Math.sin(a) * q, z: g.range(-1.2, 0.4), r: 0.035 + 0.1 * g.next() ** 3 }; });
    const dot = (r: Rng, o: Float32Array, c: P3, s: number, tint: number, bone = 0) => { const z = r.range(-1, 1), a = r.range(0, TAU), q = Math.sqrt(1 - z * z), x = q * Math.cos(a), y = q * Math.sin(a); o.set([c[0] + x * s, c[1] + y * s, c[2] + z * s, bond(bone, bone, 1), x, y, z, tint]); };
    return { flesh: [], melt: 0, loose: { share: 1, make(r, o) {
      const q = r.next();
      if (q < 0.17) { const s = r.pick(S); return dot(r, o, [s.x, s.y, s.z], s.r, r.chance(0.5) ? Tint.lamp : Tint.silver); }
      // The road itself. Each stretch of it is folded up small until somebody flies it.
      if (q < 0.36) { const i = r.int(0, ROAD.length - 2), a = ROAD[i]!, b = ROAD[i + 1]!, t = r.range(0.06, 0.94), w = r.range(0, TAU), k = 0.045 + 0.02 * Math.sin(t * 40); o.set([lerp(a[0], b[0], t) + Math.cos(w) * k, lerp(a[1], b[1], t) + Math.sin(w) * k, lerp(a[2], b[2], t), bond(1 + i, 1 + i, 1), Math.cos(w), Math.sin(w), 0.3, Tint.lamp]); return; }
      if (q < 0.56) { const p = ROAD[r.int(1, ROAD.length - 2)]!; if (r.chance(0.6)) return dot(r, o, p, 0.27, Tint.lamp); const a = r.range(0, TAU), k = 0.27 + 0.45 * r.next() ** 2 * (Math.abs(Math.cos(a * 2)) > 0.9 ? 1.6 : 0.2); o.set([p[0] + Math.cos(a) * k, p[1] + Math.sin(a) * k, p[2], bond(0, 0, 1), 0, 0, 1, Tint.gold]); return; }
      if (q < 0.7) { const p = ROAD[6]!, x = r.range(-1, 1), y = r.next(), roof = r.chance(0.5); if (roof) { const e = r.chance(0.5) ? 1 : -1, d = r.range(-0.09, 0.09); o.set([p[0] + e * (1 - y) * 0.95, p[1] + 0.25 + y * 0.85 + d, p[2], bond(0, 0, 1), e * 0.7, 0.7, 0.4, Tint.rose]); } else { const door = Math.abs(x) < 0.26 && y < 0.72; o.set([p[0] + x * 0.72, p[1] - 0.75 + y * 1.05, p[2] + (door ? -0.05 : 0.05), bond(0, 0, 1), 0, 0, 1, door ? Tint.lamp : Tint.gold]); } return; }
      if (q < 0.78) { const p = ROAD[0]!, t = r.next(), a = r.range(0, TAU), k = 0.24 * Math.sqrt(1 - t) * (t < 0.15 && r.chance(0.6) ? 2.1 : 1), up = -0.5 + t * 1.25; o.set([p[0] - up * 0.62 + Math.cos(a) * k * 0.78, p[1] + up * 0.78 + Math.cos(a) * k * 0.62, p[2] + Math.sin(a) * k, bond(0, 0, 1), Math.cos(a) * 0.78, Math.cos(a) * 0.62, Math.sin(a), t > 0.62 ? Tint.ember : Tint.silver]); return; }
      // Its frame: rings, and marks round the edge of them.
      const a = r.range(0, TAU), tick = r.chance(0.3), R = r.chance(0.72) ? 6.75 : 7.25, w = r.range(0, TAU), k = 0.07; if (tick) { const n = r.int(0, 71), b = (n / 72) * TAU, d = r.range(6.75, n % 6 ? 7.0 : 7.7); o.set([Math.cos(b) * d, Math.sin(b) * d, 0, bond(0, 0, 1), 0, 0, 1, n % 6 ? Tint.gold : Tint.silver]); } else o.set([Math.cos(a) * (R + Math.cos(w) * k), Math.sin(a) * (R + Math.cos(w) * k), Math.sin(w) * k, bond(0, 0, 1), Math.cos(a) * Math.cos(w), Math.sin(a) * Math.cos(w), Math.sin(w), Tint.gold]);
    } } };
  },
};

// ------------------------------------------------------------ a dragon

export const SPINE = 14, GAP = 1.15;
const girthAt = (i: number) => (i < 4 ? lerp(0.5, 0.98, i / 4) : lerp(0.98, 0.07, ((i - 4) / (SPINE - 4)) ** 0.85));
const dragon: Figure = {
  joints: [...Array.from({ length: SPINE }, (_, i): Joint => [`v${i}`, -1, 0, 0, -i * GAP]), ['head', 0, 0, 0, 0.1], ['jaw', 14, 0, -0.2, 0.45], ['l1', 3, -0.5, 0.45, -3.5], ['l2', 16, -3.3, 1.7, -3.0], ['r1', 3, 0.5, 0.45, -3.5], ['r2', 18, 3.3, 1.7, -3.0]],
  mould() {
    const m = new Clay(); for (let i = 0; i < SPINE; i++) { const z = -i * GAP, r = girthAt(i), s = girthAt(i + 1); m.rod(i, [0, 0, z], [0, 0, z - GAP], r, s, { flat: SIDE, k: 0.84 }); for (let j = 0; j < 2; j++) { const q = z - (j + 0.3) * GAP * 0.5, k = girthAt(i + j * 0.5); m.rod(i, [0, k * 0.9, q], [0, k * 1.2 + 0.42, q - 0.5], 0.2, 0.03, { flat: SIDE, k: 0.35, tint: Tint.ember, dense: 1.6 }); } if (i > 0 && i < 9) m.rod(i, [0, -r * 0.8, z - 0.1], [0, -r * 0.8, z - GAP * 0.72], r * 0.5, r * 0.5, { tint: Tint.silver, flat: UP, k: 0.5, dense: 1.1 }); }
    m.rod(13, [0, 0, -SPINE * GAP], [0, 0, -SPINE * GAP - 1.5], 0.62, 0.04, { flat: UP, k: 0.16, tint: Tint.ember });
    m.rod(14, [0, 0.12, -0.1], [0, 0.22, 0.95], 0.6, 0.56, { dense: 1.6 }).rod(14, [0, 0.16, 0.95], [0, 0.06, 2.35], 0.44, 0.27, { flat: UP, k: 0.8, dense: 1.8 }).rod(15, [0, -0.32, 0.4], [0, -0.32, 2.05], 0.36, 0.17, { flat: UP, k: 0.62, dense: 1.6 });
    for (const s of TWO) {
      m.ball(14, [s * 0.17, 0.3, 2.35], 0.13, { dense: 2 }).rod(14, [s * 0.2, 0.62, 1.25], [s * 0.52, 0.72, 0.6], 0.15, 0.12, { dense: 2 }).ball(14, [s * 0.4, 0.42, 1.12], 0.16, { tint: Tint.lamp, dense: 8, alone: true });
      m.line([14], [[s * 0.3, 0.6, 0.35], [s * 0.72, 1.15, -0.45], [s * 0.95, 1.3, -1.35], [s * 0.9, 1.7, -2.1]], [0.2, 0.15, 0.09, 0.02], { tint: Tint.silver, dense: 2 }); m.line([14], [[s * 0.28, 0.02, 2.2], [s * 1.0, -0.2, 1.7], [s * 1.5, 0.1, 0.4], [s * 1.7, -0.1, -1.2]], [0.07, 0.05, 0.04, 0.02], { tint: Tint.lamp, dense: 2.5 });
      for (let i = 0; i < 4; i++) { m.rod(14, [s * (0.55 - i * 0.03), 0.1 - i * 0.16, 0.05], [s * (1.0 - i * 0.05), 0.2 - i * 0.28, -0.95 + i * 0.08], 0.16, 0.02, { tint: Tint.ember, dense: 1.6 }); m.rod(14, [s * 0.24, -0.04, 1.15 + i * 0.32], [s * 0.24, -0.27, 1.18 + i * 0.32], 0.055, 0.01, { tint: Tint.silver, dense: 6 }); }
      const o = s < 0 ? 16 : 18; m.rod(o, [s * 0.5, 0.45, -3.5], [s * 3.3, 1.7, -3.0], 0.34, 0.24).rod(o + 1, [s * 3.3, 1.7, -3.0], [s * 7.4, 1.5, -4.6], 0.23, 0.05).rod(o + 1, [s * 3.3, 1.7, -3.0], [s * 3.6, 2.2, -2.3], 0.13, 0.02, { tint: Tint.silver });
      // Skin between the fingers of it, in long flat strips.
      for (let i = 0; i < 5; i++) { const t = i / 5, x = lerp(0.9, 3.0, t); m.rod(o, [s * x, lerp(0.6, 1.55, t), -3.3], [s * (x + 0.15), lerp(0.3, 0.9, t), -5.5 - 0.7 * t], 0.32, 0.26, { flat: UP, k: 0.06, tint: i % 2 ? Tint.gold : Tint.rose, dense: 0.9 }); }
      for (let i = 0; i < 7; i++) { const a = 0.12 + i * 0.19, l = 3.4 - i * 0.05; m.rod(o + 1, [s * (3.3 + i * 0.34), 1.66, -3.05 - i * 0.12], [s * (3.3 + i * 0.3 + Math.sin(a) * l), 1.15, -3.1 - Math.cos(a) * l], 0.2, 0.3, { flat: UP, k: 0.06, tint: i % 2 ? Tint.gold : Tint.rose, dense: 0.9 }); }
    }
    return { flesh: m.flesh, melt: 0.12 };
  },
};

// ------------------------------------------------------------ her face

/** Where the hair begins. */ const SCALP = (p: P3) => (p[1] > 6.1 && p[2] < 2.25 - 0.13 * (p[0] * p[0]) - 0.1 * Math.max(0, 8.6 - p[1]) ** 2 ? Tint.silver : Tint.gold);
/** Nothing stands behind an eye or a lip: they can be seen between. */ const SKIN = (p: P3) => p[2] < 1.2 || (Math.hypot(Math.abs(p[0]) - 1.2, p[1] - 5.9) > 0.7 && !(Math.abs(p[0]) < 1.1 && Math.abs(p[1] - 3.68 - 0.1 * p[0] * p[0]) < 0.2));
const EYE = (s: number): P3 => [s * 1.2, 5.9, 1.95];
const face: Figure = {
  joints: [['head', -1, 0, 1.5, -0.8], ['lids', 0, 0, 5.9, 1.95], ['eyes', 0, 0, 5.9, 1.95], ['brow', 0, 0, 6.8, 2.2], ['ml', 0, -0.9, 3.5, 2.3], ['mr', 0, 0.9, 3.5, 2.3], ['jaw', 0, 0, 4.3, 0], ['cheeks', 0, 0, 4.8, 1.2], ['low', 0, 0, 5.9, 1.95], ['neck', -1, 0, 0, 0]],
  mould() {
    const m = new Clay(); m.ball(0, [0, 6.6, -0.4], 2.98, { flat: SIDE, k: 0.94, dense: 1, hue: SCALP, only: SKIN }).ball(0, [0, 7.1, 0.55], 2.45, { flat: SIDE, k: 0.98, hue: SCALP, only: SKIN }).rod(0, [0, 6.0, 0.7], [0, 4.3, 0.9], 2.25, 1.75, { hue: SCALP, only: SKIN });
    m.rod(6, [0, 3.45, 0.95], [0, 2.95, 1.25], 1.35, 0.95, { only: SKIN }).ball(6, [0, 2.55, 1.72], 0.55); for (const s of TWO) { m.ball(7, [s * 1.3, 4.72, 1.45], 1.12, { dense: 2.4, only: SKIN }).rod(6, [s * 1.8, 4.2, 0], [s * 0.7, 2.95, 1.15], 0.85, 0.75, { only: SKIN }); }
    m.rod(0, [0, 6.3, 2.72], [0, 4.85, 3.38], 0.25, 0.33, { dense: 1.3 }).ball(0, [0, 4.72, 3.42], 0.36, { dense: 1.3 });
    for (const s of TWO) {
      const E = EYE(s), R = (p: P3) => Math.hypot(p[0] - E[0], p[1] - E[1]); m.ball(0, [s * 0.36, 4.62, 3.08], 0.25, { dense: 1.5 }).rod(0, [s * 0.5, 6.72, 2.72], [s * 1.9, 6.72, 1.95], 0.24, 0.2, { only: SKIN });
      // Brows: thin, high and arched.
      m.line([3], [[s * 0.55, 7.16, 2.98], [s * 1.15, 7.32, 2.86], [s * 1.75, 7.12, 2.5], [s * 2.2, 6.72, 2.0]], [0.11, 0.12, 0.1, 0.05], { tint: Tint.silver, dense: 2.5, alone: true });
      m.rod(0, [s * 0.95, 5.9, 2.9], [s * 1.5, 5.88, 2.65], 0.5, 0.44, { cut: true });
      m.ball(2, E, 0.78, { alone: true, tint: Tint.silver, dense: 1.5, only: (p) => p[2] > E[2] + 0.2 && Math.abs(p[1] - E[1]) < 0.5 && R(p) > 0.36 }).ball(2, E, 0.8, { alone: true, tint: Tint.dark, dense: 5, only: (p) => p[2] > E[2] && R(p) < 0.37 }).ball(2, [E[0] - 0.13, E[1] + 0.13, E[2] + 0.8], 0.085, { alone: true, tint: Tint.lamp, dense: 10 });
      // Lids that come down over them, from above and a little from below, and a line of lashes.
      m.ball(1, E, 0.87, { alone: true, dense: 1.25, only: (p) => p[1] > E[1] + 0.24 && p[2] > E[2] - 0.2 }).ball(8, E, 0.86, { alone: true, dense: 1.2, only: (p) => p[1] < E[1] - 0.34 && p[2] > E[2] + 0.1 }).ball(1, E, 0.92, { alone: true, tint: Tint.ember, dense: 2.6, only: (p) => p[1] > E[1] + 0.2 && p[1] < E[1] + 0.29 && p[2] > E[2] });
      m.rod(0, [s * 2.85, 6.1, -0.4], [s * 2.7, 5.0, -0.1], 0.45, 0.26, { flat: SIDE, k: 0.5 }).ball(0, [s * 2.75, 4.55, 0], 0.17, { tint: Tint.lamp, dense: 4, alone: true });
      // Laughter, over the years.
      m.rod(7, [s * 0.8, 4.5, 3.0], [s * 1.35, 3.7, 2.6], 0.09, 0.06, { cut: true }); for (let i = 0; i < 3; i++) m.rod(0, [s * 2.15, 5.85 + (i - 1) * 0.12, 1.95], [s * 2.5, 5.9 + (i - 1) * 0.34, 1.4], 0.06, 0.04, { cut: true });
      const o = s < 0 ? 4 : 5; m.line([0, o], [[0, 3.74, 2.86], [s * 0.55, 3.79, 2.72], [s * 1.18, 3.9, 2.32]], [0.09, 0.1, 0.05], { tint: Tint.rose, dense: 2.5 }).line([6, o], [[0, 3.54, 2.82], [s * 0.55, 3.6, 2.68], [s * 1.16, 3.86, 2.32]], [0.12, 0.11, 0.05], { tint: Tint.rose, dense: 2.5 });
      // Hair: parted in the middle, over the ears, and back to a knot.
      for (let i = 0; i < 9; i++) { const t = i / 8, x = 0.15 + 2.75 * Math.sin(t * 1.5), y = 9.25 - 3.1 * t ** 1.7, z = 2.0 - 1.75 * t ** 1.3; m.line([0], [[s * 0.1, 9.35 - 0.08 * i, 1.35 - 0.36 * i], [s * (x * 0.62 + 0.12), lerp(9.45, y, 0.5) + 0.12, lerp(1.35 - 0.36 * i, z, 0.55) + 0.1], [s * x, y, z], [s * (x + 0.08) * 0.98, y - 0.35, z - 1.3]], [0.3, 0.36, 0.36, 0.38], { tint: Tint.silver, dense: 0.9 }); }
      m.rod(9, [0, 0.0, -0.7], [s * 3.1, -1.6, -1.0], 1.2, 0.95, { tint: Tint.rose, dense: 0.4 });
    }
    m.ball(0, [0, 10.1, -1.5], 1.15, { tint: Tint.silver }).rod(0, [-1.6, 10.7, -1.0], [1.6, 9.9, -1.0], 0.08, 0.06, { tint: Tint.ember, dense: 3, alone: true }).rod(9, [0, -0.6, -0.7], [0, 2.6, -0.3], 1.1, 1.0, { dense: 0.7 });
    return { flesh: m.flesh, melt: 0.34, keep: (p, n) => n[2] > -0.25 && p[2] > -1.9 };
  },
};

// ------------------------------------------------------------ the door of the house

export const DOOR = { w: 1.55, h: 5.2 };
const pane = (x: number, y: number) => { const u = Math.abs(Math.abs(x) - 3.05), v = Math.abs(y - 3.5); return u < 0.78 && v < 0.95; };
const door: Figure = {
  joints: [['house', -1, 0, 0, 0], ['leaf', 0, -DOOR.w, 0, 0], ['her', 0, 0, 0, -0.9], ['al', 2, -0.4, 2.42, -0.9], ['ar', 2, 0.4, 2.42, -0.9], ['light', 0, 0, 0, 0], ['nod', 2, 0, 2.6, -0.9], ['smoke', 0, 2.6, 10.6, -0.9]],
  mould() {
    const m = new Clay(), wall: Ways = { only: (p) => p[1] < 10.6 - Math.abs(p[0]) * 0.92 && !(Math.abs(p[0]) < DOOR.w + 0.02 && p[1] < DOOR.h + 0.02) && !pane(p[0], p[1]) && p[2] > 0.1 }; m.slab(0, [0, 5.3, 0], [4.7, 5.3, 0.2], 0.03, { ...wall, dense: 1.1 });
    // Boards, so that a wall is not only a wall.
    for (let i = 1; i < 12; i++) { const y = i * 0.86; m.rod(0, [-4.7, y, 0.27], [4.7, y, 0.27], 0.05, 0.05, { alone: true, dense: 1.1, tint: Tint.silver, only: (p) => p[1] < 10.5 - Math.abs(p[0]) * 0.92 && !(Math.abs(p[0]) < DOOR.w + 0.3 && p[1] < DOOR.h + 0.3) && !pane(p[0], p[1]) }); }
    for (const s of TWO) {
      m.slab(0, [s * (DOOR.w + 0.2), DOOR.h / 2, 0.25], [0.19, DOOR.h / 2 + 0.3, 0.2], 0.03, { alone: true, tint: Tint.silver, dense: 1.8 }); for (let i = 0; i < 5; i++) m.rod(0, [s * 5.6, 5.55 - i * 0.05 + 0.02, 0.6 - i * 0.55], [0, 11.05, 0.6 - i * 0.55], 0.2, 0.2, { alone: true, tint: Tint.rose, dense: 1.6 });
      const cx = s * 3.05; for (const [x, y, w, h] of [[cx, 2.5, 0.92, 0.09], [cx, 4.5, 0.92, 0.09], [cx - 0.85, 3.5, 0.08, 1], [cx + 0.85, 3.5, 0.08, 1], [cx, 3.5, 0.045, 0.95], [cx, 3.5, 0.78, 0.045]] as const) m.slab(0, [x, y, 0.28], [w, h, 0.09], 0.02, { alone: true, tint: Tint.silver, dense: 1.6 });
      m.rod(0, [s * 3.05, 2.0, 0.6], [s * 3.05 + 0.02, 2.0, 0.61], 0.3, 0.3, { alone: true, tint: Tint.gold, flat: UP, k: 0.7 }); for (let i = 0; i < 7; i++) m.rod(0, [s * 3.05 + (i - 3) * 0.24, 2.1, 0.55], [s * 3.05 + (i - 3) * 0.28, 2.42 + 0.14 * (i % 2), 0.65], 0.05, 0.13, { alone: true, tint: i % 2 ? Tint.ember : Tint.rose, dense: 2 });
    }
    m.slab(0, [0, DOOR.h + 0.25, 0.25], [DOOR.w + 0.4, 0.2, 0.22], 0.03, { alone: true, tint: Tint.silver, dense: 1.8 }).slab(0, [0, -0.2, 0.9], [2.3, 0.18, 0.9], 0.03, { alone: true, tint: Tint.silver }).slab(0, [0, -0.6, 1.5], [2.9, 0.18, 1.5], 0.03, { alone: true, tint: Tint.gold }).slab(0, [2.6, 9.4, -0.9], [0.55, 1.3, 0.5], 0.03, { alone: true, tint: Tint.silver });
    m.slab(1, [0, DOOR.h / 2, 0.06], [DOOR.w - 0.03, DOOR.h / 2 - 0.02, 0.07], 0.02, { alone: true, dense: 1.3 }); for (const x of [-0.72, 0.72]) for (const [y, h] of [[1.35, 0.95], [3.75, 1.05]] as const) for (const [dx, dy, w, v] of [[0, h, 0.55, 0.05], [0, -h, 0.55, 0.05], [-0.55, 0, 0.05, h], [0.55, 0, 0.05, h]] as const) m.slab(1, [x + dx, y + dy, 0.17], [w, v, 0.04], 0.01, { alone: true, tint: Tint.silver, dense: 1.8 });
    m.ball(1, [1.25, 2.5, 0.28], 0.13, { alone: true, tint: Tint.lamp, dense: 5 });
    // Whoever is in the doorway.
    m.rod(2, [0, 0.1, -0.9], [0, 1.75, -0.9], 0.78, 0.31, { dense: 1.4, tint: Tint.dark }).rod(2, [0, 1.7, -0.9], [0, 2.35, -0.9], 0.31, 0.38, { flat: FRONT, k: 0.75, dense: 1.6, tint: Tint.dark }).ball(6, [0, 3.0, -0.9], 0.33, { dense: 2, tint: Tint.dark }).ball(6, [0, 3.38, -1.02], 0.2, { dense: 2, tint: Tint.dark }); for (const s of TWO) m.line([s < 0 ? 3 : 4], [[s * 0.4, 2.42, -0.9], [s * 0.6, 1.8, -0.8], [s * 0.52, 1.25, -0.6]], [0.15, 0.12, 0.09], { dense: 2, tint: Tint.dark });
    return { flesh: m.flesh, melt: 0.1, loose: { share: 0.24, make(r, o, t) {
      if (t < 0.36) o.set([r.range(-DOOR.w, DOOR.w), r.range(0, DOOR.h), -2.2 + r.range(-0.2, 0.2), bond(5, 5, 1), 0, 0, 1, Tint.lamp]);
      else if (t < 0.5) { const s = r.chance(0.5) ? 1 : -1; o.set([s * 3.05 + r.range(-0.76, 0.76), 3.5 + r.range(-0.93, 0.93), 0.05, bond(0, 0, 1), 0, 0, 1, Tint.lamp]); }
      else if (t < 0.8) { const z = 7.5 * r.next() ** 1.4 + 0.5, w = DOOR.w * (0.8 + z * 0.22); o.set([r.range(-w, w), -0.75 + r.range(-0.03, 0.03), z, bond(5, 5, 1), 0, 1, 0, Tint.lamp]); }
      else if (t < 0.95) { const a = r.range(0, TAU), q = 8.5 * Math.sqrt(r.next()); o.set([Math.cos(a) * q, -0.8 + (r.chance(0.4) ? r.next() * 0.4 : 0), Math.sin(a) * q * 0.6 + 2, bond(0, 0, 1), 0, 1, 0, r.chance(0.06) ? Tint.rose : Tint.gold]); }
      else { const y = r.next(); o.set([2.6 + Math.sin(y * 5) * 0.35 * y + r.range(-1, 1) * (0.15 + 0.45 * y), 10.9 + y * 3, -0.9 + r.range(-1, 1) * (0.15 + 0.4 * y), bond(7, 7, 1), 0, 0, 1, Tint.silver]); }
    } } };
  },
};

export const FIGURES: Record<FigureId, Figure> = { hand, bird, horse, city, people, map, dragon, face, door, wings };
export const FIGURE_IDS = Object.keys(FIGURES) as FigureId[];
