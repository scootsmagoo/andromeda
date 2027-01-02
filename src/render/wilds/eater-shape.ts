import * as THREE from 'three';
import { clamp } from '../../core/math';

/**
 * What the Star-Eater is made like: six vast folds round a hollow, shut like a flower at night, and the river of fire it draws out of a sun.
 * Its own axes, kilometres: Y runs up through the middle of it to the mouth, and Z is toward whoever comes to look.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const FOLDS = 6, LOW = -70, HIGH = 70, HINGE = 8, TWIST = 0.62, HALF = 0.64, SWING = 1.02;
/** Where the heart lies, and how big it is. */
export const HEART = V(0, -44, 0), HEART_R = 2.1;
/** Where a clasp is on a fold: so far up it, and near the edge that lies over the next. */
export const CLASP = { u: 0.63, v: 0.8 } as const;
/** How far out it goes at a height, 0 to 1. */
export const girth = (u: number) => 8 + (2.4 - 8) * u + 42 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.88)), 1e-4), 0.85);

/** A place on a fold: `u` 0 at the bottom to 1 at the tip, `v` -1 to 1 across it, `o` how far open, `t` seconds. The shader has the same sum. */
export function fold(i: number, u: number, v: number, o: number, t: number, out: V3): V3 {
  const A = (i / FOLDS) * TAU, a = A + v * HALF + TWIST * u, v4 = v * v * v * v, r = girth(u) + 1.5 * v * Math.min(1, u * 4) + v4 * (0.7 + 2.2 * o) * Math.sin(u * 31 + t * 0.35 + i * 1.7) * Math.min(1, u * 3) * (1 - 0.8 * u), x = Math.cos(a) * r, y = LOW + (HIGH - LOW) * u + v4 * 4 * o, z = Math.sin(a) * r;
  // Swings out on its foot, the tip more than the rest of it.
  const ox = Math.cos(A), oz = Math.sin(A), d = x * ox + z * oz - HINGE, s = x * -oz + z * ox, h = y - LOW, w = (o + 0.012 * Math.sin(t * 0.21 + i * 2)) * SWING * (0.22 + 0.98 * u), c = Math.cos(w), q = Math.sin(w), d2 = d * c + h * q + HINGE;
  return out.set(ox * d2 - oz * s, LOW + h * c - d * q, oz * d2 + ox * s);
}
export const FOLD_GLSL = /* glsl */ `
uniform float uOpen[6]; uniform float uT;
float girth(float u) { return 8.0 - 5.6 * u + 42.0 * pow(max(sin(3.14159265 * pow(clamp(u, 0.0, 1.0), 0.88)), 1e-4), 0.85); }
vec3 foldAt(float i, float u, float v) {
  float o = uOpen[int(i + 0.5)], A = i / 6.0 * 6.2831853, a = A + v * ${HALF} + ${TWIST} * u, v4 = v * v * v * v, r = girth(u) + 1.5 * v * min(1.0, u * 4.0) + v4 * (0.7 + 2.2 * o) * sin(u * 31.0 + uT * 0.35 + i * 1.7) * min(1.0, u * 3.0) * (1.0 - 0.8 * u);
  vec3 p = vec3(cos(a) * r, -70.0 + 140.0 * u + v4 * 4.0 * o, sin(a) * r); vec2 O = vec2(cos(A), sin(A));
  float d = dot(p.xz, O) - 8.0, s = dot(p.xz, vec2(-O.y, O.x)), h = p.y + 70.0, w = (o + 0.012 * sin(uT * 0.21 + i * 2.0)) * ${SWING} * (0.22 + 0.98 * u), c = cos(w), q = sin(w), d2 = d * c + h * q + 8.0;
  return vec3(O.x * d2 - O.y * s, -70.0 + h * c - d * q, O.y * d2 + O.x * s);
}
vec3 foldN(float i, float u, float v) { vec3 p = foldAt(i, u, v); vec3 a = foldAt(i, min(u + 0.004, 1.0), v) - foldAt(i, u - 0.004, v), b = foldAt(i, u, v + 0.01) - foldAt(i, u, v - 0.01), n = cross(a, b); float l = length(n); return l > 1e-9 ? n / l : vec3(0.0, 1.0, 0.0); }`;
const a0 = V(), b0 = V(), c0 = V();
/** Which way is out of it there. */
export function foldOut(i: number, u: number, v: number, o: number, t: number, out: V3) { fold(i, Math.min(1, u + 0.004), v, o, t, a0).sub(fold(i, u - 0.004, v, o, t, b0)); fold(i, u, v + 0.01, o, t, c0).sub(fold(i, u, v - 0.01, o, t, b0)); return out.crossVectors(a0, c0).normalize(); }

