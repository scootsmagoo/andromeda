import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { HullStyle } from '../universe/civ';

/** What a bit of a police machine is made of. `Livery` is painted by the shader from where it is on the car; the rest by its own colour. */
export const Bit = { Livery: 0, Glass: 1, Dark: 2, Head: 3, Tail: 4, BeaconA: 5, BeaconB: 6, Under: 7, Metal: 8, Paint: 9, Lens: 10, Fan: 11 } as const;
export const STYLES: readonly HullStyle[] = ['brass', 'clean', 'patched', 'crystal', 'organic', 'iron'];
/** The two colours each lot of police flash, brightest channel 1. */
export const FLASH: Record<HullStyle, readonly [Rgb, Rgb]> = { brass: [[1, 0.42, 0.06], [1, 0.05, 0.03]], clean: [[0.07, 0.2, 1], [1, 0.05, 0.05]], patched: [[1, 0.3, 0.03], [0.95, 0.85, 0.7]], crystal: [[0.55, 0.14, 1], [0.12, 0.75, 1]], organic: [[0.35, 1, 0.08], [0.06, 0.4, 1]], iron: [[1, 0.03, 0.02], [1, 0.85, 0.75]] };
export type ShapeKind = 'car' | 'drone' | 'ship' | 'barrier' | 'spikes';

