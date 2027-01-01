import { lerp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { faceDir, nodeSize } from '../universe/cubesphere';
import { Terrain, type SurfaceSample } from '../universe/terrain';
import type { PlanetDef } from '../universe/types';
import { blank, verdureOf } from '../universe/verdure';
import { Square, strew, wood } from './plant';

/** Terrain chunk resolution, in cells per side. */
export const GRID = 64;
/** Texture coordinates repeat after this many metres, which keeps them small enough for float32. */
export const TILE = 4096;

export interface ChunkRequest { kind: 'chunk'; planet: number; face: number; level: number; x: number; y: number; /** Any plants but the plain few, and so ground painted to go with them. */ lush?: number }
export interface ScatterRequest { kind: 'scatter' | 'shrubs' | 'grass'; planet: number; face: number; level: number; x: number; y: number; /** How much is to grow there, 1 being all of it. 0 is what there was before there were kinds of plants. See plant.ts. */ lush?: number }
export type BuildRequest = ChunkRequest | ScatterRequest;

export interface ChunkResult {
  kind: 'chunk';
  center: Vec3;
  radius: number;
  maxH: number;
  position: Float32Array;
  normal: Int16Array;
  color: Uint8Array;
  mat: Uint8Array;
  tile: Float32Array;
}
export interface ScatterResult {
  kind: 'scatter' | 'shrubs' | 'grass';
  center: Vec3;
  /** Instance matrices (16 floats) and tints (3 floats) for each variety. */
  sets: { mesh: string; matrices: Float32Array; tints: Float32Array }[];
}
export type BuildResult = ChunkResult | ScatterResult;

const lay = blank();
const smp: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };
const mod = (a: number, m: number) => a - Math.floor(a / m) * m;

