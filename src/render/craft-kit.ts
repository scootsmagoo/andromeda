import * as THREE from 'three';
import { clamp, lerp, saturate, smoothstep } from '../core/math';
import { Rng } from '../core/rng';

/** What ships are made of: loose-triangle geometry, lofted hulls, drawn textures and stock fittings. Nose toward -Z, up +Y, metres. */

export type Rgb = readonly [number, number, number];
export type P2 = readonly [number, number];
export type V = THREE.Vector3;
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const WHITE: Rgb = [0.6, 0.585, 0.55], SHADE: Rgb = [0.27, 0.27, 0.268], GRAPHITE: Rgb = [0.05, 0.052, 0.058], GOLD: Rgb = [0.72, 0.39, 0.105];
export const STEEL: Rgb = [0.3, 0.3, 0.3], DARK: Rgb = [0.075, 0.077, 0.082], BLACK: Rgb = [0.012, 0.012, 0.014], BRONZE: Rgb = [0.3, 0.2, 0.12];

/** Light channels: what drives each glowing part. */
export const CH = { steady: 0, engine: 1, pulse: 2, gear: 3, cabin: 4, window: 5 } as const;
export type Glow = readonly [number, number, number, number];
export const NO_GLOW: Glow = [0, 0, 0, 0];

// ---------------------------------------------------------------- geometry

/** Loose triangles: easy to colour per face, mirror and merge. */
export class Soup {
  p: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  wear: number[] = [];
  glow: number[] = [];

  tri(a: V, b: V, c: V, col: Rgb, glow: Glow = NO_GLOW, w: P3 = [0, 0, 0], uv?: readonly [P2, P2, P2]) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) {
      this.col.push(col[0], col[1], col[2]);
      this.glow.push(glow[0], glow[1], glow[2], glow[3]);
      this.wear.push(w[i]!);
      if (uv) this.uv.push(uv[i]![0], uv[i]![1]);
    }
    if (uv) return;
    // Project along the face's main axis so texture detail keeps its real size, readable from outside.
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    for (let i = 0; i < 3; i++) {
      const q = i === 0 ? a : i === 1 ? b : c;
      if (ax >= ay && ax >= az) this.uv.push(-Math.sign(nx) * q.z, -q.y);
      else if (az >= ay) this.uv.push(Math.sign(nz) * q.x, -q.y);
      else this.uv.push(q.x * Math.sign(ny), q.z);
    }
  }
  quad(a: V, b: V, c: V, d: V, col: Rgb, glow?: Glow) {
    this.tri(a, b, d, col, glow);
    this.tri(b, c, d, col, glow);
  }
  apply(m: THREE.Matrix4): this {
    const q = v3(0, 0, 0);
    for (let i = 0; i < this.p.length; i += 3) {
      q.set(this.p[i]!, this.p[i + 1]!, this.p[i + 2]!).applyMatrix4(m);
      this.p[i] = q.x;
      this.p[i + 1] = q.y;
      this.p[i + 2] = q.z;
    }
    return this;
  }
  scale(k: number): this {
    for (let i = 0; i < this.p.length; i++) this.p[i]! *= k;
    return this;
  }
  at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    return this.apply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
  }
  add(o: Soup): this {
    for (const k of ['p', 'uv', 'col', 'wear', 'glow'] as const) {
      const src = o[k], dst = this[k];
      for (let i = 0; i < src.length; i++) dst.push(src[i]!);
    }
    return this;
  }
  /** The other side of the ship, with lettering still the right way round. */
  mirror(): Soup {
    const m = new Soup();
    const swap = (src: number[], dst: number[], n: number) => {
      for (let t = 0; t < src.length; t += n * 3)
        for (const k of [0, 2, 1]) for (let i = 0; i < n; i++) dst.push(src[t + k * n + i]!);
    };
    swap(this.p, m.p, 3);
    swap(this.uv, m.uv, 2);
    swap(this.col, m.col, 3);
    swap(this.wear, m.wear, 1);
    swap(this.glow, m.glow, 4);
    for (let i = 0; i < m.p.length; i += 3) m.p[i] = -m.p[i]!;
    for (let i = 0; i < m.uv.length; i += 2) m.uv[i] = -m.uv[i]!;
    return m;
  }
  /** Smooth across gentle folds, hard across sharp ones. */
  build(metres: number, crease = 0.72): THREE.BufferGeometry {
    const p = this.p, n = p.length / 9, N = n * 3;
    // Weld corners by position in a flat hash table: a big ship has a quarter of a million of them.
    const fn = new Float32Array(N), Q = new Int32Array(p.length), size = 1 << Math.ceil(Math.log2(N * 1.6 + 2)), slot = new Int32Array(size).fill(-1), id = new Int32Array(N), next = new Int32Array(N).fill(-1);
    for (let i = 0; i < p.length; i++) Q[i] = Math.round(p[i]! * 2000);
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      const ux = p[o + 3]! - p[o]!, uy = p[o + 4]! - p[o + 1]!, uz = p[o + 5]! - p[o + 2]!;
      const vx = p[o + 6]! - p[o]!, vy = p[o + 7]! - p[o + 1]!, vz = p[o + 8]! - p[o + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      fn[t * 3] = x / l;
      fn[t * 3 + 1] = y / l;
      fn[t * 3 + 2] = z / l;
      for (let c = t * 3; c < t * 3 + 3; c++) {
        const a = Q[c * 3]!, b = Q[c * 3 + 1]!, d = Q[c * 3 + 2]!;
        let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791);
        h = (h ^ (h >>> 15)) & (size - 1);
        for (;;) {
          const f = slot[h]!;
          if (f < 0) {
            slot[h] = c;
            break;
          }
          if (Q[f * 3] === a && Q[f * 3 + 1] === b && Q[f * 3 + 2] === d) {
            next[c] = next[f]!;
            next[f] = c;
            id[c] = f;
            break;
          }
          h = (h + 1) & (size - 1);
        }
        if (next[c] === -1 && slot[h] === c) id[c] = c;
      }
    }
    const nor = new Float32Array(p.length), cos = Math.cos(crease);
    for (let c = 0; c < N; c++) {
      const t = (c / 3) | 0, nx = fn[t * 3]!, ny = fn[t * 3 + 1]!, nz = fn[t * 3 + 2]!;
      let x = 0, y = 0, z = 0;
      for (let q = id[c]!; q >= 0; q = next[q]!) {
        const f = ((q / 3) | 0) * 3;
        if (fn[f]! * nx + fn[f + 1]! * ny + fn[f + 2]! * nz > cos) {
          x += fn[f]!;
          y += fn[f + 1]!;
          z += fn[f + 2]!;
        }
      }
      const l = Math.hypot(x, y, z) || 1;
      nor[c * 3] = x / l;
      nor[c * 3 + 1] = y / l;
      nor[c * 3 + 2] = z / l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv.map((x) => x / metres), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aWear', new THREE.Float32BufferAttribute(this.wear, 1));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 4));
    return g;
  }
}
export type P3 = readonly [number, number, number];

