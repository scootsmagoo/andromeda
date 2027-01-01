import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { PlotForm } from '../kit';

/**
 * The five plots of the Garrison as the city draws them, and the measures their places (game/capital/garrison) go by. Metres of the `Place`:
 * the street with the door is +z (the block's own -z, turned over once in `turned`).
 */
const S = Skin;
export const PALE: Rgb = [0.5, 0.47, 0.42], GREY: Rgb = [0.27, 0.265, 0.26], DARK: Rgb = [0.085, 0.085, 0.092], IRON: Rgb = [0.14, 0.145, 0.155], BRASS: Rgb = [0.5, 0.33, 0.1], RED: Rgb = [0.36, 0.022, 0.024], BRICK: Rgb = [0.24, 0.09, 0.065], OLIVE: Rgb = [0.15, 0.155, 0.095], WARM: Rgb = [1.9, 1.2, 0.58], EMBER: Rgb = [1.9, 0.16, 0.07];
const turned = (f: PlotForm): PlotForm => (o, rng, T) => { const n = o.vols.length; o.lawn = false; f(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z = -o.vols[i]!.z; };
const both = (f: (q: 1 | -1) => void) => { f(1); f(-1); };

/** The Correctional: a ring as big as the casino’s, and then corrected to a square. What hangs in the middle of it is the Corner. */
export const PEN = {
  /** The house at its foot. */ base: { hx: 74, z0: -78, z1: -10, t: 15 }, /** The yard in front, and how thick and high the wall round it. */ yard: { hx: 62, z0: -10, z1: 46, t: 8.5, w: 1.3 },
  gate: { hx: 9, half: 3.4, h: 6.5, t: 17 }, frame: { z: -44, half: 68, b: 15, t: 155, beam: 17, hz: 12 }, cube: { y: 74, half: 8.5, h: 15 },
  /** The roof stair comes out here, on the top of the square. */ roof: { x: 40, y: 155, z: -44 }, laundry: { x: -52, z: -10 }, hole: { x: 52, z: 46 }, towers: [[-62, 46], [62, 46], [-62, -6], [62, -6]] as readonly (readonly [number, number])[],
} as const;
export const prison: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), { base: b, yard: y, gate: g, frame: f, cube: q } = PEN, zm = (b.z0 + b.z1) / 2, hz = (b.z1 - b.z0) / 2;
  p.hue = GREY; p.box(0, zm, b.hx, hz, 0, b.t, S.Stone, 0.95); p.hue = DARK; p.box(0, zm, b.hx * 0.965, hz * 0.965, b.t, b.t + 1.1, S.Stone); p.hue = EMBER; p.box(0, b.z1 - 1.7, b.hx * 0.95, 0.2, b.t - 1.2, b.t - 0.8, S.Lamp);
  // Buttresses, and slots between them no wider than an argument.
  for (let i = 0; i < 9; i++) { const x = (i - 4) * 17; p.hue = PALE; p.box(x, b.z1 - 0.4, 1.7, 2.2, 0, b.t + 2.2, S.Stone, 0.72); if (i < 8 && i !== 3 && i !== 4) { p.hue = WARM; for (const e of [-3, 3]) p.box(x + 8.5 + e, b.z1 - 0.55, 0.28, 0.3, 6, 10.5, S.Lamp); } }
  // The square. Sides, sill and lintel, each with its cells in rows and stone between them.
  const w = f.beam / 2, H = f.half, side = (x: number, z: number, hx: number, hzz: number, lo: number, hi: number, up: boolean) => {
    p.next(); p.hue = PALE; p.box(x, z, hx, hzz, lo, hi, S.Stone); p.hue = undefined; const n = up ? 3 : 15; both((e) => { for (let i = 0; i < n; i++) { const u = x + ((i + 0.5) / n - 0.5) * hx * 1.84; p.box(u, z + e * hzz, (hx / n) * 0.56, 0.3, lo + 3, hi - 3, S.Ribbon); } });
    p.hue = DARK; both((e) => both((d) => p.box(x + e * hx, z + d * hzz, 0.75, 0.75, lo, hi, S.Stone)));
  };
  side(-H + w, f.z, w, f.hz, f.b, f.t, true); side(H - w, f.z, w, f.hz, f.b, f.t, true); side(0, f.z, H - f.beam, f.hz - 0.5, f.b, f.b + f.beam * 0.72, false); side(0, f.z, H - f.beam, f.hz - 0.5, f.t - f.beam, f.t, false);
  // Brass on the four corners, where it was put right, and a line of light round the inside of it.
  p.next(); p.hue = BRASS; both((e) => { for (const [lo, hi] of [[f.b, f.b + 5], [f.t - 5, f.t + 0.3]] as const) p.box(e * (H - 2.4), f.z, 2.7, f.hz + 0.5, lo, hi, S.Metal); });
  const i0 = f.b + f.beam * 0.72, i1 = f.t - f.beam, ix = H - f.beam; p.hue = EMBER; both((d) => { both((e) => p.box(e * (ix - 0.1), f.z + d * (f.hz - 1), 0.22, 0.22, i0, i1, S.Lamp)); p.box(0, f.z + d * (f.hz - 1), ix, 0.22, i1 - 0.35, i1 - 0.05, S.Lamp); });
  p.hue = DARK; p.box(0, f.z, H - 1, f.hz - 1, f.t, f.t + 0.6, S.Stone); both((e) => { p.hue = PALE; p.box(e * (H - 7), f.z, 4.4, 5, f.t, f.t + 7, S.Stone, 0.86); p.hue = WARM; p.box(e * (H - 7), f.z, 4.5, 5.1, f.t + 4.4, f.t + 5.4, S.Lamp, 0.97); p.hue = IRON; p.mast(e * (H - 7), f.z, 0.35, f.t + 7, f.t + 22); });
  // The Corner. One cell, four chains, and eight of what it is called after.
  p.next(); p.hue = [0.2, 0.19, 0.185]; p.box(0, f.z, q.half, q.half, q.y, q.y + q.h, S.Stone); p.hue = BRASS; for (const t of [q.y - 0.5, q.y + q.h]) p.box(0, f.z, q.half + 0.5, q.half + 0.5, t, t + 0.5, S.Metal); p.hue = WARM; p.box(0, f.z + q.half, 0.9, 0.2, q.y + 7, q.y + 10, S.Lamp);
  // The yard wall, its gatehouse and towers.
  p.next(); p.hue = GREY; both((e) => { p.box(e * y.hx, (y.z0 + y.z1) / 2, y.w, (y.z1 - y.z0) / 2, 0, y.t, S.Stone); const l = (y.hx - g.hx) / 2; p.box(e * (g.hx + l), y.z1, l, y.w, 0, y.t, S.Stone); p.hue = DARK; p.box(e * (g.hx + l), y.z1, l, y.w + 0.35, y.t, y.t + 0.5, S.Stone); p.box(e * y.hx, (y.z0 + y.z1) / 2, y.w + 0.35, (y.z1 - y.z0) / 2, y.t, y.t + 0.5, S.Stone); p.hue = GREY; });
  p.hue = PALE; both((e) => p.box(e * (g.half + (g.hx - g.half) / 2), y.z1, (g.hx - g.half) / 2, 4, 0, g.t, S.Stone)); p.box(0, y.z1, g.half, 4, g.h, g.t, S.Stone); p.hue = DARK; p.box(0, y.z1, g.hx + 0.8, 4.8, g.t, g.t + 1.4, S.Stone); p.hue = undefined; p.box(0, y.z1 + 4, 5.4, 0.2, 9.5, 14.5, S.Ribbon); p.hue = WARM; p.box(0, y.z1, g.half - 0.1, 3.4, g.h - 0.25, g.h, S.Lamp);
  for (const [x, z] of PEN.towers) { p.next(); p.hue = PALE; p.drum(x, z, 3.1, 0, 19, S.Stone, 0.82, 8); p.hue = undefined; p.drum(x, z, 3.5, 19, 22, S.Curtain, 1.12, 8); p.hue = DARK; p.drum(x, z, 4.8, 22, 23, S.Stone, 1, 8); p.drum(x, z, 4.2, 23, 25.4, S.Metal, 0.1, 8); }
});

