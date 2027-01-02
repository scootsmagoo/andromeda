import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { dim, mix } from '../../universe/civic/lay';
import type { HallDeck } from '../inside-two-deck';
import { coat, gate, type Taste } from '../inside-two-parts';
import { K } from '../stationkit';
import type { Seated } from './nightlife-room';

/** Ways of starting a room, so that each has a lobby, a door and its own colour without saying so ten times. */
export const TAU = Math.PI * 2;
export const gloom = (T: Taste): Rgb => mix(dim(T.dark, 0.55), [0.05, 0.045, 0.06], 0.5);
/** The colours of an evening: dark below, the venue's own light above. */
export function evening(T: Taste, c: Rgb) { const dark = gloom(T), plum = mix(dim(T.accent, 0.5), dark, 0.4); return { dark, plum, coat: coat(T, { wall: mix(dark, T.dark, 0.5), dado: plum, dh: 1.6, trim: T.metal, floor: mix(dark, [0.16, 0.15, 0.17], 0.5), roof: dark }), lamp: mix(c, [1, 0.8, 0.55], 0.6) as Rgb }; }
/** A lobby at the +z side of a room that ends at `z`, and the door in the far wall of it. Call before the first yield. */
export function lobby(d: HallDeck, z: number, T: Taste, c: Rgb, o: { w?: number; l?: number; h?: number } = {}) {
  const w = o.w ?? 2.6, l = o.l ?? 3, h = o.h ?? 3.6, E = evening(T, c); d.area({ x: 0, z: z + l - 0.4, hx: w, hz: l, h, coat: E.coat, amb: [0.42, 0.36, 0.34] }); const end = z + 2 * l - 0.4; d.door = { pos: new THREE.Vector3(0, 0, end - 1.3), face: new THREE.Vector3(0, 0, -1) };
  return () => { gate(d, 0, end - 0.05, Math.PI, Math.min(3, w * 1.3), h - 0.7, T, E.lamp); for (const s of [-1, 1]) { d.k.glow(c, 2.6).box(s * (w - 0.06), h - 0.16, z + l - 0.4, 0.05, 0.05, l * 2 - 0.3); } d.bulb(0, h - 0.5, z + l, E.lamp, 4.2, 3.4); d.k.mat([0.3, 0.05, 0.05], K.leaf).sheet([-1, 0.012, end - 0.6], [2, 0, 0], [0, 0, -(l * 2 - 0.4)], 1); };
}
/** Steps to sit on round a middle, from `r0` out, leaving gaps at the angles in `gaps` (half a gap `g` metres wide). Gives back where people sit. */
export function bowl(d: HallDeck, r0: number, rows: number, arcs: readonly (readonly [number, number])[], col: Rgb, seat: Rgb, edge: Rgb, o: { up?: number; deep?: number; g?: number; out?: number; x?: number; z?: number } = {}): Seated[] {
  const k = d.k, UP = o.up ?? 0.34, deep = o.deep ?? 0.95, g = o.g ?? 1.1, X = o.x ?? 0, Z = o.z ?? 0, S: Seated[] = [];
  k.at(X, 0, Z, () => { for (const [g0, g1] of arcs) for (let i = 0; i < rows; i++) {
    const q = r0 + i * deep, y0 = i * UP, y1 = y0 + UP, a0 = g0 + g / q, a1 = g1 - g / q, out = i === rows - 1 ? (o.out ?? q + deep) : q + deep, n = Math.max(6, Math.round((a1 - a0) * 9));
    k.mat(col).lathe([[q, y0], [q, y1 - 0.03]], n, { a0, a1 }); k.glow(edge, 1.4).lathe([[q - 0.005, y1 - 0.05], [q - 0.005, y1 - 0.02]], n, { a0, a1 }); k.mat(mix(col, seat, 0.35), K.deck).lathe([[out, y1], [q, y1]], n, { a0, a1 }); d.solid({ x: X, z: Z, hx: out, hz: out, r: out, ri: q, a0, a1, b: 0, t: y1 });
    for (const [a, e] of [[a0, -1], [a1, 1]] as const) { const cs = Math.cos(a), sn = Math.sin(a), P = (w: number, y: number): [number, number, number] => [cs * w, y, sn * w]; k.mat(col); if (e < 0) k.quad(P(q, 0), P(out, 0), P(out, y1), P(q, y1)); else k.quad(P(out, 0), P(q, 0), P(q, y1), P(out, y1)); }
    const w = q + 0.6, m = Math.floor(((a1 - a0) * w) / 0.62); k.mat(seat, K.leaf).lathe([[w - 0.2, y1 + 0.36], [w - 0.2, y1 + 0.43], [w + 0.2, y1 + 0.43], [w + 0.2, y1]].reverse() as [number, number][], n, { a0, a1 });
    for (let j = 0; j < m; j++) { const a = a0 + ((j + 0.5) / m) * (a1 - a0); S.push({ x: X + Math.cos(a) * w, y: y1, z: Z + Math.sin(a) * w, a: Math.PI / 2 - a }); }
  } }); return S;
}
