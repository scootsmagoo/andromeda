import type { Rgb } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import type { Taste } from '../../cityforms';
import { Pen, Skin, type Block, type SkinId } from '../../cityvol';
import type { Plan } from '../../streetplan';

/**
 * Fray’s: the last curtain shop on the planet, in an old theatre. Five storeys of front with a curtain down the whole of it, which the
 * Ministry has down as scaffolding. Everything here is in the seat's metres (+z to the street), turned over once, as in lowlights/forms.ts.
 */
const S = Skin; class Tint extends Pen { override add(x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) { super.add(x, -z, hx, hz, b, t, n, taper, skin); } c(t?: Rgb) { this.hue = t; return this; } }
/** The front of the cloth, half its width, its rail; the door of the shop, and the one behind it for those who know. */
export const FRAY = { z: 42, half: 21, rail: 27, door: { x: -14.5, z: 43.2 }, back: { x: 12, z: 43.2 }, house: 40 } as const;
const PLUM: Rgb = [0.2, 0.05, 0.12], RUST: Rgb = [0.34, 0.13, 0.05], MOSS: Rgb = [0.1, 0.16, 0.08], TEAL: Rgb = [0.04, 0.17, 0.18], GILT: Rgb = [0.5, 0.33, 0.11], DARK: Rgb = [0.07, 0.055, 0.05], CREAM: Rgb = [0.5, 0.42, 0.3], LAMP: Rgb = [1, 0.66, 0.3];
/** One old house, with a shop under it, leaning on the next. */
function house(p: Tint, x: number, z: number, hx: number, hz: number, h: number, c: Rgb, k: SkinId, roof: Rgb, lean: number) {
  p.next(); p.c(c).box(x, z, hx, hz, 0, 4.4, S.Shop); for (let i = 0, y = 4.4; y < h - 1; i++) { const t = Math.min(h, y + 4.1); p.c([c[0] * (1 + 0.06 * (i % 2)), c[1], c[2]]).box(x + lean * i * 0.34, z + 0.28 * (i % 2 ? 1 : 0), hx, hz, y, t, k); y = t; }
  const n = Math.ceil((h - 4.4) / 4.1), X = x + lean * (n - 1) * 0.34; p.c(roof).ridge(X, z, hx + 0.6, hz + 0.6, h, h + Math.min(hx, hz) * 1.15, S.Scales); p.c(DARK).box(X + hx * 0.5, z - hz * 0.3, 0.8, 0.8, h, h + Math.min(hx, hz) * 1.15 + 2.6, S.Brick);
}
export function fray(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), F = FRAY;
  // The house itself: a fly tower, which was for scenery, and is now for curtains that are very long.
  p.next(); p.c([0.3, 0.19, 0.12]).box(0, 14, 24, 25, 0, 30, S.Brick); p.c([0.24, 0.13, 0.09]).box(0, -4, 17, 14, 30, 46, S.Brick); p.c(MOSS).ridge(0, -4, 18, 15, 46, 57, S.Scales); p.c(GILT).mast(0, -4, 0.5, 56, 66);
  p.c(CREAM).box(0, 15, 25, 26, 29.2, 30.6, S.Stone); p.c(MOSS).ridge(0, 24, 22, 14, 30.6, 38, S.Scales); for (const q of [-1, 1]) { p.next(); p.c([0.33, 0.21, 0.13]).drum(q * 25.5, 36, 5, 0, 33, S.Brick, 0.96, 12); p.c(CREAM).drum(q * 25.5, 36, 5.5, 32, 33.4, S.Stone, 1, 12); p.c(TEAL).dome(q * 25.5, 36, 5.2, 33.4, S.Scales, 1.25, 4, 12); p.c(GILT).mast(q * 25.5, 36, 0.28, 39.6, 44); p.c(LAMP).drum(q * 25.5, 36, 1, 43.6, 45, S.Lamp, 1, 8); }
  // What stands behind the cloth: a stage front, never seen, with the lights on.
  p.next(); p.c([0.42, 0.3, 0.17]).box(0, 39.6, 20, 1.4, 0, 28, S.Carved); p.c(DARK).box(0, F.z, F.half + 1.4, 0.5, F.rail, F.rail + 0.8, S.Solid); p.c(GILT).box(0, F.z + 0.4, F.half + 2, 1.5, F.rail + 0.8, F.rail + 2.4, S.Carved); p.c(LAMP).box(0, F.z + 1.95, F.half + 1, 0.1, F.rail + 0.9, F.rail + 1.15, S.Lamp);
  // Next to it, whoever would not move when the rest of the block was straightened.
  const A: readonly [number, number, number, number, number, Rgb, SkinId, Rgb, number][] = [[-41, 30, 9, 12, 21, [0.42, 0.24, 0.12], S.Tiled, RUST, -1], [-60, 27, 9, 12, 15, [0.17, 0.25, 0.24], S.Brick, MOSS, 1], [-72, 2, 8, 12, 24, [0.4, 0.33, 0.2], S.Lattice, TEAL, -1], [43, 31, 9, 12, 17, [0.24, 0.1, 0.13], S.Brick, TEAL, 1], [62, 26, 9, 13, 23, [0.36, 0.3, 0.2], S.Tiled, RUST, -1], [73, 0, 8, 12, 16, [0.3, 0.14, 0.08], S.Lattice, MOSS, 1], [-66, -32, 10, 14, 19, [0.3, 0.17, 0.1], S.Brick, RUST, 1], [66, -32, 10, 14, 27, [0.14, 0.2, 0.25], S.Brick, MOSS, -1], [-38, -56, 14, 10, 23, [0.34, 0.25, 0.14], S.Tiled, TEAL, 1], [-8, -60, 14, 9, 17, [0.28, 0.12, 0.09], S.Brick, RUST, -1], [24, -58, 14, 10, 26, [0.36, 0.3, 0.18], S.Lattice, MOSS, 1]];
  for (const [x, z, hx, hz, h, c, k, roof, l] of A) house(p, x, z, hx, hz, h, c, k, roof, l); void PLUM;
  // A water tank on legs, and a bridge of planks that is not on any plan.
  p.next(); p.c([0.2, 0.11, 0.06]).drum(-60, 27, 3, 23, 29, S.Wood, 0.94, 12); p.c(DARK).drum(-60, 27, 3.3, 29, 32, S.Metal, 0.1, 12); p.c([0.24, 0.14, 0.07]).box(33, 33, 6, 1.2, 19.4, 19.8, S.Wood);
}
/** Trees, tables and somewhere to sit, round a square that is not one. Block metres, so the far side is the near one. */
export const fitFray = (p: Plan) => { const Z = (z: number) => -z; for (const [x, z] of [[-52, 58], [-30, 70], [38, 72], [58, 56], [20, 62], [-70, 68], [72, 70]] as const) p.put('tree', x, Z(z), 0.3, 0.3, 7, true, 0); for (const [x, z, a] of [[-36, 58, 0.4], [30, 60, -0.5], [47, 66, 0.2], [-16, 70, 0]] as const) p.put('bench', x, Z(z), 0.9, 0.3, 0.8, true, a); for (const [x, z] of [[-24, 56], [24, 56], [-46, 70], [50, 54]] as const) p.put('lamp', x, Z(z), 0.15, 0.15, 5, true, 0); };