/** Barracks Nine: seven houses, standing to attention. There were to be nine. */
export const RANK = { n: 7, pitch: 23.4, z: -56, hz: 7.5, door: 3.1, hip: 20, shoulder: 52, head: 63.5, top: 74, /** Which one is out of step. */ odd: 4 } as const;
export const towerX = (i: number) => (i - (RANK.n - 1) / 2) * RANK.pitch;
export const PARADE = { /** The dais, in front of the middle one. */ dais: { x: 0, z: -37, hx: 7, hz: 3.2, h: 1.5 }, /** Where the columns go round. */ round: { x0: -58, x1: -20, z0: -26, z1: 28 }, /** The pitch. */ pitch: { x: 27, z: 2, hx: 24, hz: 31 }, wall: 52, bar: { x: 46, z: 68 }, pay: { x: -62, z: 45 }, post: { x: -38, z: 46 }, gate: { x: 0, half: 6 } } as const;
export const barracks: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), R = RANK;
  for (let i = 0; i < R.n; i++) {
    const x = towerX(i), z = R.z + (i === R.odd ? 2.6 : 0), h = R.hz, skin = S.Stone; p.next();
    // Boots, legs, and a coat with a skirt to it.
    both((e) => { p.hue = DARK; p.box(x + e * 4, z + 1, 2.7, h + 1, 0, 3.6, skin); p.hue = [0.17, 0.165, 0.175]; p.box(x + e * 4, z, 2.35, h - 1.6, 3.6, R.hip, skin); });
    p.hue = [0.125, 0.125, 0.135]; p.box(x, z, 7.1, h, R.hip - 4, 34, skin, 0.9); p.box(x, z, 6.3, h - 0.7, 34, R.shoulder, skin, 1.14); p.hue = BRASS; p.box(x, z, 6.65, h - 0.2, 33.2, 34.9, S.Metal);
    // Windows are what is buttoned up the front.
    p.hue = undefined; both((f) => { both((e) => p.box(x + e * 3.5, z + f * (h - 0.75), 1.7, 0.5, 36.5, R.shoulder - 2.5, S.Ribbon)); both((e) => p.box(x + e * 3.6, z + f * (h - 0.25), 1.8, 0.45, R.hip - 1, 31.5, S.Ribbon)); }); p.hue = BRASS; for (let k = 0; k < 5; k++) p.box(x, z + h - 0.3, 0.5, 0.6, 37 + k * 3, 38 + k * 3, S.Metal);
    // Shoulders, arms straight down, neck, head, visor, helmet.
    p.hue = RED; p.box(x, z, 8, h * 0.86, R.shoulder, R.shoulder + 3.6, skin, 0.82); p.hue = [0.09, 0.09, 0.1]; both((e) => p.box(x + e * 7.75, z, 0.75, 3, R.hip + 3, R.shoulder + 1, skin)); p.hue = DARK; p.drum(x, z, 3, R.shoulder + 3.6, R.head - 3.5, skin); p.hue = [0.2, 0.2, 0.21]; p.drum(x, z, 4.8, R.head - 4.4, R.head + 2.6, S.Metal, 1.04);
    p.hue = i === R.odd ? WARM : EMBER; p.box(x, z + 4.1, 3.4, 1, R.head - 1.5, R.head - 0.1, S.Lamp); p.hue = DARK; p.drum(x, z + 0.6, 6.3, R.head + 1.4, R.head + 2.4, S.Metal); p.hue = [0.17, 0.17, 0.18]; p.drum(x, z, 5.3, R.head + 2.4, R.head + 6, S.Metal, 0.86); p.drum(x, z, 4.55, R.head + 6, R.top, S.Metal, 0.45); p.hue = BRASS; p.box(x, z, 0.35, 4, R.head + 4, R.top + 1.8, S.Metal);
  }
  p.next(); p.hue = BRICK; p.box(0, -76, 74, 5, 0, 8, S.Brick); p.hue = DARK; p.box(0, -76, 74.6, 5.6, 8, 8.7, S.Stone); for (const x of [-52, -17, 17, 52]) { p.hue = IRON; p.drum(x, -76, 1.1, 8.7, 20, S.Metal, 0.86, 8); }
});

