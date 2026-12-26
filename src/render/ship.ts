import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { patchLit } from './lit';
import { LIT_PARS, NOISE_GLSL } from './shaders/common';
import type { World } from './world';

/**
 * The player's ship: a 17 m twin-nacelle explorer, lofted from cross-sections and skinned with
 * textures drawn at start-up. Nose toward -Z, up +Y, metres.
 */

type Rgb = readonly [number, number, number];
type P2 = readonly [number, number];
type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const WHITE: Rgb = [0.6, 0.585, 0.55], SHADE: Rgb = [0.27, 0.27, 0.268], GRAPHITE: Rgb = [0.05, 0.052, 0.058], GOLD: Rgb = [0.72, 0.39, 0.105];
const STEEL: Rgb = [0.3, 0.3, 0.3], DARK: Rgb = [0.075, 0.077, 0.082], BLACK: Rgb = [0.012, 0.012, 0.014], BRONZE: Rgb = [0.3, 0.2, 0.12];

/** Light channels: what drives each glowing part. */
const CH = { steady: 0, engine: 1, pulse: 2, gear: 3, cabin: 4 } as const;
type Glow = readonly [number, number, number, number];
const NO_GLOW: Glow = [0, 0, 0, 0];

// ---------------------------------------------------------------- geometry

/** Loose triangles: easy to colour per face, mirror and merge. */
class Soup {
  p: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  wear: number[] = [];
  glow: number[] = [];

  tri(a: V, b: V, c: V, col: Rgb, glow: Glow = NO_GLOW, w: P3 = [0, 0, 0], uv?: readonly [P2, P2, P2]) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) {
      this.col.push(...col);
      this.glow.push(...glow);
      this.wear.push(w[i]!);
      if (uv) this.uv.push(...uv[i]!);
    }
    if (!uv) {
      // Project along the face's main axis so texture detail keeps its real size, readable from outside.
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      for (const q of [a, b, c]) {
        if (ax >= ay && ax >= az) this.uv.push(-Math.sign(n.x) * q.z, -q.y);
        else if (az >= ay) this.uv.push(Math.sign(n.z) * q.x, -q.y);
        else this.uv.push(q.x * Math.sign(n.y), q.z);
      }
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
    const p = this.p, n = p.length / 9;
    const fn = new Float32Array(n * 3), key = new Float64Array(n * 3);
    const map = new Map<number, number[]>();
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      const ux = p[o + 3]! - p[o]!, uy = p[o + 4]! - p[o + 1]!, uz = p[o + 5]! - p[o + 2]!;
      const vx = p[o + 6]! - p[o]!, vy = p[o + 7]! - p[o + 1]!, vz = p[o + 8]! - p[o + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      fn[t * 3] = x / l;
      fn[t * 3 + 1] = y / l;
      fn[t * 3 + 2] = z / l;
      for (let k = 0; k < 3; k++) {
        const h = (Math.round(p[o + k * 3]! * 2000) + 40000) * 6.4e9 + (Math.round(p[o + k * 3 + 1]! * 2000) + 40000) * 8e4 + Math.round(p[o + k * 3 + 2]! * 2000) + 40000;
        key[t * 3 + k] = h;
        const list = map.get(h);
        if (list) list.push(t);
        else map.set(h, [t]);
      }
    }
    const nor = new Float32Array(p.length), cos = Math.cos(crease);
    for (let t = 0; t < n; t++)
      for (let k = 0; k < 3; k++) {
        let x = 0, y = 0, z = 0;
        for (const f of map.get(key[t * 3 + k]!)!)
          if (fn[f * 3]! * fn[t * 3]! + fn[f * 3 + 1]! * fn[t * 3 + 1]! + fn[f * 3 + 2]! * fn[t * 3 + 2]! > cos) {
            x += fn[f * 3]!;
            y += fn[f * 3 + 1]!;
            z += fn[f * 3 + 2]!;
          }
        const l = Math.hypot(x, y, z) || 1, o = (t * 3 + k) * 3;
        nor[o] = x / l;
        nor[o + 1] = y / l;
        nor[o + 2] = z / l;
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
type P3 = readonly [number, number, number];

interface SkinOpt {
  col: Rgb | ((i: number, j: number) => Rgb | null);
  glow?: Glow | ((i: number, j: number) => Glow);
  uv?: (i: number, j: number, p: V) => P2;
  wear?: (i: number, j: number) => number;
  capA?: Rgb | null;
  capB?: Rgb | null;
}
/** Stretches a skin over a row of matching closed rings. Always faces outward. */
function skin(rings: V[][], o: SkinOpt): Soup {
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
function cbox(sx: number, sy: number, sz: number, c: number, col: Rgb, glow?: Glow): Soup {
  c = Math.min(c, sx * 0.45, sy * 0.45, sz * 0.45);
  const ring = (z: number, k: number) => {
    const x = sx / 2 - k, y = sy / 2 - k, e = Math.max(c * 0.999 - k * 0.4, 0.0005);
    return ([[x - e, y], [x, y - e], [x, -y + e], [x - e, -y], [-x + e, -y], [-x, -y + e], [-x, y - e], [-x + e, y]] as P2[]).map(([a, b]) => v3(a, b, z));
  };
  return skin([ring(-sz / 2, c), ring(-sz / 2 + c, 0), ring(sz / 2 - c, 0), ring(sz / 2, c)], { col, glow, capA: col, capB: col, wear: () => 0.72 });
}
/** Turned about Z from [radius, z] pairs. */
function lathe(prof: readonly P2[], n: number, col: Rgb | ((i: number) => Rgb), glow?: (i: number) => Glow, wear = 0): Soup {
  const rings = prof.map(([r, z]) => Array.from({ length: n }, (_, j) => v3(Math.cos((j / n) * 6.28318) * Math.max(r, 1e-4), Math.sin((j / n) * 6.28318) * Math.max(r, 1e-4), z)));
  return skin(rings, { col: typeof col === 'function' ? (i) => col(i) : col, glow: glow ? (i) => glow(i) : undefined, wear: () => wear });
}
/** A rod between two points. */
function rod(a: V, b: V, r: number, col: Rgb, n = 10, r2 = r, glow?: Glow): Soup {
  const L = a.distanceTo(b), e = Math.min(r * 0.25, L * 0.2);
  const s = lathe([[0, 0], [r - e, 0], [r, e], [r2, L - e], [r2 - e, L], [0, L]], n, col, glow && (() => glow), 0.45);
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), b.clone().sub(a).normalize());
  return s.apply(new THREE.Matrix4().compose(a, q, v3(1, 1, 1)));
}
/** A flat bar swept along a path, `out` being its broad face's direction. */
function beam(path: V[], out: V[], w: number, t: number, col: Rgb): Soup {
  const rings = path.map((p, i) => {
    const d = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    const s = d.clone().cross(out[i]!).normalize(), o = s.clone().cross(d);
    const c = Math.min(w, t) * 0.28;
    return ([[w / 2 - c, t / 2], [w / 2, t / 2 - c], [w / 2, -t / 2], [-w / 2, -t / 2], [-w / 2, t / 2 - c], [-w / 2 + c, t / 2]] as P2[]).map(([a, b]) => p.clone().addScaledVector(s, a).addScaledVector(o, b));
  });
  return skin(rings, { col, capA: col, capB: col, wear: (_, j) => (j < 2 || j > 3 ? 0.7 : 0) });
}
function pipe(pts: V[], r: number, col: Rgb): Soup {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), g = new THREE.TubeGeometry(c, pts.length * 5, r, 8, false).toNonIndexed();
  const a = g.getAttribute('position'), s = new Soup();
  for (let i = 0; i < a.count; i += 3) s.tri(v3(a.getX(i), a.getY(i), a.getZ(i)), v3(a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)), v3(a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)), col);
  g.dispose();
  return s;
}

interface Sec { z: number; c: P2[] }
interface LoftOpt { bevel: number; grooves?: number[]; breaks?: number[]; step?: number; rake?: (z: number, y: number) => number; uv0?: P2; centre: P2 }
/** A hull section: symmetric cross-sections given as right-hand corner points from top to bottom, faired along Z. */
class Loft {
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
    for (const g of o.grooves ?? []) for (const e of [-0.034, -0.02, 0.02, 0.034]) set.add(g + e);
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
    for (const g of this.o.grooves ?? []) if (Math.abs(z - g) < 0.027) return 0.035;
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

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
};
const FONT = `"Barlow Semi Condensed", "Arial Narrow", sans-serif`;