export interface SkinOpt {
  col: Rgb | ((i: number, j: number) => Rgb | null);
  glow?: Glow | ((i: number, j: number) => Glow);
  uv?: (i: number, j: number, p: V) => P2;
  wear?: (i: number, j: number) => number;
  capA?: Rgb | null;
  capB?: Rgb | null;
}
/** Stretches a skin over a row of matching closed rings. Always faces outward. */
export function skin(rings: V[][], o: SkinOpt): Soup {
  const n = rings[0]!.length, s = new Soup();
  const mid = (r: V[]) => r.reduce((a, b) => a.add(b), v3(0, 0, 0)).divideScalar(n);
  const A = mid(rings[0]!), B = mid(rings[rings.length - 1]!);
  let vol = 0;
  const t = v3(0, 0, 0);
  const tet = (a: V, b: V, c: V) => (vol += t.copy(b).sub(A).cross(v3(0, 0, 0).copy(c).sub(A)).dot(v3(0, 0, 0).copy(a).sub(A)));
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, a = rings[i]![j]!, b = rings[i + 1]![j]!, c = rings[i + 1]![k]!, d = rings[i]![k]!;
      tet(a, b, d);
      tet(b, c, d);
    }
  const last = rings[rings.length - 1]!;
  for (let j = 0; j < n; j++) tet(B, last[(j + 1) % n]!, last[j]!);
  const flip = vol < 0;
  const put = (a: V, b: V, c: V, col: Rgb, g: Glow, w: P3, uv?: readonly [P2, P2, P2]) => {
    if (flip) s.tri(a, c, b, col, g, [w[0], w[2], w[1]], uv && [uv[0], uv[2], uv[1]]);
    else s.tri(a, b, c, col, g, w, uv);
  };
  const W = (i: number, j: number) => o.wear?.(i, j) ?? 0;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const col = typeof o.col === 'function' ? o.col(i, j) : o.col;
      if (!col) continue;
      const g = typeof o.glow === 'function' ? o.glow(i, j) : (o.glow ?? NO_GLOW);
      const k = (j + 1) % n, a = rings[i]![j]!, b = rings[i + 1]![j]!, c = rings[i + 1]![k]!, d = rings[i]![k]!;
      const u = (p: V, r: number) => o.uv!(r, j, p);
      put(a, b, d, col, g, [W(i, j), W(i + 1, j), W(i, k)], o.uv && [u(a, i), u(b, i + 1), u(d, i)]);
      put(b, c, d, col, g, [W(i + 1, j), W(i + 1, k), W(i, k)], o.uv && [u(b, i + 1), u(c, i + 1), u(d, i)]);
    }
  const f = rings[0]!;
  if (o.capA) for (let j = 0; j < n; j++) put(A, f[j]!, f[(j + 1) % n]!, o.capA, NO_GLOW, [0, 0, 0]);
  if (o.capB) for (let j = 0; j < n; j++) put(B, last[(j + 1) % n]!, last[j]!, o.capB, NO_GLOW, [0, 0, 0]);
  return s;
}

/** A box with chamfered edges, centred. */
export function cbox(sx: number, sy: number, sz: number, c: number, col: Rgb, glow?: Glow): Soup {
  c = Math.min(c, sx * 0.45, sy * 0.45, sz * 0.45);
  const ring = (z: number, k: number) => {
    const x = sx / 2 - k, y = sy / 2 - k, e = Math.max(c * 0.999 - k * 0.4, 0.0005);
    return ([[x - e, y], [x, y - e], [x, -y + e], [x - e, -y], [-x + e, -y], [-x, -y + e], [-x, y - e], [-x + e, y]] as P2[]).map(([a, b]) => v3(a, b, z));
  };
  return skin([ring(-sz / 2, c), ring(-sz / 2 + c, 0), ring(sz / 2 - c, 0), ring(sz / 2, c)], { col, glow, capA: col, capB: col, wear: () => 0.72 });
}
/** A plain box for small things on big ships, centred. */
export function block(sx: number, sy: number, sz: number, col: Rgb): Soup {
  const s = new Soup(), x = sx / 2, y = sy / 2, z = sz / 2;
  const p = [v3(-x, -y, -z), v3(x, -y, -z), v3(x, y, -z), v3(-x, y, -z), v3(-x, -y, z), v3(x, -y, z), v3(x, y, z), v3(-x, y, z)];
  for (const [a, b, c, d] of [[1, 0, 3, 2], [4, 5, 6, 7], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]] as const) s.quad(p[a]!, p[b]!, p[c]!, p[d]!, col);
  return s;
}
/** Turned about Z from [radius, z] pairs. */
export function lathe(prof: readonly P2[], n: number, col: Rgb | ((i: number) => Rgb), glow?: (i: number) => Glow, wear = 0): Soup {
  const rings = prof.map(([r, z]) => Array.from({ length: n }, (_, j) => v3(Math.cos((j / n) * 6.28318) * Math.max(r, 1e-4), Math.sin((j / n) * 6.28318) * Math.max(r, 1e-4), z)));
  return skin(rings, { col: typeof col === 'function' ? (i) => col(i) : col, glow: glow ? (i) => glow(i) : undefined, wear: () => wear });
}
/** A rod between two points. */
export function rod(a: V, b: V, r: number, col: Rgb, n = 10, r2 = r, glow?: Glow): Soup {
  const L = a.distanceTo(b), e = Math.min(r * 0.25, L * 0.2);
  const s = lathe([[0, 0], [r - e, 0], [r, e], [r2, L - e], [r2 - e, L], [0, L]], n, col, glow && (() => glow), 0.45);
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), b.clone().sub(a).normalize());
  return s.apply(new THREE.Matrix4().compose(a, q, v3(1, 1, 1)));
}
/** A flat bar swept along a path, `out` being its broad face's direction. */
export function beam(path: V[], out: V[], w: number, t: number, col: Rgb): Soup {
  const rings = path.map((p, i) => {
    const d = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    const s = d.clone().cross(out[i]!).normalize(), o = s.clone().cross(d);
    const c = Math.min(w, t) * 0.28;
    return ([[w / 2 - c, t / 2], [w / 2, t / 2 - c], [w / 2, -t / 2], [-w / 2, -t / 2], [-w / 2, t / 2 - c], [-w / 2 + c, t / 2]] as P2[]).map(([a, b]) => p.clone().addScaledVector(s, a).addScaledVector(o, b));
  });
  return skin(rings, { col, capA: col, capB: col, wear: (_, j) => (j < 2 || j > 3 ? 0.7 : 0) });
}
export function pipe(pts: V[], r: number, col: Rgb): Soup {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), g = new THREE.TubeGeometry(c, pts.length * 5, r, 8, false).toNonIndexed();
  const a = g.getAttribute('position'), s = new Soup();
  for (let i = 0; i < a.count; i += 3) s.tri(v3(a.getX(i), a.getY(i), a.getZ(i)), v3(a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)), v3(a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)), col);
  g.dispose();
  return s;
}

