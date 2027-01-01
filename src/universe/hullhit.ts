import type { Vec3 } from '../core/math';
import { RIDGE, inVol, taperX, taperZ, type Block, type Vol } from './cityvol';
import type { CityLayout } from './citylayout';

/**
 * Round things against prisms, along the whole of their way through a frame. The gap to a prism is never
 * overstated, so stepping forward by it cannot jump a wall however fast the ship.
 */

/** Metres from a point to a prism, block coordinates: at most the true distance outside, negative within. Leaves the way out in `out`. */
export function gapTo(v: Vol, x: number, y: number, z: number, out?: Vec3): number {
  const odd = v.a || v.lean ? inVol(v, x, z, Math.min(v.t, Math.max(0, y)), skew) : null, dx = odd ? odd[0] : x - v.x, dz = odd ? odd[1] : z - v.z, h = v.t - v.b, up = y - v.t, down = v.b - y;
  let g = up > down ? up : down, nx = 0, ny = up > down ? 1 : -1, nz = 0;
  // Sides lean in as the prism narrows.
  const lean = ((1 - v.taper) * Math.min(v.hx, v.hz)) / h, L = Math.sqrt(1 + lean * lean), k = Math.min(1, Math.max(0, (y - v.b) / h)), sides = v.n === RIDGE ? 4 : v.n;
  const hx = Math.max(v.hx * taperX(v, k), 1e-3), hz = Math.max(v.hz * taperZ(v, k), 1e-3);
  if (v.n > 8) {
    const d = ((Math.hypot(dx / hx, dz / hz) - 1) * Math.min(hx, hz)) / L;
    if (d > g) { const l = Math.hypot(dx / hx / hx, dz / hz / hz) || 1; g = d; nx = dx / hx / hx / l / L; nz = dz / hz / hz / l / L; ny = lean / L; }
  } else for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 6.283185307, c = Math.cos(a) / hx, s = Math.sin(a) / hz, m = Math.hypot(c, s), d = ((dx * c + dz * s - 1) / m) / L;
    if (d > g) { g = d; nx = c / m / L; nz = s / m / L; ny = lean / L; }
  }
  if (out) { if (v.a) { const c = Math.cos(v.a), s = Math.sin(v.a), n = nx; nx = n * c - nz * s; nz = n * s + nz * c; } out[0] = nx; out[1] = ny; out[2] = nz; }
  // What leans is a little nearer than it is level.
  return v.lean && g > 0 ? g * 0.97 : g;
}
const skew: [number, number] = [0, 0];

export interface Strike { /** Share of the way travelled. */ t: number; v: Vol; o: Block; /** Which ball. */ i: number; /** Way out, planet axes. */ n: Vec3; /** Where the ball's middle was, block metres. */ at: Vec3; /** Already inside at the start. */ stuck: boolean }

/** Block metres of a planet-axes point, as the block is drawn: flat, on the plane at its middle. */
export function intoBlock(o: Block, R: number, x: number, y: number, z: number, out: Vec3): Vec3 {
  const r = R + o.ground, a = x - o.dir[0] * r, b = y - o.dir[1] * r, c = z - o.dir[2] * r, { eu, ev, dir } = o, h = a * dir[0] + b * dir[1] + c * dir[2];
  const u = a * eu[0] + b * eu[1] + c * eu[2], v = a * ev[0] + b * ev[1] + c * ev[2], s = eu[0] * ev[0] + eu[1] * ev[1] + eu[2] * ev[2], k = 1 / (1 - s * s);
  out[0] = (u - s * v) * k; out[1] = h; out[2] = (v - s * u) * k;
  return out;
}
/** And back. */
export function outOfBlock(o: Block, R: number, x: number, y: number, z: number, out: Vec3): Vec3 {
  const r = R + o.ground + y;
  for (let i = 0; i < 3; i++) out[i] = o.dir[i]! * r + o.eu[i]! * x + o.ev[i]! * z;
  return out;
}

/** First touch of a ball of radius `r` going from a to b past some prisms, block coordinates. Share of the way, or -1. */
export function sweep(vols: readonly Vol[], a: Vec3, b: Vec3, r: number, hit: { v: Vol | null; stuck: boolean }): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  let best = 2;
  hit.v = null; hit.stuck = false;
  for (const v of vols) {
    const w = Math.max(v.hx, v.hz) * 1.45 + r + (v.lean ? Math.hypot(v.lean[0], v.lean[1]) * v.t : 0);
    if (Math.min(a[1], b[1]) - r > v.t || Math.max(a[1], b[1]) + r < v.b || Math.min(a[0], b[0]) > v.x + w || Math.max(a[0], b[0]) < v.x - w || Math.min(a[2], b[2]) > v.z + w || Math.max(a[2], b[2]) < v.z - w) continue;
    for (let t = 0, i = 0; i < 160 && t <= Math.min(1, best); i++) {
      const g = gapTo(v, a[0] + dx * t, a[1] + dy * t, a[2] + dz * t) - r;
      if (g < 0.02) { if (t < best) { best = t; hit.v = v; hit.stuck = i === 0 && g < -0.05; } break; }
      if (len < 1e-6) break;
      t += Math.max(g, 0.01) / len;
    }
  }
  return best <= 1 ? best : -1;
}