type P = readonly [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Along; sill, belt, shoulder and roof edge as half width and height; middle of the roof. */
type Station = readonly [number, number, number, number, number, number, number, number, number, number];

/** Pressed steel: triangles with a normal, a colour and a material each. Nose toward +z, metres, the foot at y 0. */
export class Press {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private b: number[] = []; private i: number[] = [];
  private col: Rgb = [0.5, 0.5, 0.5]; private bit = 0;
  /** -1 or 1 while a door is being made, and where its hinge is. */
  door = 0; hinge = 0;
  use(bit: number, col: Rgb = [0.03, 0.031, 0.034]) { this.bit = bit; this.col = col; return this; }
  v(a: P, n: P) { this.p.push(...a); this.n.push(...n); this.c.push(...this.col); this.b.push(this.bit, this.door, this.hinge); return this.p.length / 3 - 1; }
  quad(a: P, b: P, c: P, d: P, N?: readonly [P, P, P, P]) {
    const f = unit(cross(sub(c, a), sub(d, b))), k = [a, b, c, d].map((q, i) => this.v(q, N?.[i] ?? f));
    this.i.push(k[0]!, k[1]!, k[2]!, k[0]!, k[2]!, k[3]!);
  }
  /** A box by its middle and full size, narrower at the top or the nose if asked, turned about its own middle: yaw, then tilt nose up. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { top?: number; nose?: number; yaw?: number; tilt?: number } = {}) {
    const { top = 1, nose = 1, yaw = 0, tilt = 0 } = o, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    const q = (i: number, j: number, k: number): P => { const s = (j > 0 ? top : 1) * (k > 0 ? nose : 1), X = (i * w * s) / 2, Y0 = (j * h) / 2, Z0 = (k * d * (j > 0 ? top : 1)) / 2, Y = Y0 * ct + Z0 * st, Z = Z0 * ct - Y0 * st; return [x + X * cy + Z * sy, y + Y, z - X * sy + Z * cy]; };
    this.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1)); this.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1)); this.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1));
    this.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1)); this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1)); this.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1));
    return this;
  }
  /** Turned on a lathe: radius and height in turn, bottom up. `axis` y, or z for things that point forward. */
  turned(x: number, y: number, z: number, prof: readonly (readonly [number, number])[], n = 12, o: { axis?: 'y' | 'z' | 'x'; sx?: number; sz?: number; flat?: boolean; a0?: number; /** Leave a list that runs downward as it is: something seen from below. */ down?: boolean } = {}) {
    const { axis = 'y', sx = 1, sz = 1, flat = false, a0 = 0 } = o;
    if (!o.down && prof[prof.length - 1]![1] < prof[0]![1]) prof = [...prof].reverse();
    const to = (r: number, a: number, h: number): P => { const u = Math.cos(a) * r * sx, w = Math.sin(a) * r * sz; return axis === 'y' ? [x + u, y + h, z + w] : axis === 'z' ? [x + u, y + w, z - h] : [x - h, y + u, z + w]; };
    const nor = (dr: number, dh: number, a: number): P => { const e = to(1, a, 0), c = to(0, a, 0), r = unit(sub(e, c)), l = Math.hypot(dr, dh) || 1, up = unit(sub(to(0, 0, 1), c)); return unit([r[0] * dh / l - up[0] * dr / l, r[1] * dh / l - up[1] * dr / l, r[2] * dh / l - up[2] * dr / l]); };
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, h0] = prof[j]!, [r1, h1] = prof[j + 1]!, dr = r1 - r0, dh = h1 - h0;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.28319, b = a0 + ((i + 1) / n) * 6.28319, m = (a + b) / 2, na = nor(dr, dh, flat ? m : a), nb = nor(dr, dh, flat ? m : b);
        this.quad(to(r0, b, h0), to(r0, a, h0), to(r1, a, h1), to(r1, b, h1), [nb, na, na, nb]);
      }
    }
    return this;
  }
  rod(a: P, b: P, r: number, n = 6) {
    const d = unit(sub(b, a)), e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e);
    for (let i = 0; i < n; i++) { const at = (k: number): P => { const t = (k / n) * 6.28319, c = Math.cos(t), s = Math.sin(t); return [e[0] * c + f[0] * s, e[1] * c + f[1] * s, e[2] * c + f[2] * s]; }, p = at(i), q = at(i + 1), o = (c: P, m: P): P => [c[0] + m[0] * r, c[1] + m[1] * r, c[2] + m[2] * r]; this.quad(o(a, p), o(a, q), o(b, q), o(b, p), [p, q, q, p]); }
    return this;
  }
  /**
   * A body drawn through its stations. Smooth along; across it is creased, or not if `round`. `fine` puts that many steps between two stations.
   * `bit` says what band `j` (0 floor, 1 sill, 2 flank, 3 window, 4 roof) is made of at a place along.
   */
  loft(S: readonly Station[], bit: (j: number, z: number) => void, round = false, fine = 1, ends: (nose: boolean, low: boolean) => void = (_n, low) => { this.use(low ? Bit.Dark : Bit.Livery); }) {
    const T: number[][] = [];
    for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < fine; k++) {
      const t = k / fine, a = S[Math.max(0, i - 1)]!, b = S[i]!, c = S[i + 1]!, d = S[Math.min(S.length - 1, i + 2)]!;
      T.push(b.map((_, q) => q === 0 || fine === 1 ? b[q]! + (c[q]! - b[q]!) * t : 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * t + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * t * t + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * t * t * t)));
    }
    T.push([...S[S.length - 1]!]);
    const ring = (s: number[]): (readonly [number, number])[] => [[0, s[2]!], [s[1]!, s[2]!], [s[3]!, s[4]!], [s[5]!, s[6]!], [s[7]!, s[8]!], [0, s[9]!]], R = T.map(ring), last = T.length - 1;
    const face = (i: number, j: number): P => { const a = R[i]!, b = R[i + 1]!; return unit(cross(sub([b[j]![0], b[j]![1], T[i + 1]![0]!], [a[j + 1]![0], a[j + 1]![1], T[i]![0]!]), sub([b[j + 1]![0], b[j + 1]![1], T[i + 1]![0]!], [a[j]![0], a[j]![1], T[i]![0]!]))).map((v) => -v) as unknown as P; };
    const F = Array.from({ length: last }, (_, i) => Array.from({ length: 5 }, (_, j) => face(i, j)));
    const normal = (i: number, k: number, j: number): P => { const o = [0, 0, 0]; for (const a of [i - 1, i]) for (const b of round ? [k - 1, k] : [j]) { const f = F[a]?.[b]; if (f) for (let q = 0; q < 3; q++) o[q]! += f[q]!; } if (round && (k === 0 || k === 5)) o[0] = 0; return unit(o as unknown as P); };
    for (const s of [1, -1]) for (let j = 0; j < 5; j++) for (let i = 0; i < last; i++) {
      const za = T[i]![0]!, zb = T[i + 1]![0]!, q = (r: number, k: number, z: number): P => [s * R[r]![k]![0], R[r]![k]![1], z], m = (n: P): P => [s * n[0], n[1], n[2]];
      bit(j, (za + zb) / 2);
      const c = [q(i, j, za), q(i, j + 1, za), q(i + 1, j + 1, zb), q(i + 1, j, zb)] as const, N = [normal(i, j, j), normal(i, j + 1, j), normal(i + 1, j + 1, j), normal(i + 1, j, j)].map(m) as [P, P, P, P];
      if (s > 0) this.quad(c[0], c[1], c[2], c[3], N); else this.quad(c[1], c[0], c[3], c[2], [N[1], N[0], N[3], N[2]]);
    }
    for (const [i, z] of [[0, -1], [last, 1]] as const) for (const s of [1, -1]) {
      const r = R[i]!, at = (k: number): P => [s * r[k]![0], r[k]![1], T[i]![0]!], mid: P = [0, r[2]![1], T[i]![0]!];
      for (const low of [true, false]) { ends(z > 0, low); const q: [P, P, P, P] = low ? [at(0), at(1), at(2), mid] : [mid, at(2), at(4), at(5)]; if (s * z > 0) this.quad(...q); else this.quad(q[3], q[2], q[1], q[0]); }
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aBit', new THREE.Float32BufferAttribute(this.b, 3));
    g.setIndex(this.i);
    return g;
  }
}