export interface Sec { z: number; c: P2[] }
export interface LoftOpt { bevel: number; grooves?: number[]; breaks?: number[]; step?: number; rake?: (z: number, y: number) => number; uv0?: P2; centre: P2; /** Width of the grooves, 1 on a small ship. */ wide?: number }
/** A hull section: symmetric cross-sections given as right-hand corner points from top to bottom, faired along Z. */
export class Loft {
  private slopes: number[][][];
  readonly zs: number[];
  private segOf: number[] = [];
  private sideOf: number[] = [];
  private wearOf: number[] = [];
  constructor(readonly secs: Sec[], readonly o: LoftOpt) {
    const nc = secs[0]!.c.length;
    // Monotone cubic slopes: fair curves that never overshoot a control section.
    this.slopes = secs.map(() => Array.from({ length: nc }, () => [0, 0]));
    for (let k = 0; k < nc; k++)
      for (const a of [0, 1] as const) {
        const d = secs.slice(1).map((s, i) => (s.c[k]![a] - secs[i]!.c[k]![a]) / (s.z - secs[i]!.z));
        secs.forEach((_, i) => {
          const l = d[i - 1] ?? d[i]!, r = d[i] ?? d[i - 1]!;
          this.slopes[i]![k]![a] = l * r <= 0 ? 0 : (2 * l * r) / (l + r);
        });
      }
    const z0 = secs[0]!.z, z1 = secs[secs.length - 1]!.z, set = new Set<number>(o.breaks ?? []);
    for (let i = 0; i < secs.length - 1; i++) {
      const a = secs[i]!.z, b = secs[i + 1]!.z, m = Math.max(1, Math.ceil((b - a) / (o.step ?? 0.5)));
      for (let k = 0; k <= m; k++) set.add(lerp(a, b, k / m));
    }
    for (const g of o.grooves ?? []) for (const e of [-0.034, -0.02, 0.02, 0.034]) set.add(g + e * (o.wide ?? 1));
    this.zs = [...set].filter((z) => z >= z0 - 1e-6 && z <= z1 + 1e-6).sort((a, b) => a - b).filter((z, i, l) => i === 0 || z - l[i - 1]! > 0.004);
    // Meaning of each quad round the ring.
    const seg = [0], wear = [0];
    for (let k = 1; k < nc - 1; k++) {
      wear.push(0, 0.6, 1, 1, 0.6, 0);
      seg.push(k - 1, k - 1, k - 1, k, k, k);
    }
    wear.push(0);
    this.segOf = [...seg, ...[...seg].reverse()];
    this.sideOf = [...seg.map(() => 1), ...seg.map(() => -1)];
    this.wearOf = [...wear, ...wear.slice(1, -1).reverse()];
  }
  corner(k: number, z: number): [number, number] {
    const s = this.secs;
    let i = 0;
    while (i < s.length - 2 && z > s[i + 1]!.z) i++;
    const a = s[i]!, b = s[i + 1]!, h = b.z - a.z, t = saturate((z - a.z) / h), t2 = t * t, t3 = t2 * t;
    return [0, 1].map((x) => {
      const p = a.c[k]![x]!, q = b.c[k]![x]!, m = this.slopes[i]![k]![x]! * h, n = this.slopes[i + 1]![k]![x]! * h;
      return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * q + (t3 - t2) * n;
    }) as [number, number];
  }
  private inset(z: number) {
    for (const g of this.o.grooves ?? []) if (Math.abs(z - g) < 0.027 * (this.o.wide ?? 1)) return 0.035 * (this.o.wide ?? 1);
    return 0;
  }
  place(x: number, y: number, z: number): V {
    return v3(x + this.o.centre[0], y + this.o.centre[1], z + (this.o.rake?.(z, y) ?? 0));
  }
  ring(z: number, grow = 0): V[] {
    const nc = this.secs[0]!.c.length, c = Array.from({ length: nc }, (_, k) => this.corner(k, z)), pts: P2[] = [c[0]!];
    for (let k = 1; k < nc - 1; k++) {
      const P = c[k]!, A = c[k - 1]!, B = c[k + 1]!;
      const la = Math.hypot(A[0] - P[0], A[1] - P[1]) || 1e-6, lb = Math.hypot(B[0] - P[0], B[1] - P[1]) || 1e-6;
      const t = Math.min(this.o.bevel, la * 0.4, lb * 0.4), h = Math.min(0.05, la * 0.08, lb * 0.08);
      const on = (Q: P2, l: number, d: number): P2 => [P[0] + ((Q[0] - P[0]) / l) * d, P[1] + ((Q[1] - P[1]) / l) * d];
      const a = on(A, la, t), b = on(B, lb, t);
      const bez = (s: number): P2 => [0, 1].map((i) => (1 - s) * (1 - s) * a[i]! + 2 * s * (1 - s) * P[i]! + s * s * b[i]!) as unknown as P2;
      pts.push(on(A, la, t + h), a, bez(0.33), bez(0.67), b, on(B, lb, t + h));
    }
    pts.push(c[nc - 1]!);
    const all: P2[] = [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)];
    const cy = (c[0]![1] + c[nc - 1]![1]) / 2, d = grow - this.inset(z);
    return all.map(([x, y]) => {
      const l = Math.hypot(x, y - cy) || 1, k = 1 + d / l;
      return this.place(x * k, cy + (y - cy) * k, z);
    });
  }
  skin(paint: (z: number, seg: number, side: number) => Rgb | null, capA: Rgb | null, capB: Rgb | null, grow = 0): Soup {
    const uv0 = this.o.uv0 ?? [0, 0];
    return skin(this.zs.map((z) => this.ring(z, grow)), {
      col: (i, j) => paint((this.zs[i]! + this.zs[i + 1]!) / 2, this.segOf[j]!, this.sideOf[j]!),
      wear: (i, j) => Math.max(this.wearOf[j]!, i === 0 || i === this.zs.length - 1 ? 0.8 : 0),
      uv: (i, j, p) => {
        const k = this.segOf[j]!, z = this.zs[i]!, a = this.corner(k, z), b = this.corner(k + 1, z), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const s = this.sideOf[j]!, x = (p.x - this.o.centre[0]) * s, y = p.y - this.o.centre[1];
        return [-s * z + uv0[0], uv0[1] + k * 1.37 + ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l];
      },
      capA, capB,
    });
  }
  /** A point on flat `k`, `t` of the way across, lifted off the surface. */
  on(k: number, side: number, z: number, t: number, lift: number): V {
    const a = this.corner(k, z), b = this.corner(k + 1, z), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    return this.place(side * (lerp(a[0], b[0], t) + nx * lift), lerp(a[1], b[1], t) + ny * lift, z);
  }
}

