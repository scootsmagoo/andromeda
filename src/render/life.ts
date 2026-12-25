import * as THREE from 'three';
import { TAU, clamp, damp, hsl, lerp, mixRgb, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { dirToFace, faceDir } from '../universe/cubesphere';
import { speciesName } from '../universe/names';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

// ---------------------------------------------------------------------------------------------
// Meshes grown from distance fields. Limbs melt into bodies the way tubes and spheres never do.

export type Sdf = (x: number, y: number, z: number) => number;
export interface SdfJob {
  sdf: Sdf;
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  cell: readonly [number, number, number];
  /** Extra vertex attributes, evaluated at each finished vertex. */
  attrs?: Record<string, { size: number; at(x: number, y: number, z: number, out: number[]): void }>;
}

/** Naive surface nets over a sparse grid. A generator, so big meshes can be spread over frames. */
export function* sdfMesh(job: SdfJob): Generator<void, THREE.BufferGeometry> {
  const { sdf, min, max, cell } = job;
  const B = 4;
  const n = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / cell[a]! / B) * B) as [number, number, number];
  const [nx, ny, nz] = n;
  const sx = 1, sy = nx + 1, sz = (nx + 1) * (ny + 1);
  const val = new Float32Array(sz * (nz + 1)).fill(1);
  const [cx, cy, cz] = cell;
  const X = (i: number) => min[0] + i * cx, Y = (j: number) => min[1] + j * cy, Z = (k: number) => min[2] + k * cz;
  const reach = 0.5 * Math.hypot(cx, cy, cz) * B * 1.3;
  for (let k = 0; k < nz; k += B) {
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const d = sdf(X(i + B / 2), Y(j + B / 2), Z(k + B / 2));
        const near = Math.abs(d) < reach;
        for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++)
          val[i + a + (j + b) * sy + (k + c) * sz] = near ? sdf(X(i + a), Y(j + b), Z(k + c)) : d;
      }
    yield;
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  const extra = Object.entries(job.attrs ?? {}).map(([name, a]) => ({ name, ...a, data: [] as number[], out: new Array<number>(a.size).fill(0) }));
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
  const e = Math.min(cx, cy, cz) * 0.6;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const o = i + j * sy + k * sz;
        let mask = 0;
        for (let c = 0; c < 8; c++) if (val[o + corner[c]!]! < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let px = 0, py = 0, pz = 0, m = 0;
        for (const [a, b] of EDGES) {
          const va = val[o + corner[a]!]!, vb = val[o + corner[b]!]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          px += lerp(a & 1, b & 1, t);
          py += lerp((a >> 1) & 1, (b >> 1) & 1, t);
          pz += lerp(a >> 2, b >> 2, t);
          m++;
        }
        const x0 = X(i + px / m), y0 = Y(j + py / m), z0 = Z(k + pz / m);
        let x = x0, y = y0, z = z0, gx = 0, gy = 1, gz = 0;
        for (let it = 0; it < 2; it++) {
          gx = sdf(x + e, y, z) - sdf(x - e, y, z);
          gy = sdf(x, y + e, z) - sdf(x, y - e, z);
          gz = sdf(x, y, z + e) - sdf(x, y, z - e);
          const l = Math.hypot(gx, gy, gz) || 1;
          gx /= l; gy /= l; gz /= l;
          if (it) break;
          // Slide onto the true surface, but never out of the neighbourhood.
          const d = clamp(sdf(x, y, z), -e, e);
          x -= gx * d; y -= gy * d; z -= gz * d;
        }
        vid[i + j * nx + k * nx * ny] = pos.length / 3;
        pos.push(x, y, z);
        nrm.push(gx, gy, gz);
        for (const a of extra) {
          a.at(x, y, z, a.out);
          a.data.push(...a.out);
        }
      }
    yield;
  }
  const V = (i: number, j: number, k: number) => vid[i + j * nx + k * nx * ny]!;
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const o = i + j * sy + k * sz, s = val[o]! < 0;
        if (s !== val[o + sx]! < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !s);
        if (s !== val[o + sy]! < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !s);
        if (s !== val[o + sz]! < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !s);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  for (const a of extra) g.setAttribute(a.name, new THREE.Float32BufferAttribute(a.data, a.size));
  g.setIndex(idx);
  return g;
}

/** Runs queued generators a few milliseconds at a time. */
export class SlowWork {
  private q: Generator<void, void>[] = [];
  add(g: Generator<void, void>) {
    this.q.push(g);
  }
  get idle() {
    return !this.q.length;
  }
  run(ms: number) {
    const t = performance.now();
    while (this.q.length && performance.now() - t < ms) if (this.q[0]!.next().done) this.q.shift();
  }
  clear() {
    this.q.length = 0;
  }
}

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
type P3 = readonly [number, number, number];
/** Distance to a tapering rounded segment. */
const bone = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = saturate((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
};
const along = (x: number, y: number, z: number, a: P3, b: P3) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  return saturate(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz));
};
const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
};

/** Cells of roughly `size` metres around a point on a planet, nearest first. Stable whoever asks. */
export interface Cell { key: string; face: number; i: number; j: number; dir: THREE.Vector3; seed: number }
export function cellsAround(dir: THREE.Vector3, R: number, size: number, range: number, seed: number): Cell[] {
  const n = Math.max(1, Math.ceil((R * Math.PI * 0.5) / size));
  const [e, f] = tangents(dir);
  const k = Math.ceil(range / (size * 0.6));
  const seen = new Map<string, Cell>();
  const p = new THREE.Vector3();
  for (let a = -k; a <= k; a++)
    for (let b = -k; b <= k; b++) {
      p.copy(dir).multiplyScalar(R).addScaledVector(e, a * size * 0.6).addScaledVector(f, b * size * 0.6).normalize();
      const c = dirToFace(p.x, p.y, p.z);
      const i = clamp(Math.floor(((c.u + 1) / 2) * n), 0, n - 1), j = clamp(Math.floor(((c.v + 1) / 2) * n), 0, n - 1);
      const key = `${c.face}.${i}.${j}`;
      if (seen.has(key)) continue;
      const d = new THREE.Vector3(...faceDir(c.face, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1, [0, 0, 0]));
      if (d.distanceTo(dir) * R < range + size * 0.5) seen.set(key, { key, face: c.face, i, j, dir: d, seed: hash32(seed, c.face, i, j) });
    }
  return [...seen.values()].sort((x, y) => x.dir.distanceToSquared(dir) - y.dir.distanceToSquared(dir));
}
export function tangents(up: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const e = new THREE.Vector3(0, 1, 0);
  if (Math.abs(up.y) > 0.9) e.set(1, 0, 0);
  e.cross(up).normalize();
  return [e, up.clone().cross(e)];
}

/** Rides along with a planet inside the effects scene, whatever order things are updated in. */
export class FxFollow extends THREE.Group {
  constructor(private src: THREE.Object3D) {
    super();
    this.matrixAutoUpdate = false;
  }
  override updateMatrixWorld() {
    this.matrixWorld.copy(this.src.matrixWorld);
    for (const c of this.children) c.updateMatrixWorld(true);
  }
}

// ---------------------------------------------------------------------------------------------
// Body plans.

interface StriderShape { legs: number; neck: number; bulk: number; hump: number; horn: number; crest: number; tail: number; spines: number }

function striderRig(s: StriderShape) {
  const hips: P3[] = [], knees: P3[] = [], hocks: P3[] = [], feet: P3[] = [];
  const rows = s.legs === 6 ? [0.3, 0, -0.3] : [0.25, -0.27];
  for (const z of rows)
    for (const m of [-1, 1]) {
      const back = z < 0 ? -1 : 1;
      hips.push([m * 0.1, 0.99, z]);
      knees.push([m * 0.15, 0.6, z + 0.055 * -back]);
      hocks.push([m * 0.14, 0.28, z - 0.05]);
      feet.push([m * 0.145, 0.035, z + 0.0]);
    }
  const N = s.neck;
  const neck: P3[] = [[0, 1.05, 0.3], [0, 1.05 + 0.2 * N, 0.3 + 0.24 * N], [0, 1.05 + 0.55 * N, 0.3 + 0.36 * N], [0, 1.05 + 0.86 * N, 0.3 + 0.5 * N]];
  return { hips, knees, hocks, feet, neck };
}

function striderJob(s: StriderShape, cell: number, fat: number): SdfJob {
  const { hips, knees, hocks, feet, neck } = striderRig(s);
  const hd = neck[3]!, b = s.bulk;
  const leg = (x: number, y: number, z: number, i: number) =>
    Math.min(
      smin(bone(x, y, z, hips[i]!, knees[i]!, 0.085 * b + 0.01, 0.036), bone(x, y, z, knees[i]!, hocks[i]!, 0.036, 0.023), 0.03),
      smin(bone(x, y, z, hocks[i]!, feet[i]!, 0.024, 0.021), egg(x - feet[i]![0], y - 0.022, z - feet[i]![2] - 0.018, 0.04, 0.026, 0.055), 0.03),
    );
  const eyeAt = (x: number, y: number, z: number) => Math.hypot(Math.abs(x) - 0.043, y - hd[1] - 0.012, z - hd[2] - 0.045) - 0.0185;
  const body = (x: number, y: number, z: number) => {
    let d = egg(x, y - 1.05, z - 0.17, 0.155 * b, 0.185 * b, 0.25);
    d = smin(d, egg(x, y - 1.03, z + 0.05, 0.165 * b, 0.175 * b, 0.3), 0.1);
    d = smin(d, egg(x, y - 1.06, z + 0.26, 0.13 * b, 0.155 * b, 0.19), 0.1);
    if (s.hump > 0) d = smin(d, egg(x, y - 1.18, z - 0.06, 0.07 * b, 0.1 + 0.16 * s.hump, 0.19), 0.12);
    // A comb of swept spines from the shoulders back, longest in the middle.
    if (s.spines > 0 && y > 1.05) for (let i = 0; i < 6; i++) {
      const t = i / 5, L = s.spines * (0.12 + 0.3 * Math.sin(Math.PI * (0.18 + 0.72 * t))), z0 = 0.27 - 0.6 * t;
      const m: P3 = [0, 1.19 + L * 0.62, z0 - 0.03 - L * 0.2];
      d = smin(d, Math.min(bone(x, y, z, [0, 1.15, z0], m, 0.036, 0.02), bone(x, y, z, m, [0, 1.2 + L * 0.95, z0 - 0.09 - L * 0.66], 0.02, 0.0105)), 0.05);
    }
    // Neck, head, tail.
    d = smin(d, bone(x, y, z, neck[0]!, neck[1]!, 0.105 * b, 0.058), 0.12);
    d = smin(d, bone(x, y, z, neck[1]!, neck[2]!, 0.058, 0.043), 0.04);
    d = smin(d, bone(x, y, z, neck[2]!, neck[3]!, 0.043, 0.04), 0.03);
    d = smin(d, egg(x, y - hd[1], z - hd[2] - 0.03, 0.047, 0.052, 0.075), 0.04);
    d = smin(d, bone(x, y, z, [0, hd[1] - 0.012, hd[2] + 0.06], [0, hd[1] - 0.07, hd[2] + 0.185], 0.036, 0.024), 0.04);
    if (s.horn > 0) {
      const ax = Math.abs(x), L = s.horn;
      const h = Math.min(bone(ax, y, z, [0.028, hd[1] + 0.03, hd[2] - 0.01], [0.075, hd[1] + 0.13 * L, hd[2] - 0.1 * L], 0.018, 0.014), bone(ax, y, z, [0.075, hd[1] + 0.13 * L, hd[2] - 0.1 * L], [0.06, hd[1] + 0.3 * L, hd[2] - 0.16 * L], 0.014, 0.0115));
      d = smin(d, h, 0.015);
    }
    if (s.crest > 0) d = smin(d, egg(x, y - hd[1] - 0.05 * s.crest, z - hd[2] + 0.09 * s.crest, 0.013, 0.12 * s.crest, 0.14 * s.crest), 0.03);
    const T = s.tail;
    d = smin(d, bone(x, y, z, [0, 1.09, -0.4], [0, 1.02, -0.4 - 0.22 * T], 0.055, 0.024), 0.08);
    d = smin(d, bone(x, y, z, [0, 1.02, -0.4 - 0.22 * T], [0, 0.88, -0.4 - 0.46 * T], 0.024, 0.012), 0.03);
    return d;
  };
  const legs = (x: number, y: number, z: number) => {
    let d = 1;
    for (let i = 0; i < hips.length; i++) d = Math.min(d, leg(x, y, z, i));
    return d;
  };
  return {
    sdf: (x, y, z) => (y > 0.7 ? Math.min(smin(body(x, y, z), legs(x, y, z), 0.075), eyeAt(x, y, z)) : Math.min(legs(x, y, z), body(x, y, z))) - fat,
    min: [-0.34, -0.05, -0.5 - 0.5 * s.tail], max: [0.34, hd[1] + 0.12 + 0.3 * Math.max(s.horn, s.crest), hd[2] + 0.28], cell: [cell, cell, cell],
    attrs: {
      // Leg number, hip weight, distance along the neck, eye.
      aRig: {
        size: 4, at(x, y, z, out) {
          let li = 0, ld = 1;
          for (let i = 0; i < hips.length; i++) {
            const d = leg(x, y, z, i);
            if (d < ld) { ld = d; li = i; }
          }
          out[0] = li;
          out[1] = smoothstep(0.045, 0.0, ld - fat) * smoothstep(1.1, 0.86, y);
          const inNeck = z > 0.24 && y > 1.0;
          out[2] = inNeck ? along(x, y, z, neck[0]!, neck[1]!) * 0.33 + along(x, y, z, neck[1]!, neck[2]!) * 0.33 + along(x, y, z, neck[2]!, neck[3]!) * 0.34 : 0;
          out[3] = saturate(1 - (eyeAt(x, y, z) - fat) / 0.025);
        },
      },
    },
  };
}

