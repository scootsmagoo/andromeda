import type { Rgb } from '../../../core/math';
import { Pen, Skin, type Block } from '../../cityvol';
import type { PlotForm } from '../kit';
import type { Plan } from '../../streetplan';

/**
 * The Straight Mile: five blocks and the tower, one behind the other on one line, block +Z down the avenue and away from him. Everything is
 * mirrored about x 0, by order. The numbers here are what the rest of the palace (game/capital/palace, render/capital/palace*) goes by.
 */
export const TOWER = {
  /** The two blades, on either side of the gap the line hangs in: each storey of them steps in from outside, never from inside. */
  GAP: 27, SET: [[0, 300, 80, 52], [300, 680, 71, 45], [680, 1120, 63, 39], [1120, 1580, 56, 33], [1580, 2080, 49, 28]] as readonly (readonly [number, number, number, number])[],
  /** The hall across the top: its floor, its roof, half its width and depth. */ FLOOR: 2084, ROOF: 2104, HX: 27, HZ: 25, ARM: 82,
  /** The house between the blades, its front wall, and the balcony on it. */ HOUSE: 46, FRONT: 44, BALCONY: { y: 15, z: 52, hx: 11 },
  /** Top of the steps. */ STEP: 1.8,
  /** The bob: its tip, its shoulder and its crown over the ground, and how wide it is. */ BOB: { tip: 74, belly: 128, crown: 168, r: 17 },
} as const;
/** Half the roadway, how far the colonnade stands off the middle, and how far the pools go. */
export const MILE = { ROAD: 30, COL: 46, BACK: 54, EDGE: 83, END: 83 } as const;
/** The ground here leans by a metre or two, which nobody may mention: each block of the Mile is a terrace, this far over the middle of its block, with steps at either end down to where the street is. */
export const DECK = { court: 2.1, mile: 1.4, ministry: 0.4, gallery: 0.8, nought: 1.2 } as const;
/** Where the steps begin, how deep one is and how high. */ export const FLIGHT = { from: 77, run: 0.46, rise: 0.3 } as const;
export const PALE: Rgb = [0.6, 0.56, 0.49], BONE: Rgb = [0.5, 0.465, 0.4], DARK: Rgb = [0.115, 0.112, 0.118], GOLD: Rgb = [0.5, 0.34, 0.11], RED: Rgb = [0.4, 0.02, 0.025], WARM: Rgb = [2.2, 1.45, 0.75], EMBER: Rgb = [1.5, 0.16, 0.1];
const S = Skin;
const both = (f: (q: 1 | -1) => void) => { f(1); f(-1); };

