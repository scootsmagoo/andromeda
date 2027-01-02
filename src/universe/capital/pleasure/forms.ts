import type { Rgb } from '../../../core/math';
import { Skin, type Block } from '../../cityvol';
import { Lay } from '../../civic/lay';
import type { Plan } from '../../streetplan';
import type { PlotForm } from '../kit';

/**
 * The Permitted Gardens, as the city draws them, and the measures their places (game/capital/pleasure) are laid out by: patch metres, in which
 * +z is the street with the gate. What moves, grows, or has people on it is put on top of these in the places themselves.
 */
const S = Skin; type P2 = readonly [number, number];
export const CREAM: Rgb = [0.76, 0.66, 0.5], RED: Rgb = [0.4, 0.035, 0.028], TEAL: Rgb = [0.05, 0.34, 0.33], GOLD: Rgb = [0.8, 0.5, 0.12], PINK: Rgb = [0.78, 0.26, 0.34], BLUE: Rgb = [0.1, 0.24, 0.5], PLUM: Rgb = [0.24, 0.07, 0.26], WHITE: Rgb = [0.82, 0.8, 0.74], IRON: Rgb = [0.1, 0.17, 0.15], GRASS: Rgb = [0.1, 0.2, 0.045], LEAF: Rgb = [0.05, 0.12, 0.025], SAND: Rgb = [0.5, 0.37, 0.22], WET: Rgb = [0.03, 0.1, 0.1], BULB: Rgb = [1, 0.68, 0.3], DEEP: Rgb = [0.34, 0.03, 0.025];
const bright = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** A block's vols run the other way along z from the metres of the place on it. */
const turned = (f: (p: Lay, o: Block) => void): PlotForm => (o, rng, T) => { const n = o.vols.length; o.lawn = false; f(new Lay(o, rng, T), o); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; };
type Put = (k: Parameters<Plan['put']>[0], x: number, z: number, hx: number, hz: number, t: number, solid?: boolean, a?: number) => void;
const fits = (f: (put: Put, tree: (x: number, z: number) => void, bench: (x: number, z: number, a?: number) => void, lamp: (x: number, z: number) => void) => void) => (p: Plan) => { const put: Put = (k, x, z, hx, hz, t, solid = false, a = 0) => p.put(k, x, -z, hx, hz, t, solid, a); f(put, (x, z) => put('tree', x, z, 0.9, 0.9, 0.1), (x, z, a = 0) => put('bench', x, z, 0.95, 0.3, 0.5, false, a), (x, z) => put('lamp', x, z, 0.2, 0.2, 4, true)); };
/** What lies over everything, so that it is not half pavement. */
export const FLOOR = 0.16;
/** Grass with a kerb, sand between. */
const green = (p: Lay, x: number, z: number, hx: number, hz: number, t = 0.34) => { p.stone(x, z, hx + 0.25, hz + 0.25, 0, t - 0.05, [0.55, 0.5, 0.4]); p.c(GRASS).box(x, z, hx, hz, 0, t, S.Green); };
const sand = (p: Lay, c: Rgb = SAND) => p.c(c).box(0, 0, 83.4, 83.4, 0, FLOOR, S.Stone);