interface GliderShape { kind: 'whale' | 'manta' | 'bird'; span: number; sweep: number; chord: number; fins: number; tail: number; seed: number; lumps: number }

const table = (t: readonly (readonly [number, number])[], z: number) => {
  if (z <= t[0]![0]) return t[0]![1];
  for (let i = 1; i < t.length; i++)
    if (z < t[i]![0]) {
      const a = t[i - 1]!, b = t[i]!;
      return lerp(a[1], b[1], smoothstep(a[0], b[0], z));
    }
  return t[t.length - 1]![1];
};

/** Swept, tapering blade reaching out along x. */
function blade(ax: number, y: number, z: number, p: { x0: number; z0: number; y0: number; span: number; c0: number; c1: number; sweep: number; th: number; droop: number; hook?: number }) {
  const s = clamp((ax - p.x0) / p.span, 0, 1);
  const mid = p.z0 - p.sweep * Math.pow(s, p.hook ?? 1.4);
  const round = Math.sqrt(Math.max(0, 1 - Math.pow(s, 6)));
  const hc = lerp(p.c0, p.c1, Math.pow(s, 0.8)) * 0.5 * round + 0.007;
  const ht = p.th * (1 - 0.72 * s) * (0.35 + 0.65 * round) + 0.0026;
  const yy = y - p.y0 - p.droop * s * s;
  // Thick leading edge, thin trailing edge.
  const zz = (z - mid) / hc;
  const h2 = ht * (0.72 + 0.4 * clamp(zz, -1, 1));
  const a = Math.hypot(zz, yy / h2), b = Math.hypot(zz / hc, yy / (h2 * h2));
  const d = b < 1e-9 ? -h2 : (a * (a - 1)) / b;
  return Math.max(d, ax - p.x0 - p.span, p.x0 - 0.05 - ax);
}

function gliderJob(s: GliderShape, q: number, fat = 0): SdfJob {
  const noise = new Noise(s.seed);
  let sdf: Sdf;
  let min: [number, number, number], max: [number, number, number], cell: [number, number, number];
  if (s.kind === 'whale') {
    const rx = [[-0.5, 0.008], [-0.42, 0.016], [-0.2, 0.05], [0.04, 0.102], [0.22, 0.118], [0.36, 0.108], [0.45, 0.082], [0.5, 0.03]] as const;
    const ry = [[-0.5, 0.01], [-0.42, 0.022], [-0.2, 0.05], [0.04, 0.085], [0.2, 0.094], [0.36, 0.07], [0.46, 0.042], [0.5, 0.018]] as const;
    const yc = [[-0.5, 0.03], [-0.2, 0.012], [0.1, 0], [0.4, -0.006], [0.5, 0.006]] as const;
    sdf = (x, y, z) => {
      const ax = Math.abs(x), zc = clamp(z, -0.5, 0.5);
      const a = table(rx, zc), b = table(ry, zc), yy = y - table(yc, zc);
      const k = Math.hypot(ax / a, yy / b);
      let d = (k - 1) * Math.min(a, b) * (0.6 + 0.4 * Math.min(1, 1 / Math.max(k, 0.01)));
      d = z !== zc ? Math.hypot(Math.max(d, 0), z - zc) : d;
      if (s.lumps > 0 && d < 0.05 && y > 0) d -= s.lumps * smoothstep(0.02, 0.07, yy) * Math.max(0, noise.get(x * 26, 3, z * 26) + 0.12) * 0.02;
      // Brow ridge and mouth line.
      d = smin(d, egg(ax - 0.07, y - 0.03, z - 0.39, 0.02, 0.014, 0.05), 0.03);
      d = smin(d, blade(ax, y, z, { x0: 0.085, z0: 0.2, y0: -0.035, span: s.span, c0: s.chord, c1: 0.03, sweep: s.sweep, th: 0.017, droop: -0.06 }), 0.045);
      if (s.fins > 1) d = smin(d, blade(ax, y, z, { x0: 0.05, z0: -0.08, y0: -0.015, span: s.span * 0.6, c0: s.chord * 0.7, c1: 0.02, sweep: s.sweep * 0.9, th: 0.011, droop: -0.03 }), 0.03);
      if (s.fins > 2) d = smin(d, blade(ax, y, z, { x0: 0.02, z0: -0.27, y0: 0.005, span: s.span * 0.36, c0: s.chord * 0.5, c1: 0.015, sweep: s.sweep * 0.7, th: 0.008, droop: -0.015 }), 0.025);
      d = smin(d, blade(ax, y, z, { x0: 0.004, z0: -0.465, y0: 0.03, span: 0.15 * s.tail, c0: 0.085, c1: 0.016, sweep: 0.075, th: 0.011, droop: 0.012, hook: 1.8 }), 0.02);
      // Low sails down the spine.
      d = smin(d, blade(y - 0.03, x, z, { x0: 0.02, z0: -0.1, y0: 0, span: 0.075, c0: 0.15, c1: 0.02, sweep: 0.09, th: 0.007, droop: 0 }), 0.02);
      return d;
    };
    min = [-0.1 - s.span, -0.16, -0.62]; max = [0.1 + s.span, 0.15, 0.53];
    cell = [0.0085 * q, 0.0052 * q, 0.0085 * q];
  } else if (s.kind === 'manta') {
    sdf = (x, y, z) => {
      const ax = Math.abs(x);
      let d = egg(x, y - 0.012, z - 0.09, 0.15, 0.058, 0.3);
      d = smin(d, blade(ax, y, z, { x0: 0.06, z0: 0.08, y0: 0, span: s.span, c0: 0.5 * s.chord, c1: 0.035, sweep: s.sweep, th: 0.034, droop: 0.02, hook: 1.7 }), 0.06);
      // Curled horns either side of the mouth, and a long tail.
      d = smin(d, bone(ax, y, z, [0.095, 0, 0.33], [0.075, -0.022, 0.45], 0.026, 0.011), 0.04);
      d = smin(d, bone(x, y, z, [0, 0.012, -0.15], [0, 0.02, -0.15 - 0.32 * s.tail], 0.024, 0.0085), 0.06);
      d = smin(d, bone(x, y, z, [0, 0.02, -0.15 - 0.32 * s.tail], [0, 0.0, -0.15 - 0.72 * s.tail], 0.0085, 0.0075), 0.01);
      d = smin(d, blade(ax, y, z, { x0: 0.01, z0: -0.17, y0: 0.006, span: 0.13, c0: 0.13, c1: 0.02, sweep: 0.11, th: 0.009, droop: 0.0 }), 0.025);
      d = smin(d, blade(y, x, z, { x0: 0.05, z0: -0.09, y0: 0, span: 0.055, c0: 0.11, c1: 0.02, sweep: 0.06, th: 0.007, droop: 0 }), 0.02);
      if (s.lumps > 0 && d < 0.05 && y > 0.02) d -= s.lumps * smoothstep(0.03, 0.06, y) * Math.max(0, noise.get(x * 24, 3, z * 24)) * 0.014;
      return d;
    };
    min = [-0.08 - s.span, -0.07, -0.18 - 0.74 * s.tail]; max = [0.08 + s.span, 0.13, 0.48];
    cell = [0.0095 * q, 0.0042 * q, 0.0095 * q];
  } else {
    sdf = (x, y, z) => {
      const ax = Math.abs(x);
      let d = egg(x, y, z - 0.05, 0.07, 0.065, 0.24);
      d = smin(d, bone(x, y, z, [0, 0.01, 0.24], [0, -0.005, 0.38], 0.042, 0.01), 0.06);
      d = smin(d, blade(ax, y, z, { x0: 0.05, z0: 0.12, y0: 0.02, span: s.span, c0: 0.2 * s.chord, c1: 0.03, sweep: s.sweep, th: 0.026, droop: 0, hook: 2 }), 0.05);
      return smin(d, blade(ax, y, z, { x0: 0, z0: -0.25, y0: 0, span: 0.13, c0: 0.22, c1: 0.05, sweep: 0.16, th: 0.022, droop: 0 }), 0.05);
    };
    min = [-0.1 - s.span, -0.12, -0.55]; max = [0.1 + s.span, 0.12, 0.42];
    cell = [0.05, 0.018, 0.04];
  }
  return { sdf: fat ? (x, y, z) => sdf(x, y, z) - fat : sdf, min, max, cell };
}

