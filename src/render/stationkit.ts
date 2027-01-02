import * as THREE from 'three';
import { MAP_Z } from './depth';
import { TAU, clamp, type Rgb } from '../core/math';
import { patchLit, type LitUniforms } from './lit';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import type { HullStyle, Faction } from '../universe/civ';

/**
 * Building blocks for things people make in space: a mesh kit whose texture coordinates are metres,
 * and one hull material that draws plates, windows, decks and signs from them at any distance.
 */

/** Surface kinds. The shader draws each from metric texture coordinates. */
export const K = {
  metal: 0, hull: 1, windows: 2, lamp: 3, solar: 4, radiator: 5, deck: 6, wall: 7, paint: 8, sign: 9, leaf: 10, tile: 11, box: 12, hazard: 13, engine: 14, glass: 15, screen: 16,
} as const;

const PEAK = 40; // brightest light a vertex can carry
const enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255);

interface Paint { col: Rgb; kind: number; seed: number; light: Rgb }
export type Ring = [x: number, y: number, z: number][];
/** Radius, height, then optionally what the band above this point is made of. */
export type Prof = readonly [r: number, h: number, kind?: number, col?: Rgb];

const ma = new THREE.Vector3(), mb = new THREE.Vector3();

export class Kit {
  nv = 0;
  ni = 0;
  pos = new Float32Array(3 * 4096);
  nor = new Int8Array(4 * 4096);
  uv = new Float32Array(2 * 4096);
  col = new Uint8Array(4 * 4096);
  lit = new Uint8Array(4 * 4096);
  idx = new Uint32Array(3 * 4096);
  private e = new THREE.Matrix4().elements;
  private stack: { e: THREE.Matrix4['elements']; flip: boolean }[] = [];
  private flip = false;
  private p: Paint = { col: [0.5, 0.5, 0.5], kind: 0, seed: 0, light: [0, 0, 0] };
  /** Texture metres per real metre: small craft use finer plates. */
  fine = 1;

  /** A mirrored kit builds everything left for right, lettering excepted. */
  constructor(mirror = false) {
    if (mirror) { this.e = new THREE.Matrix4().makeScale(-1, 1, 1).elements; this.flip = true; }
  }