// ---- Joy by Numbers
export const FAIR = { wheel: { x: 24, z: -40, r: 40, hub: 44.6, cars: 20 }, tower: { x: 66, z: 16, top: 62, r: 2.5 }, carousel: { x: -24, z: 34, r: 8.5 }, swings: { x: 28, z: 30, r: 5.2, h: 13 }, gate: { z: 79 }, meet: { x: 9, z: 66 }, desk: { x: -9, z: 69 }, organ: { x: -40, z: 46 }, stalls: [[-16, 62, 1], [-28, 62, 1], [16, 56, 1], [-44, 14, 0], [-44, 2, 0], [48, 54, 2]] as readonly (readonly [number, number, number])[] } as const;
const fair = turned((p) => {
  sand(p, [0.46, 0.33, 0.2]); const T = FAIR.tower, W = FAIR.wheel;
  for (const [x, z, a, b] of [[-28, -66, 24, 12], [24, -73, 22, 6], [64, -66, 14, 12], [-25, -18, 12, 14], [66, 46, 12, 12], [-27, 77, 15, 3], [32, 77, 17, 3], [-76, -2, 5, 60]] as const) green(p, x, z, a, b);
  // The gate: two towers and a ribbon of bulbs, and under it a machine that looks at one's face.
  p.next(); for (const s of [-1, 1]) { p.stone(s * 8.6, FAIR.gate.z, 1.9, 1.9, 0, 1.2, CREAM); for (let i = 0; i < 7; i++) p.c(i % 2 ? CREAM : RED).box(s * 8.6, FAIR.gate.z, 1.5, 1.5, 1.2 + i * 1.4, 2.6 + i * 1.4, S.Stone); p.lamp(s * 8.6, FAIR.gate.z, 1.55, 1.55, 3.2, 3.5, BULB); p.lamp(s * 8.6, FAIR.gate.z, 1.55, 1.55, 8.8, 9.1, BULB); p.stone(s * 8.6, FAIR.gate.z, 1.9, 1.9, 11, 11.7, CREAM); p.c(TEAL).dome(s * 8.6, FAIR.gate.z, 1.7, 11.7, S.Metal, 1.4); p.c(GOLD).mast(s * 8.6, FAIR.gate.z, 0.16, 14, 18); }
  // The Nine to Five: a clock on a stalk that one is dropped from.
  p.next(); p.stone(T.x, T.z, 6.4, 6.4, 0, 0.5, CREAM); p.stone(T.x, T.z, 3.6, 3.6, 0.5, 1.5, RED); p.c(CREAM).box(T.x, T.z, T.r - 0.7, T.r - 0.7, 1.5, T.top, S.Stone); for (let y = 6; y < T.top - 4; y += 7) p.lamp(T.x, T.z, T.r - 0.62, T.r - 0.62, y, y + 0.35, y % 2 ? PINK : BULB);
  p.stone(T.x, T.z, 4.2, 4.2, T.top, T.top + 1, GOLD); p.c(RED).box(T.x, T.z, 3.8, 3.8, T.top + 1, T.top + 10, S.Stone); p.stone(T.x, T.z, 4.4, 4.4, T.top + 10, T.top + 11, GOLD); p.c(TEAL).drum(T.x, T.z, 4, T.top + 11, T.top + 18, S.Metal, 0.08, 8); p.c(GOLD).mast(T.x, T.z, 0.25, T.top + 17, T.top + 25);
  // The station of the Approved Deviation: a long platform under a striped roof.
  p.next(); for (const s of [-1, 1]) { p.c(CREAM).box(-66 + s * 3.4, -34, 1.9, 17, 0, 3.1, S.Stone); for (let i = 0; i < 5; i++) p.c(RED).box(-66 + s * 4.9, -49 + i * 7.5, 0.16, 0.16, 3.1, 8.2, S.Metal); } p.c(RED).ridge(-66, -34, 6.4, 18.5, 8.2, 11.2, S.Cloth); p.lamp(-59.7, -34, 0.12, 18, 8, 8.25, BULB); p.lamp(-72.3, -34, 0.12, 18, 8, 8.25, BULB); for (let i = 0; i < 7; i++) p.c(CREAM).box(-59.2 + 3.2 - i * 0.45, -24, 3.1 - i * 0.45 - 0.4, 2, 0, 0.44 * (i + 1), S.Stone);
  // What the wheel stands on.
  p.next(); p.stone(W.x, W.z, 20, 6.4, 0, 0.5, CREAM); p.stone(W.x, W.z, 15, 4, 0.5, 1, [0.6, 0.5, 0.38]); p.c(RED).box(W.x + 17.4, W.z + 3, 1.6, 1.6, 0.5, 3.4, S.Stone); p.c(TEAL).dome(W.x + 17.4, W.z + 3, 2, 3.4, S.Metal, 0.9);
});
const fairFit = fits((put, tree, bench, lamp) => {
  for (const [x, z] of [[-48, -72], [-40, -60], [-30, -70], [-18, -62], [-10, -72], [6, -75], [20, -71], [34, -75], [44, -71], [56, -72], [70, -60], [74, -74], [60, -58], [-33, -28], [-18, -26], [-32, -8], [-18, -12], [60, 52], [74, 40], [70, 56], [-77, -40], [-77, -16], [-77, 8], [-77, 30], [-78, 50], [-38, 77], [-28, 77], [-18, 77], [20, 77], [30, 77], [44, 77]] as P2[]) tree(x, z); for (const [x, z] of [[-45, -66], [-22, -74], [30, -74], [68, -68], [-26, -18], [64, 38], [-77, -28], [-77, 20]] as P2[]) put('bush', x, z, 0.8, 0.8, 1);
  for (const [x, z, a, b] of [[-25, -6, 5, 1], [-23, 77, 3.4, 1.1], [25, 77, 3.4, 1.1], [66, 35.6, 5, 0.9], [-28, -55.6, 7, 0.9]] as const) put('bed', x, z, a, b, 0.3); for (const [x, z] of [[12, 44], [-10, 46], [12, 12], [-10, 12], [4, -16], [46, 8], [50, -22], [-46, -30], [-12, -46], [46, 66], [-52, 62], [48, 38]] as P2[]) lamp(x, z); for (const [x, z, a] of [[-9, 30, 1.57], [-9, 20, 1.57], [11, 20, -1.57], [11, 0, -1.57], [-9, -2, 1.57], [-8, -30, 1.57], [48, -14, 0], [52, 0, 1.57]] as const) bench(x, z, a);
  put('pavilion', 54, -12, 3.4, 2.2, 3.4, true, 0); put('kiosk', -52, 30, 1.7, 1.05, 3, true); put('cart', 4, 40, 1.2, 0.7, 2.4, true); put('cart', 44, 20, 1.2, 0.7, 2.4, true); put('table', 48, 1, 0.6, 0.6, 0.8); put('table', 53, 2, 0.6, 0.6, 0.8); for (const [x, z, w, a] of [[0, 60, 7.4, 0], [0, 48, 7.4, 0], [0, 36, 7.4, 0], [0, 24, 7.4, 0], [0, 12, 7.4, 0], [0, 0, 7.4, 0]] as const) put('string', x, z, w, 0.2, 5, false, a);
});

