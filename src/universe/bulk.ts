/**
 * Solid things in three dimensions, for places one can get at from above, below and inside. Everything is a distance: positive
 * outside, negative within. Metres of whatever patch it is laid out in. Pure: no drawing, no planets.
 */
export interface P3 { x: number; y: number; z: number }
export type Far = (x: number, y: number, z: number) => number;
/** A turn: three rows, taking patch metres into the thing's own. */
export type Turn = readonly [number, number, number, number, number, number, number, number, number];
export interface Lump { d: Far; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; /** So that it can be taken away: a door. */ id?: string; off?: boolean }

export const LEVEL: Turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Yaw about up, then pitch, then roll, as three's YXZ. Rows take the outside in. */
export function turned(yaw: number, pitch = 0, roll = 0): Turn {
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
  return [a * e + b * f * d, c * f, a * f * d - b * e, b * e * d - a * f, c * e, b * f + a * e * d, b * c, -d, a * c];
}
/** One frame laid in another: where its middle is and how it is turned. */
export interface Frame { x: number; y: number; z: number; t: Turn }
export const into = (f: Frame, x: number, y: number, z: number): [number, number, number] => { const t = f.t, a = x - f.x, b = y - f.y, c = z - f.z; return [t[0] * a + t[1] * b + t[2] * c, t[3] * a + t[4] * b + t[5] * c, t[6] * a + t[7] * b + t[8] * c]; };
export const outOf3 = (f: Frame, u: number, v: number, w: number): [number, number, number] => { const t = f.t; return [f.x + t[0] * u + t[3] * v + t[6] * w, f.y + t[1] * u + t[4] * v + t[7] * w, f.z + t[2] * u + t[5] * v + t[8] * w]; };
/** `b`, which lies in `a`, seen from outside both. */
export function within(a: Frame, b: Frame): Frame {
  const [x, y, z] = outOf3(a, b.x, b.y, b.z), p = b.t, q = a.t, m = (i: number, j: number) => p[i * 3]! * q[j]! + p[i * 3 + 1]! * q[3 + j]! + p[i * 3 + 2]! * q[6 + j]!;
  return { x, y, z, t: [m(0, 0), m(0, 1), m(0, 2), m(1, 0), m(1, 1), m(1, 2), m(2, 0), m(2, 1), m(2, 2)] };
}

const CELL = 5, PAD = 1.6, key = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + k + 512, NONE: readonly Lump[] = [];
/** Where along a body there is somebody to bump into things, metres over the feet, and how wide. */
export const BODY = [0.42, 0.9, 1.36] as const, GIRTH = 0.38;

export class Bulk {
  readonly lumps: Lump[] = [];
  private grid = new Map<number, Lump[]>();
  /** Everything is within this of the middle. */
  reach = 0;

