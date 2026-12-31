import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';

/**
 * The Long Animal from the outside. It is modelled lying straight, nose at z 0 and tail at `LONG`, and bent to its spine on the card:
 * the spine is a little texture of places and axes, so one body does for the animal, for the small one, and for what it remembers.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Metres, nose to tail. Half a width and a height at the shoulder is about `WIDE`. Where the jaw is hung. */
export const LONG = 15000, WIDE = 980, HINGE = 1750;
export const NODES = 128;
type Key = readonly (readonly [number, number])[];
const curve = (k: Key) => (u: number) => { let i = 1; while (i < k.length - 1 && u > k[i]![0]) i++; const p0 = k[Math.max(0, i - 2)]!, a = k[i - 1]!, b = k[i]!, p3 = k[Math.min(k.length - 1, i + 1)]!, h = b[0] - a[0], t = clamp((u - a[0]) / h, 0, 1), ma = i > 1 ? (b[1] - p0[1]) / (b[0] - p0[0]) : (b[1] - a[1]) / h, mb = i < k.length - 1 ? (p3[1] - a[1]) / (p3[0] - a[0]) : (b[1] - a[1]) / h, t2 = t * t, t3 = t2 * t; return a[1] * (2 * t3 - 3 * t2 + 1) + ma * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + mb * h * (t3 - t2); };
/** Half width, height above the spine and depth below it, against `u` from nose 0 to tail 1. */
export const wideAt = curve([[0, 0.3], [0.006, 0.47], [0.02, 0.64], [0.05, 0.82], [0.09, 0.93], [0.14, 0.9], [0.2, 0.96], [0.27, 0.95], [0.38, 0.76], [0.5, 0.55], [0.65, 0.34], [0.8, 0.19], [0.92, 0.1], [1, 0.03]]);
export const highAt = curve([[0, 0.07], [0.006, 0.14], [0.02, 0.25], [0.05, 0.4], [0.09, 0.53], [0.14, 0.62], [0.2, 0.74], [0.27, 0.76], [0.38, 0.66], [0.5, 0.5], [0.65, 0.33], [0.8, 0.2], [0.92, 0.12], [1, 0.03]]);
export const deepAt = curve([[0, 0.05], [0.006, 0.12], [0.02, 0.23], [0.05, 0.4], [0.09, 0.56], [0.14, 0.66], [0.2, 0.7], [0.27, 0.66], [0.38, 0.54], [0.5, 0.41], [0.65, 0.27], [0.8, 0.17], [0.92, 0.1], [1, 0.03]]);
/** A round thing a little squarer than round. Angle 0 is out to the right, a quarter turn is up. */
const hull = (u: number, a: number, out: V3): V3 => { const c = Math.cos(a), s = Math.sin(a), w = wideAt(u) * WIDE, h = (s > 0 ? highAt(u) : deepAt(u)) * WIDE, e = 0.86; return out.set(Math.sign(c) * Math.abs(c) ** e * w, Math.sign(s) * Math.abs(s) ** e * h, u * LONG); };
/** Where its eyes are, straight body: right one. The left has `x` the other way. */
export const EYE = { u: 0.066, a: 0.2, r: 118 };
export const eyeAt = (side: 1 | -1) => { const p = hull(EYE.u, EYE.a, V()); p.x = (p.x - EYE.r * 0.36) * side; return p; };
/** The great fins: where along the body, how far out, how far back they lean. */
const FIN = { z0: 0.17, z1: 0.335, span: 3900, back: 2500, thick: 74 };
/** How far up a fin is at a part of its span. The same sum is done on the card. */
export const flap = (f: number, t: number) => { const g = Math.max(f, 0); return Math.sin(t - g * 1.5) * 760 * g * Math.sqrt(g) + 210 * g * g; };

const KIND = { skin: 0, fin: 1, maw: 2, barnacle: 3, baleen: 4, bone: 5, feeler: 6 } as const;
class Flesh {
  p: number[] = []; n: number[] = []; b: number[] = []; s: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  vert(p: V3, n: V3, jaw: number, fin: number, kind: number, sway: number, s: number, t: number) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.b.push(jaw, fin, kind, sway); this.s.push(s, t); return this.count - 1; }
  /** A grid, `w` + 1 by `h` + 1, normals from the lie of it. `f` gives place; `g` the rest of what a corner knows. */
  sheet(w: number, h: number, f: (i: number, j: number, o: V3) => V3, g: (i: number, j: number) => readonly [number, number, number, number, number, number], flip = false) {
    const at = this.count, a = V(), b = V(), c = V(), d = V(), q = V(), n = V(), e = 0.02;
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { f(i, j, q); f(Math.min(w, i + e), j, a).sub(f(Math.max(0, i - e), j, b)); f(i, Math.min(h, j + e), c).sub(f(i, Math.max(0, j - e), d)); n.crossVectors(a, c); if (n.lengthSq() < 1e-9) n.set(0, 1, 0); if (flip) n.negate(); this.vert(q, n.normalize(), ...g(i, j)); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = at + j * (w + 1) + i, k = o + w + 1; if (flip) this.i.push(o, k, o + 1, o + 1, k, k + 1); else this.i.push(o, o + 1, k, k, o + 1, k + 1); }
  }
}
/** Bumps of the skin itself: brow, folds behind the head, pleats under the chin, and the odd lump. */
function rough(u: number, a: number, q: V3) {
  const s = Math.sin(a), c = Math.cos(a), out = V(c, s, 0), fold = (at: number, w: number, d: number) => { const k = (u - at) / w; return -d * Math.exp(-k * k); };
  let d = 9 * smoothstep(0.08, 0.2, u) * Math.sin(u * 190 + 3 * s) * Math.sin(a * 5 + u * 60) + 24 * Math.sin(u * 61 + a * 2) * Math.sin(a * 3 - u * 31);
  for (const [at, w, k] of [[0.148, 0.0035, 60], [0.158, 0.003, 46], [0.167, 0.003, 34]] as const) d += fold(at + 0.012 * s, w, k) * smoothstep(-0.95, -0.2, s);
  if (s < 0.05) d += -26 * (0.5 + 0.5 * Math.cos(a * 34)) * smoothstep(0.012, 0.05, u) * smoothstep(0.34, 0.2, u) * smoothstep(0.05, -0.35, s);
  // A keel down the back, and heavy brows.
  d += 90 * Math.exp(-(((a - Math.PI / 2) / 0.11) ** 2)) * smoothstep(0.02, 0.12, u) * smoothstep(1, 0.8, u);
  for (const m of [0, 1]) { const da = m ? Math.PI - a : a, ku = (u - EYE.u) / 0.0145, ka = (da - EYE.a) / 0.36, r = Math.hypot(ku, ka); d += 74 * Math.exp(-(((r - 1.02) / 0.34) ** 2)) - 74 * Math.exp(-r * r * 3.2); }
  q.addScaledVector(out, d * clamp(wideAt(u) * 1.4, 0.05, 1));
}
const jawOf = (z: number) => smoothstep(HINGE + 520, HINGE - 260, z);

