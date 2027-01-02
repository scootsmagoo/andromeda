import { clamp, lerp, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { faceDir, nodeSize } from '../universe/cubesphere';
import type { Lay, PlantKind } from '../universe/plants';
import type { SurfaceSample, Terrain } from '../universe/terrain';
import { blank, verdureOf, type Verdure } from '../universe/verdure';
import type { Bag, ScatterRequest } from './build';

/** Puts every kind of plant the world was dealt where it likes to be, a square of ground at a time. Three sizes of square: trees on the largest, shrubs, and what is underfoot. */
const bare = (): SurfaceSample => ({ r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 }), smp = bare(), lay = blank();
const KEYS = Object.keys(blank()) as (keyof Lay)[], K = KEYS.length;
const bil = (a: Float32Array, w: number, i: number, j: number, fx: number, fy: number) => lerp(lerp(a[j * w + i]!, a[j * w + i + 1]!, fx), lerp(a[(j + 1) * w + i]!, a[(j + 1) * w + i + 1]!, fx), fy);

/** One square, known by a grid of heights and a coarser one of what the ground is like. */
export class Square {
  readonly V: Verdure; readonly metres: number; readonly size: number; readonly u0: number; readonly v0: number; readonly area: number; readonly lays: Float32Array; private d: Vec3 = [0, 0, 0]; private q0: Vec3 = [0, 0, 0]; private q1: Vec3 = [0, 0, 0];
  constructor(readonly t: Terrain, readonly q: ScatterRequest, readonly center: Vec3, readonly G: number, readonly hs: Float32Array, readonly C: number) {
    this.V = verdureOf(t); this.size = 2 / (1 << q.level); this.metres = nodeSize(t.R, q.level); this.area = (this.metres * this.metres) / 1e4; this.u0 = -1 + q.x * this.size; this.v0 = -1 + q.y * this.size; this.lays = new Float32Array((C + 1) * (C + 1) * K);
    const W = G + 1, cell = this.metres / G, ratio = G / C, d = this.d;
    for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) {
      const gi = Math.min(G - 1, i * ratio), gj = Math.min(G - 1, j * ratio), h = hs[gj * W + gi]!, gx = (hs[gj * W + gi + 1]! - h) / cell, gy = (hs[(gj + 1) * W + gi]! - h) / cell, slope = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      faceDir(q.face, this.u0 + (i / C) * this.size, this.v0 + (j / C) * this.size, d); t.surface(d[0], d[1], d[2], h, slope, smp); this.V.at(d[0], d[1], d[2], h, slope, smp, lay); if (smp.urban > 0.02) { lay.rock = 0; lay.snow = 1; }
      for (let k = 0; k < K; k++) this.lays[(j * (C + 1) + i) * K + k] = lay[KEYS[k]!];
    }
  }
  height(fu: number, fv: number) { const G = this.G, u = clamp(fu, 0, 1) * G, v = clamp(fv, 0, 1) * G, i = Math.min(G - 1, u | 0), j = Math.min(G - 1, v | 0); return bil(this.hs, G + 1, i, j, u - i, v - j); }
  look(fu: number, fv: number, out: Lay): Lay {
    const C = this.C, u = fu * C, v = fv * C, i = Math.min(C - 1, u | 0), j = Math.min(C - 1, v | 0), x = u - i, y = v - j, a = this.lays, o = (j * (C + 1) + i) * K, p = o + (C + 1) * K;
    for (let k = 0; k < K; k++) out[KEYS[k]!] = lerp(lerp(a[o + k]!, a[o + K + k]!, x), lerp(a[p + k]!, a[p + K + k]!, x), y); return out;
  }
  dir(fu: number, fv: number): Vec3 { return faceDir(this.q.face, this.u0 + fu * this.size, this.v0 + fv * this.size, this.d); }
  /** Straight out of the ground there. */
  normal(fu: number, fv: number, out: Vec3): Vec3 {
    const e = 1.2 / this.metres, R = this.t.R, h = this.height(fu, fv), a = faceDir(this.q.face, this.u0 + (fu + e) * this.size, this.v0 + fv * this.size, this.q0), b = faceDir(this.q.face, this.u0 + fu * this.size, this.v0 + (fv + e) * this.size, this.q1), d = this.dir(fu, fv), ra = R + this.height(fu + e, fv), rb = R + this.height(fu, fv + e), r = R + h;
    const ax = a[0] * ra - d[0] * r, ay = a[1] * ra - d[1] * r, az = a[2] * ra - d[2] * r, bx = b[0] * rb - d[0] * r, by = b[1] * rb - d[1] * r, bz = b[2] * rb - d[2] * r; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.sqrt(x * x + y * y + z * z), s = l > 1e-9 ? (x * d[0] + y * d[1] + z * d[2] < 0 ? -1 : 1) / l : 0;
    if (!s) { out[0] = d[0]; out[1] = d[1]; out[2] = d[2]; return out; } x *= s; y *= s; z *= s; out[0] = x; out[1] = y; out[2] = z; return out;
  }
}
const nor: Vec3 = [0, 0, 0], way: Vec3 = [0, 0, 0];