// ---------------------------------------------------------------- textures

export const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
};
export const FONT = `"Barlow Semi Condensed", "Arial Narrow", sans-serif`;

export interface Sheet { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; metalnessMap: THREE.Texture }
/** Panelling, fasteners, vents, stencils and grime on a seamless square `m` metres across. */
export function sheet(S: number, m: number, seed: number, mech: boolean, detail: THREE.DataTexture): Sheet {
  const C = canvas(S), H = canvas(S), R = canvas(S), rng = new Rng(seed), k = S / m;
  const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  for (const [c, f] of [[C, '#f4f4f4'], [H, grey(128)], [R, grey(128)]] as const) {
    c.fillStyle = f;
    c.fillRect(0, 0, S, S);
    c.lineCap = 'butt';
  }
  const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath();
    c.roundRect(x * k, y * k, w * k, h * k, r * k);
  };
  const line = (x: number, y: number, w: number, h: number, r: number, wide = 0.013, dark = 0.8) => {
    rr(C, x, y, w, h, r);
    C.strokeStyle = `rgba(28,26,25,${0.07 * dark})`;
    C.lineWidth = wide * 6 * k;
    C.stroke();
    C.strokeStyle = `rgba(16,16,18,${dark})`;
    C.lineWidth = Math.max(1.2, wide * k);
    C.stroke();
    rr(H, x, y, w, h, r);
    H.strokeStyle = grey(96, 0.6);
    H.lineWidth = Math.max(2.5, wide * 2.2 * k);
    H.stroke();
    H.strokeStyle = grey(30);
    H.lineWidth = Math.max(1.2, wide * k);
    H.stroke();
  };
  const bolt = (x: number, y: number, r = 0.0075) => {
    C.fillStyle = 'rgba(30,30,32,.55)';
    C.beginPath();
    C.arc(x * k, y * k, r * k, 0, 7);
    C.fill();
    H.fillStyle = grey(74);
    H.beginPath();
    H.arc(x * k, y * k, r * 1.1 * k, 0, 7);
    H.fill();
  };
  const boltRow = (x: number, y: number, w: number, h: number, inset: number, gap: number) => {
    const nx = Math.max(1, Math.round((w - inset * 2) / gap)), ny = Math.max(1, Math.round((h - inset * 2) / gap));
    for (let i = 0; i <= nx; i++) for (const yy of [y + inset, y + h - inset]) bolt(x + inset + ((w - inset * 2) * i) / nx, yy);
    for (let i = 1; i < ny; i++) for (const xx of [x + inset, x + w - inset]) bolt(xx, y + inset + ((h - inset * 2) * i) / ny);
  };
  const louvers = (x: number, y: number, w: number, h: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const yy = y + (h * (i + 0.2)) / n, hh = (h / n) * 0.5;
      const g = H.createLinearGradient(0, yy * k, 0, (yy + hh) * k);
      g.addColorStop(0, grey(20));
      g.addColorStop(1, grey(128));
      H.fillStyle = g;
      rr(H, x, yy, w, hh, hh * 0.4);
      H.fill();
      const q = C.createLinearGradient(0, yy * k, 0, (yy + hh) * k);
      q.addColorStop(0, 'rgba(8,8,10,.92)');
      q.addColorStop(1, 'rgba(40,40,42,.25)');
      C.fillStyle = q;
      rr(C, x, yy, w, hh, hh * 0.4);
      C.fill();
    }
  };
  const words = ['NO STEP', 'LIFT POINT', 'VENT', 'GND', 'O2 FILL', 'JACK 04', 'STATIC PORT', 'KEEP CLEAR', 'ACCESS 12B', 'H2O', 'HARD POINT', 'PURGE'];
  const panel = (x: number, y: number, w: number, h: number) => {
    const g = rng.chance(0.1) ? rng.range(196, 216) : rng.range(232, 250), warm = rng.range(-3, 4);
    C.fillStyle = `rgb(${g + warm},${g},${g - warm})`;
    C.fillRect(x * k, y * k, w * k, h * k);
    H.fillStyle = grey(128 + rng.range(-7, 7));
    H.fillRect(x * k, y * k, w * k, h * k);
    R.fillStyle = grey(128 + rng.range(-16, 16));
    R.fillRect(x * k, y * k, w * k, h * k);
    line(x, y, w, h, 0);
    const small = Math.min(w, h);
    if (rng.chance(mech ? 0.8 : 0.55)) boltRow(x, y, w, h, 0.045, mech ? 0.11 : rng.pick([0.16, 0.22, 0.3]));
    const r = rng.next();
    if (small < 0.3) return;
    if (r < 0.2) {
      const hw = w * rng.range(0.35, 0.6), hh = h * rng.range(0.35, 0.6), hx = x + (w - hw) * rng.range(0.25, 0.75), hy = y + (h - hh) * rng.range(0.25, 0.75);
      line(hx, hy, hw, hh, 0.05, 0.01, 0.7);
      boltRow(hx, hy, hw, hh, 0.035, 0.18);
      H.fillStyle = grey(140, 0.5);
      rr(H, hx + 0.01, hy + 0.01, hw - 0.02, hh - 0.02, 0.045);
      H.fill();
    } else if (r < (mech ? 0.5 : 0.3)) {
      const lw = Math.min(w * 0.6, 0.6), lh = Math.min(h * 0.55, 0.42);
      louvers(x + (w - lw) / 2, y + (h - lh) / 2, lw, lh, Math.max(3, Math.round(lh / 0.055)));
    } else if (r < 0.4) {
      const cx = x + w * rng.range(0.3, 0.7), cy = y + h * rng.range(0.3, 0.7), q = rng.range(0.05, 0.09);
      line(cx - q, cy - q, q * 2, q * 2, q, 0.009, 0.8);
      line(cx - q * 0.6, cy - q * 0.6, q * 1.2, q * 1.2, q * 0.6, 0.007, 0.5);
      bolt(cx, cy, 0.012);
    } else if (r < 0.58 && !mech) {
      C.font = `600 ${0.062 * k}px ${FONT}`;
      C.fillStyle = 'rgba(34,34,38,.78)';
      const s = rng.pick(words);
      C.fillText(s, (x + 0.09) * k, (y + h - 0.09) * k, (w - 0.18) * k);
      C.fillRect((x + 0.09) * k, (y + h - 0.075) * k, Math.min(w - 0.18, 0.3) * k, 0.008 * k);
    }
  };
  const split = (x: number, y: number, w: number, h: number, d: number) => {
    const a = w * h, big = mech ? 0.09 : 0.9;
    if ((a < big * rng.range(0.7, 3.2) && d > 2) || Math.max(w, h) < (mech ? 0.24 : 0.55)) return panel(x, y, w, h);
    const f = rng.pick([0.33, 0.5, 0.5, 0.62]);
    if (w * (mech ? 1 : 0.62) > h) {
      split(x, y, w * f, h, d + 1);
      split(x + w * f, y, w * (1 - f), h, d + 1);
    } else {
      split(x, y, w, h * f, d + 1);
      split(x, y + h * f, w, h * (1 - f), d + 1);
    }
  };
  split(0, 0, m, m, 0);
  // Streaks drawn back along the airflow, then a few honest scratches.
  for (let i = 0; i < (mech ? 40 : 150); i++) {
    const x = rng.range(0, m), y = rng.range(0, m), l = rng.range(0.15, 1.1), a = rng.range(0.03, 0.13), h = rng.range(0.008, 0.05);
    for (const o of [0, -m]) {
      const g = C.createLinearGradient((x + o) * k, 0, (x + o + l) * k, 0);
      g.addColorStop(0, `rgba(60,48,36,0)`);
      g.addColorStop(0.5, `rgba(60,48,36,${a})`);
      g.addColorStop(1, `rgba(60,48,36,0)`);
      C.fillStyle = g;
      C.fillRect((x + o) * k, y * k, l * k, h * k);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0.1, m - 0.3) * k, y = rng.range(0.1, m - 0.2) * k, a = rng.range(-0.5, 0.5), l = rng.range(0.02, 0.16) * k;
    R.strokeStyle = grey(70, 0.8);
    R.lineWidth = 1.3;
    R.beginPath();
    R.moveTo(x, y);
    R.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    R.stroke();
  }

  // Cloudy dirt and wear noise from the shared detail texture, at two scales.
  const D = canvas(512), id = D.createImageData(512, 512), src = detail.image.data as Uint8Array;
  for (let i = 0; i < 512 * 512; i++) {
    id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = src[i * 4]!;
    id.data[i * 4 + 3] = 255;
  }
  D.putImageData(id, 0, 0);
  const N = canvas(S);
  N.drawImage(D.canvas, 0, 0, S, S);
  N.globalAlpha = 0.5;
  const tiles = mech ? 2 : 4, q = S / tiles;
  for (let i = 0; i < tiles * tiles; i++) N.drawImage(D.canvas, (i % tiles) * q, Math.floor(i / tiles) * q, q, q);

  const px = (c: CanvasRenderingContext2D) => c.getImageData(0, 0, S, S);
  const c = px(C), cd = c.data, h = px(H).data, r = px(R).data, n = px(N).data;
  const nor = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 4), mask = S - 1, bump = mech ? 0.02 : 0.013;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * S + i) * 4, L = (j * S + ((i - 1) & mask)) * 4, Rt = (j * S + ((i + 1) & mask)) * 4, U = (((j - 1) & mask) * S + i) * 4, Dn = (((j + 1) & mask) * S + i) * 4;
      const dx = (h[Rt]! - h[L]!) * bump, dy = (h[Dn]! - h[U]!) * bump, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nor[o] = (0.5 - dx * l * 0.5) * 255;
      nor[o + 1] = (0.5 - dy * l * 0.5) * 255;
      nor[o + 2] = (0.5 + l * 0.5) * 255;
      nor[o + 3] = 255;
      const w = n[o]! / 255, dirt = smoothstep(0.46, 0.78, w) * (mech ? 0.3 : 0.15);
      cd[o] = cd[o]! * (1 - dirt * 0.85);
      cd[o + 1] = cd[o + 1]! * (1 - dirt);
      cd[o + 2] = cd[o + 2]! * (1 - dirt * 1.2);
      orm[o] = n[o]!;
      orm[o + 1] = clamp((mech ? 0.5 : 0.47) + (r[o]! - 128) / 420 + (w - 0.5) * 0.35, 0.2, 0.95) * 255;
      orm[o + 2] = (mech ? 0.5 : 0.12) * 255;
      orm[o + 3] = 255;
    }
  const tex = (d: Uint8Array | Uint8ClampedArray, srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array(d.buffer as ArrayBuffer), S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const o = tex(orm, false);
  return { map: tex(cd, true), normalMap: tex(nor, false), roughnessMap: o, metalnessMap: o };
}

