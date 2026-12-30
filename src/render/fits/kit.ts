import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Draw } from '../citystreet';
import { Mat, type Soup } from '../streetkit';

/** Shapes the peoples' own street things share. */
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const plain = (d: Draw, c: Rgb) => d.g.use(Mat.Plain, c);
export const lamp = (d: Draw, c: Rgb, k: number) => d.g.use(Mat.Lamp, c, c, k);
export const leaf = (d: Draw, c: Rgb) => d.g.use(Mat.Leaf, c);
export const cloth = (d: Draw, c: Rgb, two: Rgb = c, stripe = 0.5) => d.g.use(Mat.Cloth, c, two, stripe);
/** A flat panel with a round head, standing at `y`, facing front. */
export function arch(g: Soup, x: number, y: number, z: number, w: number, h: number, n = 6) {
  const m = g.v(x, y + h * 0.5, z, 0, 0, 1), p = [g.v(x - w, y, z, 0, 0, 1), g.v(x + w, y, z, 0, 0, 1)];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; p.push(g.v(x + Math.cos(a) * w, y + h - w + Math.sin(a) * w, z, 0, 0, 1)); }
  for (let i = 0; i < p.length; i++) g.tri(m, p[i]!, p[(i + 1) % p.length]!);
}
/** A flat many-sided plate, facing front (`n` 6 stands on a point). */
export function plate(g: Soup, x: number, y: number, z: number, r: number, n = 8, turn = 0) {
  const m = g.v(x, y, z, 0, 0, 1), p = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832 + turn; return g.v(x + Math.cos(a) * r, y + Math.sin(a) * r, z, 0, 0, 1); });
  for (let i = 0; i < n; i++) g.tri(m, p[i]!, p[(i + 1) % n]!);
}
/** Little things laid out for sale. */
export function wares(d: Draw, x: number, y: number, z: number, w: number, deep: number, n: number, c: readonly Rgb[], size = 0.11) {
  const r: Rng = d.r; for (let i = 0; i < n; i++) { plain(d, dim(r.pick(c), r.range(0.7, 1.2))); d.g.bulb(x + ((i + 0.5) / n - 0.5) * 2 * w, y, z + r.range(-1, 1) * deep, size * r.range(0.8, 1.3)); }
}
