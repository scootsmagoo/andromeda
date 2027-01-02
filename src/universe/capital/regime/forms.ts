import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { PlotForm } from '../kit';
import { BONE, DARK, FLIGHT, GOLD, RED, WARM } from '../palace/forms';

/**
 * The Bureau of Room: a bureau, a hundred and fifty metres of it, on six bun feet, with the drawers pulled out. Each is as far out as there is
 * still room in it. The bottom one is the roof over the door, and has a piece of somebody else's world in it, with houses on.
 */
export const BUREAU = { /** Top of its terrace over the middle of the block. */ DECK: 1.3, HX: 48, /** Back and front of it, and its underside and top. */ Z0: -66, Z1: -8, B: 11, T: 150, /** The door, under it, and how wide the glass hall is. */ DOOR: -12, GLASS: 27 } as const;
/** Each drawer: middle, half width, bottom, top, how far out, and whose name is on the label once it has one. */
export interface Drawer { x: number; hx: number; b: number; t: number; out: number }
export const DRAWERS: readonly Drawer[] = [{ x: 0, hx: 44, b: 14, t: 35, out: 30 }, { x: 0, hx: 44, b: 38, t: 59, out: 7 }, { x: -22.5, hx: 21.5, b: 62, t: 84, out: 3 }, { x: 22.5, hx: 21.5, b: 62, t: 84, out: 17 }, { x: 0, hx: 44, b: 87, t: 111, out: 11 }, { x: -22.5, hx: 21.5, b: 114, t: 138, out: 21 }, { x: 22.5, hx: 21.5, b: 114, t: 138, out: 2.5 }];
/** The show homes, all alike, in rows at either side: x and z of each. */
export const HOMES: readonly (readonly [number, number])[] = [-1, 1].flatMap((q) => [-52, -38, -24, -10, 4, 18, 32, 46, 60].flatMap((z) => [[q * 60, z], [q * 73, z]] as [number, number][]));
const S = Skin, OAK: Rgb = [0.2, 0.085, 0.04], DEEP: Rgb = [0.13, 0.05, 0.026], BUFF: Rgb = [0.46, 0.4, 0.3];
/** One of the houses everybody is given: a box, a roof, a door. A chimney is extra, and there are none. */
export function home(p: Pen, x: number, z: number, y: number, s = 1, hue: Rgb = BUFF) { p.hue = hue; p.box(x, z, 2.7 * s, 3.6 * s, y, y + 2.7 * s, S.Stone); p.hue = RED; p.box(x, z, 3 * s, 3.9 * s, y + 2.7 * s, y + 3.9 * s, S.Stone, 0.35); }
export const bureau: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), B = BUREAU, D = B.DECK, zm = (B.Z0 + B.Z1) / 2, hz = (B.Z1 - B.Z0) / 2;
  p.hue = BONE; p.box(0, 0, 82, 82, -5, D, S.Stone); for (let i = 1; i < 12; i++) p.box(0, 0, 82 + i * FLIGHT.run, 82 + i * FLIGHT.run, -5 - i * 0.01, D - i * FLIGHT.rise, S.Stone);
  // Six feet, turned, and a hall of glass between them.
  for (const q of [-1, 1]) for (const z of [B.Z0 + 9, zm, B.Z1 - 9]) { p.hue = DEEP; p.drum(q * 38, z, 5, D, D + 1.6, S.Wood); p.drum(q * 38, z, 8.2, D + 1.6, B.B - 1.4, S.Wood); p.drum(q * 38, z, 6.4, B.B - 1.4, B.B + 0.1, S.Wood); } p.hue = undefined; p.box(0, (B.Z0 + B.DOOR) / 2 + 2, B.GLASS, (B.DOOR - B.Z0) / 2 - 2, D, B.B + 0.1, S.Curtain);
  // The body of it: posts, rails between the drawers, a cornice, and a slope at the top to write on.
  p.hue = OAK; p.box(0, zm, B.HX, hz, B.B, B.T, S.Wood); p.hue = DEEP; p.box(0, zm, B.HX + 1.6, hz + 1.6, B.B, B.B + 2.4, S.Wood); p.box(0, zm, B.HX + 1.5, hz + 1.5, B.T - 4, B.T - 1, S.Wood); p.box(0, zm, B.HX + 2.6, hz + 2.6, B.T - 1, B.T + 1, S.Wood); for (const q of [-1, 1]) p.box(q * (B.HX - 1.2), B.Z1, 1.9, 1.5, B.B + 2, B.T - 3, S.Wood); p.hue = WARM; p.box(0, zm, B.HX + 1.7, hz + 1.7, B.T - 4.9, B.T - 4.2, S.Lamp); p.hue = DARK; p.box(0, zm - 7, B.HX - 6, hz - 9, B.T + 1, B.T + 19, S.Stone, 0.72); p.hue = GOLD; p.box(0, zm - 7, 30, 1.2, B.T + 19, B.T + 20.4, S.Metal);
  // Windows round the sides, in slots like the joints of it.
  p.hue = undefined; for (const q of [-1, 1]) for (let i = 0; i < 4; i++) p.box(q * B.HX, B.Z0 + 9 + i * 13.3, 0.5, 4.4, B.B + 6, B.T - 9, S.Curtain); for (let i = 0; i < 6; i++) p.box((i - 2.5) * 15, B.Z0, 5, 0.5, B.B + 6, B.T - 9, S.Curtain);
  for (const d of DRAWERS) {
    const f = B.Z1 + d.out, z = (B.Z1 - 3 + f) / 2, h = (f - B.Z1 + 3) / 2, low = d === DRAWERS[0]; p.hue = OAK; p.box(d.x, z, d.hx - 1, h, d.b + 1, d.t - (d.out > 5 ? 4.5 : 1), S.Wood); p.hue = [0.27, 0.12, 0.055]; p.box(d.x, f, d.hx, 1, d.b, d.t, S.Wood); p.hue = DEEP; p.box(d.x, f + 0.75, d.hx - 2.2, 0.6, d.b + 2.2, d.t - 2.2, S.Wood);
    // Its handles, and the frame for its label.
    p.hue = GOLD; for (const q of d.hx > 30 ? [-1, 1] : [0]) { const x = d.x + q * 25, y = d.b + (d.t - d.b) * (q ? 0.42 : 0.3); for (const e of [-1, 1]) p.box(x + e * 4.6, f + 2.4, 0.7, 1.4, y - 0.8, y + 0.9, S.Metal); p.box(x, f + 4, 5.6, 0.55, y - 0.55, y + 0.55, S.Metal); } p.box(d.x, f + 1.4, 9.4, 0.3, d.t - 10.2, d.t - 4.2, S.Metal);
    if (d.out > 5) { const y = d.t - 4.5; p.hue = [0.09, 0.15, 0.045]; p.box(d.x, z + 1, d.hx - 2, h - 2.4, y, y + 0.5, S.Green); const n = Math.floor((d.hx * 2 - 8) / 8), m = Math.max(1, Math.floor((d.out - 5) / 9)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) home(p, d.x + (i - (n - 1) / 2) * 8, f - 7 - j * 9, y + 0.5, 0.95); } if (low) { p.hue = WARM; for (let i = 0; i < 7; i++) p.box((i - 3) * 11, B.Z1 + 15, 0.35, 11, d.b + 0.55, d.b + 0.95, S.Lamp); }
  }
  // Lawns with the show homes on them, and hedges that have been gone over with a level.
  for (const q of [-1, 1]) { p.hue = [0.1, 0.17, 0.05]; p.box(q * 66.5, 4, 14, 66, D, D + 0.14, S.Green); p.hue = [0.05, 0.1, 0.035]; p.box(q * 51.5, 34, 0.7, 30, D, D + 1.1, S.Hedge); p.box(q * 80.6, 4, 0.6, 66, D, D + 1.1, S.Hedge); } for (const [x, z] of HOMES) home(p, x, z, D + 0.14);
};
