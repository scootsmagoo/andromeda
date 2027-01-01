import * as THREE from 'three';
import { TAU, clamp, lerp, saturate, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { sdfMesh, smin, type P3, type SdfJob } from './life-mesh';

// The body-plan generator. A genome is a page of numbers; a beast is what they add up to:
// a skeleton the shader can walk, flesh as a distance field, and horn, hair and eyes as plain geometry.

export type Arche = 'dainty' | 'heavy' | 'colossus' | 'stilt' | 'cat' | 'biped' | 'ostrich' | 'sprawler' | 'hopper' | 'scuttler' | 'dome';
export type LegKind = 'hoof' | 'paw' | 'column' | 'sprawl' | 'arch';
export type HornKind = 'none' | 'straight' | 'curl' | 'antler' | 'nose' | 'fan' | 'ram';
export type Dorsal = 'none' | 'spines' | 'plates' | 'sail' | 'mane';

/** What every creature on one world inherited from the same very old pond. */
export interface Heritage {
  /** Walking limbs of the typical animal. */
  limbs: 4 | 6;
  eyePairs: 1 | 2 | 3;
  eyeFore: number;
  horn: HornKind;
  dorsal: Dorsal;
  hide: 'fur' | 'scale' | 'hide' | 'plate';
  /** Pattern family: 0 plain, 1 stripes, 2 spots, 3 reticulated, 4 saddle, 5 rosettes. */
  pattern: number;
  tail: Genome['tail']['tip'];
  pupil: number;
  long: number;
  head: Genome['head']['kind'];
}

export interface Genome {
  arche: Arche;
  rows: number;
  leg: LegKind;
  thick: number;
  T: number;
  hip: number;
  rear: number;
  chest: [number, number]; belly: [number, number]; rump: [number, number];
  hump: number;
  dome: number;
  neck: { len: number; up: number; r0: number; r1: number; curve: number };
  head: { r: number; long: number; deep: number; wide: number; tilt: number; kind: 'muzzle' | 'beak' | 'blunt' | 'flat' };
  eyes: { pairs: number; r: number; fore: number; stalk: number };
  ears: { len: number; kind: 'leaf' | 'round' | 'none' };
  horn: { kind: HornKind; len: number };
  trunk: number; tusk: number; frill: number;
  tail: { len: number; r: number; up: number; tip: 'none' | 'tuft' | 'club' | 'fan' | 'blade' };
  back: Dorsal; backLen: number;
  arms: number;
}

export function heritage(rng: Rng): Heritage {
  return {
    limbs: rng.chance(0.52) ? 4 : 6,
    eyePairs: rng.weighted([[1, 5], [2, 3], [3, 1]] as const),
    eyeFore: rng.range(0.15, 0.6),
    horn: rng.pick(['straight', 'curl', 'antler', 'nose', 'fan', 'ram'] as const),
    dorsal: rng.pick(['none', 'spines', 'plates', 'sail', 'mane', 'mane'] as const),
    hide: rng.weighted([['fur', 4], ['scale', 2.5], ['hide', 2.5], ['plate', 1.4]] as const),
    pattern: rng.int(0, 5),
    tail: rng.pick(['none', 'tuft', 'club', 'fan', 'blade', 'tuft'] as const),
    pupil: rng.int(0, 2),
    long: rng.range(0.85, 1.25),
    head: rng.pick(['muzzle', 'beak', 'blunt', 'flat', 'muzzle'] as const),
  };
}

export function genome(arche: Arche, H: Heritage, rng: Rng): Genome {
  const r = (a: number, b: number) => rng.range(a, b);
  const rows = arche === 'biped' || arche === 'ostrich' ? 1 : arche === 'scuttler' ? (rng.chance(0.5) ? 4 : 3) : rng.chance(0.85) ? H.limbs / 2 : H.limbs === 4 ? 3 : 2;
  const g: Genome = {
    arche, rows, leg: 'hoof', thick: 1, T: r(0.85, 1.1), hip: 1, rear: r(0.95, 1.03),
    chest: [0.17, 0.24], belly: [0.17, 0.2], rump: [0.15, 0.19], hump: 0, dome: 0,
    neck: { len: r(0.5, 0.85), up: r(0.85, 1.15), r0: 0.13, r1: 0.062, curve: r(-0.04, 0.05) },
    head: { r: 0.085, long: 0.26, deep: 0.62, wide: 0.72, tilt: r(0.45, 0.75), kind: H.head },
    eyes: { pairs: rng.chance(0.85) ? H.eyePairs : 1, r: 0.024, fore: H.eyeFore, stalk: 0 },
    ears: { len: rng.chance(0.75) ? r(0.09, 0.2) : 0, kind: rng.chance(0.75) ? 'leaf' : 'round' },
    horn: { kind: rng.chance(0.62) ? H.horn : 'none', len: r(0.18, 0.42) },
    trunk: 0, tusk: 0, frill: 0,
    tail: { len: r(0.25, 0.6), r: 0.035, up: r(-0.9, -0.3), tip: rng.chance(0.7) ? H.tail : 'none' },
    back: rng.chance(0.6) ? H.dorsal : 'none', backLen: r(0.7, 1.3), arms: 0,
  };
  const fat = r(0.9, 1.15);
  switch (arche) {
    case 'dainty':
      break;
    case 'heavy':
      Object.assign(g, { T: r(1.0, 1.25), thick: r(1.45, 1.8), rear: r(0.82, 0.95), chest: [0.27, 0.38], belly: [0.29, 0.35], rump: [0.23, 0.28], hump: rng.chance(0.55) ? r(0.35, 1) : 0, leg: rng.chance(0.65) ? 'hoof' : 'column' });
      g.neck = { len: r(0.3, 0.45), up: r(0.05, 0.4), r0: 0.24, r1: 0.165, curve: 0.02 };
      g.head = { r: 0.15, long: r(0.36, 0.5), deep: 0.72, wide: 0.78, tilt: r(0.45, 0.8), kind: H.head };
      g.eyes.r = 0.026;
      g.horn.len = r(0.25, 0.5);
      g.frill = rng.chance(0.22) ? r(0.7, 1.1) : 0;
      break;
    case 'colossus': {
      const long = rng.chance(0.5);
      Object.assign(g, { T: r(1.0, 1.2), thick: 2.1, leg: 'column', chest: [0.33, 0.4], belly: [0.36, 0.42], rump: [0.29, 0.34], rear: r(0.86, 0.96) });
      if (long) {
        g.neck = { len: r(1.2, 1.9), up: r(0.5, 0.95), r0: 0.27, r1: 0.1, curve: r(0.05, 0.16) };
        g.head = { r: 0.12, long: 0.3, deep: 0.75, wide: 0.8, tilt: 0.45, kind: H.head };
        g.tail = { len: r(1.1, 1.7), r: 0.15, up: -0.12, tip: rng.pick(['none', 'club', 'tuft']) };
        g.horn.kind = 'none';
      } else {
        g.neck = { len: 0.3, up: 0.3, r0: 0.28, r1: 0.21, curve: 0 };
        g.head = { r: 0.22, long: 0.32, deep: 0.62, wide: 0.86, tilt: 0.85, kind: 'blunt' };
        g.trunk = r(0.8, 1.02); g.tusk = r(0.25, 0.65); g.horn.kind = 'none';
        g.ears = { len: r(0.25, 0.42), kind: 'round' };
      }
      g.eyes.r = 0.02;
      break;
    }
    case 'stilt':
      Object.assign(g, { T: r(0.55, 0.75), thick: 0.72, chest: [0.13, 0.19], belly: [0.13, 0.16], rump: [0.115, 0.15], rear: r(0.86, 0.98) });
      g.neck = { len: r(0.7, 1.25), up: r(1.0, 1.25), r0: 0.105, r1: 0.05, curve: r(0.02, 0.1) };
      g.head = { ...g.head, r: 0.066, long: 0.21 };
      g.eyes.r = 0.018; g.horn.len = r(0.1, 0.28);
      break;
    case 'cat':
      Object.assign(g, { T: r(1.1, 1.35), thick: 1.15, leg: 'paw', chest: [0.16, 0.24], belly: [0.135, 0.17], rump: [0.14, 0.19], rear: r(0.96, 1.05) });
      g.neck = { len: r(0.26, 0.42), up: r(0.35, 0.7), r0: 0.15, r1: 0.105, curve: 0.01 };
      g.head = { r: 0.115, long: r(0.24, 0.36), deep: 0.62, wide: 0.86, tilt: r(0.15, 0.35), kind: rng.chance(0.75) ? 'muzzle' : 'blunt' };
      g.eyes = { ...g.eyes, fore: 0.75, r: 0.027 };
      g.ears.len *= 0.8;
      g.horn.kind = 'none';
      g.tusk = rng.chance(0.4) ? r(0.09, 0.17) : 0;
      g.tail = { len: r(0.7, 1.1), r: 0.05, up: r(-0.5, 0), tip: rng.chance(0.5) ? H.tail : 'none' };
      break;
    case 'biped':
      Object.assign(g, { T: r(0.7, 0.9), thick: 1.55, leg: 'paw', chest: [0.18, 0.23], belly: [0.18, 0.23], rump: [0.17, 0.22], rear: 1, arms: r(0.6, 1) });
      g.neck = { len: r(0.35, 0.6), up: r(0.7, 1.05), r0: 0.15, r1: 0.09, curve: r(0.03, 0.08) };
      g.head = { r: 0.115, long: r(0.34, 0.46), deep: 0.72, wide: 0.72, tilt: r(0.08, 0.25), kind: rng.chance(0.5) ? 'muzzle' : 'beak' };
      g.eyes.fore = 0.6;
      g.horn.kind = rng.chance(0.3) ? 'fan' : 'none'; g.ears.len = 0;
      g.tail = { len: r(0.95, 1.4), r: 0.13, up: r(-0.1, 0.12), tip: rng.chance(0.4) ? H.tail : 'none' };
      break;
    case 'ostrich':
      Object.assign(g, { T: r(0.45, 0.6), thick: 0.95, leg: 'paw', chest: [0.18, 0.2], belly: [0.2, 0.22], rump: [0.17, 0.18], rear: 1, arms: 0 });
      g.neck = { len: r(0.7, 1.05), up: r(1.15, 1.35), r0: 0.085, r1: 0.04, curve: r(0.08, 0.14) };
      g.head = { r: 0.062, long: r(0.17, 0.3), deep: 0.55, wide: 0.75, tilt: 0.15, kind: 'beak' };
      g.eyes.r = 0.02; g.ears.len = 0; g.horn.kind = rng.chance(0.5) ? 'fan' : 'none'; g.horn.len = r(0.1, 0.2);
      g.tail = { len: r(0.2, 0.4), r: 0.08, up: r(0.05, 0.5), tip: 'fan' };
      if (g.back === 'plates' || g.back === 'spines') g.back = 'none';
      break;
    case 'sprawler':
      Object.assign(g, { T: r(1.0, 1.4), hip: 0.36, rear: 0.36, thick: 1.05, leg: 'sprawl', chest: [0.19, 0.14], belly: [0.22, 0.15], rump: [0.16, 0.13] });
      g.neck = { len: r(0.2, 0.34), up: r(0.05, 0.35), r0: 0.13, r1: 0.105, curve: 0 };
      g.head = { r: 0.12, long: r(0.3, 0.55), deep: 0.5, wide: 1.05, tilt: r(0, 0.12), kind: rng.chance(0.6) ? 'flat' : H.head };
      g.eyes.r = 0.027; g.ears.len = 0; if (rng.chance(0.6)) g.horn.kind = 'none'; g.horn.len = r(0.1, 0.22);
      g.frill = rng.chance(0.25) ? 0.9 : 0;
      g.tail = { len: r(1.2, 1.9), r: 0.115, up: -0.14, tip: rng.chance(0.4) ? H.tail : 'none' };
      break;
    case 'hopper':
      Object.assign(g, { rows: 2, T: r(0.62, 0.8), hip: 0.72, rear: 0.82, thick: 1.15, leg: 'paw', chest: [0.16, 0.18], belly: [0.19, 0.21], rump: [0.21, 0.24] });
      g.neck = { len: 0.17, up: 0.75, r0: 0.13, r1: 0.12, curve: 0 };
      g.head = { r: 0.15, long: r(0.2, 0.27), deep: 0.68, wide: 0.82, tilt: r(0.2, 0.45), kind: rng.chance(0.7) ? 'muzzle' : H.head };
      g.eyes = { ...g.eyes, r: 0.045, fore: 0.25 };
      g.ears = { len: rng.chance(0.75) ? r(0.22, 0.5) : r(0.1, 0.16), kind: rng.chance(0.7) ? 'leaf' : 'round' };
      g.horn.kind = rng.chance(0.3) ? H.horn : 'none'; g.horn.len = 0.13;
      g.tail = { len: r(0.2, 1.1), r: 0.04, up: r(-0.2, 0.5), tip: 'tuft' };
      if (g.back !== 'mane') g.back = 'none';
      break;
    case 'scuttler':
      Object.assign(g, { T: r(0.42, 0.56), hip: 0.27, rear: 0.26, thick: 0.72, leg: 'arch', chest: [0.3, 0.1], belly: [0.34, 0.12], rump: [0.27, 0.1], dome: r(0.75, 1) });
      g.neck = { len: 0.06, up: 0.1, r0: 0.12, r1: 0.1, curve: 0 };
      g.head = { r: 0.11, long: 0.13, deep: 0.6, wide: 1.5, tilt: 0.1, kind: 'blunt' };
      g.eyes = { pairs: g.eyes.pairs, r: 0.034, fore: 0.6, stalk: r(0.05, 0.17) };
      g.ears.len = 0; g.horn.kind = 'none'; g.arms = r(0.9, 1.35);
      g.tail = { len: 0.12, r: 0.06, up: 0, tip: 'none' };
      g.back = rng.chance(0.3) ? 'spines' : 'none'; g.backLen = 0.45;
      break;
    case 'dome':
      Object.assign(g, { T: r(0.95, 1.2), hip: 0.62, rear: 0.6, thick: 1.75, leg: 'column', chest: [0.34, 0.3], belly: [0.4, 0.34], rump: [0.32, 0.29], dome: r(0.8, 1.15), back: rng.chance(0.4) ? 'spines' : 'none' });
      g.neck = { len: r(0.28, 0.5), up: r(0.1, 0.5), r0: 0.15, r1: 0.1, curve: 0.03 };
      g.head = { r: 0.125, long: 0.27, deep: 0.75, wide: 0.86, tilt: 0.3, kind: rng.chance(0.5) ? 'beak' : 'blunt' };
      g.ears.len = 0;
      g.tail = { len: r(0.4, 0.8), r: 0.11, up: -0.3, tip: rng.chance(0.6) ? 'club' : 'none' };
      break;
  }
  if (arche !== 'scuttler') g.T *= H.long * (g.rows > 2 ? 1.12 : 1);
  for (const k of ['chest', 'belly', 'rump'] as const) g[k] = [g[k][0] * fat, g[k][1] * lerp(1, fat, 0.6)];
  return g;
}

interface Prim {
  egg: boolean; mirror: boolean; tag: number; k: number;
  ax: number; ay: number; az: number; ux: number; uy: number; uz: number; il: number; ra: number; rb: number;
  rx: number; ry: number; rz: number; c: number; s: number; s0: number; s1: number;
}
const enum Tag { Torso, Neck, Head, Tail }

const boneP = (a: P3, b: P3, ra: number, rb: number, k: number, tag = 0, s0 = 0, s1 = 0, mirror = false): Prim => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  return { egg: false, mirror, tag, k, ax: a[0], ay: a[1], az: a[2], ux, uy, uz, il: 1 / Math.max(1e-6, ux * ux + uy * uy + uz * uz), ra, rb, rx: 1, ry: 1, rz: 1, c: 1, s: 0, s0, s1 };
};
/** `pitch` noses the egg down. */
const eggP = (p: P3, r: P3, k: number, tag = 0, pitch = 0, mirror = false): Prim =>
  ({ egg: true, mirror, tag, k, ax: p[0], ay: p[1], az: p[2], ux: 0, uy: 0, uz: 0, il: 1, ra: 0, rb: 0, rx: r[0], ry: r[1], rz: r[2], c: Math.cos(pitch), s: Math.sin(pitch), s0: 0, s1: 0 });

