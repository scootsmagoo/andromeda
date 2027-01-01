import * as THREE from 'three';
import { clamp, lerp, saturate, type Rgb } from '../../../core/math';
import { bone as segment, egg, sdfMesh, smin, type P3 } from '../../life-mesh';

/**
 * What a body plan is made of. Flesh (`egg`, `limb`) is one distance field, so that parts melt into each other; everything thin or hard
 * (`tube`, `leaf`, `sheet`, `solid`, `eye`) is plain geometry pushed into it. Every part says which bone it hangs from.
 * Axes: +Z the nose, +Y up, origin on the ground between the feet, one unit is whatever `size` makes it in metres.
 */
export interface Look {
  /** Colour, linear. Left out: the coat, with its markings and pale belly. */ c?: Rgb;
  /** 0 to 1, how much of the coat's markings it wears. 1 without a colour of its own, 0 with one. */ skin?: number;
  /** 0 dull to 1 wet; lives by its own light; lets light through; how rough: 0 skin, 1 stone or bark. */ gloss?: number; glow?: number; thin?: number; grain?: number;
}
/** A look that changes from point to point, in the geometry's own axes. */
export type Spotted = Look & { lookAt?: (p: THREE.Vector3) => Look };
/** One bone, or two and where between them: 0 is all the first. For `limb` and `tube`, along their length. */
export type On = number | readonly [number, number];
interface Prim { d(x: number, y: number, z: number): number; t?(x: number, y: number, z: number): number; a: number; b: number; k: number; c: P3; r: number; l: Look }
type Full = { c: Rgb; skin: number; gloss: number; glow: number; thin: number; grain: number };

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), nm = new THREE.Matrix3();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Clay {
  private flesh: Prim[] = [];
  private pos: number[] = []; private nor: number[] = []; private bon: number[] = []; private tin: number[] = []; private sur: number[] = []; private ey: number[] = []; private idx: number[] = [];
  /** Thin and hard parts are only noted down as they are asked for, and made a few at a time by `fire`: some animals have a great many. */
  todo: (() => unknown)[] | null = [];
  /** `far` is for the other side of the valley: a few hundred triangles and the right outline. */
  constructor(readonly far: boolean, private coat: Rgb) {}
  private full(l: Look): Full { const own = !!l.c; return { c: l.c ?? this.coat, skin: l.skin ?? (own ? 0 : 1), gloss: l.gloss ?? 0.15, glow: l.glow ?? 0, thin: l.thin ?? 0, grain: l.grain ?? 0 }; }

  // ---- Flesh

  /** An ellipsoid. `k` is how softly it runs into its neighbours; `turn` Euler angles. */
  egg(on: number, c: P3, r: P3, l: Look & { k?: number; turn?: P3 } = {}) {
    let d: Prim['d'];
    if (l.turn) { const q = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...l.turn))).transpose().elements; d = (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; return egg(q[0]! * x + q[3]! * y + q[6]! * z, q[1]! * x + q[4]! * y + q[7]! * z, q[2]! * x + q[5]! * y + q[8]! * z, r[0], r[1], r[2]); }; }
    else d = (x, y, z) => egg(x - c[0], y - c[1], z - c[2], r[0], r[1], r[2]);
    this.flesh.push({ d, a: on, b: on, k: l.k ?? 0.1, c, r: Math.max(...r), l }); return this;
  }
  /** A tapering round-ended rod. With two bones it bends from one to the other along its length. */
  limb(on: On, a: P3, b: P3, ra: number, rb: number, l: Look & { k?: number } = {}) {
    const two = typeof on !== 'number', ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], uu = ux * ux + uy * uy + uz * uz || 1;
    this.flesh.push({ d: (x, y, z) => segment(x, y, z, a, b, ra, rb), t: two ? (x, y, z) => saturate(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / uu) : undefined, a: two ? on[0] : on, b: two ? on[1] : on, k: l.k ?? 0.08, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: Math.sqrt(uu) / 2 + Math.max(ra, rb), l }); return this;
  }
  /** The same on both sides: bone `l` at +X, `r` at -X. */
  both(f: (side: 1 | -1, i: 0 | 1) => void) { f(1, 0); f(-1, 1); return this; }

  // ---- Everything else

  private at(p: THREE.Vector3, n: THREE.Vector3, a: number, b: number, w: number, l: Full, ao = 1, ex = 0, ey = 0, eye = 0) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.bon.push(a, b, w, 0); this.tin.push(l.c[0], l.c[1], l.c[2], l.thin); this.sur.push(l.skin, l.gloss, l.glow, ao); this.ey.push(ex, ey, eye, l.grain); return this.pos.length / 3 - 1;
  }
  /** A swept tube through `pts`. `bones[i]` carries the stretch from point i to i + 1; one bone carries all of it. `r` is one radius, or one for each point. */
  tube(bones: number | readonly number[], pts: readonly P3[], r: number | readonly number[], l: Look & { sides?: number; sub?: number; /** Width over height. */ flat?: number; /** Rings standing proud, each this much. */ ribs?: number; lookAt?: (t: number) => Look } = {}) {
    const base = this.full(l), sides = Math.max(3, Math.round((l.sides ?? 8) * (this.far ? 0.5 : 1))), sub = Math.max(1, Math.round((l.sub ?? 4) * (this.far ? 0.5 : 1))), N = pts.length - 1, P = pts.map((p) => V(...p)), flat = Math.sqrt(l.flat ?? 1), R = (i: number) => (typeof r === 'number' ? r : r[Math.min(i, r.length - 1)]!), B = (i: number) => (typeof bones === 'number' ? bones : bones[clamp(i, 0, bones.length - 1)]!);
    const curve = N > 1 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : null, along: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < sub; j++) along.push(i + j / sub); along.push(N);
    const frame = V(), side = V(), up = V(), dir = V(); dir.copy(P[1]!).sub(P[0]!).normalize(); frame.copy(Math.abs(dir.y) > 0.9 ? FWD : UP);
    let last = -1;
    const ring = (p: THREE.Vector3, rr: number, t: number, cap = 0) => {
      side.crossVectors(frame, dir).normalize(); up.crossVectors(dir, side); frame.copy(up);
      const s = clamp(Math.floor(t), 0, N - 1), f = t - s, a = B(s); let b = a, w = 0;
      if (f > 0.7 && s < N - 1) { b = B(s + 1); w = (f - 0.7) / 0.6; } else if (f < 0.3 && s > 0) { b = B(s - 1); w = (0.3 - f) / 0.6; }
      const look = l.lookAt ? this.full({ ...l, ...l.lookAt(t / N) }) : base, fat = l.ribs ? 1 + l.ribs * (Math.round(t * sub) % 2) : 1, from = this.pos.length / 3;
      for (let i = 0; i < sides; i++) { const q = (i / sides) * Math.PI * 2, c = Math.cos(q), sn = Math.sin(q); v1.copy(side).multiplyScalar(c / flat).addScaledVector(up, sn * flat).addScaledVector(dir, cap * 1.5).normalize(); v0.copy(p).addScaledVector(side, c * rr * flat * fat).addScaledVector(up, (sn * rr * fat) / flat); this.at(v0, v1, a, b, w, look); }
      if (last >= 0) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.idx.push(last + i, last + j, from + i, last + j, from + j, from + i); }
      last = from;
    };
    for (const [k, t] of along.entries()) {
      const s = Math.min(N - 1, Math.floor(t)), f = t - s, p = curve ? spline(P, s, f, V()) : v2.copy(P[0]!).lerp(P[1]!, t).clone();
      const q = k < along.length - 1 ? spline(P, Math.min(N - 1, Math.floor(along[k + 1]!)), along[k + 1]! - Math.min(N - 1, Math.floor(along[k + 1]!)), V()).sub(p) : p.clone().sub(spline(P, Math.min(N - 1, Math.floor(along[k - 1]!)), along[k - 1]! - Math.min(N - 1, Math.floor(along[k - 1]!)), V()));
      if (q.lengthSq() > 1e-12) dir.copy(q).normalize();
      const rr = lerp(R(s), R(s + 1), f);
      if (!k && !this.far) { ring(p.clone().addScaledVector(dir, -rr), rr * 0.05, t, -1); ring(p.clone().addScaledVector(dir, -rr * 0.7), rr * 0.7, t, -0.5); }
      ring(p, rr, t);
      if (k === along.length - 1) { if (!this.far) ring(p.clone().addScaledVector(dir, rr * 0.7), rr * 0.7, t, 0.5); ring(p.clone().addScaledVector(dir, rr), rr * 0.05, t, 1); }
    }
    return this;
  }
  /** Any surface: `f` gives the point for u, v in 0..1; `on` the bone or bones with their share of the second. Seen from both sides. */
  sheet(nu: number, nv: number, f: (u: number, v: number, out: THREE.Vector3) => void, on: number | ((u: number, v: number) => readonly [number, number, number]), look: Look | ((u: number, v: number) => Look), loop = false) {
    if (this.far) { nu = Math.max(2, Math.ceil(nu / 2)); nv = Math.max(1, Math.ceil(nv / 2)); }
    const from = this.pos.length / 3, e = 1e-3, a = V(), b = V(), c = V(), n = V(), one = typeof look === 'function' ? null : this.full(look);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, u1 = u > 0.5 ? u - e : u + e, v1a = v > 0.5 ? v - e : v + e; f(u, v, a); f(u1, v, b); f(u, v1a, c);
      n.copy(b).sub(a).multiplyScalar(u > 0.5 ? -1 : 1).cross(c.sub(a).multiplyScalar(v > 0.5 ? -1 : 1)); if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize();
      const w = typeof on === 'number' ? null : on(u, v); this.at(a, n, w ? w[0] : (on as number), w ? w[1] : (on as number), w ? w[2] : 0, one ?? this.full((look as (u: number, v: number) => Look)(u, v)));
    }
    const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = from + i + j * W, i2 = loop && i === nu - 1 ? from + j * W : p + 1; this.idx.push(p, i2, p + W, i2, i2 + W, p + W); }
    return this;
  }
  /** A petal, blade, scale, feather, fin: from `base` along `dir`, `wide` across, facing `face`, curling by `cup` and bending back by `bend`. */
  leaf(on: On, base: P3, dir: P3, face: P3, len: number, wide: number, l: Look & { cup?: number; bend?: number; /** Where it is widest, 0 to 1. */ fat?: number; lookAt?: (t: number, s: number) => Look } = {}) {
    const D = V(...dir).normalize(), F = V(...face), S = V().crossVectors(F, D).normalize(); F.crossVectors(D, S); const O = V(...base), cup = l.cup ?? 0.2, bend = l.bend ?? 0, fat = clamp(l.fat ?? 0.5, 0.05, 0.95), pw = Math.log(0.5) / Math.log(fat), two = typeof on !== 'number';
    return this.sheet(2, 5, (u, v, out) => { const s = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.pow(lerp(0.03, 0.985, v), pw)), 0.8) * wide * 0.5; out.copy(O).addScaledVector(D, v * len).addScaledVector(S, s * w).addScaledVector(F, (cup * s * s - cup * 0.5) * w + bend * len * v * v); }, two ? (_u, v) => [on[0], on[1], v] : on, l.lookAt ? (u, v) => ({ ...l, ...l.lookAt!(v, u * 2 - 1) }) : l);
  }
  /** Any three.js geometry, put where `m` says. */
  solid(on: number, g: THREE.BufferGeometry, m: THREE.Matrix4, l: Spotted = {}) { for (const _ of this.hew(on, g, m, l)); return this; }
  /** Something that takes a while to work out: done when its turn comes, and as many steps as it likes. Inside, `yield* c.hew(...)` is `solid` by the thousand points. */
  slow(f: () => Generator<void, void>) { if (this.todo) this.todo.push(f); else for (const _ of f()); return this; }
  *hew(on: number, g: THREE.BufferGeometry, m: THREE.Matrix4, l: Spotted = {}): Generator<void, void> {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), from = this.pos.length / 3, one = this.full(l); nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { v0.fromBufferAttribute(p, i); const look = l.lookAt ? this.full({ ...l, ...l.lookAt(v0) }) : one; v0.applyMatrix4(m); v1.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.at(v0, v1, on, on, 0, look); if (i % 600 === 599) { yield; nm.getNormalMatrix(m); } }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(from + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(from + i);
    g.dispose();
  }
  box(on: number, c: P3, s: P3, l: Spotted = {}, turn: P3 = [0, 0, 0]) { return this.solid(on, new THREE.BoxGeometry(...s), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...c), l); }
  ball(on: number, c: P3, r: number | P3, l: Spotted = {}, fine = 10) { const f = this.far ? 5 : fine; return this.solid(on, new THREE.SphereGeometry(1, f, Math.ceil(f * 0.7)), new THREE.Matrix4().makeScale(...(typeof r === 'number' ? ([r, r, r] as const) : r)).setPosition(...c), l); }
  cone(on: number, a: P3, b: P3, ra: number, rb: number, l: Spotted = {}, sides = 8) { const A = V(...a), B = V(...b), d = B.clone().sub(A), q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()); return this.solid(on, new THREE.CylinderGeometry(rb, ra, d.length(), this.far ? Math.max(4, sides >> 1) : sides, 1), new THREE.Matrix4().compose(A.lerp(B, 0.5), q, V(1, 1, 1)), l); }
  /** An eye that looks along `dir`, blinks by itself, and has an iris of colour `c`. */
  eye(on: number, c: P3, r: number, dir: P3, iris: Rgb) {
    const D = V(...dir).normalize(), S = V().crossVectors(Math.abs(D.y) > 0.95 ? FWD : UP, D).normalize(), T = V().crossVectors(D, S), g = new THREE.SphereGeometry(r, this.far ? 6 : 14, this.far ? 4 : 10), p = g.getAttribute('position'), n = g.getAttribute('normal'), from = this.pos.length / 3, l = this.full({ c: iris, gloss: 1 }), O = V(...c);
    for (let i = 0; i < p.count; i++) { v1.fromBufferAttribute(n, i); const f = v1.dot(D) > 0 ? 1 : 2.2; v0.fromBufferAttribute(p, i).add(O); this.at(v0, v1, on, on, 0, l, 1, v1.dot(S) * f, v1.dot(T) * f, 1); }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(from + g.index!.getX(i)); g.dispose(); return this;
  }

  // ---- Put together

  /** Grows it. `cell` is how fine the flesh is, in body units. */
  *fire(cell: number): Generator<void, THREE.BufferGeometry> {
    const todo = this.todo ?? []; this.todo = null; let had = this.pos.length; for (const f of todo) { const q = f(); if (q instanceof Object && 'next' in q) yield* q as Generator<void, void>; if (this.pos.length - had > 900) { had = this.pos.length; yield; } }
    if (this.flesh.length) yield* this.grow(this.far ? cell * 2.3 : cell);
    const g = new THREE.BufferGeometry(), set = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    yield; set('position', this.pos, 3); set('normal', this.nor, 3); yield; set('aBone', this.bon, 4); set('aTint', this.tin, 4); yield; set('aSurf', this.sur, 4); set('aEye', this.ey, 4); yield; g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(V(), 1e3); return g;
  }
  private *grow(cell: number): Generator<void, void> {
    const F = this.flesh, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let on: Prim[] = F;
    for (const p of F) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, p.c[i]! - p.r - cell * 2); hi[i] = Math.max(hi[i]!, p.c[i]! + p.r + cell * 2); }
    const near = new Map<number, Prim[]>(), sdf = (x: number, y: number, z: number) => { let d = 1e3; for (const p of on) d = smin(d, p.d(x, y, z), p.k); return d; };
    const g = yield* sdfMesh({ sdf, min: lo as unknown as P3, max: hi as unknown as P3, cell: [cell, cell, cell],
      enter: (b, x, y, z, r) => { if (b === -1) on = F; else if (r > 0) { on = F.filter((p) => p.d(x, y, z) < r + p.k * 2 + cell * 3); near.set(b, on); } else on = near.get(b) ?? F; } });
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), from = this.pos.length / 3, W = new Map<number, number>(); on = F;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); W.clear(); let sum = 0; const l: Full = { c: [0, 0, 0], skin: 0, gloss: 0, glow: 0, thin: 0, grain: 0 };
      for (const p of F) {
        const d = p.d(x, y, z), w = Math.exp(-Math.max(0, d) / (p.k * 0.22 + 1e-4)); if (w < 0.004) continue;
        const t = p.t ? p.t(x, y, z) : 0; W.set(p.a, (W.get(p.a) ?? 0) + w * (1 - t)); if (t > 0) W.set(p.b, (W.get(p.b) ?? 0) + w * t);
        const q = this.full(p.l), w2 = w * w; sum += w2; for (let c = 0; c < 3; c++) l.c[c]! += q.c[c]! * w2; l.skin += q.skin * w2; l.gloss += q.gloss * w2; l.glow += q.glow * w2; l.thin += q.thin * w2; l.grain += q.grain * w2;
      }
      let a = F[0]!.a, b = a, wa = 0, wb = 0; for (const [k, w] of W) if (w > wa) { b = a; wb = wa; a = k; wa = w; } else if (w > wb) { b = k; wb = w; }
      if (sum > 0) { for (let c = 0; c < 3; c++) l.c[c]! /= sum; l.skin /= sum; l.gloss /= sum; l.glow /= sum; l.thin /= sum; l.grain /= sum; } else l.c = [...this.coat];
      v0.set(x, y, z); v1.set(N.getX(i), N.getY(i), N.getZ(i));
      const e = cell * 2.5, ao = this.far ? 1 : clamp(sdf(x + v1.x * e, y + v1.y * e, z + v1.z * e) / e, 0.25, 1);
      this.at(v0, v1, a, b, wb > 0 ? wb / (wa + wb) : 0, l, ao); if (i % 24 === 23) yield;
    }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(from + g.index!.getX(i)); g.dispose();
  }
}
for (const k of ['tube', 'sheet', 'leaf', 'solid', 'box', 'ball', 'cone', 'eye'] as const) {
  const make = Clay.prototype[k] as (this: Clay, ...a: unknown[]) => Clay;
  (Clay.prototype as unknown as Record<string, typeof make>)[k] = function (...a) { if (!this.todo) return make.apply(this, a); this.todo.push(() => make.apply(this, a)); return this; };
}
function spline(P: readonly THREE.Vector3[], s: number, f: number, out: THREE.Vector3) {
  const a = P[Math.max(0, s - 1)]!, b = P[s]!, c = P[Math.min(P.length - 1, s + 1)]!, d = P[Math.min(P.length - 1, s + 2)]!, f2 = f * f, f3 = f2 * f, h = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f3);
  return out.set(h('x'), h('y'), h('z'));
}