export function buildChunk(t: Terrain, q: ChunkRequest): ChunkResult {
  const N = GRID, S = N + 3; // one ring of extra samples for normals
  const R = t.R;
  const cells = 1 << q.level;
  const step = 2 / cells / N;
  const u0 = -1 + (2 * q.x) / cells, v0 = -1 + (2 * q.y) / cells;
  const spacing = nodeSize(R, q.level) / N;
  const minWave = Math.max(1.5, spacing * 1.6);
  const d: Vec3 = [0, 0, 0];
  const c: Vec3 = faceDir(q.face, u0 + 1 / cells, v0 + 1 / cells, [0, 0, 0]);
  const center: Vec3 = [c[0] * R, c[1] * R, c[2] * R];

  const P = new Float64Array(S * S * 3);
  const H = new Float64Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      faceDir(q.face, u0 + (i - 1) * step, v0 + (j - 1) * step, d);
      const h = t.height(d[0], d[1], d[2], minWave);
      const k = j * S + i;
      H[k] = h;
      P[k * 3] = d[0] * (R + h) - center[0];
      P[k * 3 + 1] = d[1] * (R + h) - center[1];
      P[k * 3 + 2] = d[2] * (R + h) - center[2];
    }

  const V = N + 1;
  const count = V * V + V * 4;
  const position = new Float32Array(count * 3);
  const normal = new Int16Array(count * 4);
  const color = new Uint8Array(count * 4);
  const mat = new Uint8Array(count * 4);
  const tile = new Float32Array(count * 3);
  const tx = mod(center[0], TILE), ty = mod(center[1], TILE), tz = mod(center[2], TILE);
  let radius = 0, maxH = -Infinity;
  const green = q.lush ? verdureOf(t) : null, brooks = !!green?.hasBrooks();

  for (let j = 0; j < V; j++)
    for (let i = 0; i < V; i++) {
      const o = j * V + i, k = (j + 1) * S + i + 1;
      const l = (k - 1) * 3, r = (k + 1) * 3, b = (k - S) * 3, a = (k + S) * 3;
      const ax = P[r]! - P[l]!, ay = P[r + 1]! - P[l + 1]!, az = P[r + 2]! - P[l + 2]!;
      const bx = P[a]! - P[b]!, by = P[a + 1]! - P[b + 1]!, bz = P[a + 2]! - P[b + 2]!;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= nl; ny *= nl; nz *= nl;
      const px = P[k * 3]!, py = P[k * 3 + 1]!, pz = P[k * 3 + 2]!, h = H[k]!;
      const il = 1 / (R + h);
      const ux = (px + center[0]) * il, uy = (py + center[1]) * il, uz = (pz + center[2]) * il;
      const slope = nx * ux + ny * uy + nz * uz;
      t.surface(ux, uy, uz, h, slope, smp);
      if (green) { green.at(ux, uy, uz, h, slope, smp, lay, minWave); green.paint(lay, smp, ux, uy, uz, minWave); if (brooks) smp.lava = lay.brook; }
      // Hollows gather shade, crests catch light.
      const curve = (H[k - 1]! + H[k + 1]! + H[k - S]! + H[k + S]! - 4 * h) / spacing;
      const ao = saturate(0.86 - curve * 0.22);
      position[o * 3] = px; position[o * 3 + 1] = py; position[o * 3 + 2] = pz;
      normal[o * 4] = nx * 32767; normal[o * 4 + 1] = ny * 32767; normal[o * 4 + 2] = nz * 32767; normal[o * 4 + 3] = smp.urban * 32767;
      // Stored as a square root so dark tones keep their precision in 8 bits.
      color[o * 4] = Math.sqrt(smp.r) * 255; color[o * 4 + 1] = Math.sqrt(smp.g) * 255; color[o * 4 + 2] = Math.sqrt(smp.b) * 255;
      color[o * 4 + 3] = ao * 255;
      mat[o * 4] = smp.rock * 255; mat[o * 4 + 1] = smp.snow * 255; mat[o * 4 + 2] = smp.green * 255; mat[o * 4 + 3] = smp.lava * 255;
      tile[o * 3] = px + tx; tile[o * 3 + 1] = py + ty; tile[o * 3 + 2] = pz + tz;
      const dl = px * px + py * py + pz * pz;
      if (dl > radius) radius = dl;
      if (h > maxH) maxH = h;
    }

  // Skirts: a border ring pushed down to hide cracks between detail levels.
  const drop = spacing * 5;
  let o = V * V;
  for (let e = 0; e < 4; e++)
    for (let i = 0; i < V; i++, o++) {
      const s = e === 0 ? i : e === 1 ? i * V + N : e === 2 ? N * V + (N - i) : (N - i) * V;
      const k = position.subarray(s * 3, s * 3 + 3);
      position[o * 3] = k[0]! - c[0] * drop; position[o * 3 + 1] = k[1]! - c[1] * drop; position[o * 3 + 2] = k[2]! - c[2] * drop;
      for (let m = 0; m < 4; m++) {
        normal[o * 4 + m] = normal[s * 4 + m]!;
        color[o * 4 + m] = color[s * 4 + m]!;
        mat[o * 4 + m] = mat[s * 4 + m]!;
      }
      for (let m = 0; m < 3; m++) tile[o * 3 + m] = tile[s * 3 + m]!;
    }
  return { kind: 'chunk', center, radius: Math.sqrt(radius), maxH, position, normal, color, mat, tile };
}

/** Index buffer shared by every chunk. */
export function chunkIndex(): Uint16Array {
  const N = GRID, V = N + 1;
  const out: number[] = [];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
      if ((i + j) & 1) out.push(a, b, d, a, d, c);
      else out.push(a, b, c, b, d, c);
    }
  for (let e = 0; e < 4; e++)
    for (let i = 0; i < N; i++) {
      const s = (k: number) => (e === 0 ? k : e === 1 ? k * V + N : e === 2 ? N * V + (N - k) : (N - k) * V);
      const t0 = V * V + e * V + i;
      out.push(s(i), t0, s(i + 1), s(i + 1), t0, t0 + 1);
    }
  return new Uint16Array(out);
}