  private grow(v: number, i: number) {
    if ((this.nv + v) * 3 > this.pos.length) {
      const up = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a); return b; };
      this.pos = up(this.pos); this.nor = up(this.nor); this.uv = up(this.uv); this.col = up(this.col); this.lit = up(this.lit);
    }
    if (this.ni + i > this.idx.length) { const b = new Uint32Array(this.idx.length * 2); b.set(this.idx); this.idx = b; }
  }
  /** What the next pieces are made of. */
  mat(col: Rgb, kind: number = K.metal, seed = 0): this {
    this.p = { col, kind, seed, light: [0, 0, 0] };
    return this;
  }
  /** Next pieces shine by themselves. */
  glow(col: Rgb, power: number, kind: number = K.lamp): this {
    this.p = { col: [0.02, 0.02, 0.02], kind, seed: 0, light: [col[0] * power, col[1] * power, col[2] * power] };
    return this;
  }
  /** Where a point of the piece being drawn comes out. */
  place(x: number, y: number, z: number): [number, number, number] { const e = this.e; return [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!]; }
  in(m: THREE.Matrix4, fn: () => void): this {
    const flip = this.flip;
    this.stack.push({ e: this.e, flip });
    this.e = new THREE.Matrix4().fromArray(this.e).multiply(m).elements;
    this.flip = m.determinant() < 0 ? !flip : flip;
    fn();
    const s = this.stack.pop()!;
    this.e = s.e;
    this.flip = s.flip;
    return this;
  }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1): this {
    return this.in(new THREE.Matrix4().compose(ma.set(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), mb.set(s, s, s)), fn);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    this.grow(1, 0);
    const e = this.e, i = this.nv++, p = this.p, f = this.fine;
    this.pos[i * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    this.pos[i * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    this.pos[i * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    const a = e[0]! * nx + e[4]! * ny + e[8]! * nz, b = e[1]! * nx + e[5]! * ny + e[9]! * nz, c = e[2]! * nx + e[6]! * ny + e[10]! * nz, l = 127 / (Math.hypot(a, b, c) || 1);
    this.nor[i * 4] = a * l;
    this.nor[i * 4 + 1] = b * l;
    this.nor[i * 4 + 2] = c * l;
    this.uv[i * 2] = p.kind === K.sign || p.kind === K.screen ? u : u * f;
    this.uv[i * 2 + 1] = p.kind === K.sign || p.kind === K.screen ? v : v * f;
    for (let k = 0; k < 3; k++) {
      this.col[i * 4 + k] = enc(p.col[k]!);
      this.lit[i * 4 + k] = enc(p.light[k]! / PEAK);
    }
    this.col[i * 4 + 3] = p.kind;
    this.lit[i * 4 + 3] = Math.floor((((p.seed * 0.618034) % 1) + 1) % 1 * 255);
    return i;
  }
  face(a: number, b: number, c: number) {
    this.grow(0, 3);
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = this.flip ? c : b;
    this.idx[this.ni++] = this.flip ? b : c;
  }
  /** Flat quad, corners counter-clockwise seen from outside. */
  quad(a: Ring[0], b: Ring[0], c: Ring[0], d: Ring[0], uv?: readonly [number, number, number, number]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz);
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) < 1e-9) { nx = 0; ny = 1; nz = 0; }
    const [u0, v0, u1, v1] = uv ?? [-w / 2, 0, w / 2, h];
    const signs = this.p.kind === K.sign || this.p.kind === K.screen, [ul, ur] = signs && this.flip ? [u1, u0] : [u0, u1];
    const i = this.vert(...a, nx, ny, nz, ul, v0);
    this.vert(...b, nx, ny, nz, ur, v0);
    this.vert(...c, nx, ny, nz, ur, v1);
    this.vert(...d, nx, ny, nz, ul, v1);
    this.face(i, i + 1, i + 2);
    this.face(i, i + 2, i + 3);
  }
  tri(a: Ring[0], b: Ring[0], c: Ring[0]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], w = Math.hypot(ux, uy, uz) || 1;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, t = (vx * ux + vy * uy + vz * uz) / w;
    const i = this.vert(...a, nx, ny, nz, 0, 0);
    this.vert(...b, nx, ny, nz, w, 0);
    this.vert(...c, nx, ny, nz, t, Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - t * t)));
    this.face(i, i + 1, i + 2);
  }
  /** A flat rectangle cut into cells about `step` metres wide, so baked light has somewhere to go. */
  sheet(o: Ring[0], u: Ring[0], v: Ring[0], step: number) {
    const w = Math.hypot(...u), h = Math.hypot(...v), nu = Math.max(1, Math.round(w / step)), nv = Math.max(1, Math.round(h / step));
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], at = this.nv;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      this.vert(o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t, nx, ny, nz, s * w, t * h);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = at + j * (nu + 1) + i;
      this.face(a, a + 1, a + nu + 2);
      this.face(a, a + nu + 2, a + nu + 1);
    }
  }
  /** Box centred on x, z and standing on y. `b` chamfers the edges. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, b = 0) {
    const X = sx / 2, Z = sz / 2, y1 = y + sy;
    b = Math.min(b, X * 0.9, Z * 0.9, sy * 0.45);
    const x0 = x - X, x1 = x + X, z0 = z - Z, z1 = z + Z;
    this.quad([x0 + b, y + b, z1], [x1 - b, y + b, z1], [x1 - b, y1 - b, z1], [x0 + b, y1 - b, z1]);
    this.quad([x1 - b, y + b, z0], [x0 + b, y + b, z0], [x0 + b, y1 - b, z0], [x1 - b, y1 - b, z0]);
    this.quad([x1, y + b, z1 - b], [x1, y + b, z0 + b], [x1, y1 - b, z0 + b], [x1, y1 - b, z1 - b]);
    this.quad([x0, y + b, z0 + b], [x0, y + b, z1 - b], [x0, y1 - b, z1 - b], [x0, y1 - b, z0 + b]);
    this.quad([x0 + b, y1, z1 - b], [x1 - b, y1, z1 - b], [x1 - b, y1, z0 + b], [x0 + b, y1, z0 + b]);
    this.quad([x0 + b, y, z0 + b], [x1 - b, y, z0 + b], [x1 - b, y, z1 - b], [x0 + b, y, z1 - b]);
    if (!b) return;
    for (const s of [1, -1]) for (const t of [1, -1]) {
      // Three edges and a corner per octant; the winding follows the mirror count.
      const px = x + s * X, pz = z + t * Z, bx = px - s * b, bz = pz - t * b;
      const up = [bx, y1 - b, pz] as Ring[0], ur = [px, y1 - b, bz] as Ring[0], ut = [bx, y1, bz] as Ring[0], lp = [bx, y + b, pz] as Ring[0], lr = [px, y + b, bz] as Ring[0], lt = [bx, y, bz] as Ring[0];
      if (s * t > 0) { this.quad(lp, lr, ur, up); this.tri(up, ur, ut); this.tri(lr, lp, lt); }
      else { this.quad(lr, lp, up, ur); this.tri(ur, up, ut); this.tri(lp, lr, lt); }
    }
    for (const t of [1, -1]) {
      const pz = z + t * Z, bz = pz - t * b;
      if (t > 0) { this.quad([x0 + b, y1 - b, pz], [x1 - b, y1 - b, pz], [x1 - b, y1, bz], [x0 + b, y1, bz]); this.quad([x1 - b, y + b, pz], [x0 + b, y + b, pz], [x0 + b, y, bz], [x1 - b, y, bz]); }
      else { this.quad([x1 - b, y1 - b, pz], [x0 + b, y1 - b, pz], [x0 + b, y1, bz], [x1 - b, y1, bz]); this.quad([x0 + b, y + b, pz], [x1 - b, y + b, pz], [x1 - b, y, bz], [x0 + b, y, bz]); }
      const px = x + t * X, bx = px - t * b;
      if (t > 0) { this.quad([px, y1 - b, z1 - b], [px, y1 - b, z0 + b], [bx, y1, z0 + b], [bx, y1, z1 - b]); this.quad([px, y + b, z0 + b], [px, y + b, z1 - b], [bx, y, z1 - b], [bx, y, z0 + b]); }
      else { this.quad([px, y1 - b, z0 + b], [px, y1 - b, z1 - b], [bx, y1, z1 - b], [bx, y1, z0 + b]); this.quad([px, y + b, z1 - b], [px, y + b, z0 + b], [bx, y, z0 + b], [bx, y, z1 - b]); }
    }
  }
  /** Turned about Y. A band may name its own kind and paint. */
  lathe(prof: readonly Prof[], n: number, o: { flat?: boolean; a0?: number; a1?: number; crease?: number } = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, base = this.p, cr = Math.cos(o.crease ?? 0.6), R = Math.max(...prof.map((p) => Math.abs(p[0])));
    const nr: [number, number][] = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const dr = prof[i + 1]![0] - prof[i]![0], dh = prof[i + 1]![1] - prof[i]![1], l = Math.hypot(dr, dh) || 1;
      nr.push([dh / l, -dr / l]);
    }
    const bend = (i: number, j: number): [number, number] => {
      const a = nr[i]!, b = nr[j];
      return b && a[0] * b[0] + a[1] * b[1] > cr ? [a[0] + b[0], a[1] + b[1]] : a;
    };
    let v = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const p = prof[i]!, q = prof[i + 1]!, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) continue;
      if (p[2] !== undefined) this.p = { ...base, kind: p[2], col: p[3] ?? base.col, seed: base.seed + i };
      const A = bend(i, i - 1), B = bend(i, i + 1);
      for (let j = 0; j < n; j++) {
        const t0 = a0 + ((a1 - a0) * j) / n, t1 = a0 + ((a1 - a0) * (j + 1)) / n, m = (t0 + t1) / 2;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const [n0c, n0s, n1c, n1s] = o.flat ? [Math.cos(m), Math.sin(m), Math.cos(m), Math.sin(m)] : [c0, s0, c1, s1];
        const k = this.vert(c0 * p[0], p[1], s0 * p[0], n0c * A[0], A[1], n0s * A[0], t0 * R, v);
        this.vert(c1 * p[0], p[1], s1 * p[0], n1c * A[0], A[1], n1s * A[0], t1 * R, v);
        this.vert(c1 * q[0], q[1], s1 * q[0], n1c * B[0], B[1], n1s * B[0], t1 * R, v + len);
        this.vert(c0 * q[0], q[1], s0 * q[0], n0c * B[0], B[1], n0s * B[0], t0 * R, v + len);
        if (p[0] > 1e-5) this.face(k, k + 2, k + 1);
        if (q[0] > 1e-5) this.face(k, k + 3, k + 2);
      }
      v += len;
    }
    this.p = base;
  }
  /** Runs `fn` with +Y pointing from a to b, starting at a. */
  toward(a: Ring[0], b: Ring[0], fn: (len: number) => void) {
    ma.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = ma.length();
    this.in(new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ma.divideScalar(l)), new THREE.Vector3(1, 1, 1)), () => fn(l));
  }
  rod(a: Ring[0], b: Ring[0], r: number, n = 6, r2 = r, caps = false) {
    this.toward(a, b, (l) => this.lathe(caps ? [[0, 0], [r, 0], [r2, l], [0, l]] : [[r, 0], [r2, l]], n, { flat: n < 5 }));
  }
  /** Square bar between two points. */
  bar(a: Ring[0], b: Ring[0], w: number, h = w) {
    this.toward(a, b, (l) => this.box(0, 0, 0, w, l, h));
  }
  /** Lattice girder: four chords, posts and diagonals. */
  truss(a: Ring[0], b: Ring[0], w: number, t: number, h = w) {
    this.toward(a, b, (l) => {
      const n = Math.max(1, Math.round(l / Math.max(w, h))), c: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
      for (const [x, z] of c) this.box(x, 0, z, t, l, t);
      for (let i = 0; i <= n; i++) {
        const y = (i / n) * l, y1 = ((i + 1) / n) * l;
        for (let k = 0; k < 4; k++) {
          const p = c[k]!, q = c[(k + 1) % 4]!;
          this.toward([p[0], y, p[1]], [q[0], y, q[1]], (d) => this.lathe([[t * 0.42, 0], [t * 0.42, d]], 3, { flat: true }));
          if (i < n) { const f = (i + k) % 2 ? [p, q] : [q, p]; this.toward([f[0]![0], y, f[0]![1]], [f[1]![0], y1, f[1]![1]], (d) => this.lathe([[t * 0.36, 0], [t * 0.36, d]], 3, { flat: true })); }
        }
      }
    });
  }
  /** Skin over matching closed rings. `paint` may change the finish per band and side; null leaves a hole. */
  loft(rings: Ring[], o: { crease?: number; caps?: boolean | [boolean, boolean]; paint?: (i: number, j: number) => boolean | void } = {}) {
    const n = rings[0]!.length, m = rings.length, fn: THREE.Vector3[][] = [], cr = Math.cos(o.crease ?? 0.7), base = this.p;
    const mid = rings.map((r) => { const c = new THREE.Vector3(); for (const p of r) c.add(ma.set(...p)); return c.divideScalar(n); });
    const V = (p: Ring[0]) => new THREE.Vector3(...p);
    let vol = 0;
    for (let i = 0; i < m - 1; i++) {
      fn.push([]);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, a = V(rings[i]![j]!), b = V(rings[i]![k]!), c = V(rings[i + 1]![k]!), d = V(rings[i + 1]![j]!);
        const N = c.clone().sub(a).cross(d.clone().sub(b));
        vol += N.dot(a.add(c).multiplyScalar(0.5).sub(mid[i]!.clone().add(mid[i + 1]!).multiplyScalar(0.5)));
        fn[i]!.push(N.normalize());
      }
    }
    const out = vol >= 0 ? 1 : -1;
    const per = rings.map((r) => { const s = [0]; for (let j = 0; j < n; j++) { const a = r[j]!, b = r[(j + 1) % n]!; s.push(s[j]! + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); } return s; });
    const big = per.reduce((a, b) => (b[n]! > a[n]! ? b : a)), along = [0];
    for (let i = 1; i < m; i++) along.push(along[i - 1]! + mid[i]!.distanceTo(mid[i - 1]!));
    const nrm = new THREE.Vector3();
    const corner = (i: number, j: number, ri: number, rj: number) => {
      const f = fn[i]![j]!;
      nrm.set(0, 0, 0);
      for (const a of [ri - 1, ri]) for (const b of [rj - 1, rj]) { const g = fn[a]?.[(b + n) % n]; if (g && g.dot(f) > cr) nrm.add(g); }
      const p = rings[ri]![rj % n]!;
      return this.vert(p[0], p[1], p[2], nrm.x * out, nrm.y * out, nrm.z * out, along[ri]!, big[rj]!);
    };
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
      this.p = base;
      if (o.paint?.(i, j) === false) continue;
      const a = corner(i, j, i, j), b = corner(i, j, i, j + 1), c = corner(i, j, i + 1, j + 1), d = corner(i, j, i + 1, j);
      if (out > 0) { this.face(a, b, c); this.face(a, c, d); } else { this.face(a, c, b); this.face(a, d, c); }
    }
    this.p = base;
    const caps = Array.isArray(o.caps) ? o.caps : [o.caps ?? true, o.caps ?? true];
    [0, m - 1].forEach((e, q) => {
      if (!caps[q]) return;
      const c = mid[e]!, r = rings[e]!;
      for (let j = 0; j < n; j++) {
        const a = r[j]!, b = r[(j + 1) % n]!;
        if ((e === 0) === out > 0) this.tri([c.x, c.y, c.z], b, a); else this.tri([c.x, c.y, c.z], a, b);
      }
    });
  }
  ball(x: number, y: number, z: number, r: number, n = 16, ry = r) {
    const m = Math.max(4, n >> 1);
    this.at(x, y, z, () => this.lathe(Array.from({ length: m + 1 }, (_, i) => [Math.sin((i / m) * Math.PI) * r, -Math.cos((i / m) * Math.PI) * ry] as Prof), n, { crease: 1.2 }));
  }
  /** Lit lettering, centred, facing +Z. Returns its width. */
  text(s: Signs, str: string, x: number, y: number, z: number, h: number, col: Rgb, power: number, maxW = Infinity): number {
    const c = s.cell(str), w0 = h * c.aspect, k = Math.min(1, maxW / w0), w = w0 * k;
    h *= k;
    this.glow(col, power, K.sign).quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], c.uv);
    return w;
  }
  merge(o: Kit, m: THREE.Matrix4) {
    this.grow(0, 0);
    while ((this.nv + o.nv) * 3 > this.pos.length) this.grow(o.nv, 0);
    while (this.ni + o.ni > this.idx.length) this.grow(0, o.ni);
    const e = new THREE.Matrix4().fromArray(this.e).multiply(m).elements, b = this.nv, s = 1 / Math.cbrt(Math.abs(m.determinant()));
    for (let i = 0; i < o.nv; i++) {
      const x = o.pos[i * 3]!, y = o.pos[i * 3 + 1]!, z = o.pos[i * 3 + 2]!, a = o.nor[i * 4]! * s, c = o.nor[i * 4 + 1]! * s, d = o.nor[i * 4 + 2]! * s, j = b + i;
      for (let k = 0; k < 3; k++) {
        this.pos[j * 3 + k] = e[k]! * x + e[4 + k]! * y + e[8 + k]! * z + e[12 + k]!;
        this.nor[j * 4 + k] = e[k]! * a + e[4 + k]! * c + e[8 + k]! * d;
      }
    }
    this.uv.set(o.uv.subarray(0, o.nv * 2), b * 2);
    this.col.set(o.col.subarray(0, o.nv * 4), b * 4);
    this.lit.set(o.lit.subarray(0, o.nv * 4), b * 4);
    const turn = this.flip !== m.determinant() < 0;
    for (let i = 0; i < o.ni; i++) this.idx[this.ni + i] = o.idx[turn ? i - (i % 3) + [0, 2, 1][i % 3]! : i]! + b;
    this.nv += o.nv;
    this.ni += o.ni;
  }
  /** Adds light to everything from vertex `from` on that is not a lamp. */
  bake(light: (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Rgb) => void, from = 0, to = this.nv) {
    const o: Rgb = [0, 0, 0];
    for (let i = from; i < to; i++) {
      const k = this.col[i * 4 + 3]!;
      if (k === K.lamp || k === K.sign || k === K.screen || k === K.engine) continue;
      light(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!, this.nor[i * 4]! / 127, this.nor[i * 4 + 1]! / 127, this.nor[i * 4 + 2]! / 127, o);
      for (let c = 0; c < 3; c++) this.lit[i * 4 + c] = enc(o[c]! / PEAK);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setAttribute('aL', new THREE.BufferAttribute(this.lit.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : new Uint16Array(this.idx.subarray(0, this.ni)), 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Superellipse cross-section: `e` 2 is round, 4 a soft box. Lies in the XY plane at z. */
export function oval(z: number, w: number, h: number, y: number, e: number, n: number, x = 0, turn = 0): Ring {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + turn) / n) * TAU, c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
    return [x + c * k * w, y + s * k * h, z] as Ring[0];
  });
}