// ---- The Back Row
export const ROW = { cars: { x: 34, z: 34, hx: 25, hz: 15 }, ghost: { x0: -74, x1: -16, z0: -70, z1: -30, h: 7.5, door: -24 }, glass: { x0: 12, x1: 48, z0: -66, z1: -42, h: 4.4 }, hit: { x: -30, z: 30 }, shy: { x: -56, z: 48 }, hoop: { x: -56, z: 20 }, duck: { x: -30, z: 58 }, tent: { x: 66, z: -50, r: 11 } } as const;
const row = turned((p) => {
  sand(p, [0.4, 0.28, 0.2]); const c = ROW.cars, g = ROW.ghost, m = ROW.glass, t = ROW.tent; for (const [x, z, a, b] of [[-45, -77, 30, 4], [30, -76, 24, 4], [-45, 76, 24, 4], [45, 76, 24, 4], [77, 10, 4, 40], [-78, 10, 3, 30]] as const) green(p, x, z, a, b);
  // The dodgems: a floor, a roof with a rim of bulbs, and a mast on top.
  p.next(); p.c([0.09, 0.085, 0.09]).box(c.x, c.z, c.hx, c.hz, 0, 0.3, S.Stone); for (const i of [-1, 0, 1]) for (const e of [-1, 1]) p.c(CREAM).box(c.x + i * (c.hx + 0.4), c.z + e * (c.hz + 0.4), 0.3, 0.3, 0, 5.6, S.Metal); p.c(PLUM).box(c.x, c.z, c.hx + 1.4, c.hz + 1.4, 5.6, 6.5, S.Stone); p.lamp(c.x, c.z, c.hx + 1.46, c.hz + 1.46, 5.8, 6.25, PINK); p.c(CREAM).ridge(c.x, c.z, c.hx + 1, c.hz + 1, 6.5, 11, S.Cloth); p.lamp(c.x, c.z, c.hx - 3, 0.3, 5.45, 5.6, WHITE); for (const e of [-9, 9]) p.lamp(c.x, c.z + e, c.hx - 3, 0.3, 5.45, 5.6, [0.6, 0.3, 1]);
  // The ghost train's house, which leans though it has been told.
  p.next(); const gx = (g.x0 + g.x1) / 2, gz = (g.z0 + g.z1) / 2, hx = (g.x1 - g.x0) / 2, hz = (g.z1 - g.z0) / 2; p.c([0.1, 0.075, 0.12]); p.box(gx, g.z0 + 0.3, hx, 0.3, 0, g.h, S.Wood); for (const s of [-1, 1]) p.box(gx + s * (hx - 0.3), gz, 0.3, hz, 0, g.h, S.Wood); for (const [a, b] of [[g.x0, -62], [-56, g.door - 3], [g.door + 3, g.x1]] as const) p.box((a + b) / 2, g.z1 - 0.3, (b - a) / 2, 0.3, 0, g.h, S.Wood); p.box(gx, g.z1 - 0.3, hx, 0.3, 4, g.h, S.Wood);
  p.c([0.055, 0.045, 0.07]).box(gx, gz, hx + 0.8, hz + 0.8, g.h, g.h + 0.5, S.Metal); for (const [x, w, h] of [[-66, 6, 12], [-45, 9, 17], [-24, 6, 13]] as const) { p.next(); p.c([0.13, 0.09, 0.15]).box(x, g.z1 - 6, w * 0.8, 5, g.h, g.h + h * 0.55, S.Wood, 0.94); p.c([0.08, 0.14, 0.13]).ridge(x, g.z1 - 6, w, 6, g.h + h * 0.55, g.h + h, S.Metal); p.lamp(x, g.z1 - 0.9, 0.7, 0.12, g.h + 1.6, g.h + 3.6, [0.35, 1, 0.3]); }
  // The Hall of Correct Mirrors: a plain white box, as required.
  p.next(); const mx = (m.x0 + m.x1) / 2, mz = (m.z0 + m.z1) / 2, mh = (m.x1 - m.x0) / 2, mk = (m.z1 - m.z0) / 2; p.c(WHITE); p.box(mx, m.z0 + 0.2, mh, 0.2, 0, m.h, S.Stone); for (const s of [-1, 1]) { p.box(mx + s * (mh - 0.2), mz, 0.2, mk, 0, m.h, S.Stone); p.box(mx + s * (mh / 2 + 0.9), m.z1 - 0.2, mh / 2 - 0.9, 0.2, 0, m.h, S.Stone); } p.box(mx, mz, mh + 0.6, mk + 0.6, m.h, m.h + 0.5, S.Stone); p.lamp(mx, m.z1 + 0.5, mh, 0.1, m.h + 0.1, m.h + 0.35, [0.7, 0.9, 1]);
  p.next(); p.c(BLUE).drum(t.x, t.z, t.r, 0, 4.2, S.Cloth, 1, 20); p.c(GOLD).drum(t.x, t.z, t.r + 0.8, 4.2, 10.5, S.Cloth, 0.04, 20); p.c(GOLD).mast(t.x, t.z, 0.2, 10, 15);
});
const rowFit = fits((put, tree, bench, lamp) => { for (const x of [-70, -58, -46, -34, -22, 12, 24, 36, 48]) tree(x, -77); for (const x of [-64, -52, -40, -28, 28, 42, 56]) tree(x, 76); for (const z of [-20, -6, 8, 22, 36]) { tree(77, z); tree(-78, z); } for (const [x, z] of [[0, 62], [0, 20], [0, -24], [-44, 4], [60, 6], [6, -50], [-70, 62], [66, 60], [30, -30]] as P2[]) lamp(x, z); for (const [x, z, a] of [[6, 30, -1.57], [6, 40, -1.57], [-12, 6, 0], [40, 6, 0], [20, 6, 0], [-20, -22, 3.14], [30, -36, 3.14]] as const) bench(x, z, a); for (const z of [66, 50, 34, 18, 2, -14]) put('string', -4, z, 9, 0.2, 5); put('pavilion', 60, -14, 3.4, 2.2, 3.4, true); put('cart', -12, 44, 1.2, 0.7, 2.4, true); put('kiosk', -14, 70, 1.7, 1.05, 3, true); for (const x of [-60, -48, -36]) put('bed', x, 72.4, 4, 0.8, 0.3); });

