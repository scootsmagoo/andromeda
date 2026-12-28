import { Matrix4 } from 'three';
import type { ArmId } from '../universe/smallarms';
import { AMBER, AURA, BRASS, Bench, COPPER, CREAM, GUNMETAL, HAZARD, ICE, INK, IVORY, LEAF, LIMEWOOD, M, type Made, MOSS, NAVY, NIGHT, PART, PEARL, PLANK, RAG, RUST, SILVER, TEAL, VIOLET, WALNUT, WAX, fair, guard, handle, hull, pt, studs } from './arm-bench';
import { type Rgb, beam, cbox, lathe, pipe, rod, v3 } from './craft-kit';

/** The noisier half of the catalogue. Same workshop, same centimetres, less restraint. */
type Loud = Exclude<ArmId, 'sidearm' | 'carbine' | 'scatter' | 'longrifle' | 'arc' | 'breacher'>;
const FLAME: Rgb = [1, 0.36, 0.06], FROST: Rgb = [0.55, 0.9, 1], SKY: Rgb = [0.13, 0.33, 0.42], TOMATO: Rgb = [0.5, 0.06, 0.03], MINT: Rgb = [0.3, 0.52, 0.42], ROSE: Rgb = [1, 0.35, 0.62], VOID: Rgb = [0.4, 0.2, 1], CHROME: Rgb = [0.62, 0.63, 0.66];
/** A curved pipe through points given as [forward, up, side]. */
const hose = (pts: readonly (readonly [number, number, number])[], r: number, col: Rgb) => pipe(pts.map(([f, y, x]) => v3(x, y, -f)), r, col);
const shift = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const ringOf = (n: number, r: number, y: number, each: (x: number, y: number, a: number, i: number) => void) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / 2; each(Math.cos(a) * r, y + Math.sin(a) * r, a, i); } };

