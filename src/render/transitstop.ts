import type { Rgb } from '../core/math';
import type { Purpose } from '../universe/character';
import type { HullStyle } from '../universe/civ';
import { MAKES, floorOf, type Line } from '../universe/transit';
import { topAt, works, type Works } from '../universe/transitworks';
import { Mat, Soup } from './streetkit';
import { list, slabBox } from './transitcar';
import { dress } from './transitdress';
import type { Taste, TransitSheet } from './transitsheet';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], CAUTION: Rgb = [0.62, 0.45, 0.06];
const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export interface StopLook { station: number; line: Line; W: Works; H: number; style: HullStyle; T: Taste; S: TransitSheet; /** What the people next door would hang up: cloth, and lamps. */ cloth: Rgb; lamp: Rgb | null; /** What the town is for. */ purpose: Purpose }

/** One platform with all that stands on it, in its own axes, a piece at a time. Lifts move, and are made apart: `cage`. */
export function* platform(s: Soup, q: StopLook): Generator<void, void> {
  const { W, H, style, T, S, line } = q, m = MAKES[line.mode], C = line.colour, name = S.names[q.station]!, warm = q.lamp ?? T.warm;
  s.block(0, 0, 0, X, Z, Y);
  const metal = (c = T.steel) => s.use(Mat.Metal, c);
  for (const b of W.slabs) {
    const { x0, x1, z0, z1 } = b, y1 = b.t0, y0 = y1 - b.d;
    if (b.k === 'deck') {
      s.use(Mat.Plain, T.stone); slabBox(s, x0, x1, y0, y1, z0, z1);
      if (x0 === m.plat.x0) {
        // The edge: bumps underfoot, then a pale line, and the line's own colour for those looking up at it.
        s.use(Mat.Plain, CAUTION); s.quad(x0 + 0.32, y1 + 0.012, z1, x0 + 0.62, y1 + 0.012, z1, x0 + 0.62, y1 + 0.012, z0, x0 + 0.32, y1 + 0.012, z0);
        s.use(Mat.Plain, [0.7, 0.7, 0.66]); s.quad(x0, y1 + 0.012, z1, x0 + 0.12, y1 + 0.012, z1, x0 + 0.12, y1 + 0.012, z0, x0, y1 + 0.012, z0);
        s.use(Mat.Metal, dim(C, 0.8)); s.quad(x0 - 0.012, y1 - 0.24, z0, x0 - 0.012, y1 - 0.24, z1, x0 - 0.012, y1 - 0.08, z1, x0 - 0.012, y1 - 0.08, z0);
        if (H > 3) s.quad(x1 + 0.012, y1 - 0.3, z0, x1 + 0.012, y1 - 0.3, z1, x1 + 0.012, y1 - 0.12, z1, x1 + 0.012, y1 - 0.12, z0);
        s.use(Mat.Plain, dim(T.stone, 0.8)); for (let z = Math.ceil(z0 / 2.4) * 2.4; z < z1; z += 2.4) s.quad(x0 + 0.62, y1 + 0.006, z + 0.03, x1, y1 + 0.006, z + 0.03, x1, y1 + 0.006, z - 0.03, x0 + 0.62, y1 + 0.006, z - 0.03);
        // Where the doors will be.
        s.use(Mat.Plain, dim(C, 0.9)); for (let c = 0; c < m.cars; c++) for (const d of m.doors) { const z = -((m.cars - 1) / 2 - c) * (m.long + m.gap) + d; if (Math.abs(z) < z1 - 0.8) for (const e of [-1, 1]) { const a = z + e * (m.door + 0.12); s.quad(x0 + 0.7, y1 + 0.014, a + 0.06, x0 + 1.5, y1 + 0.014, a + 0.06, x0 + 1.5, y1 + 0.014, a - 0.06, x0 + 0.7, y1 + 0.014, a - 0.06); } }
      }
    } else if (b.k === 'stair') {
      const n = Math.round((b.t0 - b.t1) / 0.19), dz = (z1 - z0) / n, dy = (b.t0 - b.t1) / n;
      for (let i = 0; i < n; i++) { const a = z0 + i * dz, y = b.t0 - i * dy; s.use(Mat.Plain, T.stone); s.quad(x0, y, a + dz, x1, y, a + dz, x1, y, a, x0, y, a); s.quad(x0, y - dy, a + dz, x1, y - dy, a + dz, x1, y, a + dz, x0, y, a + dz); if (i % 24 === 23) yield; }
      s.use(Mat.Plain, [0.7, 0.7, 0.66]); for (let i = 0; i < n; i += 1) { const a = z0 + (i + 1) * dz, y = b.t0 - i * dy + 0.004; s.quad(x0, y, a, x1, y, a, x1, y, a - 0.04, x0, y, a - 0.04); }
      metal(); for (const x of [x0, x1]) s.quad(x, b.t0 - 0.45, z0, x, b.t1 - 0.45, z1, x, b.t1 + 0.12, z1, x, b.t0 + 0.12, z0); s.quad(x0, b.t0 - 0.45, z0, x1, b.t0 - 0.45, z0, x1, b.t1 - 0.45, z1, x0, b.t1 - 0.45, z1);
    } else if (b.k === 'rail') {
      const long = z1 - z0 > x1 - x0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, [ax, az, bx, bz] = long ? [x, z0, x, z1] : [x0, z, x1, z], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2));
      s.use(Mat.Rail, T.steel, T.steel, style === 'organic' ? 1.8 : 1.1); s.quad(ax, b.t0 - 0.06, az, bx, b.t1 - 0.06, bz, bx, b.t1 - 1.0, bz, ax, b.t0 - 1.0, az);
      metal(T.metal); s.rod(ax, b.t0, az, bx, b.t1, bz, 0.035, 0.035, 5); metal(); for (let i = 0; i <= n; i++) { const u = i / n, px = ax + (bx - ax) * u, pz = az + (bz - az) * u, t = topAt(b, pz); s.rod(px, t - 1.12, pz, px, t, pz, 0.03, 0.03, 4); }
    } else if (b.k === 'post') {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2, r = (x1 - x0) / 2; metal();
      if (y1 - y0 > 6) slabBox(s, x0, x1, y0, y1, z0, z1, 'tb'); else if (style === 'brass') s.turned(x, y0, z, [[r * 1.8, 0], [r * 1.8, 0.3], [r, 0.42], [r * 0.8, 1.5], [r * 0.7, y1 - y0 - 0.3], [r * 1.7, y1 - y0]], 8); else if (style === 'organic') s.turned(x, y0, z, [[r * 1.6, 0], [r * 0.8, 0.6], [r * 0.7, (y1 - y0) * 0.7], [r * 2.2, y1 - y0]], 7); else slabBox(s, x0, x1, y0, y1, z0, z1, 'tb');
    } else if (b.k === 'beam') { if (H > 3) { s.use(Mat.Plain, dim(T.stone, 0.75)); slabBox(s, x0, x1, y0, y1, z0, z1); } }
    else if (b.k === 'roof') yield* canopy(s, q, x0, x1, y0, y1, z0, z1, warm);
    else if (b.k === 'bench') {
      const wood: Rgb = style === 'clean' || style === 'crystal' ? T.metal : [0.2, 0.115, 0.055]; s.use(Mat.Plain, wood);
      for (const x of [x0 + 0.05, x0 + 0.2, x0 + 0.35]) slabBox(s, x, x + 0.11, y1 - 0.05, y1, z0, z1); for (const y of [y1 + 0.2, y1 + 0.38]) slabBox(s, x1 - 0.04, x1, y, y + 0.12, z0, z1);
      metal(); for (const z of [z0 + 0.12, z1 - 0.12]) { slabBox(s, x0 + 0.05, x1, y0, y1 - 0.05, z - 0.03, z + 0.03); s.rod(x1, y0, z, x1 + 0.03, y1 + 0.52, z, 0.025); }
    } else if (b.k === 'reader') {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2; metal(); slabBox(s, x - 0.05, x + 0.05, y0, y1 - 0.3, z - 0.05, z + 0.05); s.use(Mat.Metal, dim(C, 0.8)); slabBox(s, x0 - 0.02, x1 + 0.02, y1 - 0.34, y1, z0, z1); s.use(Mat.Lamp, C, C, 5);
      for (const e of [-1, 1]) { const f = e < 0 ? z0 - 0.004 : z1 + 0.004; s.quad(x0 + 0.03, y1 - 0.16, f, x1 - 0.03, y1 - 0.16, f, x1 - 0.03, y1 - 0.05, f, x0 + 0.03, y1 - 0.05, f); } s.quad(x0 - 0.024, y1 - 0.16, z0 + 0.03, x0 - 0.024, y1 - 0.16, z1 - 0.03, x0 - 0.024, y1 - 0.05, z1 - 0.03, x0 - 0.024, y1 - 0.05, z0 + 0.03);
    } else if (b.k === 'glass') {
      const long = z1 - z0 > x1 - x0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, [ax, az, bx, bz] = long ? [x, z0, x, z1] : [x0, z, x1, z];
      s.use(Mat.Rail, T.steel, T.steel, 2.4); s.quad(ax, y1, az, bx, y1, bz, bx, y0, bz, ax, y0, az);
      metal(); for (const [px, pz] of [[ax, az], [bx, bz]] as const) s.rod(px, y0, pz, px, y1, pz, 0.05, 0.05, 4); for (let y = y1; y > y0 - 0.1; y -= Math.min(3.5, Math.max(1.95, y1 - y0))) s.rod(ax, y, az, bx, y, bz, 0.035, 0.035, 4);
    }
    yield;
  }
  // The name, to be read from a carriage window, from the platform and from the street.
  for (const [x, y, z, hw, way] of W.boards) {
    const hh = (hw * 56) / 512, a = way === 0 ? 0 : (way * Math.PI) / 2, nx = -Math.sin(a), nz = Math.cos(a), d = 0.05, ex = Math.cos(a) * (hw + 0.06), ez = Math.sin(a) * (hw + 0.06);
    metal(); slabBox(s, x - Math.abs(ex) - Math.abs(nx) * d, x + Math.abs(ex) + Math.abs(nx) * d, y - hh - 0.05, y + hh + 0.13, z - Math.abs(ez) - Math.abs(nz) * d, z + Math.abs(ez) + Math.abs(nz) * d);
    for (const f of way === -1 ? [1] : [1, -1]) {
      const o = (d + 0.006) * f, t = f > 0 ? a : a + Math.PI; s.use(Mat.Lightbox, T.board, T.ink, 1.3); s.sign(x + nx * o, y, z + nz * o, hw, hh, name, t);
      s.use(Mat.Lamp, C, C, 1.3); const p = o + 0.002 * f; s.quad(x + nx * p - ex, y + hh + 0.02, z + nz * p - ez, x + nx * p + ex, y + hh + 0.02, z + nz * p + ez, x + nx * p + ex, y + hh + 0.09, z + nz * p + ez, x + nx * p - ex, y + hh + 0.09, z + nz * p - ez);
    }
  }
  yield;
  const [cx, cy, cz] = W.chart; metal(); slabBox(s, cx + 0.015, cx + 0.06, cy - 1.06, cy + 1.06, cz - 0.44, cz + 0.44); list(s, S, line, cx, cy, cz, 0.4, Math.PI / 2, line.stops.indexOf(q.station));
  // A tall sign for finding it by, where one comes in off the street.
  if (H > 3) { const [wx, wz] = W.way, x = wx + (line.mode === 'rail' ? 1.8 : 1.35), z = line.mode === 'rail' ? wz - 0.6 : 0, y = -H; metal(); s.rod(x, y - 1, z, x, y + 3.6, z, 0.06, 0.05, 6); s.use(Mat.Metal, dim(C, 0.8)); slabBox(s, x - 0.05, x + 0.05, y + 2.9, y + 3.7, z - 0.4, z + 0.4); s.use(Mat.Lamp, C, C, 2.2); for (const e of [-0.056, 0.056]) s.quad(x + e, y + 2.96, z - 0.34, x + e, y + 2.96, z + 0.34, x + e, y + 3.64, z + 0.34, x + e, y + 3.64, z - 0.34); s.use(Mat.Lamp, [1, 1, 0.95], C, 2.2); for (const e of [-0.06, 0.06]) for (const [u, v, a, b] of [[-0.18, 0.18, 0.2, 0.3], [-0.18, 0.18, 0.4, 0.5], [-0.2, -0.12, 0.12, 0.6], [0.12, 0.2, 0.12, 0.6]] as const) s.quad(x + e, y + 2.96 + a, z + u, x + e, y + 2.96 + a, z + v, x + e, y + 2.96 + b, z + v, x + e, y + 2.96 + b, z + u); }
  yield* dress(s, q, q.purpose);
}