interface PeeperShape { eyes: number; stalk: number; belly: number }
function peeperJob(s: PeeperShape, cell: number): SdfJob {
  const top = 0.72;
  const eyes: P3[] = s.eyes === 1 ? [[0, top + s.stalk, 0.09]] : [[-0.13, top + s.stalk, 0.08], [0.13, top + s.stalk * 0.9, 0.08]];
  const er = s.eyes === 1 ? 0.125 : 0.088;
  const eye = (x: number, y: number, z: number) => Math.min(...eyes.map((e) => Math.hypot(x - e[0], y - e[1], z - e[2]) - er));
  return {
    sdf: (x, y, z) => {
      const ax = Math.abs(x);
      let d = egg(x, y - 0.34, z, 0.25 * s.belly, 0.27, 0.235 * s.belly);
      d = smin(d, egg(x, y - 0.58, z - 0.015, 0.155, 0.22, 0.15), 0.14);
      for (const e of eyes) {
        d = smin(d, bone(x, y, z, [e[0] * 0.6, 0.66, 0], [e[0], e[1] - 0.02, e[2] - 0.05], 0.06, 0.05), 0.07);
        // Lids cup the eye from behind and above.
        d = smin(d, Math.max(Math.hypot(x - e[0], y - e[1], z - e[2]) - er * 1.16, z - e[2] - er * 0.32 + (y - e[1]) * -0.75), 0.02);
      }
      d = smin(d, egg(ax - 0.12, y - 0.035, z - 0.09, 0.075, 0.045, 0.13), 0.06);
      // Folded forelimbs, held as if waiting for a bus that is not coming.
      d = smin(d, bone(ax, y, z, [0.17, 0.52, 0.04], [0.175, 0.37, 0.16], 0.036, 0.027), 0.04);
      d = smin(d, bone(ax, y, z, [0.175, 0.37, 0.16], [0.06, 0.4, 0.25], 0.027, 0.024), 0.02);
      return Math.min(d, eye(x, y, z));
    },
    min: [-0.36, -0.03, -0.34], max: [0.36, top + s.stalk + er * 1.4, 0.36], cell: [cell, cell, cell],
    attrs: {
      // Direction across the eyeball, and how much this vertex is eye.
      aEye: {
        size: 3, at(x, y, z, out) {
          let best = eyes[0]!;
          for (const e of eyes) if (Math.hypot(x - e[0], y - e[1]) < Math.hypot(x - best[0], y - best[1])) best = e;
          out[0] = (x - best[0]) / er;
          out[1] = (y - best[1]) / er;
          out[2] = eye(x, y, z) < 0.004 ? 1 : 0;
        },
      },
    },
  };
}

/** Bell, frilled arms and tentacles, as parameters the vertex shader turns into shape. */
function jellyGeometry(rng: Rng, far: boolean): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  // position = (angle, distance along the part, side); aPart = (part, random).
  const part: number[] = [];
  const U = far ? 16 : 40, V = far ? 7 : 18;
  const strip = (kind: number, ang: number, r: number, rnd: number, len: number, n: number) => {
    const b = pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) {
        pos.push(ang, i / n, s);
        part.push(kind, rnd, r, len);
      }
    for (let i = 0; i < n; i++) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2);
  };
  const threads = far ? 10 : 26;
  for (let k = 0; k < threads; k++) strip(1, (k / threads) * TAU + rng.range(-0.08, 0.08), 0.93, rng.next(), rng.range(0.45, 1), far ? 7 : 22);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 2; j++) strip(2, (k / 5) * TAU + j * 0.35, 0.16, rng.next(), rng.range(0.32, 0.55), far ? 7 : 26);
  for (const kind of [3, 0]) {
    const b = pos.length / 3;
    for (let v = 0; v <= V; v++)
      for (let u = 0; u <= U; u++) {
        pos.push((u / U) * TAU, v / V, 0);
        part.push(kind, 0, 1, 1);
      }
    for (let v = 0; v < V; v++)
      for (let u = 0; u < U; u++) {
        const a = b + v * (U + 1) + u;
        idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------------------------------------
// Skins.

const SKIN_PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform vec3 uCA, uCB, uCC, uGlowC; uniform float uTime, uSkin; uniform vec4 uMark;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  vec4 skD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  vec4 sk1, sk2, sk3; float skEye, skGlow;`;
const SKIN_BEGIN = /* glsl */ `
  vec3 sw = pow(abs(normalize(vON)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
  sk1 = skD(vOP * uSkin, sw); sk2 = skD(vOP * uSkin * 5.3 + 0.31, sw); sk3 = skD(vOP * uSkin * 0.27 + 0.7, sw);
  skEye = 0.0; skGlow = 0.0; vec3 sN = normalize(vON);`;

const rot2 = 'vec2 rt(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }';

const striderVert = (legs: number) => /* glsl */ `
  attribute vec4 aRig; attribute vec4 aPose; attribute vec2 aSlope; uniform float uTime; uniform vec3 uHip[${legs}]; uniform vec3 uKnee[${legs}]; uniform vec3 uNeck[4];
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  ${rot2}
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aRig.w, aRig.z, aRig.y, 0.0);
    int li = int(aRig.x + 0.5);
    vec3 hip = uHip[li], knee = uKnee[li];
    float lw = aRig.y, side = hip.x > 0.0 ? 1.0 : 0.0;
    // Diagonal legs move together, a beat apart front to back.
    float ph = aPose.x + side * 3.14159 + float(li / 2) * ${legs === 6 ? '3.6' : '2.7'};
    float lift = max(0.0, cos(ph)); lift *= lift;
    float sw = aPose.y;
    float kw = lw * smoothstep(knee.y + 0.07, knee.y - 0.07, p.y);
    float a = lift * 0.85 * sw * kw;
    p.yz = rt(p.yz - knee.yz, a) + knee.yz; n.yz = rt(n.yz, a);
    a = -(sin(ph) * 0.36 + lift * 0.16) * sw * lw;
    p.yz = rt(p.yz - hip.yz, a) + hip.yz; n.yz = rt(n.yz, a);
    // Feet meet sloping ground: the leg stretches rather than floats.
    float down = clamp((hip.y - p.y) / hip.y, 0.0, 1.0) * lw;
    p.y += down * clamp(dot(aSlope, vec2(hip.x * 1.4, hip.z)), -0.5, 0.5) + sw * (1.0 - down) * 0.014 * cos(aPose.x * 2.0);
    // The neck folds through three joints.
    float s = aRig.z;
    if (s > 0.0) {
      float g = aPose.z, id = sin(uTime * 0.31 + aPose.w * 9.0) * 0.07 + sin(uTime * 0.83 + aPose.w * 23.0) * 0.03;
      float b[3]; b[0] = g * 1.02 + id; b[1] = g * 0.86 - id; b[2] = g * 0.22 + id * 1.5 - sw * 0.08;
      // Weights overlap so skin stretches smoothly round each bend.
      float w0 = smoothstep(0.0, 0.32, s), w1 = smoothstep(0.2, 0.62, s), w2 = smoothstep(0.62, 0.98, s);
      p.yz = rt(p.yz - uNeck[2].yz, b[2] * w2) + uNeck[2].yz; n.yz = rt(n.yz, b[2] * w2);
      p.yz = rt(p.yz - uNeck[1].yz, b[1] * w1) + uNeck[1].yz; n.yz = rt(n.yz, b[1] * w1);
      p.yz = rt(p.yz - uNeck[0].yz, b[0] * w0) + uNeck[0].yz; n.yz = rt(n.yz, b[0] * w0);
      float sway = sin(uTime * 0.23 + aPose.w * 40.0) * 0.16 * s * s * (1.0 - g); p.x += sway * (p.z - uNeck[0].z) * 0.6;
    } else if (p.z < -0.42) { float k = (-0.42 - p.z); p.x += sin(uTime * 1.7 + aPose.w * 30.0 + k * 5.0) * k * 0.3; }
    p.y += lw < 0.5 ? sin(uTime * 1.1 + aPose.w * 12.0) * 0.004 : 0.0;
  }`;

const STRIDER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float band = sin(vOP.z * uMark.x + (sk3.r - 0.5) * 9.0 + vOP.y * uMark.y);
    float blot = smoothstep(0.46, 0.6, sk3.r + 0.12 * sk1.r);
    float mark = mix(smoothstep(0.1, 0.5, band), blot, uMark.z);
    float back = smoothstep(0.86, 1.2, vOP.y) * smoothstep(-0.5, 0.6, sN.y + 0.2);
    vec3 c = mix(uCA, uCB, mark * smoothstep(0.35, 1.05, vOP.y) * 0.85);
    c = mix(c, uCC, (1.0 - smoothstep(-0.75, -0.05, sN.y)) * smoothstep(0.7, 0.95, vOP.y) * 0.8);
    vec3 dark = min(uCA, uCB) * 0.3;
    // Dark stockings, muzzle and spine; shaded inner thighs; creased joints.
    c = mix(c, dark, smoothstep(0.5, 0.16, vOP.y + (sk1.r - 0.5) * 0.25) * 0.85);
    c = mix(c, dark, smoothstep(0.9, 1.0, vX.y + (sk1.r - 0.5) * 0.06) * smoothstep(0.02, -0.06, sN.y - 0.2) * 0.7);
    c = mix(c, dark, smoothstep(0.55, 0.95, sN.y + (sk3.r - 0.5) * 0.6) * (1.0 - vX.z) * 0.6);
    c = mix(c, dark, smoothstep(1.22, 1.5, vOP.y) * step(vOP.z, 0.28) * step(vX.y, 0.001) * 0.7);
    c *= 1.0 - 0.45 * vX.z * smoothstep(0.2, -0.7, sN.x * sign(vOP.x)) * smoothstep(0.4, 0.9, vOP.y);
    c *= 1.0 - 0.3 * smoothstep(0.5, 1.0, sin(vOP.y * 150.0 + sk1.r * 9.0)) * exp(-pow((vOP.y - 0.6) / 0.07, 2.0));
    c *= 0.46 + 0.55 * sk1.r + 0.5 * sk2.r; c *= 1.0 - 0.25 * back * sk3.a;
    skEye = smoothstep(0.55, 0.72, vX.x);
    skGlow = uMark.w * smoothstep(0.62, 0.7, sk1.a) * smoothstep(0.9, 1.05, vOP.y) * mark;
    diffuseColor.rgb = mix(c, vec3(0.006), skEye);
  }`;
const SKIN_NORMAL = 'normal = normalize(normal + vec3((sk1.gb - 0.5) * 0.7 + (sk2.gb - 0.5) * 0.85, 0.0) * (1.0 - skEye));';
const SKIN_ROUGH = 'roughnessFactor = mix(0.62 + 0.25 * sk1.r, 0.08, skEye);';
// Light bounced off the ground fills the underside of anything high up; living lights fade by day.
const SKIN_GLOW = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q); float mu = dot(up, uSunV);
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(mu, 0.0) * 0.075 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += uGlowC * skGlow * mix(1.0, 0.3, smoothstep(-0.05, 0.25, mu));
  }`;

const GLIDER_VERT = /* glsl */ `
  attribute vec4 aPose; uniform float uTime; uniform vec4 uFlap;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  // uFlap: rate, height, reach, tail.
  float lift(vec2 q) {
    float t = uTime * uFlap.x + aPose.x, r = abs(q.x) / uFlap.z;
    float w = pow(max(r, 0.0001), 1.55) * uFlap.y * (sin(t - r * 1.35 + q.y * 1.1) + 0.18);
    float k = clamp(-q.y * 1.7, 0.0, 1.5);
    return w + k * k * uFlap.w * sin(t * 0.9 + q.y * 3.4 - 0.8) - uFlap.y * 0.12 * sin(t);
  }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aPose.y, 0.0, 0.0, 0.0);
    float e = 0.012, y = lift(p.xz);
    vec2 g = vec2(lift(p.xz + vec2(e, 0.0)) - y, lift(p.xz + vec2(0.0, e)) - y) / e;
    n = normalize(n - vec3(g.x, 0.0, g.y) * n.y);
    // Rolling the wingtips in a little as they rise keeps their length honest.
    p.x *= 1.0 - 0.35 * g.x * g.x * step(0.08, abs(p.x)); p.y += y;
    p.x += aPose.z * p.z * p.z * 0.6;
  }`;

const GLIDER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float up = sN.y;
    float mott = smoothstep(0.42, 0.62, sk3.r * 0.75 + sk1.r * 0.3);
    vec3 c = mix(uCA, uCB, mott * 0.7);
    // Pale underside, with a ragged border where the two tones meet.
    c = mix(c, uCC, smoothstep(0.12, -0.35, up + (sk3.r - 0.5) * 0.7));
    // Old scars and lighter wing edges.
    c = mix(c, uCC * 0.8, smoothstep(0.7, 0.78, sk1.a) * 0.35);
    c *= 0.62 + 0.4 * sk1.r + 0.35 * sk2.r;
    // A garden rides on the oldest ones.
    float moss = uMark.x * smoothstep(0.55, 0.9, up) * smoothstep(0.48, 0.62, sk3.r * 0.7 + sk2.r * 0.2 + sk1.r * 0.2) * smoothstep(0.34, 0.2, abs(vOP.z - 0.02)) * (1.0 - smoothstep(0.1, 0.16, abs(vOP.x)));
    c = mix(c, uGlowC * 0.02 + vec3(0.05, 0.085, 0.022) * (0.5 + sk2.r), moss);
    // Throat grooves.
    float pl = uMark.y * smoothstep(-0.25, -0.7, up) * smoothstep(-0.02, 0.1, vOP.z) * smoothstep(0.47, 0.4, vOP.z) * (1.0 - smoothstep(0.07, 0.1, abs(vOP.x)));
    float gr = sin(vOP.x * 420.0); c *= 1.0 - pl * 0.45 * smoothstep(0.2, 0.9, gr);
    // Lights down each flank, and a freckling across the wings: faint by day, plain at night.
    float row = smoothstep(0.32, 0.2, abs(vOP.z)) * smoothstep(0.02, 0.06, abs(vOP.x)) * (1.0 - smoothstep(0.12, 0.13, abs(vOP.x)));
    vec2 dq = vec2((fract(vOP.z * 46.0) - 0.5) / 46.0, (vOP.y - 0.006 - 0.02 * sin(vOP.z * 9.0)) * 0.8);
    float dots = smoothstep(0.0066, 0.003, length(dq)) * row;
    float freck = smoothstep(0.7, 0.8, sk1.a) * smoothstep(0.0, -0.4, up) * smoothstep(0.1, 0.25, abs(vOP.x));
    float pulse = 0.55 + 0.45 * sin(uTime * 0.7 - vOP.z * 11.0 + vX.x * 6.0);
    skGlow = uMark.z * (dots * 2.4 + freck * 1.1) * pulse;
    diffuseColor.rgb = c;
  }`;