export const MORE_ARMS: Record<Loud, () => Made> = {
  // Six barrels, a lawnmower's starter and a biscuit tin. Runs on argument.
  gatling() {
    const b = new Bench(), Y = 3.6;
    ringOf(6, 2.6, Y, (x, y) => {
      b.turn([[0.95, 9], [0.95, 54], [1.15, 54.2], [1.15, 57], [0.7, 57], [0.65, 55], [0, 55]], GUNMETAL, { mat: M.steel, part: PART.drum, n: 10, at: [0, y, x] });
    });
    for (const f of [18, 33, 49]) b.turn([[1.2, f], [4, f + 0.1], [4.15, f + 0.5], [4.15, f + 1.5], [4, f + 1.9], [1.2, f + 2]], f === 33 ? BRASS : SILVER, { mat: f === 33 ? M.brass : M.steel, part: PART.drum, n: 24, at: [0, Y] });
    b.turn([[0.6, 8], [0.6, 53]], INK, { mat: M.steel, part: PART.drum, n: 8, at: [0, Y] });
    b.turn([[2, -9.5], [5, -9], [5.4, -8], [5.4, 7], [5, 9.2], [4.4, 9.6], [2, 9.7]], (i) => (i > 3 ? HAZARD : RUST), { mat: M.rust, n: 26, at: [0, Y] });
    for (const f of [-5, -2.6, -0.2, 2.2]) b.turn([[5.4, f], [5.9, f + 0.2], [5.9, f + 0.9], [5.4, f + 1.1]], INK, { mat: M.steel, n: 26, at: [0, Y] });
    studs(b, 8.4, Y, 5.1, 9, 0.5, SILVER, M.steel);
    b.turn([[4.3, -9], [3.6, -10.4], [2.2, -11.2], [0, -11.4]], TEAL, { mat: M.rust, n: 24, at: [0, Y] });
    // Pull cord.
    b.put(hose([[-11.2, Y, 0], [-12.4, Y + 0.4, 1.4], [-11.6, Y - 1.6, 3]], 0.16, RAG), { mat: M.tape });
    b.put(rod(v3(1.6, 1.4, 11.6), v3(4.2, 1.4, 11.6), 0.55, PLANK, 10), { mat: M.wood });
    // The biscuit tin, and the belt out of it.
    b.box(7.4, 8.2, 10.6, TOMATO, { mat: M.rust, part: PART.mag, at: [2, -6.4, -6.6], c: 0.7 });
    b.box(7.8, 1.1, 11, CREAM, { mat: M.rust, part: PART.mag, at: [2, -2.1, -6.6], c: 0.35 });
    b.box(0.2, 2.6, 4.4, CREAM, { mat: M.paint, part: PART.mag, at: [2, -6.6, -10.4], c: 0.06 });
    for (let i = 0; i < 7; i++) { const t = i / 6; b.put(rod(v3(-6.4 + t * 1.8, -1.4 + t * 4.6, -(2.2 + 0.4 * t)), v3(-6.4 + t * 1.8, -1.4 + t * 4.6, -(6 + 0.4 * t)), 0.52, BRASS, 8), { mat: M.brass, part: PART.mag }); }
    // Carried like a watering can.
    b.put(hose([[14, Y + 4.4, 0], [14, Y + 9, 0], [12, Y + 10.6, 0], [2, Y + 10.6, 0], [0, Y + 9, 0], [0, Y + 5, 0]], 1, INK), { mat: M.grip });
    b.put(hose([[-9, Y + 3.4, 0], [-16, Y + 3, 0], [-21, Y + 1, 0], [-22, Y - 6, 0], [-16, Y - 7.6, 0], [-9, Y - 3.6, 0]], 0.95, RUST), { mat: M.rust });
    b.box(3.4, 11, 2.4, RAG, { mat: M.tape, at: [-22.2, Y - 2.4], c: 0.9 });
    b.put(handle(PLANK, 1.45, 2.3, 1, -9.4).at(0, 0.6, 0), { mat: M.tape });
    guard(b, 1.6, 7, -1.4, -5, SILVER, M.steel);
    b.both(() => cbox(0.24, 1.1, 1.1, 0.1, AMBER), { mat: M.light, part: PART.cell, glow: 1.6, at: [5.6, Y + 2.2, 4.9] });
    b.soup.apply(shift(0, 3.2, 0));
    return { bench: b, drum: v3(0, (Y + 3.2) / 100, 0), points: { muzzle: pt(58, Y + 3.2), fore: pt(8, Y + 12.4), palm: v3(0, -1, 0.05), fingers: v3(1, 0, -0.1), sight: pt(0, Y + 15.6), butt: pt(-23, 3), mag: pt(2, -4, -6.6), port: pt(4, 4, 5), scope: false } };
  },
  // Somebody's umbrella stand, a revolver's idea of a cake, and a welcome mat for a stock.
  lobber() {
    const b = new Bench(), Y = 6;
    b.turn([[3.3, 11], [3.4, 11.6], [3.4, 29], [3.9, 29.4], [3.9, 31.6], [3.3, 32], [2.7, 32], [2.6, 28], [0, 27.6]], (i) => (i < 3 ? TEAL : BRASS), { mat: M.rust, n: 24, at: [0, Y] });
    for (const f of [14, 18, 22]) b.turn([[3.4, f], [3.62, f + 0.1], [3.62, f + 0.8], [3.4, f + 0.9]], CREAM, { mat: M.paint, n: 24, at: [0, Y] });
    b.turn([[2, -2.4], [5.6, -2.2], [6, -1.6], [6, 9], [5.6, 9.8], [2, 10]], RUST, { mat: M.rust, n: 30, part: PART.drum, at: [0, Y - 2.6] });
    ringOf(6, 3.6, Y - 2.6, (x, y, a, i) => {
      b.turn([[1.62, 9.8], [1.62, 10.5], [1.3, 11.2], [0.6, 11.7], [0, 11.8]], ([TOMATO, HAZARD, MINT, TOMATO, HAZARD, MINT] as Rgb[])[i]!, { mat: M.paint, n: 14, part: PART.drum, at: [0, y, x] });
      b.put(cbox(1.5, 0.7, 7.4, 0.28, INK).at(Math.cos(a + 0.52) * 5.9, Y - 2.6 + Math.sin(a + 0.52) * 5.9, -3.6, 0, 0, a + 0.52 - Math.PI / 2), { mat: M.steel, part: PART.drum });
    });
    b.plate([[-5, 3], [-5.6, 9.4], [-3, 10.6], [12, 10.6], [13, 9.6], [12.4, 9], [-3.4, 9], [-3.4, 3]], 3.2, 0.45, TEAL, { mat: M.rust });
    b.plate([[-4.6, 5], [-9, 5.4], [-24, 3.6], [-25, 2.6], [-24.4, -5], [-22, -5.2], [-8, 1.6], [-4, 2.6]], 3, 0.6, WALNUT, { mat: M.wood });
    b.box(3.6, 9.4, 1.8, RAG, { mat: M.tape, at: [-25, -1], c: 0.6 });
    b.put(hull(fair([[13.4, 1.4, 1.5, 1.2], [15, 1, 2, 1.6], [21, 1, 2.1, 1.7], [26, 1.2, 1.9, 1.5], [27.6, 1.8, 1.3, 1]], 4), WALNUT, 20), { mat: M.wood });
    // A door knocker for a front sight, and a leaf sight with optimistic numbers.
    b.box(0.4, 2, 0.6, BRASS, { mat: M.brass, at: [30.4, Y + 4.6], c: 0.1 });
    b.box(0.26, 0.26, 0.12, AMBER, { mat: M.light, glow: 3, at: [30, Y + 5.4], c: 0.03 });
    b.both(() => cbox(0.35, 4.4, 0.5, 0.1, SILVER), { mat: M.steel, at: [6, Y + 6.2, 0.9] });
    for (const y of [5, 6.4, 7.8]) b.box(1.9, 0.2, 0.4, SILVER, { mat: M.steel, at: [6, Y + y - 0.6], c: 0.05 });
    b.both(() => cbox(0.2, 0.7, 5, 0.06, AMBER), { mat: M.light, part: PART.cell, glow: 1, at: [4.6, 9.8, 1.66] });
    b.put(handle(WALNUT, 1.5, 2.35, 3, -8), { mat: M.wood });
    guard(b, 1.4, 7, 0.6, -3, BRASS, M.brass);
    b.soup.apply(shift(0, 1.6, 0));
    return { bench: b, drum: v3(0, (Y - 1) / 100, 0), points: { muzzle: pt(32.4, Y + 1.6), fore: pt(20.6, 0.7), palm: v3(0.3, 0.95, 0), fingers: v3(0.78, -0.2, -0.6), sight: pt(0, Y + 7), butt: pt(-26, 0.6), mag: pt(3, -1), port: pt(3, 6, 6), scope: false } };
  },
  // Hearth & Sons, est. a while ago. Two tanks, a kettle spout and a pilot light that means it.
  flamer() {
    const b = new Bench(), Y = 5.4;
    b.turn([[1.5, 4], [1.6, 30], [2, 30.3], [2, 33], [1.5, 33.4], [1.9, 36], [3.1, 41], [3.2, 41.8], [2.7, 41.8], [1.4, 36], [0, 35]], (i) => (i < 3 ? BRASS : i < 6 ? INK : COPPER), { mat: M.brass, n: 22, at: [0, Y] });
    // Fins to keep it off the fingers.
    for (let i = 0; i < 8; i++) b.turn([[1.6, 17 + i * 1.5], [2.7, 17.1 + i * 1.5], [2.7, 17.5 + i * 1.5], [1.6, 17.6 + i * 1.5]], INK, { mat: M.steel, n: 22, at: [0, Y] });
    b.put(hose([[8, Y - 1.4, 1.2], [20, Y - 3, 1.8], [34, Y - 3, 1.2], [40.6, Y - 3.6, 0.2]], 0.34, COPPER), { mat: M.brass });
    b.turn([[0.75, 39], [0.8, 41.4], [0.5, 41.8], [0, 41.8]], BRASS, { mat: M.brass, n: 12, at: [0, Y - 3.8] });
    b.put(lathe([[0, 0], [0.55, -0.6], [0.4, -1.8], [0, -3]], 10, FLAME), { mat: M.light, glow: 3, at: [41.8, Y - 3.8] });
    // Tanks, cream enamel with a red band, like a good kitchen.
    for (const x of [-3.1, 3.1]) {
      b.turn([[0, -19.5], [1.8, -19], [2.8, -17], [2.8, 1], [1.8, 3], [0.7, 3.4], [0.7, 4.6], [0, 4.7]], (i) => (i < 3 ? CREAM : i < 5 ? TOMATO : BRASS), { mat: M.paint, part: PART.mag, n: 20, at: [0, Y + 1.4, x] });
      b.turn([[2.82, -10], [2.95, -9.9], [2.95, -7.1], [2.82, -7]], TOMATO, { mat: M.paint, part: PART.mag, n: 20, at: [0, Y + 1.4, x] });
      b.put(hose([[4.2, Y + 1.4, x], [6.4, Y + 1.4, x * 0.8], [7.6, Y + 0.4, 0]], 0.42, COPPER), { mat: M.brass });
    }
    b.both(() => cbox(0.2, 0.9, 9, 0.08, FLAME), { mat: M.light, part: PART.cell, glow: 1.4, at: [-7, Y + 1.4, 5.92] });
    b.box(4, 3.4, 12, INK, { mat: M.steel, at: [0.6, Y - 1.2], c: 0.6 });
    // Pressure gauge. The needle is painted on.
    b.put(lathe([[1.7, 0], [1.8, 0.5], [1.5, 0.9], [1.45, 0.6]], 18, BRASS), { mat: M.brass, at: [6.8, Y + 3.8], rx: 0.5 });
    b.put(lathe([[1.45, 0.55], [0, 0.6]], 18, IVORY), { mat: M.light, glow: 0.16, at: [6.8, Y + 3.8], rx: 0.5 });
    b.put(cbox(0.16, 1.1, 0.1, 0.02, WAX), { mat: M.paint, at: [6.5, Y + 4.1, 0.2], rx: 0.5, rz: -0.8 });
    b.put(hose([[-18, Y - 0.6, 0], [-22, Y - 1, 0], [-24, Y - 4, 0]], 0.9, INK), { mat: M.steel });
    b.plate([[-23, 5], [-25.4, 5.4], [-25.6, -4], [-23.6, -4.4]], 4, 0.6, WALNUT, { mat: M.wood });
    b.put(lathe([[0.6, 0], [1.3, -0.8], [1.5, -3.4], [1.2, -6], [1.5, -7.6], [0, -8.2]], 16, WALNUT, undefined, 0.4).at(0, 0, 0, -Math.PI / 2 - 0.1), { mat: M.wood, at: [15, Y - 1.4] });
    b.put(handle(WALNUT, 1.45, 2.3, 3.4, -7.8), { mat: M.wood });
    guard(b, 1.3, 6.8, 2.6, -1, BRASS, M.brass);
    return { bench: b, points: { muzzle: pt(42.4, Y), fore: pt(15.2, 0.8, -1.4), palm: v3(0.95, 0.1, 0.2), fingers: v3(0.25, -0.1, -0.95), sight: pt(0, Y + 7.4), butt: pt(-26, 0.6), mag: pt(-8, 5), port: pt(4, 8, 3), scope: false } };
  },
  // A fishmonger's freezer hose with ideas above its station.
  frost() {
    const b = new Bench(), Y = 5.6;
    b.put(hull(fair([[-22, 4.4, 1.6, 3], [-20, 4.6, 2.3, 3.7], [-10, 5.4, 2.9, 3.6], [2, 5.8, 3, 3.3], [12, 5.6, 2.4, 2.6], [18, 5.6, 1.7, 1.8]], 5), PEARL, 26), { mat: M.paint });
    b.put(hull(fair([[-19, 7.6, 1.2, 0.7], [-8, 9.2, 1.6, 0.9], [6, 9.2, 1.5, 0.9], [13, 7.8, 1, 0.5]], 5), SKY, 18), { mat: M.paint });
    // The cold itself, in a jar.
    b.turn([[0, -6.6], [2.2, -6.2], [2.9, -4.8], [2.9, 3.4], [2.2, 4.8], [0, 5.2]], FROST, { mat: M.crystal, glow: 0.8, part: PART.cell, n: 18, at: [-1, 0.2, -4.6] });
    for (const f of [-6.6, 3.2]) b.turn([[2.95, f], [3.25, f + 0.15], [3.25, f + 1.1], [2.95, f + 1.25]], CHROME, { mat: M.steel, part: PART.mag, n: 18, at: [-0.4, 0.2, -4.6] });
    b.put(hose([[4.6, 0.6, -4.4], [8, 1.4, -3.8], [11, 3.6, -2.2]], 0.5, CHROME), { mat: M.steel });
    b.turn([[1.5, 17], [1.5, 30], [1.8, 30.2], [1.8, 31.4], [1.2, 31.8], [0.9, 31], [0, 30]], CHROME, { mat: M.steel, n: 20, at: [0, Y] });
    // Three prongs with icicles that never quite fall off.
    ringOf(3, 2.4, Y, (x, y, a) => {
      b.put(beam([v3(x * 0.6, Y + (y - Y) * 0.6, -26), v3(x * 1.2, Y + (y - Y) * 1.2, -32), v3(x * 1.1, Y + (y - Y) * 1.1, -38), v3(x * 0.55, Y + (y - Y) * 0.55, -41)], [0, 1, 2, 3].map(() => v3(Math.cos(a), Math.sin(a), 0)), 1, 0.6, SKY), { mat: M.paint });
      for (const [f, l] of [[31, 2.4], [34, 1.8], [36.5, 1.3]] as const) b.put(lathe([[0.34, 0], [0.22, l * 0.5], [0, l]], 7, FROST).at(x * 1.15, Y + (y - Y) * 1.15 - 0.3, -f, Math.PI, 0, 0), { mat: M.crystal, glow: 0.5 });
    });
    b.put(lathe([[0, -1.4], [0.9, 0], [0, 1.4]], 6, ICE), { mat: M.light, glow: 2, part: PART.cell, at: [33, Y] });
    for (let i = 0; i < 6; i++) b.turn([[1.5, 18.4 + i * 1.7], [2.15, 18.6 + i * 1.7], [2.15, 19.1 + i * 1.7], [1.5, 19.3 + i * 1.7]], SKY, { mat: M.paint, n: 20, at: [0, Y] });
    // A small enamel fish.
    b.both((s) => lathe([[0, -1.7], [0.7, -0.9], [0.85, 0], [0.5, 1.1], [0.16, 1.7], [0.75, 2.5]], 10, COPPER).at(s * 0.1, 0, 0, 0, 0, 0), { mat: M.brass, at: [-9, 5.6, 2.75], rx: 0 });
    b.box(3.6, 9.6, 2, NAVY, { mat: M.grip, at: [-22, 3.4], c: 0.8 });
    b.put(hull(fair([[11, 2.2, 1.4, 1], [13, 1.8, 1.9, 1.5], [18, 2, 1.9, 1.5], [21, 2.8, 1.4, 1]], 4), NAVY, 18), { mat: M.grip });
    b.box(0.4, 1.4, 0.6, SKY, { mat: M.paint, at: [15, 9], c: 0.12 });
    b.both(() => cbox(0.4, 1.5, 0.5, 0.1, SKY), { mat: M.paint, at: [-7, 10.4, 0.7] });
    b.put(handle(NAVY, 1.4, 2.3, 4, -7.8), { mat: M.grip });
    guard(b, 1.3, 6.8, 3.2, -0.4, CHROME, M.steel);
    return { bench: b, points: { muzzle: pt(39, Y), fore: pt(16, 0.4), palm: v3(0.3, 0.95, 0), fingers: v3(0.78, -0.2, -0.6), sight: pt(0, 11.4), butt: pt(-23, 3), mag: pt(-1, -2, -4.6), port: pt(0, 6, 3), scope: false } };
  },
  // Two long antlers of silver birch and a great deal of patience between them.
  rail() {
    const b = new Bench(), Y = 6.6;
    b.both((s) => beam([v3(0, 0, -8), v3(s * 0.5, 0.2, -22), v3(s * 0.6, 0.1, -48), v3(s * 0.2, 0, -74), v3(s * 0.7, 0.5, -84)], [0, 1, 2, 3, 4].map(() => v3(0, 1, 0)), 1.1, 2.6, IVORY), { mat: M.paint, at: [0, Y, 1.7] });
    b.both((s) => beam([v3(0, 0, -10), v3(s * 0.4, 0, -40), v3(0, 0, -76)], [0, 1, 2].map(() => v3(0, 1, 0)), 0.3, 1.2, LEAF), { mat: M.crystal, glow: 1.4, part: PART.cell, at: [0, Y, 1] });
    for (let i = 0; i < 7; i++) {
      const f = 16 + i * 9.4;
      b.turn([[2.5, f], [3.4, f + 0.2], [3.4, f + 1.5], [2.5, f + 1.7]], i % 2 ? COPPER : GUNMETAL, { mat: M.brass, n: 8, at: [0, Y] });
      b.both(() => cbox(0.35, 0.7, 0.7, 0.1, LEAF), { mat: M.light, glow: 1.6, part: PART.cell, at: [f + 0.85, Y, 3.5] });
    }
    // Tines, where the antlers branch.
    for (const [f, l, up] of [[44, 5, 1], [58, 4.2, 1], [70, 3.4, -1]] as const) b.both((s) => beam([v3(0, 0, 0), v3(s * 0.8, up * l * 0.5, -l * 0.5), v3(s * 0.7, up * l, -l * 1.4)], [0, 1, 2].map(() => v3(1, 0, 0)), 0.7, 0.5, IVORY), { mat: M.paint, at: [f, Y + up * 1.2, 2.1] });
    b.put(hull(fair([[-30, 1, 1.6, 5], [-28, 1.4, 2, 5.3], [-19, 3.6, 1.8, 3.6], [-8, 5.6, 2.2, 2.9], [4, 6.2, 2.9, 3.4], [13, 6.4, 2.6, 2.9]], 5), LIMEWOOD, 24), { mat: M.wood });
    b.put(hull(fair([[10, 3, 1.5, 1], [14, 2.6, 2, 1.6], [24, 2.8, 2, 1.6], [30, 3.8, 1.4, 1]], 4), LIMEWOOD, 20), { mat: M.wood });
    b.put(lathe([[0, -3.4], [1.9, -2], [2.4, 0], [1.9, 2], [0, 3.4]], 6, LEAF), { mat: M.crystal, glow: 1.3, part: PART.mag, at: [-2, 0.4, 0] });
    b.both((s) => lathe([[2.1, 0], [2.4, 0.4], [1.9, 0.8], [1.8, 0.4]], 16, COPPER).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.brass, at: [4, 6.4, 2.7] });
    b.both((s) => lathe([[1.8, 0], [1.3, 0.5], [0, 0.7]], 16, LEAF).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.light, glow: 1.2, part: PART.cell, at: [4, 6.4, 2.7] });
    // Telescope, short and stout.
    b.turn([[1.7, -5], [2, -4.8], [2, -2], [1.6, -1], [1.6, 6], [2.5, 9], [2.55, 13], [2.2, 13.2], [2.1, 12.6], [0, 12.6]], (i) => (i === 1 || i === 6 ? COPPER : MOSS), { mat: M.steel, n: 24, at: [0, 14] });
    b.turn([[1.7, -5], [1.3, -4.85], [0, -4.7]], [0.05, 0.16, 0.08], { mat: M.crystal, n: 24, at: [0, 14] });
    b.turn([[2.1, 12.7], [1.4, 13], [0, 13.1]], [0.05, 0.16, 0.08], { mat: M.crystal, n: 24, at: [0, 14] });
    for (const f of [0, 5]) b.box(1.2, 4.2, 1.2, COPPER, { mat: M.brass, at: [f, 11.4], c: 0.3 });
    b.put(handle(LIMEWOOD, 1.45, 2.35, 4.4, -7.6, 0.4), { mat: M.wood });
    guard(b, -0.2, 5, 3.4, -0.6, COPPER, M.brass);
    return { bench: b, points: { muzzle: pt(84, Y), fore: pt(20, 1), palm: v3(0.3, 0.95, 0), fingers: v3(0.78, -0.2, -0.6), sight: pt(0, 14), butt: pt(-31, 0), mag: pt(-2, -2), port: pt(2, 9, 2), scope: true } };
  },
  // Six tubes, six opinions, one little screen that says 'typing'.
  swarm() {
    const b = new Bench(), Y = 9;
    b.box(11.4, 8.4, 25, PEARL, { at: [11, Y], c: 1.3 });
    b.box(12, 9, 3, NAVY, { at: [22.4, Y], c: 1.2 });
    b.box(12, 9, 2.4, NAVY, { at: [-0.8, Y], c: 1.2 });
    for (let i = 0; i < 6; i++) {
      const x = ((i % 3) - 1) * 3.5, y = Y + (i < 3 ? 1.95 : -1.95);
      b.turn([[1.65, 21], [1.65, 24.6], [1.35, 24.8], [1.3, 22.4], [0, 22.3]], INK, { mat: M.steel, n: 16, at: [0, y, x] });
      b.turn([[1.1, 22.2], [1.1, 22.8], [0.7, 23.8], [0, 24.3]], i % 2 ? TOMATO : HAZARD, { mat: M.paint, part: PART.mag, n: 12, at: [0, y, x] });
      b.both(() => cbox(0.2, 0.7, 1.7, 0.08, ICE), { mat: M.light, part: PART.cell, glow: 1.5, at: [6 + (i % 3) * 3.6, Y + (i < 3 ? 1.4 : -1.4), 5.72] });
      b.turn([[1.2, -2.4], [1.6, -2.2], [1.6, -1.6]], GUNMETAL, { mat: M.steel, n: 14, at: [0, y, x] });
    }
    b.box(3.4, 1, 25, NAVY, { at: [11, Y + 4.4], c: 0.3 });
    // The screen.
    b.plate([[-3, Y + 4], [-4.4, Y + 9.4], [-3, Y + 9.8], [-1.4, Y + 4]], 7.4, 0.4, INK, { mat: M.steel });
    b.box(6.2, 3.8, 0.2, ICE, { mat: M.light, glow: 0.35, at: [-4, Y + 7], rx: -0.25, c: 0.1 });
    for (const x of [-1.2, 0, 1.2]) b.box(0.6, 0.6, 0.24, PEARL, { mat: M.light, glow: 2.4, part: PART.cell, at: [-4.15, Y + 7, x], rx: -0.25, c: 0.12 });
    b.plate([[-3, 3.6], [-3.4, 5.6], [16, 5.6], [15, 3.4], [4, 2.8]], 3.6, 0.5, INK, { mat: M.steel });
    b.put(hull(fair([[-22, 5.6, 1.8, 5], [-20, 5.8, 2.2, 5.2], [-10, 7.6, 2, 3], [-1, Y, 2.4, 3.2]], 5), PEARL, 22), { mat: M.paint });
    b.box(4, 10.4, 1.8, INK, { mat: M.grip, at: [-22.4, 5.4], c: 0.7 });
    b.put(handle(INK, 1.4, 2.2, 1, -8, -0.1).at(0, 2.6, -14), { mat: M.grip });
    b.put(handle(INK, 1.45, 2.3, 4, -8), { mat: M.grip });
    guard(b, 1.3, 6.8, 3.2, -0.6, NAVY, M.paint);
    return { bench: b, points: { muzzle: pt(25, Y), fore: pt(14, -0.4, -1.5), palm: v3(0.95, 0.1, 0.2), fingers: v3(0.25, -0.1, -0.95), sight: pt(0, Y + 10.6), butt: pt(-23.4, 5), mag: pt(10, 4), port: pt(-2, 9, 5), scope: false } };
  },
  // A launcher's grip and a very sharp opinion. The disc sits on top and purrs.
  disc() {
    const b = new Bench(), Y = 7.4;
    b.put(hull(fair([[-7, 5, 1, 1.4], [-5, 5.2, 1.6, 1.8], [2, 5, 1.9, 1.7], [10, 5, 1.6, 1.4], [16, 5.2, 0.9, 0.8]], 5), NIGHT, 20), { mat: M.paint });
    // Lying flat, teeth out.
    b.turn([[0, -0.5], [2.4, -0.55], [6.2, -0.2], [6.5, 0], [6.2, 0.2], [2.4, 0.55], [0, 0.5]], CHROME, { mat: M.steel, part: PART.mag, n: 36, at: [6, Y + 1], rx: Math.PI / 2 });
    b.turn([[3.2, -0.62], [3.7, -0.62], [3.7, 0.62], [3.2, 0.62]], AURA, { mat: M.light, glow: 1.6, part: PART.mag, n: 30, at: [6, Y + 1], rx: Math.PI / 2 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.put(lathe([[0.7, 0], [0, 1.5]], 3, CHROME).at(Math.cos(a) * 6.3, Y + 1, -6 + Math.sin(a) * 6.3, Math.PI / 2, 0, a - Math.PI / 2 - 0.6), { mat: M.steel, part: PART.mag }); }
    b.turn([[0, 0.5], [1.1, 0.6], [1.2, 1.2], [0.7, 1.7], [0, 1.8]], VIOLET, { mat: M.crystal, glow: 1, part: PART.cell, n: 14, at: [6, Y + 1], rx: -Math.PI / 2 });
    // Tuning-fork cradle.
    b.both((s) => beam([v3(0, 0, 0), v3(s * 3, 0.6, -2), v3(s * 7, 1.6, -5), v3(s * 7.4, 1.8, -10), v3(s * 5, 1.6, -15)], [0, 1, 2, 3, 4].map(() => v3(0, 1, 0)), 0.7, 1.1, SILVER), { mat: M.steel, at: [-1, Y - 1.4, 0.6] });
    b.both(() => cbox(0.3, 0.5, 5, 0.1, AURA), { mat: M.light, glow: 1.2, part: PART.cell, at: [8, Y + 0.3, 7.9] });
    b.put(handle(NIGHT, 1.4, 2.3, 4, -7.8), { mat: M.grip });
    guard(b, 1.3, 6.8, 3.4, -0.2, SILVER, M.steel);
    return { bench: b, points: { muzzle: pt(17, Y + 1), fore: pt(-0.4, -2.6, -2.6), palm: v3(0.85, 0.05, -0.5), fingers: v3(0.5, -0.16, -0.86), sight: pt(0, Y + 4), butt: pt(-7, 5), mag: pt(6, Y), port: pt(6, Y, 6), scope: false } };
  },
  // A very small, very heavy evening, kept in a birdcage.
  well() {
    const b = new Bench(), Y = 6.4, F = 24;
    b.put(hull(fair([[-22, 3, 1.4, 3.8], [-20, 3.4, 2, 4.2], [-8, 5.4, 2.3, 3], [4, 6, 2.7, 3], [13, 6.2, 2.1, 2.3]], 5), NIGHT, 24), { mat: M.paint });
    b.put(lathe([[0, -3.2], [2.2, -2.4], [3.2, 0], [2.2, 2.4], [0, 3.2]], 20, [0.004, 0.003, 0.01]), { mat: M.crystal, part: PART.mag, at: [F, Y] });
    b.turn([[3.5, -0.2], [4.6, 0], [3.5, 0.2]], VOID, { mat: M.light, glow: 2, part: PART.cell, n: 30, at: [F, Y], rx: 0.5 });
    b.turn([[4.7, -0.14], [5.3, 0], [4.7, 0.14]], ROSE, { mat: M.light, glow: 1, part: PART.cell, n: 30, at: [F, Y], rx: 0.5 });
    ringOf(6, 1, 0, (x, y) => b.put(pipe([v3(x * 1.6, Y + y * 1.6, -13), v3(x * 5.4, Y + y * 5.4, -18), v3(x * 6.4, Y + y * 6.4, -F), v3(x * 5.4, Y + y * 5.4, -30), v3(x * 2.6, Y + y * 2.6, -35)], 0.42, SILVER), { mat: M.steel }));
    b.turn([[2.4, 34.4], [3.1, 34.6], [3.1, 36], [2.6, 36.4], [2.1, 36], [2.1, 34.6]], BRASS, { mat: M.brass, n: 24, at: [0, Y] });
    b.turn([[6.2, 23.5], [6.7, 23.6], [6.7, 24.4], [6.2, 24.5]], SILVER, { mat: M.steel, n: 30, at: [0, Y] });
    b.turn([[1.6, 12], [2.2, 12.2], [2.2, 14], [1.6, 14.4]], BRASS, { mat: M.brass, n: 20, at: [0, Y] });
    for (const s of [1, -1]) b.put(pipe(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return v3(s * (1.6 + 0.95 * Math.sin(Math.PI * t) ** 0.6), 5 + 1.3 * Math.sin(t * 6.3), -(-18 + t * 29)); }), 0.15, SILVER), { mat: M.steel });
    b.both(() => cbox(0.24, 0.8, 0.8, 0.1, VOID), { mat: M.light, glow: 2, part: PART.cell, at: [2, 6.4, 2.7] });
    b.put(lathe([[0.7, 0], [1.2, -0.8], [1.4, -3.4], [1.2, -5.6], [1.5, -7.2], [0, -8]], 16, NIGHT, undefined, 0.4).at(0, 0, 0, -Math.PI / 2 - 0.15), { mat: M.grip, at: [11, 4] });
    b.box(3.4, 9, 1.8, INK, { mat: M.grip, at: [-22.2, 2.8], c: 0.7 });
    b.put(hose([[8, 8.6, 0], [8, 12.6, 0], [6, 13.4, 0], [0, 13, 0], [-3, 8.4, 0]], 0.5, SILVER), { mat: M.steel });
    b.put(handle(NIGHT, 1.4, 2.3, 4, -7.8), { mat: M.grip });
    guard(b, 1.3, 6.6, 3.2, -0.5, SILVER, M.steel);
    return { bench: b, points: { muzzle: pt(36.6, Y), fore: pt(11.4, -0.4, -1.4), palm: v3(0.95, 0.1, 0.2), fingers: v3(0.25, -0.1, -0.95), sight: pt(0, 14.6), butt: pt(-23, 2.4), mag: pt(F, Y), port: pt(0, 6, 3), scope: false } };
  },
  // Post office crowd equipment: a horn, a bellows, and a sign asking people to stand behind the line.
  shove() {
    const b = new Bench(), Y = 6;
    b.turn([[1.8, 8], [2, 15], [3, 20], [5, 25.4], [7.6, 29.4], [8.2, 30.2], [8.2, 30.9], [7.4, 30.8], [4.6, 26], [2.4, 20], [0, 18]], (i) => (i < 5 ? BRASS : i < 7 ? CREAM : COPPER), { mat: M.brass, n: 32, at: [0, Y] });
    for (const r of [3.4, 5.4]) b.turn([[r, 27], [r + 0.4, 27.2], [r + 0.4, 27.6], [r, 27.8]], AMBER, { mat: M.light, glow: 0.9, part: PART.cell, n: 28, at: [0, Y] });
    ringOf(3, 1, 0, (x, y) => b.put(rod(v3(x * 2, Y + y * 2, -20), v3(x * 6.6, Y + y * 6.6, -28.4), 0.24, SILVER, 6), { mat: M.steel }));
    // Bellows, which is the part that moves.
    for (let i = 0; i < 6; i++) b.turn([[2.6, -6 + i * 1.9], [3.9, -5.2 + i * 1.9], [2.6, -4.3 + i * 1.9]], i % 2 ? WAX : WALNUT, { mat: M.grip, part: PART.slide, n: 20, at: [0, Y] });
    b.turn([[2, 5.4], [3.8, 5.6], [3.9, 7.8], [2.4, 8.4]], BRASS, { mat: M.brass, n: 24, at: [0, Y] });
    b.turn([[0, -9], [3.4, -8.8], [3.9, -8], [3.9, -6.4], [2.6, -6]], CREAM, { mat: M.paint, n: 24, at: [0, Y] });
    b.plate([[-8, 7.4], [-20, 5.6], [-22, 4.6], [-21.6, -4], [-20, -4.4], [-8, 3.4]], 2.9, 0.6, WALNUT, { mat: M.wood });
    b.box(3.4, 9.4, 1.4, BRASS, { mat: M.brass, at: [-21.9, 0.4], c: 0.5 });
    b.plate([[-6, 2.6], [-6, 1.2], [14, 1.2], [15, 2.6]], 2.6, 0.4, BRASS, { mat: M.brass });
    b.put(hull(fair([[7, 1, 1.3, 1], [9, 0.4, 1.9, 1.6], [14, 0.4, 1.9, 1.6], [17, 1.2, 1.3, 1]], 4), WALNUT, 18), { mat: M.wood });
    // STAND BEHIND THE LINE.
    b.box(6.4, 2.6, 0.4, CREAM, { at: [1, Y + 5.6], c: 0.2 });
    b.box(5.4, 0.3, 0.5, WAX, { at: [0.95, Y + 5.2], c: 0.05 });
    for (const x of [-1.8, 0, 1.8]) b.box(1.2, 0.5, 0.5, INK, { at: [0.95, Y + 6.1, x], c: 0.05 });
    b.box(0.5, 1.6, 0.5, BRASS, { mat: M.brass, at: [1, Y + 4.2], c: 0.1 });
    b.put(handle(WALNUT, 1.45, 2.3, 3, -7.8), { mat: M.wood });
    guard(b, 1.3, 6.8, 1.6, -1.8, BRASS, M.brass);
    return { bench: b, travel: -0.05, points: { muzzle: pt(31, Y), fore: pt(11.6, -1.2), palm: v3(0.3, 0.95, 0), fingers: v3(0.78, -0.2, -0.6), sight: pt(0, Y + 8.2), butt: pt(-22.6, 0.6), mag: pt(-1, 4), port: pt(0, 6, 4), scope: false } };
  },
  // Four floors in one hand. The arrows light up. It plays the one song.
  lift() {
    const b = new Bench(), Y = 6;
    b.plate([[-5, 3.6], [-5.4, 8.6], [-3.6, 9.8], [9, 9.8], [11, 8.4], [11, 3.8], [6, 2.8]], 3.6, 0.7, MINT);
    b.both(() => cbox(0.2, 3.4, 9.4, 0.4, CREAM), { at: [2.6, 6.6, 1.82] });
    // Speaker cloth and a row of floor lamps.
    for (let i = 0; i < 5; i++) b.both(() => cbox(0.24, 0.28, 4, 0.05, WALNUT), { mat: M.wood, at: [0.4, 5.4 + i * 0.6, 1.9] });
    for (let i = 0; i < 4; i++) b.both(() => cbox(0.26, 0.6, 0.6, 0.1, ROSE), { mat: M.light, glow: 1.6, part: PART.cell, at: [6.2, 5.2 + i * 0.95, 1.9] });
    b.both((s) => lathe([[0.85, 0], [0, 1.3]], 3, ROSE).at(s * 0.1, 0, 0, 0, 0, 0), { mat: M.light, glow: 1.2, part: PART.cell, at: [4, 7, 1.95], rx: Math.PI / 2 });
    b.turn([[1.9, 10.8], [2.1, 11], [2.1, 12.4], [1.7, 13], [2.4, 16.5], [2.5, 17], [2.1, 17], [1.4, 13], [0, 12.6]], (i) => (i < 3 ? BRASS : CREAM), { mat: M.brass, n: 24, at: [0, Y] });
    b.put(lathe([[0, -1.5], [1.2, -0.8], [1.5, 0], [1.2, 0.8], [0, 1.5]], 16, ROSE), { mat: M.crystal, glow: 1.6, part: PART.cell, at: [15.4, Y] });
    b.put(hose([[8, 9.8, 0], [8.4, 11.6, 0], [6.6, 12.6, 0], [-1, 12.4, 0], [-3, 9.8, 0]], 0.34, BRASS), { mat: M.brass });
    b.turn([[0, -0.4], [1.5, -0.3], [1.5, 0.3], [0, 0.4]], CREAM, { mat: M.paint, n: 20, part: PART.drum, at: [3, 10.6], rx: Math.PI / 2 });
    b.box(2.7, 0.8, 4.8, BRASS, { mat: M.brass, part: PART.mag, at: [-1.9, -8], rx: -0.12, c: 0.25 });
    b.put(handle(CREAM, 1.42, 2.3, 4, -7.6), { mat: M.paint });
    guard(b, 1.3, 7, 3.2, -0.4, BRASS, M.brass);
    return { bench: b, drum: v3(0, 0.106, -0.03), points: { muzzle: pt(17.4, Y), fore: pt(-0.4, -2.6, -2.6), palm: v3(0.85, 0.05, -0.5), fingers: v3(0.5, -0.16, -0.86), sight: pt(0, 13.2), butt: pt(-5.4, 6), mag: pt(-2, -8), port: pt(0, 9, 1.4), scope: false } };
  },
};