/** Draws now and again once the interface font has loaded. */
export function drawn(w: number, h: number, srgb: boolean, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = canvas(w, h), t = new THREE.CanvasTexture(c.canvas);
  t.flipY = false;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  paint(c);
  void Promise.all(['600', '500'].map((f) => document.fonts?.load(`${f} 40px "Barlow Semi Condensed"`))).then(() => {
    paint(c);
    t.needsUpdate = true;
  }).catch(() => undefined);
  return t;
}

/** Cells of the marking sheet: x, y, width, height out of 1024. */
export const MARK = { number: [0, 0, 640, 256], name: [0, 256, 640, 128], spiral: [640, 0, 384, 384], rescue: [0, 384, 512, 128], hazard: [0, 512, 1024, 64], small: [512, 384, 512, 128], tick: [0, 576, 512, 128], solid: [600, 600, 40, 40] } as const;
export const markings = (number: string, name: string) => drawn(1024, 1024, false, (c) => {
  c.clearRect(0, 0, 1024, 1024);
  // White at almost no opacity keeps filtered edges from going dark.
  c.fillStyle = 'rgba(255,255,255,.004)';
  c.fillRect(0, 0, 1024, 1024);
  c.fillStyle = c.strokeStyle = '#fff';
  c.textBaseline = 'middle';
  const text = (s: string, x: number, y: number, px: number, w: number, sp = 0, weight = 600) => {
    c.font = `${weight} ${px}px ${FONT}`;
    c.letterSpacing = `${sp}px`;
    c.fillText(s, x, y, w);
  };
  text(number, 14, 140, 236, 612, 4);
  text(name, 14, 322, 104, 612, 22);
  c.save();
  c.translate(832, 192);
  c.lineCap = 'round';
  for (let a = 0; a < 2; a++)
    for (let i = 0; i < 150; i++) {
      const t = i / 150, th = a * Math.PI + t * 4.6, r = 26 + 140 * t;
      c.lineWidth = 24 * (1 - t) + 4;
      c.beginPath();
      c.arc(Math.cos(th) * r, Math.sin(th) * r * 0.62, c.lineWidth / 2, 0, 7);
      c.fill();
    }
  c.beginPath();
  c.ellipse(0, 0, 40, 27, 0, 0, 7);
  c.fill();
  c.restore();
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(20, 448);
  c.lineTo(80, 408);
  c.lineTo(80, 432);
  c.lineTo(130, 432);
  c.lineTo(130, 464);
  c.lineTo(80, 464);
  c.lineTo(80, 488);
  c.fill();
  text('RESCUE', 150, 430, 52, 340, 4);
  text('PULL HANDLE TO JETTISON CANOPY', 150, 474, 26, 340, 1, 500);
  c.save();
  c.beginPath();
  c.rect(0, 512, 1024, 64);
  c.clip();
  for (let x = -80; x < 1100; x += 80) {
    c.beginPath();
    c.moveTo(x, 576);
    c.lineTo(x + 40, 576);
    c.lineTo(x + 104, 512);
    c.lineTo(x + 64, 512);
    c.fill();
  }
  c.restore();
  text('DANGER  INTAKE', 524, 424, 54, 480, 3);
  text('STAND CLEAR 5 M WHEN TURNING', 524, 474, 29, 480, 1, 500);
  text('ANDROMEDA SURVEY', 14, 640, 64, 480, 5);
  c.fillRect(600, 600, 40, 40);
});