const FONT = '"Barlow Semi Condensed", "Arial Narrow", sans-serif';
/** One sheet of lettering per station, drawn as it is asked for. */
export class Signs {
  private c = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  readonly tex: THREE.CanvasTexture;
  private cells = new Map<string, { uv: [number, number, number, number]; aspect: number }>();
  private jobs: (() => void)[] = [];
  private x = 4;
  private y = 4;
  private dead = false;
  constructor(readonly S = 1024, readonly H = S) {
    this.c.width = S;
    this.c.height = H;
    this.g = this.c.getContext('2d')!;
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, S, H);
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.anisotropy = 8;
    void Promise.all(['600', '500'].map((f) => document.fonts?.load(`${f} 40px "Barlow Semi Condensed"`))).then(() => { if (!this.dead) this.redraw(); }).catch(() => undefined);
  }
  private redraw() {
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, this.S, this.H);
    for (const j of this.jobs) j();
    this.tex.needsUpdate = true;
  }
  private slot(w: number, h: number) {
    if (this.x + w + 4 > this.S) { this.x = 4; this.y += 60; }
    const x = this.x, y = Math.min(this.y, this.H - h - 4);
    this.x += w + 6;
    return { x, y, uv: [x / this.S, 1 - (y + h) / this.H, (x + w) / this.S, 1 - y / this.H] as [number, number, number, number], aspect: w / h };
  }
  cell(s: string) {
    const have = this.cells.get(s);
    if (have) return have;
    const g = this.g, H = 54, up = s.toUpperCase();
    g.font = `600 44px ${FONT}`;
    g.letterSpacing = '3px';
    const w = Math.min(this.S - 12, Math.ceil(g.measureText(up).width) + 10), c = this.slot(w, H);
    const draw = () => { g.font = `600 44px ${FONT}`; g.letterSpacing = '3px'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(up, c.x + 5, c.y + H / 2 + 2, w - 10); };
    draw();
    this.jobs.push(draw);
    this.cells.set(s, c);
    this.tex.needsUpdate = true;
    return c;
  }
  /** Free artwork, `w` by `h` pixels, no taller than two rows. */
  art(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
    const have = this.cells.get(key);
    if (have) return have;
    this.x = 4; this.y += 60;
    const c = this.slot(w, h);
    this.x = this.S;
    this.y += Math.max(0, h - 54);
    const draw = () => { this.g.save(); this.g.translate(c.x, c.y); this.g.beginPath(); this.g.rect(0, 0, w, h); this.g.clip(); paint(this.g); this.g.restore(); };
    draw();
    this.jobs.push(draw);
    this.cells.set(key, c);
    return c;
  }
  dispose() {
    this.dead = true;
    this.tex.dispose();
  }
}