const pa: Vec3 = [0, 0, 0], pb: Vec3 = [0, 0, 0], hit = { v: null as Vol | null, stuck: false };

/** Blocks with anything tall enough within `reach` metres of a planet-axes point. */
export function blocksNear(L: CityLayout, x: number, y: number, z: number, reach: number, out: Block[]): Block[] {
  out.length = 0;
  const l = Math.hypot(x, y, z), up: Vec3 = [x / l, y / l, z / l], alt = l - L.R, q = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let e: Vec3 = [q[1]! * up[2] - q[2]! * up[1], q[2]! * up[0] - q[0]! * up[2], q[0]! * up[1] - q[1]! * up[0]];
  const m = Math.hypot(...e); e = [e[0] / m, e[1] / m, e[2] / m];
  const n: Vec3 = [up[1] * e[2] - up[2] * e[1], up[2] * e[0] - up[0] * e[2], up[0] * e[1] - up[1] * e[0]], k = Math.max(1, Math.ceil(reach / 60)), step = reach / k / L.R;
  if (alt > 5200) return out;
  for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) {
    const a = i * step, b = j * step, c = L.toCell(up[0] + e[0] * a + n[0] * b, up[1] + e[1] * a + n[1] * b, up[2] + e[2] * a + n[2] * b);
    if (out.some((o) => o.cx === c.cx && o.cy === c.cy && o.face === c.face)) continue;
    const o = L.fetch(c.face, c.cx, c.cy);
    if (o) out.push(o);
  }
  return out;
}

/** Balls of a hull against a town. `from` and `to` are the ship's middle, planet axes; `off` holds each ball's x, y, z from there, and its radius. */
export function strikeCity(L: CityLayout, blocks: readonly Block[], from: Vec3, to: Vec3, off: readonly number[], skip: (v: Vol, o: Block) => boolean): Strike | null {
  let best: Strike | null = null;
  for (const o of blocks) {
    const all = L.solid(o);
    if (!all.length) continue;
    for (let i = 0; i < off.length; i += 4) {
      const x = off[i]!, y = off[i + 1]!, z = off[i + 2]!, r = off[i + 3]!;
      intoBlock(o, L.R, from[0] + x, from[1] + y, from[2] + z, pa);
      intoBlock(o, L.R, to[0] + x, to[1] + y, to[2] + z, pb);
      const t = sweep(skipped(all, o, skip), pa, pb, r, hit);
      if (t < 0 || !hit.v || (best && t >= best.t)) continue;
      const n: Vec3 = [0, 0, 0], at: Vec3 = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t];
      gapTo(hit.v, at[0], at[1], at[2], n);
      const w: Vec3 = [0, 0, 0];
      for (let j = 0; j < 3; j++) w[j] = o.eu[j]! * n[0] + o.dir[j]! * n[1] + o.ev[j]! * n[2];
      best = { t, v: hit.v, o, i: i / 4, n: w, at, stuck: hit.stuck };
    }
  }
  return best;
}
const kept: Vol[] = [];
function skipped(all: readonly Vol[], o: Block, skip: (v: Vol, o: Block) => boolean) { kept.length = 0; for (const v of all) if (!skip(v, o)) kept.push(v); return kept; }

/** Metres along a ray to the first wall, or Infinity. For guns, eyes and warnings. Walks the street grid block by block. */
export function castCity(L: CityLayout, p: Vec3, d: Vec3, range: number, r = 0): { far: number; v: Vol; o: Block } | null {
  if (L.empty) return null;
  let last = -1;
  const step = 45;
  for (let s = 0; s < range; s += step) {
    const x = p[0] + d[0] * (s + step / 2), y = p[1] + d[1] * (s + step / 2), z = p[2] + d[2] * (s + step / 2), l = Math.hypot(x, y, z), alt = l - L.R;
    if (alt > 5200) { if (d[0] * x + d[1] * y + d[2] * z > 0) return null; continue; }
    const c = L.toCell(x, y, z), k = (c.face * 8192 + c.cx) * 8192 + c.cy;
    if (k === last || L.skyline(c.face, c.cx, c.cy) + 900 < alt) continue;
    last = k;
    const o = L.fetch(c.face, c.cx, c.cy);
    if (!o) continue;
    // The whole of the way past this block, with room at both ends for corners.
    const s0 = Math.max(0, s - step * 2), s1 = Math.min(range, s + 420);
    intoBlock(o, L.R, p[0] + d[0] * s0, p[1] + d[1] * s0, p[2] + d[2] * s0, pa);
    intoBlock(o, L.R, p[0] + d[0] * s1, p[1] + d[1] * s1, p[2] + d[2] * s1, pb);
    const t = sweep(L.solid(o), pa, pb, r, hit);
    if (t >= 0 && hit.v) return { far: s0 + (s1 - s0) * t, v: hit.v, o };
  }
  return null;
}