/** Two instrument pages and a strip of switches. Static art in the interface palette. */
export const screens = () => drawn(1024, 512, true, (c) => {
  const gold = '#f2c485', blue = '#a9c2ff', ink = '#f3eee6';
  c.fillStyle = '#04050a';
  c.fillRect(0, 0, 1024, 512);
  const rng = new Rng(31);
  const page = (x0: number, title: string, body: () => void) => {
    c.save();
    c.translate(x0, 0);
    c.fillStyle = 'rgba(169,194,255,.05)';
    c.fillRect(10, 10, 492, 300);
    c.strokeStyle = 'rgba(243,238,230,.3)';
    c.lineWidth = 2;
    c.strokeRect(10, 10, 492, 300);
    c.font = `600 24px ${FONT}`;
    c.letterSpacing = '2px';
    c.fillStyle = ink;
    c.fillText(title, 24, 40);
    c.fillStyle = 'rgba(243,238,230,.3)';
    c.fillRect(10, 52, 492, 2);
    body();
    c.restore();
  };
  page(0, 'ATTITUDE', () => {
    c.strokeStyle = blue;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(180, 182, 104, 0, 7);
    c.stroke();
    c.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(180 - (i ? 34 : 92), 182 + i * 26);
      c.lineTo(180 + (i ? 34 : 92), 182 + i * 26);
      c.stroke();
    }
    c.strokeStyle = gold;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(120, 182);
    c.lineTo(160, 182);
    c.lineTo(180, 200);
    c.lineTo(200, 182);
    c.lineTo(240, 182);
    c.stroke();
    [0.82, 0.64, 0.91, 0.38].forEach((v, i) => {
      c.fillStyle = 'rgba(243,238,230,.14)';
      c.fillRect(330, 86 + i * 54, 150, 14);
      c.fillStyle = i === 3 ? gold : blue;
      c.fillRect(330, 86 + i * 54, 150 * v, 14);
      c.font = `500 19px ${FONT}`;
      c.fillStyle = ink;
      c.fillText(['PORT', 'STBD', 'CELLS', 'HEAT'][i]!, 330, 80 + i * 54);
    });
  });
  page(512, 'SYSTEM', () => {
    c.save();
    c.translate(210, 184);
    c.strokeStyle = 'rgba(169,194,255,.55)';
    c.lineWidth = 1.6;
    for (let i = 1; i < 6; i++) {
      c.beginPath();
      c.ellipse(0, 0, i * 34, i * 20, -0.12, 0, 7);
      c.stroke();
      const a = rng.range(0, 6.28);
      c.fillStyle = i === 3 ? gold : ink;
      c.beginPath();
      c.arc(Math.cos(a) * i * 34, Math.sin(a) * i * 20, i === 3 ? 8 : 5, 0, 7);
      c.fill();
    }
    c.fillStyle = gold;
    c.beginPath();
    c.arc(0, 0, 11, 0, 7);
    c.fill();
    c.restore();
    c.font = `500 18px ${FONT}`;
    c.letterSpacing = '1px';
    ['RANGE', 'DRIFT', 'GRAV', 'FLUX'].forEach((s, i) => {
      c.fillStyle = 'rgba(243,238,230,.6)';
      c.fillText(s, 408, 90 + i * 52);
      c.fillStyle = ink;
      c.fillText(rng.range(1, 99).toFixed(2), 408, 112 + i * 52);
    });
  });
  // Switch strip.
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 26; i++) {
      const on = rng.next();
      c.fillStyle = on < 0.1 ? gold : on < 0.2 ? blue : on < 0.4 ? 'rgba(243,238,230,.4)' : 'rgba(243,238,230,.09)';
      c.fillRect(14 + i * 38.6, 332 + j * 44, 25, on < 0.4 ? 9 : 22);
    }
});

/** Small ball. */
export const ball = (r: number, col: Rgb) => lathe(Array.from({ length: 9 }, (_, i) => [Math.sin((i / 8) * Math.PI) * r, -Math.cos((i / 8) * Math.PI) * r] as P2), 16, col);

// ---------------------------------------------------------------- stock parts

/** Eight-sided cowling: half width, half height, how wide the flats are. */
export const n6 = (w: number, h: number, a = 0.56, b = 0.42): P2[] => [[0, h], [w * a, h], [w, h * b], [w, -h * b], [w * a, -h], [0, -h]];
/** Wing and fin sections, chord along Z, from root to tip. */
export interface Span { at: V; z0: number; z1: number; t: number }
export const FOIL: readonly P2[] = [[0, 0], [0.012, 0.42], [0.05, 0.74], [0.16, 0.96], [0.4, 1], [0.7, 0.8], [0.72, 0.72], [0.735, 0.77], [0.985, 0.2], [1, 0.14], [1, -0.14], [0.985, -0.2], [0.735, -0.77], [0.72, -0.72], [0.7, -0.8], [0.4, -1], [0.16, -0.96], [0.05, -0.74], [0.012, -0.42]];
export function wing(spans: Span[], paint: (s: number, c: number) => Rgb, capB: Rgb): Soup {
  const a = spans[0]!.at, b = spans[spans.length - 1]!.at, dir = b.clone().sub(a).setZ(0).normalize(), up = v3(-dir.y, dir.x, 0);
  const rings = spans.map((s) => FOIL.map(([c, t]) => v3(s.at.x, s.at.y, lerp(s.z0, s.z1, c)).addScaledVector(up, t * s.t)));
  return skin(rings, {
    col: (i, j) => paint(i, (FOIL[j]![0] + FOIL[(j + 1) % FOIL.length]![0]) / 2),
    wear: (i, j) => Math.max(FOIL[j]![0] < 0.03 ? 1 : FOIL[j]![0] > 0.97 ? 0.75 : 0, i === rings.length - 1 ? 0.8 : 0),
    uv: (_, j, p) => {
      const s = p.x * dir.x + p.y * dir.y;
      return j < 9 ? [s + 0.7, p.z] : [-s, p.z + 2.6];
    },
    capA: GRAPHITE, capB,
  });
}
export const along = (a: Span, b: Span, stops: number[]): Span[] =>
  stops.map((t) => ({ at: a.at.clone().lerp(b.at, t), z0: lerp(a.z0, b.z0, t), z1: lerp(a.z1, b.z1, t), t: lerp(a.t, b.t, t) }));

