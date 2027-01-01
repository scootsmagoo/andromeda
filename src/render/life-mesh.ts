import * as THREE from 'three';
import { clamp, lerp, saturate, smoothstep } from '../core/math';
import { hash32 } from '../core/rng';
import { spend } from '../core/spare';
import { dirToFace, faceDir } from '../universe/cubesphere';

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
  /** Told which block is next, so a field made of many parts can ignore the distant ones. `r` is 0 on the way back through. */
  enter?(block: number, x: number, y: number, z: number, r: number): void;
  /** Cells to leave out, because a finer mesh covers them. */
  skip?(x: number, y: number, z: number): boolean;
}

/** Naive surface nets over a sparse grid. A generator, so big meshes can be spread over frames. */
export function* sdfMesh(job: SdfJob): Generator<void, THREE.BufferGeometry> {
  const { sdf, min, max, cell } = job;
  const B = 4;
  const n = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / cell[a]! / B) * B) as [number, number, number];
  const [nx, ny, nz] = n;
  const sx = 1, sy = nx + 1, sz = (nx + 1) * (ny + 1);
  const val = new Float32Array(sz * (nz + 1)).fill(1, sz * nz);
  const [cx, cy, cz] = cell;
  const X = (i: number) => min[0] + i * cx, Y = (j: number) => min[1] + j * cy, Z = (k: number) => min[2] + k * cz;
  const reach = 0.5 * Math.hypot(cx, cy, cz) * B * 1.3;
  let busy = 0;
  for (let k = 0; k < nz; k += B) {
    // The far sides of the box are outside. Written a slab at a time, as touching four megabytes at once takes as many milliseconds.
    for (let c = k; c < k + B; c++) { val.fill(1, c * sz + ny * sy, (c + 1) * sz); for (let j = 0; j < ny; j++) val[c * sz + j * sy + nx] = 1; }
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const bx = X(i + B / 2), by = Y(j + B / 2), bz = Z(k + B / 2);
        job.enter?.(-1, bx, by, bz, 0);
        const d = sdf(bx, by, bz);
        const near = Math.abs(d) < reach;
        if (near) job.enter?.((i + j * nx / B + k * nx * ny / B / B) / B, bx, by, bz, reach * 1.5 + d);
        if (near) for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++)
          val[i + a + (j + b) * sy + (k + c) * sz] = sdf(X(i + a), Y(j + b), Z(k + c));
        else for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) val[i + a + (j + b) * sy + (k + c) * sz] = d;
        if ((busy += near ? B * B * B : 1) > 200) { busy = 0; yield; }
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
        if (job.skip?.(X(i + 0.5), Y(j + 0.5), Z(k + 0.5))) continue;
        job.enter?.((i - (i % B) + ((j - (j % B)) * nx) / B + ((k - (k % B)) * nx * ny) / B / B) / B, 0, 0, 0, 0);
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
        if (++busy > 16) { busy = 0; yield; }
      }
    yield;
  }
  const V = (i: number, j: number, k: number) => vid[i + j * nx + k * nx * ny]!;
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz; k++) {
    if ((busy += nx * ny) > 6000) { busy = 0; yield; }
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const o = i + j * sy + k * sz, s = val[o]! < 0;
        if (s !== val[o + sx]! < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !s);
        if (s !== val[o + sy]! < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !s);
        if (s !== val[o + sz]! < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !s);
      }
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  yield;
  for (const a of extra) g.setAttribute(a.name, new THREE.Float32BufferAttribute(a.data, a.size));
  g.setIndex(idx);
  return g;
}

/** Runs queued generators a few milliseconds at a time, most wanted first. */
export class SlowWork {
  private q: { g: Generator<void, void>; rank: () => number }[] = [];
  private now: Generator<void, void> | null = null;
  /** `rank` is how badly it is wanted, least first; Infinity is not yet. */
  add(g: Generator<void, void>, rank: () => number = () => 0) {
    this.q.push({ g, rank });
  }
  get idle() {
    return !this.q.length && !this.now;
  }
  run(ms: number) {
    if (this.idle || (!this.now && !this.q.some((q) => q.rank() < Infinity))) return;
    spend(ms, () => {
      if (!this.now) {
        let best = -1, low = Infinity;
        for (let i = 0; i < this.q.length; i++) {
          const r = this.q[i]!.rank();
          if (r < low) { low = r; best = i; }
        }
        if (best < 0) return true;
        this.now = this.q.splice(best, 1)[0]!.g;
      }
      if (this.now.next().done) this.now = null;
      return this.idle;
    });
  }
  clear() {
    this.q.length = 0;
    this.now = null;
  }
}

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export type P3 = readonly [number, number, number];
/** Distance to a tapering rounded segment. */
export const bone = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = saturate((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
};
export const along = (x: number, y: number, z: number, a: P3, b: P3) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  return saturate(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz));
};
export const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
};

export const table = (t: readonly (readonly [number, number])[], z: number) => {
  if (z <= t[0]![0]) return t[0]![1];
  for (let i = 1; i < t.length; i++)
    if (z < t[i]![0]) {
      const a = t[i - 1]!, b = t[i]!;
      return lerp(a[1], b[1], smoothstep(a[0], b[0], z));
    }
  return t[t.length - 1]![1];
};

/** Swept, tapering blade reaching out along x. */
export function blade(ax: number, y: number, z: number, p: { x0: number; z0: number; y0: number; span: number; c0: number; c1: number; sweep: number; th: number; droop: number; hook?: number }) {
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
  /** Belongs under water: everything else that floats about is not drawn while the eye is. */
  wet = false;
  constructor(private src: THREE.Object3D) {
    super();
    this.matrixAutoUpdate = false;
  }
  override updateMatrixWorld() {
    this.matrixWorld.copy(this.src.matrixWorld);
    for (const c of this.children) c.updateMatrixWorld(true);
  }
}
