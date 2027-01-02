import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const STONE: Rgb = [0.5, 0.47, 0.42], LEAF: Rgb = [0.03, 0.06, 0.018], GOLD: Rgb = [0.62, 0.4, 0.1], CREAM: Rgb = [0.78, 0.74, 0.64], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** Everything is clipped, polished or flying from a pole. */
fits({
  flagpole(d, f) {
    const { g, r } = d, h = f.t, c = d.look.cloth[r.int(0, 1)]!, k = r.int(0, 2), n = 5, w = h * 0.24, t = h * 0.15, y = h - 0.25, a = r.range(0.2, 1); g.use(Mat.Plain, STONE); g.turned(0, 0, 0, [[0.3, 0], [0.3, 0.2], [0.2, 0.32], [0.08, 0.4]], 10); d.metal([0.55, 0.55, 0.54]); g.rod(0, 0.3, 0, 0, h, 0, 0.05, 0.028, 7); d.metal(GOLD); g.egg(0, h + 0.09, 0, 0.1, 0.1, 0.1, 8, 5);
    // It hangs in folds, as cloth does when the wind is only passing.
    const P = (i: number, v: number) => { const u = i / n; return [Math.cos(a) * u * w, y - v * t - u * u * h * 0.05, Math.sin(a) * u * w + Math.sin(u * 7 + v * 1.4) * 0.12 * u] as const; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { g.use(Mat.Cloth, k === 0 ? (j === 1 ? CREAM : c) : k === 1 ? (i < 2 ? GOLD : c) : j ? c : d.look.cloth[1]!); g.quad(...P(i, j / 3), ...P(i + 1, j / 3), ...P(i + 1, (j + 1) / 3), ...P(i, (j + 1) / 3)); }
  },
  /** Box hedge in a stone trough, cut square, with balls on it. */
  clipped(d, f) { const { g } = d, w = f.hx; g.use(Mat.Plain, STONE); cube(g, 0, 0.2, 0, w, 0.2, f.hz); g.use(Mat.Plain, dim(STONE, 0.8)); cube(g, 0, 0.42, 0, w + 0.05, 0.03, f.hz + 0.05); g.use(Mat.Leaf, LEAF); cube(g, 0, 0.72, 0, w * 0.93, 0.28, f.hz * 0.8); for (const s of [-1, 0, 1]) g.egg(s * w * 0.72, 1.13, 0, 0.27, 0.27, 0.27, 8, 6); },
  /** The arms of the town, on a stone. */
  standard(d, _f, S) { const { g } = d; g.use(Mat.Plain, STONE); cube(g, 0, 0.2, 0, 0.38, 0.2, 0.38); cube(g, 0, 0.95, 0, 0.28, 0.55, 0.28); cube(g, 0, 1.55, 0, 0.36, 0.06, 0.36); d.metal(GOLD); const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; g.rod(Math.cos(a) * 0.42, 2.08 + Math.sin(a) * 0.42, 0, Math.cos(b) * 0.42, 2.08 + Math.sin(b) * 0.42, 0, 0.045, 0.045, 4); } g.use(Mat.Painted, dim(d.look.cloth[0]!, 0.7), CREAM, 1.4); for (const a of [0, Math.PI]) g.sign(0, 2.08, a ? -0.02 : 0.02, 0.4, 0.4, S.emblem, a); },
  /** Today's laws, behind glass, for people to say that they have read. */
  edict(d) { const { g, r } = d; g.use(Mat.Plain, dim(STONE, 0.9)); cube(g, 0, 0.09, 0, 0.78, 0.09, 0.24); d.metal(dim(GOLD, 0.6)); for (const s of [-0.68, 0.68]) g.rod(s, 0.15, 0, s, 2.05, 0, 0.045, 0.045, 6); cube(g, 0, 1.35, 0, 0.66, 0.6, 0.05); cube(g, 0, 2.03, 0, 0.78, 0.05, 0.2); g.use(Mat.Plain, CREAM); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cube(g, -0.42 + i * 0.42, 1.36, s * 0.055, 0.17, 0.46, 0.004); g.use(Mat.Plain, [0.1, 0.09, 0.08]); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let k = 0; k < 7; k++) cube(g, -0.42 + i * 0.42 - r.range(0, 0.03), 1.72 - k * 0.11, s * 0.062, r.range(0.08, 0.14), 0.012, 0.002); g.use(Mat.Lamp, d.warm, d.warm, 5); cube(g, 0, 1.96, 0.13, 0.6, 0.015, 0.03); g.glow(0, 1.9, 0.6, d.warm, 5, 6); },
  /** A small formal garden, for looking at. */
  parterre(d, f) { const { g } = d, w = f.hx, q = w * 0.46; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.use(Mat.Leaf, LEAF); for (const s of [-1, 1]) { cube(g, i * w * 0.54, 0.3, j * w * 0.54 + s * q * 0.85, q * 0.9, 0.3, 0.14); cube(g, i * w * 0.54 + s * q * 0.85, 0.3, j * w * 0.54, 0.14, 0.3, q * 0.9); } g.use(Mat.Flower, LEAF, d.look.cloth[0]!); g.egg(i * w * 0.54, 0.2, j * w * 0.54, q * 0.6, 0.25, q * 0.6, 8, 4); } g.use(Mat.Plain, STONE); g.turned(0, 0, 0, [[0.4, 0], [0.36, 0.3], [0.2, 0.42], [0.2, 0.7], [0.42, 0.95], [0.46, 1.05], [0.38, 1.04]], 12); g.use(Mat.Leaf, LEAF); g.turned(0, 1, 0, [[0.34, 0], [0.4, 0.4], [0.28, 1.1], [0, 1.9]], 9); },
});
/** A long banner from every post, all of them the same way up. */
LAMP_DRESS.court = (d, h, wide) => { if (wide) return; const { g } = d, /* The city world: these stay up whoever rules, so they are never in his red, nor his black. */ red = (q: Rgb) => q[0] > 2.5 * q[1] && q[0] > 2.5 * q[2], c: Rgb = d.prime ? d.look.cloth.find((q) => !red(q) && Math.max(...q) > 0.12) ?? [0.03, 0.1, 0.3] : d.look.cloth[0]!; for (const s of [-1, 1]) { g.use(Mat.Cloth, s > 0 ? c : dim(c, 0.98)); g.quad(s * 0.1, h * 0.74, 0, s * 0.62, h * 0.74, 0, s * 0.62, h * 0.44, 0, s * 0.1, h * 0.44, 0); const a = g.v(s * 0.1, h * 0.44, 0, 0, 0, 1), b = g.v(s * 0.62, h * 0.44, 0, 0, 0, 1), e = g.v(s * 0.36, h * 0.38, 0, 0, 0, 1); g.tri(a, b, e); g.use(Mat.Cloth, GOLD); g.quad(s * 0.3, h * 0.72, 0.012, s * 0.42, h * 0.72, 0.012, s * 0.42, h * 0.45, 0.012, s * 0.3, h * 0.45, 0.012); g.quad(s * 0.3, h * 0.72, -0.012, s * 0.42, h * 0.72, -0.012, s * 0.42, h * 0.45, -0.012, s * 0.3, h * 0.45, -0.012); } d.metal(GOLD); g.rod(-0.68, h * 0.745, 0, 0.68, h * 0.745, 0, 0.018); };
