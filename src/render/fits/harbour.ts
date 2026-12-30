import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const WOOD: Rgb = [0.24, 0.15, 0.08], ROPE: Rgb = [0.36, 0.27, 0.15], DARK: Rgb = [0.03, 0.03, 0.032], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** Freight: what people load, tie down and leave on the kerb for somebody else. */
fits({
  handtruck(d) {
    const { g, r } = d, c = r.pick(d.look.cloth); d.metal(dim(c, 0.7)); for (const s of [-0.24, 0.24]) g.bend([[s, 0.08, 0.3], [s, 0.08, 0], [s, 1.25, -0.26], [s, 1.38, -0.42]], 0.028, 0.028, 4); for (const y of [0.35, 0.75, 1.15]) g.rod(-0.24, y, -0.05 - y * 0.16, 0.24, y, -0.05 - y * 0.16, 0.02);
    cube(g, 0, 0.05, 0.22, 0.27, 0.012, 0.22); g.use(Mat.Plain, DARK); for (const s of [-0.33, 0.33]) g.rod(s - 0.04, 0.16, -0.12, s + 0.04, 0.16, -0.12, 0.16, 0.16, 9);
    let y = 0.07; for (let i = r.int(1, 3); i--;) { const h = r.range(0.14, 0.22); g.use(Mat.Plain, r.chance(0.6) ? dim(WOOD, r.range(0.8, 1.4)) : dim(r.pick(d.look.cloth), 0.6)); cube(g, r.range(-0.03, 0.03), y + h, 0.2, r.range(0.2, 0.28), h, 0.19, r.range(-0.1, 0.1)); y += h * 2; }
  },
  pallet(d) {
    const { g, r } = d; g.use(Mat.Plain, WOOD); for (const z of [-0.5, 0, 0.5]) cube(g, 0, 0.06, z, 0.8, 0.05, 0.06); for (let i = 0; i < 6; i++) cube(g, -0.7 + i * 0.28, 0.13, 0, 0.11, 0.018, 0.56);
    const c = r.pick(d.look.cloth), k = r.int(0, 2);
    if (k === 0) { g.use(Mat.Cloth, dim(c, 0.6)); cube(g, 0, 0.62, 0, 0.72, 0.47, 0.5); g.use(Mat.Plain, ROPE); for (const x of [-0.35, 0.35]) cube(g, x, 0.63, 0, 0.02, 0.48, 0.515); cube(g, 0, 0.63, 0, 0.735, 0.48, 0.02); }
    else if (k === 1) for (let i = 0; i < 8; i++) { g.use(Mat.Plain, dim(WOOD, r.range(0.8, 1.7))); cube(g, (i % 2 ? 0.37 : -0.37), 0.36 + (i >> 2) * 0.43, i & 2 ? 0.27 : -0.27, 0.34, 0.2, 0.25, r.range(-0.05, 0.05)); }
    else for (let i = 0; i < 7; i++) { g.use(Mat.Cloth, dim([0.55, 0.45, 0.28], r.range(0.7, 1.1))); const l = i > 3 ? 1 : 0; g.egg(-0.45 + (l ? i - 3.6 : i % 2) * 0.62 + (l ? -0.1 : 0.12), 0.32 + l * 0.28, l ? r.range(-0.1, 0.1) : i < 2 ? -0.26 : 0.26, 0.38, 0.2, 0.27, 7, 4); }
  },
  capstan(d) {
    const { g } = d; d.metal(dim(d.steel, 1.2)); g.turned(0, 0, 0, [[0.42, 0], [0.42, 0.08], [0.24, 0.16], [0.2, 0.55], [0.34, 0.72], [0.34, 0.86], [0, 0.9]], 12); g.use(Mat.Plain, ROPE); for (let i = 0; i < 4; i++) g.turned(0, 0.22 + i * 0.075, 0, [[0.21, 0], [0.27, 0.035], [0.21, 0.07]], 12);
    g.turned(0.05, 0.005, 0.02, [[0.42, 0], [0.5, 0.05], [0.42, 0.09]], 12);
  },
  lashings(d) {
    const { g, r } = d; for (const [x, z, n] of [[-0.35, 0, 4], [0.38, 0.1, 3]] as const) for (let i = 0; i < n; i++) { g.use(Mat.Plain, dim(ROPE, r.range(0.8, 1.2))); const R = 0.3 - i * 0.02; g.turned(x + r.range(-0.03, 0.03), i * 0.085, z + r.range(-0.03, 0.03), [[R - 0.06, 0.02], [R, 0], [R + 0.05, 0.045], [R, 0.09], [R - 0.06, 0.06]], 11); }
    d.metal(); for (let i = 0; i < 5; i++) g.rod(-0.05 + i * 0.05, 0.02, -0.4, 0.02 + i * 0.05, 0.02, 0.36, 0.022);
  },
  /** Containers somebody has had put down behind the house and is living out of, or meaning to sell. */
  boxes(d, f) {
    const { g, r } = d; let y = 0; const n = r.int(1, 2);
    for (let i = 0; i < n; i++) {
      const c = dim(r.pick(d.look.cloth), 0.6), a = i ? r.range(-0.12, 0.12) : 0; g.use(Mat.Plate, c, dim(c, 0.7), 1.2); cube(g, 0, y + 1.3, 0, f.hx - 0.15, 1.28, 1.2, a); d.metal(dim(c, 0.6)); for (let k = -4; k <= 4; k++) cube(g, Math.cos(a) * k * 0.7, y + 1.3, 1.22 + Math.sin(a) * k * 0.7, 0.07, 1.2, 0.04, a);
      if (!i) { g.use(Mat.Plain, DARK); cube(g, 1.2, y + 1, 1.26, 0.45, 0.98, 0.03); g.use(Mat.Lamp, d.warm, d.warm, 3); cube(g, -0.9, y + 1.5, 1.26, 0.5, 0.32, 0.03); }
      y += 2.6;
    }
  },
  /** What pulls trailers about the yard. */
  tractor(d) {
    const { g, r } = d, c = dim(r.pick(d.look.cloth), 0.75); g.use(Mat.Plate, c, dim(c, 0.6), 0.9); cube(g, 0.5, 0.95, 0, 1.6, 0.36, 0.95); cube(g, 1.35, 1.7, 0, 0.7, 0.5, 0.85); g.use(Mat.Glaze, [0.6, 0.7, 0.75], DARK, 1.6); cube(g, 1.35, 1.75, 0, 0.72, 0.32, 0.87); g.use(Mat.Plate, c, c, 0.9); cube(g, 1.35, 2.24, 0, 0.78, 0.05, 0.9);
    d.metal(DARK); cube(g, -1.4, 0.8, 0, 0.8, 0.12, 0.7); g.use(Mat.Plain, DARK); for (const x of [-1.5, 1.4]) for (const s of [-1, 1]) g.rod(x, 0.45, s * 0.62, x, 0.45, s * 1.02, 0.46, 0.46, 11);
    g.use(Mat.Lamp, d.warm, d.warm, 5); for (const s of [-0.6, 0.6]) cube(g, 2.12, 0.98, s, 0.02, 0.1, 0.14); g.use(Mat.Lamp, [1, 0.35, 0.03], [1, 0.35, 0.03], 5); g.bulb(1.35, 2.42, 0, 0.13);
  },
  /** What cargoes are fetching, by the hour. */
  prices(d, f) {
    const { g } = d; d.metal(); for (const s of [-1, 1]) { g.rod(s * f.hx * 0.86, 0, 0, s * f.hx * 0.86, 3.3, 0, 0.09, 0.09, 6); cube(g, s * f.hx * 0.86, 0.12, 0, 0.35, 0.12, 0.35); }
    d.metal(DARK); cube(g, 0, 2.2, 0, f.hx, 1, 0.12); const n = d.look.neon;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 2.95 - i * 0.29; g.use(Mat.Glaze, n[i % n.length]!, DARK, 0.17); g.quad(-s * f.hx * 0.92, y + 0.1, s * 0.135, s * f.hx * (0.05 + 0.1 * d.r.next()), y + 0.1, s * 0.135, s * f.hx * 0.1, y - 0.1, s * 0.135, -s * f.hx * 0.92, y - 0.1, s * 0.135); g.quad(s * f.hx * 0.45, y + 0.1, s * 0.135, s * f.hx * 0.9, y + 0.1, s * 0.135, s * f.hx * 0.9, y - 0.1, s * 0.135, s * f.hx * 0.45, y - 0.1, s * 0.135); }
    g.glow(0, 2, 1, n[0]!, 8, 9);
  },
});
/** A net of floats, or a hook and block: something is always being hung up out of the way. */
LAMP_DRESS.harbour = (d, h) => {
  const { g, r } = d; if (r.chance(0.45)) return;
  if (r.chance(0.5)) { g.use(Mat.Plain, ROPE); g.rod(0, h * 0.52, -0.1, 0, h * 0.52 - 0.5, -0.16, 0.02); for (let i = 0; i < 4; i++) { g.use(Mat.Plain, dim(r.pick(d.look.cloth), 0.8)); g.egg(r.range(-0.14, 0.14), h * 0.52 - 0.6 - i * 0.2, -0.2, 0.13, 0.15, 0.13, 6, 4); } }
  else { d.metal(); g.rod(0, h * 0.6, 0, 0, h * 0.6, -0.55, 0.03); g.rod(0, h * 0.6, -0.5, 0, h * 0.45, -0.5, 0.012); d.metal(dim(d.brass, 0.9)); g.bend([[0, h * 0.45, -0.5], [0.09, h * 0.45 - 0.12, -0.5], [0.04, h * 0.45 - 0.25, -0.5], [-0.08, h * 0.45 - 0.18, -0.5]], 0.025, 0.015, 4); }
};