/** The Plumb Line. Two blades of stone two kilometres high with nothing between them, a hall laid across the top like a level, and a house at the foot. What hangs in the gap is drawn by whoever is there to see it move. */
export const throne: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), T = TOWER, G = T.GAP;
  // Steps all round, each low enough to walk up.
  p.hue = BONE; for (let i = 1; i < 4; i++) p.box(0, 0, 83 + i * 0.25, 83 + i * 0.25, -4, -i * 0.3 + 0.001, S.Stone); for (let i = 0; i < 6; i++) p.box(0, 0, 83 - i * 0.5, 83 - i * 0.5, i * 0.3, (i + 1) * 0.3, S.Stone);
  for (let i = 0; i < T.SET.length; i++) {
    const [b, t, out, hz] = T.SET[i]!, hx = (out - G) / 2;
    both((q) => {
      const x = q * (G + hx); p.hue = PALE; p.box(x, 0, hx, hz, i ? b : T.STEP, t, S.Stone);
      // Windows in tall slots, stone ribs proud of them.
      p.hue = undefined; const n = Math.max(2, 4 - (i >> 1)), w = hx / n; both((f) => { for (let k = 0; k < n; k++) p.box(x + (k - (n - 1) / 2) * w * 2, f * hz, w * 0.52, 0.5, b + (i ? 14 : 46), t - 16, S.Curtain); }); both((f) => p.box(q * out, f * hz * 0.5, 0.5, hz * 0.32, b + 20, t - 16, S.Curtain));
      p.hue = PALE; both((f) => p.box(x, f * (hz + 0.7), 1.1, 1.3, b + 8, t + 12, S.Stone, 0.8)); both((f) => p.box(q * (G + 1.5), f * (hz + 0.5), 1.5, 1.6, i ? b : T.STEP, t, S.Stone));
      // Each step back has an edge of light along it, and a parapet.
      p.hue = PALE; p.box(x, 0, hx + 1.1, hz + 1.1, t - 7, t - 1.2, S.Stone); p.hue = WARM; p.box(x, 0, hx + 1.25, hz + 1.25, t - 1.2, t - 0.5, S.Lamp); p.hue = DARK; p.box(x, 0, hx + 0.7, hz + 0.7, t - 0.5, t + 1, S.Stone);
      // Inside faces: black glass, with light always going up.
      p.hue = [0.9, 0.24, 0.1]; p.box(q * (G - 0.25), 0, 0.3, hz - 6, i ? b : T.HOUSE, t, S.Slab);
      p.hue = EMBER; both((f) => p.box(q * (out + 0.2), f * (hz + 0.2), 0.45, 0.45, b + 8, t - 7, S.Lamp));
    });
  }
  // The hall on top, which is a level, and dead level, and lit.
  const F = T.FLOOR, R = T.ROOF; p.hue = PALE; p.box(0, 0, T.ARM, T.HZ + 5, F - 10, F - 4, S.Stone); p.box(0, 0, T.ARM - 4, T.HZ + 2, F - 4, F - 1.2, S.Stone); p.hue = WARM; p.box(0, 0, T.ARM + 0.4, T.HZ + 5.4, F - 7.6, F - 6.8, S.Lamp);
  p.hue = DARK; p.box(0, 0, T.HX + 4, T.HZ + 4, F - 1.2, F, S.Stone);
  both((q) => { const x = (T.HX + T.ARM) / 2 + 2, hx = (T.ARM - T.HX) / 2 - 2; p.hue = undefined; p.box(q * x, 0, hx, T.HZ, F - 1.2, R + 0.5, S.Curtain); p.hue = PALE; for (let k = 0; k < 6; k++) both((f) => p.box(q * (T.HX + 6 + k * 9.6), f * (T.HZ + 0.6), 1, 1.2, F - 4, R + 2, S.Stone)); p.box(q * (T.ARM - 1), 0, 3, T.HZ + 3, F - 4, R + 9, S.Stone); p.hue = EMBER; p.box(q * (T.ARM - 1), 0, 3.3, T.HZ + 3.3, R + 6.4, R + 7, S.Lamp); });
  p.hue = PALE; p.box(0, 0, T.ARM, T.HZ + 4, R, R + 5, S.Stone); p.hue = WARM; p.box(0, 0, T.ARM - 6, T.HZ + 4.3, R + 1.6, R + 2.5, S.Lamp); p.hue = DARK; p.box(0, 0, 34, 20, R + 5, R + 9, S.Stone); p.hue = GOLD; p.box(0, 0, 14, 14, R + 9, R + 12, S.Metal); p.hue = undefined; p.mast(0, 0, 1.6, R + 12, R + 74);
  // His house: a stone box with a front like a temple that has been ironed.
  const H = T.HOUSE, Z = T.FRONT; p.hue = PALE; p.box(0, -4, G, Z - 6, T.STEP, H, S.Stone); p.box(0, -2, G - 1, Z - 1, H - 9, H, S.Stone); p.hue = DARK; p.box(0, 0, G - 2, Z - 2, H, H + 2, S.Stone);
  for (let i = 0; i < 6; i++) { p.hue = BONE; p.box((i - 2.5) * 9.6, Z - 3, 1.7, 1.7, T.STEP, H - 9, S.Stone, 0.86); } p.hue = WARM; p.box(0, Z - 0.9, G - 2, 0.3, H - 10.4, H - 9.6, S.Lamp);
  // The balcony. From here one cannot see the steps behind it, and that is asked about.
  const B = T.BALCONY; p.hue = BONE; p.box(0, (Z - 4 + B.z) / 2, B.hx, (B.z - Z + 4) / 2, B.y - 1.6, B.y, S.Stone); p.box(0, B.z - 1, B.hx - 2, 1, B.y - 3.4, B.y - 1.6, S.Stone); both((q) => p.box(q * (B.hx - 2), B.z - 2.5, 1.2, 1.2, T.STEP, B.y - 1.6, S.Stone)); p.hue = WARM; p.box(0, B.z + 0.05, B.hx - 1, 0.12, B.y - 1.2, B.y - 0.9, S.Lamp);
};

/** The terrace, and steps down to `a` at his end and `b` at the other, metres over the middle of the block. */
function terrace(p: Pen, y: number, a: number, b: number, hue = BONE) {
  const L = FLIGHT, X = MILE.EDGE; p.hue = hue; p.box(0, 0, X, L.from, -4, y, S.Stone);
  for (const [q, lo] of [[-1, a], [1, b]] as const) { const n = Math.min(15, Math.ceil((y - lo) / L.rise)); for (let i = 1; i <= n; i++) { const t = y - i * L.rise, z0 = L.from - 1, z1 = L.from + i * L.run; p.box(0, (q * (z0 + z1)) / 2, X, (z1 - z0) / 2, -4 - i * 0.01, t, S.Stone); } }
}
/** Everything put down in `f`, lifted on to the terrace. */
const on = (o: Block, y: number, f: () => void) => { const n = o.vols.length; f(); for (let i = n; i < o.vols.length; i++) { const v = o.vols[i]!; if (v.b > 0) v.b += y; v.t += y; } };