let form: { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry; villages: V3[] } | null = null;
/** Made once, in slices, and kept: arrays only, so that each beast has its own buffers. */
export function* bodyForm(): Generator<void, NonNullable<typeof form>> {
  if (form) return form;
  const F = new Flesh(), NZ = 230, NA = 46, zs = Array.from({ length: NZ + 1 }, (_, j) => { const t = j / NZ; return lerp(t * t * 0.5, t, 0.42 + 0.4 * t) / lerp(0.5, 1, 0.82); }), zMax = zs[NZ]!; for (let j = 0; j <= NZ; j++) zs[j]! /= zMax;
  const at = (j: number) => { const k = Math.floor(j), f = j - k; return lerp(zs[k]!, zs[Math.min(NZ, k + 1)]!, f); };
  // Top of it, and under it: two shells, so that there is something to open.
  F.sheet(NA, NZ, (i, j, o) => { const u = at(j), a = (i / NA) * Math.PI; hull(u, a, o); rough(u, a, o); return o; }, (i, j) => [0, 0, KIND.skin, 0, at(j) * LONG, (i / NA) * Math.PI], true); yield;
  F.sheet(NA, NZ, (i, j, o) => { const u = at(j), a = Math.PI + (i / NA) * Math.PI; hull(u, a, o); rough(u, a, o); return o; }, (i, j) => [jawOf(at(j) * LONG), 0, KIND.skin, 0, at(j) * LONG, Math.PI + (i / NA) * Math.PI], true); yield;
  // The roof of its mouth, its tongue, the lips between those and the skin, and the cheeks.
  const M = 40, mz = (j: number) => (j / M) * (HINGE + 900) * (0.35 + 0.65 * (j / M)), inner = (z: number, a: number, o: V3) => { hull(z / LONG, a, o); const k = smoothstep(HINGE + 900, HINGE - 300, z), s = Math.sin(a), ridge = s > 0 ? 24 * Math.max(0, Math.cos(z * 0.036)) : 18 * Math.sin(o.x * 0.02) * Math.sin(z * 0.011); o.x *= 0.93 * lerp(0.35, 1, k); o.y *= (s > 0 ? 0.6 : 0.45); o.y = o.y * lerp(0.6, 1, k) + ridge * Math.abs(s) * smoothstep(0, 300, z); return o; };
  F.sheet(NA, M, (i, j, o) => inner(mz(j), (i / NA) * Math.PI, o), (i, j) => [0, 0, KIND.maw, 0, mz(j), i / NA]);
  F.sheet(NA, M, (i, j, o) => inner(mz(j), Math.PI + (i / NA) * Math.PI, o), (i, j) => [jawOf(mz(j)), 0, KIND.maw, 0, mz(j), i / NA + 1]);
  // The back of its throat: folds, all drawn in to a hole with a light behind it.
  { const Z = HINGE + 860; for (const low of [0, 1]) F.sheet(NA, 8, (i, j, o) => { inner(Z, low * Math.PI + (i / NA) * Math.PI, o); const k = j / 8; o.multiplyScalar(1); o.x *= 1.02 * (1 - k); o.y *= 1.02 * (1 - k); o.z = Z + 240 * k * k + 16 * Math.cos(i * 1.7) * Math.sin(k * 3); return o; }, (i, j) => [0, 0, KIND.maw, 0, 2100 + 75 * j, i / NA + low]); }
  for (const low of [0, 1]) { const o2 = V(); F.sheet(NA, 4, (i, j, o) => { const a = low * Math.PI + (i / NA) * Math.PI; hull(0, a, o); rough(0, a, o); inner(0, a, o2); o.lerp(o2, j / 4); o.z -= Math.sin((j / 4) * Math.PI) * 46; return o; }, () => [low, 0, KIND.skin, 0, 5, 1.2 + low * 3], !!low === false); }
  for (const s of [1, -1]) F.sheet(10, 26, (i, j, o) => { const z = lerp(HINGE * 0.42, HINGE + 520, j / 26); hull(z / LONG, 0, o); o.x = (o.x - 26 - 120 * Math.sin((i / 10) * Math.PI) * (1 - j / 26)) * s; o.y = 0; return o; }, (i, j) => { const z = lerp(HINGE * 0.42, HINGE + 520, j / 26); return [(i / 10) * jawOf(z), 0, KIND.maw, 0, z, i / 10]; }, s > 0);
  yield;
  // Baleen, like the pipes of an organ. The feet of them follow the jaw most of the way down.
  const P = 92; for (let k = 0; k < P; k++) { const a = Math.acos(0.985 * (1 - (2 * k) / (P - 1))), edge = 1 - Math.abs(Math.cos(a)), z = 90 + (1 - edge) * 1050 * Math.abs(Math.cos(a)) ** 2, o = inner(z, a, V()), top = o.clone(), l = Math.min(0.9, 0.55 + 0.35 * edge) * (0.9 + 0.1 * Math.sin(k * 2.4)), w = 3.6 + 1.6 * Math.abs(Math.cos(a)); top.y += 18; F.sheet(2, 7, (i, j, q) => q.set(top.x + (i - 1) * w * (1 - 0.55 * (j / 7)), top.y - (j / 7) * Math.max(30, top.y * 1.25), top.z + (i === 1 ? -16 : 8) * (1 - 0.6 * (j / 7)) + 60 * (j / 7) ** 2), (i, j) => [l * (j / 7) * jawOf(z), 0, KIND.baleen, 0, i, j / 7]); }
  yield;
  // The great fins, and two small pairs further back.
  const fin = (z0: number, z1: number, span: number, back: number, thick: number, sway: number, drop: number) => { for (const s of [1, -1]) for (const top of [1, -1]) F.sheet(30, 16, (i, j, o) => { const f = i / 30, k = j / 16, root = hull(lerp(z0, z1, k), 0, o).x * 0.8, lead = z0 * LONG + back * f ** 1.5, chord = (z1 - z0) * LONG * (1 - f) ** 0.62 * (1 - 0.25 * Math.sin(f * Math.PI)) + 60 * (1 - f), z = lead + chord * k, bulge = Math.sqrt(Math.max(0, Math.sin(k ** 0.6 * Math.PI))); o.set((root + span * f) * s, -drop + top * thick * bulge * (1 - f * 0.85), z); return o; }, (i, j) => [0, (i / 30) * sway, KIND.fin, 0, j / 16, i / 30], s * top < 0); };
  fin(FIN.z0, FIN.z1, FIN.span, FIN.back, FIN.thick, 1, 170); yield;
  fin(0.5, 0.56, 1150, 900, 30, 0.42, 90); fin(0.73, 0.765, 620, 600, 18, 0.26, 40);
  // Flukes, level, like a whale's: it goes up and down, not from side to side.
  for (const s of [1, -1]) for (const top of [1, -1]) F.sheet(22, 10, (i, j, o) => { const f = i / 22, k = j / 10, lead = 0.905 * LONG + 1500 * f ** 0.8, ch = lerp(1150, 40, f ** 0.75) * (1 - 0.35 * Math.exp(-(((f) / 0.12) ** 2)) * (k > 0.5 ? 1 : 0)); return o.set(1750 * Math.sin(f * 1.5) * s, top * 34 * (1 - f * 0.9) * Math.sqrt(Math.max(0, Math.sin(k ** 0.6 * Math.PI))), lead + ch * k); }, (i, j) => [0, 0, KIND.fin, (i / 22) * 0.5, j / 10, i / 22], s * top < 0);
  yield;
  // Down its back, spires with a web between them: this is the part people call the cathedral.
  const S = 34, tip = (k: number, o: V3) => { const t = k / (S - 1), u = lerp(0.155, 0.9, t), h = 650 * Math.sin(Math.min(1, t * 2.6 + 0.16) * 1.57) * (1 - t) ** 0.75 + 70; hull(u, Math.PI / 2, o); return { h, lean: 0.62 + 0.4 * t, u }; };
  for (let k = 0; k < S; k++) { const o = V(), T = tip(k, o), tall = T.h * (k % 3 === 0 ? 1.28 : 0.94), r0 = 30 * (0.35 + 0.65 * (T.h / 700)); F.sheet(7, 8, (i, j, q) => { const f = j / 8, a = (i / 7) * TAU, r = r0 * (1 - f) ** 0.8 * (1 + 0.5 * Math.exp(-(((f - 0.1) / 0.1) ** 2))); return q.set(Math.cos(a) * r, o.y - 20 + tall * f, o.z + Math.sin(a) * r * 1.7 + T.lean * tall * f * f * 0.9); }, (i, j) => [0, 0, KIND.bone, 0.05 * (j / 8), i / 7, j / 8], true); }
  const o1 = V(), o2 = V(); F.sheet((S - 1) * 4, 6, (i, j, q) => { const k = Math.min(S - 1.001, i / 4), a = Math.floor(k), f = k - a, A = tip(a, o1), B = tip(a + 1, o2), sag = 1 - 0.34 * Math.sin(f * Math.PI), h = lerp(A.h, B.h, f) * sag * 0.86, g = j / 6; return q.set(0, lerp(o1.y, o2.y, f) - 20 + h * g, lerp(o1.z, o2.z, f) + lerp(A.lean, B.lean, f) * h * g * g * 0.9); }, (i, j) => [0, 0, KIND.fin, 0.05 * (j / 6), (i / 4) % 1, 0.3 + 0.7 * (j / 6)]);
  yield;
  // Feelers off the chin and the brow, trailing.
  for (const [x, u, l, y] of [[-0.62, 0.03, 2300, -1], [0.62, 0.03, 2300, -1], [-0.3, 0.018, 1500, -1], [0.3, 0.018, 1500, -1], [-0.55, 0.105, 2900, 1], [0.55, 0.105, 2900, 1]] as const) { const o = V(); hull(u, y > 0 ? Math.acos(x) : -Math.acos(x), o); F.sheet(6, 30, (i, j, q) => { const f = j / 30, a = (i / 6) * TAU, r = 20 * (1 - f * 0.82) + 26 * Math.exp(-(((f - 0.985) / 0.02) ** 2)); return q.set(o.x + Math.cos(a) * r + Math.sign(x) * 520 * f ** 0.7, o.y + Math.sin(a) * r + y * 330 * Math.sin(Math.min(1, f * 1.6) * 1.57), o.z + l * f); }, (i, j) => [y < 0 ? jawOf(o.z) * (1 - j / 30) : 0, 0, KIND.feeler, (j / 30) ** 1.3, j / 30, i / 6], false); }
  // Barnacles, in villages. Somebody lives in every one of them.
  const r = new Rng(0xba12), villages: V3[] = [], q = V(), n = V(), a1 = V(), b1 = V();
  for (const [u0, a0, c, wide] of [[0.098, 1.05, 34, 0.012], [0.12, 2.2, 46, 0.016], [0.185, 1.2, 40, 0.015], [0.245, 2.35, 54, 0.02], [0.3, 0.75, 36, 0.016], [0.405, 1.9, 46, 0.02], [0.47, 0.5, 26, 0.016], [0.56, 2.5, 26, 0.018], [0.085, -0.62, 20, 0.01], [0.27, -2.5, 30, 0.02]] as const) {
    villages.push(hull(u0, a0, V()));
    for (let k = 0; k < c; k++) {
      const g = Math.sqrt(k / c), th = k * 2.4, u = u0 + Math.cos(th) * g * wide, a = a0 + (Math.sin(th) * g * wide * LONG) / (wideAt(u) * WIDE), big = (1 - g) * 30 + r.range(12, 30), h = big * r.range(0.9, 2.1), seed = r.range(0, 99);
      hull(u, a, q); rough(u, a, q); hull(u + 0.002, a, a1).sub(hull(u - 0.002, a, b1)); const e1 = a1.clone().normalize(); hull(u, a + 0.02, a1).sub(hull(u, a - 0.02, b1)); n.crossVectors(a1, e1).normalize(); if (n.dot(V(Math.cos(a), Math.sin(a), 0)) < 0) n.negate(); const e2 = n.clone().cross(e1).normalize(), base = q.clone().addScaledVector(n, -8), tilt = r.range(-0.25, 0.25), prof = [[1, 0], [0.86, 0.32], [0.66, 0.7], [0.5, 1], [0.38, 0.97], [0.3, 0.6]] as const;
      F.sheet(10, 5, (i, j, o) => { const kk = Math.min(4, Math.floor(j)), f = j - kk, R = lerp(prof[kk]![0], prof[kk + 1]![0], f) * big, H = lerp(prof[kk]![1], prof[kk + 1]![1], f) * h, t = (i / 10) * TAU, rr = R * (1 + 0.1 * Math.cos(t * 5)); return o.copy(base).addScaledVector(n, H).addScaledVector(e1, Math.cos(t) * rr + tilt * H).addScaledVector(e2, Math.sin(t) * rr); }, (i, j) => [a < 0 || a > Math.PI ? jawOf(u * LONG) : 0, 0, KIND.barnacle, 0, (i / 10) * TAU * big * 0.8 + Math.floor(seed) * 1000, j > 3 ? -5 : prof[Math.round(j)]![1] * h], true);
    }
    yield;
  }
  const pack = (f: Flesh) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3)); g.setAttribute('aBody', new THREE.Float32BufferAttribute(f.b, 4)); g.setAttribute('aSt', new THREE.Float32BufferAttribute(f.s, 2)); g.setIndex(f.i); return g; };
  const E = new Flesh(); for (const s of [1, -1] as const) { const c = eyeAt(s), n0 = V(); const at0 = E.count, W = 40, H = 24; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const lat = (j / H) * Math.PI * 0.62, lon = (i / W) * TAU; n0.set(Math.cos(lat) * s, Math.sin(lat) * Math.sin(lon), Math.sin(lat) * Math.cos(lon)); E.vert(c.clone().addScaledVector(n0, EYE.r), n0, 0, 0, s, 0, 0, 0); } for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = at0 + j * (W + 1) + i, k = o + W + 1; if (s < 0) E.i.push(o, k, o + 1, o + 1, k, k + 1); else E.i.push(o, o + 1, k, k, o + 1, k + 1); } }
  return (form = { body: pack(F), eyes: pack(E), villages });
}
const share = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k]!; o.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize)); } o.setIndex(new THREE.BufferAttribute(g.index!.array, 1)); return o; };