function dist(p: Prim, x: number, y: number, z: number): number {
  if (p.mirror && x < 0) x = -x;
  x -= p.ax; y -= p.ay; z -= p.az;
  if (p.egg) {
    const yy = y * p.c + z * p.s, zz = z * p.c - y * p.s;
    const qx = x / p.rx, qy = yy / p.ry, qz = zz / p.rz;
    const a = Math.sqrt(qx * qx + qy * qy + qz * qz);
    const ex = qx / p.rx, ey = qy / p.ry, ez = qz / p.rz;
    const b = Math.sqrt(ex * ex + ey * ey + ez * ez);
    return b < 1e-6 ? -Math.min(p.rx, p.ry, p.rz) : (a * (a - 1)) / b;
  }
  const t = saturate((x * p.ux + y * p.uy + z * p.uz) * p.il);
  x -= p.ux * t; y -= p.uy * t; z -= p.uz * t;
  return Math.sqrt(x * x + y * y + z * z) - p.ra - (p.rb - p.ra) * t;
}
const paramOf = (p: Prim, x: number, y: number, z: number) => saturate(((x - p.ax) * p.ux + (y - p.ay) * p.uy + (z - p.az) * p.uz) * p.il);

interface Leg { hip: P3; knee: P3; ank: P3; foot: P3; prims: Prim[]; walk: number; run: number; curl: number; reach: number }