/** House colours, toned down to believable paint. */
/** Whose way of building ships it is. The Dominion took theirs from the Choir, and painted over the marks. */
export type Shape = Exclude<HullStyle, 'iron'>;
export interface Livery { style: Shape; /** Jets, if not their usual colour, and crates. */ hot?: Rgb; boxes?: readonly Rgb[]; iron?: boolean; main: Rgb; alt: Rgb; trim: Rgb; dark: Rgb; steel: Rgb; light: Rgb; patch: number }
export function livery(f: Faction | null): Livery {
  const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const steel: Rgb = [0.27, 0.27, 0.275], dark: Rgb = [0.05, 0.052, 0.058];
  if (!f) return { style: 'patched', main: [0.36, 0.34, 0.3], alt: [0.17, 0.18, 0.18], trim: [0.45, 0.25, 0.06], dark, steel, light: [1, 0.8, 0.55], patch: 0.7 };
  const calm = (c: Rgb): Rgb => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix(c, [l, l, l], 0.35); }, h = calm(f.hull), t = f.style === 'clean' ? mix(f.trim, [0.06, 0.08, 0.12], 0.35) : calm(f.trim);
  switch (f.style) {
    case 'brass': return { style: f.style, main: mix([0.5, 0.44, 0.35], h, 0.45), alt: mix(h, [0.13, 0.085, 0.045], 0.65), trim: t, dark, steel: [0.3, 0.25, 0.19], light: f.light, patch: 0.12 };
    case 'clean': return { style: f.style, main: mix(h, [0.6, 0.62, 0.64], 0.5), alt: [0.3, 0.33, 0.37], trim: t, dark, steel: [0.34, 0.35, 0.37], light: f.light, patch: 0 };
    case 'patched': return { style: f.style, main: mix(h, [0.22, 0.17, 0.14], 0.35), alt: mix(t, [0.2, 0.2, 0.19], 0.4), trim: [0.5, 0.33, 0.08], dark, steel: [0.24, 0.22, 0.2], light: f.light, patch: 1 };
    case 'crystal': return { style: f.style, main: mix(h, [0.2, 0.19, 0.27], 0.55), alt: mix(h, [0.05, 0.04, 0.1], 0.7), trim: mix(t, [0.03, 0.025, 0.06], 0.3), dark: [0.03, 0.028, 0.045], steel: [0.25, 0.24, 0.32], light: f.light, patch: 0.05 };
    case 'iron': return { style: 'crystal', main: [0.066, 0.066, 0.072], alt: [0.034, 0.034, 0.038], trim: [0.42, 0.01, 0.018], dark: [0.016, 0.016, 0.018], steel: [0.17, 0.17, 0.18], light: f.light, patch: 0, hot: [1, 0.2, 0.1], boxes: [[0.05, 0.05, 0.055], [0.4, 0.012, 0.02], [0.16, 0.16, 0.165]], iron: true };
    default: return { style: f.style, main: mix(h, [0.36, 0.36, 0.25], 0.45), alt: mix(h, [0.05, 0.08, 0.04], 0.45), trim: mix(t, [0.5, 0.42, 0.28], 0.4), dark: [0.04, 0.045, 0.035], steel: [0.3, 0.28, 0.21], light: f.light, patch: 0.15 };
  }
}

// ---------------------------------------------------------------- material

