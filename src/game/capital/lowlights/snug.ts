import type { Rgb } from '../../../core/math';
import { K } from '../../../render/stationkit';
import type { HallDeck } from '../../../render/inside-two-deck';
import { stool } from '../../../render/inside-two-parts';
import { lobby } from '../../../render/steads/nightlife-shell';
import type { Live } from '../../steads/layers/nightlife/club';
import type { Den } from './den';

/** How most small rooms in the ward begin: dark panelling, one colour of light, a low ceiling, and a door behind you. */
export function snug(d: HallDeck, h: Live, D: Den, o: { hx: number; hz: number; h?: number; r?: number; wall: Rgb; dado: Rgb; floor: Rgb; roof?: Rgb; amb?: Rgb }) {
  const T = h.T, high = o.h ?? 3.5; d.area({ x: 0, z: 0, hx: o.hx, hz: o.hz, r: o.r, h: high, coat: { wall: o.wall, dado: o.dado, dh: 1.25, trim: [0.3, 0.18, 0.07], floor: o.floor, fk: K.deck, roof: o.roof ?? [0.05, 0.035, 0.035] }, amb: o.amb ?? [0.26, 0.2, 0.17] });
  const open = lobby(d, o.hz - (o.r ? 0.25 : 0), T, D.light, { w: 1.6, l: 1.9, h: Math.min(3.3, high) }); d.glow.setRGB(0.34, 0.27, 0.22); h.folks = { max: 0, kin: [0], lines: [''], cloth: [[0.1, 0.1, 0.1]], trades: ['visitor'] }; return open;
}
/** A table with a cloth and a lamp, and stools round it. */
export function seats(d: HallDeck, x: number, z: number, n: number, c: Rgb, lamp: Rgb, a0 = 0, r = 0.55): [number, number, number][] {
  const k = d.k, out: [number, number, number][] = []; k.at(x, 0, z, () => { k.mat([0.06, 0.035, 0.025]).lathe([[0.26, 0], [0.22, 0.03], [0.045, 0.07], [0.045, 0.71]], 10); k.mat(c, K.leaf).lathe([[r, 0.71], [r, 0.75], [0, 0.755]], 20); k.glow(lamp, 2.6).lathe([[0.07, 0.76], [0.05, 0.9], [0, 0.92]], 9); }); d.solid({ x, z, hx: r, hz: r, r, b: 0, t: 0.78 }); d.bulb(x, 1.3, z, lamp, 1.3, 1.5, true);
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.2832, sx = x + Math.sin(a) * (r + 0.42), sz = z + Math.cos(a) * (r + 0.42); stool(d, sx, sz, [0.1, 0.06, 0.04], c, 0.48); out.push([sx, 0, sz]); } return out;
}
/** Bottles and glasses on a shelf behind a bar, lit from under. */
export function bottles(d: HallDeck, x: number, z: number, a: number, w: number, lit: Rgb, seed = 1) { const k = d.k; k.at(x, 0, z, () => { k.mat([0.07, 0.04, 0.03]).box(0, 0, -0.14, w, 2.8, 0.06); for (let j = 0; j < 3; j++) { const y = 1.15 + j * 0.5; k.mat([0.09, 0.05, 0.03]).box(0, y - 0.04, 0, w, 0.04, 0.26, 0.01); k.glow(lit, 1.8).box(0, y - 0.055, 0.12, w - 0.1, 0.015, 0.02); for (let i = 0, n = Math.floor(w / 0.17); i < n; i++) { const q = Math.sin(seed * 9.1 + i * 12.7 + j * 31.3) * 0.5 + 0.5, t = 0.2 + 0.16 * q, c: Rgb = ([[0.25, 0.08, 0.02], [0.03, 0.14, 0.08], [0.3, 0.02, 0.05], [0.3, 0.22, 0.1]] as Rgb[])[Math.floor(q * 3.99)]!; k.mat(c).at(-w / 2 + 0.12 + i * 0.17, y, 0, () => k.lathe([[0.045, 0], [0.05, 0.02], [0.05, t * 0.6], [0.016, t * 0.75], [0.016, t]], 7)); } } }, a); }