// ---- The Regulation Lake
export const LAKE = { x: 0, z: 6, hx: 76, hz: 62, top: 0.5, isle: { x: 34, z: -8, r: 17, top: 1.3 }, stand: { x: 34, z: -16, r: 6 }, jetty: { x: -8, z: -50 }, bridge: { z: -36 }, kites: { x: -40, z: -70 }, raft: { x: 20, z: 38 } } as const;
const lake = turned((p) => {
  const l = LAKE, i = l.isle; p.c(GRASS).box(0, -70, 83.4, 13.4, 0, 0.2, S.Green); p.c(GRASS).box(0, 76, 83.4, 7.4, 0, 0.2, S.Green); for (const s of [-1, 1]) p.c(GRASS).box(s * 80.4, 6, 3, 63, 0, 0.2, S.Green); p.c(SAND).box(0, -60.4, 78, 2.4, 0.1, 0.26, S.Stone); p.c(SAND).box(-8, -72, 2.4, 11, 0.1, 0.26, S.Stone);
  p.next(); p.c(WET).box(l.x, l.z, l.hx, l.hz, 0, l.top, S.Water); for (const e of [-1, 1]) { p.stone(l.x, l.z + e * (l.hz + 0.35), l.hx + 0.7, 0.35, 0, 0.85, CREAM); p.stone(l.x + e * (l.hx + 0.35), l.z, 0.35, l.hz, 0, 0.85, CREAM); }
  p.next(); p.stone(i.x, i.z, 0, 0, 0, 0.1); p.c([0.5, 0.44, 0.34]).drum(i.x, i.z, i.r + 0.6, 0, i.top - 0.15, S.Stone, 0.98); p.c(GRASS).drum(i.x, i.z, i.r, i.top - 0.15, i.top, S.Green);
  // The bridge, which goes up and comes down again like everybody else.
  p.next(); for (let j = 0; j < 9; j++) { const z = -57 + j * 4, y = 0.5 + Math.sin(((j + 0.5) / 9) * Math.PI) * 2.3 + j * 0.06; p.c(WHITE).box(i.x, z, 2, 2.05, y - 0.35, y, S.Wood); } for (const s of [-1, 1]) for (let j = 0; j < 10; j++) p.c(WHITE).box(i.x + s * 2, -59 + j * 4, 0.1, 0.1, 0, 2 + Math.sin((j / 9) * Math.PI) * 2.3, S.Wood);
  // The bandstand.
  const b = l.stand; p.next(); p.c(CREAM).drum(b.x, b.z, b.r + 0.5, i.top, i.top + 0.7, S.Stone, 1, 8); for (let j = 0; j < 8; j++) { const a = ((j + 0.5) / 8) * 6.2832; p.c(WHITE).box(b.x + Math.cos(a) * b.r * 0.93, b.z + Math.sin(a) * b.r * 0.93, 0.13, 0.13, i.top + 0.7, i.top + 4.6, S.Metal); } p.c(TEAL).drum(b.x, b.z, b.r + 1, i.top + 4.6, i.top + 5.1, S.Metal, 1, 8); p.lamp(b.x, b.z, b.r + 1.05, b.r + 1.05, i.top + 4.65, i.top + 4.85, BULB, 8); p.c(TEAL).drum(b.x, b.z, b.r + 0.6, i.top + 5.1, i.top + 8, S.Metal, 0.12, 8); p.c(GOLD).mast(b.x, b.z, 0.2, i.top + 7.6, i.top + 11);
  p.next(); p.c([0.4, 0.28, 0.18]).box(l.jetty.x, -52.6, 7, 3.4, 0.4, 0.95, S.Wood); p.c(RED).box(-20, -66, 4, 2.4, 0, 3, S.Wood); p.c(CREAM).ridge(-20, -66, 4.8, 3.2, 3, 5, S.Cloth);
});
const lakeFit = fits((put, tree, bench, lamp) => { for (const x of [-76, -66, -56, -34, -28, 4, 14, 46, 56, 66, 76]) tree(x, -78 + (x & 3)); for (const x of [-72, -56, -38, -20, 0, 18, 36, 54, 72]) tree(x, 78); for (const z of [-40, -18, 4, 26, 48]) { tree(81, z); tree(-81, z); } for (const x of [-70, -50, -28, 6, 20, 52, 70]) { lamp(x, -58.4); bench(x + 5, -63.6, 3.14); } for (const x of [-60, -40, 48, 62]) put('bed', x, -66.6, 4, 0.9, 0.3); put('kiosk', 64, -70, 1.7, 1.05, 3, true); put('cart', 10, -66, 1.2, 0.7, 2.4, true); for (const x of [-64, 46, 26, 72]) put('bush', x, -74, 0.8, 0.8, 1); for (let i = 0; i < 9; i++) put('reeds', -74 + (i % 3) * 1.5, 50 + i * 1.7, 0.5, 0.5, 1.6); });

