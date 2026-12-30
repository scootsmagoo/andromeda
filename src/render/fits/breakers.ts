import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const RUST: Rgb = [0.26, 0.1, 0.045], SOOT: Rgb = [0.04, 0.035, 0.032], HULLS: readonly Rgb[] = [[0.42, 0.42, 0.4], [0.3, 0.12, 0.05], [0.1, 0.2, 0.24], [0.45, 0.33, 0.1], [0.24, 0.26, 0.25]], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** Ships, in pieces small enough to be in the way. */
fits({
  /** Hull plate stood on its edge for a fence, with somebody else's paint on it. */
  plate(d, f) {
    const { g, r } = d; let x = -f.hx; while (x < f.hx - 0.3) { const w = Math.min(r.range(0.7, 1.3), f.hx - x), h = r.range(1.4, f.t), c = r.pick(HULLS), t = r.range(-0.12, 0.12); g.use(Mat.Plate, c, r.chance(0.5) ? RUST : dim(c, 0.6), r.range(0.4, 0.8)); const z = r.range(-0.08, 0.08); g.quad(x, h, z + t, x + w - 0.03, h * r.range(0.86, 1), z + t, x + w - 0.03, 0, z, x, 0, z); if (r.chance(0.3)) { d.metal(SOOT); g.rod(x + w * 0.5, h * 0.62, z - 0.03 + t * 0.6, x + w * 0.5, h * 0.62, z + 0.03 + t * 0.6, 0.17, 0.17, 10); } x += w; }
    d.metal(RUST); for (const s of [-0.8, 0.8]) { g.rod(s * f.hx, 0, 0.02, s * f.hx, f.t * 0.95, 0.02, 0.045); g.rod(s * f.hx, f.t * 0.6, 0, s * f.hx, 0, -0.28, 0.03); }
  },
  /** An engine bell, face down. They make good seats, once they are cool. */
  nozzle(d) { const { g, r } = d, k = r.range(0.75, 1); d.metal(dim([0.36, 0.24, 0.15], r.range(0.7, 1.1))); g.turned(0, 0, 0, [[0.72 * k, 0], [0.7 * k, 0.05], [0.5 * k, 0.5 * k], [0.3 * k, 0.85 * k], [0.24 * k, 0.95 * k], [0.36 * k, 1.05 * k], [0.36 * k, 1.2 * k], [0, 1.22 * k]], 14); for (let i = 0; i < 4; i++) g.turned(0, 0.12 + i * 0.19 * k, 0, [[(0.7 - i * 0.1) * k, 0], [(0.73 - i * 0.1) * k, 0.03]], 14); d.metal(SOOT); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; g.bend([[Math.cos(a) * 0.33 * k, 1.1 * k, Math.sin(a) * 0.33 * k], [Math.cos(a) * 0.55 * k, 0.95 * k, Math.sin(a) * 0.55 * k], [Math.cos(a) * 0.52 * k, 0.5 * k, Math.sin(a) * 0.52 * k]], 0.03, 0.03, 4); } },
  /** Offcuts, sorted by somebody's idea of sorting. */
  cutbin(d) { const { g, r } = d, c = dim(r.pick(d.look.cloth), 0.45); g.use(Mat.Plate, c, RUST, 0.8); for (const s of [-1, 1]) { cube(g, 0, 0.45, s * 0.5, 0.9, 0.42, 0.035); cube(g, s * 0.88, 0.45, 0, 0.035, 0.42, 0.5); } for (let i = 0; i < 11; i++) { g.use(Mat.Plate, r.pick(HULLS), RUST, 0.5); const x = r.range(-0.7, 0.7), z = r.range(-0.35, 0.35), l = r.range(0.2, 0.55), a = r.range(0, 6.28), t = r.range(0.2, 1.1); g.quad(x, 0.7, z, x + Math.cos(a) * l, 0.75, z + Math.sin(a) * l * 0.5, x + Math.cos(a) * l + 0.1, 0.75 + l * t, z + Math.sin(a) * l * 0.5 + 0.08, x + 0.1, 0.72 + l * t, z + 0.08); } d.metal(SOOT); for (let i = 0; i < 3; i++) g.rod(r.range(-0.6, 0.6), 0.5, 0, r.range(-0.9, 0.9), r.range(1.1, 1.5), r.range(-0.3, 0.3), 0.03, 0.03, 5); },
  /** Windows out of a dozen different ships, in a row, for sale. */
  portholes(d) { const { g, r } = d; g.use(Mat.Plain, [0.16, 0.1, 0.06]); cube(g, 0, 0.2, 0, 0.85, 0.03, 0.3); for (const s of [-0.78, 0.78]) cube(g, s, 0.1, 0, 0.04, 0.1, 0.28); for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.55, k = r.range(0.23, 0.34), y = 0.23 + k, n = 14, lit = r.chance(0.35), P = (j: number, q: number, z: number) => [x + Math.cos((j / n) * 6.2832) * q, y + Math.sin((j / n) * 6.2832) * q, z - Math.sin((j / n) * 6.2832) * 0.05] as const; d.metal(i === 1 ? d.brass : [0.3, 0.3, 0.3]); for (let j = 0; j < n; j++) g.rod(...P(j, k, 0), ...P(j + 1, k, 0), 0.05, 0.05, 4); if (lit) g.use(Mat.Lamp, d.warm, d.warm, 1.5); else g.use(Mat.Glaze, [0.3, 0.45, 0.5], SOOT, 3); const c = g.v(x, y, 0, 0, 0, 1), rim = Array.from({ length: n }, (_, j) => g.v(...P(j, k, 0), 0, 0, 1)); rim.forEach((v, j) => g.tri(c, v, rim[(j + 1) % n]!)); } },
  /** Ribs of something that was once pressurised, holding up a sheet over a workbench. */
  rib(d, f) {
    const { g, r } = d, h = f.t * r.range(0.6, 1), c = r.pick(HULLS), n = 7, w = f.hx * 0.9; for (let k = 0; k < 3; k++) { const z = (k - 1) * f.hz * 0.85; d.metal(dim(c, 0.6)); for (let i = 0; i < n; i++) { if (k === 2 && i > 4) break; const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; g.rod(Math.cos(a) * w, Math.sin(a) * h, z, Math.cos(b) * w, Math.sin(b) * h, z, 0.13, 0.13, 4); } }
    g.use(Mat.Plate, c, RUST, 0.8); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { if (r.chance(0.3 + 0.2 * k)) continue; const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, z = (k - 1) * f.hz * 0.85, e = z + f.hz * 0.85, q = 1.04; g.quad(Math.cos(a) * w * q, Math.sin(a) * h * q, z, Math.cos(b) * w * q, Math.sin(b) * h * q, z, Math.cos(b) * w * q, Math.sin(b) * h * q, e, Math.cos(a) * w * q, Math.sin(a) * h * q, e); }
    g.use(Mat.Plain, [0.2, 0.12, 0.06]); cube(g, 0, 0.85, 0, 1.1, 0.05, 0.4); d.metal(SOOT); for (const s of [-1, 1]) cube(g, s, 0.4, 0, 0.05, 0.42, 0.35); cube(g, 0.3, 1.02, 0, 0.25, 0.13, 0.2, 0.5); g.use(Mat.Lamp, d.warm, d.warm, 5); g.bulb(0, h * 0.75, 0, 0.12); g.glow(0, h * 0.7, 0, d.warm, 10, 9);
  },
});
/** Whatever plate was the right size, bolted on where the last lamp fell off. */
LAMP_DRESS.breakers = (d, h) => { const { g, r } = d; if (r.chance(0.55)) return; const c = r.pick(HULLS), y = h * r.range(0.35, 0.55); g.use(Mat.Plate, c, RUST, 0.4); cube(g, 0, y, -0.12, r.range(0.25, 0.5), r.range(0.2, 0.4), 0.02, 0); d.metal(SOOT); g.rod(-0.3, h * 0.8, 0, 0.35, h * 0.8 - 0.4, 0, 0.03); if (r.chance(0.4)) { g.use(Mat.Lamp, [1, 0.2, 0.05], [1, 0.2, 0.05], 5); g.bulb(0.36, h * 0.8 - 0.5, 0, 0.09); } };