/** Bends a straight body to its spine. Everything that is part of the animal goes through this. */
export const BEND = /* glsl */ `
  attribute vec4 aBody; attribute vec2 aSt; uniform highp sampler2D uSpine; uniform vec4 uForm; uniform vec4 uMove; // size and fatness, length, - ; jaw, time, flap
  varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody; vec3 bP, bN;
  void bend() {
    vec3 p = position, n = normal; vSt = aSt; vBody = aBody; vB = p; vBN = n;
    float j = aBody.x * uMove.x, c = cos(j), s = sin(j); vec2 h = p.yz - vec2(0.0, ${HINGE.toFixed(1)}); p.yz = vec2(c * h.x + s * h.y, -s * h.x + c * h.y) + vec2(0.0, ${HINGE.toFixed(1)}); n.yz = vec2(c * n.y + s * n.z, -s * n.y + c * n.z);
    float f = max(aBody.y, 0.0); p.y += sin(uMove.z - f * 1.5) * 760.0 * f * sqrt(f) + 210.0 * f * f;
    float w = aBody.w; p.xy += vec2(sin(uMove.y * 0.43 + p.z * 0.0021 + p.x * 0.01), sin(uMove.y * 0.31 + p.z * 0.0027)) * 240.0 * w;
    p.xy *= uForm.x * uForm.y; p.z *= uForm.x; float k = clamp(p.z / uForm.z, 0.0, 1.0) * ${(NODES - 1).toFixed(1)}, i = min(floor(k), ${(NODES - 2).toFixed(1)}), g = k - i; int a = int(i);
    vec4 o0 = texelFetch(uSpine, ivec2(a, 0), 0), o1 = texelFetch(uSpine, ivec2(a + 1, 0), 0); vec3 r = normalize(mix(texelFetch(uSpine, ivec2(a, 1), 0).xyz, texelFetch(uSpine, ivec2(a + 1, 1), 0).xyz, g)), u = normalize(mix(texelFetch(uSpine, ivec2(a, 2), 0).xyz, texelFetch(uSpine, ivec2(a + 1, 2), 0).xyz, g)), b = cross(r, u);
    float over = p.z - clamp(p.z, 0.0, uForm.z); bP = mix(o0.xyz, o1.xyz, g) + r * p.x + u * p.y + b * over; bN = normalize(r * n.x + u * n.y + b * n.z);
  }`;

