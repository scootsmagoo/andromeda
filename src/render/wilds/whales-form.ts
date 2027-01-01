import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';

/**
 * The shape of a lantern whale, lying straight: nose at z 0, end of the tail at z 1000, up is +y. One unit is a thousandth of the whale, so the same
 * body does for a calf and for the matriarch. It is bent to a spine on the card: see whales-skin.ts.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Key = readonly (readonly [number, number])[];
/** A smooth line through some points that never overshoots them. */
const curve = (k: Key) => {
  const n = k.length, m = k.map((_, i) => { if (!i || i === n - 1) return 0; const a = (k[i]![1] - k[i - 1]![1]) / (k[i]![0] - k[i - 1]![0]), b = (k[i + 1]![1] - k[i]![1]) / (k[i + 1]![0] - k[i]![0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
  m[0] = (k[1]![1] - k[0]![1]) / (k[1]![0] - k[0]![0]); m[n - 1] = (k[n - 1]![1] - k[n - 2]![1]) / (k[n - 1]![0] - k[n - 2]![0]);
  return (u: number) => { let i = 1; while (i < n - 1 && u > k[i]![0]) i++; const a = k[i - 1]!, b = k[i]!, h = b[0] - a[0], t = clamp((u - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t; return a[1] * (2 * t3 - 3 * t2 + 1) + m[i - 1]! * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m[i]! * h * (t3 - t2); };
};
/** Half width, height above the spine and depth below it, against 0 at the nose to 1 at the tail. */
export const wideAt = curve([[0, 0.5], [0.004, 22], [0.014, 44], [0.035, 68], [0.07, 91], [0.12, 107], [0.18, 113], [0.25, 116], [0.33, 109], [0.43, 91], [0.55, 66], [0.68, 43], [0.8, 27], [0.9, 17], [0.965, 13], [1, 5]]);
export const highAt = curve([[0, 0.5], [0.004, 20], [0.014, 38], [0.035, 58], [0.07, 76], [0.12, 86], [0.18, 87], [0.25, 90], [0.33, 88], [0.43, 78], [0.55, 60], [0.68, 42], [0.8, 27], [0.9, 16], [0.965, 9], [1, 3]]);
export const deepAt = curve([[0, 0.5], [0.004, 20], [0.014, 40], [0.035, 66], [0.07, 96], [0.12, 124], [0.18, 143], [0.25, 148], [0.33, 134], [0.43, 102], [0.55, 67], [0.68, 42], [0.8, 26], [0.9, 15], [0.965, 9], [1, 3]]);
/** Where the jaw is hung, and the angle at which its lips meet: low at the chin, and turned up at the corner. */
export const HINGE = { z: 196, y: -14 };
const lips = (u: number) => lerp(-0.5, -0.2, smoothstep(0, 0.15, u)) + 0.17 * Math.exp(-(((u - 0.165) / 0.035) ** 2)) + 0.2 * smoothstep(0.18, 0.3, u);
/** Angle 0 is out to the right, a quarter turn is up. */
const hull = (u: number, a: number, o: V3): V3 => { const c = Math.cos(a), s = Math.sin(a), e = 0.92; return o.set(Math.sign(c) * Math.abs(c) ** e * wideAt(u), Math.sign(s) * Math.abs(s) ** e * (s > 0 ? highAt(u) : deepAt(u)), u * 1000); };
export const EYE = { u: 0.142, a: 0.115, r: 15.5 };
export const eyeAt = (side: number, big = 1) => { const p = hull(EYE.u, EYE.a, V()); p.x = (p.x - EYE.r * big * 0.5) * side; return p; };
/** The great fins: root, how far out from there, how far back they sweep. The same sums are done on the card. */
export const FIN = { x: 88, y: -34, z: 262, span: 590, back: 345 };
export const flap = (f: number, t: number) => { const g = Math.max(f, 0); return Math.sin(t - g * 1.5) * 165 * g * Math.sqrt(g) + 62 * g * g; };
/** Leading edge of the fin at a part of the span, and how far it is from there to the trailing one. */
export const finLead = (f: number, o: V3) => o.set(FIN.x + FIN.span * f * (1 - 0.07 * f), FIN.y, FIN.z + FIN.back * f ** 1.7 - 26 * Math.sin(f * Math.PI));
export const finChord = (f: number) => 205 * Math.max(0, 1 - f) ** 0.6 * (1 - 0.18 * f) + 16;

export const KIND = { skin: 0, arm: 1, maw: 2, barnacle: 3, baleen: 4, garden: 5, feeler: 6 } as const;
class Flesh {
  p: number[] = []; n: number[] = []; b: number[] = []; s: number[] = []; r: number[] = []; i: number[] = [];
  /** Where a growing thing is rooted, or the point itself. */ root: V3 | null = null;
  get count() { return this.p.length / 3; }
  vert(p: V3, n: V3, jaw: number, fin: number, kind: number, sway: number, s: number, t: number) { const r = this.root ?? p; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.b.push(jaw, fin, kind, sway); this.s.push(s, t); this.r.push(r.x, r.y, r.z); return this.count - 1; }
  /** A grid with its normals from the lie of it, outward if across × along is outward. */
  sheet(w: number, h: number, f: (i: number, j: number, o: V3) => V3, g: (i: number, j: number) => readonly [number, number, number, number, number, number], flip = false) {
    const at = this.count, a = V(), b = V(), c = V(), d = V(), q = V(), n = V(), e = 0.03;
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { f(i, j, q); f(Math.min(w, i + e), j, a).sub(f(Math.max(0, i - e), j, b)); f(i, Math.min(h, j + e), c).sub(f(i, Math.max(0, j - e), d)); n.crossVectors(a, c); if (n.lengthSq() < 1e-14) n.set(0, 1, 0); if (flip) n.negate(); this.vert(q, n.normalize(), ...g(i, j)); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = at + j * (w + 1) + i, k = o + w + 1; if (flip) this.i.push(o, k, o + 1, o + 1, k, k + 1); else this.i.push(o, o + 1, k, k, o + 1, k + 1); }
  }
  /** A limb with a round section, thick as `r` says. */
  tube(n: number, m: number, mid: (f: number, o: V3) => V3, r: (f: number) => number, g: (f: number, a: number) => readonly [number, number, number, number, number, number], flat = 1) {
    const c = V(), c1 = V(), t = V(), x = V(), y = V();
    this.sheet(n, m, (i, j, o) => { const f = j / m, a = (i / n) * TAU, k = r(f); mid(f, c); t.copy(mid(Math.min(1, f + 0.01), c1)).sub(mid(Math.max(0, f - 0.01), o)).normalize(); x.set(0, 1, 0).cross(t); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); y.crossVectors(t, x); return o.copy(c).addScaledVector(x, Math.cos(a) * k).addScaledVector(y, Math.sin(a) * k * flat); }, (i, j) => g(j / m, i / n));
  }
}
/** What is not simply round: brow, crown, a keel, the folds of the throat, the socket of the eye. */
function rough(u: number, a: number, q: V3) {
  const s = Math.sin(a), c = Math.cos(a); let d = 1.5 * Math.sin(u * 47 + 2 * s) * Math.sin(a * 3 + u * 13) * smoothstep(0.02, 0.1, u);
  // Pleats, from the chin back to the navel.
  if (s < -0.1) d -= 5.2 * (0.5 + 0.5 * Math.cos((a + Math.PI / 2) * 23)) * smoothstep(0.012, 0.06, u) * smoothstep(0.52, 0.4, u) * smoothstep(-0.12, -0.42, s);
  // A keel behind the crown, and the crown.
  d += 9 * Math.exp(-(((a - Math.PI / 2) / 0.2) ** 2)) * smoothstep(0.22, 0.42, u) * smoothstep(1, 0.75, u);
  d += 7 * Math.exp(-(((u - 0.075) / 0.035) ** 2)) * smoothstep(0.35, 0.95, s) - 5 * Math.exp(-(((u - 0.215) / 0.02) ** 2)) * smoothstep(0, 0.7, s);
  for (const m of [0, 1]) { const da = m ? Math.PI - a : a, w = Math.atan2(Math.sin(da - EYE.a), Math.cos(da - EYE.a)), r = Math.hypot((u - EYE.u) / 0.0215, w / 0.235); d += 8.5 * Math.exp(-(((r - 1.12) / 0.42) ** 2)) * (1 + 0.5 * smoothstep(-0.1, 0.2, w)) - 9 * Math.exp(-r * r * 2.6); }
  q.x += c * d; q.y += s * d;
}
const jawOf = (z: number) => smoothstep(HINGE.z + 52, HINGE.z - 34, z);

export interface WhaleForm { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry; veil: THREE.BufferGeometry }
/** One of them, fine or coarse. A generator, so that it can be made in slices. */
export function* whaleForm(fine: boolean): Generator<void, WhaleForm> {
  const F = new Flesh(), NZ = fine ? 150 : 44, NA = fine ? 40 : 14, o2 = V(), zs = (j: number) => { const t = j / NZ; return lerp(t * t, t, 0.42); };
  const span = (u: number, f: number, low: boolean) => { const l = lips(u); return low ? lerp(Math.PI - l, TAU + l, f) : lerp(l, Math.PI - l, f); };
  for (const low of [false, true]) { F.sheet(NA, NZ, (i, j, o) => { const u = zs(j), a = span(u, i / NA, low); hull(u, a, o); rough(u, a, o); return o; }, (i, j) => { const u = zs(j); return [low ? jawOf(u * 1000) : 0, 0, KIND.skin, 0, u * 1000, span(u, i / NA, low)]; }); yield; }
  // Its mouth: roof and floor, the throat behind, lips, and cheeks that stretch.
  const M = fine ? 26 : 8, Z1 = HINGE.z + 62, inner = (z: number, a: number, o: V3) => { const u = z / 1000; hull(u, a, o); rough(u, a, o); const k = smoothstep(Z1, HINGE.z - 60, z), s = Math.sin(a), thick = 5.5 * smoothstep(0, 30, z); o.x *= lerp(0.45, 1, k); o.y = lerp(lips(u) * 60 - 10, o.y * (s > Math.sin(lips(u)) ? 0.86 : 0.95), 0.2 + 0.8 * k); const l = Math.hypot(o.x, o.y) || 1; o.x -= (o.x / l) * thick; o.y -= (o.y / l) * thick; return o; };
  const mz = (j: number) => 14 + (j / M) * (Z1 - 14);
  for (const low of [false, true]) F.sheet(NA, M, (i, j, o) => inner(mz(j), span(mz(j) / 1000, i / NA, low), o), (i, j) => [low ? jawOf(mz(j)) : 0, 0, KIND.maw, 0, mz(j), (i / NA) + (low ? 1 : 0)], true);
  for (const low of [false, true]) F.sheet(NA, 4, (i, j, o) => { inner(Z1, span(Z1 / 1000, i / NA, low), o); const k = j / 4; o.x *= 1 - k; o.y = lerp(o.y, -22, k); o.z += 46 * k * k; return o; }, (i, j) => [0, 0, KIND.maw, 0, Z1 + 14 * j, (i / NA) + (low ? 1 : 0)], true);
  for (const low of [false, true]) F.sheet(NA, 3, (i, j, o) => { const a = span(0.003, i / NA, low); hull(0, a, o); inner(14, span(0.014, i / NA, low), o2); o.lerp(o2, j / 3); o.z += 1.5 * Math.sin((j / 3) * Math.PI); return o; }, () => [low ? 1 : 0, 0, KIND.skin, 0, 2, low ? -1.2 : 1.2], true);
  for (const low of [false, true]) for (const end of [0, 1]) F.sheet(2, M, (i, j, o) => { const z = mz(j) * 0.98, u = z / 1000, a = span(u, end, low); hull(u, a, o); rough(u, a, o); inner(z, a, o2); return o.lerp(o2, i / 2); }, (_i, j) => [low ? jawOf(mz(j)) : 0, 0, KIND.skin, 0, mz(j), low ? -0.6 : 0.2], low === !!end);
  for (const end of [0, 1]) F.sheet(6, M, (i, j, o) => { const z = lerp(HINGE.z * 0.3, HINGE.z + 50, j / M), u = z / 1000, a = span(u, end, false); hull(u, a, o); rough(u, a, o); o.x *= 1 - (0.05 + 0.13 * Math.sin((i / 6) * Math.PI) * (1 - j / M)); return o; }, (i, j) => { const z = lerp(HINGE.z * 0.3, HINGE.z + 50, j / M); return [(i / 6) * jawOf(z), 0, KIND.maw, 0, z, i / 6]; }, !end);
  yield;
  // The sieve: a fringe hung round the edge of the roof.
  const P = fine ? 74 : 22; for (let k = 0; k < P; k++) { const side = k % 2 ? 1 : -1, t = Math.floor(k / 2) / (P / 2 - 1), z = 10 + 150 * t ** 1.25, u = z / 1000, a = side > 0 ? lips(u) + 0.02 : Math.PI - lips(u) - 0.02, o = inner(z, a, V()), len = 17 + 23 * Math.sin(Math.min(1, t * 1.3 + 0.12) * 2.3) + 2 * Math.sin(k * 2.4), w = fine ? 3 : 8; F.root = V(o.x - side * 3, o.y + 4, o.z); F.sheet(1, 5, (i, j, q) => q.set(o.x - side * (3 + 7 * (j / 5) ** 2), o.y + 4 - len * (j / 5), o.z + (i - 0.5) * w * (1.35 - (j / 5) * 0.4) + 1.6 * (j / 5) * Math.sin(j * 0.8 + k * 0.5)), (_i, j) => [0.35 * (j / 5), 0, KIND.baleen, 0, k, j / 5]); F.root = null; }
  yield;
  // Arms of the great fins, of the flukes and of the little fins; the skin between is thin, and is drawn apart.
  const AN = fine ? 10 : 5, AM = fine ? 30 : 9;
  for (const s of [1, -1]) {
    F.tube(AN, AM, (f, o) => { finLead(f, o); o.z += 9 * (1 - f); o.x *= s; return o; }, (f) => 21 * (1 - f) ** 1.15 + 2.1 + 9 * Math.exp(-((f / 0.09) ** 2)), (f, a) => [0, f, KIND.arm, 0, f, a], 0.62);
    F.tube(AN, AM >> 1, (f, o) => o.set(s * (4 + 262 * Math.sin(f * 1.42)), 0, 962 + 128 * f ** 1.5), (f) => 9.5 * (1 - f) ** 0.9 + 1.4, (f, a) => [0, 0, KIND.arm, 0, f, a], 0.7);
    F.tube(AN, AM >> 1, (f, o) => o.set(s * (46 + 128 * f), -26 - 34 * f, 604 + 92 * f ** 1.4), (f) => 8 * (1 - f) + 1.2, (f, a) => [0, 0, KIND.arm, 0.35 * f * f, f, a], 0.6);
    // Feelers off the brow, with a lamp on the end of each; and two off the chin.
    F.tube(fine ? 7 : 4, fine ? 60 : 24, (f, o) => o.set(s * (34 + 96 * Math.sin(f * 1.5)), 60 + 92 * Math.sin(Math.min(1, f * 1.25) * 2.1), 44 + 470 * f ** 1.25 - 60 * Math.sin(f * 3)), (f) => 3.4 * (1 - f * 0.72) + 5.4 * Math.exp(-(((f - 0.986) / 0.011) ** 2)), (f, a) => [0, 0, KIND.feeler, f ** 1.4, f, a]);
    F.tube(fine ? 6 : 3, fine ? 22 : 8, (f, o) => o.set(s * (30 + 26 * f), -40 - 64 * f, 20 + 230 * f ** 1.2), (f) => 2.6 * (1 - f * 0.7) + 4.6 * Math.exp(-(((f - 0.97) / 0.03) ** 2)), (f, a) => [jawOf(20) * (1 - 0.5 * f), 0, KIND.feeler, 0.7 * f ** 1.5, f, a]);
  }
  yield;
  // The garden: barnacles in villages, and what grows between them.
  const r = new Rng(0x6a2d3), q = V(), n = V(), e1 = V(), e2 = V(), h1 = V(), h2 = V();
  const seat = (u: number, a: number) => { hull(u, a, q); rough(u, a, q); hull(u + 0.004, a, h1).sub(hull(u - 0.004, a, h2)); e1.copy(h1).normalize(); hull(u, a + 0.03, h1).sub(hull(u, a - 0.03, h2)); n.crossVectors(h1, e1).normalize(); if (n.x * Math.cos(a) + n.y * Math.sin(a) < 0) n.negate(); e2.crossVectors(n, e1).normalize(); };
  const beds: readonly (readonly [number, number, number, number])[] = [[0.03, 1.2, 18, 0.016], [0.085, 1.95, 30, 0.024], [0.1, 0.95, 22, 0.02], [0.2, 1.35, 34, 0.03], [0.265, 2.05, 34, 0.032], [0.33, 1.05, 30, 0.03], [0.41, 1.85, 28, 0.03], [0.5, 1.2, 20, 0.028], [0.6, 1.8, 14, 0.026], [0.06, -0.95, 14, 0.014], [0.115, -2.3, 14, 0.016]];
  for (const [u0, a0, c, wide] of beds) {
    for (let k = 0; k < c; k++) {
      if (!fine && k % 4) { for (let i = 0; i < 6; i++) r.next(); continue; }
      const g = Math.sqrt((k + 0.4) / c), th = k * 2.4, u = u0 + Math.cos(th) * g * wide, a = a0 + (Math.sin(th) * g * wide * 1000) / wideAt(u), big = ((1 - g) * 4.4 + r.range(1.6, 4.4)) * (fine ? 1 : 1.9), sort = r.next(), lean = r.range(-0.3, 0.3), jaw = a < 0 ? jawOf(u * 1000) : 0, id = r.next() * 50; r.next(); r.next(); r.next(); seat(u, a); const base = q.clone().addScaledVector(n, -1.2), N = n.clone(), X = e1.clone(), Y = e2.clone(); F.root = base;
      if (sort < 0.62) { const h = big * (0.8 + sort * 1.4), prof = [[1.05, 0], [0.92, 0.35], [0.7, 0.75], [0.52, 1], [0.38, 0.96], [0.26, 0.55]] as const; F.sheet(fine ? 9 : 5, 5, (i, j, o) => { const kk = Math.min(4, Math.floor(j)), f = j - kk, R = lerp(prof[kk]![0], prof[kk + 1]![0], f) * big, H = lerp(prof[kk]![1], prof[kk + 1]![1], f) * h, t = (i / (fine ? 9 : 5)) * TAU, rr = R * (1 + 0.09 * Math.cos(t * 4.5)); return o.copy(base).addScaledVector(N, H).addScaledVector(X, Math.cos(t) * rr + lean * H).addScaledVector(Y, Math.sin(t) * rr); }, (i, j) => [jaw, 0, KIND.barnacle, 0, id + i / 9, j > 3.5 ? -1 : prof[Math.round(j)]![1]]); }
      else if (sort < 0.92) { const h = big * 3.6, arms = fine ? 6 : 3; for (let m = 0; m < arms; m++) { const t = (m / arms) * TAU + id, tilt = 0.35 + 0.25 * Math.sin(m * 2.1); F.sheet(2, 5, (i, j, o) => { const f = j / 5, x = tilt * h * f * (0.6 + 0.6 * f); return o.copy(base).addScaledVector(N, h * f * (1 - 0.18 * f)).addScaledVector(X, Math.cos(t) * x - Math.sin(t) * (i - 1) * big * 0.17 * (1.1 - 0.5 * f)).addScaledVector(Y, Math.sin(t) * x + Math.cos(t) * (i - 1) * big * 0.17 * (1.1 - 0.5 * f)); }, (_i, j) => [jaw, 0, KIND.garden, 0, Math.floor(id) + 0.5, j / 5]); } }
      else { const h = big * 3.4; F.sheet(6, 6, (i, j, o) => { const f = j / 6, x = (i / 6 - 0.5) * 2, w = big * 1.7 * Math.sin(Math.min(1, f * 1.15 + 0.08) * 2.5); return o.copy(base).addScaledVector(N, h * f * (1 - 0.3 * x * x * f)).addScaledVector(X, x * w * 0.8 + lean * h * f).addScaledVector(Y, x * w * 0.35 + 0.7 * Math.sin(x * 5 + id)); }, (i, j) => [jaw, 0, KIND.garden, 0, Math.floor(id) + 100 + (i / 6) * 0.98, j / 6]); }
      F.root = null;
    }
    if (fine) yield;
  }
  // The thin parts: how far along the ray and how far out, for a light to run in.
  const S = new Flesh(), W = fine ? 44 : 14, D = fine ? 14 : 5;
  for (const s of [1, -1]) {
    S.sheet(W, D, (i, j, o) => { const f = i / W, k = j / D; finLead(f, o); const web = 1 - 0.2 * k * Math.abs(Math.sin(f * 9 * Math.PI)) ** 1.6; o.z += 4 + finChord(f) * k * web; o.y += 7 * Math.sin(k * Math.PI) * (1 - f); o.x = (o.x - 24 * k * k * (1 - f)) * s; return o; }, (i, j) => [0, i / W, 0, 0, i / W, j / D], s < 0);
    S.sheet(W >> 1, D, (i, j, o) => { const f = i / (W >> 1), k = j / D, web = 1 - 0.16 * k * Math.abs(Math.sin(f * 5 * Math.PI)) ** 1.6; return o.set(s * (4 + 262 * Math.sin(f * 1.42)), 0, 962 + 128 * f ** 1.5 + (84 * (1 - f) ** 0.55 * (1 - 0.5 * Math.exp(-((f / 0.13) ** 2))) + 10) * k * web); }, (i, j) => [0, 0, 1, 0, i / (W >> 1), j / D], s < 0);
    S.sheet(W >> 2, D >> 1, (i, j, o) => { const f = i / (W >> 2), k = j / (D >> 1); return o.set(s * (46 + 128 * f), -26 - 34 * f, 604 + 92 * f ** 1.4 + (58 * (1 - f) ** 0.6 + 6) * k); }, (i, j) => [0, 0, 1, 0.35 * (i / (W >> 2)) ** 2, i / (W >> 2), j / (D >> 1)], s < 0);
  }
  // A low sail down the back, held up by spines.
  S.sheet(fine ? 72 : 20, fine ? 8 : 3, (i, j, o) => { const t = i / (fine ? 72 : 20), k = j / (fine ? 8 : 3), u = lerp(0.3, 0.86, t), web = 0.78 + 0.22 * Math.abs(Math.cos(t * 11 * Math.PI)) ** 0.7, h = 78 * Math.sin(Math.min(1, t * 2.4 + 0.08) * 1.57) * (1 - t) ** 0.6 + 8; hull(u, Math.PI / 2, o); rough(u, Math.PI / 2, o); o.y += -3 + h * k * web; o.z += h * 0.75 * k * k + 10 * k; return o; }, (i, j) => [0, 0, 2, 0, i / (fine ? 72 : 20), j / (fine ? 8 : 3)]);
  yield;
  const E = new Flesh(), n0 = V(), EW = fine ? 32 : 14, EH = fine ? 20 : 9; for (const s of [1, -1]) { const c = eyeAt(s), at = E.count; E.root = c; for (let j = 0; j <= EH; j++) for (let i = 0; i <= EW; i++) { const lat = (j / EH) * Math.PI * 0.6, lon = (i / EW) * TAU; n0.set(Math.cos(lat) * s, Math.sin(lat) * Math.sin(lon), Math.sin(lat) * Math.cos(lon)); E.vert(c.clone().addScaledVector(n0, EYE.r), n0, 0, 0, s, 0, 0, 0); } for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) { const o = at + j * (EW + 1) + i, k = o + EW + 1; if (s < 0) E.i.push(o, k, o + 1, o + 1, k, k + 1); else E.i.push(o, o + 1, k, k, o + 1, k + 1); } }
  const pack = (f: Flesh) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3)); g.setAttribute('aBody', new THREE.Float32BufferAttribute(f.b, 4)); g.setAttribute('aSt', new THREE.Float32BufferAttribute(f.s, 2)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(f.r, 3)); g.setIndex(f.i); return g; };
  return { body: pack(F), eyes: pack(E), veil: pack(S) };
}