/** Strews kinds over a square. `much` is the quality setting's share of them. */
export function strew(S: Square, kinds: readonly PlantKind[], much: number, bag: (k: string) => Bag) {
  const { t, center: c } = S, R = t.R, n = t.noise;
  for (const k of kinds) {
    const r = new Rng(hash32(t.def.seed, S.q.face, S.q.level, S.q.x, S.q.y, hash32(k.id.length, k.id.charCodeAt(0), k.id.charCodeAt(1), k.id.charCodeAt(2)))), off = hash32(k.id.charCodeAt(0), k.id.charCodeAt(1), k.id.charCodeAt(2), 5) % 5000;
    if (k.id === 'reed' || k.id === 'hedge') { along(S, k, k.id === 'reed' ? much : Math.min(1, much * 1.3), r, bag); continue; }
    const want = k.many * S.area * (k.many < 30 ? Math.min(1, 0.5 + 0.5 * much) : much) * (k.slot === 'floor' && (t.def.type === 'desert' || t.def.type === 'ice') ? (k.id === 'pebble' ? 1.3 : 2) : 1), N = Math.floor(want) + (r.next() < want % 1 ? 1 : 0), lo = (k.gap - 0.5) * 0.9, w = k.drift ? 1 / k.drift : 0;
    for (let i = 0; i < N; i++) {
      const fu = r.next(), fv = r.next(), keep = r.next(), yaw = r.next() * 6.283, sz = r.next(), tint = r.range(0.78, 1.15), warm = r.range(-1, 1), tall = r.range(0.88, 1.14);
      const like = k.where(S.look(fu, fv, lay)); if (like <= keep) continue;
      const d = S.dir(fu, fv), x = d[0], y = d[1], z = d[2]; let s = lerp(k.size[0], k.size[1], sz * sz);
      // Drifts: thick in the middle, and smaller ones straggling at the edge.
      if (w) { const q = n.get(x * R * w + off, y * R * w, z * R * w) * 0.9 - lo; if (q < 0.12 * (keep / like)) continue; s *= 0.72 + 0.28 * Math.min(1, q * 4); }
      const h = R + S.height(fu, fv) - 0.03 * s, o = bag(k.id);
      if (k.lies) { S.normal(fu, fv, nor); o.add(x * h - c[0], y * h - c[1], z * h - c[2], nor[0], nor[1], nor[2], yaw, s, s * tall, tint, warm); } else o.add(x * h - c[0], y * h - c[1], z * h - c[2], x, y, z, yaw, s, s * tall, tint, warm);
    }
  }
}
/** Things in lines: reeds on both banks of a brook, and hedges round fields that nobody remembers laying out. */
function along(S: Square, k: PlantKind, much: number, r: Rng, bag: (k: string) => Bag) {
  const reed = k.id === 'reed', { V, t, center: c } = S, R = t.R, n = t.noise; if (reed && !V.hasBrooks()) return;
  const f = reed ? (x: number, y: number, z: number) => V.brook(x, y, z) : (x: number, y: number, z: number) => (n.get(x / 190 + 51, y / 190, z / 190) + 0.07 * n.get(x / 37, y / 37 + 8, z / 37)) * 118;
  const N = Math.floor((reed ? 900 * much : 300) * S.area), e = 1 / S.metres;
  for (let i = 0; i < N; i++) {
    let fu = r.next(), fv = r.next(); const side = r.next() < 0.5 ? -1 : 1, far = r.next(), sz = r.next(), yaw = r.next() * 6.283, tint = r.range(0.8, 1.12), warm = r.range(-1, 1), d = S.dir(fu, fv), b0 = f(d[0] * R, d[1] * R, d[2] * R); if (Math.abs(b0) > (reed ? 30 : 26)) continue;
    const at = reed ? side * (1.5 + far * far * 3.4) : 0; let gu = 0, gv = 0, ok = true;
    for (let it = 0; it < 2; it++) { let q = S.dir(fu, fv); const b = f(q[0] * R, q[1] * R, q[2] * R); q = S.dir(fu + e, fv); gu = f(q[0] * R, q[1] * R, q[2] * R) - b; q = S.dir(fu, fv + e); gv = f(q[0] * R, q[1] * R, q[2] * R) - b; const g2 = gu * gu + gv * gv; if (g2 < 0.03) { ok = false; break; } const m = (at - b) / g2; fu += m * gu * e; fv += m * gv * e; }
    if (!ok || fu < 0 || fv < 0 || fu >= 1 || fv >= 1) continue;
    const like = k.where(S.look(fu, fv, lay)); if (like < (reed ? 0.15 + 0.6 * sz : 0.45)) continue;
    const q = S.dir(fu, fv), x = q[0], y = q[1], z = q[2];
    // Gaps to walk through, and whole stretches of country without.
    if (reed ? n.get(x * R / 21, y * R / 21, z * R / 21 + 4) < -0.12 : n.get(x * R / 1300 + 3, y * R / 1300, z * R / 1300) < 0.02 || n.get(x * R / 34, y * R / 34 + 2, z * R / 34) < -0.34) continue;
    const s = lerp(k.size[0], k.size[1], sz), h = R + S.height(fu, fv) - 0.06, o = bag(k.id); if (reed) { o.add(x * h - c[0], y * h - c[1], z * h - c[2], x, y, z, yaw, s, s * r.range(0.85, 1.2), tint, warm); continue; }
    const p = S.dir(fu - gv * e, fv + gu * e); way[0] = p[0] - x; way[1] = p[1] - y; way[2] = p[2] - z; const g = S.dir(fu, fv); o.along(g[0] * h - c[0], g[1] * h - c[1], g[2] * h - c[2], g, way, s, s * r.range(0.9, 1.12), tint, warm);
  }
}

