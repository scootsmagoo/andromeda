import type { Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import { Skin } from '../universe/citylayout';
import type { CitySigns } from './citysigns';
import type { Draw } from './citystreet';
import { Mat } from './streetkit';

/** What the Dominion hangs on a town once it is theirs: cloth by the storey, the same five posters, screens with one programme, and himself in bronze. */
export const CRIMSON: Rgb = [0.4, 0.008, 0.016], INK: Rgb = [0.008, 0.007, 0.009], BONE: Rgb = [0.82, 0.76, 0.62], STONE: Rgb = [0.1, 0.098, 0.096], GILT: Rgb = [0.5, 0.32, 0.09];

/** A hanging down the front of a house, `2w` wide from `top` down to `foot`, with the mark on it as often as there is room. */
export function drape(d: Draw, S: CitySigns, x: number, top: number, foot: number, w: number, z = 0.62) {
  const { g } = d, e = Math.min(w * 0.94, (top - foot) / 2.4), mid = (top + foot) / 2;
  d.metal(); g.rod(x - w - 0.25, top, z, x + w + 0.25, top, z, 0.07, 0.07, 5); for (const s of [-1, 1]) g.rod(x + s * w, top, z, x + s * w, top + 0.5, 0, 0.04, 0.04, 3);
  g.use(Mat.Cloth, CRIMSON, CRIMSON); g.quad(x - w, top, z, x + w, top, z, x + w, foot + w * 0.7, z + 0.06, x - w, foot + w * 0.7, z + 0.06);
  // It ends in a point, or rather in a chin.
  const a = g.v(x - w, foot + w * 0.7, z + 0.06, 0, 0, 1), b = g.v(x + w, foot + w * 0.7, z + 0.06, 0, 0, 1), c = g.v(x, foot, z + 0.06, 0, 0, 1); g.tri(a, c, b);
  g.use(Mat.Cloth, INK, INK); for (const s of [-1, 1]) g.quad(x + s * w - 0.11 * w, top, z + 0.03, x + s * w + 0.11 * w, top, z + 0.03, x + s * w + 0.11 * w, foot + w * 0.7, z + 0.09, x + s * w - 0.11 * w, foot + w * 0.7, z + 0.09);
  g.use(Mat.Painted, CRIMSON, BONE, 2.4); const n = Math.max(1, Math.floor((top - foot) / (w * 7))); for (let i = 0; i < n; i++) g.sign(x, n === 1 ? mid + w * 0.3 : top - (top - foot) * ((i + 0.5) / n), z + 0.09, e, e, S.emblem);
}
/** Paper on a wall at the height of an eye: the same one, three times, in case. */
export function bills(d: Draw, S: CitySigns, w: number, r: Rng) {
  if (!S.bills.length) return; const { g } = d, n = Math.max(1, Math.min(4, Math.floor((w * 2 - 0.6) / 1.15))), b = r.pick(S.bills);
  g.use(Mat.Painted, CRIMSON, BONE, 1.6); for (let i = 0; i < n; i++) g.sign((i - (n - 1) / 2) * 1.12, 1.95, 0.05, 0.52, 0.7, b);
}
/** A screen on a wall, `h` high. It does not switch off. */
export function screen(d: Draw, S: CitySigns, x: number, y: number, h: number, n: number) {
  if (!S.bills.length) return; const { g, box } = d, w = h * 0.375, m = y + h / 2; box(x, 0.35, w + 0.4, 0.35, y - 0.4, y + h + 0.4, Skin.Solid, INK);
  g.use(Mat.Lightbox, CRIMSON, BONE, 3.2); g.sign(x, m, 0.74, w, h / 2, S.bills[n % S.bills.length]!); g.glow(x, m, 3, [1, 0.2, 0.12], 26, 24, y);
}
/** Him, on a block of stone, looking over everybody. `h` is what there is room for. */
export function himself(d: Draw, h: number) {
  const { g, box } = d, p = Math.max(0.8, h * 0.34), k = (h - p) / 2, y = p, B: Rgb = [0.16, 0.12, 0.07];
  box(0, 0, k * 0.95, k * 0.95, -0.4, 0.3, Skin.Solid, STONE); box(0, 0, k * 0.62, k * 0.62, 0.3, p, Skin.Solid, STONE, 4, 0.94); g.use(Mat.Painted, CRIMSON, BONE, 2);
  d.metal(B);
  for (const s of [-1, 1]) { g.bend([[s * 0.13 * k, y, s * 0.06 * k], [s * 0.13 * k, y + 0.45 * k, 0], [s * 0.1 * k, y + 0.95 * k, 0]], 0.1 * k, 0.13 * k, 7); g.egg(s * 0.13 * k, y + 0.04 * k, s * 0.06 * k + 0.08 * k, 0.08 * k, 0.05 * k, 0.17 * k, 7, 4); }
  g.turned(0, y + 0.72 * k, 0, [[0.3 * k, 0], [0.2 * k, 0.3 * k], [0.29 * k, 0.72 * k], [0.24 * k, 0.86 * k], [0.09 * k, 0.92 * k], [0.09 * k, 1 * k]], 10, 1, 0.66);
  // One hand on his hip, one on where history will be. The cape is having a day of its own.
  g.bend([[0.28 * k, y + 1.44 * k, 0], [0.5 * k, y + 1.2 * k, -0.04 * k], [0.24 * k, y + 1.02 * k, 0.12 * k]], 0.08 * k, 0.05 * k, 6); g.bend([[-0.28 * k, y + 1.44 * k, 0], [-0.56 * k, y + 1.56 * k, 0.2 * k], [-0.84 * k, y + 1.78 * k, 0.42 * k]], 0.08 * k, 0.045 * k, 6);
  g.use(Mat.Metal, [0.13, 0.095, 0.055]); const C = (u: number, v: number) => [(u - 0.5) * (0.56 + v * 0.75) * k + v * v * 0.5 * k, y + (1.5 - v * 1.3) * k + Math.sin(u * 9 + v * 3) * 0.03 * k, (-0.16 - v * 0.42 - 0.07 * Math.sin(u * 14)) * k] as const;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const a = C(i / 6, j / 4), b = C((i + 1) / 6, j / 4), c = C((i + 1) / 6, (j + 1) / 4), e = C(i / 6, (j + 1) / 4); g.quad(...a, ...b, ...c, ...e); g.quad(...b, ...a, ...e, ...c); }
  // Head up, chin out, hat on.
  d.metal(B); const H = y + 1.86 * k; g.egg(0, H, 0, 0.13 * k, 0.17 * k, 0.15 * k, 9, 6); g.egg(0, H - 0.09 * k, 0.17 * k, 0.1 * k, 0.08 * k, 0.11 * k, 8, 5); g.turned(0, H + 0.07 * k, -0.02 * k, [[0.15 * k, 0], [0.16 * k, 0.05 * k], [0.24 * k, 0.17 * k], [0.02 * k, 0.24 * k]], 10); g.egg(0, H + 0.075 * k, 0.17 * k, 0.12 * k, 0.018 * k, 0.09 * k, 8, 3);
}