const PEEPER_VERT = /* glsl */ `
  attribute vec3 aEye; attribute vec4 aPose; uniform float uTime;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  ${rot2}
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n;
    float t = uTime + aPose.x * 37.0;
    vX = vec4(aEye, smoothstep(0.965, 0.985, sin(t * 0.77) * 0.5 + 0.5 + 0.02 * sin(t * 5.1)));
    float br = sin(t * 1.9) * 0.018; float b = smoothstep(0.75, 0.2, p.y);
    p.xz *= 1.0 + br * b + aPose.y * 0.22 * b; p.y *= 1.0 - aPose.y * 0.2;
    // Head tilt: curiosity, or the look of it.
    float k = smoothstep(0.35, 0.95, p.y);
    float a = aPose.z * k; p.xy = rt(p.xy - vec2(0.0, 0.45), a) + vec2(0.0, 0.45); n.xy = rt(n.xy, a);
    p.x += sin(t * 0.9 + p.y * 2.0) * 0.012 * k;
  }`;
const PEEPER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float spots = smoothstep(0.54, 0.62, sk3.r + (sk1.r - 0.5) * 0.25);
    vec3 c = mix(uCA, uCB, spots * smoothstep(-0.6, 0.4, -vOP.z * 2.0 + sN.y * 0.5));
    c = mix(c, uCC, smoothstep(0.35, 0.85, sN.z) * smoothstep(0.7, 0.4, vOP.y + (sk3.r - 0.5) * 0.3) * 0.65);
    c = mix(c, uCB * 0.5, smoothstep(0.1, 0.0, vOP.y) * 0.6);
    c *= 0.4 + 0.6 * sk1.r + 0.65 * sk2.r;
    skEye = step(0.5, vX.z) * (1.0 - vX.w);
    vec2 q = vX.xy; float r = length(q);
    float ang = atan(q.y, q.x);
    vec3 iris = mix(uGlowC, uGlowC * uGlowC * 0.4, smoothstep(0.25, 0.62, r)) * (0.55 + 0.45 * sin(ang * 41.0 + sk1.r * 6.0)) * 0.7;
    float slot = max(abs(q.x) / 0.36, abs(q.y) / 0.13); slot = smoothstep(1.05, 0.9, pow(pow(abs(q.x) / 0.36, 3.0) + pow(abs(q.y) / 0.14, 3.0), 0.333));
    vec3 ey = mix(iris, vec3(0.02, 0.014, 0.01), smoothstep(0.56, 0.66, r));
    ey = mix(ey, vec3(0.003), slot);
    diffuseColor.rgb = mix(c, ey, skEye);
  }`;

const FX_DEPTH = /* glsl */ `uniform vec2 uRes; ${DEPTH_GLSL}
  float clearOf(float z, float soft) { return clamp((viewDepth(gl_FragCoord.xy / uRes) - z) / soft, 0.0, 1.0); }`;

const JELLY_VERT = /* glsl */ `
  attribute vec4 aPart; attribute vec4 aPose; uniform float uTime, uTail, uDome;
  varying vec3 vP; varying vec3 vN; varying vec4 vQ; varying float vPulse;
  float beat(float t) { float x = fract(t); return smoothstep(0.0, 0.22, x) * (1.0 - smoothstep(0.22, 0.95, x)); }
  vec3 bell(float a, float v, float c, float in1) {
    float th = v * 1.72, rim = smoothstep(0.55, 1.0, v);
    // Slightly out of round, and flaring at the margin as it relaxes.
    float r = sin(th) * (1.0 - 0.22 * c * v) * (1.0 + 0.05 * cos(a * 16.0) * rim) * (1.0 + 0.05 * sin(a * 2.0 + uTime * 0.4) * v + 0.03 * sin(a * 3.0 - uTime * 0.31)) * mix(1.0, 0.8, in1);
    r += 0.13 * rim * rim * (1.0 - c);
    float y = cos(th) * uDome * (1.0 + 0.16 * c) * mix(1.0, 0.62, in1) - 0.12 * rim * (1.0 - c) - 0.05 * rim * cos(a * 16.0);
    return vec3(cos(a) * r, y, sin(a) * r);
  }
  // Threads lag behind the drift, and each beat runs down them as a wave.
  vec3 thread(float a, float v, float rnd, float r0, float len, float c, float t) {
    float L = uTail * len * v;
    vec3 root = r0 > 0.5 ? bell(a, 0.99, c, 0.0) : vec3(cos(a) * r0, uDome * 0.12, sin(a) * r0);
    float k = v * v * 0.55 + v * 0.45;
    vec3 p = root * vec3(1.0 - 0.35 * v, 1.0, 1.0 - 0.35 * v); p.y -= L * (1.0 - 0.06 * v);
    float w = v * 6.2 - t * 1.25 + rnd * 6.28;
    p.x += (sin(w) * 0.16 + sin(w * 0.43 + a) * 0.5) * k * (0.35 + 0.22 * uTail);
    p.z += (cos(w * 0.87 + 1.7) * 0.16 + sin(w * 0.37 + a * 1.7) * 0.5) * k * (0.35 + 0.22 * uTail);
    return p;
  }
  void main() {
    float t = uTime * aPose.y + aPose.x * 13.0, c = beat(t * 0.36);
    vPulse = c; vQ = vec4(aPart.x, position.y, position.z, position.x);
    float a = position.x, v = position.y;
    mat4 mv = modelViewMatrix * instanceMatrix;
    if (aPart.x < 0.5 || aPart.x > 2.5) {
      float in1 = step(2.5, aPart.x);
      vec3 p = bell(a, v, c, in1), e = bell(a + 0.02, max(v, 0.02), c, in1), f = bell(a, v + 0.02, c, in1), o = bell(a, max(v, 0.02), c, in1);
      vN = normalize(mat3(mv) * normalize(cross(f - p, e - o)));
      vec4 q = mv * vec4(p, 1.0); vP = q.xyz; gl_Position = projectionMatrix * q;
    } else {
      vec4 q = mv * vec4(thread(a, v, aPart.y, aPart.z, aPart.w, c, t), 1.0), q2 = mv * vec4(thread(a, v + 0.03, aPart.y, aPart.z, aPart.w, c, t), 1.0);
      vec3 s = normalize(cross(q2.xyz - q.xyz, q.xyz));
      float sc = length(instanceMatrix[0].xyz);
      float w = aPart.x > 1.5 ? 0.12 * (1.0 - v) * (0.7 + 0.5 * sin(v * 60.0 + t * 2.0 + aPart.y * 9.0)) + 0.012 : 0.016 * (1.0 - 0.6 * v);
      float want = w * sc, least = -q.z * 0.0011; vQ.w = want / max(want, least);
      q.xyz += s * position.z * max(want, least);
      vN = normalize(-q.xyz); vP = q.xyz; gl_Position = projectionMatrix * q;
    }
  }`;
const JELLY_FRAG = /* glsl */ `
  varying vec3 vP; varying vec3 vN; varying vec4 vQ; varying float vPulse;
  uniform vec3 uTint, uTint2; uniform float uGlow, uTime;
  ${LIT_PARS}
  ${FX_DEPTH}
  void main() {
    vec3 V = -normalize(vP), n = normalize(vN); if (dot(n, V) < 0.0) n = -n;
    float ndv = dot(n, V);
    vec3 E = sunAt(vP), S = skyAt(vP, n); float day = smoothstep(-0.12, 0.2, dot(-uPC, uSunV) / length(uPC));
    // Light passing through from behind is what makes them glow against the sun.
    float thru = pow(max(dot(-V, uSunV), 0.0), 5.0), wrap = 0.5 + 0.5 * dot(n, uSunV);
    float a; vec3 c, em = vec3(0.0);
    if (vQ.x < 0.5 || vQ.x > 2.5) {
      float v = vQ.y, ang = vQ.w;
      float canal = pow(0.5 + 0.5 * cos(ang * 16.0), 14.0) * smoothstep(0.22, 0.45, v);
      float fine = pow(0.5 + 0.5 * cos(ang * 64.0 + sin(v * 30.0)), 5.0) * smoothstep(0.5, 0.9, v);
      float rim = smoothstep(0.9, 0.99, v);
      // Four horseshoes near the crown, as in any respectable jelly.
      vec2 q = vec2(cos(ang), sin(ang)) * v; q = abs(q); float hr = length(q - vec2(0.2));
      float organ = (smoothstep(0.075, 0.02, abs(hr - 0.13)) + 0.35 * smoothstep(0.14, 0.05, hr)) * smoothstep(0.62, 0.45, v) * (0.65 + 0.35 * sin(hr * 90.0));
      float fres = pow(1.0 - ndv, 2.2);
      if (vQ.x > 2.5) { a = 0.1 + 0.42 * organ + 0.18 * fres; c = mix(uTint2, uTint, 0.3) * (0.6 + organ); em = uTint2 * organ * 0.6; }
      else {
        a = 0.1 + 0.6 * fres + 0.14 * canal + 0.08 * fine + 0.3 * rim;
        c = mix(uTint, vec3(0.92, 0.95, 1.0), fres * 0.55); c = mix(c, uTint2, 0.7 * max(canal, rim));
        em = uTint2 * (canal * 0.5 + rim * 0.9 + 0.08) * (0.35 + 0.9 * vPulse);
      }
    } else {
      float s = abs(vQ.z), v = vQ.y;
      a = (vQ.x > 1.5 ? 0.42 : 0.5) * (1.0 - v * 0.75) * vQ.w * (1.0 - s * s * 0.6) * (vQ.x > 1.5 ? smoothstep(0.0, 0.2, v) * 0.75 : 1.0);
      c = mix(uTint2, uTint, v);
      float run = pow(0.5 + 0.5 * sin(v * 9.0 - uTime * 1.6 + vQ.x), 6.0);
      em = uTint2 * (0.12 + run) * (1.0 - v) * 0.8;
    }
    vec3 L = c * (E * (0.1 + 0.2 * wrap + 0.85 * thru) + S * 0.55) * 0.55 + em * uGlow * mix(5.0, 1.0, day);
    // Distant ones sink into the haze; nothing else dims what is drawn this late.
    float dist = length(vP), k = uAtmoH > 0.0 ? dot(uTau, vec3(0.333)) / uAtmoH : 0.0;
    float vis = exp(-k * dist) * clearOf(-vP.z, 0.6) * smoothstep(0.3, 1.6, dist);
    a = clamp(a, 0.0, 0.95) * vis;
    gl_FragColor = vec4(L * a, a * 0.8);
  }`;

/** Sunlight blocked by something enormous overhead, drawn over the finished ground. */
const SHADE_FRAG = /* glsl */ `
  varying vec2 vUv; uniform mat4 uInvProj; uniform vec4 uTC[4]; uniform vec3 uTF[4], uTR[4]; uniform vec3 uUpV; uniform float uManta;
  ${LIT_PARS}
  ${DEPTH_GLSL}
  void main() {
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0); vec3 rd = v.xyz / v.w; rd /= -rd.z;
    float z = viewDepth(vUv); if (z > 6000.0) discard;
    vec3 p = rd * z; float k = 0.0;
    float mu = dot(uSunV, uUpV);
    for (int i = 0; i < 4; i++) {
      if (uTC[i].w <= 0.0) continue;
      vec3 d = uTC[i].xyz - p; float t = dot(d, uUpV) / max(mu, 0.05); if (t < 5.0) continue;
      vec3 q = (uSunV * t - d) / uTC[i].w; float x = abs(dot(q, uTR[i])), y = dot(q, uTF[i]);
      float soft = 0.012 + t * 0.006 / uTC[i].w;
      float bw = mix(0.1, 0.15, uManta) * sqrt(max(0.0, 1.0 - pow(clamp(abs(y - 0.06) / 0.5, 0.0, 1.0), 2.0)));
      float b = smoothstep(bw + soft, bw - soft, x) * smoothstep(0.52 + soft, 0.52 - soft, abs(y));
      float wy = y - mix(0.14, 0.12, uManta) + x * mix(0.55, 0.45, uManta), wc = mix(0.07, 0.24, uManta) * max(0.0, 1.0 - x / mix(0.45, 0.72, uManta));
      b = max(b, smoothstep(wc + soft, wc - soft, abs(wy)) * step(0.001, wc));
      k = max(k, b * exp(-t / 2600.0));
    }
    k *= smoothstep(0.03, 0.2, mu) * (1.0 - smoothstep(2500.0, 6000.0, z)) * 0.55;
    if (k < 0.004) discard;
    gl_FragColor = vec4(vec3(0.0), k);
  }`;

// ---------------------------------------------------------------------------------------------

type Plan = 'titan' | 'jelly' | 'strider' | 'flock' | 'peeper';
interface Coat { a: Rgb; b: Rgb; belly: Rgb; glow: Rgb }

interface Swarm {
  mesh: THREE.InstancedMesh;
  pose: THREE.InstancedBufferAttribute;
  slope: THREE.InstancedBufferAttribute | null;
}

/** What all species share: a name for the scanner and cells that fill and empty around the player. */
abstract class Species {
  cells: Cell[] = [];
  protected live = new Map<string, boolean>();
  private center = new THREE.Vector3();
  abstract readonly size: number;
  abstract readonly range: number;
  readonly name: string;
  constructor(protected life: Life, readonly plan: Plan, readonly note: string, protected rng: Rng) {
    this.name = speciesName(rng);
  }
  roam(f: THREE.Vector3) {
    if (this.center.distanceToSquared(f) > (this.size * 0.25) ** 2) {
      this.center.copy(f);
      this.cells = cellsAround(f.clone().normalize(), this.life.R, this.size, this.range, hash32(this.life.body.def.seed, this.plan.length * 977 + this.plan.charCodeAt(0)));
      const keep = new Set(this.cells.map((c) => c.key));
      for (const k of this.live.keys()) if (!keep.has(k)) {
        this.live.delete(k);
        this.drop(k);
      }
    }
    // Fill the nearest empty cell; one a frame keeps terrain lookups cheap.
    for (const c of this.cells) {
      if (this.live.has(c.key)) continue;
      if (this.life.budget < 14) return;
      this.live.set(c.key, true);
      this.spawn(c, new Rng(c.seed));
    }
  }
  protected abstract spawn(c: Cell, rng: Rng): void;
  protected abstract drop(key: string): void;
  abstract update(dt: number, time: number, f: THREE.Vector3): void;
  /** Calls back with a position in planet axes and the creature's radius. */
  abstract each(cb: (p: THREE.Vector3) => void): void;
}

const m4 = new THREE.Matrix4(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), vp = new THREE.Vector3(), vq = new THREE.Vector3();

class Titans extends Species {
  readonly size = 6000;
  readonly range = 13_000;
  private pods: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; alt: number; a: number; b: number; w: number; ph: number; list: { lag: number; side: number; up: number; s: number; ph: number }[] }[] = [];
  private swarm: Swarm | null = null;
  private far: Swarm | null = null;
  readonly manta: boolean;
  readonly at: { p: THREE.Vector3; f: THREE.Vector3; r: THREE.Vector3; s: number; d: number }[] = [];
  constructor(life: Life, rng: Rng, coat: Coat) {
    const manta = rng.chance(0.42);
    super(life, 'titan', rng.pick(manta
      ? ['Never lands. Eats weather.', 'Glides for decades between wingbeats that matter.', 'Its shadow arrives first and stays longest.']
      : ['Filter feeder. The food is up there. Do not ask what it is.', 'Sings below hearing. You felt it before you saw it.', 'Older than the forest on its back.', 'Mass estimate withheld. The scanner is embarrassed.']), rng);
    this.manta = manta;
    const s: GliderShape = { kind: manta ? 'manta' : 'whale', span: manta ? rng.range(0.55, 0.78) : rng.range(0.27, 0.44), sweep: manta ? rng.range(0.2, 0.42) : rng.range(0.14, 0.3), chord: manta ? rng.range(0.9, 1.15) : rng.range(0.13, 0.19), fins: rng.int(1, 3), tail: rng.range(0.85, 1.35), seed: rng.seed(), lumps: rng.chance(0.65) ? 1 : 0.25 };
    const mat = life.skin('glider', GLIDER_VERT, GLIDER_COLOR, coat, manta ? 7 : 8, new THREE.Vector4(s.lumps > 0.5 ? 1 : 0.15, manta ? 0 : 1, 1, 0), {
      uFlap: { value: new THREE.Vector4(manta ? 0.42 : 0.34, manta ? 0.17 : 0.1, s.span + 0.1, manta ? 0.02 : 0.05) },
    });
    life.grow(gliderJob(s, 1), (g) => (this.swarm = life.swarm(g, mat, 12, null, false)));
    life.grow(gliderJob(s, 2.1, 0.0035), (g) => (this.far = life.swarm(g, mat, 40, null, false)));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.5)) return;
    const [e, n] = tangents(c.dir);
    const a = rng.range(900, 2100), b = rng.range(900, 2100), R = this.life.R;
    let top = 0;
    for (let i = 0; i < 9; i++) {
      const t = (i / 8) * TAU, k = i === 8 ? 0 : 1;
      top = Math.max(top, this.life.height(vp.copy(c.dir).multiplyScalar(R).addScaledVector(e, Math.cos(t) * a * k).addScaledVector(n, Math.sin(t) * b * k).normalize()));
    }
    const big = rng.range(150, 300) * (this.manta ? 0.85 : 1);
    const list = [{ lag: 0, side: 0, up: 0, s: big, ph: rng.range(0, TAU) }];
    const kids = rng.weighted([[0, 3], [1, 4], [2, 2], [4, 0.7]] as const);
    for (let i = 0; i < kids; i++) list.push({ lag: big * (0.5 + 0.55 * i) * rng.range(0.8, 1.2), side: (i % 2 ? -1 : 1) * big * rng.range(0.65, 1.0), up: rng.range(-0.3, 0.25) * big, s: big * rng.range(0.28, 0.62), ph: rng.range(0, TAU) });
    this.pods.push({ key: c.key, o: c.dir.clone(), e, n, alt: top + big * 0.6 + rng.range(90, 460), a, b, w: ((rng.chance(0.5) ? 1 : -1) * rng.range(11, 17)) / ((a + b) / 2), ph: rng.range(0, TAU), list });
  }
  protected drop(key: string) {
    this.pods = this.pods.filter((p) => p.key !== key);
  }
  update(_dt: number, time: number, f: THREE.Vector3) {
    this.at.length = 0;
    const R = this.life.R;
    let i = 0, j = 0;
    for (const p of this.pods)
      for (const m of p.list) {
        const t = p.ph + time * p.w - (Math.sign(p.w) * m.lag) / ((p.a + p.b) / 2);
        const st = Math.sin(t), ct = Math.cos(t), dir = Math.sign(p.w);
        vz.copy(p.e).multiplyScalar(-st * p.a * dir).addScaledVector(p.n, ct * p.b * dir).normalize();
        vq.copy(p.o).multiplyScalar(R).addScaledVector(p.e, ct * p.a).addScaledVector(p.n, st * p.b);
        vy.copy(vq).normalize();
        vx.copy(vy).cross(vz).normalize();
        vz.copy(vx).cross(vy);
        const bob = Math.sin(time * 0.045 + m.ph);
        vp.copy(vy).multiplyScalar(R + p.alt + m.up + bob * 26).addScaledVector(vx, m.side);
        // Bank into the turn, and nose up or down with the climb.
        vy.addScaledVector(vx, -dir * -0.16).normalize();
        vz.addScaledVector(vy, Math.cos(time * 0.045 + m.ph) * 0.07).normalize();
        vx.copy(vy).cross(vz).normalize();
        vy.copy(vz).cross(vx);
        const d = vp.distanceTo(f), s = m.s * smoothstep(this.range, this.range * 0.9, d);
        this.at.push({ p: vp.clone(), f: vz.clone(), r: vx.clone(), s, d });
        if (s <= 0) continue;
        const near = d < 1600 && i < 12, sw = near ? this.swarm : this.far;
        if (sw && (near || j < 40)) this.life.put(sw, near ? i++ : j++, s, [m.ph, m.ph / TAU, dir * -0.12, 0]);
      }
    this.at.sort((a, b) => a.d - b.d);
    if (this.swarm) this.life.flush(this.swarm, i);
    if (this.far) this.life.flush(this.far, j);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const t of this.at) cb(t.p);
  }
}

class Flocks extends Species {
  readonly size = 700;
  readonly range = 1500;
  private flocks: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; alt: number; n0: number; ph: number; s: number; speed: number; bits: Float32Array; at: THREE.Vector3 }[] = [];
  private swarm: Swarm | null = null;
  constructor(life: Life, rng: Rng, coat: Coat) {
    super(life, 'flock', rng.pick(['Votes on direction. The count is always close.', 'No leader has been found. Several have applied.', 'Each one knows six neighbours. It is enough.']), rng);
    const s: GliderShape = { kind: 'bird', span: rng.range(0.55, 0.95), sweep: rng.range(0.15, 0.5), chord: rng.range(0.8, 1.5), fins: 1, tail: 1, seed: 1, lumps: 0 };
    const mat = life.skin('glider', GLIDER_VERT, GLIDER_COLOR, coat, 3, new THREE.Vector4(0, 0, 0.25, 0), { uFlap: { value: new THREE.Vector4(9, 0.34, s.span, 0) } });
    life.grow(gliderJob(s, 1), (g) => (this.swarm = life.swarm(g, mat, 420, null, false)));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.42)) return;
    const [e, n] = tangents(c.dir);
    const h = Math.max(0, this.life.height(c.dir), this.life.height(vp.copy(c.dir).addScaledVector(e, 170 / this.life.R).normalize()), this.life.height(vp.copy(c.dir).addScaledVector(n, 170 / this.life.R).normalize()));
    const n0 = rng.int(45, 130), bits = new Float32Array(n0 * 4);
    for (let i = 0; i < n0 * 4; i += 4) {
      bits[i] = rng.gauss();
      bits[i + 1] = rng.gauss() * 0.5;
      bits[i + 2] = rng.gauss();
      bits[i + 3] = rng.next();
    }
    this.flocks.push({ key: c.key, o: c.dir.clone(), e, n, alt: h + rng.range(34, 85), n0, ph: rng.range(0, 1000), s: rng.range(1.7, 3.2), speed: rng.range(0.05, 0.08), bits, at: new THREE.Vector3() });
  }
  protected drop(key: string) {
    this.flocks = this.flocks.filter((p) => p.key !== key);
  }
  update(_dt: number, time: number, f: THREE.Vector3) {
    if (!this.swarm) return;
    const R = this.life.R;
    let i = 0;
    const pos = (k: Flocks['flocks'][0], j: number, t: number, out: THREE.Vector3) => {
      const b = k.bits, lag = b[j + 3]! * 1.6, u = (t - lag) * k.speed * 4 + k.ph;
      // The crowd stretches, folds and turns inside out as it wheels.
      const x = 150 * Math.sin(u * 0.83) + 60 * Math.sin(u * 2.1 + 1), z = 150 * Math.cos(u * 0.71 + 0.6) + 50 * Math.cos(u * 1.9), y = 16 * Math.sin(u * 1.3);
      const w = u * 1.7 + b[j + 1]! * 0.8, sp = 15 + 9 * Math.sin(u * 1.1 + 2), c = Math.cos(w), s = Math.sin(w);
      const bx = b[j]! * c - b[j + 2]! * s, bz = b[j]! * s + b[j + 2]! * c;
      return out.copy(k.o).multiplyScalar(R + k.alt + y + b[j + 1]! * sp * (0.7 + 0.5 * Math.sin(u * 1.9)) + bx * 5 * Math.sin(w * 0.7)).addScaledVector(k.e, x + bx * sp).addScaledVector(k.n, z + bz * sp * (0.6 + 0.4 * Math.sin(u * 0.9)));
    };
    for (const k of this.flocks) {
      k.at.copy(k.o).multiplyScalar(R + k.alt);
      const near = smoothstep(this.range, this.range * 0.85, k.at.distanceTo(f));
      if (near <= 0) continue;
      for (let j = 0; j < k.n0 * 4 && i < 420; j += 4) {
        pos(k, j, time, vp);
        pos(k, j, time + 0.12, vq);
        if (j === 0) k.at.copy(vp);
        vz.copy(vq).sub(vp).normalize();
        vx.copy(k.o).cross(vz).normalize();
        vy.copy(vz).cross(vx);
        this.life.put(this.swarm, i++, k.s * near * (0.85 + 0.3 * k.bits[j + 3]!), [k.bits[j + 3]! * 90, k.bits[j + 3]!, 0, 0]);
      }
    }
    this.life.flush(this.swarm, i);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const k of this.flocks) cb(k.at);
  }
}

class Jellies extends Species {
  readonly size = 400;
  readonly range = 1700;
  private list: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; h: number; s: number; ph: number; rate: number; p: THREE.Vector3 }[] = [];
  private swarm: Swarm;
  private far: Swarm;
  private tail: number;
  constructor(life: Life, rng: Rng, coat: Coat) {
    super(life, 'jelly', rng.pick(['Mostly air. Entirely patient.', 'No brain, no plan, no predators. Draw your own conclusions.', 'Goes where the wind goes and takes the credit.', 'Harmless, if you do not hold hands.']), rng);
    this.tail = rng.range(2.2, 5);
    const mat = new THREE.ShaderMaterial({
      vertexShader: JELLY_VERT, fragmentShader: JELLY_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...life.body.lit, ...life.world.pipe.depthUniforms, uTime: life.time, uTail: { value: this.tail }, uDome: { value: rng.range(0.55, 1.15) }, uGlow: { value: rng.range(0.22, 0.5) },
        uTint: { value: new THREE.Color(...mixRgb([0.85, 0.88, 0.92], coat.glow, 0.4)) }, uTint2: { value: new THREE.Color(...mixRgb(coat.glow, [0.9, 0.9, 0.95], 0.4)) },
      },
    });
    life.trash.push(mat);
    this.swarm = life.swarm(jellyGeometry(rng, false), mat, 40, null, true);
    this.far = life.swarm(jellyGeometry(rng, true), mat, 110, null, true);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.4)) return;
    const [e, n] = tangents(c.dir), R = this.life.R;
    const count = rng.int(4, 12);
    const giant = rng.chance(0.3);
    for (let i = 0; i < count; i++) {
      const o = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.gauss() * 62).addScaledVector(n, rng.gauss() * 62).normalize();
      const s = giant && i === 0 ? rng.range(9, 15) : rng.range(1.4, 4.6);
      const h = Math.max(0, this.life.height(o)) + s * this.tail * 0.8 + 3 + Math.pow(rng.next(), 1.6) * 50;
      this.list.push({ key: c.key, o, e, n, h, s, ph: rng.next(), rate: rng.range(0.8, 1.25) / Math.pow(s / 3, 0.45), p: new THREE.Vector3() });
    }
  }
  protected drop(key: string) {
    this.list = this.list.filter((p) => p.key !== key);
  }
  update(_dt: number, time: number, f: THREE.Vector3) {
    let i = 0, m = 0;
    const R = this.life.R;
    for (const j of this.list) {
      const t = time * 0.05 + j.ph * 60;
      vp.copy(j.o).multiplyScalar(R + j.h + Math.sin(t * 2.3) * 2.2).addScaledVector(j.e, Math.sin(t) * 13).addScaledVector(j.n, Math.cos(t * 0.8) * 13);
      j.p.copy(vp);
      const d = vp.distanceTo(f), k = smoothstep(this.range, this.range * 0.8, d), near = d < 230 && i < 40;
      if (k <= 0 || (!near && m >= 110)) continue;
      vy.copy(j.o).addScaledVector(j.e, Math.cos(t) * 0.16).addScaledVector(j.n, -Math.sin(t * 0.8) * 0.16).normalize();
      vz.copy(j.n);
      vx.copy(vy).cross(vz).normalize();
      vz.copy(vx).cross(vy);
      this.life.put(near ? this.swarm : this.far, near ? i++ : m++, j.s * k, [j.ph, j.rate, 0, 0]);
    }
    this.life.flush(this.swarm, i);
    this.life.flush(this.far, m);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const j of this.list) cb(j.p);
  }
}

interface Walker { x: number; z: number; ox: number; oz: number; head: number; v: number; walk: number; amt: number; graze: number; down: boolean; next: number; s: number; h: number; ge: number; gn: number; ph: number; p: THREE.Vector3; seen: number; wary: number }
interface Herd { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; tx: number; tz: number; next: number; rng: Rng; list: Walker[] }

class Striders extends Species {
  readonly size = 400;
  readonly range = 1500;
  private herds: Herd[] = [];
  private near: Swarm | null = null;
  private far: Swarm | null = null;
  private tall: number;
  private turn = 0;
  private walkers: { h: Herd; w: Walker }[] = [];
  constructor(life: Life, rng: Rng, coat: Coat) {
    super(life, 'strider', rng.pick(['Grazes, wanders, disapproves.', 'Shy at any distance you can afford.', 'Legs evolved first. The rest is still catching up.', 'Travels in families. Argues in subsonics.']), rng);
    const s: StriderShape = { legs: rng.chance(0.4) ? 6 : 4, neck: rng.range(0.98, 1.2), bulk: rng.range(0.85, 1.3), hump: rng.chance(0.4) ? rng.range(0.3, 0.9) : 0, horn: rng.chance(0.5) ? rng.range(0.6, 1.3) : 0, crest: 0, tail: rng.range(0.5, 1.3), spines: 0 };
    if (!s.hump) s.spines = rng.range(0.55, 1.15);
    if (!s.horn) s.crest = rng.chance(0.7) ? rng.range(0.7, 1.4) : 0;
    this.tall = rng.range(2.6, 6.5);
    const r = striderRig(s);
    const v3 = (a: P3[]) => a.map((p) => new THREE.Vector3(...p));
    const uniforms = { uHip: { value: v3(r.hips) }, uKnee: { value: v3(r.knees) }, uNeck: { value: v3(r.neck) } };
    const vert = striderVert(s.legs);
    const mat = life.skin(`strider${s.legs}`, vert, STRIDER_COLOR, coat, 1.6, new THREE.Vector4(rng.range(14, 34), rng.range(-12, 12), rng.next() < 0.5 ? 1 : 0, life.body.def.type === 'exotic' ? 0.7 : 0), uniforms);
    const depth = life.depthMat(`strider${s.legs}`, vert, uniforms);
    life.grow(striderJob(s, 0.0165, 0), (g) => (this.near = life.swarm(g, mat, 40, depth, false, true)));
    life.grow(striderJob(s, 0.045, 0.011), (g) => (this.far = life.swarm(g, mat, 90, null, false, true)));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.24)) return;
    const h0 = this.life.height(c.dir), R = this.life.R;
    if (h0 < 4 && this.life.body.def.ocean) return;
    const [e, n] = tangents(c.dir);
    const herd: Herd = { key: c.key, o: c.dir.clone(), e, n, tx: 0, tz: 0, next: 0, rng, list: [] };
    const count = rng.int(4, 9);
    for (let i = 0; i < count; i++) {
      const x = rng.gauss() * this.tall * 4, z = rng.gauss() * this.tall * 4;
      const h = this.life.height(vp.copy(c.dir).multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, z).normalize());
      if (this.life.body.def.ocean && h < 2) continue;
      const young = i > 2 && rng.chance(0.3);
      herd.list.push({ x, z, ox: x, oz: z, head: rng.range(0, TAU), v: 0, walk: rng.range(0, TAU), amt: 0, graze: rng.chance(0.5) ? 1 : 0, down: true, next: rng.range(0, 8), s: this.tall * (young ? rng.range(0.42, 0.6) : rng.range(0.85, 1.12)), h, ge: 0, gn: 0, ph: rng.next(), p: new THREE.Vector3(), seen: 0, wary: 0 });
    }
    if (!herd.list.length) return;
    this.herds.push(herd);
    this.walkers = this.herds.flatMap((h) => h.list.map((w) => ({ h, w })));
  }
  protected drop(key: string) {
    this.herds = this.herds.filter((p) => p.key !== key);
    this.walkers = this.herds.flatMap((h) => h.list.map((w) => ({ h, w })));
  }
  private dirOf(h: Herd, x: number, z: number, out: THREE.Vector3) {
    return out.copy(h.o).multiplyScalar(this.life.R).addScaledVector(h.e, x).addScaledVector(h.n, z).normalize();
  }
  /** Refreshes the ground under a few walkers each frame, near ones more often. */
  private feel(f: THREE.Vector3) {
    const W = this.walkers;
    for (let k = 0; k < W.length && this.life.budget >= 3; k++) {
      this.turn = (this.turn + 1) % W.length;
      const { h, w } = W[this.turn]!;
      const far = w.p.distanceToSquared(f) > 250 * 250;
      if (w.seen > 0 && far && (this.turn + this.life.frame) % 5) continue;
      if (w.seen > 0 && w.v < 0.02) continue;
      const d = w.s * 0.35;
      const a = this.life.height(this.dirOf(h, w.x + d, w.z, vq)), b = this.life.height(this.dirOf(h, w.x - d * 0.5, w.z + d * 0.866, vq)), c = this.life.height(this.dirOf(h, w.x - d * 0.5, w.z - d * 0.866, vq));
      const t = w.seen ? 0.5 : 1;
      w.h += ((a + b + c) / 3 - w.h) * t;
      w.ge += ((a - (b + c) / 2) / (1.5 * d) - w.ge) * t;
      w.gn += ((b - c) / (1.732 * d) - w.gn) * t;
      w.seen = 1;
    }
  }
  update(dt: number, _time: number, f: THREE.Vector3) {
    dt = Math.min(dt, 0.1);
    this.feel(f);
    let i = 0, j = 0;
    const R = this.life.R, sea = !!this.life.body.def.ocean;
    for (const h of this.herds) {
      // Where the player stands on this herd's own little map.
      const o = vq.copy(h.o).multiplyScalar(R);
      const fx = vp.copy(f).sub(o).dot(h.e), fz = vp.dot(h.n), low = Math.abs(f.length() - R - h.list[0]!.h) < 60;
      h.next -= dt;
      if (h.next < 0) {
        h.next = h.rng.range(25, 70);
        const a = h.rng.range(0, TAU), r = h.rng.chance(0.4) ? 0 : h.rng.range(20, 130);
        h.tx = Math.cos(a) * r;
        h.tz = Math.sin(a) * r;
      }
      for (const w of h.list) {
        let dx = h.tx + w.ox - w.x, dz = h.tz + w.oz - w.z;
        const dl = Math.hypot(dx, dz) || 1;
        let want = dl > w.s * 1.2 ? w.s * 0.32 : 0;
        dx /= dl; dz /= dl;
        for (const q of h.list) {
          if (q === w) continue;
          const ax = w.x - q.x, az = w.z - q.z, d2 = ax * ax + az * az, m = (w.s + q.s) * 0.62;
          if (d2 < m * m && d2 > 1e-4) {
            const k = (1 - Math.sqrt(d2) / m) * 2.2;
            dx += (ax / Math.sqrt(d2)) * k; dz += (az / Math.sqrt(d2)) * k;
            want = Math.max(want, w.s * 0.18);
          }
        }
        // Shy: heads come up first, then they leave.
        const px = w.x - fx, pz = w.z - fz, pd = Math.hypot(px, pz) || 1, shy = 11 + w.s * 2.6;
        w.wary = low ? smoothstep(shy * 2.4, shy * 1.6, pd) : 0;
        if (low && pd < shy) {
          const k = 1 - pd / shy;
          dx = (px / pd) * 3 + dx * 0.3; dz = (pz / pd) * 3 + dz * 0.3;
          want = w.s * (0.45 + 0.9 * k);
        }
        const wet = sea && w.h < 1.2, up = (dx * w.ge + dz * w.gn) / (Math.hypot(dx, dz) || 1);
        if (wet) { dx = w.ge * 8 - w.x * 0.02; dz = w.gn * 8 - w.z * 0.02; want = Math.max(want, w.s * 0.4); }
        else if (Math.abs(up) > 0.62) want *= 0.35;
        const th = Math.atan2(dx, dz);
        let da = ((th - w.head + Math.PI) % TAU + TAU) % TAU - Math.PI;
        if (want < 0.01) da = 0;
        w.head += clamp(da, -1, 1) * dt * 0.95 * (want > 0 ? 1 : 0);
        const go = want * (0.25 + 0.75 * Math.max(0, Math.cos(da)));
        w.v += (go - w.v) * damp(1.3, dt);
        w.x += Math.sin(w.head) * w.v * dt;
        w.z += Math.cos(w.head) * w.v * dt;
        w.walk += (w.v * dt) / (0.36 * w.s);
        w.amt += (clamp(w.v / (w.s * 0.22), 0, 1.25) - w.amt) * damp(4, dt);
        w.next -= dt;
        if (w.next < 0) {
          w.down = !w.down;
          w.next = w.down ? 6 + w.ph * 14 : 3 + w.ph * 6;
        }
        const g = w.down && w.v < w.s * 0.12 && w.wary < 0.3 ? 1 : 0;
        w.graze += (g - w.graze) * damp(0.9, dt);

        this.dirOf(h, w.x, w.z, vy);
        w.p.copy(vy).multiplyScalar(R + w.h);
        const dist = w.p.distanceTo(f), s = w.s * smoothstep(this.range, this.range * 0.85, dist);
        if (s <= 0) continue;
        vp.copy(w.p);
        vz.copy(h.e).multiplyScalar(Math.sin(w.head)).addScaledVector(h.n, Math.cos(w.head));
        vx.copy(vy).cross(vz).normalize();
        vz.copy(vx).cross(vy);
        const sw = dist < 150 ? this.near : this.far;
        if (!sw) continue;
        const at = sw === this.near ? i++ : j++;
        if (at >= sw.pose.count) continue;
        // Heading z = (sin, cos) in (east, north); its right hand is (cos, -sin).
        sw.slope!.setXY(at, w.ge * Math.cos(w.head) - w.gn * Math.sin(w.head), w.ge * Math.sin(w.head) + w.gn * Math.cos(w.head));
        this.life.put(sw, at, s, [w.walk, w.amt, w.graze * (1 - w.wary), w.ph]);
      }
    }
    if (this.near) this.life.flush(this.near, i);
    if (this.far) this.life.flush(this.far, j);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const { w } of this.walkers) if (w.p.lengthSq() > 0) cb(w.p);
  }
}

class Peepers extends Species {
  readonly size = 400;
  readonly range = 520;
  private list: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; h: number; s: number; ph: number; head: number; hide: number; calm: number; hop: number; p: THREE.Vector3 }[] = [];
  private swarm: Swarm | null = null;
  /** How far down is out of sight, all but the top of an eye. */
  private sink: number;
  constructor(life: Life, rng: Rng, coat: Coat) {
    super(life, 'peeper', rng.pick(['Has never seen anything like you. Is taking notes.', 'Believes that if it cannot see you, that was the plan.', 'Stares. This is the whole behaviour.', 'Colonial. Holds grudges in rotation.']), rng);
    const s: PeeperShape = { eyes: rng.chance(0.35) ? 1 : 2, stalk: rng.range(0.12, 0.34), belly: rng.range(0.85, 1.15) };
    this.sink = 0.73 + s.stalk;
    const mat = life.skin('peeper', PEEPER_VERT, PEEPER_COLOR, coat, 1.9, new THREE.Vector4(), {});
    life.grow(peeperJob(s, 0.023), (g) => (this.swarm = life.swarm(g, mat, 70, life.depthMat('peeper', PEEPER_VERT, {}), false)));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.75)) return;
    const [e, n] = tangents(c.dir), R = this.life.R;
    const cx = rng.range(-120, 120), cz = rng.range(-120, 120);
    const count = rng.int(6, 13);
    for (let i = 0; i < count; i++) {
      const o = c.dir.clone().multiplyScalar(R).addScaledVector(e, cx + rng.gauss() * 4).addScaledVector(n, cz + rng.gauss() * 4).normalize();
      const h = this.life.height(o);
      if (this.life.body.def.ocean && h < 2) return;
      this.list.push({ key: c.key, o, e, n, h, s: rng.range(0.75, 1.2) * (rng.chance(0.2) ? 0.6 : 1), ph: rng.next(), head: rng.range(0, TAU), hide: 0, calm: 0, hop: 0, p: o.clone().multiplyScalar(R + h) });
    }
  }
  protected drop(key: string) {
    this.list = this.list.filter((p) => p.key !== key);
  }
  update(dt: number, time: number, f: THREE.Vector3) {
    if (!this.swarm) return;
    let i = 0;
    for (const c of this.list) {
      const d = c.p.distanceTo(f);
      const k = smoothstep(this.range, this.range * 0.75, d);
      if (k <= 0 || i >= 70) continue;
      // Everyone turns to look. Get close and they are suddenly not here.
      vq.copy(f).sub(c.p);
      const th = Math.atan2(vq.dot(c.e), vq.dot(c.n)) + (d > 45 ? Math.sin(time * 0.13 + c.ph * 50) * 1.8 : 0);
      const da = (((th - c.head + Math.PI) % TAU) + TAU) % TAU - Math.PI;
      c.head += da * damp(1.2 + c.ph * 2.5, dt);
      if (d < 4.2 + c.ph * 2.2) c.calm = 2.5 + c.ph * 5;
      else c.calm -= dt;
      c.hide += ((c.calm > 0 ? 1 : 0) - c.hide) * damp(c.calm > 0 ? 11 : 1.6, dt);
      const hop = d < 60 && c.hide < 0.05 ? Math.max(0, Math.sin(time * 5.5 + c.ph * 9)) * smoothstep(0.93, 1, Math.sin(time * 0.37 + c.ph * 71)) * 0.22 : 0;
      vy.copy(c.o);
      vp.copy(c.p).addScaledVector(vy, (hop - c.hide * this.sink) * c.s);
      vz.copy(c.e).multiplyScalar(Math.sin(c.head)).addScaledVector(c.n, Math.cos(c.head));
      vx.copy(vy).cross(vz).normalize();
      vz.copy(vx).cross(vy);
      this.life.put(this.swarm, i++, c.s * k, [c.ph, c.hide, Math.sin(time * 0.21 + c.ph * 33) * 0.3 * (d < 30 ? 1 : 0.4), 0]);
    }
    this.life.flush(this.swarm, i);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const c of this.list) cb(c.p);
  }
}

/** Everything that moves by itself on one world. */
export class Life {
  readonly R: number;
  readonly time = { value: 0 };
  readonly trash: { dispose(): void }[] = [];
  /** Terrain lookups left this frame. */
  budget = 0;
  frame = 0;
  private root = new THREE.Group();
  private sky: FxFollow;
  private skyRoot = new THREE.Group();
  private anchor = new THREE.Vector3();
  private species: Species[] = [];
  private work = new SlowWork();
  private shade: THREE.Mesh | null = null;
  private f = new THREE.Vector3();
  private dead = false;

  constructor(readonly world: World, readonly body: PlanetBody) {
    const def = body.def;
    this.R = def.radius;
    this.sky = new FxFollow(body.group);
    this.sky.add(this.skyRoot);
    body.group.add(this.root);
    world.fx.add(this.sky);
    if (def.creatures <= 0 || body.giant) return;
    const rng = new Rng(hash32(def.seed, 0x11fe));
    // Always something in the sky and something on the ground.
    const plans: Plan[] = [rng.chance(0.55) ? 'titan' : 'jelly', rng.chance(0.6) ? 'strider' : 'peeper'];
    const rest = (['titan', 'jelly', 'strider', 'peeper', 'flock'] as const).filter((p) => !plans.includes(p));
    if (rng.chance(0.35 + def.creatures * 0.6)) plans.push(rng.pick(rest));
    const make = { titan: Titans, jelly: Jellies, strider: Striders, flock: Flocks, peeper: Peepers };
    for (const p of plans) {
      const r = new Rng(rng.seed());
      this.species.push(new make[p](this, r, this.coat(r, p)));
    }
    const t = this.species.find((s) => s instanceof Titans);
    if (t) this.shade = this.makeShade(t.manta);
  }

  get kinds(): { plan: string; name: string; note: string }[] {
    return this.species.map((s) => ({ plan: s.plan, name: s.name, note: s.note }));
  }

  private coat(rng: Rng, plan: Plan): Coat {
    const d = this.body.def, p = d.palette, wild = d.type === 'exotic';
    const hue = rng.next();
    const earth: Rgb = rng.pick([[0.2, 0.12, 0.07], [0.27, 0.19, 0.11], [0.12, 0.11, 0.1], [0.3, 0.16, 0.08], [0.16, 0.17, 0.13]] as Rgb[]);
    let a = mixRgb(earth, p.rock, rng.range(0.1, 0.45));
    if (wild) a = mixRgb(a, d.flora?.leaf ?? hsl(hue, 0.5, 0.4), rng.range(0.15, 0.42));
    // Living skin is duller than leaves.
    const grey = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;
    a = mixRgb(a, [grey, grey * 0.95, grey * 0.88], 0.42);
    if (plan === 'titan') a = mixRgb(a, rng.pick([[0.05, 0.075, 0.1], [0.07, 0.07, 0.085], [0.09, 0.055, 0.05]] as Rgb[]), 0.75);
    if (plan === 'flock') a = mixRgb(a, [0.04, 0.04, 0.045], 0.6);
    const b = rng.chance(0.78) ? mixRgb(a, [0.02, 0.016, 0.014], 0.82) : mixRgb(a, wild ? hsl(hue, 0.5, 0.45) : [0.5, 0.36, 0.2], 0.6);
    const pale: Rgb = mixRgb([0.5, 0.44, 0.36], p.sand, 0.35);
    const glow = plan === 'peeper' ? rng.pick([[0.85, 0.5, 0.08], [0.55, 0.6, 0.16], [0.35, 0.62, 0.72], [0.8, 0.3, 0.06]] as Rgb[]) : hsl(rng.pick([0.48, 0.55, 0.07, 0.92, 0.74]) + rng.range(-0.03, 0.03), 0.8, 0.62);
    return { a, b, belly: plan === 'titan' || plan === 'flock' ? mixRgb(pale, a, plan === 'flock' ? 0.7 : 0.3) : pale, glow };
  }

  skin(key: string, vert: string, color: string, coat: Coat, scale: number, mark: THREE.Vector4, extra: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
    const c = (v: Rgb) => ({ value: new THREE.Color(...v) });
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8 }), this.body.lit, {
      key: `life-${key}`,
      uniforms: { uDetail: { value: this.world.tex.detail }, uCA: c(coat.a), uCB: c(coat.b), uCC: c(coat.belly), uGlowC: c(coat.glow), uTime: this.time, uSkin: { value: scale }, uMark: { value: mark }, ...extra },
      vertPars: vert,
      vertNormal: 'vec3 rp = position; rig(rp, objectNormal);',
      vertBegin: 'transformed = rp;',
      fragPars: SKIN_PARS,
      color, normal: SKIN_NORMAL, rough: SKIN_ROUGH, emissive: SKIN_GLOW,
    });
    this.trash.push(m);
    return m;
  }
  /** Shadows have to pose the same way the body does. */
  depthMat(key: string, vert: string, uniforms: Record<string, THREE.IUniform>): THREE.Material {
    const m = new THREE.MeshDepthMaterial();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, { uTime: this.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);');
    };
    m.customProgramCacheKey = () => `life-depth-${key}`;
    this.trash.push(m);
    return m;
  }

  grow(job: SdfJob, done: (g: THREE.BufferGeometry) => void) {
    const self = this;
    this.work.add((function* () {
      const g = yield* sdfMesh(job);
      if (!self.dead) done(g);
      else g.dispose();
    })());
  }

  swarm(g: THREE.BufferGeometry, mat: THREE.Material, max: number, depth: THREE.Material | null, fx: boolean, slope = false): Swarm {
    const pose = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPose', pose);
    const sl = slope ? new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage) : null;
    if (sl) g.setAttribute('aSlope', sl);
    const mesh = new THREE.InstancedMesh(g, mat, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = !!depth;
    if (depth) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = depth;
    }
    (fx ? this.skyRoot : this.root).add(mesh);
    this.trash.push(g, mesh);
    return { mesh, pose, slope: sl };
  }
  /** Writes one instance from the shared basis vectors vx, vy, vz and position vp. */
  put(s: Swarm, i: number, scale: number, pose: [number, number, number, number]) {
    m4.makeBasis(vx, vy, vz).scale(vq.setScalar(scale)).setPosition(vp.x - this.anchor.x, vp.y - this.anchor.y, vp.z - this.anchor.z);
    s.mesh.setMatrixAt(i, m4);
    s.pose.setXYZW(i, ...pose);
  }
  flush(s: Swarm, n: number) {
    s.mesh.count = Math.min(n, s.pose.count);
    s.mesh.visible = n > 0;
    s.mesh.instanceMatrix.needsUpdate = s.pose.needsUpdate = true;
    if (s.slope) s.slope.needsUpdate = true;
  }
  height(dir: THREE.Vector3): number {
    this.budget--;
    return this.body.heightAt(dir);
  }

  private makeShade(manta: boolean): THREE.Mesh {
    const arr = <T>(f: () => T) => Array.from({ length: 4 }, f);
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHADE_FRAG,
      uniforms: { ...this.body.lit, ...this.world.pipe.depthUniforms, uInvProj: { value: this.world.camera.projectionMatrixInverse }, uTC: { value: arr(() => new THREE.Vector4()) }, uTF: { value: arr(() => new THREE.Vector3()) }, uTR: { value: arr(() => new THREE.Vector3()) }, uUpV: { value: new THREE.Vector3() }, uManta: { value: manta ? 1 : 0 } },
      transparent: true, depthTest: false, depthWrite: false,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    q.frustumCulled = false;
    q.renderOrder = -5;
    q.visible = false;
    q.onBeforeRender = (_r, _s, cam) => {
      // Set at draw time, when this frame's camera and planet are both final.
      const mv = m4.multiplyMatrices(cam.matrixWorldInverse, this.body.group.matrixWorld);
      const near = (this.species.find((s) => s instanceof Titans) as Titans).at;
      const u = m.uniforms;
      for (let i = 0; i < 4; i++) {
        const t = near[i], c = (u.uTC!.value as THREE.Vector4[])[i]!;
        if (!t || t.s <= 0) { c.set(0, 0, 0, 0); continue; }
        vp.copy(t.p).applyMatrix4(mv);
        c.set(vp.x, vp.y, vp.z, t.s);
        (u.uTF!.value as THREE.Vector3[])[i]!.copy(t.f).transformDirection(mv);
        (u.uTR!.value as THREE.Vector3[])[i]!.copy(t.r).transformDirection(mv);
      }
      (u.uUpV!.value as THREE.Vector3).copy(this.f).normalize().transformDirection(mv);
      m.uniformsNeedUpdate = true;
    };
    this.world.fx.add(q);
    this.trash.push(m, q.geometry);
    return q;
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3) {
    if (!this.species.length) return;
    this.time.value = time % 36_000;
    this.frame++;
    const f = this.body.toLocal(focusWorld, this.f);
    const alt = f.length() - this.R;
    const on = alt < 16_000 && this.body === this.world.nearest;
    this.root.visible = this.sky.visible = on;
    if (this.shade) this.shade.visible = on && alt < 1500 && !!(this.species.find((s) => s instanceof Titans) as Titans).at.length;
    if (!on) return;
    this.work.run(5);
    if (f.distanceToSquared(this.anchor) > 1500 * 1500) {
      this.anchor.copy(f);
      this.root.position.copy(f);
      this.skyRoot.position.copy(f);
    }
    this.budget = 40;
    // Take turns going first, so no species starves another of terrain lookups.
    for (let i = 0; i < this.species.length; i++) {
      const s = this.species[(this.frame + i) % this.species.length]!;
      if (alt < s.range * 1.2) s.roam(f);
    }
    for (const s of this.species) s.update(dt, time, f);
  }

  nearby(focusWorld: THREE.Vector3, max: number): { kind: 'creature'; name: string; note: string; dist: number; pos: THREE.Vector3 }[] {
    const f = this.body.toLocal(focusWorld, new THREE.Vector3());
    const all: { s: Species; d: number; p: THREE.Vector3 }[] = [];
    if (this.root.visible) for (const s of this.species) s.each((p) => all.push({ s, d: p.distanceTo(f), p }));
    all.sort((a, b) => a.d - b.d);
    return all.slice(0, max).map(({ s, d, p }) => ({ kind: 'creature', name: s.name, note: s.note, dist: d, pos: p.clone().applyQuaternion(this.body.quat).add(this.body.pos) }));
  }

  dispose() {
    this.dead = true;
    this.work.clear();
    this.body.group.remove(this.root);
    this.world.fx.remove(this.sky);
    if (this.shade) this.world.fx.remove(this.shade);
    for (const t of this.trash) t.dispose();
    this.species.length = 0;
  }
}