/** The School of Bearing: a set square with its long side cut into steps, each as high as a house. */
export const STAIR = { x0: -58, step: 9, n: 12, rise: 4.4, z: -48, hz: 15, top: 12 * 4.4 } as const;
export const SCHOOL = { /** The course: start, and what is along it (school.ts). */ start: { x: 64, z: 30 }, range: { x: -36, z: 34, hx: 22, far: -26 }, class: { x: 16, z: 52 }, board: { x: 56, z: 44 } } as const;
export const stepAt = (i: number) => ({ x: STAIR.x0 + (i + 0.5) * STAIR.step, y: (i + 1) * STAIR.rise });
export const school: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), T = STAIR, end = T.x0 + T.n * T.step;
  for (let i = 0; i < T.n; i++) { const { x, y } = stepAt(i); if (i % 3 === 0) p.next(); p.hue = i % 2 ? PALE : [0.44, 0.41, 0.365]; p.box(x, T.z, T.step / 2, T.hz, 0, y, S.Stone); p.hue = BRASS; p.box(x - T.step / 2 + 0.2, T.z, 0.35, T.hz + 0.15, y - 0.7, y - 0.15, S.Metal); if (i > 1) { p.hue = undefined; both((f) => p.box(x, T.z + f * T.hz, T.step * 0.3, 0.3, 5, y - 4, S.Ribbon)); } p.hue = WARM; p.box(x, T.z + T.hz + 0.15, T.step / 2 - 1.2, 0.12, y - 1.9, y - 1.6, S.Lamp); }
  // The upright: the one edge of it that everybody has to look at.
  p.next(); p.hue = [0.56, 0.53, 0.48]; p.box(end + 5, T.z, 5, T.hz + 2, 0, T.top + 16, S.Stone); p.hue = BRASS; p.box(end + 9.9, T.z, 0.4, T.hz + 2.2, 0, T.top + 16.4, S.Metal); p.hue = undefined; both((f) => p.box(end + 5, T.z + f * (T.hz + 2), 2.7, 0.3, 6, T.top + 11, S.Curtain)); p.hue = DARK; p.box(end + 5, T.z, 5.6, T.hz + 2.6, T.top + 16, T.top + 17.4, S.Stone); p.hue = EMBER; for (let i = 0; i < 20; i++) p.box(end + 0.1 - (i % 5 ? 0.1 : 0.5), T.z + T.hz + 2.15, i % 5 ? 0.9 : 1.7, 0.12, 6 + i * 3, 6.3 + i * 3, S.Lamp);
  p.next(); p.hue = BRICK; p.box(-36, -74, 38, 6.5, 0, 11, S.Brick); p.hue = DARK; p.ridge(-36, -74, 39, 7.5, 11, 16, S.Metal);
});