/** Triangles added by hand: everything too thin or too crisp for the distance field. */
export class Parts {
  pos: number[] = []; nrm: number[] = []; rig: number[] = []; bit: number[] = []; idx: number[] = [];
  vert(p: P3, n: P3, rig: readonly number[], bit: readonly number[]) {
    this.pos.push(...p); this.nrm.push(...n); this.rig.push(...rig); this.bit.push(...bit);
    return this.pos.length / 3 - 1;
  }
  /** A bent, tapering tube. `bit` may vary along it. */
  tube(pts: P3[], rad: number[], sides: number, bit: (t: number) => readonly number[], rig: readonly number[] = NORIG, flat = 1) {
    const N = pts.length;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(1, 0.13, 0.05).normalize(), v = new THREE.Vector3();
    const base = this.pos.length / 3;
    for (let i = 0; i < N; i++) {
      a.set(...pts[Math.max(0, i - 1)]!); b.set(...pts[Math.min(N - 1, i + 1)]!);
      t.subVectors(b, a).normalize();
      if (Math.abs(t.dot(u)) > 0.97) u.set(0, 0.2, 1);
      u.addScaledVector(t, -u.dot(t)).normalize();
      v.crossVectors(t, u);
      for (let j = 0; j < sides; j++) {
        const w = (j / sides) * TAU, c = Math.cos(w), s = Math.sin(w) * flat;
        const nx = u.x * c + v.x * s, ny = u.y * c + v.y * s, nz = u.z * c + v.z * s;
        const p = pts[i]!, R = rad[i]!;
        this.vert([p[0] + nx * R, p[1] + ny * R, p[2] + nz * R], [nx, ny, nz], rig, bit(i / (N - 1)));
      }
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < sides; j++) {
      const o = base + i * sides, q = (j + 1) % sides;
      this.idx.push(o + j, o + q, o + j + sides, o + q, o + q + sides, o + j + sides);
    }
    // Close the far end.
    const e = base + (N - 1) * sides;
    for (let j = 1; j < sides - 1; j++) this.idx.push(e, e + j, e + j + 1);
  }
  ball(c: P3, r: number, n: number, rig: readonly number[], bit: readonly number[]) {
    const base = this.pos.length / 3, m = n * 2;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const a = (i / n) * Math.PI, b = (j / m) * TAU, y = Math.cos(a), x = Math.sin(a) * Math.cos(b), z = Math.sin(a) * Math.sin(b);
      this.vert([c[0] + x * r, c[1] + y * r, c[2] + z * r], [x, y, z], rig, bit);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const o = base + i * (m + 1) + j;
      this.idx.push(o, o + 1, o + m + 1, o + 1, o + m + 2, o + m + 1);
    }
  }
  /** A thin, lens-shaped leaf from root to tip, `wide` across, facing `n`. */
  leaf(root: P3, tip: P3, side: P3, wide: number, thick: number, segs: number, bit: (t: number, back: boolean) => readonly number[], shape: (t: number) => number, cup = 0, rig: readonly number[] = NORIG) {
    const base = this.pos.length / 3;
    const l = new THREE.Vector3(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]), s = new THREE.Vector3(...side).normalize(), n = new THREE.Vector3().crossVectors(l, s).normalize();
    for (let f = 0; f < 2; f++) for (let i = 0; i <= segs; i++) {
      const t = i / segs, w = shape(t) * wide * 0.5;
      for (let j = -1; j <= 1; j++) {
        const off = (j === 0 ? thick * (f ? -1 : 1) * (1 - t * 0.8) : 0) + cup * w * (1 - j * j);
        const sg = f ? -1 : 1;
        this.vert([root[0] + l.x * t + s.x * w * j + n.x * off, root[1] + l.y * t + s.y * w * j + n.y * off, root[2] + l.z * t + s.z * w * j + n.z * off],
          [n.x * sg + s.x * j * 0.5, n.y * sg + s.y * j * 0.5, n.z * sg + s.z * j * 0.5], rig, bit(t, f > 0));
      }
    }
    for (let f = 0; f < 2; f++) for (let i = 0; i < segs; i++) for (let j = 0; j < 2; j++) {
      const o = base + (f * (segs + 1) + i) * 3 + j;
      if (f) this.idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
      else this.idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4);
    }
  }
}
export const NORIG = [0, 0, 0, 0] as const;
/** Materials the skin shader knows apart from skin. */
export const enum Mat { Skin, Horn, Eye, Hair, Pink, Show, Claw, Shell }

export interface Beast {
  g: Genome;
  legs: Leg[];
  neck: P3[];
  /** Skull centre and the way it faces, in the yz plane. */
  head: { y: number; z: number; tilt: number };
  eyeDir: P3;
  /** Neck angles that bring the mouth to the ground, and how far the front has to drop as well. */
  graze: [number, number, number, number]; drop: number;
  /** How far the body sinks before the belly touches. */
  lie: number;
  top: number;
  /** Longest stride that keeps the feet out of each other's way. */
  stride: number;
  /** Where a line from inside the trunk or neck comes out through the hide: for whoever has to make it a saddle. */
  hide(from: P3, dir: P3): P3;
  near(q: number): Generator<void, THREE.BufferGeometry>;
  mid(): Generator<void, THREE.BufferGeometry>;
  /** For the far side of the valley: a few hundred triangles and the right outline. */
  far(): Generator<void, THREE.BufferGeometry>;
}