export class Bag {
  m: number[] = [];
  t: number[] = [];
  constructor(readonly mesh: string) {}
  /** Places an upright instance: position, up axis, yaw, width scale, height scale. */
  add(px: number, py: number, pz: number, ux: number, uy: number, uz: number, yaw: number, sx: number, sy: number, tint: number, warm: number) {
    // Any vector not parallel to up gives a stable tangent frame.
    let ax = Math.abs(uy) < 0.9 ? 0 : 1, ay = Math.abs(uy) < 0.9 ? 1 : 0, az = 0;
    const d = ax * ux + ay * uy + az * uz;
    ax -= ux * d; ay -= uy * d; az -= uz * d;
    const l = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
    ax *= l; ay *= l; az *= l;
    const bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Columns x, y, z form a right-handed frame with y up.
    const xx = ax * c + bx * s, xy = ay * c + by * s, xz = az * c + bz * s;
    const zx = xy * uz - xz * uy, zy = xz * ux - xx * uz, zz = xx * uy - xy * ux;
    this.m.push(xx * sx, xy * sx, xz * sx, 0, ux * sy, uy * sy, uz * sy, 0, zx * sx, zy * sx, zz * sx, 0, px, py, pz, 1);
    this.t.push(tint * (1 + warm * 0.12), tint, tint * (1 - warm * 0.12));
  }
  /** The same with its x axis along `w`, which need not be level or a unit long. */
  along(px: number, py: number, pz: number, u: Vec3, w: Vec3, sx: number, sy: number, tint: number, warm: number) {
    const k = w[0] * u[0] + w[1] * u[1] + w[2] * u[2]; let x = w[0] - u[0] * k, y = w[1] - u[1] * k, z = w[2] - u[2] * k; const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-12) return; x /= l; y /= l; z /= l;
    this.m.push(x * sx, y * sx, z * sx, 0, u[0] * sy, u[1] * sy, u[2] * sy, 0, (y * u[2] - z * u[1]) * sx, (z * u[0] - x * u[2]) * sx, (x * u[1] - y * u[0]) * sx, 0, px, py, pz, 1);
    this.t.push(tint * (1 + warm * 0.12), tint, tint * (1 - warm * 0.12));
  }
}

