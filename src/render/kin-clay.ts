import * as THREE from 'three';
import { Frame } from './figure-pose';
import type { BodyPart } from './figure-load';

/**
 * What the peoples are made of. A dressed body from the wardrobe is pulled to other proportions bone by bone, so it walks, sits, falls and
 * comes apart like anybody's; whatever nobody else has (heads, tails, plates, feathers) is modelled here and hung on the same bones.
 * Everything in the pattern's axes: feet at 0, facing -z, right hand on +x, metres.
 */
export type V3 = readonly [number, number, number];
/** Parts past the ones in figures.ts. */
export const PART = { hide: 10, second: 11, horn: 12, eye: 13, metal: 14, sash: 15, glow: 16, mouth: 17, vane: 18, panel: 19, dark: 20 } as const;
/** Bones past the usual ones: two pairs of two, for more arms or for a tail. Their numbers are where their rows are. */
export const EXTRA = [29, 30, 31, 32] as const;
export type Hold = readonly (readonly [bone: number, weight: number])[];
type Held = number | Hold | ((x: number, y: number, z: number) => Hold);
export interface Touch { part: number; on: Held; /** Bits: who of them has this. 1 2 4 8 by the head, 16 32 64 128 by what they wear. 0 everybody. */ who?: number; /** How far it blows about, 0 to 1. */ sway?: number | ((t: number) => number); /** Goes with the jaw. */ talk?: number | ((x: number, y: number, z: number) => number); shade?: number }