// ---- The Straight House
export const GLASS = { house: { x: 0, z: -18, hx: 34, hz: 17, side: 7, top: 14 }, dome: { r: 15, top: 27 }, door: { x: 0, z: 2 }, wild: { x: -58, z: -56, hx: 20, hz: 22 }, bed: { x: -58, z: -58 }, gap: { x: -36.6, z: -46 }, shed: { x: 58, z: -62 } } as const;
const glass = turned((p) => {
  sand(p, [0.52, 0.42, 0.28]); const g = GLASS, h = g.house, w = g.wild; for (const s of [-1, 1]) { green(p, s * 47, 43, 30, 32); green(p, s * 15.4, 30, 9.5, 19); } green(p, 58, -40, 20, 12); green(p, 20, -66, 34, 14);
  // A wall to stand the glass on, all round but for the doors. The glass itself is hung by whoever keeps it.
  p.next(); p.stone(h.x, h.z, h.hx + 0.6, h.hz + 0.6, 0, 0.28, [0.5, 0.46, 0.4]); for (const e of [-1, 1]) { p.c(CREAM).box(h.x + e * h.hx, h.z, 0.35, h.hz, 0.2, 1.2, S.Stone); p.c(CREAM).box(h.x + e * (h.hx / 2 + 1.6), h.z + h.hz, h.hx / 2 - 1.6, 0.35, 0.2, 1.2, S.Stone); p.c(CREAM).box(h.x + e * (h.hx / 2 + 1.6), h.z - h.hz, h.hx / 2 - 1.6, 0.35, 0.2, 1.2, S.Stone); }
  // Clipped, all of it: cubes, cones and a walk of cones, in order of height.
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { p.next(); const z = 68 - i * 10.5; p.c(LEAF).box(s * 28, z, 1.5, 1.5, 0.15, 2.2, S.Hedge); p.c(LEAF).drum(s * 28, z, 1.3, 2.2, 6.2, S.Hedge, 0.05, 8); } for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { p.next(); p.c(LEAF); if ((i + j) % 2) p.box(s * (40 + i * 10), 62 - j * 18, 2, 2, 0.15, 4, S.Hedge); else { p.drum(s * (40 + i * 10), 62 - j * 18, 0.4, 0.1, 1.6, S.Wood); p.dome(s * (40 + i * 10), 62 - j * 18, 2.1, 2.6, S.Hedge); p.drum(s * (40 + i * 10), 62 - j * 18, 1, 1.3, 2.6, S.Hedge, 2.1); } } p.c(LEAF).box(s * 5.4, 30, 0.5, 19, 0.1, 1, S.Hedge); }
  for (let i = 0; i < 4; i++) p.c(WET).box(0, 46 - i * 9.4, 2.4, 3.8, 0, 0.42, S.Water);
  // The hedge nobody is to look behind: it has one gap, which is not there.
  p.next(); p.c(bright(LEAF, 0.8)); p.box(w.x, w.z + w.hz, w.hx, 1.3, 0, 5.4, S.Hedge); p.box(w.x + w.hx, w.z - 7.6, 1.3, w.hz - 7.6 - 0.1, 0, 5.4, S.Hedge); p.box(w.x + w.hx, w.z + 17.4, 1.3, 4.7, 0, 5.4, S.Hedge); p.box(w.x - w.hx, w.z, 1.3, w.hz, 0, 5.4, S.Hedge); p.box(w.x, w.z - w.hz, w.hx, 1.3, 0, 5.4, S.Hedge); p.c([0.1, 0.18, 0.05]).box(w.x, w.z, w.hx - 1, w.hz - 1, 0, 0.3, S.Green);
  p.next(); p.c([0.3, 0.16, 0.1]).box(g.shed.x, g.shed.z, 8, 5, 0, 3.4, S.Brick); p.c([0.14, 0.12, 0.11]).ridge(g.shed.x, g.shed.z, 9, 6, 3.4, 6.2, S.Metal); for (const s of [-1, 1]) { p.c(IRON).box(s * 45, 82.6, 38, 0.2, 0, 2.6, S.Metal); p.stone(s * 6.4, 82, 1, 1, 0, 5, CREAM); p.c(LEAF).dome(s * 6.4, 82, 1.2, 5, S.Hedge); }
});
const glassFit = fits((put, _tree, bench, lamp) => { for (const s of [-1, 1]) { for (const z of [66, 46, 26, 8]) { lamp(s * 3.6, z); bench(s * 4, z - 8, s * 1.57); } for (const z of [44, 34, 24, 15]) put('bed', s * 15, z, 6.5, 2, 0.35); put('urn', s * 4.6, 4.6, 0.42, 0.42, 1.2, true); for (const z of [-24, -36]) put('bed', 58, z * s * 0 - 34 + z * 0.2, 10, 1.6, 0.35); } for (const x of [0, 12, 24, 36, 48]) put('bed', x, -66, 1.6, 9, 0.35); put('crates', 48, -60, 1, 1, 1); put('barrels', 50, -66, 0.8, 0.8, 1); });