/** The Powder House: nine shells standing in a rack, like the pipes of an organ, and a low house in front with very thick walls. */
export const SHELLS = [30, 37, 45, 54, 62, 54, 45, 37, 30] as const;
export const shellX = (i: number) => (i - 4) * 15.4;
export const POWDER = { z: -56, r: 6, bunker: { x: 0, z: -18, hx: 24, hz: 11, t: 9 }, wall: { hx: 74, z0: -38, z1: 46, t: 4.2 }, gate: { x: -22, half: 5 }, /** The cut in the wire, and the old crane one can go over by. */ cut: { x: 74, z: -14 }, side: { x: -74, z: -24 }, towers: [[-74, 46], [74, 46], [74, -36]] as readonly (readonly [number, number])[], walk: 15 } as const;
export const armoury: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), Z = POWDER.z, r = POWDER.r, B = POWDER.bunker;
  SHELLS.forEach((h, i) => { const x = shellX(i); p.next(); p.hue = IRON; p.drum(x, Z, r + 0.9, 0, 3, S.Metal, 0.95); p.hue = i % 2 ? [0.2, 0.2, 0.13] : [0.17, 0.175, 0.19]; p.drum(x, Z, r, 3, h, S.Metal); p.hue = BRASS; p.drum(x, Z, r + 0.25, 6, 8.4, S.Metal); p.drum(x, Z, r + 0.2, h - 1.6, h, S.Metal); p.hue = RED; p.drum(x, Z, r, h, h + 7, S.Metal, 0.83); p.drum(x, Z, r * 0.83, h + 7, h + 13, S.Metal, 0.62); p.hue = BRASS; p.drum(x, Z, r * 0.515, h + 13, h + 17.5, S.Metal, 0.12); });
  p.next(); p.hue = DARK; p.box(0, Z + r + 1.9, 76, 1.5, POWDER.walk - 0.5, POWDER.walk, S.Metal); p.hue = EMBER; p.box(0, Z + r + 3.5, 76, 0.1, POWDER.walk - 0.35, POWDER.walk - 0.1, S.Lamp); for (let i = 0; i < 10; i++) { p.hue = IRON; p.box((i - 4.5) * 15.4, Z + 3, 0.6, 0.6, 0, 27, S.Metal); }
  p.next(); p.hue = GREY; p.box(B.x, B.z, B.hx, B.hz, 0, B.t, S.Stone, 0.8); p.hue = DARK; p.box(B.x, B.z, B.hx * 0.8, B.hz * 0.8, B.t, B.t + 1.2, S.Stone); p.hue = EMBER; p.box(B.x, B.z, B.hx * 0.81, B.hz * 0.81, B.t - 0.1, B.t + 0.3, S.Lamp);
  p.hue = GREY; const w = POWDER.wall, G = POWDER.gate, L = (a: number, b: number) => p.box((a + b) / 2, w.z1, (b - a) / 2, 0.6, 0, w.t, S.Stone); L(-w.hx, G.x - G.half); L(G.x + G.half, w.hx); p.box(-w.hx, (w.z1 + POWDER.side.z + 3) / 2, 0.6, (w.z1 - POWDER.side.z - 3) / 2, 0, w.t, S.Stone); p.box(w.hx, (w.z1 + POWDER.cut.z + 3) / 2, 0.6, (w.z1 - POWDER.cut.z - 3) / 2, 0, w.t, S.Stone); p.box(w.hx, (w.z0 + POWDER.cut.z - 3) / 2, 0.6, (POWDER.cut.z - 3 - w.z0) / 2, 0, w.t, S.Stone); p.box(-w.hx, (w.z0 + POWDER.side.z - 3) / 2, 0.6, (POWDER.side.z - 3 - w.z0) / 2, 0, w.t, S.Stone);
  for (const [x, z] of POWDER.towers) { p.next(); p.hue = IRON; both((a) => both((b) => p.box(x + a * 1.9, z + b * 1.9, 0.22, 0.22, 0, 11, S.Metal))); p.hue = GREY; p.box(x, z, 2.6, 2.6, 11, 12.4, S.Stone); p.hue = undefined; p.box(x, z, 2.3, 2.3, 12.4, 14.4, S.Curtain); p.hue = DARK; p.box(x, z, 3.1, 3.1, 14.4, 15.1, S.Metal); }
});