export const v = {
  add: (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mix: (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul: (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]), unit: (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
};

export class Clay {
  P: number[] = []; N: number[] = []; U: number[] = []; B: number[] = []; H: number[] = []; K: number[] = []; I: number[] = [];
  /** 0 close, 1 across the street, 2 far off. */
  constructor(readonly lod: number) {}
  get n() { return this.P.length / 4; }
  /** Fewer sides for those further off. */
  few(n: number, least = 3) { return Math.max(least, Math.round(n * [1, 0.6, 0.34][this.lod]!)); }
  point(p: V3, n: V3, u: number, w: number, T: Touch, t = 0) {
    this.P.push(p[0], p[1], p[2], T.part); this.N.push(n[0], n[1], n[2]); this.U.push(u, w);
    const h = typeof T.on === 'number' ? [[T.on, 1] as const] : typeof T.on === 'function' ? T.on(p[0], p[1], p[2]) : T.on;
    let s = 0; for (let i = 0; i < 4; i++) s += h[i]?.[1] ?? 0;
    for (let i = 0; i < 4; i++) { this.B.push(h[i]?.[0] ?? 0); this.H.push((h[i]?.[1] ?? 0) / s); }
    this.K.push(T.who ?? 0, T.shade ?? 1, typeof T.sway === 'function' ? T.sway(t) : T.sway ?? 0, typeof T.talk === 'function' ? T.talk(p[0], p[1], p[2]) : T.talk ?? 0);
    return this.n - 1;
  }
  tri(a: number, b: number, c: number) { this.I.push(a, b, c); }
  /** A grid of points already put, `w` across. */
  private skin(at: number, w: number, h: number) { for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) { const a = at + j * w + i; this.I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } }
  /** A round thing along a path: horns, tails, arms, necks. Radii per point, wide and deep; `up` is which way "deep" looks. */
  tube(path: readonly V3[], rad: readonly (number | readonly [number, number])[], T: Touch, o: { n?: number; up?: V3; flat?: boolean; smooth?: number; caps?: boolean } = {}) {
    const n = this.few(o.n ?? 10), S = o.smooth && this.lod < 2 ? this.few(o.smooth, 2) : 1, pts: V3[] = [], rs: [number, number][] = [], R = rad.map((r) => (typeof r === 'number' ? [r, r] : r) as [number, number]);
    for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k < S; k++) {
      const t = k / S, a = path[Math.max(0, i - 1)]!, b = path[i]!, c = path[i + 1]!, d = path[Math.min(path.length - 1, i + 2)]!, t2 = t * t, t3 = t2 * t;
      pts.push([0, 1, 2].map((q) => 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * t2 + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * t3)) as unknown as V3);
      const e = t * t * (3 - 2 * t); rs.push([R[i]![0] + (R[i + 1]![0] - R[i]![0]) * e, R[i]![1] + (R[i + 1]![1] - R[i]![1]) * e]);
    }
    pts.push(path[path.length - 1]!); rs.push(R[R.length - 1]!);
    const at = this.n, L = pts.length; let up: V3 = o.up ?? [0, 0, -1];
    for (let j = 0; j < L; j++) {
      const d = v.unit(v.sub(pts[Math.min(L - 1, j + 1)]!, pts[Math.max(0, j - 1)]!)); let x = v.cross(d, up); if (v.len(x) < 0.02) x = v.cross(d, [0.3, 0.9, 0.2]); x = v.unit(x); const y = (up = v.unit(v.cross(x, d)));
      const slope = (rs[Math.max(0, j - 1)]![0] - rs[Math.min(L - 1, j + 1)]![0]) / Math.max(1e-4, v.len(v.sub(pts[Math.min(L - 1, j + 1)]!, pts[Math.max(0, j - 1)]!)));
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), [rx, ry] = rs[j]!; this.point(v.add(v.add(pts[j]!, x, c * rx), y, s * ry), v.unit(v.add(v.add(v.mul(x, c * ry), y, s * rx), d, slope * Math.min(rx, ry))), i / n, j / (L - 1), T, j / (L - 1)); }
    }
    this.skin(at, n + 1, L);
    if (o.caps !== false) for (const j of [0, L - 1]) { const e = j ? 1 : -1, d = v.unit(v.sub(pts[j]!, pts[j ? j - 1 : 1]!)), c = this.point(v.add(pts[j]!, d, Math.min(...rs[j]!) * 0.5), d, 0.5, j ? 1 : 0, T, j ? 1 : 0); if (rs[j]![0] > 2e-3) for (let i = 0; i < n; i++) this.tri(c, at + j * (n + 1) + i, at + j * (n + 1) + i + 1); void e; }
    return this;
  }
  /** A leaf, a feather, a fin: from `root` along `dir`, its face towards `face`, bending that way by `curl` (radians over its length). `form` is half its width along it. */
  leaf(root: V3, dir: V3, face: V3, len: number, form: (t: number) => number, T: Touch, o: { curl?: number; cup?: number; n?: number; m?: number } = {}) {
    const m = this.few(o.m ?? 6, 2), n = this.lod === 0 ? o.n ?? 2 : 1, at = this.n; let d = v.unit(dir), f = v.unit(v.add(face, d, -v.dot(face, d))), p = root; const x = v.unit(v.cross(d, f)), c = o.curl ?? 0;
    for (let j = 0; j <= m; j++) {
      const t = j / m, w = form(t);
      for (let i = 0; i <= n * 2; i++) { const s = i / n - 1, cup = (o.cup ?? 0) * w; this.point(v.add(v.add(p, x, s * w), f, s * s * cup), v.unit(v.add(f, x, -s * 2 * (o.cup ?? 0))), (s + 1) / 2, t, T, t); }
      const a = c / m, q = v.add(v.mul(d, Math.cos(a)), f, Math.sin(a)), g = v.add(v.mul(f, Math.cos(a)), d, -Math.sin(a)); d = v.unit(q); f = v.unit(g); p = v.add(p, d, len / m);
    }
    this.skin(at, n * 2 + 1, m + 1);
    return this;
  }
  /** A sheet through rows of points: frills, shells, webs. */
  sheet(rows: readonly (readonly V3[])[], T: Touch) {
    const at = this.n, h = rows.length, w = rows[0]!.length;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = v.sub(rows[j]![Math.min(w - 1, i + 1)]!, rows[j]![Math.max(0, i - 1)]!), b = v.sub(rows[Math.min(h - 1, j + 1)]![i]!, rows[Math.max(0, j - 1)]![i]!);
      this.point(rows[j]![i]!, v.unit(v.cross(a, b)), i / (w - 1), j / (h - 1), T, j / (h - 1));
    }
    this.skin(at, w, h); return this;
  }
  /** An egg, or part of one: `m` turns and stretches it, `cap` is how much of it there is from the top down, 0 to 1. */
  ball(c: V3, r: V3, T: Touch, o: { n?: number; cap?: number; rot?: V3; pinch?: (t: number, a: number) => number } = {}) {
    const n = this.few(o.n ?? 14, 5), m = this.few((o.n ?? 14) * 0.6 * (o.cap ?? 1), 2), at = this.n, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...((o.rot ?? [0, 0, 0]) as [number, number, number]))), w = new THREE.Vector3();
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const t = (j / m) * Math.PI * (o.cap ?? 1), a = (i / n) * Math.PI * 2, s = Math.sin(t), k = o.pinch?.(j / m, a) ?? 1, x = s * Math.cos(a), y = Math.cos(t), z = s * Math.sin(a);
      w.set(x * r[0] * k, y * r[1] * k, z * r[2] * k).applyQuaternion(q); const p: V3 = [c[0] + w.x, c[1] + w.y, c[2] + w.z];
      w.set(x / r[0], y / r[1], z / r[2]).applyQuaternion(q).normalize(); this.point(p, [w.x, w.y, w.z], i / n, j / m, T, j / m);
    }
    this.skin(at, n + 1, m + 1); return this;
  }
  /** A box with its edges taken off. Half sizes. */
  box(c: V3, h: V3, T: Touch, o: { rot?: V3; bevel?: number; taper?: number } = {}) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...((o.rot ?? [0, 0, 0]) as [number, number, number]))), b = this.lod === 2 ? 0 : Math.min(o.bevel ?? 0.006, ...h.map((x) => x * 0.9)), w = new THREE.Vector3(), put = (p: V3, n: V3, u: number, y: number) => {
      const k = 1 - (o.taper ?? 0) * (0.5 + 0.5 * p[1] / h[1]); w.set(p[0] * k, p[1], p[2] * k).applyQuaternion(q); const a: V3 = [c[0] + w.x, c[1] + w.y, c[2] + w.z]; w.set(...n).applyQuaternion(q); return this.point(a, [w.x, w.y, w.z], u, y, T);
    };
    const quad = (a: number, b1: number, c1: number, d: number) => { this.tri(a, b1, c1); this.tri(b1, d, c1); };
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const e = (a + 1) % 3, f = (a + 2) % 3, id: number[] = [], n: [number, number, number] = [0, 0, 0]; n[a] = s;
      for (const y of [-1, 1]) for (const x of [-1, 1]) { const p: [number, number, number] = [0, 0, 0]; p[a] = s * h[a]!; p[e] = x * (h[e]! - b); p[f] = y * (h[f]! - b); id.push(put(p, n, (x + 1) / 2, (y + 1) / 2)); }
      quad(id[0]!, id[1]!, id[2]!, id[3]!);
      if (b > 0) for (const t of [1, -1]) {
        // The edge shared with the next face round.
        const g: number[] = [], k: [number, number, number] = [0, 0, 0]; k[a] = s * 0.7071; k[e] = t * 0.7071;
        for (const y of [-1, 1]) for (const z of [0, 1]) { const p: [number, number, number] = [0, 0, 0]; p[a] = s * (h[a]! - (z ? b : 0)); p[e] = t * (h[e]! - (z ? 0 : b)); p[f] = y * (h[f]! - b); g.push(put(p, k, 0.02, 0.02)); }
        quad(g[0]!, g[1]!, g[2]!, g[3]!);
      }
    }
    return this;
  }
  /** An eye looking along `d`. What is drawn on it goes by where on its front a point is; lids are paint, and come down with a blink. */
  eye(c: V3, r: number, d: V3, on: Held, o: { n?: number; part?: number; flat?: number; who?: number; long?: number } = {}) {
    const f = v.unit(d), x = v.unit(v.cross([0, 1, 0], v.mul(f, -1))), y = v.unit(v.cross(v.mul(f, -1), x)), n = this.few(o.n ?? 16, 6), m = this.few((o.n ?? 16) * 0.5, 3), at = this.n, T: Touch = { part: o.part ?? PART.eye, on, who: o.who };
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const t = (j / m) * Math.PI * 0.62, a = (i / n) * Math.PI * 2, s = Math.sin(t), e: V3 = [Math.cos(a) * s, Math.sin(a) * s, Math.cos(t)], q = v.add(v.add(v.mul(x, e[0] * (o.long ?? 1)), y, e[1]), f, e[2] * (o.flat ?? 1)), g = v.unit(v.add(v.add(v.mul(x, e[0]), y, e[1]), f, e[2]));
      // Straight ahead is the middle of the picture, and the far side its rim.
      const k = t / (Math.PI * 0.62); this.point(v.add(c, q, r), g, 0.5 + 0.5 * Math.cos(a) * k, 0.5 + 0.5 * Math.sin(a) * k, T);
    }
    this.skin(at, n + 1, m + 1); return this;
  }
  /** Something grown from a distance field. */
  mesh(g: THREE.BufferGeometry, T: Touch) {
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), at = this.n;
    for (let i = 0; i < P.count; i++) this.point([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], 0, 0, T);
    for (const i of g.index!.array) this.I.push(at + i); g.dispose(); return this;
  }
  /** A head, or whatever was modelled round its own middle, put on somebody. */
  put(o: Clay, at: V3, k: number) {
    const n = this.n;
    for (let i = 0; i < o.P.length; i += 4) this.P.push(o.P[i]! * k + at[0], o.P[i + 1]! * k + at[1], o.P[i + 2]! * k + at[2], o.P[i + 3]!);
    for (const [a, b] of [[this.N, o.N], [this.U, o.U], [this.B, o.B], [this.H, o.H], [this.K, o.K]] as const) for (const x of b) a.push(x);
    for (const i of o.I) this.I.push(i + n);
  }
  /** Both sides at once: `s` is 1 on the right and -1 on the left. */
  both(f: (s: 1 | -1) => void) { f(1); f(-1); return this; }
}