// ---- The Menagerie
export const ZOO = { pens: [[-56, 52, 18, 14], [-56, 12, 18, 14], [-56, -28, 18, 14], [0, 44, 15, 13], [0, 2, 15, 15], [0, -40, 15, 15], [56, 52, 18, 14], [56, 12, 18, 14]] as readonly (readonly [number, number, number, number])[], house: { x: 56, z: -40, hx: 20, hz: 15, h: 9 }, back: { z: -74 } } as const;
const zoo = turned((p) => {
  sand(p, [0.44, 0.36, 0.25]); const tone: Rgb[] = [GRASS, [0.42, 0.3, 0.17], [0.16, 0.22, 0.08], [0.3, 0.27, 0.2], GRASS, [0.5, 0.42, 0.3], [0.2, 0.24, 0.1], [0.36, 0.2, 0.12]]; ZOO.pens.forEach(([x, z, a, b], i) => { p.next(); p.c(tone[i]).box(x, z, a, b, 0, 0.3, i % 3 === 1 ? S.Stone : S.Green); for (const e of [-1, 1]) { p.stone(x, z + e * b, a + 0.4, 0.4, 0, 0.7, CREAM); p.stone(x + e * a, z, 0.4, b, 0, 0.7, CREAM); } p.c([0.3, 0.24, 0.18]).box(x + a * 0.62, z - b * 0.7, a * 0.26, b * 0.2, 0, 2.6 + (i % 3), S.Stone, 0.8); });
  const h = ZOO.house; p.next(); p.c([0.34, 0.26, 0.2]).box(h.x, h.z - h.hz + 2, h.hx, 2, 0, h.h, S.Brick); p.c(CREAM).box(h.x, h.z - h.hz + 2, h.hx + 0.5, 2.5, h.h, h.h + 0.8, S.Stone); for (let i = 0; i < 5; i++) p.c(TEAL).drum(h.x - 16 + i * 8, h.z - h.hz + 2, 2, h.h + 0.8, h.h + 4, S.Metal, 0.1, 8); green(p, 0, -74, 78, 7); for (const s of [-1, 1]) { p.c(IRON).box(s * 47, 82.6, 36, 0.2, 0, 3, S.Metal); p.stone(s * 9, 81, 1.6, 1.6, 0, 7, [0.4, 0.26, 0.17]); p.c(GOLD).dome(s * 9, 81, 1.6, 7, S.Metal); }
});
const zooFit = fits((put, tree, bench, lamp) => { for (const x of [-72, -58, -44, -30, -14, 2, 18, 34, 50, 66]) tree(x, -76 + (x & 3)); for (const x of [-28, 28]) { for (const z of [68, 30, -10, -50]) { lamp(x, z); tree(x, z - 12); bench(x, z - 6, 1.57); } } put('cart', 28, 42, 1.2, 0.7, 2.4, true); put('pavilion', 28, -66, 3.4, 2.2, 3.4, true, 0); for (const x of [-40, 40]) put('bed', x, 72, 8, 1, 0.3); for (const x of [-66, -50, 50, 66]) tree(x, 75); });