export interface Mood {
  /** 0 shut to 1 as wide as it goes. */ jaw: number;
  /** How bright it is just being itself; how bright a pulse, and how far down the body it has got, metres; how gold all of it is. */ glow: number; pulse: number; front: number; joy: number;
  /** 0 open to 1 shut. */ blink: number; /** How wide the pupil is, 0 to 1. */ wide: number;
}
/** One of them: a body, a spine, and what sort of mood it is in. The group's own axes are metres round wherever it is hung. */
export class Beast {
  readonly group = new THREE.Group(); readonly mood: Mood = { jaw: 0, glow: 0.5, pulse: 0, front: 0, joy: 0, blink: 0, wide: 0.3 };
  /** Places along the spine and which way is right and up there, nose first. Write to these, then `settle`. */
  readonly at: V3[] = Array.from({ length: NODES }, () => V()); readonly right: V3[] = Array.from({ length: NODES }, () => V(1, 0, 0)); readonly up: V3[] = Array.from({ length: NODES }, () => V(0, 1, 0));
  readonly gaze: readonly [V3, V3] = [V(1, 0, 0), V(-1, 0, 0)];
  readonly long: number; flap = 0;
  private data = new Float32Array(NODES * 3 * 4); private tex = new THREE.DataTexture(this.data, NODES, 3, THREE.RGBAFormat, THREE.FloatType);
  readonly u: Record<string, THREE.IUniform>; private bin: { dispose(): void }[] = [this.tex];
  constructor(world: World, lit: LitUniforms, f: { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry } | null, readonly size = 1, readonly fat = 1) {
    this.long = LONG * size; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.u = { uSpine: { value: this.tex }, uForm: { value: new THREE.Vector4(size, fat, this.long, 0) }, uMove: { value: new THREE.Vector4() }, uLume: { value: new THREE.Vector4() }, uDetail: { value: world.tex.detail }, uGazeR: { value: this.gaze[0] }, uGazeL: { value: this.gaze[1] }, uLook: { value: new THREE.Vector4() } };
    if (!f) return; const body = share(f.body), eyes = share(f.eyes), skin = skinMat(lit, this.u), ball = eyeMat(lit, this.u);
    for (const [g, m] of [[body, skin], [eyes, ball]] as const) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; this.group.add(q); this.bin.push(g, m); }
  }
  /** Lays the spine along a line of places, tail pulled after the nose. `lean` rolls it over, radians. */
  settle(time: number, lean: (k: number) => number = () => 0, sky = V(0, 1, 0)) {
    const t = V(), D = this.data, m = this.mood;
    for (let i = 0; i < NODES; i++) {
      t.copy(this.at[Math.min(NODES - 1, i + 1)]!).sub(this.at[Math.max(0, i - 1)]!).normalize(); const r = this.right[i]!, u = this.up[i]!;
      r.crossVectors(sky, t); if (r.lengthSq() < 1e-4) r.set(1, 0, 0); r.normalize(); u.crossVectors(t, r); const a = lean(i / (NODES - 1)), c = Math.cos(a), s = Math.sin(a), x = r.x, y = r.y, z = r.z; r.multiplyScalar(c).addScaledVector(u, s); u.multiplyScalar(c); u.x -= x * s; u.y -= y * s; u.z -= z * s;
      const p = this.at[i]!; D.set([p.x, p.y, p.z, 0], i * 4); D.set([r.x, r.y, r.z, 0], (NODES + i) * 4); D.set([u.x, u.y, u.z, 0], (NODES * 2 + i) * 4);
    }
    this.tex.needsUpdate = true; (this.u.uMove!.value as THREE.Vector4).set(m.jaw * 0.62, time % 5000, this.flap, 0); (this.u.uLume!.value as THREE.Vector4).set(m.glow, m.pulse, m.front, m.joy); (this.u.uLook!.value as THREE.Vector4).set(m.blink, m.wide, 0, 0);
  }
  /** A straight-body point, bent. */
  place(p: V3, out: V3): V3 { const z = p.z * this.size, k = clamp(z / this.long, 0, 1) * (NODES - 1), i = Math.min(NODES - 2, Math.floor(k)), f = k - i, w = this.size * this.fat; t0.lerpVectors(this.right[i]!, this.right[i + 1]!, f); t1.lerpVectors(this.up[i]!, this.up[i + 1]!, f); out.lerpVectors(this.at[i]!, this.at[i + 1]!, f); return out.addScaledVector(t0, p.x * w).addScaledVector(t1, p.y * w).addScaledVector(t2.crossVectors(t0, t1), z - clamp(z, 0, this.long)); }
  /** And back again: about where a point is on the straight body, by the nearest bit of spine. */
  unplace(p: V3, out: V3): V3 {
    let b = 0, bd = Infinity; for (let i = 0; i < NODES; i++) { const d = this.at[i]!.distanceToSquared(p); if (d < bd) { bd = d; b = i; } }
    const i = clamp(b, 1, NODES - 2), ax = t2.copy(this.at[i + 1]!).sub(this.at[i - 1]!), l = ax.length() || 1; ax.divideScalar(l); const q = t0.copy(p).sub(this.at[b]!), dz = q.dot(ax); let z = (b / (NODES - 1)) * this.long + dz; if (b > 0 && b < NODES - 1) z = clamp(z, 0, this.long);
    const w = this.size * this.fat; return out.set(q.dot(this.right[b]!) / w, q.dot(this.up[b]!) / w, z / this.size);
  }
  /** Metres from a point to the skin, near enough, fins and all. */
  gap(p: V3): number {
    const q = this.unplace(p, t3), u = q.z / LONG, k = clamp(u, 0, 1), w = wideAt(k) * WIDE + 60, open = Math.sin(this.mood.jaw * 0.62) * Math.max(0, HINGE - q.z), h = q.y > 0 ? highAt(k) * WIDE + 60 : deepAt(k) * WIDE + 40 + open;
    const r = Math.hypot(q.x / w, q.y / h), round = (r - 1) * Math.min(w, h), end = Math.max(-q.z, q.z - LONG, 0), body = end > 0 ? Math.hypot(Math.max(round, 0), end) : round;
    const ax = Math.abs(q.x), f = clamp((ax - w * 0.8) / FIN.span, 0, 1), z0 = FIN.z0 * LONG + FIN.back * f ** 1.5, z1 = z0 + (FIN.z1 - FIN.z0) * LONG * (1 - f) ** 0.62, fy = flap(f, this.flap) - 170, wing = Math.max(ax - w * 0.8 - FIN.span, z0 - q.z, q.z - z1, Math.abs(q.y - fy) - FIN.thick - 40);
    const spire = Math.max(Math.abs(q.x) - 70, 0.15 * LONG - q.z, q.z - 0.92 * LONG, q.y - highAt(k) * WIDE - 800 * (1 - k)); return Math.min(body, wing, q.y > 0 ? spire : Infinity) * this.size;
  }
  dispose() { this.group.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
const t0 = V(), t1 = V(), t2 = V(), t3 = V();

function skinMat(lit: LitUniforms, u: Record<string, THREE.IUniform>) {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), lit, {
    key: 'long-animal', uniforms: u, vertPars: BEND, vertNormal: 'bend(); objectNormal = bN;', vertBegin: 'transformed = bP;',
    fragPars: /* glsl */ `varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody; uniform sampler2D uDetail; uniform vec4 uLume, uMove, uForm; vec3 aGlow = vec3(0.0); float aH = 0.0, aR = 0.6;
      float slash(vec2 p, vec2 a, vec2 b, float w) { vec2 d = b - a, q = p - a; float t = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return smoothstep(w, w * 0.25, length(q - d * t) / (0.25 + 0.75 * sin(3.1416 * t))); }
      float cell(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5); }`,
    color: /* glsl */ `{
      float kd = floor(vBody.z + 0.5), far = length(vViewPosition) / uForm.x, z = vB.z; vec3 bn = normalize(vBN); float top = abs(bn.y);
      vec2 q = mix(vec2(z, vB.y), vec2(z, vB.x), step(0.7, top)); vec4 d0 = texture2D(uDetail, q / 5200.0), d1 = texture2D(uDetail, q / 830.0 + 0.3), d2 = texture2D(uDetail, q / 140.0), d3 = texture2D(uDetail, q / 23.0); float f2 = smoothstep(16000.0, 3000.0, far), f3 = smoothstep(2600.0, 500.0, far);
      // A wave of light going down it, and a slow one that is always there.
      float w = z - uLume.z, pulse = uLume.y * (smoothstep(-2600.0, 0.0, w) * smoothstep(420.0, 0.0, w)), idle = 0.5 + 0.5 * sin(z * 0.0011 - uMove.y * 0.5 + d0.r * 5.0), on = uLume.x * (0.25 + 0.75 * idle * idle) + pulse * 3.2; vec3 cold = mix(vec3(0.05, 0.62, 0.95), vec3(0.38, 0.2, 1.0), smoothstep(0.35, 0.65, d0.g * 0.6 + d1.r * 0.4)), lume = mix(cold, vec3(1.0, 0.62, 0.2), uLume.w), base;
      if (kd < 0.5) {
        float a = vSt.y, s = sin(a), belly = smoothstep(0.02, -0.5, s + (d1.r - 0.5) * 0.55 + (d0.r - 0.5) * 0.4);
        base = mix(vec3(0.018, 0.035, 0.062), vec3(0.052, 0.09, 0.125), clamp(d0.r * 0.7 + d1.r * 0.7 - 0.25, 0.0, 1.0)); base = mix(base, vec3(0.42, 0.4, 0.36) * (0.65 + 0.5 * d1.r), belly * 0.9);
        // Pale mottles in rows, as on some sharks, and old wounds.
        vec2 g = vec2(z / 210.0, a * 9.0 + sin(z * 0.004) * 0.4), c = fract(g) - 0.5; float h = cell(g), dot0 = smoothstep(0.34, 0.2, length(c + (h - 0.5) * 0.3) / (0.5 + 0.7 * h)) * smoothstep(-0.1, 0.35, s); base = mix(base, vec3(0.3, 0.38, 0.42), dot0 * 0.42);
        vec2 m = vec2(z, a * 700.0); float sc = max(max(slash(m, vec2(1500.0, 1450.0), vec2(2900.0, 1050.0), 34.0), slash(m, vec2(1620.0, 1330.0), vec2(2950.0, 940.0), 26.0)), max(slash(m, vec2(1780.0, 1220.0), vec2(2900.0, 850.0), 30.0), max(slash(m, vec2(5200.0, 500.0), vec2(6900.0, 900.0), 44.0), slash(m, vec2(3800.0, 1700.0), vec2(4500.0, 2100.0), 36.0)))); sc = max(sc, slash(m, vec2(700.0, 1900.0), vec2(1500.0, 1650.0), 24.0)); base = mix(base, vec3(0.5, 0.36, 0.36) * (0.7 + 0.5 * d2.r), sc * 0.75);
        base *= 0.72 + 0.56 * mix(0.5, d2.r, f2) ; base *= 0.8 + 0.4 * mix(0.5, d3.r, f3); float crust = smoothstep(0.63, 0.72, d1.r * 0.6 + d2.g * 0.4) * (1.0 - belly) * f2; base = mix(base, vec3(0.26, 0.25, 0.2), crust * 0.6);
        aH = (d1.r * 40.0 + d2.r * 9.0 * f2 + d3.r * 1.6 * f3 - sc * 22.0 + crust * 8.0); aR = mix(0.42, 0.7, d2.r) + sc * 0.1;
        // Lamps along the lines of it, and writing, or something like writing, between them.
        float line = smoothstep(0.5, 0.0, abs(fract(a * 2.2 + sin(z * 0.0009) * 0.35) - 0.5) * 12.0), bz = z / 74.0, bh = cell(vec2(bz, floor(a * 2.2 + sin(z * 0.0009) * 0.35))), bead = smoothstep(0.16 + 0.3 * bh, 0.05, length(vec2(fract(bz) - 0.5, (fract(a * 2.2 + sin(z * 0.0009) * 0.35) - 0.5) * 5.6))) * smoothstep(0.38, 0.6, d0.r + 0.25 * bh), swirl = abs(fract(d0.r * 5.0 + d1.g * 0.5 + d1.r * 0.6) - 0.5), veil = smoothstep(0.075, 0.0, swirl) * smoothstep(0.44, 0.58, d0.b + 0.12 * sin(z * 0.002));
        aGlow = lume * on * (bead * 2.8 + line * 0.07 + veil * (0.75 + 1.5 * pulse)) * (1.0 - 0.75 * belly) * smoothstep(80.0, 700.0, z);
        aGlow += lume * pulse * 0.09;
      } else if (kd < 1.5) {
        float ray = abs(fract(vSt.y * 0.5 + vSt.x * 9.0) - 0.5), rib = smoothstep(0.16, 0.05, ray), edge = smoothstep(0.7, 1.0, vSt.y) + smoothstep(0.84, 1.0, vSt.x) * 0.7;
        base = mix(vec3(0.02, 0.045, 0.085), vec3(0.11, 0.075, 0.17), smoothstep(0.1, 1.0, vSt.y)) * (0.7 + 0.6 * d1.r) + rib * 0.02; aH = rib * 16.0 + d2.r * 7.0 * f2; aR = 0.45;
        float spots = smoothstep(0.3, 0.12, length(fract(vec2(vSt.x * 7.0, vSt.y * 26.0)) - 0.5)) * step(0.55, cell(vec2(vSt.x * 7.0, vSt.y * 26.0) + 0.0)); aGlow = lume * on * (0.05 + spots * 1.5 + rib * 0.13 + clamp(edge, 0.0, 1.0) * 0.5);
      } else if (kd < 2.5) {
        base = mix(vec3(0.13, 0.035, 0.07), vec3(0.36, 0.13, 0.17), d2.r * 0.6 + d3.r * 0.4); aH = d1.r * 30.0 + d2.r * 14.0 * f2; aR = 0.28; float deep = smoothstep(500.0, 2500.0, vSt.x), low = step(1.0, vSt.y), ridge = 0.5 + 0.5 * cos(vSt.x * 0.036);
        // Fires, a long way down, and the lights in its gums.
        aGlow = mix(vec3(0.012, 0.004, 0.016), vec3(2.4, 0.95, 0.28), deep * deep * deep) * (0.3 + uMove.x) * (0.3 + 1.1 * d1.r) * (1.0 - low * 0.35) * (0.55 + 0.45 * ridge); vec2 gc = vec2(vSt.x / 120.0, vSt.y * 26.0); aGlow += lume * smoothstep(0.24, 0.1, length(fract(gc) - 0.5)) * step(0.62, cell(gc)) * 1.3 * uMove.x * (1.0 - deep); base *= 1.0 - 0.45 * (1.0 - ridge) * (1.0 - low);
      } else if (kd < 3.5) {
        base = mix(vec3(0.15, 0.15, 0.14), vec3(0.4, 0.38, 0.34), d3.r) * (0.7 + 0.3 * sin(vSt.x * 0.9)) * (0.55 + 0.45 * smoothstep(0.0, 30.0, vSt.y)); if (vSt.y < -1.0) { base = vec3(0.02); aGlow = vec3(1.4, 0.75, 0.25); }
        else { vec2 g = vec2(vSt.x / 9.0, vSt.y / 8.0), c = abs(fract(g) - 0.5); float lit = step(0.74, cell(g + 7.0)) * smoothstep(0.24, 0.17, c.x) * smoothstep(0.32, 0.25, c.y) * step(0.7, g.y), n0 = cell(g + 31.0); aGlow = mix(vec3(3.4, 1.7, 0.55), vec3(1.3, 2.2, 2.6), step(0.86, n0)) * lit * (0.5 + n0); } aR = 0.9;
      } else if (kd < 4.5) { base = mix(vec3(0.75, 0.62, 0.45), vec3(0.3, 0.24, 0.26), vSt.y) * (0.6 + 0.7 * d3.r); aGlow = mix(vec3(0.2, 0.1, 0.05), lume * 1.6, smoothstep(0.86, 1.0, vSt.y)) * uMove.x; aR = 0.5; }
      else if (kd < 5.5) { base = mix(vec3(0.3, 0.29, 0.26), vec3(0.6, 0.57, 0.5), vSt.y) * (0.6 + 0.6 * d2.r); aGlow = lume * on * smoothstep(0.6, 1.0, vSt.y) * 1.1; aH = d3.r * 5.0; }
      else { base = vec3(0.05, 0.05, 0.09); aGlow = lume * on * (smoothstep(0.965, 0.98, vSt.x) * 5.0 + smoothstep(0.3, 0.1, abs(fract(vSt.x * 14.0) - 0.5)) * 0.6); }
      diffuseColor.rgb = base; }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(aH), dFdy(aH)); vec3 nn = abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2) * uForm.x; float ln = length(nn); if (ln > 1e-12) normal = nn / ln; }`,
    rough: 'roughnessFactor = aR;',
    // Skin that thick still lets a little light round the edges.
    emissive: 'totalEmissiveRadiance += aGlow; { float e = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += vec3(0.012, 0.035, 0.06) * e * e * (0.6 + uLume.y); }',
  });
}
/** A gold eye with a level slot in it, wet, that goes round to look at things. */
function eyeMat(lit: LitUniforms, u: Record<string, THREE.IUniform>) {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.12 }), lit, {
    key: 'long-eye', uniforms: u, vertPars: BEND, vertNormal: 'bend(); objectNormal = bN;', vertBegin: 'transformed = bP;',
    fragPars: 'varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody; uniform sampler2D uDetail; uniform vec3 uGazeR, uGazeL; uniform vec4 uLook, uLume; vec3 eG = vec3(0.0); float eR = 0.1;',
    color: /* glsl */ `{
      vec3 n = normalize(vBN), g = normalize(vBody.z > 0.0 ? uGazeR : uGazeL), side = normalize(cross(vec3(0.0, 1.0, 0.0), g) + vec3(0.0, 0.0, 1e-4)), up = cross(g, side); float along = dot(n, g); vec2 e = vec2(dot(n, side), dot(n, up)); float r = length(e), a = atan(e.y, e.x + 1e-5); if (along < 0.0) r = 2.0;
      vec3 white = mix(vec3(0.1, 0.15, 0.2), vec3(0.03, 0.045, 0.08), smoothstep(0.5, 0.95, r)); float vein = texture2D(uDetail, n.yz * 1.7).r; white *= 0.7 + 0.6 * vein;
      float fib = texture2D(uDetail, vec2(a * 0.955, r * 0.18)).r, fib2 = texture2D(uDetail, vec2(a * 2.865, r * 0.5 + 0.4)).r; vec3 iris = mix(vec3(0.95, 0.5, 0.08), vec3(0.1, 0.42, 0.4), smoothstep(0.2, 0.52, r)) * (0.35 + 1.1 * fib) * (0.7 + 0.6 * fib2); iris *= 1.0 - 0.75 * smoothstep(0.47, 0.55, r);
      float w = mix(0.055, 0.2, uLook.y), pupil = smoothstep(1.05, 0.93, length(vec2(e.x / 0.3, e.y / w)));
      vec3 c = mix(white, iris, smoothstep(0.575, 0.55, r)); float in0 = smoothstep(0.575, 0.5, r) * (1.0 - pupil); c = mix(c, vec3(0.002), pupil);
      eG = iris * in0 * (0.16 + 0.5 * uLume.y + 0.12 * uLume.x) + vec3(0.02, 0.06, 0.1) * pupil * 0.3;
      // Lids: from above, mostly.
      float lid = mix(0.62 + 0.1 * uLook.y, -0.35, uLook.x), low = mix(-0.6, -0.42, uLook.x), bow = 0.32 * n.z * n.z, cover = max(smoothstep(lid - bow - 0.012, lid - bow + 0.012, n.y), smoothstep(low + bow + 0.012, low + bow - 0.012, n.y)); vec3 skin = vec3(0.03, 0.05, 0.075) * (0.6 + 0.9 * texture2D(uDetail, vec2(n.z * 0.7, n.y * 5.0)).r); c = mix(c, skin, cover); eG *= 1.0 - cover; eR = mix(0.07, 0.6, cover); eG += skin * 0.02;
      float rim = smoothstep(0.05, 0.0, abs(n.y - lid + bow)) * (1.0 - cover); c *= 1.0 - 0.7 * rim; diffuseColor.rgb = c; }`,
    rough: 'roughnessFactor = eR;', emissive: 'totalEmissiveRadiance += eG;',
  });
}