const CAR: Record<Exclude<HullStyle, 'iron'>, { s: readonly Station[]; round: boolean; fine: number; /** Where the glass starts and stops, and a pillar behind the doors. */ glass: readonly [number, number]; pillar: number; roof: number }> = {
  brass: { round: true, fine: 2, glass: [-1.7, 0.98], pillar: -0.55, roof: 1.63, s: [[-2.6, 0.5, 0.42, 0.66, 0.66, 0.64, 0.86, 0.46, 1.0, 1.04], [-2.2, 0.76, 0.28, 0.9, 0.62, 0.88, 0.95, 0.68, 1.3, 1.36], [-1.4, 0.86, 0.22, 0.94, 0.56, 0.92, 0.98, 0.74, 1.52, 1.6], [-0.4, 0.88, 0.2, 0.94, 0.54, 0.92, 0.98, 0.74, 1.56, 1.64], [0.5, 0.86, 0.2, 0.92, 0.54, 0.9, 0.96, 0.7, 1.5, 1.57], [1.05, 0.8, 0.22, 0.84, 0.54, 0.76, 0.92, 0.58, 1.02, 1.08], [1.9, 0.66, 0.26, 0.7, 0.54, 0.64, 0.86, 0.48, 0.97, 1.03], [2.52, 0.46, 0.34, 0.52, 0.54, 0.48, 0.8, 0.36, 0.9, 0.95]] },
  clean: { round: false, fine: 2, glass: [-1.75, 1.2], pillar: -0.3, roof: 1.37, s: [[-2.62, 0.72, 0.44, 0.84, 0.62, 0.8, 0.84, 0.62, 0.88, 0.89], [-2.3, 0.86, 0.3, 0.99, 0.58, 0.95, 0.9, 0.74, 0.98, 1.0], [-1.5, 0.92, 0.2, 1.02, 0.5, 0.97, 0.88, 0.72, 1.12, 1.16], [-0.7, 0.93, 0.18, 1.02, 0.47, 0.95, 0.86, 0.6, 1.33, 1.37], [0.2, 0.93, 0.18, 1.01, 0.45, 0.93, 0.82, 0.58, 1.34, 1.38], [1.2, 0.92, 0.18, 1.0, 0.43, 0.91, 0.74, 0.66, 0.82, 0.85], [2.1, 0.86, 0.22, 0.95, 0.4, 0.84, 0.58, 0.6, 0.62, 0.65], [2.62, 0.6, 0.34, 0.74, 0.42, 0.66, 0.5, 0.5, 0.51, 0.52]] },
  patched: { round: false, fine: 1, glass: [-0.9, 1.0], pillar: -0.7, roof: 1.6, s: [[-2.62, 0.9, 0.36, 1.0, 0.62, 1.0, 0.96, 0.94, 1.0, 1.0], [-0.92, 0.92, 0.3, 1.0, 0.6, 1.0, 0.98, 0.94, 1.02, 1.02], [-0.8, 0.92, 0.3, 1.0, 0.6, 1.0, 0.98, 0.8, 1.56, 1.6], [0.5, 0.92, 0.3, 1.0, 0.6, 1.0, 0.98, 0.78, 1.54, 1.58], [1.0, 0.92, 0.3, 1.0, 0.6, 0.99, 0.96, 0.86, 1.06, 1.08], [2.35, 0.9, 0.3, 0.98, 0.58, 0.96, 0.9, 0.86, 0.98, 1.0], [2.56, 0.86, 0.36, 0.94, 0.58, 0.92, 0.84, 0.82, 0.9, 0.92]] },
  crystal: { round: false, fine: 1, glass: [-1.8, 1.1], pillar: 9, roof: 1.42, s: [[-2.62, 0.4, 0.5, 0.62, 0.64, 0.5, 0.8, 0.3, 0.9, 0.98], [-1.7, 0.84, 0.26, 1.04, 0.56, 0.8, 0.86, 0.44, 1.12, 1.26], [-0.3, 0.94, 0.18, 1.06, 0.46, 0.86, 0.84, 0.34, 1.3, 1.46], [1.1, 0.86, 0.18, 1.0, 0.42, 0.7, 0.66, 0.3, 0.84, 0.94], [2.62, 0.2, 0.3, 0.34, 0.4, 0.22, 0.46, 0.1, 0.5, 0.52]] },
  organic: { round: true, fine: 3, glass: [-1.2, 1.25], pillar: 9, roof: 1.58, s: [[-2.6, 0.36, 0.5, 0.5, 0.7, 0.44, 0.88, 0.26, 1.0, 1.04], [-2.2, 0.7, 0.32, 0.86, 0.62, 0.84, 0.98, 0.56, 1.3, 1.38], [-1.3, 0.9, 0.2, 1.04, 0.56, 1.02, 1.0, 0.7, 1.48, 1.6], [-0.2, 0.92, 0.18, 1.06, 0.52, 1.02, 0.96, 0.66, 1.46, 1.58], [0.8, 0.88, 0.18, 1.02, 0.5, 0.96, 0.86, 0.6, 1.12, 1.22], [1.7, 0.76, 0.22, 0.9, 0.48, 0.82, 0.74, 0.54, 0.8, 0.86], [2.35, 0.52, 0.32, 0.66, 0.5, 0.58, 0.66, 0.38, 0.68, 0.72], [2.6, 0.3, 0.4, 0.42, 0.52, 0.36, 0.6, 0.24, 0.62, 0.64]] },
};
const BRASS: Rgb = [0.62, 0.38, 0.13], STEEL: Rgb = [0.42, 0.43, 0.45], TAR: Rgb = [0.025, 0.026, 0.029];