  add(l: Lump): Lump {
    this.lumps.push(l);
    for (let i = Math.floor((l.x0 - PAD) / CELL); i <= Math.floor((l.x1 + PAD) / CELL); i++) for (let j = Math.floor((l.y0 - PAD) / CELL); j <= Math.floor((l.y1 + PAD) / CELL); j++) for (let k = Math.floor((l.z0 - PAD) / CELL); k <= Math.floor((l.z1 + PAD) / CELL); k++) { const q = key(i, j, k), have = this.grid.get(q); if (have) have.push(l); else this.grid.set(q, [l]); }
    this.reach = Math.max(this.reach, Math.hypot(Math.max(Math.abs(l.x0), Math.abs(l.x1)), Math.max(Math.abs(l.z0), Math.abs(l.z1))) + 1);
    return l;
  }
  /** A box round the middle of a frame. */
  box(f: Frame, hx: number, hy: number, hz: number, id?: string): Lump {
    const t = f.t, ex = Math.abs(t[0]) * hx + Math.abs(t[3]) * hy + Math.abs(t[6]) * hz, ey = Math.abs(t[1]) * hx + Math.abs(t[4]) * hy + Math.abs(t[7]) * hz, ez = Math.abs(t[2]) * hx + Math.abs(t[5]) * hy + Math.abs(t[8]) * hz, { x: X, y: Y, z: Z } = f;
    const d: Far = (x, y, z) => {
      const a = x - X, b = y - Y, c = z - Z, u = Math.abs(t[0] * a + t[1] * b + t[2] * c) - hx, v = Math.abs(t[3] * a + t[4] * b + t[5] * c) - hy, w = Math.abs(t[6] * a + t[7] * b + t[8] * c) - hz, m = Math.max(u, v, w);
      return m <= 0 ? m : Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0));
    };
    return this.add({ d, x0: X - ex, x1: X + ex, y0: Y - ey, y1: Y + ey, z0: Z - ez, z1: Z + ez, id });
  }
  bone(a: P3, b: P3, r: number, r2 = r, id?: string): Lump {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, l = ux * ux + uy * uy + uz * uz || 1, m = Math.max(r, r2);
    return this.add({ id, d: (x, y, z) => { const p = x - a.x, q = y - a.y, s = z - a.z, t = Math.max(0, Math.min(1, (p * ux + q * uy + s * uz) / l)); return Math.hypot(p - ux * t, q - uy * t, s - uz * t) - r - (r2 - r) * t; }, x0: Math.min(a.x, b.x) - m, x1: Math.max(a.x, b.x) + m, y0: Math.min(a.y, b.y) - m, y1: Math.max(a.y, b.y) + m, z0: Math.min(a.z, b.z) - m, z1: Math.max(a.z, b.z) + m });
  }
  ball(p: P3, r: number, id?: string): Lump { return this.bone(p, p, r, r, id); }
  open(id: string, off = true) { for (const l of this.lumps) if (l.id === id) l.off = off; }

  private at(x: number, y: number, z: number): readonly Lump[] { return this.grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL))) ?? NONE; }
  /** How far to the nearest solid thing, no more than `PAD` metres being of interest to anybody. */
  dist(x: number, y: number, z: number): number { let d = PAD; for (const l of this.at(x, y, z)) if (!l.off) { const q = l.d(x, y, z); if (q < d) d = q; } return d; }
  /** Pushes a ball out of everything, whichever way is shortest. True if anything was in the way. */
  push(p: P3, r: number): boolean {
    let any = false;
    for (let turn = 0; turn < 6; turn++) {
      let worst = r - 1e-4, hit: Lump | null = null;
      for (const l of this.at(p.x, p.y, p.z)) if (!l.off) { const q = l.d(p.x, p.y, p.z); if (q < worst) { worst = q; hit = l; } }
      if (!hit) break;
      const e = 0.02, d = hit.d; let gx = d(p.x + e, p.y, p.z) - d(p.x - e, p.y, p.z), gy = d(p.x, p.y + e, p.z) - d(p.x, p.y - e, p.z), gz = d(p.x, p.y, p.z + e) - d(p.x, p.y, p.z - e); const l = Math.hypot(gx, gy, gz);
      if (l < 1e-6) { gx = 0; gy = 1; gz = 0; } else { gx /= l; gy /= l; gz /= l; }
      const k = Math.min(1.2, r - worst); p.x += gx * k; p.y += gy * k; p.z += gz * k; any = true;
    }
    return any;
  }
  /** The same for somebody with their feet at `p`: every part of them that could be stuck is asked. */
  shove(p: P3, r = GIRTH): boolean {
    let any = false; const q = { x: 0, y: 0, z: 0 };
    for (let turn = 0; turn < 3; turn++) {
      let hit = false;
      for (const h of BODY) { q.x = p.x; q.y = p.y + h; q.z = p.z; if (this.push(q, r)) { p.x = q.x; p.y = q.y - h; p.z = q.z; hit = any = true; } }
      if (!hit) break;
    }
    return any;
  }
  /** Whether somebody with their feet here is in nobody's way. */
  fits(x: number, y: number, z: number, r = GIRTH) { for (const h of BODY) if (this.dist(x, y + h, z) < r) return false; return true; }
  /** Highest thing to stand on from a step over the feet to a little under them, or -Infinity. */
  floor(x: number, y: number, z: number, up = 0.5, down = 1.1): number {
    let t = y + up; const end = y - down;
    if (this.dist(x, t, z) <= 0) return -Infinity;
    for (let i = 0; i < 24 && t > end; i++) { const d = this.dist(x, t, z); if (d < 0.012) return t; t -= Math.max(0.012, d); }
    return -Infinity;
  }
  ceiling(x: number, y: number, z: number, high = 4): number {
    let t = y + 1; const end = y + high;
    if (this.dist(x, t, z) <= 0) return Infinity;
    for (let i = 0; i < 32 && t < end; i++) { const d = this.dist(x, t, z); if (d < 0.012) return t; t += Math.max(0.012, d); }
    return Infinity;
  }
  ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
    for (let t = 0, i = 0; t < max && i < 260; i++) { const d = this.dist(x + dx * t, y + dy * t, z + dz * t); if (d < 0.03) return t; t += Math.max(0.04, d * 0.95); }
    return max;
  }
  clear(a: P3, b: P3): boolean { const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1; return this.ray(a.x, a.y, a.z, (b.x - a.x) / l, (b.y - a.y) / l, (b.z - a.z) / l, l) >= l - 0.05; }
}

/** Where somebody could get to by swimming: every half metre of a box, starting from one spot. Slow; for tests, and for making sure. */
export function flood(S: Bulk, bed: (x: number, z: number) => number, from: P3, half: number, top: number, low: number, r = GIRTH, step = 0.5) {
  const n = Math.ceil((half * 2) / step), m = Math.ceil((top - low) / step), seen = new Uint8Array(n * n * m), X = (i: number) => -half + (i + 0.5) * step, Y = (j: number) => low + (j + 0.5) * step, beds = new Float32Array(n * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) beds[i * n + k] = bed(X(i), X(k));
  const at = (v: number) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / step))), id = (i: number, j: number, k: number) => (j * n + i) * n + k, can = (i: number, j: number, k: number) => Y(j) >= beds[i * n + k]! - step * 0.5 && S.fits(X(i), Y(j), X(k), r);
  const s = id(at(from.x), Math.max(0, Math.min(m - 1, Math.floor((from.y - low) / step))), at(from.z)), q = [s]; seen[s] = 1;
  while (q.length) {
    const c = q.pop()!, k = c % n, i = Math.floor(c / n) % n, j = Math.floor(c / n / n);
    for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) { const u = i + a, v = j + b, w = k + d; if (u < 0 || v < 0 || w < 0 || u >= n || w >= n || v >= m) continue; const e = id(u, v, w); if (seen[e]) continue; seen[e] = 2; if (can(u, v, w)) { seen[e] = 1; q.push(e); } }
  }
  /** Whether anywhere within `reach` of a point was got to. */
  return { can: (p: P3, reach: number): boolean => { const g = Math.ceil(reach / step), i = at(p.x), k = at(p.z), j = Math.floor((p.y - low) / step); for (let a = -g; a <= g; a++) for (let b = -g; b <= g; b++) for (let c = -g; c <= g; c++) { const u = i + a, v = j + b, w = k + c; if (u < 0 || v < 0 || w < 0 || u >= n || w >= n || v >= m || seen[id(u, v, w)] !== 1) continue; if (Math.hypot(X(u) - p.x, Y(v) - p.y, X(w) - p.z) <= reach) return true; } return false; }, count: seen.reduce((t, v) => t + (v === 1 ? 1 : 0), 0) };
}