/** One side of the avenue: a hall `h` high with its back to the next street, columns in front of it, and a roof over whoever walks there. */
function range(p: Pen, z0: number, z1: number, h: number, pitch = 8.3) {
  const M = MILE, zm = (z0 + z1) / 2, hz = (z1 - z0) / 2, mid = (M.BACK + M.EDGE) / 2, hx = (M.EDGE - M.BACK) / 2, n = Math.round((hz * 2 - 3) / pitch), c = 15;
  both((q) => {
    p.hue = BONE; p.box(q * ((M.COL - 2.4 + M.EDGE) / 2), zm, (M.EDGE - M.COL + 2.4) / 2, hz, 0, 0.3, S.Stone); p.box(q * ((M.COL - 1.4 + M.EDGE) / 2), zm, (M.EDGE - M.COL + 1.4) / 2, hz - 0.5, 0.3, 0.6, S.Stone);
    p.hue = PALE; p.box(q * mid, zm, hx, hz, 0, h, S.Stone); p.hue = undefined; const k = Math.max(2, Math.round(hz / 9)); for (let i = 0; i < k; i++) p.box(q * (M.BACK - 0.1), z0 + ((i + 0.5) * hz * 2) / k, 0.35, 2.4, c + 6, h - 6, S.Curtain); for (let i = 0; i < k; i++) p.box(q * (M.EDGE + 0.1), z0 + ((i + 0.5) * hz * 2) / k, 0.35, 2.6, 7, h - 6, S.Curtain);
    p.hue = PALE; for (let i = 0; i <= n; i++) p.box(q * M.COL, z0 + 1.5 + (i * (hz * 2 - 3)) / n, 1.05, 1.05, 0.6, c, S.Stone, 0.88);
    p.box(q * ((M.COL - 1.5 + M.BACK) / 2), zm, (M.BACK - M.COL + 1.5) / 2, hz, c, c + 3.2, S.Stone); p.hue = WARM; p.box(q * (M.COL - 1.55), zm, 0.12, hz - 0.6, c + 0.5, c + 0.85, S.Lamp);
    p.hue = PALE; p.box(q * mid, zm, hx + 1, hz + 0.1, h - 3.2, h - 1, S.Stone); p.hue = DARK; p.box(q * mid, zm, hx, hz, h - 1, h + 0.8, S.Stone); p.hue = WARM; p.box(q * (M.BACK - 1.1), zm, 0.12, hz - 0.6, h - 4, h - 3.6, S.Lamp);
  });
}
/** A pool in the middle of the road, as straight as a ruler, and the lamps along it. */
function pool(p: Pen, z0: number, z1: number, hx = 7) {
  const zm = (z0 + z1) / 2, hz = (z1 - z0) / 2; p.hue = BONE; both((q) => { p.box(q * (hx + 0.6), zm, 0.6, hz + 1.2, 0, 0.55, S.Stone); p.box(0, zm + q * (hz + 0.6), hx, 0.6, 0, 0.55, S.Stone); }); p.hue = undefined; p.box(0, zm, hx, hz, 0, 0.38, S.Water);
}
function trees(p: Pen, z0: number, z1: number, x: number, step = 14) { const n = Math.max(1, Math.round((z1 - z0) / step)); both((q) => { for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) * (z1 - z0)) / n; p.hue = BONE; p.box(q * x, z, 1.5, 1.5, 0, 0.5, S.Stone); p.hue = undefined; p.box(q * x, z, 0.16, 0.16, 0.5, 2.6, S.Wood); p.box(q * x, z, 1.35, 1.35, 2.3, 7.2, S.Hedge); } }); }