/** A pair of doors, a hand's breadth proud of the flank, with the dark of the inside behind them. */
function doors(k: Press, w: number, z0: number, z1: number, y0: number, y1: number) {
  for (const s of [-1, 1]) {
    k.use(Bit.Dark, [0.008, 0.008, 0.01]).box(s * w, (y0 + y1) / 2, (z0 + z1) / 2, 0.03, y1 - y0 - 0.02, z1 - z0 - 0.03);
    k.door = s; k.hinge = z1;
    k.use(Bit.Livery).box(s * (w + 0.018), (y0 + y1) / 2, (z0 + z1) / 2, 0.036, y1 - y0, z1 - z0);
    k.use(Bit.Metal, STEEL).box(s * (w + 0.045), y1 - 0.09, z0 + 0.2, 0.03, 0.03, 0.2);
    k.door = 0;
  }
}
/** Four things to fly by, one at each corner. */
function pods(k: Press, col: Rgb, w: number, z: readonly number[], size: readonly [number, number, number]) {
  for (const s of [-1, 1]) for (const q of z) { k.use(Bit.Dark, col).box(s * w, 0.37, q, ...size, { top: 0.82 }); k.use(Bit.Under).box(s * w, 0.37 - size[1] / 2 - 0.012, q, size[0] * 0.7, 0.03, size[2] * 0.85); }
}