/** The roof over a platform, as these people build one, with lamps on the underside. */
function* canopy(s: Soup, q: StopLook, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, warm: Rgb): Generator<void, void> {
  const { style, T, line } = q, C = line.colour, mid = (x0 + x1) / 2, n = Math.max(2, Math.round((z1 - z0) / 3.3));
  if (style === 'organic') {
    // Leaves, each with a rib.
    for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, c = (a + b) / 2; s.use(Mat.Cloth, [0.16, 0.24, 0.08], [0.2, 0.3, 0.1], 0.25); for (const [p, r] of [[a, c], [c, b]] as const) { const lo = p === a, h0 = lo ? y0 - 0.02 : y0 + 0.34, h1 = lo ? y0 + 0.34 : y0 - 0.02; s.quad(x1, h0, p, x1, h1, r, x0 - 0.3, h1 + 0.25, r, x0 - 0.3, h0 + 0.25, p); } s.use(Mat.Plain, T.steel); s.rod(x1, y0 + 0.33, c, x0 - 0.35, y0 + 0.6, c, 0.05, 0.02, 5); }
  } else if (style === 'crystal') {
    for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, c = (a + b) / 2; s.use(Mat.Metal, i & 1 ? T.metal : [0.2, 0.18, 0.4]); s.quad(x0, y0, a, x0, y0, b, mid, y0 + 0.75, c, mid, y0 + 0.75, c); s.quad(x1, y0, b, x1, y0, a, mid, y0 + 0.75, c, mid, y0 + 0.75, c); for (const z of [a, b]) s.quad(x0, y0, z, x1, y0, z, mid, y0 + 0.75, c, mid, y0 + 0.75, c); }
  } else if (style === 'brass') {
    const k = 6; for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI, b = ((i + 1) / k) * Math.PI, r = (x1 - x0) / 2; s.use(Mat.Metal, i & 1 ? T.metal : dim(T.metal, 0.75)); s.quad(mid + Math.cos(a) * r, y0 + 0.1 + Math.sin(a) * 0.7, z0, mid + Math.cos(a) * r, y0 + 0.1 + Math.sin(a) * 0.7, z1, mid + Math.cos(b) * r, y0 + 0.1 + Math.sin(b) * 0.7, z1, mid + Math.cos(b) * r, y0 + 0.1 + Math.sin(b) * 0.7, z0); }
    s.use(Mat.Cloth, q.cloth, [0.7, 0.62, 0.45], 0.5); for (const x of [x0, x1]) s.quad(x, y0 + 0.12, z0, x, y0 + 0.12, z1, x, y0 - 0.1, z1, x, y0 - 0.1, z0);
  } else if (style === 'patched') {
    for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, h = (i % 3) * 0.05; s.use(Mat.Metal, [[0.24, 0.13, 0.08], [0.2, 0.2, 0.19], [0.13, 0.17, 0.17]][(i * 7) % 3] as Rgb); slabBox(s, x0 - (i % 2) * 0.12, x1, y0 + h, y0 + h + 0.05, a, b + 0.08); } s.use(Mat.Plain, T.steel); for (const x of [x0 + 0.2, x1 - 0.2]) slabBox(s, x - 0.05, x + 0.05, y0 - 0.12, y0, z0, z1);
  } else { s.use(Mat.Metal, T.body); s.quad(x0 - 0.35, y1 + 0.35, z1, x1, y1, z1, x1, y1, z0, x0 - 0.35, y1 + 0.35, z0); s.quad(x0 - 0.35, y1 + 0.28, z0, x1, y0, z0, x1, y0, z1, x0 - 0.35, y1 + 0.28, z1); s.quad(x1, y0, z0, x1, y0, z1, x1, y1, z1, x1, y1, z0); }
  yield;
  s.use(Mat.Metal, dim(C, 0.8)); slabBox(s, x0 - 0.02, x0 + 0.02, y0 - 0.02, y0 + 0.16, z0, z1);
  if (style !== 'brass') { s.use(Mat.Cloth, q.cloth, q.cloth); s.quad(x1 + 0.02, y0 + 0.02, z0, x1 + 0.02, y0 + 0.02, z1, x1 + 0.02, y0 - 0.16, z1, x1 + 0.02, y0 - 0.16, z0); }
  // Rows of lamps, and a rail to hold them.
  s.use(Mat.Metal, T.steel); slabBox(s, mid - 0.1, mid + 0.1, y0 - 0.06, y0, z0 + 0.3, z1 - 0.3); s.use(Mat.Lamp, warm, warm, 5); s.quad(mid - 0.07, y0 - 0.065, z0 + 0.4, mid + 0.07, y0 - 0.065, z0 + 0.4, mid + 0.07, y0 - 0.065, z1 - 0.4, mid - 0.07, y0 - 0.065, z1 - 0.4);
  if (q.lamp) for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) / n) * (z1 - z0); s.use(Mat.Lamp, q.lamp, q.lamp, 4); s.egg(x0 + 0.25, y0 - 0.25, z, 0.11, 0.15, 0.11, 6, 4); }
}

