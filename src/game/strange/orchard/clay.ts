import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';
import type { V3 } from './plan';

/** What a surface is, for the one shader that draws them all. */
export const K = { plain: 0, ground: 1, leaf: 2, glow: 3, bark: 4, stone: 5, gloss: 6, snow: 7, rot: 8 } as const;
const e0 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
export const wobble = new Noise(0x5eed);
type P3 = readonly [number, number, number];
/** A small mesh builder: place, colour, kind, and a second number for the kind to use (how it sways, how it shines). */
export class Clay {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; i: number[] = [];
  private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private col: Rgb = [0.5, 0.5, 0.5]; private kind = 0; private amt = 0;
  get count() { return this.p.length / 3; }
  mat(kind: keyof typeof K, col: Rgb, amt = 0): this { this.kind = K[kind]; this.col = col; this.amt = amt; return this; }
  /** Puts what `fn` makes at a place, turned and sized. */
  in(m: THREE.Matrix4, fn: () => void): this { const was = this.m, nw = this.nm; this.m = was.clone().multiply(m); this.nm = new THREE.Matrix3().getNormalMatrix(this.m); fn(); this.m = was; this.nm = nw; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s: number | P3 = 1): this { return this.in(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)), fn); }
  /** Stands what `fn` makes on a ball: feet at `p`, up along `u`, facing `f` (its -z). */
  stand(p: V3, u: V3, f: V3 | null, fn: () => void, s = 1): this {
    const y = u.clone().normalize(), z = (f ? f.clone().negate() : e0.set(0.3, 0.1, 1).clone()); z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-6) z.set(y.y, y.z, y.x).addScaledVector(y, -(y.y * y.x + y.z * y.y + y.x * y.z)); z.normalize();
    const x = y.clone().cross(z); return this.in(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p).multiply(new THREE.Matrix4().makeScale(s, s, s)), fn);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Rgb = this.col, amt = this.amt): number {
    e0.set(x, y, z).applyMatrix4(this.m); e1.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.p.push(e0.x, e0.y, e0.z); this.n.push(e1.x, e1.y, e1.z); this.c.push(c[0], c[1], c[2]); this.k.push(this.kind, amt); return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  /** A flat piece, corners anticlockwise from outside. */
  quad(a: P3, b: P3, c: P3, d: P3) { e2.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(e0.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); const { x, y, z } = e2, i = [a, b, c, d].map((q) => this.vert(q[0], q[1], q[2], x, y, z)) as [number, number, number, number]; this.i.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
  /** Standing on `y`, middle at x z. */
  box(x: number, y: number, z: number, w: number, h: number, l: number, taper = 1) {
    const a = w / 2, b = l / 2, c = a * taper, d = b * taper, t = y + h;
    const q: P3[] = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [x - c, t, z + d], [x + c, t, z + d], [x + c, t, z - d], [x - c, t, z - d]], f = (i: number, j: number, k: number, m: number) => this.quad(q[i]!, q[j]!, q[k]!, q[m]!);
    f(0, 1, 5, 4); f(1, 2, 6, 5); f(2, 3, 7, 6); f(3, 0, 4, 7); f(4, 5, 6, 7); f(3, 2, 1, 0); return this;
  }
  /** Radius and height, turned about y. */
  lathe(prof: readonly (readonly [number, number])[], n = 14, a0 = 0, a1 = TAU) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, h0] = prof[i]!, [r1, h1] = prof[i + 1]!, l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = -(r1 - r0) / l, at = this.count;
      for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a); this.vert(c * r0, h0, s * r0, c * nr, ny, s * nr); this.vert(c * r1, h1, s * r1, c * nr, ny, s * nr); }
      for (let j = 0; j < n; j++) { const o = at + j * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    }
    return this;
  }
  /** Round all over, lumpy by `lump`, with smooth normals. `paint` may colour it by direction. */
  ball(x: number, y: number, z: number, r: number | P3, n = 12, lump = 0, seed = 0, paint?: (nx: number, ny: number, nz: number) => Rgb) {
    const R = typeof r === 'number' ? [r, r, r] as P3 : r, m = Math.max(4, Math.round(n * 0.6)), at = this.count, f = (a: number, b: number): [number, number, number, number, number, number] => { const s = Math.sin(b), nx = Math.cos(a) * s, ny = Math.cos(b), nz = Math.sin(a) * s, k = 1 + (lump ? lump * wobble.get(nx * 1.7 + seed, ny * 1.7 - seed, nz * 1.7) : 0); return [nx * R[0] * k, ny * R[1] * k, nz * R[2] * k, nx, ny, nz]; };
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const [px, py, pz, nx, ny, nz] = f((i / n) * TAU, (j / m) * Math.PI); this.vert(x + px, y + py, z + pz, nx / R[0], ny / R[1], nz / R[2], paint ? paint(nx, ny, nz) : this.col); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = at + j * (n + 1) + i, e = o + n + 1; if (j) this.i.push(o, o + 1, e); if (j < m - 1) this.i.push(o + 1, e + 1, e); }
    return this;
  }
  /** A tube through points, `r` thick at each, with `n` sides; `rough` makes ridges along it. */
  tube(pts: readonly V3[], r: readonly number[], n = 8, rough = 0, cap = true, paint?: (t: number, up: number) => Rgb) {
    if (pts.length < 2) return this; const at = this.count, t = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3(), was = new THREE.Vector3(); let len = 0;
    for (let i = 0; i < pts.length; i++) {
      t.copy(pts[Math.min(i + 1, pts.length - 1)]!).sub(pts[Math.max(0, i - 1)]!).normalize();
      if (!i) x.set(t.y, t.z, -t.x).cross(t).normalize(); else { q0.setFromUnitVectors(was, t); x.applyQuaternion(q0).addScaledVector(t, -x.dot(t)).normalize(); len += pts[i]!.distanceTo(pts[i - 1]!); }
      was.copy(t); z.copy(t).cross(x); const p = pts[i]!, R = r[i]!;
      for (let j = 0; j <= n; j++) { const a = (j / n) * TAU, c = Math.cos(a), s = Math.sin(a), nx = x.x * c + z.x * s, ny = x.y * c + z.y * s, nz = x.z * c + z.z * s, k = rough ? 1 + rough * (Math.cos(a * 5 + len * 0.02) * 0.5 + wobble.get(c * 1.6, s * 1.6, len / (R * 3 + 1))) : 1; this.vert(p.x + nx * R * k, p.y + ny * R * k, p.z + nz * R * k, nx, ny, nz, paint ? paint(i / (pts.length - 1), ny) : this.col); }
    }
    for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < n; j++) { const o = at + i * (n + 1) + j, e = o + n + 1; this.i.push(o, o + 1, e, o + 1, e + 1, e); }
    if (cap) for (const end of [0, pts.length - 1]) { const p = pts[end]!, q = pts[end ? end - 1 : 1]!; t.copy(p).sub(q).normalize(); const o = at + end * (n + 1), m = this.vert(p.x, p.y, p.z, t.x, t.y, t.z); for (let j = 0; j < n; j++) end ? this.i.push(m, o + j, o + j + 1) : this.i.push(m, o + j + 1, o + j); }
    return this;
  }
  rod(a: P3, b: P3, r: number, r2 = r, n = 7) { return this.tube([new THREE.Vector3(...a), new THREE.Vector3(...b)], [r, r2], n); }
  /** A leaf or petal: from the origin along +y, bending towards +z, `w` wide. Normals lean outward so that it catches light like a cushion. */
  leaf(l: number, w: number, bend = 0.3, fold = 0.25, seg = 3, tip?: Rgb) {
    const at = this.count, base = this.col;
    for (let i = 0; i <= seg; i++) { const t = i / seg, W = w * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) * (1 - 0.25 * t), y = l * t * (1 - bend * bend * 0.3 * t), z = bend * l * t * t, c: Rgb = tip ? [base[0] + (tip[0] - base[0]) * t, base[1] + (tip[1] - base[1]) * t, base[2] + (tip[2] - base[2]) * t] : base; this.vert(-W / 2, y, z + W * fold, -0.45, -bend * t, 1, c, this.amt * t); this.vert(0, y, z, 0, -bend * t * 1.5, 1, c, this.amt * t); this.vert(W / 2, y, z + W * fold, 0.45, -bend * t, 1, c, this.amt * t); }
    for (let i = 0; i < seg; i++) { const o = at + i * 3; this.i.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
    return this;
  }
  /** Points `fn` along a direction: its y becomes `d`. */
  aim(p: V3, d: V3, fn: () => void, s = 1, spin = 0) { return this.in(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, e2.copy(d).normalize()).multiply(q0.clone().setFromAxisAngle(UP, spin)), ONE.clone().multiplyScalar(s)), fn); }
  /** A cushion of leaves round a point, lit as one round thing. */
  tuft(c: V3, r: number, n: number, size: number, rnd: () => number, a: Rgb, b: Rgb, sway = 0.5) {
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, s = Math.sqrt(1 - y * y), w = i * 2.4 + rnd(), d = new THREE.Vector3(Math.cos(w) * s, y, Math.sin(w) * s), k = 0.72 + 0.34 * rnd(), p = d.clone().multiplyScalar(r * k).add(c), g = clamp(0.5 + 0.42 * d.y + 0.3 * (rnd() - 0.5), 0, 1), col: Rgb = [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g];
      const t = new THREE.Vector3(rnd() - 0.5, rnd() * 0.5 - 0.1, rnd() - 0.5).addScaledVector(d, 0.55).normalize(), x = t.clone().cross(d); if (x.lengthSq() < 1e-4) continue; x.normalize(); const S = size * (0.7 + 0.6 * rnd()), W = S * 0.3, at = this.count; this.mat('leaf', col, sway);
      const V = (q: V3, l: number) => this.vert(q.x, q.y, q.z, d.x + x.x * l, d.y + 0.25 + x.y * l, d.z + x.z * l); V(p, 0); V(e2.copy(p).addScaledVector(t, S * 0.5).addScaledVector(x, W), 0.35); V(e2.copy(p).addScaledVector(t, S).addScaledVector(d, -S * 0.18), 0); V(e2.copy(p).addScaledVector(t, S * 0.5).addScaledVector(x, -W), -0.35); this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
/** A ball of ground: a cube blown round, `n` squares to a side, pushed out by `h` and coloured by `paint` (its fourth number is the kind). Skips squares where `hole` says. In slices. */
export function* globe(R: number, n: number, h: (u: V3) => number, paint: (u: V3, h: number, steep: number) => [Rgb, number], hole?: (u: V3) => boolean, inside = false): Generator<void, THREE.BufferGeometry> {
  const N = 6 * (n + 1) * (n + 1), P = new Float32Array(N * 3), M = new Float32Array(N * 3), C = new Float32Array(N * 3), A = new Float32Array(N * 2), I: number[] = [], u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), w = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), nn = new THREE.Vector3(), gone = new Uint8Array(N); let at = 0; const eps = 0.8 / n;
  for (let f = 0; f < 6; f++) for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = Math.tan(((i / n) * 2 - 1) * Math.PI / 4), y = Math.tan(((j / n) * 2 - 1) * Math.PI / 4);
      if (f === 0) u.set(1, y, -x); else if (f === 1) u.set(-1, y, x); else if (f === 2) u.set(x, 1, -y); else if (f === 3) u.set(x, -1, y); else if (f === 4) u.set(x, y, 1); else u.set(-x, y, -1);
      u.normalize(); const H = h(u); a.set(-u.z, 0, u.x); if (a.lengthSq() < 0.01) a.set(0, u.z, -u.y); a.normalize(); b.copy(u).cross(a);
      const s = inside ? -1 : 1; pa.copy(w.copy(u).addScaledVector(a, eps).normalize()).multiplyScalar(R + s * h(w)); pb.copy(w.copy(u).addScaledVector(b, eps).normalize()).multiplyScalar(R + s * h(w)); t.copy(u).multiplyScalar(R + s * H); nn.copy(pa.sub(t)).cross(pb.sub(t)).normalize(); if (nn.dot(u) * s < 0) nn.negate();
      const steep = 1 - Math.abs(nn.dot(u)), [c, k] = paint(u, H, steep); P.set([t.x, t.y, t.z], at * 3); M.set([nn.x, nn.y, nn.z], at * 3); C.set(c, at * 3); A[at * 2] = k; A[at * 2 + 1] = steep; gone[at] = hole?.(u) ? 1 : 0; at++;
    }
    if (j % 6 === 5) yield;
  }
  for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = f * (n + 1) * (n + 1) + j * (n + 1) + i, e = o + n + 1; if (gone[o] && gone[o + 1] && gone[e] && gone[e + 1]) continue; if (inside) I.push(o, e, o + 1, o + 1, e, e + 1); else I.push(o, o + 1, e, o + 1, e + 1, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.BufferAttribute(A, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