interface Sheet { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; metalnessMap: THREE.Texture }
/** Panelling, fasteners, vents, stencils and grime on a seamless square `m` metres across. */
function sheet(S: number, m: number, seed: number, mech: boolean, detail: THREE.DataTexture): Sheet {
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
function drawn(w: number, h: number, srgb: boolean, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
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
const MARK = { number: [0, 0, 640, 256], name: [0, 256, 640, 128], spiral: [640, 0, 384, 384], rescue: [0, 384, 512, 128], hazard: [0, 512, 1024, 64], small: [512, 384, 512, 128], tick: [0, 576, 512, 128], solid: [600, 600, 40, 40] } as const;
const markings = () => drawn(1024, 1024, false, (c) => {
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
  text('M31-07', 14, 140, 236, 612, 4);
  text('PERSEID', 14, 322, 104, 612, 22);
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
const screens = () => drawn(1024, 512, true, (c) => {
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

// ---------------------------------------------------------------- the design

const NAC: P2 = [3.3, -0.05];
const DOOR_Z = -3.35;
const FEET = 2.65;
/** Hinge of each leg, and its length. */
const LEGS = [{ x: 0, y: -0.78, z: -5.3 }, { x: NAC[0], y: -0.46, z: 2.5 }, { x: -NAC[0], y: -0.46, z: 2.5 }] as const;

const hull = new Loft([
  { z: -8.75, c: [[0, -0.4], [0.2, -0.4], [0.36, -0.47], [0.36, -0.57], [0.2, -0.66], [0, -0.66]] },
  { z: -8.45, c: [[0, -0.24], [0.42, -0.24], [0.7, -0.38], [0.7, -0.62], [0.44, -0.8], [0, -0.8]] },
  { z: -7.4, c: [[0, 0], [0.66, 0], [1.08, -0.2], [1.08, -0.66], [0.72, -1.04], [0, -1.04]] },
  { z: -5.9, c: [[0, 0.27], [0.94, 0.27], [1.42, -0.02], [1.42, -0.66], [0.95, -1.24], [0, -1.24]] },
  { z: -3.6, c: [[0, 0.42], [1.12, 0.42], [1.66, 0.08], [1.66, -0.62], [1.1, -1.28], [0, -1.28]] },
  { z: 0.5, c: [[0, 0.46], [1.14, 0.46], [1.7, 0.1], [1.7, -0.6], [1.12, -1.28], [0, -1.28]] },
  { z: 4, c: [[0, 0.44], [1.02, 0.44], [1.5, 0.08], [1.5, -0.5], [0.95, -1.12], [0, -1.12]] },
  { z: 6.3, c: [[0, 0.4], [0.72, 0.4], [1.02, 0.08], [1.02, -0.42], [0.66, -0.82], [0, -0.82]] },
], { bevel: 0.13, grooves: [-7.42, -2.3, 1.7, 4.7], breaks: [-7.2, -7.1, -6.02, -3.1, 5.4], centre: [0, 0] });

const cab = new Loft([
  { z: -6.6, c: [[0, 0.26], [0.7, 0.24], [0.92, 0.1], [0.92, -0.1]] },
  { z: -5.7, c: [[0, 0.86], [0.72, 0.8], [1.02, 0.2], [1.02, -0.1]] },
  { z: -4.7, c: [[0, 1.42], [0.72, 1.34], [1.08, 0.3], [1.08, 0]] },
  { z: -3.3, c: [[0, 1.64], [0.72, 1.56], [1.12, 0.36], [1.12, 0.1]] },
  { z: -0.8, c: [[0, 1.64], [0.68, 1.57], [1.1, 0.4], [1.1, 0.1]] },
  { z: 2.2, c: [[0, 1.4], [0.58, 1.34], [0.98, 0.4], [0.98, 0.1]] },
  { z: 4.8, c: [[0, 0.92], [0.44, 0.88], [0.74, 0.36], [0.74, 0.1]] },
  { z: 6, c: [[0, 0.5], [0.34, 0.48], [0.5, 0.3], [0.5, 0.1]] },
], { bevel: 0.14, grooves: [-0.35, 2.7], breaks: [-6.2, -4.7, -3.24, -2.7, 0.15], step: 0.32, uv0: [2.3, 3.1], centre: [0, 0] });

/** Airlock cheeks: a second skin that swells out of the shoulders behind the cabin and fades away again. */
const cheek = new Loft([
  { z: -5.3, c: [[0, 0.3], [0.98, 0.3], [1.36, 0.02], [1.36, -0.7], [0.96, -1.14], [0, -1.14]] },
  { z: -4.05, c: [[0, 0.66], [1.02, 0.66], [1.8, 0.5], [1.94, -1.0], [1.5, -1.24], [0, -1.24]] },
  { z: -2.65, c: [[0, 0.72], [1.02, 0.72], [1.8, 0.54], [1.94, -1.0], [1.5, -1.24], [0, -1.24]] },
  { z: -0.9, c: [[0, 0.4], [1.06, 0.4], [1.6, 0.05], [1.6, -0.6], [1.06, -1.2], [0, -1.2]] },
], { bevel: 0.12, step: 0.3, breaks: [-4.02, -2.68], grooves: [-4.12, -2.55], uv0: [1.2, 2.2], centre: [0, 0] });

const n6 = (w: number, h: number, a = 0.56, b = 0.42): P2[] => [[0, h], [w * a, h], [w, h * b], [w, -h * b], [w * a, -h], [0, -h]];
const nacelle = new Loft([
  { z: -2.75, c: n6(0.8, 0.76) },
  { z: -2.2, c: n6(0.93, 0.88) },
  { z: -0.6, c: n6(1, 0.95) },
  { z: 4.9, c: n6(1, 0.95) },
  { z: 6.2, c: n6(0.93, 0.9, 0.5, 0.46) },
  { z: 6.95, c: n6(0.8, 0.8, 0.45, 0.45) },
], { bevel: 0.16, grooves: [-0.7, 4.95], breaks: [-1.95, -1.78, 1.6, 6.1], uv0: [5.1, 0.6], centre: NAC, rake: (z, y) => -y * 0.62 * (1 - smoothstep(-2.75, -0.9, z)) });

/** Wing and fin sections, chord along Z, from root to tip. */
interface Span { at: V; z0: number; z1: number; t: number }
const FOIL: readonly P2[] = [[0, 0], [0.012, 0.42], [0.05, 0.74], [0.16, 0.96], [0.4, 1], [0.7, 0.8], [0.72, 0.72], [0.735, 0.77], [0.985, 0.2], [1, 0.14], [1, -0.14], [0.985, -0.2], [0.735, -0.77], [0.72, -0.72], [0.7, -0.8], [0.4, -1], [0.16, -0.96], [0.05, -0.74], [0.012, -0.42]];
function wing(spans: Span[], paint: (s: number, c: number) => Rgb, capB: Rgb): Soup {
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
const FIN: [Span, Span] = [{ at: v3(3.72, 0.55, 0), z0: 3.5, z1: 6.35, t: 0.13 }, { at: v3(4.55, 2.55, 0), z0: 5.55, z1: 7.15, t: 0.045 }];
const along = (a: Span, b: Span, stops: number[]): Span[] =>
  stops.map((t) => ({ at: a.at.clone().lerp(b.at, t), z0: lerp(a.z0, b.z0, t), z1: lerp(a.z1, b.z1, t), t: lerp(a.t, b.t, t) }));

interface Parts { paint: Soup; mech: Soup; glass: Soup; decal: Soup; screen: Soup }

function buildBody(): Parts {
  const P: Parts = { paint: new Soup(), mech: new Soup(), glass: new Soup(), decal: new Soup(), screen: new Soup() };
  const { paint, mech, glass } = P;
  const both = (b: Soup, s: Soup) => {
    b.add(s);
    b.add(s.mirror());
  };
  const rng = new Rng(77);

  // Fuselage: pale upper works, a dark waistline, dark belly, black radome.
  paint.add(hull.skin((z, seg) => {
    if (seg === 0 && z > -6.05 && z < -3.2) return null;
    if (z < -7.42) return GRAPHITE;
    if (z < -7.2 && seg < 4) return GOLD;
    if (z > 5.4) return DARK;
    if (seg === 2) return GRAPHITE;
    if (seg === 4) return GRAPHITE;
    if (seg === 3) return z > -3.1 && z < 1.7 ? SHADE : WHITE;
    return WHITE;
  }, GRAPHITE, BLACK));

  // Cabin: glass ahead, solid spine behind, one shape.
  paint.add(cab.skin((z, seg) => {
    if (z < -3.24) return null;
    if (seg === 0) return z > -2.7 && z < 2.7 ? GRAPHITE : z >= 2.7 ? SHADE : WHITE;
    return WHITE;
  }, null, DARK));
  glass.add(cab.skin((z) => (z < -3.24 && z > -6.6 ? BLACK : null), null, null, -0.035));
  const rail = (k: number, w: number, z0: number, z1: number) => {
    const path: V[] = [], out: V[] = [], m = 9;
    for (let i = 0; i <= m; i++) {
      const z = lerp(z0, z1, i / m), c = cab.corner(k, z);
      path.push(v3(c[0] - 0.035, c[1] - 0.045, z));
      out.push(v3(k === 1 ? 0.62 : 0.95, k === 1 ? 0.8 : 0.3, 0).normalize());
    }
    both(paint, beam(path, out, w, 0.05, GRAPHITE));
  };
  rail(1, 0.06, -6.5, -3.2);
  rail(2, 0.11, -6.5, -3.2);
  for (const [z, w] of [[-4.62, 0.07], [-3.26, 0.13]] as const) {
    const keep = cab.ring(z, -0.01).slice(0, 14);
    const path = [...keep.slice(1).reverse().map((p) => v3(-p.x, p.y, p.z)), ...keep];
    paint.add(beam(path, path.map((p) => v3(p.x * 1.1, p.y - 0.2, 0).normalize()), w, 0.07, GRAPHITE));
  }
  // Windscreen base fairing.
  paint.add(cbox(1.75, 0.09, 0.2, 0.03, GRAPHITE).at(0, 0.215, -6.52, -0.22));

  // Nacelles.
  const nac = nacelle.skin((z, seg, side) => {
    if (z < -1.95) return GRAPHITE;
    if (z < -1.78) return GOLD;
    if (z > 6.1) return DARK;
    if (z > 4.95) return SHADE;
    if (seg === 0 && z > -0.7 && z < 4.9) return GRAPHITE;
    if (seg === 4) return GRAPHITE;
    if (seg === 2 && side < 0) return DARK;
    return WHITE;
  }, null, DARK);
  // Raked intake: rounded lip, duct, fan and spinner.
  const lip = nacelle.ring(-2.75), cx = NAC[0], cy = NAC[1];
  const shrink = (k: number, dz: number, flat: number) => lip.map((p) => v3(cx + (p.x - cx) * k, cy + (p.y - cy) * k, lerp(p.z, -2.75, flat) + dz));
  const ductRings = [shrink(1, 0, 0), shrink(0.965, -0.045, 0), shrink(0.92, -0.03, 0), shrink(0.88, 0.06, 0), shrink(0.8, 0.6, 0.6), shrink(0.78, 1.5, 1)];
  const duct = new Soup();
  for (let i = 0; i < ductRings.length - 1; i++)
    for (let j = 0; j < lip.length; j++) {
      const k = (j + 1) % lip.length, a = ductRings[i]!, b = ductRings[i + 1]!;
      duct.quad(a[j]!, a[k]!, b[k]!, b[j]!, i < 3 ? STEEL : i === 3 ? DARK : BLACK);
    }
  nac.add(duct);
  const fan = lathe([[0, -1.95], [0.1, -1.9], [0.2, -1.7], [0.24, -1.42]], 16, (i) => (i === 0 ? GOLD : DARK));
  fan.add(lathe([[0.7, -1.3], [0, -1.29], [0.7, -1.28]], 24, BLACK));
  for (let i = 0; i < 18; i++) fan.add(cbox(0.13, 0.46, 0.018, 0.004, STEEL).at(0, 0.42, 0, 0, 0.75, 0).at(0, 0, -1.46, 0, 0, (i / 18) * 6.2832));
  for (let i = 0; i < 3; i++) fan.add(cbox(0.035, 0.75, 0.3, 0.012, DARK).at(0, 0.38, -1.75, 0, 0, i * 2.094 + 0.5));
  fan.at(cx, cy, 0);
  both(mech, fan);
  both(paint, nac);

  // Radiator louvres along the nacelle crown, in a raised frame.
  const top = cy + 0.95;
  const rad = new Soup().add(cbox(0.86, 0.05, 3.1, 0.02, DARK).at(cx, top + 0.012, 2.15));
  for (let i = 0; i < 17; i++) rad.add(cbox(0.7, 0.022, 0.15, 0.006, i % 6 === 5 ? BRONZE : STEEL).at(cx, top + 0.06, 0.77 + i * 0.17, -0.42));
  for (const s of [-1, 1]) rad.add(cbox(0.05, 0.1, 3.16, 0.018, GRAPHITE).at(cx + s * 0.4, top + 0.045, 2.15));
  for (const z of [0.56, 3.74]) rad.add(cbox(0.84, 0.1, 0.06, 0.018, GRAPHITE).at(cx, top + 0.045, z));
  both(mech, rad);

  // Engine bells.
  const bell = lathe([[0.7, 6.8], [0.82, 6.92], [0.83, 7.12], [0.74, 7.16], [0.74, 7.3], [0.8, 7.34], [0.795, 7.42], [0.72, 7.46], [0.62, 8.02], [0.585, 8.03], [0.57, 7.98], [0.5, 7.5], [0.46, 7.12], [0, 7.1]], 32,
    (i) => (i < 6 ? DARK : i < 8 ? BRONZE : i < 11 ? STEEL : BLACK),
    (i) => (i === 10 ? [0.22, 0.12, 0.07, CH.engine] : i === 11 ? [0.95, 0.72, 0.8, CH.engine] : i === 12 ? [8, 9.5, 14, CH.engine] : NO_GLOW), 0.3);
  for (let i = 0; i < 18; i++) {
    const petal = skin([[0.12, 0, 0.03], [0.128, 0.05, 0.035], [0.098, 0.62, 0.02], [0.09, 0.66, 0.008]].map(([w, z, t]) => ([[w!, 0], [w! * 0.8, t!], [-w! * 0.8, t!], [-w!, 0]] as P2[]).map(([a, b]) => v3(a, b, z!))), { col: i % 2 ? DARK : [0.13, 0.125, 0.125], capA: DARK, capB: DARK, wear: (r) => (r > 1 ? 0.8 : 0.3) });
    bell.add(petal.at(0, 0.755, 7.4, 0.215).at(0, 0, 0, 0, 0, (i / 18) * 6.2832));
  }
  for (let i = 0; i < 9; i++) bell.add(rod(v3(0.86, 0, 6.72), v3(0.8, 0, 7.36), 0.022, STEEL, 8).at(0, 0, 0, 0, 0, (i / 9) * 6.2832 + 0.2));
  bell.add(lathe([[0, 7.75], [0.05, 7.7], [0.17, 7.3], [0.2, 7.1]], 16, DARK, (i) => (i > 0 ? [1.4, 0.7, 0.3, CH.engine] : [0.4, 0.2, 0.1, CH.engine])));
  both(mech, bell.at(cx, cy, 0));

  // Long-range drive in the tail.
  const drive = lathe([[0.4, 6.2], [0.63, 6.26], [0.64, 6.5], [0.56, 6.56], [0.5, 6.54], [0.44, 6.3], [0.3, 6.24], [0.29, 6.42], [0.2, 6.44], [0.18, 6.3], [0, 6.28]], 32,
    (i) => (i < 4 ? STEEL : i === 7 ? BRONZE : BLACK),
    (i) => (i === 4 || i === 5 ? [2.2, 3.3, 7, CH.pulse] : i === 8 || i === 9 ? [5, 7, 13, CH.pulse] : NO_GLOW), 0.3);
  for (let i = 0; i < 8; i++) drive.add(cbox(0.07, 0.2, 0.3, 0.02, i % 2 ? DARK : GRAPHITE).at(0, 0.62, 6.42).at(0, 0, 0, 0, 0, (i / 8) * 6.2832 + 0.39));
  mech.add(drive.at(0, -0.21, 0.06));

  // Structure between hull and nacelles, then the outer wings.
  const stub = along({ at: v3(1.3, -0.12, 0), z0: -1.5, z1: 5.1, t: 0.4 }, { at: v3(2.6, -0.08, 0), z0: -1.0, z1: 5.1, t: 0.34 }, [0, 0.35, 0.7, 1]);
  both(paint, wing(stub, (_, c) => (c < 0.16 ? GRAPHITE : SHADE), DARK));
  const outer = along({ at: v3(4.05, -0.06, 0), z0: 0.1, z1: 5.5, t: 0.24 }, { at: v3(7.25, -0.6, 0), z0: 3.75, z1: 6.55, t: 0.075 }, [0, 0.1, 0.3, 0.5, 0.7, 0.735, 0.775, 1]);
  both(paint, wing(outer, (s, c) => (s === 5 ? GOLD : c < 0.05 ? GRAPHITE : s > 5 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), GRAPHITE));
  // Wingtip sensor rails.
  both(mech, new Soup()
    .add(lathe([[0, 2.55], [0.012, 2.56], [0.018, 3.2], [0.06, 3.32], [0.085, 3.6], [0.085, 6.3], [0.06, 6.62], [0, 6.66]], 14, (i) => (i > 3 && i < 5 ? DARK : STEEL), undefined, 0.2))
    .add(cbox(0.05, 0.2, 0.9, 0.02, GRAPHITE).at(0, 0.02, 5.4))
    .at(7.29, -0.605, 0));
  // Flap actuator fairings under the wing.
  for (const t of [0.28, 0.56]) {
    const x = lerp(4.05, 7.25, t), y = lerp(-0.06, -0.6, t) - lerp(0.24, 0.075, t) * 0.8, z = lerp(5.5, 6.55, t);
    both(paint, lathe([[0, -1.2], [0.05, -1.1], [0.085, -0.6], [0.07, 0], [0, 0.22]], 10, SHADE).at(x, y, z - 0.1));
  }
  // Canted tail fins.
  const fin = along(...FIN, [0, 0.2, 0.45, 0.72, 0.8, 0.86, 1]);
  both(paint, wing(fin, (s, c) => (s === 4 ? GOLD : s > 4 ? GRAPHITE : c < 0.05 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), GRAPHITE));
  both(mech, cbox(0.3, 0.18, 2.7, 0.07, GRAPHITE).at(3.74, 0.66, 5.0, 0.03, 0, -0.35));
  // Ventral strakes.
  const strake = along({ at: v3(3.85, -0.75, 0), z0: 4.2, z1: 6.3, t: 0.07 }, { at: v3(4.25, -1.5, 0), z0: 5.4, z1: 6.55, t: 0.03 }, [0, 0.5, 1]);
  both(paint, wing(strake, (_, c) => (c < 0.05 ? GRAPHITE : SHADE), GRAPHITE));

  // Airlock cheeks either side, behind the cabin.
  paint.add(cheek.skin((z, seg) => (seg === 0 || seg === 4 ? null : seg === 3 ? GRAPHITE : z > -4.02 && z < -2.68 ? SHADE : WHITE), null, null));
  // Starboard: sealed hatch, handles, bottles. The flank leans in a little, and so do the doors.
  const lean = 0.0915, dy = -0.25, dh = 1.36;
  const door = (sx: number, sy: number, sz: number, c: number, col: Rgb, out: number, y: number, z: number, glow?: Glow) => cbox(sx, sy, sz, c, col, glow).at(out, y, z).at(1.873, dy, DOOR_Z, 0, 0, lean);
  const flank = new Soup();
  for (const z of [-0.5, 0.5]) flank.add(door(0.06, dh + 0.1, 0.07, 0.02, GRAPHITE, 0.005, 0, z));
  for (const y of [-1, 1]) flank.add(door(0.06, 0.07, 1.06, 0.02, GRAPHITE, 0.005, (y * (dh + 0.06)) / 2, 0));
  both(mech, flank);
  mech.add(door(0.03, dh, 0.92, 0.012, SHADE, 0.004, 0, 0));
  mech.add(door(0.05, 0.3, 0.28, 0.02, BLACK, 0.006, 0.4, 0));
  for (const z of [-0.32, 0.32]) mech.add(rod(v3(0.06, -0.45, z), v3(0.06, 0.12, z), 0.017, GOLD).at(1.873, dy, DOOR_Z, 0, 0, lean));
  // Port: the open doorway, lit inside, that the stair folds into.
  const open = new Soup().add(door(0.02, dh, 0.92, 0.008, BLACK, 0.004, 0, 0));
  open.add(door(0.015, 0.05, 0.6, 0.004, BLACK, 0.016, dh / 2 - 0.09, 0, [5, 3.9, 2.7, CH.gear]));
  for (const z of [-0.41, 0.41]) open.add(door(0.012, dh - 0.3, 0.03, 0.004, BLACK, 0.014, 0, z, [1.1, 0.85, 0.55, CH.gear]));
  mech.add(open.mirror());

  // Spine: docking ring, vents, antennas, conduits in the shoulder.
  const roof = (z: number) => cab.corner(0, z)[1];
  mech.add(lathe([[0.58, 0], [0.56, 0.08], [0.5, 0.11], [0.44, 0.1], [0.42, 0.03], [0.4, 0.03], [0.36, 0.06], [0, 0.075]], 36, (i) => (i < 4 ? STEEL : i < 6 ? BLACK : SHADE), undefined, 0.25).at(0, roof(-1.5) - 0.01, -1.55, -1.5708));
  for (let i = 0; i < 6; i++) mech.add(cbox(0.09, 0.05, 0.06, 0.015, GOLD).at(0.5, 0.1, 0).at(0, 0, 0, 0, (i / 6) * 6.2832).at(0, roof(-1.5) - 0.01, -1.55));
  mech.add(cbox(0.1, 0.36, 0.75, 0.04, GRAPHITE).at(0, roof(0.55) + 0.12, 0.55, 0.1));
  mech.add(rod(v3(0, roof(0.8) + 0.2, 0.85), v3(0, roof(0.8) + 1.25, 1.35), 0.014, STEEL, 8, 0.006));
  mech.add(rod(v3(0.16, roof(1.1), 1.2), v3(0.16, roof(1.1) + 0.62, 1.42), 0.011, STEEL, 8, 0.006));
  mech.add(lathe([[0.27, 0], [0.27, 0.1], [0.22, 0.2], [0.12, 0.27], [0, 0.29]], 20, (i) => (i === 0 ? GRAPHITE : WHITE)).at(0, roof(1.9) - 0.03, 1.95, -1.5708));
  for (let i = 0; i < 7; i++) mech.add(cbox(0.62, 0.035, 0.11, 0.012, STEEL).at(0, roof(3.0 + i * 0.17) + 0.005, 3.0 + i * 0.17, -0.3));
  for (const [r, off, c] of [[0.05, 0, STEEL], [0.032, 0.1, BRONZE], [0.026, 0.17, DARK]] as const) {
    const pts = [-2.55, -1, 1, 3, 4.6].map((z) => {
      const b = cab.corner(2, z);
      return v3(b[0] + 0.03 + off, Math.max(hull.corner(1, z)[1] + r * 0.7, 0), z);
    });
    both(mech, pipe(pts, r, c));
  }
  for (const z of [-1.7, -0.1, 1.6, 3.2]) both(mech, cbox(0.32, 0.12, 0.09, 0.02, GRAPHITE).at(cab.corner(2, z)[0] + 0.1, hull.corner(1, z)[1] + 0.02, z));
  // Shoulder boxes, hatches and handrails break up the big flats.
  both(mech, cbox(0.3, 0.16, 0.8, 0.04, SHADE).at(1.28, 0.42, 0.9, 0, 0, -0.52));
  both(mech, cbox(0.22, 0.12, 0.5, 0.03, DARK).at(1.24, 0.42, 2.5, 0, 0, -0.52));
  for (const z of [-1.4, -0.1]) {
    const a = cab.on(1, 1, z, 0.32, 0.07), b = cab.on(1, 1, z + 0.95, 0.32, 0.07);
    both(mech, rod(a, b, 0.014, GOLD, 8));
    for (const q of [a, b]) both(mech, rod(q, q.clone().add(v3(-0.09, -0.03, 0)), 0.012, GOLD, 8));
  }
  // Greeble field on the inboard nacelle flank and hull tail.
  for (let i = 0; i < 26; i++) {
    const z = rng.range(-0.4, 4.6), y = rng.range(-0.3, 0.28), h = rng.range(0.08, 0.26);
    both(mech, cbox(rng.range(0.05, 0.13), h, rng.range(0.12, 0.6), 0.015, rng.pick([DARK, STEEL, GRAPHITE, SHADE])).at(cx - 1.02, cy + 0.02 + y, z));
  }
  for (let i = 0; i < 18; i++) {
    const z = rng.range(5.2, 6.1), k = hull.corner(2, z)[0];
    both(mech, cbox(0.08, rng.range(0.05, 0.16), rng.range(0.1, 0.32), 0.012, rng.pick([DARK, STEEL, BRONZE])).at(k + 0.01, rng.range(-0.36, 0.04), z));
  }
  // Waistline equipment: a service strip recessed between two rails.
  for (const y of [0.03, -0.56]) both(mech, cbox(0.05, 0.03, 4.6, 0.01, STEEL).at(1.69, y, 0.4));
  for (let i = 0; i < 11; i++) both(mech, cbox(0.05, rng.range(0.14, 0.34), rng.range(0.18, 0.44), 0.014, rng.pick([DARK, SHADE, STEEL, DARK])).at(1.7, -0.27 + rng.range(-0.06, 0.06), -1.75 + i * 0.42));

  // Chin turret, landing lights, pitot probes.
  mech.add(lathe([[0.3, 0.12], [0.3, 0], [0.24, -0.1]], 20, GRAPHITE).at(0, -1.0, -7.05, -1.5708));
  mech.add(ball(0.2, STEEL).at(0, -1.2, -7.05));
  mech.add(lathe([[0, -0.03], [0.09, -0.03], [0.1, 0], [0.1, 0.08]], 16, (i) => (i < 1 ? BLACK : STEEL)).at(0, -1.21, -7.24));
  for (const x of [-0.13, 0.13]) mech.add(rod(v3(x, -1.17, -7.05), v3(x, -1.17, -7.21), 0.036, BLACK, 10));
  for (const s of [-1, 1]) {
    mech.add(cbox(0.4, 0.17, 0.24, 0.04, GRAPHITE).at(s * 0.7, -0.86, -7.75, 0.3));
    mech.add(cbox(0.3, 0.1, 0.02, 0.008, BLACK, [9, 8.2, 7, CH.gear]).at(s * 0.7, -0.89, -7.87, 0.3));
    mech.add(rod(v3(s * 0.62, -0.55, -8.45), v3(s * 0.66, -0.55, -9.25), 0.016, STEEL, 8, 0.007));
  }
  // Nose sensor window.
  mech.add(cbox(0.42, 0.13, 0.05, 0.02, BLACK).at(0, -0.53, -8.755));
  // Belly: keel box, lift thrusters, hatches, gear bays.
  mech.add(cbox(0.9, 0.2, 2.6, 0.07, DARK).at(0, -1.33, 0.4));
  for (let i = 0; i < 5; i++) mech.add(cbox(0.7, 0.05, 0.3, 0.02, i % 2 ? STEEL : GRAPHITE).at(0, -1.44, -0.55 + i * 0.47));
  const lift = lathe([[0.36, 0], [0.38, 0.06], [0.33, 0.09], [0.3, 0.02], [0.24, -0.05], [0, -0.05]], 24, (i) => (i < 3 ? STEEL : BLACK), (i) => (i > 3 ? [2.6, 1.5, 0.8, CH.gear] : NO_GLOW), 0.3).at(0, 0, 0, 1.5708);
  both(mech, new Soup().add(lift).at(cx, cy - 0.95, 0.4));
  both(mech, new Soup().add(lift).at(cx, cy - 0.95, 5.0 - 0.45));
  mech.add(new Soup().add(lift).at(0, -1.25, -2.6));
  mech.add(cbox(0.74, 0.02, 2.15, 0.006, BLACK).at(0, -1.262, -4.55, 0.02));
  both(mech, cbox(0.8, 0.02, 2.4, 0.006, BLACK).at(cx, cy - 0.952, 2.75));

  // Manoeuvring thruster blocks.
  for (const [x, y, z, r] of RCS_BLOCKS) both(mech, new Soup()
    .add(cbox(0.2, 0.26, 0.34, 0.05, GRAPHITE))
    .add(lathe([[0.035, 0], [0.06, 0.07], [0.05, 0.07], [0.02, 0.01], [0, 0.01]], 12, (i) => (i < 2 ? STEEL : BLACK)).at(0.1, 0, 0, 0, 1.5708))
    .add(lathe([[0.035, 0], [0.06, 0.07], [0.05, 0.07], [0.02, 0.01], [0, 0.01]], 12, (i) => (i < 2 ? STEEL : BLACK)).at(0, 0.13, 0, -1.5708))
    .add(lathe([[0.035, 0], [0.06, 0.07], [0.05, 0.07], [0.02, 0.01], [0, 0.01]], 12, (i) => (i < 2 ? STEEL : BLACK)).at(0, -0.13, 0, 1.5708))
    .at(x, y, z, 0, 0, r));

  // Lamp housings for the navigation lights.
  for (const l of NAV) mech.add(cbox(0.07, 0.05, 0.13, 0.015, BLACK, [l.c[0] * 5, l.c[1] * 5, l.c[2] * 5, CH.steady]).at(...l.p));

  buildCockpit(P);
  buildMarks(P);
  return P;
}
/** Small ball. */
const ball = (r: number, col: Rgb) => lathe(Array.from({ length: 9 }, (_, i) => [Math.sin((i / 8) * Math.PI) * r, -Math.cos((i / 8) * Math.PI) * r] as P2), 16, col);

/** x, y, z, roll of the port-side-mirrored thruster blocks. */
const RCS_BLOCKS: readonly (readonly [number, number, number, number])[] = [[1.02, -0.02, -6.75, -0.5], [4.3, 0.32, 4.4, 0.05]];
const NAV: { p: [number, number, number]; c: Rgb; kind: number; size: number }[] = [
  { p: [-7.34, -0.52, 4.15], c: [1, 0.05, 0.03], kind: 0, size: 0.9 },
  { p: [7.34, -0.52, 4.15], c: [0.05, 1, 0.25], kind: 0, size: 0.9 },
  { p: [-4.57, 2.6, 6.9], c: [1, 0.95, 0.88], kind: 1, size: 1.5 },
  { p: [4.57, 2.6, 6.9], c: [1, 0.95, 0.88], kind: 1, size: 1.5 },
  { p: [0, -1.46, 1.5], c: [1, 0.12, 0.05], kind: 2, size: 1.3 },
  { p: [0, 1.76, 0.3], c: [1, 0.12, 0.05], kind: 2, size: 1.2 },
];

function buildCockpit(P: Parts) {
  const { mech, screen } = P;
  const dim: Glow = [0.02, 0.019, 0.019, CH.cabin];
  const box = (sx: number, sy: number, sz: number, c: number, col: Rgb, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => mech.add(cbox(sx, sy, sz, c, col, dim).at(x, y, z, rx, ry, rz));
  // Tub.
  box(1.9, 0.05, 3.1, 0.01, GRAPHITE, 0, -0.6, -4.75);
  for (const s of [-1, 1]) {
    box(0.05, 0.95, 3.0, 0.01, DARK, s * 0.98, -0.14, -4.7);
    // Side consoles with a padded sill.
    box(0.34, 0.6, 1.7, 0.05, GRAPHITE, s * 0.78, -0.2, -4.35);
    box(0.13, 0.07, 2.5, 0.03, DARK, s * 0.96, 0.33, -4.75, -0.03);
    for (let i = 0; i < 5; i++) box(0.05, 0.02, 0.05, 0.008, i === 2 ? GOLD : STEEL, s * 0.86, 0.11, -4.95 + i * 0.14);
  }
  box(1.8, 2.0, 0.06, 0.02, DARK, 0, 0.35, -3.16);
  for (let i = 0; i < 6; i++) box(0.22, 0.5, 0.05, 0.02, i % 2 ? GRAPHITE : SHADE, -0.62 + i * 0.25, 1.05, -3.2);
  // Glareshield and instrument panel.
  box(1.5, 0.045, 0.5, 0.018, DARK, 0, 0.5, -5.72, 0.12);
  box(1.5, 0.06, 0.045, 0.02, BLACK, 0, 0.472, -5.47, 0.12);
  box(1.56, 0.7, 0.08, 0.03, GRAPHITE, 0, 0.12, -5.52, -0.4);
  box(0.34, 0.55, 0.3, 0.05, DARK, 0, -0.1, -5.3, -0.4);
  // Two screens in bezels, angled at the pilot.
  const face = (w: number, h: number, u: readonly [number, number, number, number], x: number, y: number, z: number, rx: number, ry: number) => {
    const s = new Soup(), q = [v3(-w / 2, h / 2, 0), v3(w / 2, h / 2, 0), v3(w / 2, -h / 2, 0), v3(-w / 2, -h / 2, 0)] as const;
    s.tri(q[0], q[3], q[1], WHITE, NO_GLOW, [0, 0, 0], [[u[0], u[1]], [u[0], u[3]], [u[2], u[1]]]);
    s.tri(q[3], q[2], q[1], WHITE, NO_GLOW, [0, 0, 0], [[u[0], u[3]], [u[2], u[3]], [u[2], u[1]]]);
    screen.add(s.at(x, y, z, rx, ry));
  };
  for (const s of [-1, 1]) {
    const x = s * 0.33, y = 0.335, z = -5.345, rx = -0.5, ry = -s * 0.16;
    box(0.5, 0.33, 0.035, 0.015, BLACK, x, y, z, rx, ry);
    face(0.455, 0.284, s < 0 ? [0, 0, 0.5, 0.625] : [0.5, 0, 1, 0.625], x + Math.sin(ry) * 0.022, y + 0.01, z + 0.019, rx, ry);
  }
  face(0.26, 0.09, [0.02, 0.63, 0.4, 0.99], 0, 0.125, -5.17, -0.4, 0);
  // Stick, throttle, seat.
  mech.add(rod(v3(0.62, 0.08, -4.72), v3(0.6, 0.27, -4.78), 0.02, DARK, 10));
  box(0.05, 0.13, 0.06, 0.02, GRAPHITE, 0.6, 0.31, -4.79, -0.2);
  box(0.07, 0.12, 0.05, 0.02, GRAPHITE, -0.64, 0.17, -4.7, 0.35);
  box(0.09, 0.03, 0.06, 0.012, GOLD, -0.64, 0.235, -4.68, 0.35);
  box(0.56, 0.16, 0.62, 0.06, GRAPHITE, 0, -0.12, -4.05);
  box(0.54, 0.95, 0.15, 0.06, GRAPHITE, 0, 0.36, -3.62, 0.14);
  box(0.3, 0.22, 0.12, 0.05, BRONZE, 0, 0.93, -3.5, 0.14);
  for (const s of [-1, 1]) box(0.1, 0.8, 0.2, 0.04, DARK, s * 0.27, 0.36, -3.66, 0.14);
}

function buildMarks(P: Parts) {
  const { decal } = P;
  /** Lays a cell of the marking sheet on flat `k` of a loft, following its curve. */
  const lay = (l: Loft, k: number, side: number, z0: number, z1: number, t0: number, t1: number, m: readonly number[], col: Rgb) => {
    const n = 6, U = (f: number) => (m[0]! + m[2]! * f) / 1024, top = m[1]! / 1024, low = (m[1]! + m[3]!) / 1024, w: P3 = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const f0 = i / n, f1 = (i + 1) / n, za = lerp(z0, z1, f0), zb = lerp(z0, z1, f1);
      const a = l.on(k, side, za, t0, 0.007), b = l.on(k, side, zb, t0, 0.007), c = l.on(k, side, zb, t1, 0.007), d = l.on(k, side, za, t1, 0.007);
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
  };
  /** On the broad face of a fin, between two stations and two chord lines. */
  const flat = (at: (t: number, c: number, lift: number) => V, t0: number, t1: number, c0: number, c1: number, m: readonly number[], col: Rgb) => {
    for (const s of [-1, 1]) for (const f of [-1, 1]) {
      const p = [at(t1, c0, f), at(t1, c1, f), at(t0, c1, f), at(t0, c0, f)].map((q) => v3(q.x * s, q.y, q.z));
      const u = (k: number): P2 => [(m[0]! + (s * f < 0 ? 1 - k : k) * m[2]!) / 1024, 0], vt = m[1]! / 1024, vb = (m[1]! + m[3]!) / 1024;
      const T = [[u(0)[0], vt], [u(1)[0], vt], [u(1)[0], vb], [u(0)[0], vb]] as P2[], turn = s * f > 0;
      for (const [a, b, c] of [[0, 3, 1], [3, 2, 1]] as const) {
        if (turn) decal.tri(p[a]!, p[b]!, p[c]!, col, NO_GLOW, [0, 0, 0], [T[a]!, T[b]!, T[c]!]);
        else decal.tri(p[a]!, p[c]!, p[b]!, col, NO_GLOW, [0, 0, 0], [T[a]!, T[c]!, T[b]!]);
      }
    }
  };
  flat((t, c, f) => {
    const a = FIN[0], b = FIN[1], d = b.at.clone().sub(a.at).normalize();
    return a.at.clone().lerp(b.at, t).setZ(lerp(lerp(a.z0, b.z0, t), lerp(a.z1, b.z1, t), c)).addScaledVector(v3(-d.y, d.x, 0), f * (lerp(a.t, b.t, t) + 0.012));
  }, 0.24, 0.66, 0.2, 0.66, MARK.spiral, GRAPHITE);
  const ink: Rgb = [0.05, 0.05, 0.056], pale: Rgb = [0.62, 0.6, 0.56];
  const port = new Loft(nacelle.secs, { ...nacelle.o, centre: [-NAC[0], NAC[1]] });
  for (const s of [-1, 1]) {
    lay(hull, 2, s, -6.85, -4.75, 0.14, 0.82, MARK.name, pale);
    lay(cab, 1, s, -2.45, -0.75, 0.62, 0.9, MARK.tick, ink);
    lay(cab, 1, s, -3.1, -2.5, 0.3, 0.42, MARK.rescue, ink);
    const n = s > 0 ? nacelle : port;
    lay(n, 1, s, -0.4, 1.3, 0.12, 0.9, MARK.number, ink);
    lay(n, 2, s, -1.6, -0.75, 0.3, 0.6, MARK.small, ink);
    lay(n, 3, s, 5.1, 6.0, 0.25, 0.4, MARK.hazard, ink);
  }
}

/** One leg, hanging from its hinge at the origin. */
function buildLeg(len: number, main: boolean): Soup {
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
const SILL = -0.95, STAIR = 1.86, STAIR_DOWN = Math.asin((FEET + SILL - 0.03) / STAIR), STAIR_UP = -Math.PI / 2 - 0.0915;
/** The port hatch: a door that is also the way down. Hinge at the origin, running toward -X. */
function buildStair(): { paint: Soup; mech: Soup } {
  const paint = cbox(STAIR, 0.05, 0.94, 0.018, WHITE).at(-STAIR / 2, -0.035, 0), mech = new Soup();
  for (let i = 0; i < 6; i++) mech.add(cbox(0.22, 0.03, 0.78, 0.01, i === 5 ? GOLD : DARK).at(-0.25 - i * 0.28, 0.075, 0, 0, 0, -STAIR_DOWN));
  for (const z of [-0.43, 0.43]) {
    mech.add(cbox(STAIR - 0.05, 0.12, 0.04, 0.012, GRAPHITE).at(-STAIR / 2, 0.04, z));
    mech.add(cbox(1.5, 0.012, 0.012, 0.003, BLACK, [1.6, 1.25, 0.85, CH.gear]).at(-STAIR / 2, 0.104, z * 0.98));
  }
  return { paint, mech };
}

// ---------------------------------------------------------------- effects

/** Hides effects behind solid things: metres to the scene along the camera axis at this pixel. */
const SCENE_Z = /* glsl */ `
uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;
float sceneZ(vec2 uv) { return exp2(texture2D(uDepth, uv).r * uLogFar) - 1.0; }
`;
const fxMat = (o: THREE.ShaderMaterialParameters, depth: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, ...o, uniforms: { ...depth, ...o.uniforms } });

const PLUME_VERT = /* glsl */ `
varying vec3 vP, vE, vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position; vW = w.xyz - cameraPosition;
  vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** Glowing gas marched through a box behind each nozzle, so it holds up from every side. */
const PLUME_FRAG = /* glsl */ `
varying vec3 vP, vE, vW;
uniform vec3 uBox; uniform float uPow, uBoost, uPulse, uTime, uGain, uR0;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  vec3 rd = normalize(vP - vE);
  vec3 inv = 1.0 / (rd + vec3(1e-6)), a = (vec3(-uBox.x, -uBox.y, 0.0) - vE) * inv, b = (vec3(uBox.x, uBox.y, uBox.z) - vE) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(hi.x, min(hi.y, hi.z));
  float ca = max(-(viewMatrix * vec4(normalize(vW), 0.0)).z, 1e-3);
  t1 = min(t1, sceneZ(gl_FragCoord.xy / uRes) / ca);
  if (t1 <= t0) discard;
  const int N = 22;
  float dt = (t1 - t0) / float(N), t = t0 + dt * ign(gl_FragCoord.xy + fract(uTime * 13.0) * 61.0);
  float len = mix(1.6, uBox.z * 0.62, uPow * 0.55 + uBoost * 0.45);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = vE + rd * t;
    float z = p.z, r = length(p.xy), q = z / len;
    if (uPulse > 0.5) {
      // Long-range drive: a tight blue-white filament inside a slowly turning sheath.
      float th = atan(p.y, p.x);
      float w = uR0 * (0.16 + 0.05 * sin(z * 1.7 - uTime * 21.0)) ;
      float core = exp(-r * r / (w * w)) * exp(-q * 1.5) * 2.4;
      float rr = uR0 * (0.95 + 0.10 * z * exp(-q)), sh = exp(-pow((r - rr) / 0.24, 2.0)) * exp(-q * 4.2) * (0.45 + 0.55 * pow(0.5 + 0.5 * sin(th * 5.0 + z * 2.6 - uTime * 16.0), 2.0));
      sum += (vec3(0.62, 0.78, 1.0) * core * 3.4 + vec3(0.22, 0.38, 1.0) * sh * 0.75) * smoothstep(0.0, 0.15, z);
    } else {
      float n = vnoise(vec3(p.xy * 5.0, z * 1.6 - uTime * 26.0));
      float R = uR0 * (0.80 + 0.10 * z) * (0.94 + 0.12 * n);
      float x = r / R;
      float shock = 0.5 + 0.5 * cos(z * 5.4 / uR0 * 0.5);
      shock = pow(shock, 3.0) * exp(-z * 0.42);
      float body = exp(-x * x * 2.6) * exp(-q * 3.0);
      float core = exp(-x * x * (9.0 + 14.0 * (1.0 - shock))) * (0.35 + 1.9 * shock) * exp(-q * 3.6);
      float rim = exp(-pow((x - 0.88) * 5.0, 2.0)) * exp(-q * 4.6) * 0.45;
      sum += vec3(0.20, 0.38, 1.0) * (body * 1.5 + rim * 1.3) + mix(vec3(0.60, 0.74, 1.0), vec3(1.0, 0.9, 0.78), shock) * core * 3.0;
    }
  }
  gl_FragColor = vec4(sum * dt * uPow * uGain, 1.0);
}`;

const SPRITE_VERT = /* glsl */ `
attribute vec3 aAt; attribute vec3 aTint; attribute vec4 aInfo; // size, kind, phase, unused
varying vec2 vQ; varying vec3 vC;
uniform float uTime, uGain;
${SCENE_Z}
void main() {
  vec4 v = viewMatrix * modelMatrix * vec4(aAt, 1.0);
  vec4 c = projectionMatrix * v;
  // Seen or hidden as a whole, judged by five taps around the lamp.
  vec2 uv = c.xy / c.w * 0.5 + 0.5; float seen = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * 0.05 * projectionMatrix[1][1] / max(-v.z, 0.1);
    seen += step(-v.z - 0.12, sceneZ(uv + o)) * 0.2;
  }
  float t = uTime, on = 1.0;
  if (aInfo.y > 1.5) on = pow(max(0.0, sin(t * 3.1 + aInfo.z)), 12.0);
  else if (aInfo.y > 0.5) { float f = fract(t * 0.72); on = 0.16 + 1.5 * (step(f, 0.045) + step(abs(f - 0.14), 0.0225)); }
  vC = aTint * on * seen * uGain * (v.z < -0.3 ? 1.0 : 0.0);
  vQ = position.xy;
  // Glare holds a little size at range, like a real lamp.
  float s = aInfo.x * (0.35 + 0.012 * -v.z);
  v.xy += position.xy * s;
  gl_Position = projectionMatrix * v;
}`;
const SPRITE_FRAG = /* glsl */ `
varying vec2 vQ; varying vec3 vC;
void main() { float d = length(vQ); if (d > 1.0) discard; float e = 1.0 - d; gl_FragColor = vec4((vC * (exp(-d * d * 90.0) * 6.0 + exp(-d * 7.0) * 0.55) + dot(vC, vec3(0.4)) * exp(-d * d * 260.0) * 6.0) * e, 1.0); }`;

const JETS = 12;
const PUFF_VERT = /* glsl */ `
attribute vec3 aAt, aDir; attribute float aJet;
uniform float uJet[${JETS}];
varying vec2 vQ; varying float vA; varying float vZ;
void main() {
  vec3 at = (modelMatrix * vec4(aAt, 1.0)).xyz, d = normalize(mat3(modelMatrix) * aDir);
  float len = 1.5;
  vec3 p = at + d * len * (position.y * 0.5 + 0.5);
  vec3 side = normalize(cross(d, normalize(cameraPosition - at)));
  p += side * position.x * mix(0.05, 0.42, position.y * 0.5 + 0.5);
  vQ = position.xy; vA = uJet[int(aJet + 0.5)];
  vec4 v = viewMatrix * vec4(p, 1.0); vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const PUFF_FRAG = /* glsl */ `
varying vec2 vQ; varying float vA; varying float vZ; uniform float uTime, uGain;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  if (vA < 0.01) discard;
  float f = vQ.y * 0.5 + 0.5;
  float a = exp(-vQ.x * vQ.x * 4.0) * pow(1.0 - f, 1.8) * smoothstep(0.0, 0.04, f);
  a *= 0.6 + 0.8 * vnoise(vec3(vQ.x * 3.0, f * 7.0 - uTime * 24.0, uTime));
  a *= smoothstep(-0.05, 0.12, sceneZ(gl_FragCoord.xy / uRes) - vZ);
  gl_FragColor = vec4(vec3(0.8, 0.88, 1.0) * a * vA * 7.0 * uGain, 1.0);
}`;

const HEAT_VERT = /* glsl */ `
varying vec3 vP, vN, vV; varying float vZ;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position; vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz;
  vec4 v = viewMatrix * w; vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const HEAT_FRAG = /* glsl */ `
varying vec3 vP, vN, vV; varying float vZ; uniform float uHeat, uTime, uGain, uLen;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  float s = (vP.z + 9.9) / uLen;
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float th = atan(vP.y * 1.6, vP.x);
  vec2 ring = vec2(cos(th), sin(th));
  float n = vnoise(vec3(ring * 5.0, vP.z * 0.35 - uTime * 14.0)) * 0.65 + vnoise(vec3(ring * 14.0, vP.z * 0.8 - uTime * 30.0)) * 0.35;
  // Brightest just inside the rim, gone at it: gas has no outline.
  float soft = smoothstep(0.0, 0.62, 1.0 - f);
  float a = (f * 0.95 + 0.07) * soft;
  a *= mix(0.9, smoothstep(0.25, 0.8, n) * 1.7, smoothstep(0.0, 0.22, s));
  a *= exp(-s * 2.0) * smoothstep(1.0, 0.5, s);
  float cap = exp(-s * 16.0) * soft;
  vec3 c = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.72, 0.42), clamp(cap * 1.4 + uHeat * 0.35 * n, 0.0, 1.0));
  a *= smoothstep(-0.02, 0.5, sceneZ(gl_FragCoord.xy / uRes) - vZ);
  // Seen from the cabin it washes past without blinding.
  a *= smoothstep(0.3, 5.0, length(vV)) * 0.8 + 0.2;
  gl_FragColor = vec4(c * (a * 9.0 + cap * 1.3) * uHeat * uHeat * uGain, 1.0);
}`;

const DUST_N = 72;
const DUST_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uDust, uGround;
varying vec2 vQ; varying float vA, vZ, vS; varying vec3 vL;
${LIT_PARS}
void main() {
  float life = fract(uTime * (0.28 + 0.16 * aSeed.y) + aSeed.x), th = aSeed.z * 6.2832 + aSeed.w * 0.4;
  float r = 1.2 + 13.0 * pow(life, 0.62) * (0.55 + 0.6 * aSeed.w);
  vec3 p = vec3(cos(th) * r, uGround + 0.25 + (0.5 + 2.6 * aSeed.y) * life * life, sin(th) * r);
  vec4 v = viewMatrix * modelMatrix * vec4(p, 1.0);
  float size = mix(0.7, 4.2, life);
  float a = aSeed.x * 40.0 + life * (aSeed.y - 0.5) * 2.0;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  vQ = position.xy; vS = aSeed.x * 37.0;
  vA = uDust * smoothstep(0.0, 0.08, life) * pow(1.0 - life, 1.5);
  vec3 up = normalize(v.xyz - uPC);
  vL = sunAt(v.xyz) * (0.35 + 0.65 * max(dot(up, uSunV), 0.0)) * 0.3183 + skyAt(v.xyz, up) * 0.3183;
  v.xy += q * size; vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const DUST_FRAG = /* glsl */ `
varying vec2 vQ; varying float vA, vZ, vS; varying vec3 vL; uniform vec3 uCol;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  float d = dot(vQ, vQ); if (d > 1.0 || vA < 0.002) discard;
  float n = vfbm(vec3(vQ * 2.4 + vS, vS), 3);
  float a = (1.0 - d) * smoothstep(0.2, 0.6, n) * vA * 0.95;
  a *= smoothstep(0.0, 1.4, sceneZ(gl_FragCoord.xy / uRes) - vZ) * smoothstep(0.4, 4.0, vZ);
  gl_FragColor = vec4(uCol * vL * (0.8 + 0.5 * n), a);
}`;

/** One quad per entry, with named per-quad attributes. */
function quads(n: number, attrs: Record<string, { size: number; at: (i: number) => readonly number[] }>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    pos.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  for (const [k, a] of Object.entries(attrs)) {
    const d: number[] = [];
    for (let i = 0; i < n; i++) for (let v = 0; v < 4; v++) d.push(...a.at(i));
    g.setAttribute(k, new THREE.Float32BufferAttribute(d, a.size));
  }
  return g;
}

/** Where each small thruster sits and which way it blows. */
const JET_LIST: { p: V; d: V }[] = RCS_BLOCKS.flatMap(([x, y, z, r]) =>
  [-1, 1].flatMap((s) => [[1, 0], [0, 1], [0, -1]].map(([a, b]) => {
    const c = Math.cos(r), n = Math.sin(r), dx = a! * c - b! * n, dy = a! * n + b! * c;
    return { p: v3(s * (x + dx * 0.18), y + dy * 0.18, z), d: v3(s * dx, dy, 0) };
  })));

export class Ship {
  /** Solid parts. The game sets position (camera-relative) and quaternion. */
  readonly group = new THREE.Group();
  /** Plumes, puffs, lights, dust. Follows `group`. */
  readonly fx = new THREE.Group();
  readonly clearance = FEET;
  readonly eye = v3(0, 0.95, -4.1);
  readonly ramp = v3(-3.8, -FEET, DOOR_Z);
  readonly lampPos = v3(0, -0.95, -8);
  gear = 1;
  throttle = 0;
  boost = 0;
  pulse = 0;
  cockpit = false;
  heat = 0;
  dust = 0;

  private lv = { value: [1, 0, 0, 1, 1] };
  /** A breath of light on the dark side, so the hull never becomes a hole in the sky. */
  private fill = { value: 0.1 };
  private legs: THREE.Mesh[] = [];
  private doors: THREE.Mesh[] = [];
  private stair = new THREE.Group();
  private glass: THREE.Mesh;
  private screenMat: THREE.MeshStandardMaterial;
  private time = { value: 0 };
  private gain = { value: 1 };
  private jet = { value: new Array<number>(JETS).fill(0) };
  private plumes: THREE.Mesh[] = [];
  private plumeU = { uPow: { value: 0 }, uBoost: { value: 0 } };
  private pulseU = { uPow: { value: 0 }, uBoost: { value: 0 } };
  private pulseMesh!: THREE.Mesh;
  private puffs!: THREE.Mesh;
  private lights!: THREE.Mesh;
  private heatMesh!: THREE.Mesh;
  private heatU = { value: 0 };
  private dustMesh!: THREE.Mesh;
  private dustU = { uDust: { value: 0 }, uGround: { value: -FEET }, uCol: { value: new THREE.Color(0.4, 0.33, 0.26) } };
  private lastQ: THREE.Quaternion | null = null;
  private spin = v3(0, 0, 0);
  private turning = v3(0, 0, 0);
  private spool = 0;
  private tq = new THREE.Quaternion();
  private tv = v3(0, 0, 0);

  constructor(private world: World) {
    const S = world.quality === 'low' ? 1024 : 2048;
    const P = buildBody();
    const pars = {
      vertPars: 'attribute float aWear; attribute vec4 aGlow; varying float vWear; varying vec3 vGlow; uniform float uLv[5];',
      vertBegin: 'vWear = aWear; vGlow = aGlow.rgb * uLv[int(aGlow.a + 0.5)];',
      fragPars: 'varying float vWear; varying vec3 vGlow; uniform float uFill;',
      emissive: 'totalEmissiveRadiance += vGlow + diffuseColor.rgb * uFill * (0.7 + 0.3 * normal.y);',
      uniforms: { uLv: this.lv, uFill: this.fill },
    };
    const solid = (sh: Sheet, key: string, bare: string, from: number) => {
      const m = new THREE.MeshStandardMaterial({ ...sh, vertexColors: true, roughness: 1, metalness: 1 });
      return patchLit(m, world.self, {
        ...pars, key,
        // Paint rubs through to primer, then metal, along the edges that get touched.
        rough: `float wearAt = vWear + (texelRoughness.r - 0.5) * 2.1;
          float primer = smoothstep(${from.toFixed(2)}, ${(from + 0.07).toFixed(2)}, wearAt), bare = smoothstep(${(from + 0.12).toFixed(2)}, ${(from + 0.2).toFixed(2)}, wearAt);
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.05), primer * 0.7), ${bare}, bare);
          roughnessFactor = mix(roughnessFactor, 0.36, bare);`,
        normal: 'metalnessFactor = mix(metalnessFactor, 0.6, bare);',
      });
    };
    const paint = solid(sheet(S, 5, 3101, false, world.tex.detail), 'ship-paint', 'vec3(0.34, 0.335, 0.325)', 1.07);
    const mech = solid(sheet(1024, 2, 3102, true, world.tex.detail), 'ship-mech', 'vec3(0.3, 0.29, 0.27)', 1.1);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.group) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    mesh(P.paint.build(5), paint).name = 'hull';
    mesh(P.mech.build(2), mech).name = 'mech';

    const decal = patchLit(new THREE.MeshStandardMaterial({ map: markings(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0.05 }), world.self, { key: 'ship-decal' });
    const dm = mesh(P.decal.build(1), decal);
    dm.castShadow = false;
    dm.renderOrder = 1;

    // Tinted canopy: near-opaque smoke from outside, with whatever light the sky gives at a glancing angle.
    this.glass = mesh(P.glass.build(5), patchLit(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.06, metalness: 0, transparent: true, opacity: 1 }), world.self, {
      key: 'ship-glass',
      normal: `float fres = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
        diffuseColor.a = mix(0.62, 0.97, fres); diffuseColor.rgb = mix(vec3(0.012, 0.010, 0.008), vec3(0.06, 0.05, 0.035), fres);`,
      emissive: 'totalEmissiveRadiance += vec3(1.0, 0.86, 0.66) * skyAt(-vViewPosition, reflect(-normalize(vViewPosition), normal)) * (0.03 + 0.6 * fres);',
    }));
    this.glass.castShadow = false;
    this.glass.renderOrder = 2;

    const art = screens();
    this.screenMat = patchLit(new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.25, metalness: 0, emissive: 0xffffff, emissiveMap: art }), world.self, { key: 'ship-screen' });
    mesh(P.screen.build(1), this.screenMat).castShadow = false;

    // Undercarriage.
    const ln = buildLeg(LEGS[0].y + FEET, false).build(2), lm = buildLeg(LEGS[1].y + FEET, true).build(2);
    LEGS.forEach((l, i) => {
      const leg = mesh(i ? lm : ln, mech);
      leg.position.set(l.x, l.y, l.z);
      this.legs.push(leg);
      const w = i ? 0.78 : 0.72, len = i ? 2.36 : 2.12, s = i === 1 ? 1 : -1;
      const d = mesh(new Soup().add(cbox(w, 0.035, len, 0.014, GRAPHITE).at((-s * w) / 2, 0, 0)).build(5), paint);
      d.position.set(l.x + (s * w) / 2, i ? NAC[1] - 0.985 : -1.29, i ? 2.75 : -4.55);
      d.userData.s = s;
      this.doors.push(d);
    });
    const st = buildStair();
    mesh(st.paint.build(5), paint, this.stair);
    mesh(st.mech.build(2), mech, this.stair);
    this.stair.position.set(-1.96, SILL, DOOR_Z);
    this.group.add(this.stair);

    this.buildFx();
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  private buildFx() {
    const w = this.world, depth = w.pipe.depthUniforms;
    const plume = (box: P3, r0: number, u: { uPow: THREE.IUniform; uBoost: THREE.IUniform }, pulse: number) => {
      const g = new THREE.BoxGeometry(box[0] * 2, box[1] * 2, box[2]);
      g.translate(0, 0, box[2] / 2);
      return new THREE.Mesh(g, fxMat({
        vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG, side: THREE.BackSide,
        uniforms: { ...u, uBox: { value: v3(...box) }, uPulse: { value: pulse }, uTime: this.time, uGain: this.gain, uR0: { value: r0 } },
      }, depth));
    };
    const main = plume([1.5, 1.5, 12], 0.56, this.plumeU, 0);
    for (const s of [-1, 1]) {
      const m = s < 0 ? main : new THREE.Mesh(main.geometry, main.material);
      m.position.set(s * NAC[0], NAC[1], 7.75);
      this.plumes.push(m);
    }
    this.pulseMesh = plume([1.5, 1.5, 26], 0.5, this.pulseU, 1);
    this.pulseMesh.position.set(0, -0.21, 6.5);

    this.lights = new THREE.Mesh(quads(NAV.length, {
      aAt: { size: 3, at: (i) => NAV[i]!.p.map((v, k) => (k === 1 ? v + (NAV[i]!.p[1] < -1 ? -0.05 : 0.04) : v)) },
      aTint: { size: 3, at: (i) => NAV[i]!.c },
      aInfo: { size: 4, at: (i) => [NAV[i]!.size, NAV[i]!.kind, i * 1.7, 0] },
    }), fxMat({ vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: { uTime: this.time, uGain: this.gain } }, depth));

    this.puffs = new THREE.Mesh(quads(JET_LIST.length, {
      aAt: { size: 3, at: (i) => JET_LIST[i]!.p.toArray() },
      aDir: { size: 3, at: (i) => JET_LIST[i]!.d.toArray() },
      aJet: { size: 1, at: (i) => [i] },
    }), fxMat({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, side: THREE.DoubleSide, uniforms: { uJet: this.jet, uTime: this.time, uGain: this.gain } }, depth));

    // Shock layer: a blunt shell standing off the nose and trailing past the tail.
    const len = 21, prof = Array.from({ length: 30 }, (_, i) => {
      const s = (i / 29) ** 1.7;
      return new THREE.Vector2(0.02 + 4.9 * Math.pow(s, 0.52), s * len);
    });
    const hg = new THREE.LatheGeometry(prof, 48);
    hg.rotateX(Math.PI / 2);
    hg.scale(1, 0.62, 1);
    hg.translate(0, -0.2, -9.9);
    hg.computeVertexNormals();
    this.heatMesh = new THREE.Mesh(hg, fxMat({ vertexShader: HEAT_VERT, fragmentShader: HEAT_FRAG, side: THREE.DoubleSide, uniforms: { uHeat: this.heatU, uTime: this.time, uGain: this.gain, uLen: { value: len } } }, depth));

    const rng = new Rng(5), seeds = Array.from({ length: DUST_N }, () => [rng.next(), rng.next(), rng.next(), rng.next()]);
    this.dustMesh = new THREE.Mesh(quads(DUST_N, { aSeed: { size: 4, at: (i) => seeds[i]! } }), fxMat({
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, blending: THREE.NormalBlending,
      uniforms: { ...w.lit, ...this.dustU, uTime: this.time },
    }, depth));
    this.dustMesh.renderOrder = -1;
    for (const m of [...this.plumes, this.pulseMesh, this.lights, this.puffs, this.heatMesh, this.dustMesh]) {
      m.frustumCulled = false;
      this.fx.add(m);
    }
  }

  update(dt: number, time: number): void {
    const g = this.group, w = this.world;
    this.fx.position.copy(g.position);
    this.fx.quaternion.copy(g.quaternion);
    this.fx.visible = g.visible;
    this.time.value = time % 1000;
    // Lamps and flames keep their look while the eye adapts.
    const eye = clamp(0.36 / Math.max(w.pipe.exposure, 0.05), 0.25, 1.4);
    this.gain.value = eye;
    this.spool += (this.throttle - this.spool) * damp(5, dt);

    const flick = 1 + 0.05 * Math.sin(time * 61) * Math.sin(time * 37);
    const lv = this.lv.value;
    this.fill.value = 0.11 * eye;
    lv[CH.steady] = eye;
    lv[CH.engine] = (0.05 + this.spool * 0.85 + this.boost * 0.7) * flick * eye * 1.5;
    lv[CH.pulse] = (0.04 + this.pulse * 1.6) * eye;
    lv[CH.gear] = smoothstep(0.3, 1, this.gear) * eye;
    lv[CH.cabin] = eye;
    this.screenMat.emissiveIntensity = 0.75 * eye * (1 + 0.015 * Math.sin(time * 47));
    this.glass.visible = !this.cockpit;

    // Doors lead, legs follow; the hatch comes down last.
    const door = smoothstep(0, 0.35, this.gear), leg = smoothstep(0.2, 0.9, this.gear), hatch = smoothstep(0.55, 1, this.gear);
    this.legs.forEach((m) => {
      m.rotation.x = -(1 - leg) * 1.545;
      m.visible = this.gear > 0.02;
    });
    this.doors.forEach((m) => (m.rotation.z = (m.userData.s as number) * -1.66 * door));
    this.stair.rotation.z = lerp(STAIR_UP, STAIR_DOWN, hatch);

    const air = this.spool > 0.01 || this.boost > 0.01;
    for (const m of this.plumes) m.visible = air;
    this.plumeU.uPow.value = saturate(this.spool * (0.85 + 0.15 * flick) + this.boost * 0.35);
    this.plumeU.uBoost.value = this.boost;
    this.pulseMesh.visible = this.pulse > 0.01;
    this.pulseU.uPow.value = this.pulse;
    this.pulseU.uBoost.value = this.pulse;
    this.lights.visible = !this.cockpit;
    this.heatMesh.visible = this.heat > 0.01;
    this.heatU.value = this.heat;
    this.jets(dt);
    this.kickDust();
  }

  /** Thruster puffs follow the ship's own turning, whoever is steering. */
  private jets(dt: number) {
    const q = this.group.quaternion, u = this.jet.value;
    this.lastQ ??= q.clone();
    if (dt > 1e-4) {
      this.tq.copy(this.lastQ).invert().multiply(q);
      if (this.tq.w < 0) this.tq.set(-this.tq.x, -this.tq.y, -this.tq.z, -this.tq.w);
      const spin = this.tv.set(this.tq.x, this.tq.y, this.tq.z).multiplyScalar(2 / dt).clampLength(0, 4);
      const push = spin.clone().sub(this.spin).divideScalar(dt).clampLength(0, 12);
      this.spin.copy(spin);
      this.turning.lerp(push, damp(9, dt));
    }
    this.lastQ.copy(q);
    let any = false;
    JET_LIST.forEach((j, i) => {
      const torque = this.tv.copy(j.d).cross(j.p).dot(this.turning);
      const want = smoothstep(1.2, 9, torque);
      u[i] = Math.max(want, u[i]! * Math.exp(-dt * 7));
      if (u[i]! > 0.01) any = true;
    });
    this.puffs.visible = any;
  }

  private kickDust() {
    const w = this.world, n = w.nearest, on = this.dust > 0.01 && !!n && !n.giant;
    this.dustMesh.visible = on;
    if (!on) return;
    const at = this.tv.copy(this.group.position).add(w.camPos), up = at.clone().sub(n.pos), r = up.length();
    const h = r - n.def.radius - Math.max(n.groundHeight(at), n.def.ocean ? 0 : -1e9);
    up.divideScalar(r);
    // Rings spread over the ground itself, however the ship is tilted.
    this.dustMesh.quaternion.copy(this.group.quaternion).invert().multiply(this.tq.setFromUnitVectors(v3(0, 1, 0), up));
    this.dustU.uGround.value = -h;
    this.dustU.uDust.value = this.dust * (1 - smoothstep(25, 60, h));
    const p = n.def.palette, wet = n.def.ocean && n.groundHeight(at) < 0;
    if (wet) this.dustU.uCol.value.setRGB(0.75, 0.8, 0.85);
    else this.dustU.uCol.value.setRGB(...p.sand).lerp(new THREE.Color(...p.rock), 0.35).lerp(new THREE.Color(0.8, 0.76, 0.7), 0.35);
  }
}