/** The Walker Sheds, built between the boots of the Great Upright, which has never taken a step: its knees were crooked, and were taken out. */
export const UPRIGHT = { x: 0, z: -30, foot: 42, hip: 62, hull: { b: 62, t: 80, hx: 34, hz: 17 }, gun: 96 } as const;
export const POOL = { shed: { z: -42, hz: 15, hx: 27, t: 21, n: 3 }, /** The ground they are tried on. */ yard: { x: 0, z: 22, hx: 60, hz: 26 }, gate: { x: 0, z: 60 }, office: { x: -62, z: 52 } } as const;
export const pool: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), U = UPRIGHT, Hh = U.hull;
  both((e) => { const x = e * U.foot; p.next(); p.hue = DARK; p.box(x, U.z + 2, 13, 20, 0, 4.5, S.Metal, 0.92); p.box(x, U.z + 19, 8.5, 6, 0, 3, S.Metal, 0.8); p.hue = IRON; p.box(x, U.z, 7.2, 8.5, 4.5, 33, S.Metal, 0.88); p.hue = BRASS; p.drum(x, U.z, 7.6, 32, 36.5, S.Metal, 1, 8); p.hue = IRON; p.box(x - e * 2, U.z, 6.5, 8, 36.5, U.hip + 2, S.Metal, 1.08); p.hue = EMBER; p.box(x, U.z + 8.1, 0.3, 0.3, 8, 30, S.Lamp); p.hue = [0.2, 0.205, 0.215]; p.drum(x - e * 2, U.z, 10.5, U.hip - 3, U.hip + 9, S.Metal, 1, 8); });
  p.next(); p.hue = [0.19, 0.195, 0.205]; p.box(0, U.z, Hh.hx, Hh.hz, Hh.b, Hh.t, S.Metal, 0.9); p.hue = DARK; p.box(0, U.z, Hh.hx * 0.8, Hh.hz * 0.95, Hh.b - 3, Hh.b, S.Metal, 1.1); p.hue = undefined; both((f) => p.box(0, U.z + f * (Hh.hz - 0.7), Hh.hx * 0.72, 0.5, Hh.b + 5, Hh.b + 9, S.Ribbon)); p.hue = BRASS; p.box(0, U.z, Hh.hx * 0.96, Hh.hz * 0.97, Hh.b + 10.5, Hh.b + 11.5, S.Metal);
  // A head like a bucket, a visor, and a gun that points at the street, politely, upwards of everybody.
  p.hue = [0.16, 0.165, 0.175]; p.drum(0, U.z, 15, Hh.t, Hh.t + 5, S.Metal, 1, 8); p.box(0, U.z + 3, 14, 15, Hh.t + 5, Hh.t + 18, S.Metal, 0.84); p.hue = EMBER; p.box(0, U.z + 17.4, 9.5, 0.9, Hh.t + 11, Hh.t + 13, S.Lamp); p.hue = IRON; both((e) => { p.box(e * 17.5, U.z + 20, 1.9, 27, Hh.t + 7, Hh.t + 10.8, S.Metal); p.hue = BRASS; p.box(e * 17.5, U.z + 46.5, 2.3, 1.2, Hh.t + 6.6, Hh.t + 11.2, S.Metal); p.hue = IRON; }); p.mast(-8, U.z - 6, 0.5, Hh.t + 18, Hh.t + 36); p.mast(7, U.z - 8, 0.35, Hh.t + 18, Hh.t + 29);
  // Three sheds with their doors up, and no front wall.
  const q = POOL.shed, w = (q.hx * 2) / q.n; p.next(); p.hue = BRICK; for (let i = 0; i <= q.n; i++) p.box(-q.hx + i * w, q.z, 0.8, q.hz, 0, q.t, S.Stone); p.box(0, q.z - q.hz + 0.6, q.hx, 0.7, 0, q.t, S.Stone); p.hue = IRON; p.box(0, q.z, q.hx + 1.6, q.hz + 1.6, q.t, q.t + 1, S.Metal); for (let i = 0; i < q.n; i++) { p.hue = undefined; p.box(-q.hx + (i + 0.5) * w, q.z - 2, w * 0.3, q.hz * 0.7, q.t + 1, q.t + 4, S.Curtain); p.hue = WARM; p.box(-q.hx + (i + 0.5) * w, q.z + q.hz - 1, w * 0.36, 0.3, q.t - 0.6, q.t - 0.1, S.Lamp); }
});
