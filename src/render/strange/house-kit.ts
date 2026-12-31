import * as THREE from 'three';
import { TAU, clamp, type Rgb, type Vec3 } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';

/** What everything in the house is made of. Each is a square of pattern, repeated every so many metres. */
export const L = { plain: 0, parquet: 1, marble: 2, paper: 3, wood: 4, runner: 5, stone: 6, gilt: 7, cloth: 8, books: 9, mosaic: 10, slate: 11, brick: 12, rug: 13, picture: 14, leaf: 15 } as const;
export type Stuff = keyof typeof L;
const SIZE: Record<Stuff, number> = { plain: 2, parquet: 2.0, marble: 2.4, paper: 1.3, wood: 1.6, runner: 1, stone: 2.4, gilt: 1, cloth: 0.8, books: 1.6, mosaic: 1.6, slate: 2.4, brick: 2, rug: 1, picture: 1, leaf: 0.5 };

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), one = v(1, 1, 1);
type P3 = readonly [number, number, number];
/** A joiner's shop: boxes, turnings and mouldings, with the grain measured in metres. */
export class Joiner {
  p: number[] = []; n: number[] = []; t: number[] = []; c: number[] = []; k: number[] = []; i: number[] = [];
  private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private flip = false; private col: Rgb = [1, 1, 1]; private layer = 0; private glow = 0; private pal = 0; private size = 1; private gloss = 0;
  get count() { return this.p.length / 3; }
  /** `pal` over 0 takes the colour from the floor it is on (see `Look`), and `c` only shades it. */
  mat(s: Stuff, c: Rgb = [1, 1, 1], o: { pal?: number; glow?: number; size?: number; gloss?: number } = {}): this { this.layer = L[s]; this.col = c; this.pal = o.pal ?? 0; this.glow = o.glow ?? 0; this.size = o.size ?? SIZE[s]; this.gloss = o.gloss ?? 0; return this; }
  in(m: THREE.Matrix4, fn: () => void): this { const was = this.m, f = this.flip; this.m = was.clone().multiply(m); this.nm.getNormalMatrix(this.m); this.flip = this.m.determinant() < 0; fn(); this.m = was; this.flip = f; this.nm.getNormalMatrix(was); return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1): this { return this.in(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), one.clone().multiplyScalar(s)), fn); }
  toward(a: P3, b: P3, fn: (l: number) => void) { const d = v(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 1e-6) return; this.in(new THREE.Matrix4().compose(v(...a), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.divideScalar(l)), one), () => fn(l)); }
  private a = v(); private b = v();
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number): number { const a = this.a.set(x, y, z).applyMatrix4(this.m), b = this.b.set(nx, ny, nz).applyMatrix3(this.nm); if (b.lengthSq() < 1e-12) b.set(0, 1, 0); b.normalize(); this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.t.push(u / this.size, w / this.size); this.c.push(...this.col); this.k.push(this.layer, this.glow, this.pal, this.gloss); return this.p.length / 3 - 1; }
  face(a: number, b: number, c: number) { if (this.flip) this.i.push(a, c, b); else this.i.push(a, b, c); }
  /** Four corners, anticlockwise from outside. `uv` stretches one square of pattern over it; `turn` lays the grain the other way. */
  quad(a: P3, b: P3, c: P3, d: P3, step = 2.2, uv?: readonly [number, number, number, number], turn = false) {
    const A = v(...a), B = v(...b), C = v(...c), D = v(...d), w = A.distanceTo(B), h = A.distanceTo(D), nu = clamp(Math.ceil(Math.max(w, D.distanceTo(C)) / step), 1, 40), nv = clamp(Math.ceil(Math.max(h, B.distanceTo(C)) / step), 1, 40), n = B.clone().sub(A).cross(D.clone().sub(A)); if (n.lengthSq() < 1e-10) n.copy(C).sub(B).cross(D.clone().sub(C)); if (n.lengthSq() < 1e-12) return; n.normalize();
    const at = this.count, p = v(), q = v(), s = this.size;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = i / nu, y = j / nv; p.lerpVectors(A, B, x); q.lerpVectors(D, C, x); p.lerp(q, y); let U = uv ? (uv[0] + (uv[2] - uv[0]) * x) * s : x * w, W = uv ? (uv[1] + (uv[3] - uv[1]) * y) * s : y * h; if (turn) [U, W] = [W, U]; this.vert(p.x, p.y, p.z, n.x, n.y, n.z, U, W); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = at + j * (nu + 1) + i; this.face(o, o + 1, o + nu + 2); this.face(o, o + nu + 2, o + nu + 1); }
  }
  tri(a: P3, b: P3, c: P3) { this.quad(a, b, c, c, 99); }
  /** Middle of the bottom, and how big. `e` takes the edges off. `skip` leaves out faces nobody will see: letters of xXyYzZ, small for the low side. */
  box(x: number, y: number, z: number, w: number, h: number, l: number, e = 0, skip = '', step = 2.2, turn = false) {
    const a = x - w / 2, b = x + w / 2, c = z - l / 2, d = z + l / 2, f = y + h; e = Math.min(e, w * 0.45, l * 0.45, h * 0.45);
    if (!skip.includes('Z')) this.quad([a + e, y + e, d], [b - e, y + e, d], [b - e, f - e, d], [a + e, f - e, d], step, undefined, turn);
    if (!skip.includes('z')) this.quad([b - e, y + e, c], [a + e, y + e, c], [a + e, f - e, c], [b - e, f - e, c], step, undefined, turn);
    if (!skip.includes('X')) this.quad([b, y + e, d - e], [b, y + e, c + e], [b, f - e, c + e], [b, f - e, d - e], step, undefined, turn);
    if (!skip.includes('x')) this.quad([a, y + e, c + e], [a, y + e, d - e], [a, f - e, d - e], [a, f - e, c + e], step, undefined, turn);
    if (!skip.includes('Y')) this.quad([a + e, f, d - e], [b - e, f, d - e], [b - e, f, c + e], [a + e, f, c + e], step, undefined, turn);
    if (!skip.includes('y')) this.quad([a + e, y, c + e], [b - e, y, c + e], [b - e, y, d - e], [a + e, y, d - e], step, undefined, turn);
    if (!e) return;
    const q = (A: P3, B: P3, C: P3, D: P3) => this.quad(A, B, C, D, 99);
    if (!skip.includes('Y')) { q([a + e, f - e, d], [b - e, f - e, d], [b - e, f, d - e], [a + e, f, d - e]); q([b - e, f - e, c], [a + e, f - e, c], [a + e, f, c + e], [b - e, f, c + e]); q([b, f - e, d - e], [b, f - e, c + e], [b - e, f, c + e], [b - e, f, d - e]); q([a, f - e, c + e], [a, f - e, d - e], [a + e, f, d - e], [a + e, f, c + e]); }
    if (!skip.includes('y')) { q([b - e, y + e, d], [a + e, y + e, d], [a + e, y, d - e], [b - e, y, d - e]); q([a + e, y + e, c], [b - e, y + e, c], [b - e, y, c + e], [a + e, y, c + e]); q([b, y + e, c + e], [b, y + e, d - e], [b - e, y, d - e], [b - e, y, c + e]); q([a, y + e, d - e], [a, y + e, c + e], [a + e, y, c + e], [a + e, y, d - e]); }
    q([b - e, y + e, d], [b, y + e, d - e], [b, f - e, d - e], [b - e, f - e, d]); q([a, y + e, d - e], [a + e, y + e, d], [a + e, f - e, d], [a, f - e, d - e]); q([b, y + e, c + e], [b - e, y + e, c], [b - e, f - e, c], [b, f - e, c + e]); q([a + e, y + e, c], [a, y + e, c + e], [a, f - e, c + e], [a + e, f - e, c]);
  }
  /** Radius and height, turned about y. Two points at one place make a hard edge. */
  lathe(prof: readonly (readonly [number, number])[], n = 10, a0 = 0, a1 = TAU) {
    let run = 0; for (let i = 0; i + 1 < prof.length; i++) { const [r0, h0] = prof[i]!, [r1, h1] = prof[i + 1]!, l = Math.hypot(r1 - r0, h1 - h0); if (l < 1e-6) continue; const nr = (h1 - h0) / l, ny = -(r1 - r0) / l, at = this.count, rm = Math.max(r0, r1);
      for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a), u = a * rm; this.vert(c * r0, h0, s * r0, c * nr, ny, s * nr, u, run); this.vert(c * r1, h1, s * r1, c * nr, ny, s * nr, u, run + l); }
      for (let j = 0; j < n; j++) { const o = at + j * 2; if (r0 > 1e-4) this.face(o, o + 1, o + 2); if (r1 > 1e-4) this.face(o + 2, o + 1, o + 3); } run += l; }
  }
  rod(a: P3, b: P3, r: number, r2 = r, n = 7, caps = true) { this.toward(a, b, (l) => this.lathe(caps ? [[0, 0], [r, 0], [r2, l], [0, l]] : [[r, 0], [r2, l]], n)); }
  ball(x: number, y: number, z: number, r: number, n = 10, sq = 1) { const m = Math.max(3, n >> 1); this.at(x, y, z, () => this.lathe(Array.from({ length: m + 1 }, (_, i): [number, number] => [Math.sin((i / m) * Math.PI) * r, -Math.cos((i / m) * Math.PI) * r * sq]), n)); }
  /** A band along any curve: `f(i, j)` gives point and which way is out. */
  sheet(w: number, h: number, f: (x: number, y: number) => { p: P3; n: P3; u: number; v: number }) { const at = this.count; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const q = f(i / w, j / h); this.vert(...q.p, ...q.n, q.u, q.v); } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = at + j * (w + 1) + i; this.face(o, o + 1, o + w + 2); this.face(o, o + w + 2, o + w + 1); } }
  /** Leaves, thrown in a ball: both sides of each. */
  leaves(x: number, y: number, z: number, r: number, n: number, size: number, rng: Rng, sq = 0.85) {
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), c = rng.range(-0.8, 1), s = Math.sqrt(1 - c * c), k = r * (0.55 + 0.45 * Math.sqrt(rng.next())), N = v(s * Math.cos(a), c * sq, s * Math.sin(a)), q = v(x, y, z).addScaledVector(N, k); N.add(v(rng.range(-0.5, 0.5), rng.range(0, 0.7), rng.range(-0.5, 0.5))).normalize(); const X = v(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(N).normalize(), Y = N.clone().cross(X), g = size * rng.range(0.6, 1.2), P = (u: number, w: number): P3 => q.clone().addScaledVector(X, u * g).addScaledVector(Y, w * g).toArray() as Vec3; const A = P(0, -0.6), B = P(0.27, -0.05), C = P(0, 0.6), D = P(-0.27, -0.05), was = this.col, sh = rng.range(0.65, 1.2) * (0.6 + 0.4 * k / r); this.col = [was[0] * sh, was[1] * sh, was[2] * sh]; const o = this.count; for (const [e, U, W] of [[A, 0.5, 0], [B, 1, 0.5], [C, 0.5, 1], [D, 0, 0.5]] as const) this.vert(...e, N.x, N.y, N.z, U * this.size, W * this.size); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2); this.col = was; }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.count, w0 = new Uint8Array(n * 4).fill(128), w1 = new Uint8Array(n * 4).fill(128), c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) c[i * 4 + j] = Math.round(Math.sqrt(clamp(this.c[i * 3 + j]!, 0, 1)) * 255); w1[i * 4 + 3] = 0; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(this.n, (x) => Math.round(clamp(x, -1, 1) * 32767)), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 4)); g.setAttribute('aW0', new THREE.BufferAttribute(w0, 4, true)); g.setAttribute('aW1', new THREE.BufferAttribute(w1, 4, true)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(Uint32Array.from(this.i), 1) : new THREE.BufferAttribute(Uint16Array.from(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

// ---- Patterns

const N = 512;
/** Lumpy noise that joins up with itself. */
const lump = (seed: number, x: number, y: number, n: number) => { const X = ((x * n) % n + n) % n, Y = ((y * n) % n + n) % n, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), h = (p: number, q: number) => (hash32(seed, p % n, q % n) & 1023) / 1023; return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
const fbm = (seed: number, x: number, y: number, n: number) => lump(seed, x, y, n) * 0.5 + lump(seed + 1, x, y, n * 2) * 0.3 + lump(seed + 2, x, y, n * 4) * 0.2;
const edge = (d: number, w: number) => clamp(d / w, 0, 1), fr = (x: number) => x - Math.floor(x), tri = (x: number) => Math.abs(fr(x) - 0.5) * 2, sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type Px = [shade: number, second: number, high: number, gloss: number];
/** Grain running along v. */
const grain = (s: number, x: number, y: number) => { const w = lump(s, x, y, 3) * 0.12; return 0.42 + 0.3 * fbm(s + 5, fr(x * 4 + w), fr(y * 0.5), 16) + 0.14 * Math.sin((x * 9 + w * 8 + lump(s + 9, x, y, 2)) * TAU); };
const INK: ((x: number, y: number) => Px)[] = [
  (x, y) => { const n = fbm(1, x, y, 8); return [0.44 + 0.12 * n, 0, 0.5 + 0.1 * n, 0.25]; },
  // Squares of planks, laid across and along by turns, in a frame.
  (x, y) => { const c = Math.floor(x * 4) + Math.floor(y * 4), u = fr(x * 4), w = fr(y * 4), e = Math.min(u, 1 - u, w, 1 - w), f = e < 0.09, a = f ? (Math.min(u, 1 - u) < Math.min(w, 1 - w) ? 1 : 0) : (c & 1), q = a ? u : w, l = a ? w : u, k = f ? 0 : Math.floor(q * 5), g = f ? Math.abs(e - 0.09) : Math.min(fr(q * 5), 1 - fr(q * 5)) / 5, id = hash32(c, k, a, Math.floor(x * 4)) % 97 / 97, s = grain(20 + (hash32(k, c) % 5), fr(q * 0.25 + id), fr(l * 0.25 + id)); return [s * (0.78 + 0.35 * id) * (0.55 + 0.45 * edge(g, 0.012)), f ? 0.35 : 0, 0.3 + 0.7 * edge(g, 0.02), 0.72]; },
  // Black and white, with veins.
  (x, y) => { const c = (Math.floor(x * 4) + Math.floor(y * 4)) & 1, u = fr(x * 4), w = fr(y * 4), e = Math.min(u, 1 - u, w, 1 - w), vein = Math.abs(fbm(40 + c, x, y, 5) - 0.5) * 2, k = sm(0.09, 0, vein); return [c ? 0.62 - 0.22 * k : 0.6 + 0.35 * k, c ? 0 : 1, edge(e, 0.02), 0.85]; },
  // A damask: urns and leaves, standing in for each other row by row.
  (x, y) => { const row = Math.floor(y * 2), X = fr(x * 2 + (row & 1) * 0.5) - 0.5, Y = fr(y * 2) - 0.5, ax = Math.abs(X), a = Math.atan2(ax, Y), r = Math.hypot(ax, Y); let d = r - 0.17 - 0.09 * Math.cos(a * 5) - 0.05 * Math.cos(a * 2); d = Math.min(d, Math.abs(Math.hypot(ax - 0.27, Y + 0.12) - 0.13) - 0.022, Math.abs(Math.hypot(ax - 0.3, Y - 0.2) - 0.09) - 0.02, Math.hypot(ax * 1.6, Y + 0.4) - 0.07, Math.hypot(ax - 0.5, (Y - 0.02) * 0.7) - 0.05); d = Math.max(d, -(Math.abs(r - 0.1) - 0.014)); const k = sm(0.012, -0.012, d), n = fbm(50, x, y, 32); return [0.46 + 0.08 * n, k, 0.4 + 0.3 * k, 0.15 + 0.4 * k]; },
  (x, y) => { const s = grain(60, x, y); return [s, 0, 0.4 + 0.4 * s, 0.6]; },
  // The runner: a border each side, and medallions down the middle.
  (x, y) => { const e = Math.min(x, 1 - x), n = fbm(70, x, y, 64); let k = 0; if (e < 0.035) k = 0.85; else if (e < 0.16) { const u = (e - 0.035) / 0.125; k = Math.abs(u - 0.06) < 0.05 || Math.abs(u - 0.94) < 0.05 ? 1 : sm(0.24, 0.2, Math.hypot(u - 0.5, (fr(y * 8) - 0.5) * 0.9) + 0.07 * Math.cos(Math.atan2(u - 0.5, fr(y * 8) - 0.5) * 6)); } else { const u = (x - 0.5) / 0.34, w = (fr(y) - 0.5) * 2, d = Math.abs(u) + Math.abs(w), a = Math.atan2(u, w), r = Math.hypot(u, w), z = Math.abs(u) + Math.abs(1 - Math.abs(w)); k = Math.max(sm(0.05, 0.02, Math.abs(d - 0.78)), sm(0.04, 0.015, Math.abs(d - 0.66)), sm(0.03, -0.02, r - 0.28 - 0.12 * Math.cos(a * 8)) * (r < 0.12 ? 0 : 1), sm(0.03, -0.02, z - 0.3), sm(0.03, 0, Math.hypot(Math.abs(u) - 0.72, Math.abs(w) - 0.62) - 0.12)); } const we = 0.5 + 0.5 * Math.sin(y * N * 0.8) * Math.sin(x * N * 0.8); return [0.36 + 0.12 * n + 0.1 * we, k, 0.3 + 0.25 * k + 0.2 * we, 0.02]; },
  // Dressed stone in courses.
  (x, y) => { const r = Math.floor(y * 4), u = fr(x * 2 + (r & 1) * 0.5), w = fr(y * 4), e = Math.min(u * 2, (1 - u) * 2, w, 1 - w), n = fbm(80, x, y, 6), id = (hash32(r, Math.floor(x * 2 + (r & 1) * 0.5) & 1) % 31) / 31; return [(0.44 + 0.14 * n + 0.05 * id) * (0.7 + 0.3 * edge(e, 0.03)), 0, 0.3 + 0.6 * edge(e, 0.05) + 0.1 * n, 0.42]; },
  (x, y) => { const n = fbm(90, x, y, 12); return [0.42 + 0.2 * n, 0, 0.5, 0.92]; },
  (x, y) => { const w = Math.sin(x * TAU * 32) * Math.sin(y * TAU * 32), n = fbm(95, x, y, 6); return [0.47 + 0.05 * w + 0.07 * n, 0, 0.5 + 0.2 * w, 0.05]; },
  // Books: four shelves of them, none of the same height.
  (x, y) => { const s = Math.floor(y * 4), w = fr(y * 4); if (w < 0.1) return [0.3 + 0.2 * grain(61, fr(y), x), 0, 1, 0.5]; let a = 0, i = 0; const R = new Rng(hash32(700, s)); let id = 0, wd = 0; while (a < 1) { wd = R.range(0.018, 0.045); id = R.next(); i++; if (x < a + wd || i > 80) break; a += wd; } const u = (x - a) / wd, h = 0.55 + 0.36 * fr(id * 7.3); if (w > 0.1 + h * 0.9) return [0.05, 0, 0, 0.1]; const band = Math.abs(w - 0.25) < 0.012 || Math.abs(w - 0.1 - h * 0.72) < 0.012; return [(0.25 + 0.45 * fr(id * 3.7)) * (0.5 + 0.5 * Math.sin(clamp(u, 0, 1) * Math.PI)), band ? 1 : fr(id * 11.1) * 0.55, 0.4 + 0.5 * Math.sin(clamp(u, 0, 1) * Math.PI), 0.35]; },
  // Tiles with stars in.
  (x, y) => { const u = fr(x * 4) - 0.5, w = fr(y * 4) - 0.5, au = Math.abs(u), aw = Math.abs(w), a = Math.min(Math.max(au, aw), (au + aw) * 0.7071), e = 0.5 - Math.max(au, aw), k = a < 0.27 && a > 0.225 ? 0 : a < 0.12 ? 0 : a < 0.225 ? 1 : (au + aw > 0.86 ? 1 : 0.18), n = fbm(110, x, y, 8); return [(0.42 + 0.14 * n) * (0.6 + 0.4 * edge(e, 0.025)), k, edge(e, 0.03) * 0.8 + 0.1, 0.62]; },
  (x, y) => { const r = Math.floor(y * 8), u = fr(x * 6 + (r & 1) * 0.5), w = fr(y * 8), id = (hash32(r, Math.floor(x * 6 + (r & 1) * 0.5) % 6, 3) % 61) / 61, e = Math.min(u, 1 - u); return [(0.3 + 0.32 * id + 0.12 * fbm(120, x, y, 8)) * (0.35 + 0.65 * edge(e, 0.05)) * (0.45 + 0.55 * edge(w, 0.2)), id > 0.86 ? 0.5 : 0, 1 - w, 0.35]; },
  (x, y) => { const r = Math.floor(y * 16), u = fr(x * 6 + (r & 1) * 0.5), w = fr(y * 16), id = (hash32(r, Math.floor(x * 6 + (r & 1) * 0.5) % 6, 5) % 61) / 61, e = Math.min(u * 2.6, (1 - u) * 2.6, w, 1 - w), m = edge(e, 0.13); return [m > 0.6 ? 0.34 + 0.3 * id : 0.62, m > 0.6 ? 0 : 0.6, m, 0.1]; },
  // A rug, whole.
  (x, y) => { const e = Math.min(x, 1 - x, y, 1 - y), X = x - 0.5, Y = y - 0.5, r = Math.hypot(X, Y), a = Math.atan2(Y, X), n = fbm(130, x, y, 64), we = 0.5 + 0.5 * Math.sin(y * N * 0.8) * Math.sin(x * N * 0.8); let k = 0; if (e < 0.012) k = 0.7; else if (e < 0.11) k = Math.abs(e - 0.018) < 0.005 || Math.abs(e - 0.1) < 0.005 ? 1 : sm(0.02, 0.012, Math.hypot(e - 0.06, (fr((Math.abs(X) > Math.abs(Y) ? y : x) * 14) - 0.5) / 14)); else k = Math.max(sm(0.008, 0, Math.abs(r - 0.3 - 0.025 * Math.cos(a * 12)) - 0.005), sm(0.01, -0.01, r - 0.2 - 0.05 * Math.cos(a * 8)) * (Math.abs(r - 0.11 - 0.02 * Math.cos(a * 8)) < 0.012 ? 0 : 1), sm(0.01, 0, Math.hypot(Math.abs(X) - 0.3, Math.abs(Y) - 0.3) - 0.05 - 0.015 * Math.cos(Math.atan2(Math.abs(Y) - 0.3, Math.abs(X) - 0.3) * 5))); return [0.38 + 0.12 * n + 0.08 * we, k, 0.3 + 0.2 * k + 0.2 * we, 0.02]; },
  // Four pictures: a house on a hill, a ship, a pear, and the family's idea of a map.
  (x, y) => { const q = (x > 0.5 ? 1 : 0) + (y > 0.5 ? 2 : 0), u = fr(x * 2), w = fr(y * 2), n = fbm(140 + q, u, w, 10); let s = 0.3 + 0.35 * w + 0.2 * n, k = 0.9 - w * 0.6; if (q === 0) { const hill = 0.32 + 0.14 * Math.sin(u * 5 + 0.4); if (w < hill) { s = 0.12 + 0.3 * n; k = 0.1; } if (Math.abs(u - 0.52) < 0.1 && w > 0.3 && w < 0.56 + 0.1 - Math.abs(u - 0.52)) { s = w < 0.56 ? 0.55 : 0.08; k = 0.3; } } else if (q === 1) { if (w < 0.3 + 0.02 * Math.sin(u * 40)) { s = 0.16 + 0.2 * tri(u * 6 + n); k = 0; } if (w > 0.27 && w < 0.33 && Math.abs(u - 0.5) < 0.22 - (0.33 - w)) { s = 0.06; k = 0.1; } if (w > 0.36 && w < 0.8 && Math.abs(u - 0.47) < 0.2 * (0.82 - w) + 0.02 * Math.sin(w * 30)) { s = 0.85; k = 0.8; } } else if (q === 2) { s = 0.12 + 0.12 * n; k = 0.1; const p = Math.hypot((u - 0.5) * (1.1 + 0.9 * sm(0.4, 0.75, w)), w - 0.42) - 0.21; if (p < 0) { s = 0.5 + 0.4 * sm(0.1, -0.2, u - 0.5 + (0.4 - w)); k = 0.85; } if (Math.abs(u - 0.5 - (w - 0.62) * 0.2) < 0.012 && w > 0.6 && w < 0.78) { s = 0.1; k = 0; } } else { s = 0.6 + 0.1 * n; k = 0.6; const g = Math.min(tri(u * 2 + 0.2), tri(w * 2 + 0.3), tri(u + w)); if (g < 0.03) { s = 0.1; k = 0; } } return [s, k, 0.5, 0.45]; },
  (x, y) => { const u = Math.abs(x - 0.5) * 2, r = Math.abs(u) < 0.06 ? 0.3 : 0; return [0.4 + 0.2 * (1 - u) + r * 0.4 + 0.1 * Math.abs(Math.sin((y - u * 0.3) * 26)), 0.2 * y, 0.5, 0.35]; },
];
/** Draws every pattern, a few rows at a time. */
export function* patterns(): Generator<void, THREE.DataArrayTexture> {
  const d = new Uint8Array(N * N * 4 * INK.length);
  for (let l = 0; l < INK.length; l++) { const f = INK[l]!; for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) { const q = f((x + 0.5) / N, (y + 0.5) / N), o = (l * N * N + y * N + x) * 4; for (let i = 0; i < 4; i++) d[o + i] = clamp(q[i]!, 0, 1) * 255; } if (y % 8 === 7) yield; } }
  const t = new THREE.DataArrayTexture(d, N, N, INK.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---- The one material

/** Colours of one floor. `pal`: floorboards, wallpaper, painted wood, cushions, tiles, and what its plants are. Each has a second colour for the pattern. */
export interface Look { pal: readonly Rgb[]; second: readonly Rgb[] }
export interface Shine { /** Light through each of six round windows, in the axes of the thing drawn. */ uWin: { value: THREE.Color[] }; /** From lamps and hearths; from everywhere; how far the baking has got. */ uLamps: { value: THREE.Color }; uFill: { value: THREE.Color }; uBaked: { value: number }; /** Six suns: towards them, their light, up on the floor they shine on, and one way across the window. */ uSD: { value: THREE.Vector3[] }; uSC: { value: THREE.Color[] }; uSU: { value: THREE.Vector3[] }; uSX: { value: THREE.Vector3[] }; /** Which of them the game's own sun is doing. */ uNow: { value: number }; uPal: { value: THREE.Color[] }; uSec: { value: THREE.Color[] }; /** Metres to where it is quite dark, or 0. */ uFog: { value: number }; uFogC: { value: THREE.Color } }
export const shine = (): Shine => ({ uWin: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) }, uLamps: { value: new THREE.Color(1, 0.62, 0.3) }, uFill: { value: new THREE.Color(0.1, 0.1, 0.1) }, uBaked: { value: 1 }, uSD: { value: Array.from({ length: 6 }, () => v(0, 1, 0)) }, uSC: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) }, uSU: { value: Array.from({ length: 6 }, () => v(0, 1, 0)) }, uSX: { value: Array.from({ length: 6 }, () => v(1, 0, 0)) }, uNow: { value: -1 }, uPal: { value: Array.from({ length: 6 }, () => new THREE.Color(1, 1, 1)) }, uSec: { value: Array.from({ length: 6 }, () => new THREE.Color(0.5, 0.5, 0.5)) }, uFog: { value: 0 }, uFogC: { value: new THREE.Color(0, 0, 0) } });
export const dress = (s: Shine, l: Look) => { l.pal.forEach((c, i) => s.uPal.value[i]!.setRGB(...c)); l.second.forEach((c, i) => s.uSec.value[i]!.setRGB(...c)); };
/** The pattern of a round window, as light: 1 in the clear and 0 behind the stone. `q` is metres from its middle. */
export const ROSE_GLSL = /* glsl */ `float roseAt(vec2 q) { float r = length(q); if (r > 5.2) return 0.0; float a = atan(q.y, q.x) / 6.2831853 * 12.0, s = abs(fract(a) - 0.5) * r * 0.5236, w = 0.1; float rib = r > 1.5 ? smoothstep(w - 0.05, w + 0.05, r * 0.2618 - s) : 1.0, ring = smoothstep(w - 0.04, w + 0.06, min(abs(r - 1.5), abs(r - 3.5))); float lobe = r > 3.5 ? smoothstep(0.0, 0.1, 0.86 - length(vec2((fract(a) - 0.5) * 4.35 * 0.5236, r - 4.2))) : 1.0; return rib * ring * lobe * smoothstep(5.2, 5.1, r); }`;
/** `sunny` for the hall, where six suns come in at six windows; 'real' for what moves about in it. The rest of the house does without. */
export function houseMat(lit: LitUniforms, tile: THREE.IUniform, s: Shine, sunny: boolean | 'real', o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const real = sunny === 'real'; if (real) sunny = false;
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.7, ...o }), lit, {
    key: `house${real ? 2 : sunny ? 1 : 0}`, uniforms: { ...s, uTile: tile },
    vertPars: /* glsl */ `attribute vec4 aC, aK, aW0, aW1; varying vec3 vCo, vBk, vPl; varying vec2 vTx; varying vec4 vKi; varying vec3 vNl; uniform vec3 uWin[6]; uniform vec3 uLamps, uFill; uniform float uBaked;`,
    vertBegin: /* glsl */ `vCo = aC.rgb * aC.rgb; vKi = aK; vTx = uv; vPl = position; vNl = normal; { vec4 q0 = aW0 * aW0, q1 = aW1 * aW1; vec3 w = uWin[0] * q0.x + uWin[1] * q0.y + uWin[2] * q0.z + uWin[3] * q1.x + uWin[4] * q1.y + uWin[5] * q1.z; vBk = mix(uFill * (0.75 + 0.25 * normal.y), w + uFill * q0.w + uLamps * q1.w, uBaked); }`,
    fragPars: /* glsl */ `varying vec3 vCo, vBk, vPl, vNl; varying vec2 vTx; varying vec4 vKi; uniform highp sampler2DArray uTile; uniform vec3 uPal[6], uSec[6]; uniform float uFog; uniform vec3 uFogC; vec4 hTx; vec2 hSl = vec2(0.0); float hNow = 1.0; vec3 hSun = vec3(0.0);
      vec3 skyH(vec3 p, vec3 n) { return vBk; }
      ${sunny ? `uniform vec3 uSD[6], uSC[6], uSU[6], uSX[6]; uniform float uNow; ${ROSE_GLSL}
      vec3 sunH(vec3 p) { return sunAt(p) * hNow; }` : `vec3 sunH(vec3 p) { return ${real ? 'sunAt(p)' : 'vec3(0.0)'}; }`}
      #define skyAt skyH
      #define sunAt sunH`,
    color: /* glsl */ `{ float la = floor(vKi.x + 0.5); hTx = texture(uTile, vec3(vTx, la)); int pi = int(vKi.z + 0.5); vec3 a = vCo, b;
      if (pi > 0) { b = uSec[pi - 1] * vCo; a *= uPal[pi - 1]; } else b = la > 4.5 && la < 5.5 ? vec3(0.62, 0.4, 0.13) : la > 8.5 && la < 9.5 ? vec3(0.45, 0.3, 0.12) : la > 13.5 && la < 14.5 ? vec3(0.8, 0.52, 0.26) : a * 0.25 + vec3(0.02);
      diffuseColor.rgb = mix(a, b, hTx.g) * (hTx.r * 2.0); float far = length(vViewPosition), k = smoothstep(26.0, 7.0, far); if (k > 0.0) { vec2 dx = dFdx(vTx), dy = dFdy(vTx); hSl = vec2(texture(uTile, vec3(vTx + dx, la)).b - hTx.b, texture(uTile, vec3(vTx + dy, la)).b - hTx.b) * k; }
      ${sunny ? `hNow = 0.0; vec3 nl = normalize(vNl); for (int i = 0; i < 6; i++) { vec3 d = uSD[i], u = uSU[i]; float up = dot(vPl, u), t = (22.0 - up) / max(dot(d, u), 0.1); vec3 q = vPl + d * t - u * 22.0; if (dot(q, q) > 27.5) continue; float g = roseAt(vec2(dot(q, uSX[i]), dot(q, cross(u, uSX[i])))); if (abs(float(i) - uNow) < 0.5) hNow = g; hSun += uSC[i] * (g * max(dot(nl, d), 0.0) * 0.3183); }` : ''} }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec3 t = abs(det) * normal - sign(det) * 0.014 * (hSl.x * q1 + hSl.y * q2); if (dot(t, t) > 1e-20) normal = normalize(t); }`,
    rough: 'roughnessFactor = clamp(1.0 - 0.75 * max(hTx.a, vKi.w), 0.16, 0.95);',
    emissive: /* glsl */ `totalEmissiveRadiance += diffuseColor.rgb * hSun + vCo * vKi.y;`,
  });
  const was = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (uFog > 0.0) { float f = length(vViewPosition) / uFog; gl_FragColor.rgb = mix(uFogC, gl_FragColor.rgb, exp(-f * f)); }'); };
  return m;
}