function car(style: HullStyle, k: Press) {
  const D = CAR[style === 'iron' ? 'brass' : style], inGlass = (z: number) => z > D.glass[0] && z < D.glass[1];
  k.loft(D.s, (j, z) => {
    if (j === 0) k.use(Bit.Dark); else if (j === 1) k.use(Bit.Dark, style === 'brass' ? [0.05, 0.032, 0.02] : TAR);
    else if (j === 3 && inGlass(z) && Math.abs(z - D.pillar) > 0.12) k.use(Bit.Glass);
    else if (j === 4 && inGlass(z) && (style === 'crystal' ? z > 0.2 : style === 'patched' ? z > 0.5 : z > D.glass[1] - 0.95 || z < D.glass[0] + 0.55)) k.use(Bit.Glass);
    else k.use(Bit.Livery);
  }, D.round, D.fine);
  if (style === 'clean') {
    pods(k, TAR, 0.97, [-1.62, 1.55], [0.3, 0.3, 1.0]); doors(k, 1.0, -0.42, 0.98, 0.42, 0.84);
    for (const s of [-1, 1]) { k.use(Bit.Head).box(s * 0.62, 0.55, 2.52, 0.42, 0.06, 0.2, { yaw: -s * 0.25 }); k.use(Bit.Tail).box(s * 0.66, 0.78, -2.6, 0.42, 0.06, 0.08); k.use(Bit.Dark).box(s * 1.08, 0.9, 0.76, 0.2, 0.09, 0.14); }
    // One long blade of a bar, dark between its two colours.
    k.use(Bit.Dark, TAR).box(0, 1.41, -0.3, 1.24, 0.05, 0.3); k.use(Bit.BeaconA).box(-0.4, 1.475, -0.3, 0.44, 0.085, 0.26, { top: 0.9 }); k.use(Bit.BeaconB).box(0.4, 1.475, -0.3, 0.44, 0.085, 0.26, { top: 0.9 }); k.use(Bit.Lens).box(0, 1.47, -0.18, 0.28, 0.06, 0.05); k.use(Bit.Dark, TAR).box(0, 1.47, -0.32, 0.32, 0.075, 0.22);
    k.use(Bit.Dark, TAR).box(0, 0.42, 2.66, 0.9, 0.16, 0.06); for (const s of [-0.3, 0.3]) k.box(s, 0.55, 2.7, 0.07, 0.34, 0.07);
    k.use(Bit.Livery).box(0, 1.06, -2.32, 1.5, 0.045, 0.3); for (const s of [-0.6, 0.6]) k.use(Bit.Dark, TAR).box(s, 1.0, -2.3, 0.05, 0.12, 0.2);
  } else if (style === 'brass') {
    doors(k, 0.945, -0.42, 0.84, 0.44, 0.97);
    for (const s of [-1, 1]) {
      // Mudguards, though there has been no mud under one of these for two hundred years.
      for (const z of [-1.68, 1.62]) { k.use(Bit.Dark, [0.055, 0.034, 0.022]).turned(s * 0.9, 0.4, z, [[0.001, 0.17], [0.22, 0.13], [0.38, 0.0], [0.4, -0.16]], 14, { sx: 0.46, sz: 1.5 }); k.use(Bit.Under).box(s * 0.9, 0.22, z, 0.2, 0.03, 0.8); }
      k.use(Bit.Metal, BRASS).box(s * 0.98, 0.3, -0.03, 0.2, 0.04, 1.9);
      k.use(Bit.Metal, BRASS).turned(s * 0.6, 0.8, 2.36, [[0.001, 0.24], [0.13, 0.14], [0.19, -0.06], [0.17, -0.08]], 14, { axis: 'z' }); k.use(Bit.Head).turned(s * 0.6, 0.8, 2.445, [[0.17, 0.005], [0.12, -0.03], [0.001, -0.04]], 14, { axis: 'z' });
      k.use(Bit.Tail).turned(s * 0.56, 0.72, -2.56, [[0.075, 0], [0.05, 0.05], [0.001, 0.06]], 10, { axis: 'z' });
      k.use(Bit.Metal, BRASS).rod([s * 0.9, 0.56, 2.3], [s * 0.86, 0.5, 2.6], 0.028);
    }
    k.use(Bit.Metal, BRASS).box(0, 0.5, 2.58, 1.66, 0.09, 0.07).box(0, 0.5, -2.62, 1.5, 0.09, 0.07).box(0, 0.74, 2.5, 0.46, 0.34, 0.05); k.use(Bit.Dark, TAR).box(0, 0.74, 2.53, 0.38, 0.27, 0.03);
    k.use(Bit.Metal, BRASS).box(0, 1.66, -0.4, 1.0, 0.03, 0.36);
    // Two lanterns, because the Compact has never thrown a lantern away.
    for (const [s, b] of [[-1, Bit.BeaconA], [1, Bit.BeaconB]] as const) { k.use(b).turned(s * 0.32, 1.7, -0.4, [[0.13, 0], [0.145, 0.07], [0.12, 0.17], [0.06, 0.21]], 12); k.use(Bit.Metal, BRASS).turned(s * 0.32, 1.67, -0.4, [[0.18, 0], [0.18, 0.035], [0.12, 0.045]], 12).turned(s * 0.32, 1.9, -0.4, [[0.09, 0], [0.07, 0.03], [0.02, 0.055], [0.015, 0.1], [0.001, 0.11]], 10); }
    k.use(Bit.Lens).turned(0, 1.76, -0.24, [[0.07, 0.0], [0.05, -0.02], [0.001, -0.03]], 10, { axis: 'z' }); k.use(Bit.Metal, BRASS).turned(0, 1.76, -0.24, [[0.001, 0.12], [0.06, 0.08], [0.08, -0.01]], 10, { axis: 'z' });
  } else if (style === 'patched') {
    pods(k, [0.05, 0.046, 0.042], 0.98, [-1.72, 1.6], [0.36, 0.4, 0.96]); doors(k, 1.0, -0.62, 0.72, 0.42, 0.95);
    k.use(Bit.Dark, [0.012, 0.012, 0.012]).box(0, 1.015, -1.75, 1.6, 0.02, 1.5);
    for (const s of [-1, 1]) { k.use(Bit.Metal, [0.2, 0.19, 0.17]).rod([s * 0.86, 1.0, -2.5], [s * 0.8, 1.6, -0.95], 0.035).rod([s * 0.86, 1.0, -1.1], [s * 0.8, 1.6, -0.95], 0.035); k.use(Bit.Head).box(s * 0.68, 0.76, 2.57, 0.3, 0.2, 0.05); k.use(Bit.Tail).box(s * 0.82, 0.78, -2.64, 0.16, 0.2, 0.05); k.use(Bit.Dark, TAR).box(s * 1.12, 1.12, 0.7, 0.2, 0.18, 0.06); }
    k.use(Bit.Paint, [0.5, 0.13, 0.03]).turned(0.35, 1.12, -1.75, [[0.36, -0.08], [0.4, 0], [0.36, 0.08], [0.2, 0.09]], 14); k.use(Bit.Paint, [0.09, 0.16, 0.15]).box(-0.42, 1.18, -1.4, 0.5, 0.34, 0.5); 
    // For moving things that would sooner not.
    k.use(Bit.Metal, [0.16, 0.15, 0.14]).box(0, 0.42, 2.72, 1.7, 0.14, 0.1).box(0, 0.74, 2.7, 1.0, 0.07, 0.07); for (const s of [-0.74, -0.45, 0.45, 0.74]) k.box(s, 0.62, 2.7, 0.08, 0.5, 0.08);
    k.use(Bit.Metal, [0.2, 0.19, 0.17]).box(0, 1.63, -0.15, 1.4, 0.04, 0.12).box(0, 1.63, 0.3, 1.4, 0.04, 0.1);
    k.use(Bit.BeaconA).turned(-0.45, 1.65, -0.14, [[0.16, 0], [0.16, 0.16], [0.1, 0.22], [0.001, 0.235]], 12); k.use(Bit.BeaconB).box(0.42, 1.72, -0.14, 0.34, 0.14, 0.18, { top: 0.85 }); for (const x of [-0.5, -0.17, 0.17, 0.5]) { k.use(Bit.Dark, TAR).box(x, 1.71, 0.32, 0.2, 0.15, 0.1); k.use(Bit.Lens).box(x, 1.71, 0.375, 0.15, 0.1, 0.02); }
  } else if (style === 'crystal') {
    const DK: Rgb = [0.05, 0.035, 0.09];
    for (const s of [-1, 1]) {
      for (const z of [-1.5, 1.2]) { k.use(Bit.Dark, DK).turned(s * 0.98, 0.36, z, [[0.001, -0.62], [0.2, -0.1], [0.16, 0.3], [0.001, 0.5]], 5, { axis: 'z', flat: true, a0: 0.3 }); k.use(Bit.Under).box(s * 0.98, 0.2, z, 0.12, 0.03, 0.6); }
      k.use(Bit.Head).box(s * 0.34, 0.47, 2.2, 0.36, 0.05, 0.5, { yaw: -s * 0.3 }); k.use(Bit.Tail).box(s * 0.5, 0.72, -2.56, 0.3, 0.05, 0.2, { yaw: s * 0.5 });
      // Fins like splinters.
      k.use(Bit.Livery).box(s * 0.62, 1.12, -2.0, 0.05, 0.6, 0.7, { top: 0.35, tilt: -0.5 });
    }
    doors(k, 0.985, -0.5, 0.8, 0.44, 0.72);
    k.use(Bit.Dark, DK).box(0, 1.45, -0.42, 0.7, 0.05, 0.4);
    for (const [x, h, b] of [[-0.24, 0.3, Bit.BeaconA], [0.24, 0.3, Bit.BeaconB], [-0.08, 0.46, Bit.BeaconB], [0.1, 0.4, Bit.BeaconA]] as const) k.use(b).turned(x, 1.45, -0.42 - Math.abs(0.24 - Math.abs(x)) * 0.6, [[0.06, 0], [0.075, h * 0.6], [0.001, h]], 5, { flat: true });
    k.use(Bit.Lens).box(0, 1.47, -0.18, 0.2, 0.05, 0.05);
  } else {
    const POD: Rgb = [0.12, 0.09, 0.045];
    for (const s of [-1, 1]) {
      for (const z of [-1.6, 1.4]) { k.use(Bit.Paint, POD).turned(s * 0.95, 0.38, z, [[0.001, -0.6], [0.13, -0.48], [0.2, -0.1], [0.17, 0.3], [0.001, 0.56]], 10, { axis: 'z' }); k.use(Bit.Under).box(s * 0.95, 0.19, z, 0.16, 0.03, 0.66); }
      k.use(Bit.Head).turned(s * 0.42, 0.62, 2.36, [[0.13, 0.06], [0.12, -0.04], [0.001, -0.11]], 12, { axis: 'z' }); k.use(Bit.Tail).turned(s * 0.4, 0.84, -2.46, [[0.1, -0.05], [0.08, 0.06], [0.001, 0.12]], 10, { axis: 'z' });
      // Feelers, with the lights on the ends of them.
      const b = s < 0 ? Bit.BeaconA : Bit.BeaconB; k.use(Bit.Paint, POD).rod([s * 0.2, 1.56, -0.5], [s * 0.34, 1.74, -0.42], 0.03).rod([s * 0.34, 1.74, -0.42], [s * 0.42, 1.8, -0.24], 0.026); k.use(b).turned(s * 0.43, 1.73, -0.2, [[0.001, 0], [0.09, 0.04], [0.12, 0.11], [0.08, 0.19], [0.001, 0.22]], 12); k.use(b).box(s * 0.3, 1.565, -0.85, 0.3, 0.035, 0.1);
    }
    doors(k, 1.035, -0.5, 0.75, 0.46, 0.92);
    k.use(Bit.Lens).turned(0, 1.42, 0.42, [[0.09, 0.05], [0.07, -0.03], [0.001, -0.06]], 10, { axis: 'z' });
  }
}