// ---- The Level Field
export const ARENA = { field: 30, tiers: 17, deep: 2.5, rise: 1.25, low: 2.2, gate: 5, mast: 76, ring: 11, top: 24.5, door: { x: 0, z: 79 }, bet: { x: 20, z: 79 }, pen: { z: -32 } } as const;
export const tierAt = (i: number) => ({ q: ARENA.field + (i + 0.5) * ARENA.deep, y: ARENA.low + i * ARENA.rise });
const arena = turned((p) => {
  const A = ARENA; sand(p, [0.3, 0.28, 0.27]); p.c([0.62, 0.45, 0.27]).box(0, 0, A.field, A.field, 0, 0.24, S.Stone);
  for (let i = 0; i < A.tiers; i++) { const { q, y } = tierAt(i), h = A.deep / 2 + 0.02, c: Rgb = i % 6 === 5 ? [0.5, 0.44, 0.34] : i % 2 ? [0.27, 0.045, 0.035] : [0.31, 0.055, 0.04]; p.c(c); for (const s of [-1, 1]) { p.box(s * q, 0, h, q - h, 0, y, S.Stone); p.box(0, -q, q + h, h, 0, y, S.Stone); p.box((s * (q + h + A.gate)) / 2, q, (q + h - A.gate) / 2, h, 0, y, S.Stone); } }
  // Over the way in the tiers go on, on a lid.
  for (let i = 4; i < A.tiers; i++) { const { q, y } = tierAt(i); p.c(i % 2 ? [0.27, 0.045, 0.035] : [0.31, 0.055, 0.04]).box(0, q, A.gate, A.deep / 2 + 0.02, Math.max(4.6, y - 1.3), y, S.Stone); }
  const o = A.field + A.tiers * A.deep, t = A.top; p.next(); for (const s of [-1, 1]) { p.c(CREAM).box(s * (o + 1.6), 0, 1.6, o + 3.2, 0, t, S.Stone); p.box(0, -(o + 1.6), o, 1.6, 0, t, S.Stone); p.box((s * (o + A.gate)) / 2, o + 1.6, (o - A.gate) / 2, 1.6, 0, t, S.Stone); } p.box(0, o + 1.6, A.gate, 1.6, 7, t, S.Stone);
  for (let i = -7; i <= 7; i++) { const x = i * 9.8; for (const s of [-1, 1]) { p.c([0.64, 0.55, 0.42]).box(s * (o + 3.7), x, 0.6, 0.8, 0, t + 2, S.Stone); if (i || s < 0) p.box(x, s * (o + 3.7), 0.8, 0.6, 0, t + 2, S.Stone); p.lamp(s * (o + 3.35), x + 4.9, 0.12, 2.4, 9, 9.6, BULB); p.lamp(x + 4.9, s * (o + 3.35), 2.4, 0.12, 9, 9.6, BULB); } }
  p.c(GOLD); for (const s of [-1, 1]) { p.box(s * (o + 2.4), 0, 2, o + 4.4, t + 2, t + 2.8, S.Stone); p.box(0, s * (o + 2.4), o + 4.4, 2, t + 2, t + 2.8, S.Stone); } p.c(DEEP).box(0, o + 5.2, 7, 0.9, 7.4, 13.4, S.Stone); p.lamp(0, o + 6.2, 6.4, 0.1, 7.7, 7.95, GOLD);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { p.next(); p.c([0.16, 0.16, 0.18]).box(a * A.mast, b * A.mast, 1.1, 1.1, 0, 52, S.Metal, 0.6); p.c([0.12, 0.12, 0.13]).box(a * (A.mast - 1), b * (A.mast - 1), 4.4, 4.4, 50, 56, S.Metal); p.lamp(a * (A.mast - 1.3), b * (A.mast - 1.3), 4.3, 4.3, 51, 55, [1.5, 1.4, 1.2]); }
});
const arenaFit = fits((_p, _t, _b, _l) => { /* It fills its block to the kerb; what stands outside is brought by whoever sells it. */ });

export const FORMS: Record<'fair' | 'backrow' | 'lake' | 'glasshouse' | 'menagerie' | 'arena', { form: PlotForm; fit: (p: Plan) => void }> = { fair: { form: fair, fit: fairFit }, backrow: { form: row, fit: rowFit }, lake: { form: lake, fit: lakeFit }, glasshouse: { form: glass, fit: glassFit }, menagerie: { form: zoo, fit: zooFit }, arena: { form: arena, fit: arenaFit } };