/** The Court of Attention: the square he looks down at, with room for forty thousand and no seats. */
export const court: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), M = MILE; terrace(p, DECK.court, -2.3, 0.3); on(o, DECK.court, () => { range(p, -62, 62, 34);
  // Two pylons to walk in between, at the tower's end, and the boxes where the guard is mounted.
  both((q) => { p.hue = PALE; p.box(q * 38, -70, 6, 6, 0, 58, S.Stone, 0.82); p.hue = WARM; p.box(q * 38, -70, 5.3, 5.3, 58, 59, S.Lamp); p.hue = DARK; p.box(q * 38, -70, 5.1, 5.1, 59, 63, S.Stone, 0.5); p.hue = PALE; p.box(q * 38, 71, 5, 5, 0, 40, S.Stone, 0.84); p.hue = WARM; p.box(q * 38, 71, 4.4, 4.4, 40, 40.8, S.Lamp); });
  both((q) => { p.hue = DARK; p.box(q * 20, -74, 1, 1, 0, 2.7, S.Stone); p.hue = GOLD; p.box(q * 20, -74, 1.15, 1.15, 2.7, 2.95, S.Metal); }); }); void M;
};
/** The long water: pools, clipped trees, and his forebears, who sold curtains. */
export const mile: PlotForm = (o, rng) => { const p = new Pen(o, rng); terrace(p, DECK.mile, -2.6, 0.4); on(o, DECK.mile, () => { range(p, -76, 76, 44); pool(p, -72, -8); pool(p, 8, 72); trees(p, -74, 74, 32, 14.8); }); };

/** The Ministry of Angles: a right angle one drives through. Two towers and a lintel, and every corner in it has been checked. */
export const ministry: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), M = MILE; terrace(p, DECK.ministry, -0.8, -0.5); on(o, DECK.ministry, () => { range(p, 24, 76, 44); range(p, -76, -24, 44);
  both((q) => {
    p.hue = PALE; p.box(q * 59, 0, 24, 21, 0, 128, S.Stone); p.hue = undefined; for (const z of [-12, 0, 12]) { p.box(q * 34.8, z, 0.4, 3.2, 12, 84, S.Curtain); p.box(q * 83.2, z, 0.4, 3.2, 12, 120, S.Curtain); } for (const x of [44, 53, 62, 71]) both((f) => p.box(q * x, f * 21.2, 2.6, 0.4, 16, 118, S.Curtain));
    p.hue = PALE; for (const x of [48.5, 57.5, 66.5]) both((f) => p.box(q * x, f * 21.8, 1.2, 1, 0, 122, S.Stone)); p.hue = DARK; p.box(q * 59, 0, 24.6, 21.6, 128, 130, S.Stone);
    // The door is on the left hand, going towards him, and it is the height a door should be.
    p.hue = DARK; p.box(q * 34.4, 0, 0.9, 5, 0, 9, S.Stone); p.hue = WARM; p.box(q * 33.4, 0, 0.14, 2.6, 0.2, 6, S.Lamp);
  });
  p.hue = PALE; p.box(0, 0, 84, 19, 92, 124, S.Stone); p.hue = undefined; both((f) => { for (let i = 0; i < 9; i++) p.box((i - 4) * 7.4, f * 19.1, 2.5, 0.4, 97, 118, S.Curtain); }); p.hue = WARM; p.box(0, 0, 35, 19.4, 91.2, 92, S.Lamp);
  // On top, a set square as big as a ship, in gilt.
  p.hue = GOLD; p.box(-30, 0, 3, 3, 130, 190, S.Metal); p.box(8, 0, 41, 3, 130, 136, S.Metal); for (let i = 0; i < 11; i++) { const f = (i + 0.5) / 11; p.box(-27 + f * 74, 0, 3.6, 2, 184 - f * 50, 190.5 - f * 50, S.Metal); } }); void M;
};
/** The Long Gallery, where the faithful are remembered on both sides. */
export const gallery: PlotForm = (o, rng) => { const p = new Pen(o, rng); terrace(p, DECK.gallery, -0.1, -0.1); on(o, DECK.gallery, () => { range(p, -76, 76, 38); pool(p, -72, -8); pool(p, 8, 72); trees(p, -74, 74, 32, 14.8); }); };
/** Nought: where the Mile is measured from. */
export const nought: PlotForm = (o, rng) => {
  const p = new Pen(o, rng); terrace(p, DECK.nought, -0.2, -0.5); on(o, DECK.nought, () => { range(p, -76, 20, 30); p.hue = BONE; for (let i = 0; i < 4; i++) p.drum(0, 34, 15 - i, i * 0.3, (i + 1) * 0.3, S.Stone); p.hue = PALE; p.box(0, 34, 2.3, 2.3, 1.2, 62, S.Stone, 0.72); p.hue = GOLD; p.box(0, 34, 1.66, 1.66, 62, 66, S.Metal, 0.05);
  both((q) => { p.hue = PALE; p.box(q * 58, 48, 25, 14, 0, 9, S.Stone); p.hue = undefined; p.box(q * 58, 48, 24, 13, 9, 9.6, S.Green); p.hue = PALE; p.box(q * 38, 71, 4, 4, 0, 26, S.Stone, 0.86); p.hue = WARM; p.box(q * 38, 71, 3.5, 3.5, 26, 26.7, S.Lamp); }); });
};
/** Nothing stands about on the Mile that was not asked to. */
export const fit = (_p: Plan) => {};
export type { Block };
