import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const WOOD: Rgb = [0.2, 0.11, 0.055], CLAY: Rgb = [0.42, 0.2, 0.1], DARK: Rgb = [0.03, 0.026, 0.024], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const SPICE: readonly Rgb[] = [[0.75, 0.32, 0.03], [0.6, 0.05, 0.03], [0.8, 0.55, 0.06], [0.28, 0.32, 0.07], [0.35, 0.16, 0.07], [0.7, 0.62, 0.45]];
/** Where the covered market has run out of cover. */
fits({
  /** A two-wheeled cart with heaps of something bright on it. */
  barrow(d) {
    const { g, r } = d, c = r.pick(d.look.cloth); g.use(Mat.Plain, WOOD); cube(g, 0, 0.72, 0, 0.85, 0.07, 0.48); for (const s of [-1, 1]) { cube(g, 0, 0.84, s * 0.48, 0.85, 0.07, 0.03); g.rod(-0.8, 0.72, s * 0.36, -1.5, 0.86, s * 0.36, 0.03); g.rod(0.75, 0.7, s * 0.4, 0.75, 0, s * 0.4, 0.035); g.rod(0.7 * s, 0.78, -0.44, 0.7 * s, 1.95, -0.44, 0.022); }
    d.metal(DARK); for (const s of [-1, 1]) g.rod(-0.15, 0.4, s * 0.56, -0.15, 0.4, s * 0.62, 0.4, 0.4, 12);
    for (let i = 0; i < 6; i++) { g.use(Mat.Plain, SPICE[(i + r.int(0, 5)) % 6]!); g.turned(-0.6 + (i % 3) * 0.6, 0.8, i < 3 ? -0.22 : 0.22, [[0.25, 0], [0.2, 0.1], [0.08, 0.24], [0, 0.27]], 8); }
    g.use(Mat.Cloth, c, r.pick(d.look.cloth), 0.3); g.quad(-0.95, 1.98, -0.5, 0.95, 1.98, -0.5, 0.95, 1.72, 0.55, -0.95, 1.72, 0.55); g.use(Mat.Lamp, d.warm, d.warm, 5); g.bulb(0, 1.68, 0.1, 0.06); d.metal(); for (const s of [-1, 1]) g.rod(0.9 * s, 0.8, 0.44, 0.9 * s, 1.74, 0.5, 0.02);
  },
  rugrack(d) {
    const { g, r } = d; g.use(Mat.Plain, WOOD); for (const s of [-1.1, 1.1]) for (const e of [-0.32, 0.32]) g.rod(s, 0, e, s, 1.9, 0, 0.035); g.rod(-1.2, 1.9, 0, 1.2, 1.9, 0, 0.035);
    for (let i = 0; i < 3; i++) { const x = -0.72 + i * 0.72, c = r.pick(d.look.cloth), k = dim(r.pick(d.look.cloth), 0.9); for (const s of [-1, 1]) { g.use(Mat.Cloth, c, k, 0.14); g.quad(x - 0.32, 1.93, 0, x + 0.32, 1.93, 0, x + 0.32, 0.5, s * 0.24, x - 0.32, 0.5, s * 0.24); g.use(Mat.Cloth, k, c, 0.09); g.quad(x - 0.17, 1.6, s * 0.075, x + 0.17, 1.6, s * 0.075, x + 0.17, 0.8, s * 0.2, x - 0.17, 0.8, s * 0.2); } }
    for (let i = 0; i < 3; i++) { g.use(Mat.Cloth, r.pick(d.look.cloth)); g.rod(-0.75, 0.13 + (i === 2 ? 0.2 : 0), i === 2 ? 0 : i ? 0.14 : -0.14, 0.75, 0.13 + (i === 2 ? 0.2 : 0), i === 2 ? 0 : i ? 0.14 : -0.14, 0.12, 0.12, 8); }
  },
  jars(d) {
    const { g, r } = d; for (const [x, z, k] of [[-0.5, 0, 1], [0.05, -0.12, 0.8], [0.5, 0.08, 1.08], [-0.05, 0.3, 0.45], [0.3, -0.35, 0.5]] as const) {
      const glaze = r.chance(0.4); g.use(glaze ? Mat.Metal : Mat.Plain, glaze ? dim(r.pick(d.look.cloth), 0.8) : dim(CLAY, r.range(0.7, 1.2))); g.turned(x, 0, z, [[0.13 * k, 0], [0.3 * k, 0.35 * k], [0.28 * k, 0.62 * k], [0.13 * k, 0.82 * k], [0.12 * k, 0.93 * k], [0.18 * k, k]], 11);
      g.use(Mat.Plain, dim(CLAY, 0.35)); g.turned(x, 0.5 * k, z, [[0.301 * k, 0], [0.302 * k, 0.05 * k]], 11);
    }
  },
  brazier(d) {
    const { g, r } = d; d.metal(dim(d.brass, 0.6)); for (let i = 0; i < 3; i++) { const a = i * 2.094; g.rod(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34, Math.cos(a) * 0.2, 0.75, Math.sin(a) * 0.2, 0.02); } g.turned(0, 0.62, 0, [[0.06, 0], [0.28, 0.08], [0.34, 0.24], [0.31, 0.24]], 10);
    g.use(Mat.Molten, [1, 0.3, 0.05], [0.06, 0.03, 0.02], 5); g.turned(0, 0.8, 0, [[0.3, 0], [0.14, 0.08], [0, 0.1]], 8); g.glow(0, 1, 0.2, [1, 0.5, 0.2], 7, 7); d.metal(DARK); cube(g, 0, 0.9, 0, 0.36, 0.012, 0.02); cube(g, 0, 0.9, 0.12, 0.36, 0.012, 0.02);
    g.use(Mat.Plain, [0.4, 0.2, 0.08]); for (let i = 0; i < 4; i++) g.rod(-0.24 + i * 0.15, 0.93, -0.2, -0.24 + i * 0.15 + r.range(-0.02, 0.02), 0.93, 0.28, 0.028);
  },
  /** A lamp let down from the vault on a chain. `t` is where the chain starts. */
  hanglamp(d, f) {
    const { g, r } = d, y = f.t > 12 ? 7.4 : 5, c = r.pick(d.look.neon), R = f.t > 12 ? 0.55 : 0.32; d.metal(d.brass); g.rod(0, y + R, 0, 0, f.t, 0, 0.02, 0.02, 3); g.turned(0, y, 0, [[R * 0.3, -R * 1.3], [R * 0.7, -R * 0.9], [R * 0.72, -R * 0.8]], 8); g.turned(0, y, 0, [[R * 0.72, R * 0.8], [R * 0.3, R * 1.2], [0, R * 1.3]], 8); g.use(Mat.Lamp, c, c, 4); g.turned(0, y, 0, [[R * 0.7, -R * 0.8], [R, 0], [R * 0.7, R * 0.8]], 8); g.glow(0, y, 0, d.warm, f.t > 12 ? 26 : 15, f.t > 12 ? 17 : 12);
  },
  /** What a caravan is made of these days: a flat bed on a cushion of air, tied to a ring while it waits. */
  sled(d, f) {
    const { g, r } = d, c = r.pick(d.look.cloth), w = f.hx, e = f.hz * 0.9; g.use(Mat.Plain, WOOD); cube(g, 0, 0.75, 0, w * 0.94, 0.09, e); g.use(Mat.Plate, dim(c, 0.6), DARK, 0.9); for (const s of [-1, 1]) { cube(g, 0, 0.56, s * e * 0.8, w * 0.98, 0.14, 0.16); g.use(Mat.Lamp, d.look.neon[0]!, d.look.neon[0]!, 2.5); cube(g, 0, 0.41, s * e * 0.8, w * 0.8, 0.01, 0.1); g.use(Mat.Plate, dim(c, 0.6), DARK, 0.9); }
    for (let i = 0; i < 5; i++) { const x = -w * 0.7 + (i * w * 1.4) / 4, h = r.range(0.4, 0.75); if (r.chance(0.6)) { g.use(Mat.Cloth, r.pick(d.look.cloth), r.pick(d.look.cloth), 0.25); g.egg(x, 0.84 + h * 0.8, 0, w * 0.2, h, e * 0.85, 8, 5); } else { g.use(Mat.Plain, dim(WOOD, 1.4)); cube(g, x, 0.84 + h * 0.8, 0, w * 0.15, h * 0.8, e * 0.7); } } g.use(Mat.Plain, [0.36, 0.27, 0.15]); for (let i = 0; i < 4; i++) { const x = -w * 0.55 + (i * w * 1.1) / 3; g.bend([[x, 0.8, e], [x, 1.7, e * 0.7], [x, 2.05, 0], [x, 1.7, -e * 0.7], [x, 0.8, -e]], 0.022, 0.022, 3); } g.rod(w * 0.95, 0.75, 0, w * 1.05, 0, 0.3, 0.02);
  },
  /** Cloth over a yard, a rug under it, and somewhere to sit and argue about the price. */
  awning(d, f) {
    const { g, r } = d, c = r.pick(d.look.cloth), k = r.pick(d.look.cloth), w = f.hx, e = f.hz; g.use(Mat.Plain, WOOD); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.rod(a * w * 0.95, 0, b * e * 0.95, a * w * 0.95, b > 0 ? 2.5 : 3.1, b * e * 0.95, 0.045);
    g.use(Mat.Cloth, c, k, 0.5); g.quad(-w, 3.1, -e, w, 3.1, -e, w, 2.75, 0, -w, 2.75, 0); g.quad(-w, 2.75, 0, w, 2.75, 0, w, 2.5, e, -w, 2.5, e); g.quad(-w, 2.5, e, w, 2.5, e, w, 2.2, e * 1.02, -w, 2.2, e * 1.02);
    g.use(Mat.Cloth, k, c, 0.22); g.quad(-w * 0.7, 0.03, -e * 0.7, w * 0.7, 0.03, -e * 0.7, w * 0.7, 0.03, e * 0.7, -w * 0.7, 0.03, e * 0.7); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.use(Mat.Cloth, r.pick(d.look.cloth)); g.egg(Math.cos(a) * w * 0.46, 0.14, Math.sin(a) * e * 0.5, 0.36, 0.14, 0.32, 8, 4); }
    d.metal(d.brass); g.turned(0, 0.05, 0, [[0.06, 0], [0.06, 0.28], [0.45, 0.3], [0.45, 0.33], [0, 0.33]], 12); g.turned(0.08, 0.38, 0.05, [[0.09, 0], [0.12, 0.1], [0.05, 0.2], [0.02, 0.26]], 8); d.lantern(0, 2.2, 0, 0.2, r.pick(d.look.neon)); g.glow(0, 2, 0, d.warm, 9, 8);
  },
});
/** Lanterns, on every bracket that will take one. */
LAMP_DRESS.bazaar = (d, h, wide) => {
  const { g, r } = d, y = h * 0.5; if (r.chance(0.3)) return; d.metal(); g.rod(-0.75, y, 0, 0.75, y, 0, 0.018); for (const s of wide ? [-1, 1] : [r.chance(0.5) ? 1 : -1]) d.lantern(s * 0.62, y - 0.36, 0, 0.2, r.pick(d.look.neon));
};