/** How near a point is to its skin. The folds are looked at on a net of places, done again now and then, since they hardly move. */
export class Net {
  private nu = 22; private nv = 12; private p = new Float64Array(FOLDS * 22 * 12 * 3); private n = new Float64Array(FOLDS * 22 * 12 * 3);
  lay(open: readonly number[], t: number) { let o = 0; const q = V(); for (let i = 0; i < FOLDS; i++) for (let j = 0; j < this.nu; j++) for (let k = 0; k < this.nv; k++, o += 3) { const u = (j + 0.5) / this.nu, v = ((k + 0.5) / this.nv) * 2 - 1; fold(i, u, v, open[i]!, t, q).toArray(this.p, o); foldOut(i, u, v, open[i]!, t, q).toArray(this.n, o); } }
  /** Kilometres to the nearest of it; `on` is which way off it is, if given. */
  gap(x: number, y: number, z: number, on?: V3): number {
    const { p, n } = this; let best = 1e9, b = 0;
    for (let o = 0; o < p.length; o += 3) {
      const dx = x - p[o]!, dy = y - p[o + 1]!, dz = z - p[o + 2]!, d = dx * dx + dy * dy + dz * dz; if (d > 81 || d > (best + 8) * (best + 8)) { if (d < best * best) { best = Math.sqrt(d); b = o; } continue; }
      // Near to: how far off the flat of it, and how far past the edge of this piece.
      const h = Math.abs(dx * n[o]! + dy * n[o + 1]! + dz * n[o + 2]!), side = Math.sqrt(Math.max(0, d - h * h)), g = Math.hypot(h, Math.max(0, side - 3.9)); if (g < best) { best = g; b = o; }
    }
    if (on) { const s = (x - p[b]!) * n[b]! + (y - p[b + 1]!) * n[b + 1]! + (z - p[b + 2]!) * n[b + 2]! < 0 ? -1 : 1; on.set(n[b]! * s, n[b + 1]! * s, n[b + 2]! * s); } return best;
  }
}

/** The way the fire goes: in from the sun, once across in front of it, round behind, and in at the top. */
export const SUN = V(0, 0.3, -0.954).normalize();
const WAY = [[-40, 290, -900], [-60, 190, -560], [-88, 112, -290], [-112, 62, -110], [-108, 24, 20], [-66, -8, 92], [0, -24, 112], [72, -18, 82], [106, 4, 8], [88, 30, -66], [22, 58, -98], [-50, 80, -66], [-58, 98, 4], [-14, 112, 38], [22, 110, 20], [20, 100, -6], [6, 88, -6], [0, 72, 0], [0, 48, 0]] as const;
export interface Bead { p: V3; t: V3; r: number; s: number }
export class River {
  readonly at: Bead[] = []; readonly long: number; private curve: THREE.CatmullRomCurve3;
  constructor(n = 620) {
    this.curve = new THREE.CatmullRomCurve3(WAY.map((w) => V(...w)), false, 'centripetal'); let s = 0; const p = V();
    for (let i = 0; i <= n; i++) { const u = i / n, q = this.curve.getPoint(u, V()); if (i) s += q.distanceTo(p); p.copy(q); const t = this.curve.getTangent(u, V()).normalize(); this.at.push({ p: q, t, r: 0, s }); }
    this.long = s; for (const b of this.at) { const k = b.s / s; b.r = (3.1 + 1.5 * Math.sin(b.s * 0.021) * Math.sin(b.s * 0.0083 + 1)) * (k > 0.93 ? 1 - ((k - 0.93) / 0.07) * 0.55 : 1) * (k < 0.35 ? 1.5 - k * 1.43 : 1); }
  }
  /** The place on it so many kilometres along. */
  on(s: number, out: V3, way?: V3): number { const A = this.at; let lo = 0, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m]!.s > s) hi = m; else lo = m; } const a = A[lo]!, b = A[hi]!, k = clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1); out.lerpVectors(a.p, b.p, k); way?.lerpVectors(a.t, b.t, k).normalize(); return a.r + (b.r - a.r) * k; }
  /** How far along is nearest to a point, and how far off that is. */
  near(p: V3, out: { s: number; d: number; r: number }) { let best = 1e18, k = 0; const A = this.at; for (let i = 0; i < A.length; i++) { const d = A[i]!.p.distanceToSquared(p); if (d < best) { best = d; k = i; } } const b = A[k]!, h = a0.copy(p).sub(b.p).dot(b.t); out.s = b.s + h; out.d = Math.sqrt(Math.max(0, best - h * h)); out.r = b.r; return out; }
}
/** Where the fire is first worth getting into, and where its own hands hold it. Kilometres along. */
export const reaches = (r: River) => { const o = { s: 0, d: 0, r: 0 }, s = (x: number, y: number, z: number) => r.near(V(x, y, z), o).s; return { in: s(-30, -18, 108), hands: [s(72, -18, 82), s(88, 30, -66), s(-58, 98, 4)] as const, out: s(20, 100, -6) }; };

/** Frames hung across the hollow, each with rods and beads on them: how high, how far round, and the rods' places. */
export const FRAMES = [30, 12, -6, -24].map((y, i) => ({ y, turn: i * 0.9 + 0.3, slide: i % 2 ? -1 : 1 }));
export const RODS = 9, APART = 3.6, BEADS = 7, BEAD_R = 0.62;
/** A bead's place on its frame just now: along the rod and across. */
export function bead(f: number, rod: number, k: number, t: number, out: V3) { const F = FRAMES[f]!, x = (rod - (RODS - 1) / 2) * APART, run = Math.sin(t * 0.5 * F.slide + rod * 1.3 + f) * 6, z = (k - (BEADS - 1) / 2) * 3.1 + run, c = Math.cos(F.turn), s = Math.sin(F.turn); return out.set(x * c - z * s, F.y, x * s + z * c); }
