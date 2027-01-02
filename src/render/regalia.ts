import type { Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import { Skin } from '../universe/citylayout';
import type { CitySigns } from './citysigns';
import type { Draw } from './citystreet';
import { boots, himselfIn } from './capital/insignia-hard';
import { Mat } from './streetkit';

/** What the Dominion hangs on a town once it is theirs: cloth by the storey, the same five posters, screens with one programme, and himself in bronze. */
export const CRIMSON: Rgb = [0.4, 0.008, 0.016], INK: Rgb = [0.008, 0.007, 0.009], /** What his mark and his words are woven in: never white. */ THREAD: Rgb = [0.72, 0.46, 0.14], STONE: Rgb = [0.1, 0.098, 0.096], GILT: Rgb = [0.5, 0.32, 0.09];

/** A hanging down the front of a house, `2w` wide from `top` down to `foot`, with the mark on it as often as there is room. */
export function drape(d: Draw, S: CitySigns, x: number, top: number, foot: number, w: number, z = 0.62) {
  const { g } = d, e = Math.min(w * 0.94, (top - foot) / 2.4), mid = (top + foot) / 2;
  d.metal(); g.rod(x - w - 0.25, top, z, x + w + 0.25, top, z, 0.07, 0.07, 5); for (const s of [-1, 1]) g.rod(x + s * w, top, z, x + s * w, top + 0.5, 0, 0.04, 0.04, 3);
  g.use(Mat.Cloth, CRIMSON, CRIMSON); g.quad(x - w, top, z, x + w, top, z, x + w, foot + w * 0.7, z + 0.06, x - w, foot + w * 0.7, z + 0.06);
  // It ends in a point, or rather in a chin.
  const a = g.v(x - w, foot + w * 0.7, z + 0.06, 0, 0, 1), b = g.v(x + w, foot + w * 0.7, z + 0.06, 0, 0, 1), c = g.v(x, foot, z + 0.06, 0, 0, 1); g.tri(a, c, b);
  g.use(Mat.Cloth, INK, INK); for (const s of [-1, 1]) g.quad(x + s * w - 0.11 * w, top, z + 0.03, x + s * w + 0.11 * w, top, z + 0.03, x + s * w + 0.11 * w, foot + w * 0.7, z + 0.09, x + s * w - 0.11 * w, foot + w * 0.7, z + 0.09);
  g.use(Mat.Painted, CRIMSON, [0.72, 0.43, 0.1], 2.4); const n = Math.max(1, Math.floor((top - foot) / (w * 7))); for (let i = 0; i < n; i++) g.sign(x, n === 1 ? mid + w * 0.3 : top - (top - foot) * ((i + 0.5) / n), z + 0.09, e, e, S.emblem);
}
/** Paper on a wall at the height of an eye. One: whoever is going to read it will have read it. */
export function bills(d: Draw, S: CitySigns, r: Rng) {
  if (!S.bills.length) return; const { g, box } = d; box(0, 0.03, 0.58, 0.05, 1.2, 2.72, Skin.Solid, INK); g.use(Mat.Painted, CRIMSON, THREAD, 1.6); g.sign(0, 1.96, 0.1, 0.52, 0.7, r.pick(S.bills));
}
/** A screen on a wall, `h` high. It does not switch off. */
export function screen(d: Draw, S: CitySigns, x: number, y: number, h: number, n: number) {
  if (!S.bills.length) return; const { g, box } = d, w = h * 0.375, m = y + h / 2; box(x, 0.35, w + 0.4, 0.35, y - 0.4, y + h + 0.4, Skin.Solid, INK);
  g.use(Mat.Lightbox, CRIMSON, THREAD, 3.2); g.sign(x, m, 0.74, w, h / 2, S.bills[n % S.bills.length]!); g.glow(x, m, 3, [1, 0.2, 0.12], 26, 24, y);
}
/** Him, on a block of stone, looking over everybody. `h` is what there is room for. */
export function himself(d: Draw, h: number) {
  const p = Math.max(0.8, h * 0.3), k = (h - p) * 0.38; d.box(0, 0, k * 1.2, k * 1.2, -0.4, 0.3, Skin.Solid, STONE); d.box(0, 0, k * 0.85, k * 0.85, 0.3, p, Skin.Solid, STONE, 4, 0.94);
  d.g.lift(p, () => { boots(d.g, h - p, 7); himselfIn(d.g, h - p, { n: 8 }); });
}