/** A ring with a fan in it, lying flat. */
function duct(k: Press, x: number, y: number, z: number, r: number, h: number, col: Rgb) {
  k.use(Bit.Paint, col).turned(x, y, z, [[r * 0.88, -h * 0.5], [r, -h * 0.35], [r * 1.02, h * 0.2], [r * 0.93, h * 0.5], [r * 0.86, h * 0.4], [r * 0.84, -h * 0.4], [r * 0.88, -h * 0.5]], 18);
  k.use(Bit.Fan).turned(x, y, z, [[r * 0.86, 0.01], [r * 0.12, 0.03]], 18).turned(x, y, z, [[r * 0.12, -0.01], [r * 0.86, -0.02]], 18, { down: true });
  k.use(Bit.Dark, TAR).turned(x, y, z, [[0.001, -h * 0.4], [r * 0.14, -h * 0.2], [r * 0.14, h * 0.25], [0.001, h * 0.45]], 8);
}
const PLAIN: Record<HullStyle, readonly [Rgb, Rgb]> = { brass: [[0.5, 0.42, 0.3], BRASS], clean: [[0.68, 0.7, 0.72], [0.05, 0.13, 0.3]], patched: [[0.16, 0.24, 0.22], [0.5, 0.16, 0.04]], crystal: [[0.07, 0.05, 0.14], [0.3, 0.25, 0.55]], organic: [[0.16, 0.26, 0.1], [0.55, 0.48, 0.3]], iron: [[0.06, 0.06, 0.065], [0.4, 0.015, 0.02]] };