export function buildScatter(t: Terrain, q: ScatterRequest): ScatterResult {
  const def = t.def, R = t.R;
  const cells = 1 << q.level;
  const size = 2 / cells;
  const u0 = -1 + q.x * size, v0 = -1 + q.y * size;
  const c = faceDir(q.face, u0 + size / 2, v0 + size / 2, [0, 0, 0]);
  const center: Vec3 = [c[0] * R, c[1] * R, c[2] * R];
  const metres = nodeSize(R, q.level);
  const rng = new Rng(hash32(def.seed, q.face, q.level, q.x, q.y, 5));
  const bags = new Map<string, Bag>();
  const bag = (k: string) => bags.get(k) ?? bags.set(k, new Bag(k)).get(k)!;
  const d: Vec3 = [0, 0, 0];
  const flora = def.flora;
  // Inside a city the city decides what stands where.
  if (t.urban(c[0], c[1], c[2]) > 0.6) return { kind: q.kind, center, sets: [] };

  const lush = q.lush ?? 0, grid = (G: number, least = 1.5) => { const W = G + 1, hs = new Float32Array(W * W), wave = Math.max(least, (metres / G) * 1.6); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { faceDir(q.face, u0 + (i / G) * size, v0 + (j / G) * size, d); hs[j * W + i] = t.height(d[0], d[1], d[2], wave); } return hs; };
  if (q.kind === 'shrubs') {
    if (lush > 0) strew(new Square(t, q, center, 48, grid(48), 16), verdureOf(t).hand.kinds.filter((k) => k.slot === 'shrub' || k.slot === 'odd'), lush, bag);
  } else if (q.kind === 'grass') {
    if (!lush && (!flora || flora.grass <= 0)) return { kind: q.kind, center, sets: [] };
    // Heights on the finest terrain grid, so blades sit exactly on the rendered ground.
    const G = 48, W = G + 1;
    const hs = new Float32Array(W * W);
    const minWave = Math.max(1.5, (metres / G) * 1.6);
    for (let j = 0; j < W; j++)
      for (let i = 0; i < W; i++) {
        faceDir(q.face, u0 + (i / G) * size, v0 + (j / G) * size, d);
        hs[j * W + i] = t.height(d[0], d[1], d[2], minWave);
      }
    const C = 12, CW = C + 1, ratio = G / C;
    const gs = new Float32Array(CW * CW);
    const cell = metres / G;
    for (let j = 0; j < CW; j++)
      for (let i = 0; i < CW; i++) {
        const gi = Math.min(G - 1, i * ratio), gj = Math.min(G - 1, j * ratio);
        const h = hs[gj * W + gi]!;
        const gx = (hs[gj * W + gi + 1]! - h) / cell, gy = (hs[(gj + 1) * W + gi]! - h) / cell;
        faceDir(q.face, u0 + (i / C) * size, v0 + (j / C) * size, d);
        t.surface(d[0], d[1], d[2], h, 1 / Math.sqrt(1 + gx * gx + gy * gy), smp);
        gs[j * CW + i] = def.ocean && h < 2 ? 0 : smp.green;
      }
    const S = lush > 0 ? new Square(t, q, center, G, hs, C) : null, turf = S && !!flora ? 0.42 + 0.5 * flora.grass : 0;
    if (S) { strew(S, S.V.hand.kinds.filter((k) => k.slot === 'flower' || k.slot === 'herb' || k.slot === 'floor'), lush, bag); for (let k = 0; k < gs.length; k++) { S.look((k % CW) / C, Math.floor(k / CW) / C, lay); gs[k] = lay.brook > 0.1 ? 0 : Math.max(gs[k]!, lay.turf * turf) * (1 - 0.5 * lay.wood); } }
    if (!flora || flora.grass <= 0) return done();
    const want = Math.floor(metres * metres * 1.15 * flora.grass);
    const n = Math.min(5600, lush > 0 ? want * 0.72 : want);
    const blades = bag('grass'), blooms = bag('bloom');
    for (let k = 0; k < n; k++) {
      const fu = rng.next(), fv = rng.next(), keep = rng.next();
      const cu = fu * C, cv = fv * C, ci = Math.min(C - 1, cu | 0), cj = Math.min(C - 1, cv | 0);
      const g = bil(gs, CW, ci, cj, cu - ci, cv - cj);
      if (keep > g * 1.25 - 0.12) continue;
      const hu = fu * G, hv = fv * G, hi = Math.min(G - 1, hu | 0), hj = Math.min(G - 1, hv | 0);
      const h = bil(hs, W, hi, hj, hu - hi, hv - hj);
      faceDir(q.face, u0 + fu * size, v0 + fv * size, d);
      const s = rng.range(0.55, 1.25) * (0.5 + 0.6 * g);
      const r = R + h - 0.03;
      const target = rng.chance(0.012) ? blooms : blades;
      target.add(d[0] * r - center[0], d[1] * r - center[1], d[2] * r - center[2], d[0], d[1], d[2], rng.range(0, 6.28), s, s * rng.range(0.7, 1.3), rng.range(0.7, 1.15), rng.range(-1, 1));
    }
  } else {
    const area = (metres * metres) / (230 * 230);
    const minWave = 2;
    const eps = 2 / R;
    const sampleAt = (fu: number, fv: number) => {
      faceDir(q.face, u0 + fu * size, v0 + fv * size, d);
      const [x, y, z] = d;
      const h = t.height(x, y, z, minWave);
      // Slope from two tangential steps.
      let ax = -y, ay = x, az = 0;
      if (x * x + y * y < 0.01) { ax = 0; ay = -z; az = y; }
      const l = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
      ax *= l; ay *= l; az *= l;
      const bx = y * az - z * ay, by = z * ax - x * az, bz = x * ay - y * ax;
      const h1 = t.height(x + ax * eps, y + ay * eps, z + az * eps, minWave) - h;
      const h2 = t.height(x + bx * eps, y + by * eps, z + bz * eps, minWave) - h;
      const slope = 1 / Math.sqrt(1 + (h1 * h1 + h2 * h2) / 4);
      t.surface(x, y, z, h, slope, smp);
      return { x, y, z, h, slope };
    };
    if (lush > 0) wood(new Square(t, q, center, 24, grid(24), 24), bag);
    else if (flora && flora.trees > 0) {
      const n = Math.floor(330 * area);
      for (let k = 0; k < n; k++) {
        const fu = rng.next(), fv = rng.next(), keep = rng.next(), size2 = rng.next(), kind = rng.next(), yaw = rng.range(0, 6.28), tint = rng.range(0.75, 1.15);
        faceDir(q.face, u0 + fu * size, v0 + fv * size, d);
        // Forests come in stands, with clearings between them.
        const stand = standDensity(t, d);
        if (keep > stand * flora.trees) continue;
        const p = sampleAt(fu, fv);
        if (p.slope < 0.82 || smp.snow > 0.5 || smp.green < 0.12 || (def.ocean && p.h < 3)) continue;
        const variant = kind < 0.6 ? 0 : kind < 0.9 ? 1 : 2;
        const s = (0.55 + 0.75 * size2 * size2) * lerp(0.8, 1.1, stand);
        const r = R + p.h - 0.25;
        bag(`tree${variant}`).add(p.x * r - center[0], p.y * r - center[1], p.z * r - center[2], p.x, p.y, p.z, yaw, s, s * rng.range(0.9, 1.15), tint, rng.range(-1, 1));
      }
    }
    const rocky = def.type === 'barren' || def.type === 'molten' ? 90 : def.type === 'desert' || def.type === 'ice' ? 60 : 42;
    const n = Math.floor(rocky * area);
    for (let k = 0; k < n; k++) {
      const fu = rng.next(), fv = rng.next(), pw = rng.next(), kind = rng.next(), yaw = rng.range(0, 6.28), keep = rng.next();
      const p = sampleAt(fu, fv);
      if (p.slope < 0.7 || (def.ocean && p.h < -4) || smp.lava > 0.4 || smp.urban > 0.02) continue;
      if (keep > 0.35 + smp.rock + 0.3) continue;
      const s = 0.25 + 4.2 * Math.pow(pw, 7) + 0.7 * pw;
      const r = R + p.h - s * 0.18;
      const variant = kind < 0.4 ? 0 : kind < 0.75 ? 1 : 2;
      bag(`rock${variant}`).add(p.x * r - center[0], p.y * r - center[1], p.z * r - center[2], p.x, p.y, p.z, yaw, s, s * rng.range(0.55, 1.1), rng.range(0.75, 1.1), rng.range(-0.6, 0.6));
    }
    if (def.type === 'exotic' || def.type === 'ice' || def.type === 'toxic' || def.type === 'molten') {
      const m = Math.floor((def.type === 'exotic' ? 16 : 7) * area);
      for (let k = 0; k < m; k++) {
        const fu = rng.next(), fv = rng.next(), s0 = rng.next(), yaw = rng.range(0, 6.28);
        faceDir(q.face, u0 + fu * size, v0 + fv * size, d);
        if (standDensity(t, d) < 0.55) continue;
        const p = sampleAt(fu, fv);
        if (p.slope < 0.75 || (def.ocean && p.h < 1) || smp.lava > 0.3 || smp.urban > 0.02) continue;
        const s = 0.6 + 3.4 * s0 * s0 * s0;
        const r = R + p.h - s * 0.12;
        bag('crystal').add(p.x * r - center[0], p.y * r - center[1], p.z * r - center[2], p.x, p.y, p.z, yaw, s, s * rng.range(0.8, 1.5), rng.range(0.8, 1.2), rng.range(-1, 1));
      }
    }
  }
  function done(): ScatterResult { return {
    kind: q.kind, center,
    sets: [...bags.values()].filter((b) => b.t.length).map((b) => ({ mesh: b.mesh, matrices: new Float32Array(b.m), tints: new Float32Array(b.t) })),
  }; }
  return done();
}

