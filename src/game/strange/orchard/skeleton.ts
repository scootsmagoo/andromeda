import * as THREE from 'three';
import { TAU, lerp, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';
import { Rng } from '../../../core/rng';
import { v, type V3 } from './plan';

/** The tree itself, as lines: metres, its own middle at 0 0 0, y up. The same one from the ship and from under it. */
export interface Limb { pts: V3[]; r: number[]; depth: number }
/** Where the small worlds that can be walked on hang, in the tree's axes. */
export const HERE = v(1130, 760, 1010);
export interface Fruit { p: V3; r: number; kind: number; seed: number; /** The twig it hangs by. */ from: V3 }
export interface Bloom { p: V3; r: number; col: Rgb; up: V3 }
export interface Tree { limbs: Limb[]; fruit: Fruit[]; blooms: Bloom[]; /** Tufts of leaves: place, size, and a direction to spread in. */ tufts: { p: V3; s: number; d: V3 }[] }
export const BLOOMS: readonly Rgb[] = [[1, 0.72, 0.32], [1, 0.45, 0.3], [0.72, 0.84, 1], [1, 0.86, 0.6], [1, 0.52, 0.62]];

/** The boughs over the worlds that are walked on: control points in the orchard's own axes, and thicknesses. */
export const BOUGHS: readonly { pts: readonly [number, number, number][]; r: readonly number[] }[] = [
  { pts: [[-1060, -330, -960], [-720, -150, -640], [-420, -10, -400], [-210, 62, -215], [-104, 98, -118], [-34, 92, -58], [18, 78, -34], [62, 62, -22], [96, 40, -10], [112, 30, 6]], r: [62, 44, 27, 13, 8.5, 6.2, 4.8, 3.2, 1.6, 0.5] },
  { pts: [[-34, 92, -58], [-24, 74, -30], [-6, 58, -8], [10, 53, 10], [26, 51, 22], [40, 52, 32]], r: [4.2, 3.2, 2.3, 1.7, 1.1, 0.4] },
  { pts: [[-104, 98, -118], [-88, 82, -70], [-72, 64, -30], [-60, 54, -6], [-52, 50, 14]], r: [5, 3.6, 2.4, 1.5, 0.4] },
  { pts: [[-34, 92, -58], [-26, 60, -64], [-18, 32, -60], [-6, 10, -58], [18, -8, -58], [40, -8, -58]], r: [3.4, 2.6, 2, 1.5, 1.1, 0.4] },
];
export const curve = (pts: readonly V3[], n: number) => new THREE.CatmullRomCurve3(pts as V3[], false, 'centripetal').getPoints(n);

let kept: Tree | null = null;
/** Grows it, a little at a time. It is the same every time, so it is only grown once. */
export function* grow(): Generator<void, Tree> {
  if (kept) return kept;
  const g = new Rng(0x7ee5), N = new Noise(0x7ee5), limbs: Limb[] = [], fruit: Fruit[] = [], blooms: Bloom[] = [], tufts: Tree['tufts'] = [], clear = (p: V3, d: number) => p.distanceToSquared(HERE) > d * d;
  const limb = (p: V3, d: V3, len: number, r: number, depth: number, lift: number, end = 0.22): Limb => {
    const n = [16, 14, 9, 6, 4][depth]!, pts = [p.clone()], rs = [r], q = p.clone(), k = d.clone().normalize(), s = len / n, o = g.next() * 90;
    for (let i = 1; i <= n; i++) { const f = 1.5 / len, wild = [0.1, 0.24, 0.3, 0.34, 0.4][depth]!; k.x += wild * N.get(q.x * f * 2 + o, q.y * f * 2, q.z * f * 2); k.y += wild * N.get(q.x * f * 2, q.y * f * 2 + o, q.z * f * 2) + lift; k.z += wild * N.get(q.x * f * 2, q.y * f * 2, q.z * f * 2 + o); k.normalize(); q.addScaledVector(k, s); pts.push(q.clone()); const t = i / n; rs.push(r * lerp(1, end, t ** 0.85)); }
    const L = { pts, r: rs, depth }; limbs.push(L); return L;
  };
  const on = (L: Limb, t: number): { p: V3; d: V3; r: number } => { const x = t * (L.pts.length - 1), i = Math.min(L.pts.length - 2, Math.floor(x)), a = L.pts[i]!, b = L.pts[i + 1]!; return { p: a.clone().lerp(b, x - i), d: b.clone().sub(a).normalize(), r: lerp(L.r[i]!, L.r[i + 1]!, x - i) }; };
  const aside = (d: V3, a: number, spread: number) => { const x = v(d.y, d.z, d.x).cross(d).normalize(), z = d.clone().cross(x); return d.clone().multiplyScalar(Math.cos(spread)).addScaledVector(x, Math.sin(spread) * Math.cos(a)).addScaledVector(z, Math.sin(spread) * Math.sin(a)); };
  // The trunk leans one way and thinks better of it.
  const T = curve([v(-30, -760, 40), v(40, -480, -30), v(-70, -120, 40), v(30, 220, -30), v(-10, 520, 0), v(20, 700, 10)], 22);
  limbs.push({ pts: T, r: T.map((_, i) => { const t = i / 22; return 118 + 120 * Math.max(0, 1 - t * 4.5) ** 2 + 62 * Math.max(0, (t - 0.72) * 3) ** 2; }), depth: 0 });
  // Roots, holding on to nothing at all.
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + g.range(-0.2, 0.2), L = limb(v(Math.cos(a) * 60 - 30, -700, Math.sin(a) * 60 + 40), v(Math.cos(a), g.range(-0.75, -0.1), Math.sin(a)), g.range(850, 1350), g.range(52, 78), 1, -0.035, 0.05); for (let j = 0; j < 6; j++) { const q = on(L, 0.25 + j * 0.12), M = limb(q.p, aside(q.d, g.next() * TAU, 0.6), g.range(230, 560) * (1 - j * 0.06), q.r * 0.6, 2, -0.05, 0.04); for (let k = 0; k < 3; k++) { const w = on(M, 0.35 + k * 0.2); limb(w.p, aside(w.d, g.next() * TAU, 0.7), g.range(90, 240), w.r * 0.6, 3, -0.03, 0.03); } } }
  yield;
  const home = Math.atan2(HERE.z, HERE.x), ends: Limb[] = [];
  for (let i = 0; i < 9; i++) {
    const a = home + 0.42 + (i / 9) * (TAU - 0.5) + g.range(-0.1, 0.1), top = i % 3 === 1, L = limb(v(Math.cos(a) * 45, 420 + (i % 3) * 110, Math.sin(a) * 45), v(Math.cos(a), top ? 1.5 : 0.5 + (i % 3) * 0.12, Math.sin(a)), top ? 1500 : g.range(1500, 1880), g.range(66, 84), 1, top ? -0.02 : 0.012, 0.16);
    for (let j = 0; j < 8; j++) {
      const q = on(L, 0.24 + (j / 8) * 0.76), M = limb(q.p, aside(q.d, j * 2.4 + g.next(), g.range(0.6, 0.95)), g.range(520, 860) * (1 - 0.045 * j), q.r * 0.62, 2, 0.03, 0.14);
      for (let k = 0; k < 6; k++) { const w = on(M, 0.24 + (k / 6) * 0.76); if (!clear(w.p, 190)) continue; const S = limb(w.p, aside(w.d, k * 2.4 + g.next(), g.range(0.6, 1)), g.range(170, 340), w.r * 0.55, 3, 0.02, 0.12); ends.push(S); for (let m = 0; m < 3; m++) { const e = on(S, 0.4 + m * 0.3); ends.push(limb(e.p, aside(e.d, g.next() * TAU, 0.8), g.range(70, 170), e.r * 0.6, 4, 0.02, 0.1)); } }
    }
    yield;
  }
  // The one the orchard hangs from, as thick as it is from close by.
  for (const B of BOUGHS) { const n = B.pts.length * 3, p = curve(B.pts.map((q) => v(...q).add(HERE)), n); limbs.push({ pts: p, r: p.map((_, i) => { const x = (i / n) * (B.r.length - 1), j = Math.min(B.r.length - 2, Math.floor(x)); return lerp(B.r[j]!, B.r[j + 1]!, x - j); }), depth: 2 }); }
  for (let j = 0; j < 9; j++) { const main = limbs[limbs.length - BOUGHS.length]!, q = on(main, 0.14 + j * 0.045), S = limb(q.p, aside(q.d, j * 2.4, 0.8), g.range(160, 330), q.r * 0.4, 3, 0.02, 0.12); if (S.pts.every((p) => clear(p, 170))) ends.push(S); else limbs.pop(); }
  // What grows on them.
  const cell = new Map<string, Fruit[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / 130)},${Math.floor(y / 130)},${Math.floor(z / 130)}`;
  const room = (p: V3, r: number) => { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const f of cell.get(key(p.x + x * 130, p.y + y * 130, p.z + z * 130)) ?? []) if (f.p.distanceTo(p) < f.r + r + 9) return false; return true; };
  let turn = 0;
  for (const L of ends) {
    const n = L.depth === 3 ? 26 : 13;
    for (let i = 0; i < n; i++) { const q = on(L, 0.22 + 0.78 * g.next()), d = aside(q.d, g.next() * TAU, g.range(0.5, 1.4)), p = q.p.addScaledVector(d, g.range(4, 26)); if (clear(p, 128)) tufts.push({ p, s: g.range(17, 38), d }); }
    if (g.chance(0.46)) { const q = on(L, g.range(0.45, 1)), r = g.chance(0.12) ? g.range(38, 62) : g.range(11, 32), p = q.p.clone().add(v(g.range(-12, 12), -r - g.range(14, 46), g.range(-12, 12))); if (clear(p, 175) && room(p, r)) { const f = { p, r, kind: g.int(0, 7), seed: g.next(), from: q.p }; fruit.push(f); const c = key(p.x, p.y, p.z); (cell.get(c) ?? cell.set(c, []).get(c)!).push(f); } }
    if (++turn % 3 === 0) { const q = on(L, 1), p = q.p.addScaledVector(q.d, 10); if (clear(p, 185)) blooms.push({ p, r: g.range(15, 34) * (g.chance(0.1) ? 1.8 : 1), col: BLOOMS[g.weighted([[0, 5], [1, 3], [2, 1.6], [3, 4], [4, 2]] as const)]!, up: q.d.clone().lerp(v(0, 1, 0), 0.4).normalize() }); }
    if (turn % 60 === 0) yield;
  }
  return (kept = { limbs, fruit, blooms, tufts });
}
/** How far a point is from the wood that is worth bumping into: the tree's axes. */
export function* solidLimbs(T: Tree): Generator<void, (p: V3) => number> {
  const seg: { a: V3; b: V3; r: number; m: V3; l: number }[] = []; for (const L of T.limbs) if (L.depth < 3) for (let i = 0; i + 1 < L.pts.length; i++) { const a = L.pts[i]!, b = L.pts[i + 1]!, r = Math.max(L.r[i]!, L.r[i + 1]!); if (r > 5) seg.push({ a, b, r, m: a.clone().lerp(b, 0.5), l: a.distanceTo(b) / 2 + r }); }
  yield; const d = v(), e = v();
  return (p) => { let best = 1e9; for (const s of seg) { const far = s.m.distanceTo(p) - s.l; if (far > best) continue; d.copy(s.b).sub(s.a); const t = Math.max(0, Math.min(1, e.copy(p).sub(s.a).dot(d) / (d.lengthSq() || 1))); best = Math.min(best, e.addScaledVector(d, -t).length() - s.r); } for (const f of T.fruit) { const q = Math.abs(f.p.x - p.x) + Math.abs(f.p.y - p.y) + Math.abs(f.p.z - p.z); if (q < f.r * 3 + 60) best = Math.min(best, f.p.distanceTo(p) - f.r); } return best; };
}