export const FLOODS = 8;
/** Uniforms one station or fleet shares between its materials. */
export interface HullUniforms {
  [k: string]: THREE.IUniform;
}
export function hullUniforms(detail: THREE.Texture, l: Livery, sign: THREE.Texture | null): HullUniforms {
  return {
    uDetail: { value: detail }, uSign: { value: sign }, uLight: { value: new THREE.Color(...l.light) }, uTrim: { value: new THREE.Color(...l.trim) }, uPatch: { value: l.patch }, uTime: { value: 0 },
    uShineE: { value: new THREE.Color(0, 0, 0) }, uShineV: { value: new THREE.Vector3(1, 0, 0) },
    uFlood: { value: Array.from({ length: FLOODS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uFloodC: { value: Array.from({ length: FLOODS }, () => new THREE.Vector3()) },
    uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 },
    uSunL: { value: new THREE.Vector3(0, 1, 0) }, uEyeL: { value: new THREE.Vector3() }, uDeck: { value: new THREE.Vector3() }, uSpin: { value: 0 }, uSide: { value: 1 },
    uBurn: { value: 1 }, uHurt: { value: 0 }, uDim: { value: new THREE.Color(1, 1, 1) }, uRoom: { value: new THREE.Vector4() }, uOpen: { value: 0 }, uMist: { value: new THREE.Vector4(0, 0, 0, 0) }, uTwin: { value: 0 },
  };
}

const FRAG_PARS = /* glsl */ `
${MAP_Z}  uniform sampler2D uDetail, uSign, uShadow; uniform vec3 uLight, uTrim, uShineE, uShineV, uSunL, uEyeL, uDeck; uniform float uPatch, uTime, uShadowOn, uSide; uniform mat4 uShadowM;
  uniform vec4 uFlood[${FLOODS}]; uniform vec3 uFloodC[${FLOODS}];
  varying vec2 vM; varying vec4 vCol; varying vec4 vLt; varying vec3 vLP; varying vec3 vLN; varying vec4 vInst;
  #ifdef FLAG
  uniform float uHurt;
  /** 0 whole to 1 burnt out, in patches a few decks across. */
  float burnt(vec3 p) { return uHurt < 0.01 ? 0.0 : smoothstep(0.62 - uHurt * 0.42, 0.52 - uHurt * 0.42, texture2D(uDetail, p.xz / 610.0 + p.y / 370.0).r * 0.7 + texture2D(uDetail, p.zy / 170.0).r * 0.3 - 0.1); }
  #endif
  #ifdef ROOMS
  uniform vec3 uDim; uniform vec4 uRoom, uMist; uniform float uOpen, uTwin;
  #endif
  float gSun, gSky, gMetal, gRough, gKind; vec3 gEmit, gBake; vec2 gTilt;
  vec3 sunX(vec3 p) { return sunAt(p) * gSun; }
  vec3 skyX(vec3 p, vec3 n) { return skyAt(p, n) * gSky; }
  #define sunAt sunX
  #define skyAt skyX
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** Riveted plates in courses. x: seam darkness, y: random per plate, zw: random tilt. */
  vec4 plates(vec2 p, vec2 size, float seam, float sd, float px) {
    float row = floor(p.y / size.y), o = h21(vec2(row, sd * 91.0));
    float x = p.x / size.x + o * 7.0, c = floor(x), h = h21(vec2(c, row + sd * 57.0));
    vec2 f = vec2(fract(x), fract(p.y / size.y)), s = size;
    if (h > 0.62) { float q = floor(f.x * 2.0); f.x = fract(f.x * 2.0); s.x *= 0.5; c += q * 0.5; h = h21(vec2(c * 3.1, row + sd * 57.0)); }
    else if (h < 0.2) { float q = floor(f.y * 2.0); f.y = fract(f.y * 2.0); s.y *= 0.5; h = h21(vec2(c, row * 2.0 + q + 77.0 + sd * 57.0)); }
    vec2 d2 = min(f, 1.0 - f) * s; float d = min(d2.x, d2.y);
    float k = (1.0 - smoothstep(seam, seam + px * 1.2, d)) * clamp(seam * 2.5 / px, 0.0, 1.0);
    return vec4(k, h, h21(vec2(h * 71.0, c)) - 0.5, h21(vec2(row, h * 93.0)) - 0.5);
  }
  /** Lit rooms behind a hull at one level of detail: each level merges four windows into one, so the count of lights suits the distance. */
  vec4 rooms(vec2 p, float lv, float sd, float px) {
    vec2 size = vec2(3.4, 3.9) * exp2(lv), q = p / size, id = floor(q), f = fract(q) - 0.5;
    float a = h21(id + sd * 113.0 + lv * 17.0), b = h21(id.yx * 1.7 + sd * 31.0 + lv * 5.0);
    vec2 w = vec2(0.27, 0.21), e = px / size, m = clamp((w - abs(f)) / e + 0.5, 0.0, 1.0);
    // Whole decks and districts keep the same hours.
    float busy = texture2D(uDetail, id * size / vec2(620.0, 210.0) + sd).r, deck = h21(vec2(floor(id.y * exp2(lv) / 4.0), sd * 19.0));
    float on = step(a, clamp((busy - 0.36) * 2.6 + (deck - 0.5) * 0.7, 0.03, 0.9));
    vec3 c = mix(vec3(1.0, 0.68, 0.36), b < 0.3 ? uLight : b < 0.82 ? vec3(1.0, 0.76, 0.48) : vec3(0.75, 0.88, 1.0), 0.75);
    #ifdef ROOMS
    // Nobody has hung curtains in the great halls: red lamps, white lamps, and the odd furnace.
    if (uMist.w > 0.0) c = (b < 0.42 ? uLight * 1.3 : b < 0.86 ? vec3(0.62, 0.8, 1.0) : vec3(1.0, 0.5, 0.2)) * 0.8;
    #endif
    return vec4(c * on * (0.25 + 1.6 * b * b), 1.0) * (m.x * m.y);
  }
  float stat(vec3 q, float b) {
    #if __VERSION__ >= 300
    vec2 s = vec2(1.0 / 2048.0); float v = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) v += step(q.z - b, mapZ(texture2D(uShadow, q.xy + vec2(float(i), float(j)) * s * 0.8).r));
    return v / 9.0;
    #else
    return 1.0;
    #endif
  }`;

/** Overhead strips in the docking hall, mirrored in the deck. Must match the fittings in stationdeck.ts. */
export const STRIPS = [-45, -15, 15, 45] as const;
const COLOR = /* glsl */ `
{
  gKind = floor(vCol.a * 255.0 + 0.5);
  vec3 base = vCol.rgb * vCol.rgb; vec3 L = vLt.rgb * vLt.rgb * ${PEAK.toFixed(1)}; float sd = vLt.a;
  #if defined(FLAG) || defined(BAY) || defined(ROOMS)
  sd = floor(sd * 255.0 + 0.5) / 255.0; // Interpolation leaves it a hair off, and hashes make a storm of that.
  #endif
  vec2 p = vM, fw = fwidth(p); float px = max(max(fw.x, fw.y), 1e-4);
  gSun = 1.0; gSky = 1.0; gMetal = 0.0; gRough = 0.6; gEmit = vec3(0.0); gBake = vec3(0.0); gTilt = vec2(0.0);
  vec4 d1 = texture2D(uDetail, p / 43.0), d2 = texture2D(uDetail, p / 7.3 + sd), d3 = texture2D(uDetail, p / 1.31);
  float grime = d1.r * 0.6 + d2.r * 0.4, near = 1.0 - smoothstep(0.02, 0.12, px);
  #ifndef INSIDE
  // Runs and soot trailing across the plates.
  float run = texture2D(uDetail, vec2(p.x / 5.0, p.y / 90.0) + sd).r;
  #else
  float run = 0.5;
  #endif
  if (gKind < 0.5) { // bare or painted metal
    gRough = 0.42 + 0.3 * d2.r; gMetal = 0.45;
    base *= 0.72 + 0.56 * grime; gTilt = (d2.gb - 0.5) * 0.3 * near;
  } else if (gKind < 2.5) { // hull plates, with or without windows
    vec4 a = plates(p, vec2(31.0, 17.0), 0.22, sd, px), b = plates(p + 3.7, vec2(8.2, 5.4), 0.055, sd + 0.3, px), c = plates(p + 1.3, vec2(2.7, 1.5), 0.02, sd + 0.6, px);
    float far = smoothstep(2.0, 9.0, px);
    float tone = 1.0 + (a.y - 0.5) * 0.24 + (b.y - 0.5) * 0.17 * (1.0 - far);
    vec3 other = a.y < 0.3 ? uTrim : a.y < 0.55 ? vec3(0.23, 0.22, 0.2) : a.y < 0.7 ? base * vec3(1.35, 1.2, 1.0) + 0.03 : base * 0.6;
    base = mix(base, other, uPatch * step(h21(vec2(a.y * 311.0, sd)), 0.42) * 0.75);
    if (a.y > 0.9) base *= 0.72;
    base *= tone * (0.5 + 0.5 * grime + 0.5 * run);
    base *= 1.0 - 0.7 * a.x; base *= 1.0 - 0.55 * b.x; base *= 1.0 - 0.4 * c.x * step(0.45, b.y);
    // Hatches, vents and access panels set into some of the plates.
    float bit = step(0.86, c.y) * step(0.3, b.y) * clamp(1.0 - px / 1.4, 0.0, 1.0);
    base = mix(base, base * (c.y > 0.95 ? 0.3 : 0.62) * (0.8 + 0.4 * step(0.5, fract(p.y * 4.0)) * near), bit);
    gRough = 0.42 + 0.22 * d2.r + 0.12 * b.y; gMetal = 0.16;
    gTilt = (a.zw * 0.05 + b.zw * 0.04) * (1.0 - far) + (d2.gb - 0.5) * 0.12 * near;
    if (gKind > 1.5) {
      vec2 wp = p;
      #ifdef ROOMS
      if (uMist.w > 0.0) wp *= vec2(1.9, 0.62); // slits
      #endif
      float lv = max(0.0, log2(px / 1.45)), l0 = floor(lv);
      vec4 w = mix(rooms(wp, l0, sd, px), rooms(wp, l0 + 1.0, sd, px), smoothstep(0.25, 1.0, lv - l0));
      vec2 q = abs(fract(wp / vec2(3.4, 3.9)) - 0.5); float glass = step(q.x, 0.27) * step(q.y, 0.21);
      float sill = step(q.x, 0.33) * step(q.y, 0.27) * (1.0 - glass);
      float fine = 1.0 - smoothstep(0.4, 1.4, px);
      base = mix(base, vec3(0.018, 0.02, 0.025), mix(0.3, glass, fine)); base *= 1.0 - 0.4 * sill * fine;
      gRough = mix(gRough, 0.12, glass * fine);
      // A hint of furniture and people in the way.
      float fuss = 0.65 + 0.7 * d3.r * near;
      gEmit = w.rgb * fuss * 7.0 * vInst.y;
      #ifdef FLAG
      gEmit *= 1.0 - burnt(vLP);
      #endif
    }
  } else if (gKind < 3.5) { gEmit = L; base = vec3(0.02); gRough = 0.3;
  } else if (gKind < 4.5) { // photovoltaic cells
    vec4 a = plates(p, vec2(14.0, 14.0), 0.3, sd, px);
    vec2 q = abs(fract(p / 1.9) - 0.5); float g = smoothstep(0.47 - px * 0.3, 0.49, max(q.x, q.y)) * clamp(0.25 / px, 0.0, 1.0);
    base = mix(vec3(0.012, 0.022, 0.07) * (0.7 + 0.7 * a.y), vec3(0.3, 0.3, 0.32), max(g * 0.4, a.x));
    gRough = 0.24 + 0.15 * a.y; gMetal = 0.35; gTilt = a.zw * 0.05;
  } else if (gKind < 5.5) { // radiator fins
    float f = abs(fract(p.x / 1.7) - 0.5) * 2.0, k = clamp(1.0 - px / 0.9, 0.0, 1.0);
    vec4 a = plates(p, vec2(24.0, 40.0), 0.3, sd, px);
    base *= (1.0 - 0.45 * smoothstep(0.6, 0.95, f) * k) * (0.8 + 0.25 * a.y) * (1.0 - 0.6 * a.x) * (0.8 + 0.4 * grime);
    gRough = 0.5; gMetal = 0.2;
  } else if (gKind < 6.5) { // docking deck
    vec4 a = plates(p, vec2(6.0, 6.0), 0.03, 0.2, px);
    vec2 t = fract(p * 3.0 + vec2(floor(p.y * 3.0) * 0.5, 0.0)) - 0.5;
    float tread = (1.0 - smoothstep(0.1, 0.2, abs(t.x + t.y) + abs(t.x - t.y) * 0.25)) * (1.0 - smoothstep(0.02, 0.1, px));
    // Tyre marks, scorches and spills.
    float skid = smoothstep(0.55, 0.72, texture2D(uDetail, vec2(p.x / 9.0, p.y / 130.0)).r), burn = smoothstep(0.56, 0.78, texture2D(uDetail, p / 61.0 + 0.3).r);
    base *= (0.86 + 0.24 * a.y) * (0.6 + 0.8 * grime) * (1.0 - 0.5 * a.x) * (1.0 - 0.35 * skid) * (1.0 - 0.45 * burn);
    base *= 1.0 + 0.35 * tread;
    gRough = clamp(0.27 + 0.6 * (grime - 0.4) + 0.2 * skid, 0.16, 0.85); gMetal = 0.1; gTilt = (d2.gb - 0.5) * 0.08 * near;
  } else if (gKind < 7.5) { // indoor wall panels
    vec2 size = vec2(2.6, 4.4), c = floor(p / size), f = fract(p / size), e = min(f, 1.0 - f) * size; float d = min(e.x, e.y), h = h21(c + sd * 41.0);
    float seam = (1.0 - smoothstep(0.018, 0.018 + px, d)) * clamp(0.05 / px, 0.0, 1.0), lip = smoothstep(0.02, 0.035, d) * (1.0 - smoothstep(0.035, 0.09, d)) * near;
    float slot = step(0.86, h) * step(abs(f.x - 0.5), 0.36) * step(abs(f.y - 0.3), 0.13) * clamp(1.0 - px / 0.3, 0.0, 1.0);
    vec2 bv = abs(e - 0.14); float bolt = (1.0 - smoothstep(0.02, 0.03 + px, length(bv))) * near;
    base *= (0.95 + 0.1 * h) * (1.0 - 0.55 * seam) * (1.0 + 0.18 * lip) * (0.74 + 0.5 * grime) * (1.0 - 0.35 * bolt);
    base *= 1.0 - slot * (0.35 + 0.5 * step(0.5, fract(p.y * 5.0)) * near);
    gRough = 0.42 + 0.25 * d2.r; gTilt = (vec2(h, h21(c + 3.0)) - 0.5) * 0.02;
  } else if (gKind < 8.5) { // floor paint
    if (d2.r * 0.55 + d3.r * 0.45 > 0.63) discard;
    base *= 0.72 + 0.5 * grime; gRough = 0.55;
  } else if (gKind < 9.5) { // lit signs and screens
    vec3 t = texture2D(uSign, p).rgb; if (t.r < 0.3) discard; gEmit = t * L; base = vec3(0.015); gRough = 0.25;
  } else if (gKind < 10.5) { base *= 0.6 + 0.9 * d3.r; gRough = 0.75;
  } else if (gKind < 11.5) { // polished tile
    vec4 a = plates(p, vec2(1.2, 1.2), 0.008, 0.6, px); float fleck = d3.a;
    base *= (0.94 + 0.12 * a.y) * (1.0 - 0.4 * a.x) * (0.86 + 0.28 * d2.r) * mix(1.0, 0.8 + 0.4 * fleck, near);
    gRough = 0.2 + 0.16 * d1.r;
  } else if (gKind < 12.5) { // corrugated container
    float k = clamp(1.0 - px / 0.14, 0.0, 1.0), s = sin(p.x * 23.0);
    base *= (0.62 + 0.66 * grime) * (1.0 - 0.18 * k * smoothstep(0.2, 0.9, s));
    base = mix(base, vec3(0.13, 0.06, 0.03), smoothstep(0.66, 0.74, d2.r + (d1.r - 0.5) * 0.5) * 0.8);
    gTilt = vec2(cos(p.x * 23.0) * 0.45 * k, 0.0); gRough = 0.6;
  } else if (gKind < 13.5) { // warning stripes
    float s = fract((p.x + p.y) / 1.6), e = px / 1.6; s = smoothstep(0.0, e, abs(s - 0.5) - 0.25);
    base = mix(vec3(0.02), vec3(0.62, 0.38, 0.03), s) * (0.55 + 0.75 * grime); if (d3.r > 0.62) base = vec3(0.12);
    gRough = 0.6;
  } else if (gKind < 14.5) { gEmit = L * vInst.x; base = vec3(0.02); gRough = 0.4;
  } else if (gKind < 15.5) { base = vec3(0.012, 0.014, 0.018); gRough = 0.06;
  } else { gEmit = texture2D(uSign, p).rgb * L * (0.92 + 0.08 * sin(p.y * 1400.0 + uTime * 5.0)); base = vec3(0.01); gRough = 0.12; }

  #ifdef FLAG
    { float b = burnt(vLP); base *= 1.0 - 0.72 * b * (0.6 + 0.6 * d2.r); gRough = mix(gRough, 0.95, b); gEmit += vec3(1.0, 0.24, 0.04) * b * smoothstep(0.57, 0.68, d3.r) * smoothstep(0.5, 0.62, d1.r) * 5.0 * near; }
  #endif
  #ifdef ROOMS
    if (gKind != 3.0 && gKind != 9.0 && gKind != 14.0 && gKind != 16.0) gBake = L * uDim; else if (gKind == 3.0) gEmit *= mix(vec3(1.0), uDim, 0.6);
    gSky = uOpen; gSun = uShadowOn > 0.5 ? stat((uShadowM * vec4(vLP + normalize(vLN) * 0.6, 1.0)).xyz, 0.0004) * step(0.01, uOpen) : 0.0;
    #ifdef OPEN
    gSky = gSun = 1.0; if (gKind != 3.0) gEmit *= uDim;
    #endif
  #elif defined(INSIDE)
    if (gKind != 3.0 && gKind != 9.0 && gKind != 14.0 && gKind != 16.0) gBake = L;
    gSky = 0.0;
    // Low sun reaches in through the open mouth and lies along the deck.
    vec3 mir = vec3(uSide, 1.0, 1.0), lp = (vLP - uDeck) * mir; gSun = 0.0;
    if (uSunL.z > 0.01 && lp.x < 60.5) {
      vec3 h = lp + uSunL * mir * (max(90.0 - lp.z, 0.0) / uSunL.z); float s = 0.25 + (90.0 - lp.z) * 0.012;
      gSun = smoothstep(s, -s, abs(h.x) - 52.0) * smoothstep(s, -s, h.y - 32.0) * smoothstep(-s, s, h.y);
    }
    #ifdef BAY
      // Half the ship hangs over the way in.
      if (uShadowOn > 0.5 && gSun > 0.0) gSun *= stat((uShadowM * vec4(uDeck + vec3(0.0, 12.0, 120.0), 1.0)).xyz, 0.0004);
    #endif
    gBake += uShineE * (lp.x > 60.5 ? 0.9 * smoothstep(58.0, 100.0, lp.x) : 0.0);
  #else
    #ifdef STATION
    if (uShadowOn > 0.5) {
      vec4 q = uShadowM * vec4(vLP + normalize(vLN) * 1.5, 1.0);
      gSun = stat(q.xyz, 0.0004);
    }
    #endif
  #endif
  diffuseColor.rgb = base;
}`;

const NORMAL = /* glsl */ `
{
  metalnessFactor = gMetal;
  if (abs(gTilt.x) + abs(gTilt.y) > 1e-4) {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ux = dFdx(vM), uy = dFdy(vM);
    float dt = ux.x * uy.y - ux.y * uy.x;
    if (abs(dt) > 1e-12) normal = normalize(normal - (normalize(dx * uy.y - dy * ux.y) * gTilt.x + normalize(dy * ux.x - dx * uy.x) * gTilt.y) * sign(dt));
  }
}`;

const EMIT = /* glsl */ `
{
  vec3 vp = -vViewPosition, E = gBake;
  E += uShineE * smoothstep(-0.45, 1.0, dot(normal, uShineV)) * gSky;
  #ifdef STATION
    #ifndef INSIDE
    for (int i = 0; i < ${FLOODS}; i++) {
      vec3 l = uFlood[i].xyz - vp; float r = length(l), w = uFlood[i].w;
      E += uFloodC[i] * max(dot(normal, l / r), 0.0) / (1.0 + r * r / (w * w)) * smoothstep(w * 7.0, w * 2.0, r);
    }
    #endif
  #endif
  totalEmissiveRadiance += diffuseColor.rgb * (1.0 - 0.5 * gMetal) * E * 0.3183 + gEmit;
  #ifdef ROOMS
  if (uRoom.w > 0.0 && (gKind == 6.0 || gKind == 11.0) && vLN.y > 0.9) {
    // The strip along the ceiling, mirrored. uRoom: height, half width, bay length, strength.
    vec3 v = normalize(vLP - uEyeL), lp = vLP - uDeck, r = vec3(v.x, abs(v.y), v.z); r.xz += gTilt * 0.12;
    float t = (uRoom.x - lp.y) / max(r.y, 0.02), s = 0.25 + t * gRough * 0.075; vec3 q = lp + r * t;
    // Halls with two rows of lamps have them this far out from the middle.
    float g = smoothstep(s, -s, abs(abs(q.x) - uTwin) - uRoom.y) * smoothstep(-0.02, 0.06 + s * 0.05, abs(fract(q.z / uRoom.z) - 0.5) - 0.06);
    totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * uDim * g * uRoom.w * (0.045 + 0.6 * pow(1.0 - clamp(r.y, 0.0, 1.0), 5.0)) * (1.0 - gRough) * (1.0 - smoothstep(0.6, 0.9, gRough));
  }
  #elif defined(INSIDE)
  if (gKind == 6.0 || gKind == 11.0) {
    // Mirror image of the lights overhead, softer with distance and scuffs.
    vec3 mir = vec3(uSide, 1.0, 1.0), lp = (vLP - uDeck) * mir, v = normalize(vLP - uEyeL) * mir; vec3 r = vec3(v.x, abs(v.y), v.z);
    r.xz += gTilt * 0.12;
    float hall = step(lp.x, 60.5), H = mix(12.3, 35.0, hall), t = (H - lp.y) / max(r.y, 0.02);
    vec3 q = lp + r * t; float s = 0.3 + t * gRough * 0.075, g = 0.0;
    if (hall > 0.5) {
      for (int i = 0; i < 4; i++) { float x = abs(q.x - (float(i) * 30.0 - 45.0)); g += (smoothstep(s, -s, x - 0.9)) * 0.9 / (0.9 + s * 0.5); }
      g *= smoothstep(88.0, 84.0, abs(q.z)) * smoothstep(0.1 - s * 0.05, 0.1 + s * 0.05, abs(fract(q.z / 20.0) - 0.5));
    } else {
      vec2 c = vec2(abs(q.x - 86.0) - 3.4, abs(fract(q.z / 12.0) - 0.5) * 12.0 - 2.2);
      g = smoothstep(s, -s, c.x) * smoothstep(s, -s, c.y) * 0.5 * step(abs(q.z), 105.0);
      // The bright planet outside comes in low across the tiles.
      if (r.x > 0.0) { float tz = (100.0 - lp.x) / max(r.x, 1e-3); float hy = r.y * tz; totalEmissiveRadiance += uShineE * 0.35 * smoothstep(13.0, 11.0, hy) * pow(1.0 - r.y, 5.0) * (1.0 - gRough); }
    }
    float fres = 0.045 + 0.6 * pow(1.0 - clamp(r.y, 0.0, 1.0), 5.0);
    totalEmissiveRadiance += vec3(1.0, 0.93, 0.82) * g * fres * 11.0 * (1.0 - gRough) * (1.0 - smoothstep(0.6, 0.9, gRough));
  }
  #endif
  #ifdef ROOMS
  // Halls big enough to have weather. uMist: its colour, and how much of it there is to a metre.
  if (uMist.w > 0.0) { float hz = 1.0 - exp(-length(vViewPosition) * uMist.w); totalEmissiveRadiance = mix(totalEmissiveRadiance, uMist.rgb, hz); diffuseColor.rgb *= 1.0 - hz; }
  #endif
}`;

/** `station`: outside of a station. `inside`: its decks. `ship`: instanced craft. `flag`, `bay`, `rooms`: the same for a flagship, which can burn, and has rooms the sun may reach. `open`: baked lamplight under an open sky. */
export function hullMaterial(lit: LitUniforms, u: HullUniforms, mode: 'station' | 'inside' | 'ship' | 'flag' | 'bay' | 'rooms' | 'open'): THREE.MeshStandardMaterial {
  const def = { station: ['STATION'], inside: ['STATION', 'INSIDE'], ship: [], flag: ['STATION', 'FLAG'], bay: ['STATION', 'INSIDE', 'BAY'], rooms: ['STATION', 'INSIDE', 'ROOMS'], open: ['STATION', 'INSIDE', 'ROOMS', 'OPEN'] }[mode].map((d) => `#define ${d}`).join('\n');
  const burns = mode === 'flag' || mode === 'rooms';
  return patchLit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }), lit, {
    key: `hull-${mode}`,
    uniforms: u,
    vertPars: `attribute vec4 aCol, aL; ${mode === 'ship' ? 'attribute vec4 aInst;' : ''} uniform float uSpin; ${burns ? 'uniform float uBurn;' : ''} varying vec2 vM; varying vec4 vCol, vLt, vInst; varying vec3 vLP, vLN;`,
    vertBegin: /* glsl */ `
      vM = uv; vCol = aCol; vLt = aL; vInst = ${mode === 'ship' ? 'aInst' : burns ? 'vec4(uBurn, 1.0, 1.0, 1.0)' : 'vec4(1.0)'}; vLP = position; vLN = normal;
      ${mode === 'ship' ? 'vLt.a = fract(aL.a + aInst.z);' : 'float cs = cos(uSpin), sn = sin(uSpin); vLP.xy = vec2(cs * vLP.x - sn * vLP.y, sn * vLP.x + cs * vLP.y); vLN.xy = vec2(cs * vLN.x - sn * vLN.y, sn * vLN.x + cs * vLN.y);'}`,
    fragPars: `${def}\n${FRAG_PARS}`,
    color: COLOR,
    rough: 'roughnessFactor = gRough;',
    // Floors people walk on are kept polished.
    ...(mode === 'inside' || mode === 'rooms' ? { wet: 'smoothstep(0.985, 0.998, dot(normalize(vNormal), uUpV)) * (gKind < 2.5 ? 0.9 : 0.6) * clamp(1.05 - gRough, 0.0, 1.0)' } : {}),
    normal: NORMAL,
    emissive: EMIT,
  });
}