/** The part of a lift that moves: floor, gate posts and a lamp overhead. */
export function cage(W: Works, i: number, T: Taste, C: Rgb): Soup {
  const s = new Soup(), { car } = W.shafts[i]!, y = car.t0; s.block(0, 0, 0, X, Z, Y);
  s.use(Mat.Plain, T.stone); slabBox(s, car.x0, car.x1, y - 0.12, y, car.z0, car.z1); s.use(Mat.Metal, T.metal);
  for (const x of [car.x0 + 0.05, car.x1 - 0.05]) for (const z of [car.z0 + 0.05, car.z1 - 0.05]) s.rod(x, y, z, x, y + 2.3, z, 0.04, 0.04, 4);
  slabBox(s, car.x0, car.x1, y + 2.3, y + 2.4, car.z0, car.z1); s.use(Mat.Lamp, T.warm, T.warm, 4); const x = (car.x0 + car.x1) / 2, z = (car.z0 + car.z1) / 2; s.quad(x - 0.4, y + 2.29, z - 0.4, x + 0.4, y + 2.29, z - 0.4, x + 0.4, y + 2.29, z + 0.4, x - 0.4, y + 2.29, z + 0.4);
  s.use(Mat.Metal, dim(C, 0.8)); slabBox(s, car.x0, car.x1, y + 0.98, y + 1.04, car.z0, car.z0 + 0.03); slabBox(s, car.x1 - 0.03, car.x1, y + 0.98, y + 1.04, car.z0, car.z1);
  return s;
}
export { works, floorOf };