export function buildBeast(g: Genome, seed: number): Beast {
  const rng = new Rng(seed);
  const biped = g.rows === 1, arch = g.leg === 'arch', sprawl = g.leg === 'sprawl';
  const hF = g.hip, hR = biped ? g.hip : g.hip * g.rear;
  const zF = g.T / 2, zR = -g.T / 2;
  const [cx, cy] = g.chest, [bx, by] = g.belly, [rx, ry] = g.rump;
  const th = g.thick;
  const body: Prim[] = [];
  // How high the spine rides over the leg sockets.
  const up = arch ? 0.02 : 0.12;
  const yF = hF + cy * up * 1.6, yR = hR + ry * up * 1.6, yM = (yF + yR) / 2 - (by - (cy + ry) / 2) * 0.35 + (g.leg === 'column' || arch || sprawl ? -0.01 : 0.03);
  body.push(eggP([0, yF, zF * 0.72], [cx, cy, g.T * 0.33 + 0.05], 0.1, Tag.Torso, 0.1));
  body.push(eggP([0, yM, -0.02], [bx, by, g.T * 0.47], 0.12));
  body.push(eggP([0, yR + 0.02, zR * 0.8], [rx, ry * 0.93, g.T * 0.27 + 0.05], 0.12));
  if (!arch) {
    // Shoulder blades and haunches give the legs something to hang from.
    if (!biped) body.push(eggP([cx * 0.7, hF + (sprawl ? 0 : 0.03), zF * 0.9], [0.056 * th + 0.024, sprawl ? 0.07 : 0.2 * Math.sqrt(th), 0.105 * th], 0.1, Tag.Torso, -0.25, true));
    body.push(eggP([rx * 0.72, hR - (sprawl ? 0 : 0.02), biped ? -0.03 : zR * 0.94], [0.064 * th + 0.026, sprawl ? 0.07 : 0.19 * Math.sqrt(th), 0.135 * th + 0.02], 0.11, Tag.Torso, 0.3, true));
  }
  if (g.hump > 0) body.push(eggP([0, yF + cy * 0.75, zF * 0.55], [cx * 0.5, cy * (0.35 + 0.5 * g.hump), g.T * 0.24], 0.16, Tag.Torso, 0.15));
  if (g.dome > 0) {
    // A shell with a rim.
    body.push(eggP([0, yM + by * 0.12, -0.01], [bx * 1.2, by * 1.25 * g.dome, g.T * 0.6], 0.025));
    body.push(eggP([0, yM - by * 0.22, -0.01], [bx * 1.38, by * 0.26, g.T * 0.68], 0.03));
  }

  // Neck and head.
  const N = g.neck;
  const n0: P3 = [0, yF + cy * (arch ? 0 : N.up > 0.6 ? 0.4 : 0.15), zF * 0.72 + g.T * (N.up > 0.6 ? 0.13 : 0.2)];
  const fwd = Math.cos(N.up), rise = Math.sin(N.up);
  const on = (t: number, off: number): P3 => [0, n0[1] + N.len * t * rise - off * fwd, n0[2] + N.len * t * fwd + off * rise];
  const neck: P3[] = [n0, on(0.36, N.curve * 0.9), on(0.7, N.curve * 0.55), on(1, 0)];
  const nr = (t: number) => lerp(N.r0, N.r1, Math.pow(t, 0.72));
  const S = [0, 0.3, 0.6, 0.88];
  for (let i = 0; i < 3; i++) body.push(boneP(neck[i]!, neck[i + 1]!, nr([0, 0.36, 0.7][i]!), nr([0.36, 0.7, 1][i]!), i ? 0.05 : 0.14, Tag.Neck, S[i]!, S[i + 1]!));
  const h = g.head, hd = neck[3]!, ct = Math.cos(h.tilt), st = Math.sin(h.tilt);
  /** Head frame to body frame: side, along the snout, up. */
  const H = (x: number, f: number, u: number): P3 => [x, hd[1] - f * st + u * ct, hd[2] + f * ct + u * st];
  const R = h.r, L = h.long;
  body.push(eggP(H(0, R * 0.25, 0), [R * h.wide * 1.05, R, R * 1.25], 0.06, Tag.Head, h.tilt));
  const deep = h.deep * R, wide = h.wide * R;
  if (h.kind === 'beak') {
    body.push(boneP(H(0, R * 0.5, -R * 0.1), H(0, R + (L - R) * 0.25, -R * 0.22), R * 0.72, deep * 0.62, 0.05, Tag.Head));
  } else {
    const flat = h.kind === 'flat', blunt = h.kind === 'blunt';
    // Upper jaw, nose, lower jaw, cheeks.
    body.push(boneP(H(0, R * 0.5, -R * 0.08), H(0, L - deep * 0.5, -R * 0.3), R * 0.72, deep * (blunt ? 0.78 : flat ? 0.42 : 0.5), 0.05, Tag.Head));
    body.push(eggP(H(0, L - deep * 0.62, -R * 0.27), [wide * (flat ? 0.72 : blunt ? 0.8 : 0.52), deep * (blunt ? 0.72 : 0.5), deep * 0.72], 0.04, Tag.Head, h.tilt));
    body.push(boneP(H(0, R * 0.1, -R * 0.55), H(0, L - deep * 0.75, -R * 0.36 - deep * 0.42), R * 0.5, deep * 0.3, 0.035, Tag.Head));
    if (flat) body.push(eggP(H(0, L * 0.5, -R * 0.28), [wide * 0.78, deep * 0.5, L * 0.5], 0.05, Tag.Head, h.tilt));
  }
  body.push(eggP(H(wide * 0.55, R * 0.15, -R * 0.3), [R * 0.36, R * 0.55, R * 0.62], 0.05, Tag.Head, h.tilt, true));

  // Tail.
  const T = g.tail;
  const t0: P3 = [0, yR + ry * (biped ? 0.05 : 0.35), zR * 0.8 - g.T * 0.2];
  const tc = Math.cos(T.up), ts = Math.sin(T.up);
  const tailAt = (t: number): P3 => [0, t0[1] + T.len * t * ts + T.len * 0.18 * t * t * (T.r > 0.08 ? -0.5 : -1), t0[2] - T.len * t * tc];
  if (!arch) body.push(eggP([0, t0[1] - 0.02, t0[2] + 0.02], [T.r * 0.8 + 0.035, T.r + 0.05, 0.1], 0.13));
  for (let i = 0; i < 4; i++) body.push(boneP(tailAt(i / 4), tailAt((i + 1) / 4), lerp(T.r, Math.max(0.012, T.r * 0.14), i / 4), lerp(T.r, Math.max(0.012, T.r * 0.14), (i + 1) / 4), i ? 0.02 : 0.12, Tag.Tail, i / 4, (i + 1) / 4));
  if (T.tip === 'club') body.push(eggP(tailAt(1), [T.r * 0.9 + 0.03, T.r * 0.75 + 0.02, T.r * 1.1 + 0.05], 0.04, Tag.Tail));

  // Legs.
  const legs: Leg[] = [];
  const rows = g.rows;
  for (let i = 0; i < rows; i++) for (const m of [-1, 1]) {
    const t = biped ? 0.5 : i / (rows - 1), rear = biped || t > 0.6;
    const y = lerp(hF, hR, t), z = biped ? -0.02 : lerp(zF * 0.86, zR * 0.9, t);
    const w = lerp(cx, rx, t) * (arch ? 0.8 : 0.66);
    const prims: Prim[] = [];
    let hip: P3, knee: P3, ank: P3, foot: P3, curl = 0.9;
    const J = (a: P3, b: P3, ra: number, rb: number, k = 0.03, s = 0) => prims.push(boneP(a, b, ra, rb, k, 0, s, s + 1));
    if (g.leg === 'hoof') {
      hip = [m * w, y, z];
      if (rear) { knee = [m * (w + 0.015), y * 0.66, z + 0.095]; ank = [m * (w + 0.005), y * 0.42, z - 0.085]; foot = [m * w, 0, z - 0.03]; curl = 0.55; }
      else { knee = [m * (w + 0.01), y * 0.64, z - 0.075]; ank = [m * w, y * 0.36, z - 0.015]; foot = [m * w, 0, z + 0.005]; curl = 1.15; }
      J(hip, knee, (rear ? 0.108 : 0.092) * th, 0.057 * th);
      J(knee, ank, 0.052 * th, 0.031 * th, 0.03, 1);
      const fet: P3 = [foot[0], 0.095, foot[2] - 0.012];
      prims.push(eggP(ank, [0.034 * th, 0.05, 0.038 * th], 0.02));
      J(ank, fet, 0.029 * th, 0.024 * th, 0.02, 2);
      J(fet, [foot[0], 0.025, foot[2] + 0.028], 0.029 * th, 0.034 * th, 0.02, 2);
    } else if (g.leg === 'paw') {
      const f = biped ? 1.25 : 1;
      hip = [m * w, y, z];
      if (rear) { knee = [m * (w + 0.02), y * 0.6, z + 0.13 * f]; ank = [m * (w + 0.01), y * 0.27, z - 0.12]; foot = [m * (w + 0.01), 0, z + 0.03]; curl = 0.8; }
      else { knee = [m * (w + 0.02), y * 0.6, z - 0.1]; ank = [m * (w + 0.005), y * 0.17, z + 0.0]; foot = [m * w, 0, z + 0.04]; curl = 0.9; }
      J(hip, knee, (rear ? 0.118 : 0.1) * th, 0.064 * th);
      J(knee, ank, 0.058 * th, 0.034 * th, 0.03, 1);
      J(ank, [foot[0], 0.045, foot[2] - 0.01], 0.034 * th, 0.034 * th, 0.03, 2);
      prims.push(eggP([foot[0], 0.034, foot[2] + 0.015], [0.05 * th, 0.036, 0.062 * th], 0.03));
      const toes = biped ? 3 : 4;
      for (let k = 0; k < toes; k++) {
        const a = (k / (toes - 1) - 0.5) * (biped ? 1.25 : 0.85), l = biped ? 0.17 : 0.07 * th;
        prims.push(boneP([foot[0] + Math.sin(a) * 0.03, 0.034, foot[2] + 0.03], [foot[0] + Math.sin(a) * l, 0.022, foot[2] + 0.03 + Math.cos(a) * l], 0.025 * Math.sqrt(th), 0.02 * Math.sqrt(th), 0.012, 0, 2, 3));
      }
    } else if (g.leg === 'column') {
      hip = [m * w, y, z];
      const b = rear ? 0.05 : -0.045;
      knee = [m * (w + 0.015), y * 0.52, z + b]; ank = [m * (w + 0.005), y * 0.17, z - b * 0.4]; foot = [m * w, 0, z];
      curl = 0.5;
      J(hip, knee, 0.072 * th, 0.052 * th, 0.06);
      J(knee, ank, 0.052 * th, 0.045 * th, 0.03, 1);
      J(ank, [foot[0], 0.05, foot[2] + 0.01], 0.045 * th, 0.05 * th, 0.03, 2);
      prims.push(eggP([foot[0], 0.03, foot[2] + 0.012], [0.056 * th, 0.05, 0.062 * th], 0.03));
    } else if (g.leg === 'sprawl') {
      hip = [m * w, y, z];
      const out = 0.24, f = rear ? -1 : 1;
      knee = [m * (w + out), y + 0.02, z - 0.05 * f]; ank = [m * (w + out + 0.045), 0.075, z + 0.045 * f]; foot = [m * (w + out + 0.07), 0, z + 0.09];
      curl = 0.5;
      J(hip, knee, 0.066 * th, 0.047 * th, 0.05);
      J(knee, ank, 0.046 * th, 0.03 * th, 0.03, 1);
      prims.push(eggP([foot[0], 0.026, foot[2] - 0.01], [0.042, 0.026, 0.05], 0.03));
      for (let k = 0; k < 4; k++) {
        const a = (k / 3 - 0.5) * 1.7 + m * 0.35;
        prims.push(boneP([foot[0], 0.026, foot[2]], [foot[0] + Math.sin(a) * 0.1, 0.014, foot[2] + Math.cos(a) * 0.1], 0.018, 0.011, 0.015, 0, 2, 3));
      }
    } else {
      const a = (t - 0.5) * -1.5, sx = Math.cos(a) * m, sz = Math.sin(a), o = 1 - 0.18 * Math.abs(t - 0.5);
      hip = [m * w, y, z];
      knee = [hip[0] + sx * 0.27 * o, y + 0.12, z + sz * 0.24]; ank = [hip[0] + sx * 0.44 * o, y * 0.62, z + sz * 0.42]; foot = [hip[0] + sx * 0.52 * o, 0, z + sz * 0.52];
      curl = 0;
      J(hip, knee, 0.046 * th, 0.054 * th, 0.02);
      J(knee, ank, 0.046 * th, 0.026 * th, 0.012, 1);
      J(ank, foot, 0.03 * th, 0.01, 0.008, 2);
    }
    // Walk: each side ripples forward from the back. Run: hind pair, then front pair.
    const side = m > 0 ? 0.5 : 0;
    const walk = arch ? ((i + (m > 0 ? 1 : 0)) % 2) * 0.5 + i * 0.04 : biped ? side : rows === 2 ? side + (rear ? 0 : 0.75) : side + (1 - t) * 0.66;
    const run = arch ? walk : biped ? side : sprawl ? ((i + (m > 0 ? 1 : 0)) % 2) * 0.5 : (rear ? 0 : rows > 2 && i === 1 ? 0.28 : 0.52) + (m > 0 ? 0.1 : 0);
    legs.push({ hip, knee, ank, foot, prims, walk: walk % 1, run: run % 1, curl, reach: Math.hypot(knee[0] - hip[0], knee[1] - hip[1], knee[2] - hip[2]) });
  }
  const blendR = arch ? 0.02 : sprawl ? 0.06 : 0.1;

  // The field, evaluated with only the parts that matter in each block.
  let act: Prim[] = body, actL: number[] = legs.map((_, i) => i), fat = 0;
  const allL = actL;
  const sockets: { p: P3; r: number }[] = [];
  const legD = (i: number, x: number, y: number, z: number) => {
    let d = 1e3;
    for (const p of legs[i]!.prims) d = smin(d, dist(p, x, y, z), p.k);
    return d;
  };
  const bodyD = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (let i = 0; i < act.length; i++) d = smin(d, dist(act[i]!, x, y, z), act[i]!.k);
    for (const s of sockets) {
      const e = Math.hypot(Math.abs(x) - s.p[0], y - s.p[1], z - s.p[2]) - s.r * 1.1;
      if (e < 0.05) d = -smin(-d, e, s.r * 0.6);
    }
    return d;
  };
  const sdf = (x: number, y: number, z: number) => {
    let d = bodyD(x, y, z);
    for (const i of actL) {
      const l = legs[i]!, q = legD(i, x, y, z);
      const w = 1 - smoothstep(0.35, 1.05, Math.hypot(x - l.hip[0], y - l.hip[1], z - l.hip[2]) / l.reach);
      d = smin(d, q, 0.006 + blendR * w);
    }
    return d - fat;
  };
  /** First surface point from inside along a ray. */
  const hit = (o: P3, d: P3, far = 2): P3 => {
    const l = Math.hypot(...d), u: P3 = [d[0] / l, d[1] / l, d[2] / l];
    let a = 0, b = 0.02;
    while (b < far && bodyD(o[0] + u[0] * b, o[1] + u[1] * b, o[2] + u[2] * b) < 0) { a = b; b += 0.03; }
    for (let i = 0; i < 9; i++) {
      const c = (a + b) / 2;
      if (bodyD(o[0] + u[0] * c, o[1] + u[1] * c, o[2] + u[2] * c) < 0) a = c; else b = c;
    }
    return [o[0] + u[0] * a, o[1] + u[1] * a, o[2] + u[2] * a];
  };

  // Eyes sit where the skull lets them.
  const E = g.eyes, eyes: { p: P3; r: number }[] = [];
  const eyeDir: P3 = [1, 0.12, E.fore * 1.1];
  for (let i = 0; i < E.pairs; i++) {
    const r = E.r * [1, 0.66, 0.5][i]!;
    const f = R * (0.42 + i * 0.52), u = R * (0.36 - i * 0.02);
    if (E.stalk > 0) {
      const b = hit(H(0, R * 0.2, 0), [0.6 + i * 0.55, 0.75, 0.6]);
      eyes.push({ p: [b[0] + 0.02 + i * 0.05, b[1] + E.stalk * (1 - i * 0.3), b[2] + 0.02], r });
      body.push(boneP([b[0] * 0.8, b[1] - 0.02, b[2] - 0.02], [b[0] + 0.02 + i * 0.05, b[1] + E.stalk * (1 - i * 0.3) - r, b[2] + 0.02], 0.022, 0.017, 0.03, Tag.Head, 0, 0, true));
      continue;
    }
    const a = H(0, f - i * R * 0.1, u), dir = H(1, E.fore * 1.0, 0.22);
    const s = hit(a, [dir[0], dir[1] - hd[1], dir[2] - hd[2]]);
    const k = Math.hypot(s[0], s[1] - a[1], s[2] - a[2]), q = (k - r * 0.55) / k;
    eyes.push({ p: [s[0] * q, a[1] + (s[1] - a[1]) * q, a[2] + (s[2] - a[2]) * q], r });
  }
  if (!E.stalk) for (const e of eyes) {
    body.push(eggP([e.p[0] + e.r * 0.12, e.p[1] + e.r * 1.15 * ct, e.p[2] + e.r * 0.2], [e.r * 0.95, e.r * 0.5, e.r * 1.7], e.r * 0.8, Tag.Head, h.tilt * 0.8, true));
    sockets.push({ p: e.p, r: e.r });
  }

  const upBox = (): [P3, P3] => {
    let x = Math.max(cx + 0.06, bx * (g.dome ? 1.45 : 1) + 0.06, rx + 0.06, cx * 0.7 + 0.08 * th + 0.12, rx * 0.72 + 0.09 * th + 0.11), y = Math.max(yF + cy * (1 + g.hump), yM + by * (g.dome ? 1.6 : 1), hd[1] + R) + 0.09, zb = Math.min(tailAt(1)[2] - T.r * 1.3 - 0.14, zR * 0.94 - 0.14 * th - 0.13), zf = Math.max(H(0, L, 0)[2], hd[2] + R) + 0.07;
    for (const l of legs) for (const p of [l.knee, l.foot]) { x = Math.max(x, Math.abs(p[0]) + 0.11); zf = Math.max(zf, p[2] + 0.13); zb = Math.min(zb, p[2] - 0.13); }
    for (const e of eyes) y = Math.max(y, e.p[1] + 0.05);
    if (g.arms && arch) { x += 0.05; zf += 0.05; }
    return [[-x, -0.09, zb], [x, y, zf]];
  };
  const [min, max] = upBox();

  const rigAt = (x: number, y: number, z: number, out: number[]) => {
    let li = 0, ld = 1e3;
    for (const i of actL.length ? actL : allL) {
      const d = legD(i, x, y, z);
      if (d < ld) { ld = d; li = i; }
    }
    let bd = 1e3;
    for (const p of act) bd = Math.min(bd, dist(p, x, y, z));
    let best = 1e3, t = 0;
    for (const p of legs[li]!.prims) {
      if (p.egg) continue;
      const d = dist(p, x, y, z);
      if (d < best) { best = d; t = lerp(p.s0, p.s1, paramOf(p, x, y, z)); }
    }
    out[0] = li; out[1] = t;
    out[2] = smoothstep(-0.05, 0.06, bd - ld) * (arch ? 1 : smoothstep(legs[li]!.hip[1] * (sprawl ? 1.25 : 1.06), legs[li]!.hip[1] * (sprawl ? 1 : 0.8), y + (sprawl ? 0 : 0)));
    if (sprawl) out[2] = smoothstep(-0.03, 0.05, bd - ld);
    out[3] = 0;
  };
  const bitAt = (x: number, y: number, z: number, out: number[]) => {
    const d = [1e3, 1e3, 1e3, 1e3];
    let ns = 0, nb = 1e3, tt = 0;
    for (const p of act) {
      const q = dist(p, x, y, z);
      if (q < d[p.tag]!) { d[p.tag] = q; if (p.tag === Tag.Tail && !p.egg) tt = lerp(p.s0, p.s1, paramOf(p, x, y, z)); }
      if (p.tag === Tag.Neck && q < nb) { nb = q; ns = lerp(p.s0, p.s1, paramOf(p, x, y, z)); }
    }
    const headish = smoothstep(-0.03, 0.03, d[1]! - d[2]!);
    const s = lerp(ns, 1, d[2]! < 900 ? headish : 0);
    const front = Math.min(d[1]!, d[2]!);
    out[0] = s * smoothstep(-0.05, 0.05, d[0]! - front);
    out[1] = tt * smoothstep(-0.03, 0.03, d[0]! - d[3]!);
    out[2] = 0;
    out[3] = g.dome > 0 && d[0]! < front && y > yM - by * 0.45 && out[1]! < 0.05 ? Mat.Shell : 0;
  };

  const job = (cell: number, extraFat: number, lo: P3, hi: P3, skip?: SdfJob['skip']): SdfJob => {
    const memo = new Map<number, { b: Prim[]; l: number[] }>();
    return {
      sdf, min: lo, max: hi, cell: [cell, cell, cell], skip,
      enter(block, x, y, z, r) {
        fat = extraFat;
        if (r > 0) {
          const b = body.filter((p) => dist(p, x, y, z) < r + p.k + 0.02), l = allL.filter((i) => legD(i, x, y, z) < r + 0.12);
          memo.set(block, { b, l });
          act = b; actL = l;
        } else {
          const m = block >= 0 ? memo.get(block) : undefined;
          act = m ? m.b : body; actL = m ? m.l : allL;
        }
      },
      attrs: { aRig: { size: 4, at: rigAt }, aBit: { size: 4, at: bitAt } },
    };
  };
  const reset = () => { act = body; actL = allL; fat = 0; };

  /** Horn, hair, claws and everything else that is not flesh. `q` is 1 up close, 0 further off, -1 on the horizon. */
  const trim = (q: number): Parts => {
    reset();
    const P = new Parts(), hb = (m: number) => () => [1, 0, 0, m] as const;
    const fine = q > 0, sides = fine ? 7 : q < 0 ? 3 : 4, seg = fine ? 9 : q < 0 ? 2 : 4;
    for (const e of eyes) for (const m of [-1, 1]) if (q >= 0 && (fine || e.r > 0.02)) P.ball([e.p[0] * m, e.p[1], e.p[2]], e.r * (fine ? 1 : 1.15), fine ? 9 : 3, NORIG, [1, 0, 0, Mat.Eye]);
    const curve = (n: number, f: (t: number) => P3) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    if (h.kind === 'beak') {
      const a = R + (L - R) * 0.2, hook = deep * 0.5;
      const w = deep * 0.66;
      P.tube(curve(seg, (t) => H(0, lerp(a * 0.75, L, t), -R * 0.12 + deep * 0.18 * Math.sin(t * 2.4) - hook * t * t * t)), curve(seg, (t) => [w * Math.pow(1 - t, 0.62) + 0.003, 0, 0]).map((p) => p[0]), sides + 2, hb(Mat.Horn));
      P.tube(curve(seg, (t) => H(0, lerp(a * 0.7, L * 0.88, t), -R * 0.36 - deep * 0.12 + deep * 0.1 * t)), curve(seg, (t) => [w * 0.72 * Math.pow(1 - t, 0.7) + 0.002, 0, 0]).map((p) => p[0]), sides + 1, hb(Mat.Horn));
    }
    const K = g.horn, k = K.len;
    if (K.kind !== 'none') {
      const root = hit(H(0, R * 0.1, 0), [0.5, 0.95 * ct + 0.1, 0.95 * st - 0.25]);
      const rr = Math.min(R * 0.24, 0.02 + k * 0.07);
      const pair = (f: (t: number) => P3, taper = 1, n = seg + 2) => {
        for (const m of [-1, 1]) P.tube(curve(n, (t) => { const p = f(t); return [(root[0] + p[0]) * m, root[1] + p[1] - rr * 0.6, root[2] + p[2]]; }), curve(n, (t) => [rr * (1 - t * 0.93 * taper) * (1 + (fine ? 0.07 * Math.cos(t * 70) : 0)), 0, 0]).map((p) => p[0]), sides, hb(Mat.Horn));
      };
      if (K.kind === 'straight') pair((t) => [k * 0.22 * t, k * t, -k * 0.45 * t + k * 0.12 * t * t]);
      else if (K.kind === 'curl') pair((t) => [k * 0.55 * Math.sin(t * 2.5), k * 0.85 * t, -k * 0.6 * Math.sin(t * 3.6)]);
      else if (K.kind === 'ram') pair((t) => { const a = t * 5.2; return [k * (0.12 + 0.28 * t), k * 0.36 * Math.sin(a) * (1 - t * 0.35), -k * 0.36 * (1 - Math.cos(a)) * (1 - t * 0.35)]; }, 0.85, fine ? 18 : 7);
      else if (K.kind === 'fan') {
        // A thin display crest over the skull.
        const n = fine ? 7 : 4;
        for (let i = 0; i < n; i++) {
          const a = lerp(0.9, 2.6, i / (n - 1)), l = k * (0.75 + 0.35 * Math.sin((i / (n - 1)) * Math.PI)), b = H(0, R * 0.2, R * 0.7);
          P.leaf(b, [0, b[1] + Math.sin(a - h.tilt * 0.6) * l, b[2] + Math.cos(a - h.tilt * 0.6) * l], [0, Math.cos(a), -Math.sin(a)], k * 0.5, 0.007, fine ? 5 : 2, () => [1, 0, 0, Mat.Show], (t) => 0.35 + 0.75 * Math.sqrt(t) - 0.55 * t * t * t);
        }
      } else if (K.kind === 'nose') {
        const b = H(0, L * 0.72, 0), s = hit(b, [0, ct, st]);
        P.tube(curve(seg, (t) => [0, s[1] - 0.02 + k * t * ct * 0.95 + k * 0.1 * t, s[2] + k * t * st - k * 0.3 * t * t]), curve(seg, (t) => [Math.min(deep * 0.5, 0.03 + k * 0.12) * (1 - t * 0.95), 0, 0]).map((p) => p[0]), sides, hb(Mat.Horn));
        const s2 = hit(H(0, L * 0.4, 0), [0, ct, st]);
        P.tube(curve(seg, (t) => [0, s2[1] - 0.02 + k * 0.5 * t, s2[2] - k * 0.1 * t * t]), curve(seg, (t) => [Math.min(deep * 0.4, 0.02 + k * 0.08) * (1 - t * 0.95), 0, 0]).map((p) => p[0]), sides, hb(Mat.Horn));
      } else if (K.kind === 'antler') {
        const beam = (t: number): P3 => [k * (0.75 * t - 0.12 * t * t), k * (1.25 * t - 0.15 * t * t), k * (-0.65 * t + 0.75 * t * t)];
        pair(beam, 0.8);
        for (const [t, l, dx, dz] of [[0.18, 0.4, 0.1, 0.9], [0.45, 0.42, -0.1, 0.8], [0.7, 0.36, 0.35, -0.5]] as const) for (const m of [-1, 1]) {
          const b = beam(t);
          P.tube(curve(fine ? 5 : 2, (u) => [(root[0] + b[0] + dx * k * l * u) * m, root[1] + b[1] + k * l * u * (0.5 + 0.5 * u) - rr * 0.6, root[2] + b[2] + dz * k * l * u * (1 - 0.35 * u)]), curve(fine ? 5 : 2, (u) => [rr * 0.62 * (1 - u * 0.9), 0, 0]).map((p) => p[0]), sides - 1, hb(Mat.Horn));
        }
      }
    }
    if (g.ears.len > 0) {
      const l = g.ears.len, round = g.ears.kind === 'round';
      const root = hit(H(0, -R * 0.3, 0), [1, round ? 0.45 : 1.05, -0.1]);
      for (const m of [-1, 1]) {
        const a: P3 = [root[0] * 0.92 * m, root[1] - 0.008, root[2]];
        const tip: P3 = round ? [a[0] + l * 0.85 * m, a[1] + l * (g.trunk ? -0.35 : 0.55), a[2] - l * 0.35] : [a[0] + l * 0.42 * m, a[1] + l * 0.88, a[2] - l * 0.28];
        P.leaf(a, tip, round ? [0, 1, 0.45] : [0.75, -0.2 * m, 0.75 * m], l * (round ? 1.15 : 0.44), 0.008, fine ? 7 : 3, (_, b) => [1, 0, 0, !round && b === m > 0 ? Mat.Pink : 0], (t) => (round ? 0.5 + 0.55 * Math.sin(t * 2.6) : Math.sin(Math.PI * Math.pow(t, 0.62) * 0.96) + 0.18 * (1 - t)), 0.35 * (round ? 0.3 : 1));
      }
    }
    if (g.trunk > 0) {
      const a = H(0, L * 0.72, -R * 0.2), n = fine ? 22 : 8;
      P.tube(curve(n, (t) => [0, a[1] - g.trunk * t * (1 - 0.06 * t), a[2] + g.trunk * (0.28 * t - 0.42 * t * t + 0.2 * t * t * t)]), curve(n, (t) => [lerp(deep * 0.62, 0.032, Math.pow(t, 0.7)) * (1 + (fine ? 0.03 * Math.cos(t * 130) : 0)), 0, 0]).map((p) => p[0]), fine ? 12 : 6, (t) => [1, 0, t + 0.01, 0]);
    }
    if (g.tusk > 0) for (const m of [-1, 1]) {
      const b = g.trunk ? H(wide * 0.5 * m, L * 0.6, -R * 0.55) : H(wide * 0.3 * m, L * 0.8, -R * 0.42), l = g.tusk, big = g.trunk > 0;
      P.tube(curve(seg, (t) => (big ? [b[0] + m * l * 0.22 * t, b[1] - l * (0.7 * t - 0.65 * t * t), b[2] + l * 0.85 * t] : [b[0], b[1] - l * t, b[2] - l * 0.25 * t * t])), curve(seg, (t) => [(big ? 0.034 : 0.016) * (1 - 0.9 * t), 0, 0]).map((p) => p[0]), sides - 1, hb(Mat.Horn));
    }
    if (g.frill > 0) {
      const n = fine ? 15 : 7, c = H(0, -R * 0.35, 0), l = R * 1.9 * g.frill;
      for (let i = 0; i < n; i++) {
        const a = lerp(-0.55, Math.PI + 0.55, i / (n - 1)), ca = Math.cos(a), sa = Math.sin(a);
        P.leaf([ca * R * 0.55, c[1] + sa * R * 0.5, c[2]], [ca * l, c[1] + sa * l * 0.95, c[2] - l * 0.38], [-sa, ca, 0], l * 0.5, 0.012, fine ? 5 : 2, () => [1, 0, 0, Mat.Show], (t) => 0.4 + t * 0.75 - 0.6 * Math.max(0, t - 0.72));
      }
    }
    // Along the spine.
    const spine = (t: number): { p: P3; b: readonly number[] } => {
      // t: 0 at the head end, 1 at the hips.
      if (t < 0.3 && N.len > 0.3) {
        const u = 1 - t / 0.3, i = Math.min(2, Math.floor(u * 3)), f = u * 3 - i, a = neck[i]!, b = neck[i + 1]!;
        const o: P3 = [0, lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
        return { p: hit(o, [0, fwd, -rise]), b: [lerp(S[i]!, S[i + 1]!, f), 0, 0, 0] };
      }
      const z = lerp(zF * 0.85, zR * 0.95, N.len > 0.3 ? (t - 0.3) / 0.7 : t);
      return { p: hit([0, lerp(yF, yR, (zF - z) / g.T), z], [0, 1, 0]), b: [0, 0, 0, 0] };
    };
    const D = g.backLen;
    if (g.back === 'mane') {
      const n = fine ? 96 : 20;
      for (let i = 0; i < n; i++) {
        const t = rng.range(0, g.arche === 'heavy' ? 0.62 : 0.42), a = spine(t), l = D * (0.1 + 0.05 * rng.next()) * (0.75 + 0.5 * Math.sin((t / 0.45) * 2.4)) * (g.arche === 'hopper' ? 0.6 : 1), x = rng.range(-1, 1);
        P.leaf([x * 0.022, a.p[1] - 0.018, a.p[2] + rng.range(-0.01, 0.01)], [x * (0.03 + l * 0.75), a.p[1] + l * (0.5 - Math.abs(x) * 0.75), a.p[2] - l * 0.6], [0.3, 0, 1], fine ? 0.03 : 0.09, 0.004, 3, (u) => [a.b[0]!, 0, 0, Mat.Hair + u * 0.01], (u) => 1 - u * 0.9);
      }
    } else if (g.back !== 'none') {
      const n = g.back === 'sail' ? (fine ? 26 : 10) : g.back === 'plates' ? 11 : 13;
      for (let i = 0; i < n; i++) {
        const t = lerp(N.len > 0.5 ? 0.12 : 0.24, 1, i / (n - 1)), a = spine(t), b = Math.sin(Math.PI * (0.1 + 0.85 * (i / (n - 1))));
        if (g.back === 'spines') {
          const l = D * 0.24 * b + 0.03;
          for (const m of g.dome ? [-1, 0, 1] : [0]) {
            const q0 = m ? hit([0, yM, a.p[2]], [m, 0.9, 0]) : a.p;
            P.tube(curve(fine ? 5 : 2, (u) => [q0[0] + m * l * 0.6 * u, q0[1] - 0.02 + l * u, q0[2] - l * 0.75 * u * u]), curve(fine ? 5 : 2, (u) => [(0.012 + l * 0.085) * (1 - 0.93 * u), 0, 0]).map((p) => p[0]), sides - 1, () => [a.b[0]!, 0, 0, Mat.Horn]);
          }
        } else if (g.back === 'plates') {
          const l = D * 0.3 * b + 0.04, m = i % 2 ? 1 : -1;
          P.leaf([m * 0.03, a.p[1] - 0.03, a.p[2]], [m * (0.03 + l * 0.22), a.p[1] + l, a.p[2] - l * 0.12], [0, 0, 1], l * 0.95, 0.018, fine ? 7 : 3, () => [a.b[0]!, 0, 0, Mat.Show], (u) => 0.5 + 0.9 * u - 1.32 * u * u * u);
        } else {
          const l = D * 0.42 * b + 0.02, a2 = spine(Math.min(1, t + 0.8 / n));
          P.leaf([0, a.p[1] - 0.03, a.p[2]], [0, a.p[1] + l, a.p[2] - l * 0.3], [0, (a2.p[1] - a.p[1]) * 9, a2.p[2] - a.p[2]], (g.T * 2.1) / n + 0.02, 0.006, fine ? 6 : 2, () => [a.b[0]!, 0, 0, Mat.Show], (u) => 1 - 0.55 * u * u * u);
        }
      }
    }
    if (T.tip === 'tuft') {
      const n = fine ? 30 : 7, l = clamp(T.len * 0.35, 0.09, 0.22);
      for (let i = 0; i < n; i++) {
        const u = rng.range(0.82, 1), b = tailAt(u), a = rng.range(0, TAU);
        P.leaf(b, [b[0] + Math.cos(a) * l * 0.28, b[1] + Math.sin(a) * l * 0.25 + l * ts * 0.8 - l * 0.3, b[2] - l * 0.85 * tc], [Math.sin(a), Math.cos(a), 0], fine ? 0.026 : 0.06, 0.003, 3, () => [0, u, 0, Mat.Hair], (v) => 0.6 + 0.4 * v - 0.9 * v * v);
      }
    } else if (T.tip === 'fan') {
      const n = fine ? 11 : 5, l = clamp(T.len * 0.75, 0.16, 0.36);
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * 2.1, b = tailAt(0.86);
        P.leaf(b, [b[0] + Math.sin(a) * l, b[1] + l * (0.45 + ts * 0.6) * Math.cos(a) + 0.02, b[2] - l * Math.cos(a) * 0.85], [Math.cos(a), 0, Math.sin(a)], l * 0.42, 0.005, fine ? 5 : 2, (t) => [0, 0.86 + t * 0.1, 0, Mat.Show], (t) => 0.3 + 0.9 * t - 0.7 * t * t * t);
      }
    } else if (T.tip === 'blade') {
      const b = tailAt(0.72), e = tailAt(1), l = clamp(T.len * 0.3, 0.08, 0.2);
      for (const m of [-1, 1]) P.leaf(b, [0, e[1] + m * l * 0.7, e[2] - l * 0.6], [0, 0.4 * m, -1], l * 0.8, 0.008, fine ? 6 : 3, (t) => [0, 0.8 + 0.2 * t, 0, Mat.Show], (t) => Math.sin(Math.PI * Math.pow(t, 0.8) * 0.93) + 0.15);
    }
    // Hooves and claws.
    legs.forEach((l, i) => {
      const rig = [i, 3, 1, 0] as const, f = l.foot;
      if (g.leg === 'hoof') {
        const w = 0.04 * Math.sqrt(th) * (th > 1.2 ? 1.2 : 1);
        P.tube([[f[0], 0.068, f[2] + 0.008], [f[0], 0.03, f[2] + 0.024], [f[0], -0.012, f[2] + 0.036]], [w * 0.8, w, w * 1.2], fine ? 10 : 5, () => [0, 0, 0, Mat.Claw], rig);
      } else if (fine && (g.leg === 'paw' || g.leg === 'sprawl')) {
        const toes = biped ? 3 : 4, m = Math.sign(f[0]);
        for (let j = 0; j < toes; j++) {
          const a = g.leg === 'sprawl' ? (j / 3 - 0.5) * 1.7 + m * 0.35 : (j / (toes - 1) - 0.5) * (biped ? 1.25 : 0.85);
          const d = g.leg === 'sprawl' ? 0.1 : biped ? 0.17 : 0.07 * th, o = g.leg === 'sprawl' ? 0 : 0.03, len = biped ? 0.06 : 0.032;
          P.tube([0, 0.5, 1].map((t) => [f[0] + Math.sin(a) * (d + len * t), 0.026 - 0.022 * t * t, f[2] + o + Math.cos(a) * (d + 0.008 + len * t)] as P3), [0.012, 0.009, 0.002], 5, () => [0, 0, 0, Mat.Claw], rig);
        }
      } else if (fine && g.leg === 'column') for (let j = 0; j < 4; j++) {
        const a = (j / 3 - 0.5) * 1.9;
        P.ball([f[0] + Math.sin(a) * 0.053 * th, 0.022, f[2] + 0.012 + Math.cos(a) * 0.056 * th], 0.012 * th, 4, rig, [0, 0, 0, Mat.Claw]);
      }
    });
    if (g.arms > 0) {
      const l = g.arms;
      for (const m of [-1, 1]) {
        if (arch) {
          // Claws, one always bigger than is strictly necessary.
          const big = (m > 0 ? 1.25 : 0.85) * l, a: P3 = [m * cx * 0.62, yF, zF + 0.04];
          const el: P3 = [a[0] + m * 0.2, a[1] + 0.05, a[2] + 0.14], w: P3 = [a[0] + m * 0.1, a[1] + 0.02, a[2] + 0.32];
          P.tube([a, [(a[0] + el[0]) / 2, (a[1] + el[1]) / 2 + 0.02, (a[2] + el[2]) / 2], el, [(w[0] + el[0]) / 2, w[1] + 0.03, (w[2] + el[2]) / 2], w], [0.04, 0.045, 0.036, 0.045, 0.04].map((v) => v * big), sides, () => [0, 0, 0, 0]);
          const c = (t: number, k0: number): P3 => [w[0] - m * (0.13 * t * big - k0 * 0.06 * Math.sin(t * 3.1) * big), w[1] - 0.01, w[2] + 0.19 * t * big];
          P.tube(curve(seg, (t) => c(t, 1.3)), curve(seg, (t) => [(0.05 + 0.055 * Math.sin(t * 2.4)) * big * (1 - t * 0.82), 0, 0]).map((p) => p[0]), sides + 1, () => [0, 0, 0, Mat.Show]);
          P.tube(curve(seg, (t) => c(t * 0.92, -0.75)), curve(seg, (t) => [(0.03 + 0.02 * Math.sin(t * 2.4)) * big * (1 - t * 0.86), 0, 0]).map((p) => p[0]), sides, () => [0, 0, 0, Mat.Show]);
        } else {
          const a: P3 = [m * cx * 0.78, yF - cy * 0.35, zF * 0.95], e: P3 = [a[0] + m * 0.03, a[1] - 0.12 * l, a[2] - 0.05], w: P3 = [a[0] - m * 0.01, a[1] - 0.15 * l, a[2] + 0.1 * l];
          P.tube([[a[0] * 0.8, a[1] + 0.02, a[2]], a, e, [(e[0] + w[0]) / 2, (e[1] + w[1]) / 2, (e[2] + w[2]) / 2], w], [0.04, 0.045, 0.03, 0.026, 0.018], sides, () => [0, 0, 0, 0]);
          for (let j = -1; j <= 1; j++) P.tube([w, [w[0] + j * 0.02, w[1] - 0.02, w[2] + 0.035], [w[0] + j * 0.026, w[1] - 0.05, w[2] + 0.045]], [0.013, 0.01, 0.002], 4, () => [0, 0, 0, Mat.Claw]);
        }
      }
    }
    return P;
  };

  const join = (flesh: THREE.BufferGeometry[], P: Parts): THREE.BufferGeometry => {
    const out = new THREE.BufferGeometry(), idx: number[] = [];
    let n = 0;
    for (const f of flesh) {
      const ix = f.index!.array;
      for (let i = 0; i < ix.length; i++) idx.push(ix[i]! + n);
      n += f.getAttribute('position').count;
    }
    for (const i of P.idx) idx.push(i + n);
    for (const [name, size, more] of [['position', 3, P.pos], ['normal', 3, P.nrm], ['aRig', 4, P.rig], ['aBit', 4, P.bit]] as const) {
      const a = new Float32Array(n * size + more.length);
      let o = 0;
      for (const f of flesh) {
        a.set(f.getAttribute(name).array as Float32Array, o);
        o += f.getAttribute(name).array.length;
      }
      a.set(more, o);
      out.setAttribute(name, new THREE.BufferAttribute(a, size));
    }
    for (const f of flesh) f.dispose();
    out.setIndex(idx);
    return out;
  };

  // The face gets a finer mesh than the rest, overlapping a little at the neck.
  const tip = H(0, L, 0);
  const lo: P3 = [-R * 1.5 - 0.03, Math.min(tip[1], hd[1]) - R * 1.35, hd[2] - R * 1.2], hi: P3 = [R * 1.5 + 0.03, hd[1] + R * 1.6 + 0.03, Math.max(tip[2], hd[2] + R) + 0.04];
  const split = N.len > 0.15 && !arch;

  // Where the mouth goes when it is hungry.
  const mouth = H(0, L * 0.95, -deep * 0.6), spin = (p: P3, c: P3, a: number): P3 => {
    const y = p[1] - c[1], z = p[2] - c[2], ca = Math.cos(a), sa = Math.sin(a);
    return [p[0], c[1] + y * ca - z * sa, c[2] + y * sa + z * ca];
  };
  const pose = (k: number) => {
    const a = [k, k * 0.62, k * 0.26, 0] as [number, number, number, number];
    a[3] = clamp(1.25 - h.tilt - (a[0] + a[1] + a[2]), -1.15, 0.8);
    let p = spin(mouth, neck[3]!, a[3]);
    p = spin(p, neck[2]!, a[2]); p = spin(p, neck[1]!, a[1]);
    return { a, y: spin(p, neck[0]!, a[0])[1] };
  };
  let best = pose(0);
  for (let k = 0; k < (g.trunk > 0 ? 0.12 : 1.35) && best.y > 0.03; k += 0.02) if (pose(k).y < best.y) best = pose(k);
  const gap = biped ? 2 : Math.abs(legs[0]!.foot[2] - legs[2]!.foot[2]);

  return {
    g, legs, neck, head: { y: hd[1], z: hd[2], tilt: h.tilt }, eyeDir,
    hide: (o, d) => { const a = act, l = actL, f = fat; reset(); const p = hit(o, d, 3); act = a; actL = l; fat = f; return p; },
    graze: best.a, drop: g.trunk > 0 ? 0 : clamp(best.y - 0.03, 0, hF * 0.36),
    lie: Math.max(0.02, Math.min(yM - by * (g.dome ? 0.5 : 1), yF - cy, yR - ry) - 0.015),
    top: max[1], stride: arch ? 0.5 : sprawl ? 0.6 : clamp(gap * 1.75 / (rows > 2 ? 1 : 1.15), 0.55, 1.25),
    *near(q: number) {
      const cell = 0.0215 * Math.pow(th, 0.45) * q, parts: THREE.BufferGeometry[] = [];
      const m = cell * 1.7;
      const cover = split ? (x: number, y: number, z: number) => x > lo[0] + m && x < hi[0] - m && y > lo[1] + m && y < hi[1] - m && z > lo[2] + m && z < hi[2] - m : undefined;
      // Several bodies may be growing at once, each with its own idea of `act`, but steps never interleave inside one beast.
      parts.push(yield* sdfMesh(job(cell, 0, min, max, cover)));
      if (split) parts.push(yield* sdfMesh(job(Math.min(cell * 0.56, R * 0.13), 0, lo, hi)));
      yield; const t = trim(1);
      yield;
      return join(parts, t);
    },
    *mid() {
      const flesh = yield* sdfMesh(job(clamp(0.05 * Math.sqrt(th), 0.036, 0.062), arch ? 0.005 : 0.009, min, max));
      yield; const t = trim(0); yield;
      return join([flesh], t);
    },
    *far() {
      const flesh = yield* sdfMesh(job(clamp(0.1 * Math.sqrt(th), 0.075, 0.115), arch ? 0.014 : 0.022, min, max));
      return join([flesh], trim(-1));
    },
  };
}
