import type { Rgb } from '../../core/math';
import { K, Kit, type Prof } from '../stationkit';
import { emblem } from './palace-kit';

/** A settler ship: thirty-odd decks of windows, standing on four fins. Foot at 0, door towards -x at `SHIP.door`. */
export const SHIP = { tall: 176, r: 20.4, door: 118, deck: 122, cabin: 18.6 } as const;
const CREAM: Rgb = [0.56, 0.52, 0.45], GREY: Rgb = [0.34, 0.345, 0.35], RED: Rgb = [0.36, 0.03, 0.025], BRASS: Rgb = [0.55, 0.36, 0.12], DARK: Rgb = [0.045, 0.047, 0.055];
/** How wide the hull is so far up. */
export const girth = (y: number) => y < 9 ? 12 : y < 30 ? 12 + 8.4 * Math.sin(((y - 9) / 21) * 1.5708) : y < 128 ? SHIP.r : y < 168 ? SHIP.r * Math.cos(((y - 128) / 40) * 1.36) ** 0.9 : 3.6 * (1 - (y - 168) / 9);
export function settler(k: Kit, n = 56) {
  const P: Prof[] = [[0, 8, K.metal, DARK], [11, 8.2, K.metal, DARK], [12, 9, K.hull, GREY]]; for (let y = 12; y < 28; y += 4) P.push([girth(y), y, K.hull, GREY]);
  P.push([girth(28), 28, K.paint, RED], [girth(31), 31, K.hull, CREAM]); for (let y = 34; y < 126; y += 4.6) { if (Math.abs(y - 80) < 5) { P.push([SHIP.r, y, K.paint, RED]); continue; } P.push([SHIP.r, y, K.hull, CREAM], [SHIP.r, y + 1.3, K.windows, CREAM], [SHIP.r, y + 3.9, K.hull, CREAM]); }
  for (let y = 128; y <= 166; y += 4.2) P.push([girth(y), y, y < 132 ? K.metal : y > 146 && y < 155 ? K.windows : K.hull, y < 132 ? BRASS : y > 155 ? GREY : CREAM]); P.push([girth(168), 168, K.metal, BRASS], [1.2, 172, K.metal, BRASS], [0.3, 176]); k.lathe(P, n, { crease: 0.5 });
  for (let y = 38.3; y < 124; y += 9.2) { k.mat(GREY, K.metal).lathe([[SHIP.r, y - 0.18], [SHIP.r + 0.34, y - 0.1], [SHIP.r + 0.34, y + 0.1], [SHIP.r, y + 0.18]], n); }
  // Fins, which are its feet, and the ribs they become.
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { const ring = (y: number, a: number, b: number, t: number): [number, number, number][] => [[a, y, -t], [b, y, -t * 0.35], [b, y, t * 0.35], [a, y, t]]; k.mat(CREAM, K.hull).loft([ring(0.8, 21, 30, 1.5), ring(8, 15, 29, 1.7), ring(24, 17, 25.5, 1.5), ring(44, 19, 21.8, 1.0), ring(60, 19.6, 20.6, 0.5)], { caps: true }); k.mat(RED, K.paint).loft([ring(10, 27.2, 29.1, 1.1), ring(24, 23.8, 25.9, 1.0)], { caps: true }); k.mat(BRASS, K.metal).box(25.5, 0, 0, 10, 0.9, 4.2, 0.2); k.mat(BRASS, K.metal); k.bar([SHIP.r + 0.2, 60, 0], [SHIP.r + 0.2, 128, 0], 0.7, 0.9); }, Math.PI / 4 + (i * Math.PI) / 2);
  // Seven throats.
  for (let i = 0; i < 7; i++) { const a = (i / 6) * 6.2832, r = i === 6 ? 0 : 7.4; k.at(Math.cos(a) * r, 0, Math.sin(a) * r, () => { k.mat(DARK, K.metal).lathe([[1.1, 9], [1.5, 7.4], [2.7, 4.6], [3.3, 2.6]], 20); k.glow([1, 0.4, 0.12], 0.5, K.engine).lathe([[3.1, 2.7], [1.2, 7.2], [0, 7.3]], 20); }); }
  // The way in, and where somebody has put his mark.
  k.at(-SHIP.r - 0.05, SHIP.door, 0, () => { k.mat(BRASS, K.metal).box(0, -0.3, 0, 0.7, 4.6, 5.6, 0.1); k.glow([1, 0.8, 0.5], 1.6).box(-0.2, 0, 0, 0.6, 3.6, 4.4); }); for (const r of [Math.PI / 2 + 0.0, -Math.PI / 2 + Math.PI]) k.at(0, 0, 0, () => emblem(k, 0, 101, SHIP.r + 0.55, 6.4, 0), r + Math.PI / 2 * (r > 1 ? 1 : 0));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; k.glow([1, 0.75, 0.42], 5).ball(Math.sin(a) * (girth(128) + 0.25), 127.6, Math.cos(a) * (girth(128) + 0.25), 0.3, 6); }
}
/** The promenade deck on the side away from the tower, as seen by whoever has a seat there: a floor, a roof, six panes to the sky and a row of seats. Middle of the floor at 0, looking along +z. */
export function promenade(k: Kit) {
  const W: Rgb = [0.3, 0.17, 0.08], R = SHIP.cabin + 1.2, c = -R + 0.9, arc = (r: number, y: number, a: number): [number, number, number] => [Math.sin(a) * r, y, c + Math.cos(a) * r], N = 24, A = 1.05;
  for (let i = 0; i < N; i++) { const a = -A + (i / N) * 2 * A, b = a + (2 * A) / N; k.mat([0.24, 0.06, 0.05], K.wall).quad(arc(R - 6, 0, a), arc(R, 0, a), arc(R, 0, b), arc(R - 6, 0, b)); k.mat([0.5, 0.46, 0.38], K.wall).quad(arc(R - 6, 3.1, b), arc(R, 3.1, b), arc(R, 3.1, a), arc(R - 6, 3.1, a)); k.mat(W, K.paint).quad(arc(R - 6, 0, b), arc(R - 6, 3.1, b), arc(R - 6, 3.1, a), arc(R - 6, 0, a)); k.mat(W, K.paint).quad(arc(R, 0, a), arc(R, 0.55, a), arc(R, 0.55, b), arc(R, 0, b)); k.mat([0.5, 0.46, 0.38], K.wall).quad(arc(R, 2.75, a), arc(R, 3.1, a), arc(R, 3.1, b), arc(R, 2.75, b)); k.mat(BRASS, K.metal); k.bar(arc(R - 0.04, 0.58, a), arc(R - 0.04, 0.58, b), 0.09); k.bar(arc(R - 0.5, 1.02, a), arc(R - 0.5, 1.02, b), 0.055); }
  for (let i = 0; i <= 6; i++) { const a = -A + (i / 6) * 2 * A; k.mat(BRASS, K.metal); k.bar(arc(R, 0.5, a), arc(R, 2.8, a), 0.16, 0.16); k.bar(arc(R - 0.5, 0, a), arc(R - 0.5, 1.02, a), 0.05); }
  for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4, p = arc(R - 5.7, 2.5, a); k.glow([1, 0.72, 0.4], 3).ball(p[0], p[1], p[2], 0.12, 8); }
  for (let i = 0; i < 9; i++) { const a = -0.88 + i * 0.22; if (i === 4) continue; const p = arc(R - 2.6, 0, a); k.at(p[0], 0, p[2], () => { k.mat([0.22, 0.05, 0.045], K.leaf); k.box(0, 0.3, 0, 0.7, 0.16, 0.66, 0.05); k.box(0, 0.44, -0.34, 0.7, 0.86, 0.13, 0.05); k.mat(BRASS, K.metal).box(0, 0, 0, 0.4, 0.3, 0.4, 0.02); }, a); }
}
/** Where its seats are, metres from the middle of the deck, and the way each faces. */
export const SEATS: readonly (readonly [number, number, number])[] = Array.from({ length: 9 }, (_, i) => { const R = SHIP.cabin + 1.2, a = -0.88 + i * 0.22, r = R - 2.6; return [Math.sin(a) * r, -R + 0.9 + Math.cos(a) * r, a] as const; });