export interface Parts { paint: Soup; mech: Soup; glass: Soup; decal: Soup; screen: Soup }

/** One leg, hanging from its hinge at the origin. */
export function buildLeg(len: number, main: boolean): Soup {
  const s = new Soup(), k = main ? 1 : 0.86;
  s.add(rod(v3(-0.3 * k, 0, 0), v3(0.3 * k, 0, 0), 0.075 * k, DARK, 12));
  s.add(rod(v3(0, 0.05, 0), v3(0, -len * 0.56, 0), 0.105 * k, WHITE, 16));
  s.add(rod(v3(0, -len * 0.53, 0), v3(0, -len * 0.6, 0), 0.13 * k, GRAPHITE, 16));
  s.add(rod(v3(0, -len * 0.55, 0), v3(0, -len + 0.12, 0), 0.062 * k, [0.5, 0.5, 0.5], 16));
  // Folding brace and scissor links.
  for (const x of [-0.13, 0.13]) s.add(rod(v3(x * k, 0, 0.42), v3(x * k * 0.7, -len * 0.5, 0.06), 0.03, STEEL, 8));
  s.add(rod(v3(-0.15 * k, 0, 0.42), v3(0.15 * k, 0, 0.42), 0.04, DARK, 10));
  s.add(cbox(0.09, 0.4, 0.045, 0.012, STEEL).at(0, -len * 0.66, -0.15, 0.5));
  s.add(cbox(0.09, 0.4, 0.045, 0.012, STEEL).at(0, -len * 0.83, -0.15, -0.5));
  s.add(rod(v3(0.09 * k, -0.1, -0.06), v3(0.075 * k, -len * 0.8, -0.06), 0.012, BRONZE, 6));
  // Ankle and a jointed pad.
  s.add(cbox(0.2, 0.13, 0.24, 0.04, GRAPHITE).at(0, -len + 0.15, 0));
  const r = 0.36 * k;
  s.add(lathe([[0, 0], [r - 0.03, 0], [r, 0.025], [r, 0.06], [r - 0.09, 0.1], [0.1, 0.12], [0, 0.12]], 12, (i) => (i < 3 ? DARK : SHADE), undefined, 0.75).at(0, -len, 0, -1.5708));
  for (let i = 0; i < 4; i++) s.add(cbox(0.06, 0.05, r * 0.7, 0.015, STEEL).at(0, 0.11, r * 0.5).at(0, -len, 0, 0, (i * Math.PI) / 2 + 0.785));
  // Warning band.
  s.add(rod(v3(0, -len * 0.18, 0), v3(0, -len * 0.25, 0), 0.109 * k, GOLD, 16));
  return s;
}