const bil = (a: Float32Array, w: number, i: number, j: number, fx: number, fy: number) =>
  lerp(lerp(a[j * w + i]!, a[j * w + i + 1]!, fx), lerp(a[(j + 1) * w + i]!, a[(j + 1) * w + i + 1]!, fx), fy);

const standNoise = new WeakMap<Terrain, (x: number, y: number, z: number) => number>();
function standDensity(t: Terrain, d: Vec3): number {
  let f = standNoise.get(t);
  if (!f) {
    const n = t.noise;
    f = (x, y, z) => n.fbm(x + 4000, y, z, 900, 3, 20, 0.55);
    standNoise.set(t, f);
  }
  return smoothstep(-0.12, 0.38, f(d[0] * t.R, d[1] * t.R, d[2] * t.R));
}

export function build(planets: Map<number, Terrain>, q: BuildRequest): BuildResult {
  const t = planets.get(q.planet);
  if (!t) throw new Error(`unknown planet ${q.planet}`);
  return q.kind === 'chunk' ? buildChunk(t, q) : buildScatter(t, q);
}

export function transferables(r: BuildResult): ArrayBuffer[] {
  if (r.kind === 'chunk') return [r.position.buffer, r.normal.buffer, r.color.buffer, r.mat.buffer, r.tile.buffer] as ArrayBuffer[];
  return r.sets.flatMap((s) => [s.matrices.buffer, s.tints.buffer]) as ArrayBuffer[];
}

export const makeTerrains = (defs: PlanetDef[]) => new Map(defs.map((d) => [d.id, new Terrain(d)]));
