import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const IRON: Rgb = [0.1, 0.085, 0.075], BRICK: Rgb = [0.2, 0.085, 0.05], SOOT: Rgb = [0.03, 0.027, 0.025], HOT: Rgb = [1, 0.32, 0.05], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** The furnaces heat every street in town, whether asked to or not. */
fits({
  /** Waste heat, up out of the pavement and down again, with a wheel nobody should turn. */
  steampipe(d) {
    const { g, r } = d, c = r.chance(0.5) ? dim(d.brass, 0.7) : IRON; d.metal(c);
    g.rod(-1.4, 0, 0, -1.4, 1.75, 0, 0.13, 0.13, 8); g.rod(-1.4, 1.85, 0, 1.4, 1.85, 0, 0.13, 0.13, 8); g.rod(1.4, 0, 0, 1.4, 1.75, 0, 0.13, 0.13, 8); for (const s of [-1.4, 1.4]) { g.egg(s, 1.85, 0, 0.17, 0.17, 0.17, 8, 5); g.turned(s, 0, 0, [[0.24, 0], [0.24, 0.07], [0.14, 0.07]], 9); g.turned(s, 1.3, 0, [[0.19, 0], [0.19, 0.07]], 9); }
    for (const x of [-0.7, 0.7]) g.rod(x - 0.03, 1.85, 0, x + 0.03, 1.85, 0, 0.19, 0.19, 9);
    g.use(Mat.Plain, [0.5, 0.08, 0.03]); g.rod(0, 1.85, 0.1, 0, 1.85, 0.36, 0.03); for (let i = 0; i < 9; i++) { const a = i * 0.698, b = a + 0.698; g.rod(Math.cos(a) * 0.2, 1.85 + Math.sin(a) * 0.2, 0.35, Math.cos(b) * 0.2, 1.85 + Math.sin(b) * 0.2, 0.35, 0.02, 0.02, 3); }
    d.metal(d.brass); g.turned(0.38, 1.98, 0, [[0.03, 0], [0.03, 0.16], [0.1, 0.18], [0.1, 0.24], [0, 0.25]], 8);
  },
  /** Pigs of metal stacked crosswise to cool. The top ones still are cooling. */
  ingots(d) {
    const { g, r } = d, warm = r.chance(0.35); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { if (j === 3 && warm) g.use(Mat.Molten, HOT, [0.08, 0.04, 0.03], 2.2); else d.metal(dim([0.34, 0.3, 0.27], r.range(0.7, 1.1))); if (j & 1) cube(g, -0.5 + i * 0.5, 0.09 + j * 0.17, 0, 0.17, 0.075, 0.44); else cube(g, 0, 0.09 + j * 0.17, -0.3 + i * 0.3, 0.72, 0.075, 0.11); }
    if (warm) g.glow(0, 0.9, 0, [1, 0.45, 0.15], 3, 5);
  },
  /** A trough to put hot things in. */
  quench(d) { const { g, r } = d; g.use(Mat.Plate, IRON, SOOT, 0.7); for (const s of [-1, 1]) { cube(g, 0, 0.42, s * 0.42, 0.68, 0.34, 0.04); cube(g, s * 0.66, 0.42, 0, 0.04, 0.34, 0.42); } d.metal(SOOT); cube(g, 0, 0.62, 0, 0.62, 0.01, 0.4); for (const x of [-0.5, 0.5]) cube(g, x, 0.05, 0, 0.06, 0.05, 0.4); g.rod(-0.3, 0.3, 0.1, 0.35, 1.25, -0.25, 0.022); g.rod(-0.2, 0.3, 0.1, 0.42, 1.2, -0.2, 0.022); if (r.chance(0.5)) { g.use(Mat.Molten, HOT, SOOT, 3); g.rod(-0.32, 0.6, 0.11, -0.2, 0.78, 0.05, 0.05); } },
  anvil(d) { const { g } = d; g.use(Mat.Plain, [0.1, 0.055, 0.03]); g.turned(0, 0, 0, [[0.3, 0], [0.27, 0.5], [0, 0.5]], 9); d.metal([0.2, 0.19, 0.18]); cube(g, 0, 0.56, 0, 0.2, 0.06, 0.13); cube(g, 0, 0.68, 0, 0.1, 0.08, 0.08); cube(g, 0.03, 0.82, 0, 0.3, 0.075, 0.12); g.rod(-0.26, 0.83, 0, -0.58, 0.87, 0, 0.09, 0.015, 7); g.use(Mat.Plain, [0.22, 0.12, 0.06]); g.rod(-0.05, 0.93, -0.3, 0.2, 0.93, 0.22, 0.02); d.metal(); cube(g, 0.22, 0.96, 0.25, 0.06, 0.05, 0.1, 0.4); },
  /** Somebody's own small furnace, at the back, and what it does to the washing. */
  flue(d, f) {
    const { g, r } = d, h = f.t * r.range(0.6, 1); g.use(Mat.Tile, BRICK, dim(BRICK, 0.5), 0.55); cube(g, 0, 1.1, 0, 1.15, 1.1, 1.1); for (const [w, a, b] of [[0.72, 2.2, h * 0.5], [0.58, h * 0.5, h]] as const) cube(g, 0, (a + b) / 2, 0, w, (b - a) / 2, w); g.use(Mat.Tile, dim(BRICK, 0.6), SOOT, 0.55); cube(g, 0, h, 0, 0.72, 0.28, 0.72); d.metal(IRON); for (let y = 4; y < h - 1; y += 3.2) cube(g, 0, y, 0, y > h * 0.5 ? 0.61 : 0.75, 0.06, y > h * 0.5 ? 0.61 : 0.75);
    g.use(Mat.Molten, HOT, SOOT, 4); g.quad(-0.42, 1.2, 1.13, 0.42, 1.2, 1.13, 0.42, 0.4, 1.13, -0.42, 0.4, 1.13); d.metal(IRON); for (const x of [-0.25, 0, 0.25]) cube(g, x, 0.8, 1.15, 0.025, 0.42, 0.02); g.glow(0, 0.9, 1.4, [1, 0.42, 0.14], 7, 8); g.use(Mat.Lamp, HOT, HOT, 3); cube(g, 0, h + 0.29, 0, 0.4, 0.01, 0.4);
  },
});
/** A pipe has been let into most of the posts, since it was going that way. */
LAMP_DRESS.forge = (d, h) => { const { g, r } = d; if (r.chance(0.5)) return; d.metal(dim(IRON, 1.1)); g.bend([[-0.16, 0, 0], [-0.16, h * 0.55, 0], [-0.16, h * 0.62, -0.25], [-0.16, h * 0.62, -0.55]], 0.055, 0.055, 6); g.turned(-0.16, h * 0.3, 0, [[0.09, 0], [0.09, 0.07]], 7); d.metal(d.brass); g.rod(-0.16, h * 0.62, -0.55, -0.16, h * 0.62 + 0.24, -0.55, 0.05, 0.07, 6); };
fits({
  /** Not a thing: only what light there is from something hot nearby. `hx` is how far it carries. */
  heat(d, f) { d.g.glow(0, Math.max(1.5, f.t), 0, [1, 0.36, 0.08], 22 + f.hx * 1.6, f.hx); },
});