/** How a pattern is pulled about. Trunk bones as width, height, depth; limbs as length and girth. */
export interface Build { hips?: V3; spine?: V3; chest?: V3; neck?: V3; cla?: V3; arm?: [number, number]; fore?: [number, number]; hand?: [number, number]; fing?: [number, number]; thigh?: [number, number]; shin?: [number, number]; foot?: V3 }
const ONE: V3 = [1, 1, 1], PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 8, 2, 10, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21];
/** Moves each bone's flesh with it, and says where the joints went. */
export function pull(joints: readonly (readonly number[])[], b: Build) {
  const at = joints as unknown as V3[], M: number[][] = [], to: V3[] = [], diag = (s: V3) => [s[0], 0, 0, 0, s[1], 0, 0, 0, s[2]], mul = (m: number[], p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2], m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2], m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2]];
  const limb = (a: number, c: number, [l, g]: [number, number]) => { const d = v.unit(v.sub(at[c]!, at[a]!)), m: number[] = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push((l - g) * d[i]! * d[j]! + (i === j ? g : 0)); return m; };
  M[0] = diag(b.hips ?? ONE); M[1] = diag(b.spine ?? ONE); M[2] = diag(b.chest ?? ONE); M[3] = diag(b.neck ?? ONE); M[4] = diag(b.neck ?? ONE);
  for (const s of [0, 1]) {
    const C = 5 + s * 5, T = 15 + s * 4; M[C] = diag(b.cla ?? b.chest ?? ONE);
    M[C + 1] = limb(C + 1, C + 2, b.arm ?? [1, 1]); M[C + 2] = limb(C + 2, C + 3, b.fore ?? [1, 1]); M[C + 3] = limb(C + 3, C + 4, b.hand ?? [1, 1]); M[C + 4] = limb(C + 3, C + 4, b.fing ?? b.hand ?? [1, 1]);
    M[T] = limb(T, T + 1, b.thigh ?? [1, 1]); M[T + 1] = limb(T + 1, T + 2, b.shin ?? [1, 1]); M[T + 2] = M[T + 3] = diag(b.foot ?? ONE);
  }
  for (let i = 0; i < at.length; i++) to[i] = i ? v.add(to[PARENT[i]!]!, mul(M[PARENT[i]!]!, v.sub(at[i]!, at[PARENT[i]!]!))) : at[0]!;
  // Soles on the floor.
  const low = to[17]![1] - (b.foot ?? ONE)[1] * at[17]![1]; for (let i = 0; i < to.length; i++) to[i] = [to[i]![0], to[i]![1] - low, to[i]![2]];
  return { M, to, joints: to.map((p) => [...p]), move: (bone: number, p: V3) => v.add(to[bone]!, mul(M[bone]!, v.sub(p, at[bone]!))) };
}
/** Which of a pattern's triangles to leave out. Told the part, the bone that holds it most, and where it is on the pattern. */
export type Snip = (part: number, bone: number, x: number, y: number, z: number) => boolean;