/** Small, inquisitive, with one eye. Its middle is at the origin. */
function drone(style: HullStyle, k: Press) {
  const [a, b] = PLAIN[style], flat = style === 'crystal' || style === 'patched', n = flat ? 6 : 14, arms = style === 'crystal' || style === 'organic' ? [0.52, 2.62, -1.5708] : [0.785, 2.356, -0.785, -2.356];
  k.use(Bit.Paint, a).turned(0, 0, 0, style === 'clean' ? [[0.001, -0.13], [0.3, -0.09], [0.4, 0.0], [0.3, 0.09], [0.001, 0.14]] : style === 'brass' ? [[0.001, -0.2], [0.24, -0.15], [0.3, 0], [0.24, 0.15], [0.1, 0.21], [0.001, 0.22]] : [[0.001, -0.17], [0.26, -0.08], [0.32, 0.03], [0.16, 0.16], [0.001, 0.2]], n, { sz: 1.35, flat });
  for (const t of arms) { const x = Math.cos(t), z = Math.sin(t); k.use(Bit.Paint, b).rod([x * 0.24, 0.02, z * 0.3], [x * 0.52, 0.07, z * 0.58], 0.035, flat ? 4 : 6); duct(k, x * 0.76, 0.08, z * 0.82, 0.31, 0.14, a); }
  for (const s of [-1, 1]) k.use(s < 0 ? Bit.BeaconA : Bit.BeaconB).turned(s * 0.2, 0.13, -0.16, [[0.055, 0], [0.05, 0.05], [0.001, 0.08]], 8);
  k.use(Bit.Dark, TAR).turned(0, -0.13, 0.3, [[0.001, 0.14], [0.11, 0.09], [0.14, -0.03], [0.12, -0.07]], 12, { axis: 'z' }); k.use(Bit.Lens).turned(0, -0.13, 0.36, [[0.115, 0], [0.08, -0.03], [0.001, -0.045]], 12, { axis: 'z' });
  k.use(Bit.Dark, TAR).rod([-0.1, 0.12, -0.34], [-0.13, 0.5, -0.44], 0.01, 4).rod([0.1, 0.12, -0.34], [0.12, 0.4, -0.42], 0.01, 4);
}
/** Room for four and a gun. Its middle is at the origin, seven and a half metres long. */
function ship(style: HullStyle, k: Press) {
  const [a, b] = PLAIN[style], D = CAR[style === 'iron' ? 'brass' : style], K = 1.36, S = D.s.map((s) => s.map((v, i) => (i === 0 ? v * 1.42 : i % 2 ? v * 1.12 * (s[0] < -1 ? 1 + (s[0] + 1) * 0.34 : 1) : (v - 0.9) * K + (s[0] < -1 ? -(s[0] + 1) * 0.16 : 0))) as unknown as Station);
  k.loft(S, (j, z) => { if (j < 2) k.use(Bit.Dark, TAR); else if ((j === 3 && z > -0.2 && z < 2.3) || (j === 4 && z > 0.75 && z < 2.2)) k.use(Bit.Glass); else k.use(Bit.Livery); }, D.round, D.fine);
  for (const s of [-1, 1]) {
    k.use(Bit.Paint, b).box(s * 1.35, 0.1, 0.1, 0.9, 0.14, 0.7, { nose: 0.8 }).box(s * 0.95, 0.14, -2.7, 0.7, 0.1, 0.42);
    duct(k, s * 2.45, 0.12, 0.1, 1.05, 0.42, a); duct(k, s * 1.5, 0.16, -2.75, 0.55, 0.28, a);
    k.use(Bit.Livery).box(s * 0.5, 0.95, -3.15, 0.08, 1.0, 0.8, { top: 0.55, tilt: -0.35 });
    k.use(s < 0 ? Bit.BeaconA : Bit.BeaconB).box(s * 0.36, 1.0, -0.5, 0.36, 0.13, 0.26, { top: 0.8 }).turned(s * 2.45, -0.18, 1.12, [[0.06, 0], [0.05, 0.05], [0.001, 0.07]], 8);
    k.use(Bit.Dark, TAR).rod([s * 0.62, -0.9, 1.1], [s * 0.72, -1.25, 1.1], 0.05).rod([s * 0.62, -0.9, -1.1], [s * 0.72, -1.25, -1.1], 0.05).rod([s * 0.72, -1.25, 1.6], [s * 0.72, -1.25, -1.6], 0.06);
    k.use(Bit.Tail).box(s * 0.5, 0.35, -3.72, 0.3, 0.08, 0.05);
  }
  k.use(Bit.Dark, TAR).box(0, 0.92, -0.5, 1.2, 0.08, 0.34);
  // The end of it that matters.
  k.use(Bit.Dark, TAR).turned(0, -0.86, 2.0, [[0.3, 0.2], [0.34, 0], [0.24, -0.22], [0.001, -0.28]], 12); for (const s of [-0.1, 0.1]) k.use(Bit.Metal, STEEL).rod([s, -0.98, 2.1], [s, -1.02, 3.3], 0.045, 8);
  k.use(Bit.Dark, TAR).turned(0, -0.72, 2.75, [[0.001, 0.26], [0.2, 0.16], [0.24, -0.06]], 12, { axis: 'z' }); k.use(Bit.Lens).turned(0, -0.72, 2.8, [[0.22, 0], [0.15, -0.05], [0.001, -0.07]], 12, { axis: 'z' });
}
function barrier(style: HullStyle, k: Press) {
  const [a, b] = PLAIN[style], pale: Rgb = [Math.max(a[0], 0.5), Math.max(a[1], 0.48), Math.max(a[2], 0.42)];
  for (let i = 0; i < 8; i++) k.use(Bit.Paint, i % 2 ? pale : style === 'clean' ? [0.6, 0.06, 0.04] : b).box(-0.98 + i * 0.28, 0.82, 0, 0.28, 0.3, 0.07);
  k.use(Bit.Paint, pale).box(0, 0.42, 0, 2.2, 0.12, 0.05);
  for (const s of [-1, 1]) { k.use(Bit.Dark, TAR).rod([s * 0.92, 0.95, 0], [s * 0.95, 0.03, 0.34], 0.035).rod([s * 0.92, 0.95, 0], [s * 0.95, 0.03, -0.34], 0.035); k.use(s < 0 ? Bit.BeaconA : Bit.BeaconB).turned(s * 0.92, 0.97, 0, [[0.07, 0], [0.09, 0.08], [0.06, 0.16], [0.001, 0.18]], 10); }
}
/** Six metres of bad news, lying flat across the road. */
function spikes(k: Press) {
  k.use(Bit.Dark, [0.03, 0.03, 0.03]).box(0, 0.02, 0, 6, 0.035, 0.42);
  for (let i = 0; i < 40; i++) k.use(Bit.Metal, STEEL).turned(-2.9 + i * 0.1487, 0.035, ((i * 7) % 3 - 1) * 0.13, [[0.035, 0], [0.001, 0.13]], 4, { flat: true });
  for (const s of [-1, 1]) k.use(Bit.Paint, [0.6, 0.42, 0.04]).box(s * 3.04, 0.05, 0, 0.12, 0.09, 0.46);
}
/** One thing the police have, for one sort of town. */
export function policeShape(kind: ShapeKind, style: HullStyle): THREE.BufferGeometry {
  const k = new Press();
  if (kind === 'car') car(style, k); else if (kind === 'drone') drone(style, k); else if (kind === 'ship') ship(style, k); else if (kind === 'barrier') barrier(style, k); else spikes(k);
  return k.build();
}