/** Trees: whichever sort of wood it is here, with the old ones given room. */
export function wood(S: Square, bag: (k: string) => Bag) {
  const { t, V, center: c } = S, d = t.def, F = d.flora, R = t.R, r = new Rng(hash32(d.seed, S.q.face, S.q.level, S.q.x, S.q.y, 0x7e)), T = V.hand.trees, own = F && F.trees > 0, sorts: (PlantKind | null)[] = [...(own ? [null] : []), ...T]; const old: number[] = [];
  const put = (id: string, fu: number, fv: number, yaw: number, s: number, tall: number, tint: number, warm: number, sink = 0.22) => { const q = S.dir(fu, fv), h = R + t.height(q[0], q[1], q[2], 2) - sink; bag(id).add(q[0] * h - c[0], q[1] * h - c[1], q[2] * h - c[2], q[0], q[1], q[2], yaw, s, s * tall, tint, warm); };
  for (const k of V.hand.kinds) if (k.slot === 'giant' || k.id === 'snag') { const want = k.many * S.area, N = Math.floor(want) + (r.next() < want % 1 ? 1 : 0); for (let i = 0; i < N; i++) { const fu = r.next(), fv = r.next(), keep = r.next(), s = lerp(k.size[0], k.size[1], r.next()), yaw = r.next() * 6.283; if (k.where(S.look(fu, fv, lay)) <= keep) continue; put(k.id, fu, fv, yaw, s, r.range(0.9, 1.1), r.range(0.85, 1.1), r.range(-1, 1), k.slot === 'giant' ? 0.5 : 0.22); if (k.slot === 'giant') old.push(fu, fv); } }
  if (!sorts.length) return;
  const most = Math.max(...sorts.map((k) => k?.many ?? 62 * (F?.trees ?? 0))), N = Math.floor(most * S.area);
  for (let i = 0; i < N; i++) {
    const fu = r.next(), fv = r.next(), keep = r.next(), size = r.next(), kind = r.next(), yaw = r.next() * 6.283, tint = r.range(0.75, 1.15), warm = r.range(-1, 1), tall = r.range(0.9, 1.15); S.look(fu, fv, lay);
    // Two sorts mingle where they meet.
    const g = clamp((lay.grove + (kind - 0.5) * 0.22) * sorts.length, 0, sorts.length - 0.01), k = sorts[Math.floor(g)]!, many = k ? k.many : 62 * F!.trees, like = k ? k.where(lay) : lay.wood; if (keep >= (like * many) / most || lay.rock > 0.5 || lay.snow > (d.type === 'ice' ? 2 : 0.5)) continue;
    let near = false; for (let j = 0; j < old.length; j += 2) if (((old[j]! - fu) ** 2 + (old[j + 1]! - fv) ** 2) * S.metres * S.metres < 95) near = true; if (near) continue;
    // Smaller at the edge of the wood.
    if (k) put(k.id, fu, fv, yaw, lerp(k.size[0], k.size[1], size * size) * lerp(0.75, 1.05, lay.wood), tall, tint, warm); else { const v = kind * 7.31 % 1; put(`tree${v < 0.6 ? 0 : v < 0.9 ? 1 : 2}`, fu, fv, yaw, (0.55 + 0.75 * size * size) * lerp(0.8, 1.1, lay.wood), tall, tint, warm); }
  }
}