/** Pulls one size of a dressed body into shape, adds what was modelled, and sews it up. */
export function* sew(src: BodyPart, lod: number, P: ReturnType<typeof pull>, snip: Snip | null, add: Clay, short: readonly [number, number] | null = null): Generator<void, THREE.BufferGeometry> {
  const g = src.lods[lod]!, A = g.getAttribute('aAt').array as Float32Array, N = g.getAttribute('normal').array as Int8Array, U = g.getAttribute('uv').array as Uint16Array, B = g.getAttribute('aBone').array as Uint8Array, H = g.getAttribute('aHold').array as Uint8Array, I = g.index!.array, n = A.length / 4;
  const T = n + add.n, pos = new Float32Array(T * 4), nrm = new Int8Array(T * 4), uv = new Uint16Array(T * 2), bone = new Uint8Array(T * 4), hold = new Uint8Array(T * 4), kin = new Uint8Array(T * 4), idx: number[] = [];
  // Normals go by the other matrix: what stretches a sleeve leans its weave.
  const inv = P.M.map((m) => { const q = new THREE.Matrix3().set(m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!, m[6]!, m[7]!, m[8]!).invert().transpose().elements; return q; }), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, most = 0, who = 0; const part = A[i * 4 + 3]!, y0 = A[i * 4 + 1]!, p: V3 = [A[i * 4]!, short && (part === 1 || part === 2) && y0 < short[0] ? short[0] + (y0 - short[0]) * short[1] : y0, A[i * 4 + 2]!], q = [N[i * 4]!, N[i * 4 + 1]!, N[i * 4 + 2]!];
    for (let k = 0; k < 4; k++) { const w = H[i * 4 + k]! / 255, j = B[i * 4 + k]!; if (!w) continue; if (w > most) { most = w; who = j; } const r = P.move(j, p), e = inv[j]!; x += r[0] * w; y += r[1] * w; z += r[2] * w; a += (e[0]! * q[0]! + e[3]! * q[1]! + e[6]! * q[2]!) * w; b += (e[1]! * q[0]! + e[4]! * q[1]! + e[7]! * q[2]!) * w; c += (e[2]! * q[0]! + e[5]! * q[1]! + e[8]! * q[2]!) * w; }
    if (!(Math.hypot(a, b, c) > 1e-3)) { a = x; b = 0; c = z || 1; }
    const l = 127 / Math.hypot(a, b, c); pos.set([x, y, z, A[i * 4 + 3]!], i * 4); nrm.set([a * l, b * l, c * l, 0], i * 4); uv.set([U[i * 2]!, U[i * 2 + 1]!], i * 2);
    for (let k = 0; k < 4; k++) { bone[i * 4 + k] = B[i * 4 + k]!; hold[i * 4 + k] = H[i * 4 + k]!; } kin[i * 4 + 1] = 255; if (snip?.(A[i * 4 + 3]!, who, ...p)) out[i] = 1;
    if (i % 900 === 899) yield;
  }
  for (let i = 0; i < I.length; i += 3) if (!(out[I[i]!] && out[I[i + 1]!] && out[I[i + 2]!])) idx.push(I[i]!, I[i + 1]!, I[i + 2]!);
  yield;
  const m = add.n;
  for (let i = 0; i < m; i++) {
    const o = (n + i) * 4; for (let k = 0; k < 4; k++) { pos[o + k] = add.P[i * 4 + k]!; bone[o + k] = add.B[i * 4 + k]!; hold[o + k] = Math.round(add.H[i * 4 + k]! * 255); kin[o + k] = k ? Math.round(Math.min(1, Math.max(0, add.K[i * 4 + k]!)) * 255) : add.K[i * 4]!; }
    for (let k = 0; k < 3; k++) nrm[o + k] = Math.round(add.N[i * 3 + k]! * 127); for (let k = 0; k < 2; k++) uv[(n + i) * 2 + k] = Math.round(Math.min(1, Math.max(0, add.U[i * 2 + k]!)) * 65535);
    // Where a tip or a fold has no way to face, it faces outwards: a normal of nothing is a hole in the light.
    if (!nrm[o] && !nrm[o + 1] && !nrm[o + 2]) { const x = pos[o]!, z = pos[o + 2]! || 1e-3, l = 127 / Math.hypot(x, z); nrm[o] = x * l; nrm[o + 2] = z * l; }
    if (i % 2000 === 1999) yield;
  }
  // Whichever way round a triangle was put, its front is the side its normals are on.
  for (let i = 0; i < add.I.length; i += 3) {
    const [a, b, c] = [add.I[i]!, add.I[i + 1]!, add.I[i + 2]!], Q = add.P, W = add.N, ux = Q[b * 4]! - Q[a * 4]!, uy = Q[b * 4 + 1]! - Q[a * 4 + 1]!, uz = Q[b * 4 + 2]! - Q[a * 4 + 2]!, wx = Q[c * 4]! - Q[a * 4]!, wy = Q[c * 4 + 1]! - Q[a * 4 + 1]!, wz = Q[c * 4 + 2]! - Q[a * 4 + 2]!;
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx; if (cx * cx + cy * cy + cz * cz < 1e-18) continue;
    const s = cx * (W[a * 3]! + W[b * 3]! + W[c * 3]!) + cy * (W[a * 3 + 1]! + W[b * 3 + 1]! + W[c * 3 + 1]!) + cz * (W[a * 3 + 2]! + W[b * 3 + 2]! + W[c * 3 + 2]!); if (s >= 0) idx.push(n + a, n + b, n + c); else idx.push(n + a, n + c, n + b);
    if (i % 6000 === 5997) yield;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('aAt', new THREE.BufferAttribute(pos, 4)); o.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(pos, 4), 3, 0)); o.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  o.setAttribute('aBone', new THREE.BufferAttribute(bone, 4)); o.setAttribute('aHold', new THREE.BufferAttribute(hold, 4, true)); o.setAttribute('aKin', new THREE.BufferAttribute(kin, 4)); o.setIndex(new THREE.BufferAttribute(T > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  return o;
}
export const frameOf = (joints: number[][]) => new Frame(joints);
