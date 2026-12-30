import type { Rgb } from '../../core/math';
import { Skin } from '../../universe/cityvol';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';

/** Small joinery shared by the quarters' tables of things. All in the frame of whatever is being drawn: x along, y up, z to the front. */

export type P3 = readonly [number, number, number];
export const k3 = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const CREAM: Rgb = [0.72, 0.67, 0.55], INKY: Rgb = [0.03, 0.028, 0.026], IRON: Rgb = [0.09, 0.085, 0.08], WOOD: Rgb = [0.17, 0.095, 0.05], LEAF: Rgb = [0.05, 0.1, 0.028], EMBER: Rgb = [1, 0.28, 0.05];
export const plain = (d: Draw, c: Rgb) => d.g.use(Mat.Plain, c);
export const lit = (d: Draw, c: Rgb, k: number) => d.g.use(Mat.Lamp, c, c, k);
/** A flat panel facing front. */
export const pane = (d: Draw, x: number, y: number, z: number, hw: number, hh: number) => d.g.quad(x - hw, y + hh, z, x + hw, y + hh, z, x + hw, y - hh, z, x - hw, y - hh, z);
/** Paper lantern: a lit body on a cord, dark at both ends. `s` is height over width. */
export function lan(d: Draw, x: number, y: number, z: number, r: number, c: Rgb, s = 1.2, k = 2.6, cord = 0.2) {
  const { g } = d, h = r * s; lit(d, c, k); g.turned(x, y - h, z, [[r * 0.45, 0], [r, h * 0.7], [r * 0.86, h * 1.5], [r * 0.4, h * 2]], 6);
  g.use(Mat.Metal, INKY); g.turned(x, y - h - 0.05, z, [[0, 0], [r * 0.5, 0.06]], 6); g.turned(x, y + h - 0.02, z, [[r * 0.46, 0], [0, 0.1]], 6); if (cord) g.rod(x, y + h, z, x, y + h + cord, z, 0.012, 0.012, 3);
}
/** Cloth hung between four corners, sagging by `drop` in the middle. */
export function sail(d: Draw, a: P3, b: P3, c: P3, e: P3, drop: number, col: Rgb, two: Rgb = col, stripe = 0.6, n = 4) {
  const { g } = d, L = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], at = (i: number, j: number): P3 => { const s = i / n, t = j / n, p = L(L(a, b, s), L(e, c, s), t); return [p[0], p[1] - drop * 16 * s * (1 - s) * t * (1 - t) - drop * 0.5 * (4 * s * (1 - s) * (1 - 4 * t * (1 - t)) + 4 * t * (1 - t) * (1 - 4 * s * (1 - s))) * 0.4, p[2]]; };
  g.use(Mat.Cloth, col, two, stripe);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.quad(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j + 1), (i / n) * w, (j / n) * l);
}
/** A long narrow cloth hanging down, with a turn in it as if there were wind. */
export function drape(d: Draw, x: number, y: number, z: number, hw: number, len: number, c: Rgb, two: Rgb = c, stripe = 8, blow = 0.12, a = 0, n = 4) {
  const { g } = d, ca = Math.cos(a), sa = Math.sin(a); g.use(Mat.Cloth, c, two, stripe);
  const at = (s: number, t: number): P3 => { const b = Math.sin(t * 4.2 + x + z) * blow * t * 2; return [x + s * hw * ca - b * sa, y - t * len, z + s * hw * sa + b * ca]; };
  for (let i = 0; i < n; i++) g.quad(...at(-1, i / n), ...at(1, i / n), ...at(1, (i + 1) / n), ...at(-1, (i + 1) / n), 0, (i / n) * len);
}
/** Fire: tongues that lean on one another, white at the root. */
export function fire(d: Draw, x: number, y: number, z: number, r: number, h: number) {
  const { g } = d;
  lit(d, [1, 0.2, 0.02], 4); for (let i = 0; i < 5; i++) { const a = i * 1.257 + x, e = 0.5 * r; g.turned(x + Math.cos(a) * e, y, z + Math.sin(a) * e, [[r * 0.42, 0], [r * 0.36, h * 0.25], [r * 0.12, h * 0.6], [0, h * (0.75 + 0.2 * Math.sin(i * 5.1))]], 5); }
  lit(d, [1, 0.5, 0.1], 8); g.turned(x, y, z, [[r * 0.55, 0], [r * 0.42, h * 0.35], [r * 0.14, h * 0.8], [0, h * 1.12]], 6);
  lit(d, [1, 0.8, 0.4], 13); g.turned(x, y, z, [[r * 0.5, h * 0.02], [r * 0.2, h * 0.3], [0, h * 0.5]], 5);
}
export const board = (d: Draw, x: number, z: number, hx: number, hz: number, b: number, t: number, c: Rgb, n = 4, taper = 1) => d.box(x, z, hx, hz, b, t, Skin.Wood, c, n, taper);
export const stone = (d: Draw, x: number, z: number, hx: number, hz: number, b: number, t: number, c: Rgb, n = 4, taper = 1) => d.box(x, z, hx, hz, b, t, Skin.Solid, c, n, taper);
/** Boxes along both ways of a thing. */
export const each = (n: number, f: (t: number, i: number) => void) => { for (let i = 0; i < n; i++) f(n === 1 ? 0 : (i / (n - 1)) * 2 - 1, i); };