// ---------------------------------------------------------------- lights

/** Lamp glare, beacons, engine wash and flashes in one draw. Positions are relative to the group. */
export class Glints {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a: THREE.InstancedBufferAttribute;
  private c: THREE.InstancedBufferAttribute;
  private d: THREE.InstancedBufferAttribute;
  n = 0;
  constructor(readonly cap: number, depth: Record<string, THREE.IUniform>, time: THREE.IUniform) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', (this.a = at()));
    g.setAttribute('aC', (this.c = at()));
    g.setAttribute('aD', (this.d = at()));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...depth, uTime: time },
      side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aC, aD; uniform float uTime; uniform vec2 uRes;
        varying vec2 vQ; varying vec3 vC; varying float vS;
        ${DEPTH_GLSL}
        void main() {
          vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float dist = max(length(v.xyz), 0.1);
          float on = 1.0, k = aC.w;
          if (k > 0.0 && k < 1.0) { float f = fract(uTime * 0.7 + k); on = 0.06 + step(f, 0.06) + step(abs(f - 0.16), 0.03); }
          else if (k >= 1.0 && k < 2.0) on = pow(max(0.0, sin(uTime * 2.1 + k * 6.2832)), 6.0);
          else if (k >= 2.0) on = 0.15 + pow(max(0.0, 1.0 - fract(uTime * 0.55 - (k - 2.0))), 5.0) * 1.6; // chasing guide lights
          float least = 1.5 * dist * 2.0 / (projectionMatrix[1][1] * uRes.y), s = aA.w;
          vec4 clip = projectionMatrix * v; float seen = 0.0;
          vec2 uv = clip.xy / clip.w * 0.5 + 0.5, ax = vec2(max(s * 0.07, least * 0.5) * projectionMatrix[1][1] * 0.5 / dist);
          float bias = 0.4 + dist * 0.0015;
          for (int i = 0; i < 5; i++) { vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * ax; seen += step(-v.z - bias, viewDepth(uv + o)) * 0.2; }
          vQ = position.xy; vS = aD.w;
          float w = max(s, least * 2.2); vC = aC.rgb * on * pow(s / w, 1.35);
          if (v.z > -0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          if (aD.w > 0.0) {
            // Exhaust: a streak from the nozzle, shortening to a disc end-on.
            vec3 e = mat3(modelViewMatrix) * aD.xyz * aD.w; vec3 side = cross(e, v.xyz); float l = length(side);
            side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0);
            vec3 along = normalize(e); float foot = length(cross(along, v.xyz / dist));
            vec3 n = cross(side, v.xyz / dist);
            v.xyz += e * (position.y * 0.5 + 0.5) + side * position.x * w + n * position.y * w * (1.0 - foot);
            vC *= mix(0.6, 1.0, foot);
          } else { seen = seen; v.xy += position.xy * w; }
          vC *= aD.w > 0.0 ? 1.0 : seen;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vC; varying float vS; uniform vec2 uRes; uniform float uTime;
        ${DEPTH_GLSL}
        ${NOISE_GLSL}
        void main() {
          float a;
          if (vS > 0.0) {
            float f = vQ.y * 0.5 + 0.5, w = mix(0.62, 0.25, f), x = vQ.x / w;
            a = (exp(-x * x * 3.0) * 0.5 + exp(-x * x * 22.0) * 1.6) * pow(1.0 - f, 2.0) * smoothstep(0.0, 0.03, f) * (1.0 - vQ.x * vQ.x);
            if (viewDepth(gl_FragCoord.xy / uRes) < 1.0 / gl_FragCoord.w * 0.999) discard;
          } else {
            float r = length(vQ); if (r > 1.0) discard;
            a = (exp(-r * r * 110.0) * 5.0 + exp(-r * 8.0) * 0.45) * (1.0 - r);
          }
          gl_FragColor = vec4(vC * a, 0.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }
  reset() { this.n = 0; }
  /** `blink`: 0 steady, 0..1 strobe, 1..2 slow pulse, 2..3 chasing. `len` above 0 draws exhaust along dx, dy, dz. */
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, blink = 0, dx = 0, dy = 0, dz = 0, len = 0) {
    if (this.n >= this.cap) return;
    const o = this.n++ * 4, A = this.a.array, C = this.c.array, D = this.d.array;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = size;
    C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = blink;
    D[o] = dx; D[o + 1] = dy; D[o + 2] = dz; D[o + 3] = len;
  }
  flush() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.a.needsUpdate = this.c.needsUpdate = this.d.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Light a sunlit world throws back at things near it: colour, and direction in system space. */
export function planetshine(p: { pos: THREE.Vector3; sunDir: THREE.Vector3; sunE: THREE.Color; def: { radius: number; ocean: unknown; clouds: { coverage: number } | null; palette: { low: Rgb; rock: Rgb }; bands: Rgb[] } }, at: THREE.Vector3, e: THREE.Color, dir: THREE.Vector3) {
  dir.copy(p.pos).sub(at);
  const d = dir.length(), s = Math.min(p.def.radius / d, 1);
  dir.divideScalar(d);
  const phase = 0.5 - 0.5 * dir.dot(p.sunDir), c = p.def.clouds?.coverage ?? 0, b = p.def.bands[1] ?? p.def.palette.low;
  const k = s * s * phase * phase * 0.9;
  e.setRGB(b[0] * 0.7 + 0.1 + c * 0.25, b[1] * 0.7 + 0.12 + c * 0.25, b[2] * 0.7 + (p.def.ocean ? 0.22 : 0.09) + c * 0.25).multiplyScalar(k);
  e.r *= p.sunE.r; e.g *= p.sunE.g; e.b *= p.sunE.b;
}

/** Keeps its place in system space however the camera moves between update and draw. */
export class Floating extends THREE.Group {
  constructor(private view: { camPos: THREE.Vector3 }, private anchor: THREE.Vector3) { super(); }
  override updateMatrixWorld(force?: boolean) {
    this.position.copy(this.anchor).sub(this.view.camPos);
    super.updateMatrixWorld(force);
  }
}
