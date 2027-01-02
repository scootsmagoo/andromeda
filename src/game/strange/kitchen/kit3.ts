import * as THREE from 'three';
import { TAU, type Rgb } from '../../../core/math';
import { K, type Sort } from './look';
import { inkUv, type INK } from './pen';
import type { Solids } from './solids';

/** Metres to one of the kitchen's centimetres, for somebody who has come in at the window. */
export const CM = 0.7;
type P3 = readonly [number, number, number];
type Ink = keyof typeof INK;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
class Bucket {
  p: number[] = []; n: number[] = []; c: number[] = []; t: number[] = []; k: number[] = []; i: number[] = [];
  build() { const g = new THREE.BufferGeometry(), F = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aT', F(this.t, 3)); g.setAttribute('aK', F(this.k, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const SOFT = new Set(['cloth', 'paper', 'bread', 'wax', 'leaf']);

/** Builds things in centimetres, and remembers what is solid about them. */
export class Kit {
  readonly b: Partial<Record<Sort, Bucket>> = {}; private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private kind = 0; private pr = 0; private col: Rgb = [1, 1, 1]; private sort: Sort = 'hard'; private ink: Ink | null = null; private turn = 0; /** How much finer the grain is than the thing's own size says. */ fine = 1;
  /** `solids` is in metres. Leave it out for things that are only looked at. */
  constructor(readonly solids: Solids | null = null) {}
  mat(k: keyof typeof K, c: Rgb, pr = 0): this { this.kind = K[k]; this.col = c; this.pr = pr; this.sort = SOFT.has(k) ? 'soft' : 'hard'; this.ink = null; return this; }
  /** What comes next wears part of the printed sheet. */
  print(k: Ink, gloss = 0, c: Rgb = [1, 1, 1]): this { this.sort = 'print'; this.ink = k; this.kind = gloss; this.col = c; this.pr = 0; return this; }
  /** Turns the grain: 0 along x, 1 along y, 2 along z. */
  grain(a: 0 | 1 | 2): this { this.turn = a; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1): this { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), v(s, s, s))); this.nm.getNormalMatrix(this.m); fn(); this.m = was; this.nm.getNormalMatrix(this.m); return this; }
  private get to() { return (this.b[this.sort] ??= new Bucket()); }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0): number {
    const B = this.to, a = v(x, y, z).applyMatrix4(this.m), n = v(nx, ny, nz).applyMatrix3(this.nm).normalize(); B.p.push(a.x, a.y, a.z); B.n.push(n.x, n.y, n.z); B.c.push(...this.col); B.k.push(this.kind, this.pr);
    if (this.ink) { const [p, q] = inkUv(this.ink, u, w); B.t.push(p, q, 0); } else { const f = this.fine; if (this.turn === 1) B.t.push(y * f, x * f, z * f); else if (this.turn === 2) B.t.push(z * f, y * f, x * f); else B.t.push(x * f, y * f, z * f); }
    return B.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.to.i.push(a, b, c); }
  /** Four corners, anticlockwise from the side that is seen. */
  quad(a: P3, b: P3, c: P3, d: P3, uv: readonly [number, number, number, number] = [0, 0, 1, 1]) {
    const n = v(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(v(d[0] - b[0], d[1] - b[1], d[2] - b[2])).normalize(), [u0, v0, u1, v1] = uv, q = [this.vert(...a, n.x, n.y, n.z, u0, v0), this.vert(...b, n.x, n.y, n.z, u1, v0), this.vert(...c, n.x, n.y, n.z, u1, v1), this.vert(...d, n.x, n.y, n.z, u0, v1)] as const; this.to.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  /** A box stood on y, its middle at x and z, with its edges worn round by `r`. */
  box(x: number, y: number, z: number, w: number, h: number, l: number, r = 0) {
    const H = [w / 2, h / 2, l / 2] as const, cy = y + h / 2; r = Math.min(r, w / 2.01, h / 2.01, l / 2.01);
    if (r <= 0) { const a = x - w / 2, b = x + w / 2, c = z - l / 2, d = z + l / 2, e = y + h; this.quad([a, y, d], [b, y, d], [b, e, d], [a, e, d]); this.quad([b, y, c], [a, y, c], [a, e, c], [b, e, c]); this.quad([b, y, d], [b, y, c], [b, e, c], [b, e, d]); this.quad([a, y, c], [a, y, d], [a, e, d], [a, e, c]); this.quad([a, e, d], [b, e, d], [b, e, c], [a, e, c]); this.quad([a, y, c], [b, y, c], [b, y, d], [a, y, d]); return; }
    const S = (q: number) => [-q, -q + r * 0.3, -q + r, q - r, q - r * 0.3, q], N = 6;
    for (const [ax, u, w2] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const) for (const s of [-1, 1]) {
      const su = S(H[u]), sw = S(H[w2]), id: number[] = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = su[i]!; p[w2] = sw[j]!; const q = p.map((c, k) => Math.max(-H[k]! + r, Math.min(H[k]! - r, c))), d = p.map((c, k) => c - q[k]!), L = Math.hypot(...d) || 1; id.push(this.vert(x + q[0]! + (d[0]! / L) * r, cy + q[1]! + (d[1]! / L) * r, z + q[2]! + (d[2]! / L) * r, d[0]! / L, d[1]! / L, d[2]! / L)); }
      for (let j = 0; j + 1 < N; j++) for (let i = 0; i + 1 < N; i++) { const o = j * N + i, a = id[o]!, b = id[o + 1]!, c = id[o + N + 1]!, e = id[o + N]!; if (s > 0) this.to.i.push(a, b, c, a, c, e); else this.to.i.push(a, c, b, a, e, c); }
    }
  }
  /** Radius and height, turned about y; anticlockwise profiles face out: up the outside, or down the inside. Edges sharper than about 40 degrees stay sharp. */
  lathe(prof: readonly (readonly [number, number])[], n = 28, a0 = 0, a1 = TAU, uv?: readonly [number, number, number, number]) {
    const seg = prof.slice(1).map(([r, h], i) => { const [q, g] = prof[i]!, l = Math.hypot(r - q, h - g) || 1; return [(h - g) / l, -(r - q) / l] as const; });
    const ring = (i: number, nr: number, ny: number) => { const [r, h] = prof[i]!, first = this.to.p.length / 3; for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a); this.vert(c * r, h, s * r, c * nr, ny, s * nr, uv ? uv[0] + (uv[2] - uv[0]) * (1 - j / n) : 0, uv ? uv[1] + ((uv[3] - uv[1]) * i) / (prof.length - 1) : 0); } return first; };
    const mix = (i: number, k: number): readonly [number, number] => { const a = seg[k]!, b = seg[k === i ? i - 1 : i]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.76) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (let i = 0; i < seg.length; i++) { const p = ring(i, ...mix(i, i)), q = ring(i + 1, ...mix(i + 1, i)); for (let j = 0; j < n; j++) this.to.i.push(p + j, q + j, p + j + 1, p + j + 1, q + j, q + j + 1); }
  }
  /** A round bar bent along points. */
  tube(pts: readonly P3[], r: number | ((t: number) => number), n = 8, caps = true, steps = 1) {
    const c = steps > 1 ? new THREE.CatmullRomCurve3(pts.map((p) => v(...p))).getPoints((pts.length - 1) * steps) : pts.map((p) => v(...p)), m = c.length, R = (i: number) => (typeof r === 'number' ? r : r(i / (m - 1))); let side = v(0, 1, 0), last = -1;
    for (let i = 0; i < m; i++) {
      const d = c[Math.min(m - 1, i + 1)]!.clone().sub(c[Math.max(0, i - 1)]!).normalize(); if (i === 0 && Math.abs(d.y) > 0.9) side.set(1, 0, 0); side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 1e-8) side = v(d.z, d.x, d.y); side.normalize(); const up = d.clone().cross(side), first = this.to.p.length / 3, q = c[i]!, s = R(i);
      for (let j = 0; j <= n; j++) { const a = (j / n) * TAU, x = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); this.vert(q.x + x.x * s, q.y + x.y * s, q.z + x.z * s, x.x, x.y, x.z); }
      if (last >= 0) for (let j = 0; j < n; j++) this.to.i.push(last + j, last + j + 1, first + j, first + j, last + j + 1, first + j + 1); last = first;
      if (caps && (i === 0 || i === m - 1)) { const k = i ? 1 : -1, mid = this.vert(q.x + d.x * s * 0.3 * k, q.y + d.y * s * 0.3 * k, q.z + d.z * s * 0.3 * k, d.x * k, d.y * k, d.z * k); for (let j = 0; j < n; j++) if (k > 0) this.to.i.push(mid, first + j, first + j + 1); else this.to.i.push(mid, first + j + 1, first + j); }
    }
  }
  ball(x: number, y: number, z: number, r: number, n = 18, sy = 1, wob = 0, seed = 0) { const m = Math.max(6, n >> 1), first = this.to.p.length / 3; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const a = (i / m) * Math.PI, b = (j / n) * TAU, nx = Math.sin(a) * Math.cos(b), ny = -Math.cos(a), nz = Math.sin(a) * Math.sin(b), k = r * (1 + wob * (Math.sin(nx * 3.1 + seed) * Math.sin(ny * 2.7 + seed * 2) + 0.5 * Math.sin(nz * 5.3 + nx * 3 + seed * 3))); this.vert(x + nx * k, y + ny * k * sy, z + nz * k, nx, ny / sy, nz); } for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const o = first + i * (n + 1) + j; this.to.i.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); } }
  /** A grid of points `w` by `h`, seen from the side where x runs right and the second way runs up. */
  sheet(w: number, h: number, f: (i: number, j: number) => P3, skip: (i: number, j: number) => boolean = () => false, uv: (i: number, j: number) => readonly [number, number] = (i, j) => [i / w, j / h]) {
    const first = this.to.p.length / 3, P = (i: number, j: number) => f(Math.max(0, Math.min(w, i)), Math.max(0, Math.min(h, j)));
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = P(i + 1, j), b = P(i - 1, j), c = P(i, j + 1), d = P(i, j - 1), n = v(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(v(c[0] - d[0], c[1] - d[1], c[2] - d[2])); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize(); this.vert(...P(i, j), n.x, n.y, n.z, ...uv(i, j)); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!skip(i, j)) { const o = first + j * (w + 1) + i, e = o + w + 1; this.to.i.push(o, o + 1, e + 1, o, e + 1, e); }
  }

  // ---- What is solid about it. Given in centimetres where the thing is drawn, kept in metres.
  private spot(x: number, y: number, z: number) { const p = v(x, y, z).applyMatrix4(this.m), e = this.m.elements, s = Math.hypot(e[0]!, e[1]!, e[2]!), a = Math.atan2(-e[2]!, e[0]!); return { p: p.multiplyScalar(CM), s: s * CM, c: Math.cos(a), n: Math.sin(a) }; }
  hard(x: number, y: number, z: number, w: number, h: number, l: number, o: { tag?: string; thin?: boolean } = {}) { const { p, s, c, n } = this.spot(x, y, z); return this.solids?.add({ x: p.x, z: p.z, y0: p.y, y1: p.y + h * s, w: (w * s) / 2, l: (l * s) / 2, c, s: n, ...o }); }
  round(x: number, y: number, z: number, r: number, h: number, o: { hole?: number; tag?: string; thin?: boolean; top?: (d: number, x: number, z: number) => number } = {}) {
    const { p, s } = this.spot(x, y, z), t = o.top; return this.solids?.add({ x: p.x, z: p.z, y0: p.y, y1: p.y + h * s, r: r * s, hole: o.hole ? o.hole * s : undefined, tag: o.tag, thin: o.thin, top: t ? (a, b) => p.y + t(Math.hypot(a - p.x, b - p.z) / s, (a - p.x) / s, (b - p.z) / s) * s : undefined });
  }
  /** Draws a box and makes it solid. */
  block(x: number, y: number, z: number, w: number, h: number, l: number, r = 0, tag?: string) { this.box(x, y, z, w, h, l, r); this.hard(x, y, z, w, h, l, { tag }); }
}
