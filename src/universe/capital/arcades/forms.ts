import type { Rgb } from '../../../core/math';
import { Skin, type SkinId } from '../../cityvol';
import { Lay as Plain } from '../../civic/lay';
import type { PlotForm } from '../kit';

/** The Galleria and the Umbrella Market as the city draws them. Both face +z. What moves, and everybody in them, is game/capital/arcades. */
const S = Skin, CREAM: Rgb = [0.78, 0.68, 0.5], GREEN: Rgb = [0.035, 0.15, 0.1], BRASS: Rgb = [0.72, 0.46, 0.14], GLOW: Rgb = [1, 0.72, 0.38], RED: Rgb = [0.55, 0.05, 0.035];
/** A `Seat` is right-handed and a block is not: what has its front at +z in the metres of the place has it at -z in the block’s. Everything here is in the place’s. */
class Lay extends Plain { override add(x: number, z: number, ...q: [number, number, number, number, number, number, SkinId]) { super.add(x, -z, ...q); } }
/** The hall: half width, ends, spring of the vault and its rise; where the doors are. */
export const HALLS = { hx: 27, z0: -66, z1: 40, h: 21, rise: 19, door: 48.6, wing: 54 } as const;
/** A vault of glass along z: slices, each closing a little more. */
function vault(p: Lay, x: number, z: number, hx: number, hz: number, b: number, rise: number, n: number, rib: Rgb) { for (let i = 0; i < n; i++) { const a0 = (i / n) * 1.5, a1 = ((i + 1) / n) * 1.5; p.c([0.42, 0.66, 0.7]).ridge(x, z, hx * Math.cos(a0), hz, b + rise * Math.sin(a0), b + rise * Math.sin(a1), S.Crystal, Math.cos(a1) / Math.cos(a0)); } const m = Math.round(hz / 9); for (let j = 0; j <= m; j++) { const Z = z - hz + (j * 2 * hz) / m; for (let i = 0; i < n; i++) { const a0 = (i / n) * 1.5, a1 = ((i + 1) / n) * 1.5; p.c(rib).ridge(x, Z, (hx + 0.7) * Math.cos(a0), 0.5, b + (rise + 0.7) * Math.sin(a0), b + (rise + 0.7) * Math.sin(a1), S.Metal, Math.cos(a1) / Math.cos(a0)); } } }
/** An open umbrella with its top at `t`. */
function brolly(p: Lay, x: number, z: number, r: number, t: number, hue: Rgb, pole = 0.28, foot = 0) { const d = r * 0.42; p.next(); p.c(BRASS).drum(x, z, pole, foot, t + r * 0.1, S.Metal, 0.7, 8); p.c(hue).drum(x, z, r, t - d, t - d * 0.42, S.Cloth, 0.72, 8); p.drum(x, z, r * 0.72, t - d * 0.42, t, S.Cloth, 0.06, 8); }
export const galleria: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), q = HALLS, zc = (q.z0 + q.z1) / 2, hz = (q.z1 - q.z0) / 2;
  p.stone(0, zc, q.wing + 2, hz + 1.5, 0, 0.35, CREAM);
  // Two long wings of shops under a cornice, and the hall standing up between them.
  for (const s of [-1, 1]) { const x = (s * (q.hx + q.wing)) / 2, hx = (q.wing - q.hx) / 2; p.next(); p.c(undefined).box(x, zc, hx, hz, 0.35, 5.2, S.Shop); p.stone(x, zc, hx + 0.5, hz + 0.5, 5.2, 5.9, GREEN); p.lamp(x, zc, hx + 0.55, hz + 0.55, 5.45, 5.65, GLOW); p.c(CREAM).box(x, zc, hx - 0.4, hz - 0.4, 5.9, 14.5, S.Punched); p.stone(x, zc, hx + 0.6, hz + 0.6, 14.5, 15.6, CREAM); vault(p, x, zc, hx - 3, hz - 4, 15.6, 6, 4, GREEN); }
  p.next(); p.c([0.3, 0.44, 0.42]).box(0, zc, q.hx, hz, 0.35, q.h - 1.4, S.Curtain); p.stone(0, zc, q.hx + 0.7, hz + 0.7, q.h - 1.4, q.h, CREAM); p.lamp(0, zc, q.hx + 0.75, hz + 0.75, q.h - 0.9, q.h - 0.6, GLOW); vault(p, 0, zc, q.hx, hz, q.h, q.rise, 8, GREEN);
  // Where it crosses itself, a dome; and a lantern on that with an umbrella on it, which was the founder’s.
  p.next(); p.c([0.3, 0.44, 0.42]).drum(0, -24, 22, q.h, q.h + 15, S.Curtain); p.stone(0, -24, 23, 23, q.h + 15, q.h + 15.01, CREAM); p.c(CREAM).drum(0, -24, 23, q.h + 14, q.h + 16, S.Stone); p.lamp(0, -24, 23.1, 23.1, q.h + 14.6, q.h + 15, GLOW, 20); const top = p.c([0.42, 0.7, 0.74]).dome(0, -24, 22, q.h + 16, S.Crystal, 1.05, 6); p.c(CREAM).drum(0, -24, 4, top - 1, top + 6, S.Stone, 0.9, 8); p.lamp(0, -24, 3.2, 3.2, top + 6, top + 9, [1.6, 1.1, 0.6], 8); brolly(p, 0, -24, 9, top + 19, RED, 0.5, top + 9);
  // The front: a great arch of a door between two towers.
  for (const s of [-1, 1]) { const x = s * 19; p.next(); p.stone(x, 42, 7.5, 6, 0, 6, CREAM); p.c(CREAM).box(x, 42, 6.6, 5.2, 6, 38, S.Punched); p.stone(x, 42, 7.4, 6, 38, 39.6, CREAM); p.lamp(x, 42, 7.5, 6.1, 38.5, 38.9, GLOW); p.c(CREAM).drum(x, 42, 5, 39.6, 45, S.Curtain, 1, 8); p.c(GREEN).dome(x, 42, 5.8, 45, S.Metal, 1.3, 4, 8); p.mast(x, 42, 0.3, 51, 60); for (const e of [-1.2, 1.2]) p.lamp(x + e, 42 + 6.1, 0.16, 0.1, 9, 34, GLOW); }
  p.next(); p.stone(0, 41, 12, 4.4, 24, 30, CREAM); p.stone(0, 41, 9, 3.8, 30, 33, CREAM); p.stone(0, 41, 5.5, 3.2, 33, 36, CREAM); p.lamp(0, 45.5, 10, 0.1, 25, 25.4, GLOW); p.c([0.36, 0.55, 0.56]).box(0, 41.4, 11.6, 0.6, 7.2, 24, S.Crystal); for (const x of [-11.2, -3.9, 3.9, 11.2]) { p.c(CREAM).drum(x, 45.4, 0.85, 0, 7.2, S.Stone, 0.88); } p.stone(0, 45, 12.4, 1.8, 7.2, 8.4, CREAM); p.lamp(0, 46.85, 12, 0.08, 7.5, 8, GLOW); p.c([0.05, 0.05, 0.05]).box(0, 41.2, 11.4, 0.4, 0.35, 7.2, S.Curtain);
  for (const s of [-1, 1]) for (const [x, z, hue] of [[30, 54, RED], [44, 58, [0.04, 0.32, 0.34]], [20, 66, [0.66, 0.44, 0.05]]] as const) brolly(p, s * x, z, 4.6, 5.4, hue as Rgb, 0.1);
};
/** The stalls of the market: where each stands and which way it looks (`s` is the side). Ten of them, in the order of `MARKET`. */
export const STALLS = Array.from({ length: 10 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * 8.2, z: 46 - (i >> 1) * 21 - (i % 2) * 7, s: i % 2 ? 1 : -1 }));
const HUES: readonly Rgb[] = [[0.62, 0.05, 0.035], [0.04, 0.36, 0.38], [0.78, 0.5, 0.05], [0.56, 0.1, 0.28], [0.1, 0.36, 0.11], [0.3, 0.1, 0.46], [0.8, 0.26, 0.04], [0.06, 0.16, 0.5]];
/** The umbrellas that roof the market. */
export const ROOFS: readonly { x: number; z: number; r: number; t: number; hue: Rgb }[] = ([[-15, 60, 11, 13], [14, 50, 13, 18], [-13, 38, 12, 16], [17, 27, 11, 12.5], [-17, 17, 14, 21], [13, 7, 12, 15], [-13, -5, 11, 13], [16, -14, 14, 20], [-16, -26, 12, 16], [14, -36, 11, 13], [-13, -46, 13, 19], [15, -57, 12, 15], [0, 70, 9, 22], [-2, -62, 9, 11.5], [0, 28, 8, 24], [0, -15, 8, 25]] as const).map(([x, z, r, t], i) => ({ x, z, r, t, hue: HUES[(i * 3) % HUES.length]! }));
export const bazaar: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T); p.stone(0, 0, 30, 74, 0, 0.06, [0.2, 0.16, 0.14]);
  // Old, narrow, and leaning on each other: two rows of houses with their backs to the rest of the city.
  for (const s of [-1, 1]) for (let z = -70; z < 66; ) { const w = rng.range(5, 8.5), h = rng.range(13, 31), x = s * rng.range(45, 48), hx = rng.range(12, 14), hue = rng.pick([[0.42, 0.2, 0.12], [0.5, 0.36, 0.2], [0.24, 0.28, 0.26], [0.45, 0.14, 0.14], [0.2, 0.24, 0.34], [0.5, 0.44, 0.34]] as Rgb[]); p.next(); p.c(undefined).box(x, z + w, hx, w, 0, 4.4, S.Shop); p.c(hue).box(x - s * 0.5, z + w, hx + 0.5, w, 4.4, h, rng.chance(0.6) ? S.Brick : S.Punched); p.c([0.16, 0.1, 0.09]).ridge(x, z + w, hx + 1.1, w, h, h + w * 0.9, S.Solid); if (rng.chance(0.5)) p.c([0.25, 0.14, 0.1]).box(x + s * 4, z + w, 0.8, 0.8, h, h + w * 0.9 + 2.5, S.Brick); z += w * 2; }
  for (const q of ROOFS) brolly(p, q.x, q.z, q.r, q.t, q.hue);
};