/** Raked intake lip, duct and all, from the front ring of a loft. */
export function intake(lip: V[], cx: number, cy: number, z: number, k = 1): Soup {
  const shrink = (r: number, dz: number, flat: number) => lip.map((p) => v3(cx + (p.x - cx) * r, cy + (p.y - cy) * r, lerp(p.z, z, flat) + dz * k));
  const rings = [shrink(1, 0, 0), shrink(0.965, -0.045, 0), shrink(0.92, -0.03, 0), shrink(0.88, 0.06, 0), shrink(0.8, 0.6, 0.6), shrink(0.78, 1.5, 1)];
  const duct = new Soup();
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < lip.length; j++) {
      const q = (j + 1) % lip.length, a = rings[i]!, b = rings[i + 1]!;
      duct.quad(a[j]!, a[q]!, b[q]!, b[j]!, i < 3 ? STEEL : i === 3 ? DARK : BLACK);
    }
  return duct;
}
/** Fan face for an intake whose lip is at z = -2.75, radius 0.7. */
export function fanFace(): Soup {
  const fan = lathe([[0, -1.95], [0.1, -1.9], [0.2, -1.7], [0.24, -1.42]], 16, (i) => (i === 0 ? GOLD : DARK));
  fan.add(lathe([[0.7, -1.3], [0, -1.29], [0.7, -1.28]], 24, BLACK));
  for (let i = 0; i < 18; i++) fan.add(cbox(0.13, 0.46, 0.018, 0.004, STEEL).at(0, 0.42, 0, 0, 0.75, 0).at(0, 0, -1.46, 0, 0, (i / 18) * 6.2832));
  for (let i = 0; i < 3; i++) fan.add(cbox(0.035, 0.75, 0.3, 0.012, DARK).at(0, 0.38, -1.75, 0, 0, i * 2.094 + 0.5));
  return fan;
}
/** Engine bell, 0.8 m in radius, on a bulkhead at z = 7. The plume starts at z = 7.75. */
export function engineBell(): Soup {
  const bell = lathe([[0.7, 6.8], [0.82, 6.92], [0.83, 7.12], [0.74, 7.16], [0.74, 7.3], [0.8, 7.34], [0.795, 7.42], [0.72, 7.46], [0.62, 8.02], [0.585, 8.03], [0.57, 7.98], [0.5, 7.5], [0.46, 7.12], [0, 7.1]], 32,
    (i) => (i < 6 ? DARK : i < 8 ? BRONZE : i < 11 ? STEEL : BLACK),
    (i) => (i === 10 ? [0.22, 0.12, 0.07, CH.engine] : i === 11 ? [0.95, 0.72, 0.8, CH.engine] : i === 12 ? [8, 9.5, 14, CH.engine] : NO_GLOW), 0.3);
  for (let i = 0; i < 18; i++) {
    const petal = skin([[0.12, 0, 0.03], [0.128, 0.05, 0.035], [0.098, 0.62, 0.02], [0.09, 0.66, 0.008]].map(([w, z, t]) => ([[w!, 0], [w! * 0.8, t!], [-w! * 0.8, t!], [-w!, 0]] as P2[]).map(([a, b]) => v3(a, b, z!))), { col: i % 2 ? DARK : [0.13, 0.125, 0.125], capA: DARK, capB: DARK, wear: (r) => (r > 1 ? 0.8 : 0.3) });
    bell.add(petal.at(0, 0.755, 7.4, 0.215).at(0, 0, 0, 0, 0, (i / 18) * 6.2832));
  }
  for (let i = 0; i < 9; i++) bell.add(rod(v3(0.86, 0, 6.72), v3(0.8, 0, 7.36), 0.022, STEEL, 8).at(0, 0, 0, 0, 0, (i / 9) * 6.2832 + 0.2));
  bell.add(lathe([[0, 7.75], [0.05, 7.7], [0.17, 7.3], [0.2, 7.1]], 16, DARK, (i) => (i > 0 ? [1.4, 0.7, 0.3, CH.engine] : [0.4, 0.2, 0.1, CH.engine])));
  return bell;
}
/** Long-range drive: a glowing ring in the tail at z = 6.2. */
export function pulseDrive(): Soup {
  const drive = lathe([[0.4, 6.2], [0.63, 6.26], [0.64, 6.5], [0.56, 6.56], [0.5, 6.54], [0.44, 6.3], [0.3, 6.24], [0.29, 6.42], [0.2, 6.44], [0.18, 6.3], [0, 6.28]], 32,
    (i) => (i < 4 ? STEEL : i === 7 ? BRONZE : BLACK),
    (i) => (i === 4 || i === 5 ? [2.2, 3.3, 7, CH.pulse] : i === 8 || i === 9 ? [5, 7, 13, CH.pulse] : NO_GLOW), 0.3);
  for (let i = 0; i < 8; i++) drive.add(cbox(0.07, 0.2, 0.3, 0.02, i % 2 ? DARK : GRAPHITE).at(0, 0.62, 6.42).at(0, 0, 0, 0, 0, (i / 8) * 6.2832 + 0.39));
  return drive;
}
/** Block of three small thrusters. */
export function rcsBlock(): Soup {
  const jet = (x: number, y: number, rx: number, ry: number) => lathe([[0.035, 0], [0.06, 0.07], [0.05, 0.07], [0.02, 0.01], [0, 0.01]], 12, (i) => (i < 2 ? STEEL : BLACK)).at(x, y, 0, rx, ry);
  return cbox(0.2, 0.26, 0.34, 0.05, GRAPHITE).add(jet(0.1, 0, 0, 1.5708)).add(jet(0, 0.13, -1.5708, 0)).add(jet(0, -0.13, 1.5708, 0));
}
/** One of the instrument pages, facing +Z. `u` is its part of the sheet: left, top, right, bottom. */
export function screenFace(w: number, h: number, u: readonly [number, number, number, number]): Soup {
  const s = new Soup(), q = [v3(-w / 2, h / 2, 0), v3(w / 2, h / 2, 0), v3(w / 2, -h / 2, 0), v3(-w / 2, -h / 2, 0)] as const;
  s.tri(q[0], q[3], q[1], WHITE, NO_GLOW, [0, 0, 0], [[u[0], u[1]], [u[0], u[3]], [u[2], u[1]]]);
  s.tri(q[3], q[2], q[1], WHITE, NO_GLOW, [0, 0, 0], [[u[0], u[3]], [u[2], u[3]], [u[2], u[1]]]);
  return s;
}
/** Lays a cell of the marking sheet on flat `k` of a loft, following its curve. */
export function lay(decal: Soup, l: Loft, k: number, side: number, z0: number, z1: number, t0: number, t1: number, m: readonly number[], col: Rgb, lift = 0.007) {
  const n = 6, U = (f: number) => (m[0]! + m[2]! * f) / 1024, top = m[1]! / 1024, low = (m[1]! + m[3]!) / 1024, w: P3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n, za = lerp(z0, z1, f0), zb = lerp(z0, z1, f1);
    const a = l.on(k, side, za, t0, lift), b = l.on(k, side, zb, t0, lift), c = l.on(k, side, zb, t1, lift), d = l.on(k, side, za, t1, lift);
    // Text reads nose to tail on the port side and tail to nose on the starboard.
    const u0 = U(side > 0 ? 1 - f0 : f0), u1 = U(side > 0 ? 1 - f1 : f1);
    if (side < 0) {
      decal.tri(a, d, b, col, NO_GLOW, w, [[u0, top], [u0, low], [u1, top]]);
      decal.tri(d, c, b, col, NO_GLOW, w, [[u0, low], [u1, low], [u1, top]]);
    } else {
      decal.tri(a, b, d, col, NO_GLOW, w, [[u0, top], [u1, top], [u0, low]]);
      decal.tri(d, b, c, col, NO_GLOW, w, [[u0, low], [u1, top], [u1, low]]);
    }
  }
}
/** A point on the broad face of a fin: `t` of the way out, `c` of the way back, on the side `f`. */
export function onFin([a, b]: readonly [Span, Span], t: number, c: number, f: number, lift = 0.012): V {
  const d = b.at.clone().sub(a.at).normalize();
  return a.at.clone().lerp(b.at, t).setZ(lerp(lerp(a.z0, b.z0, t), lerp(a.z1, b.z1, t), c)).addScaledVector(v3(-d.y, d.x, 0), f * (lerp(a.t, b.t, t) + lift));
}
/** A cell of the marking sheet on both faces of a fin and its twin, between two stations and two chord lines. */
export function layFin(decal: Soup, fin: readonly [Span, Span], t0: number, t1: number, c0: number, c1: number, m: readonly number[], col: Rgb, lift = 0.012, sides: readonly number[] = [-1, 1]) {
  for (const s of sides) for (const f of [-1, 1]) {
    const p = [onFin(fin, t1, c0, f, lift), onFin(fin, t1, c1, f, lift), onFin(fin, t0, c1, f, lift), onFin(fin, t0, c0, f, lift)].map((q) => v3(q.x * s, q.y, q.z));
    const u = (k: number) => (m[0]! + (s * f < 0 ? 1 - k : k) * m[2]!) / 1024, vt = m[1]! / 1024, vb = (m[1]! + m[3]!) / 1024;
    const T = [[u(0), vt], [u(1), vt], [u(1), vb], [u(0), vb]] as P2[], turn = s * f > 0;
    for (const [a, b, c] of [[0, 3, 1], [3, 2, 1]] as const) {
      if (turn) decal.tri(p[a]!, p[b]!, p[c]!, col, NO_GLOW, [0, 0, 0], [T[a]!, T[b]!, T[c]!]);
      else decal.tri(p[a]!, p[c]!, p[b]!, col, NO_GLOW, [0, 0, 0], [T[a]!, T[c]!, T[b]!]);
    }
  }
}
/** Lettering on top of both wings, read from behind: across the span, tops toward the leading edge. */
export function layWing(decal: Soup, wing: readonly [Span, Span], t0: number, t1: number, c0: number, c1: number, m: readonly number[], col: Rgb, lift = 0.012) {
  const u = (k: number) => (m[0]! + k * m[2]!) / 1024, vt = m[1]! / 1024, vb = (m[1]! + m[3]!) / 1024;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [t0, t1] : [t1, t0], at = (t: number, c: number) => { const q = onFin(wing, t, c, 1, lift); q.x *= s; return q; };
    const p = [at(a, c0), at(b, c0), at(b, c1), at(a, c1)] as const, T: P2[] = [[u(0), vt], [u(1), vt], [u(1), vb], [u(0), vb]];
    decal.tri(p[0], p[3], p[1], col, NO_GLOW, [0, 0, 0], [T[0]!, T[3]!, T[1]!]);
    decal.tri(p[3], p[2], p[1], col, NO_GLOW, [0, 0, 0], [T[3]!, T[2]!, T[1]!]);
  }
}
