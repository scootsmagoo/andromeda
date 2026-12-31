import { hash32, Rng } from '../../../core/rng';
import { hex, type Rgb } from '../../../core/math';
import { CM, Kit } from './kit3';
import { PAGE, TEAR, tearAt } from './pen';

/** Where everything is. Centimetres: x along the table, y up from the floor, z towards whoever sits down to write. The wall with the window is at -180. */
export const AT = {
  table: { x: 110, z0: -35, z1: 75, y: 75 }, board: { x: -54, z: 30, y: 76 }, letter: { x: 9, z: 44, y: 75.08, r: 0.06 }, pen: { x: 27, z: 47, r: 1.35 }, mug: { x: 41, z: 12 }, plate: { x: 71, z: 49 }, jar: { x: 93, z: 15 }, honey: { x: 83, z: 32 }, sugar: { x: 58, z: -13 },
  spoon: { x: 10, z: -14 }, salt: { x: -1.5, z: -14 }, wool: { x: -92, z: -20 }, flowers: { x: -22, z: -22 }, tomcup: { x: -62, z: -16 }, chairI: { x: -24, z: 101 }, chairT: { x: -62, z: -60 },
  counter: { y: 90, z0: -180, z1: -116, x1: 132 }, sink: { x0: -20, x1: 36, z0: -165, z1: -127, y: 72 }, tap: { x: 8, z: -171, mouth: -149, top: 107 }, handle: { x: 25, y: 101.5, z: -171 }, cooker: { x: -112, w: 56 }, kettle: { x: -114, z: -147 }, spout: { x: -93, y: 109, z: -147 }, shelf: { x0: -205, x1: -70, y: 140, z1: -158 },
  bin: { x: -172, z: -139 }, radio: { x: -50, z: -152 }, matches: { x: -68, z: -127, r: 0.35 }, reel: { x: 50, z: -120.5 }, books: { x: 62 }, toaster: { x: 116, z: -150 }, fridge: { x: 171, y: 150, z: -147, z1: -114 }, biscuits: { x: 171, z: -119.5 }, bowl: { x: 171, z: -98 },
  sill: { y: 106, z: -182 }, candle: { x: 50, z: -181 }, door: { x: -8, z: -181 }, exit: { z0: 42, z1: 122, h: 205 }, clock: { x: 108, y: 190 }, basket: { x: -176, z: 140, r: 24 }, lamp: { x: 0, z: 20, top: 172 },
} as const;
export type LineId = 'bunting' | 'shelf' | 'fridge' | 'thread' | 'towel' | 'plug';
/** Strings to go up and down, top end first, and what each is tied to at either end. */
export const LINES: Record<LineId, { a: readonly [number, number, number]; b: readonly [number, number, number]; sag: number; top: string; foot: string }> = {
  bunting: { a: [-34, 121, -176], b: [-31, 76.5, -31], sag: 7, top: 'the window', foot: 'the table' },
  shelf: { a: [-78, 144.5, -161], b: [-103, 76.5, -29], sag: 5, top: 'the shelf', foot: 'the table' },
  fridge: { a: [146, 155, -118], b: [104, 76.5, -29], sag: 6, top: 'the fridge', foot: 'the table' },
  thread: { a: [-111, 76, 48], b: [-113, 0.5, 48], sag: 0, top: 'the table', foot: 'the floor' },
  towel: { a: [68, 91, -114.6], b: [68, 0.5, -113], sag: 0, top: 'the counter', foot: 'the floor' },
  plug: { a: [27, 91, -167], b: [23, 72.5, -148], sag: 1, top: 'the draining board', foot: 'the bottom of the sink' },
};
/** Where feet go at either end of each. */
export const LANDS: Record<LineId, readonly [readonly [number, number, number], readonly [number, number, number]]> = { bunting: [[-24, 106.1, -178], [-31, 75.1, -23]], shelf: [[-80, 140.1, -165], [-101, 75.1, -11]], fridge: [[146, 150.1, -127], [101, 75.1, -23]], thread: [[-105, 75.1, 48], [-117, 0.1, 52]], towel: [[68, 90.1, -121], [66, 0.1, -104]], plug: [[33, 90.1, -173], [22, 72.8, -140]] };
export const alongLine = (id: LineId, t: number, o: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }) => { const { a, b, sag } = LINES[id]; o.x = a[0] + (b[0] - a[0]) * t; o.y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t); o.z = a[2] + (b[2] - a[2]) * t; return o; };

const C = { pine: hex('#c98d4e'), pine2: hex('#b4763b'), dark: hex('#6d4223'), cream: hex('#e9ddbf'), duck: hex('#7fa39a'), sage: hex('#8aa38c'), tile: hex('#dfe0cd'), white: hex('#e4e0d2'), brick: hex('#9c4f36'), plaster: hex('#cfc4ae'), steel: hex('#c9cccd'), brass: hex('#d2a24c'), copper: hex('#c8703f'), red: hex('#b23a2a'), blue: hex('#2f5f86'), green: hex('#3f6b4a'), black: hex('#171512'), toast: hex('#c98a45'), crust: hex('#7a431d'), honey: hex('#e08a12'), wool: hex('#b5403c'), wicker: hex('#a9783f') } satisfies Record<string, Rgb>;
export const PAL = C;
const ROWS = 7.5, HALF = 11;

/** A wall that has been pulled out of a house: plaster gone back from the edge, bricks past it, and holes where the window and the door are. Stands on y 0 looking down +z, `L` long. */
function torn(k: Kit, L: number, H: number, thick: number, edge: (v: number) => number, holes: readonly (readonly [number, number, number, number])[], face: (v: number) => void, seed: number, rev = false, brick = C.brick) {
  const hole = (u: number, v: number) => holes.some(([a, b, c, d]) => u > a && u < c && v > b && v < d), jag = (j: number, s: number) => ((hash32(seed, j, s) % 1000) / 1000 - 0.5), nu = Math.ceil(L / HALF);
  for (let j = 0; j * ROWS < H; j++) {
    const v0 = j * ROWS, v1 = Math.min(H, v0 + ROWS), vm = (v0 + v1) / 2, end = Math.min(L, edge(vm) + jag(j, 1) * 16), skin = edge(vm) >= L ? L : Math.min(L, end - 9 - 10 * Math.abs(jag(j >> 1, 2)));
    // Cut each course where a hole or the end of the wall is.
    const cuts = [0, ...holes.flatMap(([a, b, c, d]) => (vm > b && vm < d ? [a, c] : []))], runs = (e: number) => { const s = [...cuts, e].filter((x) => x <= e).sort((a, b) => a - b), o: [number, number][] = []; for (let i = 0; i + 1 < s.length; i++) if (s[i + 1]! - s[i]! > 0.01 && !hole((s[i]! + s[i + 1]!) / 2, vm)) o.push([s[i]!, s[i + 1]!]); return o; };
    face(vm); const R = ([a, b]: readonly [number, number]) => (rev ? [L - b, L - a] : [a, b]) as readonly [number, number]; for (const [a, b] of runs(skin).map(R)) k.quad([a, v0, 0], [b, v0, 0], [b, v1, 0], [a, v1, 0]);
    k.mat('tile', brick, 2); for (const [a, b] of runs(Math.min(L, end - HALF * 1.2)).map(R)) k.quad([b, v0, -thick], [a, v0, -thick], [a, v1, -thick], [b, v1, -thick]);
    if (end < L || edge(vm) < L) for (let i = Math.max(0, Math.floor((skin - 14) / HALF)); i < nu; i++) { const u = (i + (j % 2) * 0.5) * HALF * 2; if (u + 5 > end + jag(i * 31 + j, 3) * 6 || hole(u + 5, vm)) continue; if (u + 21 < skin - 2) continue; const w = 0.75 + 0.5 * (jag(i, j) + 0.5), q = jag(i * 7 + j, 5) * 1.6; k.mat('tile', [brick[0] * w, brick[1] * w, brick[2] * w], 2).box(rev ? L - u - 10.5 : u + 10.5, v0 + 0.3, -thick / 2 - 0.8 + q, 21, 6.7, thick - 1.4, 0.5); }
  }
}
/** One chair at the origin, its back towards -z. */
function sitter(k: Kit, pr: number) {
  for (const x of [-18, 18]) for (const z of [-17, 17]) { k.mat('wood', C.dark, pr).grain(1); k.at(x, 0, z, () => { k.lathe([[0, 0], [1.5, 0], [1.9, 9], [1.5, 13.4], [2.4, 14.5], [1.5, 15.6], [2.4, 32], [1.8, 43.5]], 14); k.round(0, 0, 0, 2.2, 43); }); }
  k.grain(0); for (const z of [-17, 17]) { k.tube([[-17, 14.5, z], [17, 14.5, z]], 1.1, 10); k.hard(0, 13.4, z, 34, 2.2, 2.2); } k.grain(2); for (const x of [-18, 18]) k.tube([[x, 19, -17], [x, 19, 17]], 1, 10); k.grain(0);
  k.mat('wood', C.pine2, pr + 0.2); k.box(0, 43, 0, 44, 2.6, 42, 1.2); k.hard(0, 43, 0, 44, 2.6, 42, { tag: 'seat' });
  k.mat('wood', C.dark, pr + 0.4).grain(1); for (const x of [-19, 19]) k.tube([[x, 45, -18], [x, 70, -21], [x * 1.02, 95, -26]], 1.6, 10, true, 4); for (const x of [-11, -4, 4, 11]) k.tube([[x, 45, -18], [x, 68, -20.6], [x, 88, -24.6]], 0.8, 8, true, 3); k.grain(0); k.at(0, 87, -24.8, () => k.box(0, 0, 0, 42, 8, 2.2, 1), 0, -0.18); k.hard(0, 45, -21.5, 42, 50, 6);
}
/** Cloth hung over something: a grid that sags. */
const drape = (k: Kit, w: number, h: number, f: (u: number, v: number) => readonly [number, number, number], nu = 16, nv = 16) => k.sheet(nu, nv, (i, j) => f((i / nu - 0.5) * w, (j / nv) * h));
const cup = (k: Kit, r: number, h: number, t = 0.35) => { k.lathe([[0, 0], [r * 0.72, 0], [r * 0.8, 0.3], [r * 0.95, 1], [r, 2.2], [r, h - 0.2], [r - t * 0.4, h], [r - t, h - 0.2], [r - t, 1.6], [r - t - 0.6, 0.9], [0, 0.8]], 40); k.tube([[r - 0.1, h * 0.8, 0], [r + 2.1, h * 0.82, 0], [r + 2.9, h * 0.52, 0], [r + 1.7, h * 0.24, 0], [r - 0.1, h * 0.26, 0]], 0.55, 10, false, 6); };
const cupSolid = (k: Kit, r: number, h: number) => { k.round(0, 0, 0, r, h, { hole: r - 0.5 }); k.round(0, 0, 0, r - 0.4, 0.9); k.hard(r + 1.6, h * 0.2, 0, 3.4, h * 0.65, 1.3); };

/** Bits of the page. 0 is what stayed on the table: the top of it and the foot of it, and a strip down the margin that holds the two together. Lies flat, its middle at the origin, its top towards -z. */
export function pageBit(k: Kit, n: number, curl = 0) {
  const { w, h } = PAGE, top = (x: number) => (n === 0 ? 0 : tearAt(n - 1, x)), foot = (x: number) => (n === 0 ? tearAt(0, x) : tearAt(n, x)), lay = (a: (x: number) => number, b: (x: number) => number, x0: number, x1: number, y0 = 0) => {
    const nu = 42, nv = 10, mid = n === 0 ? h / 2 : (TEAR[n - 1]! + TEAR[n]!) / 2;
    k.print('letter').sheet(nu, nv, (i, j) => { const x = x0 + ((x1 - x0) * i) / nu, d = b(x) + (a(x) - b(x)) * (j / nv), u = (x / w - 0.5) * 2, e = (d - mid) / 4; return [x - w / 2, y0 + 0.05 * Math.sin(x * 0.6 + d * 0.4) + curl * (u * u * 1.6 + e * e * 0.4) + 0.06, d - mid] as const; }, undefined, (i, j) => { const x = x0 + ((x1 - x0) * i) / nu, d = b(x) + (a(x) - b(x)) * (j / nv); return [x / w, 1 - d / h]; });
  };
  if (n) { lay(top, foot, n === 0 ? 0 : 1.25 + 0.1 * n, w); return; }
  lay(() => 0, foot, 0, w); lay((x) => tearAt(4, x), () => h, 0, w); lay((x) => tearAt(0, x) - 0.1, (x) => tearAt(4, x) + 0.1, 0, 1.2);
}

export interface Extras { outside?: boolean }
/** Everything that stays where it is. In slices. */
export function* kitchen(k: Kit, o: Extras = {}): Generator<void, void> {
  const r = new Rng(0x71c4e2), Q = AT.counter, S = AT.sink;
  // ---- The room itself
  const upper = () => k.mat('wall', C.sage, 0.35), lower = () => k.mat('tile', C.tile, 0);
  k.at(-210, 0, -180, () => torn(k, 420, 250, 14, (v) => (v < 170 ? 420 : 420 - (v - 170) * 1.5), [[155, 105, 285, 202.5]], (v) => (v > 88 && v < 136 ? lower() : upper()), 11));
  yield;
  k.at(-210, 0, 180, () => torn(k, 360, 250, 14, (v) => 338 + 9 * Math.sin(v * 0.05) + 5 * Math.sin(v * 0.17), [[180 + AT.exit.z0, 0, 180 + AT.exit.z1, 202.5]], (v) => (v < 90 ? k.mat('paint', C.duck, 0.3) : upper()), 12, true), Math.PI / 2);
  yield;
  k.at(210, 0, -180, () => torn(k, 360, 250, 14, (v) => 205 - v * 0.42 + 26 * Math.sin(v * 0.045) + 12 * Math.sin(v * 0.13 + 1), [], (v) => (v < 90 ? k.mat('paint', C.duck, 0.3) : upper()), 13), -Math.PI / 2);
  yield;
  // Plinth and rail along the walls.
  k.mat('paint', C.cream, 0.2); k.box(-208.6, 0, -60, 2.6, 12, 200, 0.8); k.box(-208.6, 0, 151, 2.6, 12, 54, 0.8); k.box(208.6, 0, -40, 2.6, 12, 130, 0.8); k.box(-208.8, 88, -60, 2.2, 5, 200, 0.8); k.box(-208.8, 88, 151, 2.2, 5, 54, 0.8); k.box(208.8, 88, -45, 2.2, 5, 120, 0.8);
  // The floor: squares on boards on joists, all broken off at the front.
  const front = (x: number) => 172 + 9 * Math.sin(x * 0.05) + 6 * Math.sin(x * 0.17 + 1);
  for (let i = 0; i < 28; i++) { const x0 = -210 + i * 15, e = Math.round((front(x0 + 7) + 180 - 4 - r.range(0, 12)) / 15) * 15 - 180; k.mat('tile', [0.55, 0.46, 0.33], 1); k.quad([x0, 0, e], [x0 + 15, 0, e], [x0 + 15, 0, -180], [x0, 0, -180]); k.quad([x0, -0.6, e], [x0 + 15, -0.6, e], [x0 + 15, 0, e], [x0, 0, e]); const g = front(x0 + 7) + r.range(-3, 11); k.mat('wood', C.dark, r.next()).grain(2).box(x0 + 7.5, -3.4, (g - 194) / 2, 14.6, 2.7, g + 194, 0.3); }
  for (let i = 0; i < 9; i++) k.mat('wood', C.pine2, r.next()).grain(0).box(r.range(-6, 6), -19, -170 + i * 41, 424 + r.range(-20, 30), 15, 6, 0.6);
  k.grain(0); yield;
  // The ceiling: plaster under laths under joists.
  for (let i = 0; i < 28; i++) { const x0 = -210 + i * 15, e = 66 + 26 * Math.sin(i * 0.5) + r.range(-14, 14) - (i > 21 ? (i - 21) * 24 : 0); k.mat('wall', C.plaster, 0.2); k.quad([x0, 250, -180], [x0 + 15, 250, -180], [x0 + 15, 250, e], [x0, 250, e]); for (let j = 0; j < 5; j++) k.mat('wood', C.pine2, r.next()).grain(2).box(x0 + 1.5 + j * 3, 250.4, (e - 180) / 2 + r.range(2, 16), 2.2, 0.8, e + 180, 0); }
  for (let i = 0; i < 11; i++) { const e = 90 + r.range(-20, 48) - (i > 8 ? 60 : 0); k.mat('wood', C.dark, r.next()).grain(2).box(-200 + i * 40, 251.6, (e - 190) / 2, 6, 15, e + 190, 0.5); }
  k.mat('wood', C.pine2, 0.4).grain(0); k.at(-10, 267, -60, () => k.box(0, 0, 0, 400, 2.4, 22, 0.4), 0.04); k.grain(0);
  const s = k.solids; if (s) {
    const B = (x: number, y: number, z: number, w: number, h: number, l: number, tag?: string) => k.hard(x, y, z, w, h, l, { tag });
    B(0, -20, -6, 420, 20, 348, 'floor'); B(0, 250, -60, 420, 20, 240); B(-132.5, 0, -187, 155, 250, 14); B(142.5, 0, -187, 135, 250, 14); B(10, 0, -187, 130, 105, 14); B(10, 203, -187, 130, 47, 14); B(-217, 0, -69, 14, 250, 222); B(-217, 0, 140, 14, 250, 36); B(-217, 205, 82, 14, 45, 80); B(217, 0, -80, 14, 250, 200); B(217, 0, 10, 14, 110, 40);
  }
  // ---- Window: frame, bars, sill, a rail and two curtains that move
  k.mat('paint', C.white, 0.4); k.box(-57, 104, -187, 5, 100, 17, 0.8); k.box(77, 104, -187, 5, 100, 17, 0.8); k.box(10, 201, -187, 139, 5, 17, 0.8); k.box(10, 160, -190, 130, 3, 4, 0.6); k.box(10, 106, -190, 3, 95, 4, 0.6); k.box(10, 103, -183, 146, 3, 27, 1); k.hard(10, 103, -183, 146, 3, 27, { tag: 'sill' });
  for (const x of [-57, 77]) k.hard(x, 104, -187, 5, 100, 17); k.hard(10, 160, -190, 130, 3, 4); k.hard(10, 106, -190, 3, 95, 4);
  k.mat('metal', C.brass, 0.3); k.tube([[-84, 209, -171], [104, 209, -171]], 1.1, 10); k.ball(-85, 209, -171, 2.2); k.ball(105, 209, -171, 2.2);
  for (const [x0, w] of [[-80, 26], [74, 26]] as const) { k.mat('cloth', hex('#c96f4a'), 1).sheet(56, 26, (i, j) => { const u = i / 56, y = 97 + (j / 26) * 112, g = 0.72 + 0.28 * Math.abs(y - 135) / 75; return [x0 + 13 + (u - 0.5) * w * g, y, -170 + Math.sin(u * 40) * 2.1 * g] as const; }); }
  yield;
  // ---- The way out of the room, and nothing much behind it
  const X = AT.exit; k.mat('paint', C.white, 0.4); k.box(-212, 0, X.z0 - 3, 17, X.h + 5, 6, 0.8); k.box(-212, 0, X.z1 + 3, 17, X.h + 5, 6, 0.8); k.box(-212, X.h, (X.z0 + X.z1) / 2, 17, 6, X.z1 - X.z0 + 12, 0.8);
  // ---- Under the window: cupboards, a worktop with a sink let into it, and the cooker
  const top = (x0: number, x1: number, z0: number, z1: number) => { for (let z = z0, n = 0; z < z1 - 0.1; n++) { const w = Math.min(16, z1 - z); k.mat('wood', C.pine, r.next()).box((x0 + x1) / 2, 86, z + w / 2, x1 - x0, 4, w - 0.12, 0.35); z += w; } k.hard((x0 + x1) / 2, 86, (z0 + z1) / 2, x1 - x0, 4, z1 - z0, { tag: 'counter' }); };
  top(-210, AT.cooker.x - 28, Q.z0, Q.z1); top(AT.cooker.x + 28, S.x0, Q.z0, Q.z1); top(S.x1, Q.x1, Q.z0, Q.z1); top(S.x0, S.x1, S.z1, Q.z1); top(S.x0, S.x1, Q.z0, S.z0);
  k.mat('paint', C.black, 0.9); k.box(-175, 0, -149, 70, 8, 54); k.box(24, 0, -149, 216, 8, 54); k.mat('paint', C.duck, 0.3); k.box(-175, 8, -149, 70, 78, 58); k.box(24, 8, -122.6, 216, 78, 5.4); k.box(24, 8, -170, 216, 50, 20);
  k.hard(-175, 0, -149, 70, 86, 58); k.hard(24, 0, -149, 216, 72, 58); k.hard(-52, 72, -149, 64, 14, 58); k.hard(84, 72, -149, 96, 14, 58);
  for (const [x, w] of [[-193, 32], [-158, 32], [-66, 34], [-30, 34], [8, 36], [46, 36], [84, 36], [118, 26]] as const) { k.mat('paint', C.duck, 0.3); k.box(x, 12, -119.2, w, 52, 2.2, 0.9); k.mat('paint', [C.duck[0] * 0.8, C.duck[1] * 0.8, C.duck[2] * 0.8], 0.3); k.box(x, 17, -118.2, w - 9, 42, 1.4, 0.6); k.mat('paint', C.duck, 0.3); k.box(x, 67, -119.2, w, 16, 2.2, 0.9); k.mat('metal', C.brass, 0.4); k.ball(x + w / 2 - 4, 40, -116, 1.6); k.ball(x, 75, -116, 1.6); }
  yield;
  // The sink: a white one, chipped, with a bit of water left in it.
  k.mat('glaze', C.white, 0.2); const bx = (S.x0 + S.x1) / 2, bz = (S.z0 + S.z1) / 2, bw = S.x1 - S.x0, bl = S.z1 - S.z0;
  k.sheet(40, 40, (i, j) => { const u = (i / 40) * 2 - 1, v = 1 - (j / 40) * 2, e = Math.max(Math.abs(u), Math.abs(v)), d = e < 0.8 ? 0 : (e - 0.8) / 0.2, q = d < 1 ? 1 - Math.sqrt(1 - d * d) : 1, y = S.y + (90.7 - S.y) * Math.min(1, q * 0.5 + d * d * 0.5) + (e < 0.8 ? e * 0.6 : 0.5); return [bx + (u * bw) / 2, y, bz + (v * bl) / 2] as const; });
  for (const [x, z, w, l] of [[bx, S.z0 - 0.6, bw + 5, 2.6], [bx, S.z1 + 0.6, bw + 5, 2.6], [S.x0 - 0.6, bz, 2.6, bl], [S.x1 + 0.6, bz, 2.6, bl]] as const) k.box(x, 89.4, z, w, 1.3, l, 0.6);
  k.hard(bx, 70, bz, bw, 2.6, bl, { tag: 'sink' }); for (const [x, z, w, l] of [[bx, S.z0 + 1, bw, 2], [bx, S.z1 - 1, bw, 2], [S.x0 + 1, bz, 2, bl], [S.x1 - 1, bz, 2, bl]] as const) k.hard(x, 70, z, w, 20.4, l); k.hard(bx, 66, bz, bw + 4, 4, bl + 4);
  k.mat('metal', C.steel, 0.2); k.at(bx, S.y + 0.3, bz, () => k.lathe([[0, 0], [2, 0.05], [2.8, 0.4], [3.3, 0.1]].reverse() as [number, number][], 24));
  k.mat('metal', C.brass, 0.5); k.tube([[27, 91, -167], [27.5, 88, -162], [26, 80, -158], [24, 74, -152], [21, 73, -147]], 0.28, 6, true, 5); k.mat('paint', C.black, 0.2); k.at(20, 72.8, -146, () => k.lathe([[0, 0], [2, 0], [2.3, 0.6], [2, 1.2], [0.6, 1.3], [0.5, 2], [0, 2.1]], 20)); k.round(20, 72.5, -146, 2.2, 1.3);
  // Taps.
  const tp = AT.tap; k.mat('metal', C.steel, 0.15); k.at(tp.x, 90, tp.z, () => k.lathe([[0, 0], [4.2, 0], [4, 1.2], [2.2, 2.2], [1.9, 6], [2.3, 7], [1.7, 8.5]], 24)); k.tube([[tp.x, 97, tp.z], [tp.x, 114, tp.z], [tp.x, 120, tp.z + 5], [tp.x, 120.5, tp.z + 13], [tp.x, 117, tp.z + 20], [tp.x, tp.top, tp.mouth]], 1.65, 16, true, 7); k.at(tp.x, tp.top - 1, tp.mouth, () => k.lathe([[1.3, 0], [2.1, 0.2], [2.1, 2.2], [1.7, 2.8]], 18)); k.round(tp.x, 90, tp.z, 2.4, 30);
  for (const x of [AT.handle.x, tp.x - 17]) { k.at(x, 90, tp.z, () => { k.lathe([[0, 0], [3.4, 0], [3.2, 1], [1.8, 2], [1.6, 7.6]], 20); }); k.round(x, 90, tp.z, 2, 8); }
  k.at(tp.x - 17, 98, tp.z, () => handle(k), 0.3); k.round(tp.x - 17, 98, tp.z, 5.2, 3, { tag: 'handle' });
  yield;
  // Cooker, with one ring lit.
  const cx = AT.cooker.x; k.mat('paint', C.cream, 0.2); k.box(cx, 6, -148, 55, 81, 60, 1.6); k.hard(cx, 0, -148, 56, 88, 62); k.box(cx, 86.5, -148, 56, 3, 64, 1); k.hard(cx, 86.5, -148, 56, 3.4, 64, { tag: 'counter' }); k.mat('paint', C.black, 0.4); k.box(cx, 0, -146, 52, 6, 54); k.mat('paint', C.white, 0.2); k.box(cx, 14, -117.4, 48, 50, 2, 1.4); k.mat('metal', C.steel, 0.3); k.tube([[cx - 20, 60, -115.6], [cx - 20, 61, -113], [cx + 20, 61, -113], [cx + 20, 60, -115.6]], 0.9, 10, true, 3);
  for (let i = 0; i < 5; i++) k.at(cx - 20 + i * 10, 77, -116.6, () => { k.mat('paint', C.black, 0.3); k.lathe([[2.4, 0], [2.2, 2], [0, 2.1]], 18); k.box(0, 2, 0, 0.8, 1, 4.2, 0.3); }, i * 0.4 + 0.2, Math.PI / 2);
  for (const [x, z] of [[-14, -147], [14, -147], [-14, -168], [14, -168]] as const) { if (z < -160 && x > 0) continue; k.at(cx + x + (x < 0 ? 12 : 0) - (x < 0 && z > -160 ? 0 : 0), 89.6, z, () => { k.mat('paint', C.black, 0.5); k.lathe([[5, 0], [5, 0.8], [2.6, 1.2], [2.4, 2], [0, 2]], 24); for (let a = 0; a < 4; a++) k.at(0, 0, 0, () => k.box(5.4, 2.1, 0, 7, 0.7, 0.8, 0.2), a * 1.571 + 0.78); k.lathe([[8.6, 1.9], [8.9, 2.3], [8.6, 2.7], [8.3, 2.3], [8.6, 1.9]], 28); }); }
  // Kettle.
  const kt = AT.kettle; k.at(kt.x, 92.5, kt.z, () => { k.mat('metal', C.copper, 0.25); k.lathe([[0, 0], [9.5, 0], [10.4, 0.8], [10.8, 4], [10, 9], [7.4, 13], [4.6, 14.4], [4.4, 14.8], [0, 15]], 40); k.lathe([[4.4, 14.8], [4.2, 15.6], [1, 16.6], [0.7, 17.4], [1.4, 18.4], [1.2, 19.4], [0, 19.8]], 24); k.tube([[8.6, 4.5, 0], [13.6, 6.6, 0], [15.6, 11, 0], [20.4, 15.2, 0]], (t) => 2.6 - 1.5 * t, 14, true, 6); k.mat('wood', C.black, 0.2); k.tube([[-6.6, 13, 0], [-8, 20, 0], [-3, 25, 0], [4, 25, 0], [8, 20, 0], [6.6, 13, 0]], 0.95, 10, true, 6); k.round(0, 0, 0, 10.8, 9); k.round(0, 9, 0, 7.6, 6); k.hard(14, 5, 0, 9, 5, 3); });
  yield;
  // ---- The shelf
  const H = AT.shelf; k.mat('wood', C.pine2, 0.7); k.box((H.x0 + H.x1) / 2, H.y - 2.4, -169, H.x1 - H.x0, 2.4, 22, 0.6); k.hard((H.x0 + H.x1) / 2, H.y - 2.4, -169, H.x1 - H.x0, 2.4, 22, { tag: 'shelf' }); k.mat('metal', C.black, 0.4); for (const x of [-190, -138, -86]) k.tube([[x, 137, -160], [x, 130, -166], [x, 122, -179]], 0.8, 8, true, 5);
  (['TEA', 'FLOUR', 'SUGAR', 'RICE'] as const).forEach((_, i) => { const x = -96 - i * 19.5, q = [16, 21, 18, 15][i]!, rr = [6.6, 8, 7.4, 6.6][i]!; k.at(x, H.y, -170 + (i % 2) * 1.5, () => { k.print('tins', 0.8); k.lathe([[rr, 0.4], [rr, q]], 40, 0.4, 6.683, [0, 0.75 - i * 0.25, 1, 1 - i * 0.25]); k.mat('metal', C.steel, 0.3); k.lathe([[0, 0], [rr + 0.1, 0], [rr + 0.15, 0.5]], 40); k.lathe([[rr + 0.1, q - 0.2], [rr + 0.35, q], [rr + 0.35, q + 2.2], [rr - 0.4, q + 2.7], [0, q + 2.8]], 40); k.ball(0, q + 3.6, 0, 1); k.round(0, 0, 0, rr + 0.3, q + 2.8); }); });
  k.at(-196, H.y, -171, () => { k.mat('glaze', hex('#4a7a86'), 0.2); k.lathe([[0, 0], [4.6, 0], [6.2, 3], [6.6, 8], [4.8, 13], [4.2, 15], [5, 16], [4.4, 16.2], [3.6, 15], [3.6, 13]], 30); k.round(0, 0, 0, 6.4, 16); });
  for (const [i, x] of [-196, -184, -172].entries()) k.at(x, 126.4, -163, () => { k.mat('glaze', [C.cream, C.blue, hex('#c7743f')][i]!, 0.2); cup(k, 3.8, 8.4); }, 0.5 + i * 0.3, 0, -1.2);
  yield;
  // ---- Bread bin, with a street behind it. See folk.ts for the street
  const B = AT.bin; k.at(B.x, 90, B.z, () => { k.mat('paint', C.cream, 0.4); k.box(0, 0, -1, 40, 13, 22, 1.4); k.mat('paint', C.green, 0.4); k.box(0, 3, 10.4, 34, 7, 0.8, 0.3); k.mat('metal', C.brass, 0.3); k.tube([[-5, 14, 11], [-5, 14, 13], [5, 14, 13], [5, 14, 11]], 0.6, 8, true, 3); k.hard(0, 0, 0, 40, 21, 23, { tag: 'bin' }); });
  k.at(B.x, 101, B.z - 1, () => { k.mat('paint', C.cream, 0.4); k.sheet(20, 18, (i, j) => { const a = Math.PI - (j / 18) * Math.PI, x = -20 + 2 * i; return [x, Math.sin(a) * 10.5, -Math.cos(a) * 11] as const; }); for (const x of [-19.9, 19.9]) for (let j = 0; j < 14; j++) { const a = (j / 14) * Math.PI, b = ((j + 1) / 14) * Math.PI, p = [x, 0, 0] as const, q = [x, Math.sin(a) * 10.5, Math.cos(a) * 11] as const, u = [x, Math.sin(b) * 10.5, Math.cos(b) * 11] as const; if (x > 0) k.quad(p, u, q, p); else k.quad(p, q, u, p); } });
  // Radio.
  k.at(AT.radio.x, 90, AT.radio.z, () => { k.mat('wood', hex('#8a4a24'), 0.5); k.box(0, 0.8, 0, 26, 15, 10, 2.4); k.mat('paint', C.black, 0.4); for (const x of [-10, 10]) k.box(x, 0, 0, 2.4, 1, 7, 0.3); k.mat('cloth', hex('#b39a63'), 0); k.box(-5, 3.4, 4.7, 13, 10.4, 0.7, 0.3); k.print('dial'); k.quad([2.6, 9, 5.12], [12, 9, 5.12], [12, 12.4, 5.12], [2.6, 12.4, 5.12]); k.mat('paint', C.cream, 0.2); for (const x of [4.6, 10]) k.at(x, 5.6, 4.9, () => k.lathe([[1.7, 0], [1.6, 1.2], [0, 1.4]], 20), 0, Math.PI / 2); k.mat('metal', C.steel, 0.2); k.tube([[11, 15.6, -3], [24, 40, -8]], 0.22, 6); k.hard(0, 0, 0, 26, 15.8, 10, { tag: 'radio' }); }, 0.18);
  // Matchbox, half open.
  k.at(AT.matches.x, 90, AT.matches.z, () => { k.print('box'); k.quad([-2.7, 1.62, 1.8], [2.7, 1.62, 1.8], [2.7, 1.62, -1.8], [-2.7, 1.62, -1.8]); k.mat('paper', hex('#6b3a26')); k.box(0, 0, 0, 5.4, 1.6, 3.6); k.mat('paper', hex('#d8c79c')); k.box(3, 0.12, 0, 3.4, 0.2, 3.3); k.box(4.7, 0.12, 0, 0.12, 1.2, 3.3); for (const z of [-1.6, 1.6]) k.box(3.6, 0.12, z, 2.2, 1.2, 0.12); k.mat('wood', C.pine, 0.3); for (let i = 0; i < 9; i++) k.box(3.2, 0.34 + (i % 2) * 0.24, -1.3 + i * 0.32, 2.6, 0.22, 0.22); k.mat('paint', C.red, 0.9); for (let i = 0; i < 9; i++) k.ball(4.35, 0.45 + (i % 2) * 0.24, -1.3 + i * 0.32, 0.2, 10); k.hard(0, 0, 0, 5.4, 1.62, 3.6, { tag: 'matchbox' }); k.hard(3.8, 0, 0, 2, 1, 3.6); }, AT.matches.r);
  yield;
  // Cook books: a stair for anybody who is short of one.
  for (let i = 0; i < 8; i++) { const w = 32 - i * 3.4, x = 62 + w / 2, y = 90 + i * 1.95, col = [C.red, C.blue, C.cream, C.green, hex('#c98a2c'), hex('#5a3a52'), C.duck, hex('#8a2f22')][i]!; k.mat('cloth', col, 0); k.box(x, y, -162, w, 0.22, 17 - (i % 3), 0.08); k.box(x, y + 1.72, -162, w, 0.22, 17 - (i % 3), 0.08); k.box(x - w / 2 + 0.2, y, -162, 0.4, 1.94, 17 - (i % 3), 0.15); k.mat('paper', hex('#d9ccaa')); k.box(x + 0.1, y + 0.2, -162, w - 0.7, 1.54, 16.2 - (i % 3), 0); k.hard(x, y, -162, w, 1.95, 17 - (i % 3), { tag: 'books' }); }
  // A ruler leant up them, which somebody finds easier.
  { const a = Math.atan2(15.9, 27.6), n = 31.8; k.at(97.8, 90.05, -157.6, () => { k.mat('wood', hex('#dcb878'), 0.3); k.box(-n / 2, -0.1, 0, n, 0.32, 3, 0.08); k.mat('paint', C.black, 0.9); for (let i = 0; i < 61; i++) k.box(-1 - i * 0.5, 0.215, 1.45 - (i % 10 ? i % 2 ? 0.2 : 0.3 : 0.45), 0.05, 0.02, i % 10 ? i % 2 ? 0.4 : 0.6 : 0.9, 0); }, 0, 0, -a); const t = k.hard(84, 90, -157.6, 27.8, 16, 3, { tag: 'ruler', thin: true }); if (t) t.top = (x) => (90.25 + Math.max(0, Math.min(15.9, (97.8 - x / CM) * 0.576))) * CM; }
  // Toaster. Two slots, and somebody has left it switched on at the wall.
  k.at(AT.toaster.x, 90, AT.toaster.z, () => {
    k.mat('metal', C.steel, 0.05); for (const [z, l] of [[-6.6, 4.4], [0, 2.8], [6.6, 4.4]] as const) k.box(0, 1.2, z, 26, 16.8, l, 1.1); k.box(-12, 1.2, 0, 2.6, 16.8, 13, 1.1); k.box(12, 1.2, 0, 2.6, 16.8, 13, 1.1); k.mat('paint', C.black, 0.4); k.box(0, 0, 0, 27, 1.6, 18, 0.6); k.box(-13.4, 5, 0, 1, 9, 2, 0.3);
    k.mat('glow', [1, 0.22, 0.04], 1.6); for (const z of [-4.2, -1.6, 1.6, 4.2]) for (let i = 0; i < 6; i++) k.tube([[-10, 3 + i * 1.5, z], [10, 3 + i * 1.5, z]], 0.12, 5);
    k.hard(0, 0, 0, 26, 9.6, 17, { tag: 'slot' }); for (const [z, l] of [[-6.6, 4.4], [0, 2.8], [6.6, 4.4]] as const) k.hard(0, 9.6, z, 26, 8.4, l, { tag: 'toaster' }); k.hard(-12, 9.6, 0, 2.6, 8.4, 13, { tag: 'toaster' }); k.hard(12, 9.6, 0, 2.6, 8.4, 13, { tag: 'toaster' });
  });
  // ---- Fridge, with things stuck to it
  const F = AT.fridge; k.mat('paint', C.white, 0.2); k.box(F.x, 4, F.z, 66, 146, 63, 5); k.mat('paint', C.white, 0.3); k.box(F.x, 104, F.z1 - 1.2, 63, 43, 3, 1.4); k.box(F.x, 8, F.z1 - 1.2, 63, 94, 3, 1.4); k.hard(F.x, 0, F.z, 66, 150, 66, { tag: 'fridge' }); k.mat('metal', C.steel, 0.1); k.box(F.x - 27, 112, F.z1 + 1.8, 2, 16, 2.6, 0.8); k.box(F.x - 27, 74, F.z1 + 1.8, 2, 18, 2.6, 0.8);
  k.at(F.x + 6, 128, F.z1 + 0.5, () => { k.print('card'); k.quad([-7, -4.4, 0], [7, -4.4, 0], [7, 4.4, 0], [-7, 4.4, 0]); k.mat('paint', C.red, 0.2); k.ball(0, 4, 0.3, 0.9, 12, 1); }, 0, 0, 0.07); k.at(F.x + 14, 88, F.z1 + 0.5, () => { k.mat('paper', hex('#e6dcc0')); k.quad([-6, -8, 0], [6, -8, 0], [6, 8, 0], [-6, 8, 0]); k.mat('wax', hex('#d08a2a'), 0.8); k.at(-1, -1, 0.05, () => { k.box(0, -4, 0, 4, 5, 0.1); k.ball(0, 3, 0, 1.6, 12, 1); }); k.mat('paint', C.blue, 0.2); k.ball(0, 7.4, 0.3, 0.8, 12); }, 0, 0, -0.06);
  k.at(196, 150, -165, () => { k.mat('glaze', hex('#37503f'), 0.2); k.lathe([[0, 0], [6, 0], [9, 6], [9.4, 14], [6, 22], [4, 26], [5, 28], [4.4, 28], [3.4, 26]], 30); k.round(0, 0, 0, 9, 27); }); k.at(150, 150, -160, () => { k.mat('cloth', C.wicker, 0); k.lathe([[0, 0], [8, 0], [12, 6], [12.6, 8], [12, 8], [8, 1]], 26); k.mat('wax', C.red, 0.7); k.ball(-3, 6, 1, 4, 18, 0.93); k.mat('wax', hex('#7d9a35'), 0.7); k.ball(4, 6, -3, 3.8, 18, 0.95); k.ball(3, 6, 5, 3.7, 18, 0.95); k.round(0, 0, 0, 12, 7); });
  yield;
  // Clock face, calendar, a picture.
  k.at(AT.clock.x, AT.clock.y, -179.6, () => { k.mat('wood', C.dark, 0.5); k.at(0, 0, 0, () => k.lathe([[17, 0], [17.4, 2.6], [16, 4], [14.6, 3.4], [14.2, 1.6]], 48), 0, Math.PI / 2); k.print('clock', 0.5); k.quad([-14.6, -14.6, 1.7], [14.6, -14.6, 1.7], [14.6, 14.6, 1.7], [-14.6, 14.6, 1.7]); });
  k.at(103, 146, -179.6, () => { k.print('calendar'); k.quad([-9, -12, 0.2], [9, -12, 0.6], [9, 12, 0.2], [-9, 12, 0.2]); }, 0, 0, 0.02);
  k.at(209.4, 152, -70, () => { k.mat('wood', C.dark, 0.1); for (const y of [-14, 14]) k.box(0, y - 1.2, 0.6, 42, 2.4, 2, 0.5); k.grain(1); for (const x of [-20, 20]) k.box(x, -14, 0.6, 2.4, 28, 2, 0.5); k.grain(0); k.print('card', 0.4); k.quad([-19, -13, 0.4], [19, -13, 0.4], [19, 13, 0.4], [-19, 13, 0.4]); }, -Math.PI / 2, 0, 0.02);
  yield;
  // ---- On the sill
  k.at(-40, AT.sill.y, -182, () => { k.mat('bread', hex('#b5623c'), 0); k.lathe([[0, 0], [5, 0], [6.6, 9], [7.4, 9], [7.4, 11.4], [6.4, 11.4], [6.2, 9.6], [0, 9.8]], 30); k.round(0, 0, 0, 7.2, 10); const g = new Rng(77); for (let i = 0; i < 26; i++) { const a = g.range(0, 6.28), h = g.range(9, 25), d = g.range(2, 8.5), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7; k.mat('leaf', hex('#4d7a3a')); k.tube([[x * 0.2, 9, z * 0.2], [x * 0.6, 9 + h * 0.6, z * 0.6], [x, 9 + h, z]], 0.22, 5, false, 3); k.at(x, 9 + h, z, () => k.sheet(8, 2, (q, w) => { const b = (q / 8) * 5.6 + 0.35, s0 = (w / 2) * (2.4 + 0.3 * Math.sin(q * 6)); return [Math.cos(b) * s0, 0.25 * s0 - 0.12 * s0 * s0, -Math.sin(b) * s0] as const; }), a, g.range(-0.5, 0.5), g.range(-0.5, 0.5)); if (i % 4 === 0) { k.mat('leaf', hex('#d8402f')); for (let p = 0; p < 7; p++) k.ball(x + g.range(-1.4, 1.4), 12 + h + g.range(0, 2.4), z + g.range(-1.4, 1.4), 0.75, 8, 0.7); } } });
  k.at(AT.candle.x, AT.sill.y, AT.candle.z, () => { k.mat('metal', C.brass, 0.4); k.lathe([[0, 0], [5.4, 0], [6.2, 0.7], [6, 0.9], [5.2, 0.45], [1.8, 0.5], [1.7, 2.6], [1.3, 2.6], [1.2, 1]], 36); k.tube([[5.6, 0.5, 0], [8, 1.6, 0], [7.6, 3, 0], [5.8, 1.4, 0]], 0.3, 8, true, 5); k.mat('wax', hex('#efe3c4'), 0); k.lathe([[1.3, 0.6], [1.28, 4.2], [1.1, 4.8], [0.7, 4.6], [0, 4.4]], 22); for (const a of [0.4, 1.9, 4]) k.tube([[Math.cos(a) * 1.2, 4.6, Math.sin(a) * 1.2], [Math.cos(a) * 1.42, 3.8 - a * 0.2, Math.sin(a) * 1.42], [Math.cos(a) * 1.34, 2.6 - a * 0.25, Math.sin(a) * 1.34]], 0.24, 8, true, 4); k.mat('paper', C.black); k.tube([[0, 4.3, 0], [0.05, 5.1, 0], [0.18, 5.6, 0]], 0.09, 6, true, 3); k.round(0, 0, 0, 6, 0.75, { tag: 'holder' }); k.round(0, 0, 0, 1.7, 4.6); });
  k.at(AT.door.x, AT.sill.y, AT.door.z, () => { k.mat('glaze', C.white, 0.7); k.lathe([[0, 0], [3.6, 0], [3.9, 0.3], [7.4, 1], [7.5, 1.15], [7.2, 1.15], [4, 0.6], [3.4, 0.42], [0, 0.4]], 44); k.mat('glaze', C.blue, 0.7); k.lathe([[6.7, 1.06], [6.4, 0.98]], 44); k.round(0, 0, 0, 7.4, 1, { top: (d) => (d < 3.6 ? 0.42 : 0.42 + (d - 3.6) * 0.19), tag: 'saucer' }); });
  yield; yield* tableTop(k, r); void o;
  // ---- Things on the floor
  k.at(AT.bowl.x, 0, AT.bowl.z, () => { k.mat('glaze', hex('#3b6f86'), 0.2); k.lathe([[0, 0], [8.6, 0], [9, 0.6], [7.8, 5], [7.4, 5.2], [7, 5], [6.6, 1.4], [0, 1.2]], 36); k.round(0, 0, 0, 8.8, 5, { hole: 7.2, tag: 'bowl' }); k.round(0, 0, 0, 7.2, 1.3); });
  k.at(AT.basket.x, 0, AT.basket.z, () => { const R = AT.basket.r; k.mat('cloth', C.wicker, 0); for (let i = 0; i < 9; i++) { const rr = R - 4 + 4 * Math.sin((i / 8) * 1.5), n = 40; k.tube(Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * 6.2832; return [Math.cos(a) * (rr + 0.5 * Math.sin(j * Math.PI + i * Math.PI)), 1 + i * 1.35 + 0.35 * Math.sin(j * Math.PI + i * 1.5), Math.sin(a) * (rr + 0.5 * Math.sin(j * Math.PI + i * Math.PI))] as const; }), 0.85, 7, false); } k.lathe([[R - 5, 0.3], [0, 0.4]].reverse() as [number, number][], 30); k.mat('cloth', hex('#7c3f3a'), 0.5); k.sheet(26, 26, (i, j) => { const a = (i / 26) * 6.2832, d = (j / 26) * (R - 3.4); return [Math.cos(a) * d, 2.4 + Math.sin(a * 3 + d) * 0.4 + (d > R - 9 ? (d - R + 9) * 0.6 : 0), Math.sin(a) * d] as const; }, undefined, (i, j) => [i, j]); k.round(0, 0, 0, R + 0.8, 12.4, { hole: R - 3.2, tag: 'rim' }); k.round(0, 0, 0, R - 3, 2.4, { tag: 'basket' }); });
  k.at(-150, 0, -108, () => { k.mat('wood', C.pine, 0.2).grain(1); k.at(0, 0, 0, () => k.tube([[0, 14, 0], [0, 132, 0]], 1.3, 10), 0, -0.12); k.grain(0); k.mat('cloth', hex('#b98f45'), 0); k.box(0, 0, 1.6, 26, 15, 5, 1.4); k.hard(0, 0, 1.6, 26, 15, 5); });
  yield;
  // ---- The lamp over the table, and strings
  const L = AT.lamp; k.at(L.x, 0, L.z, () => { k.mat('paint', C.green, 0.2); k.lathe([[20, 148.6], [20.4, 149], [16, 157], [9, 165.5], [5.6, 169.5], [5.6, L.top - 0.4], [5, L.top], [0, L.top + 0.1]], 48); k.mat('glow', [1, 0.86, 0.6], 1.35); k.lathe([[4.9, 168], [8.6, 164.6], [15.6, 156.4], [19.9, 148.7]], 48); k.mat('metal', C.brass, 0.4); k.lathe([[3, L.top], [2.6, L.top + 2.4], [1, L.top + 4], [0.8, L.top + 6]], 18); k.mat('cloth', C.black, 0); k.tube([[0, L.top + 5, 0], [0.4, 215, 0], [0, 250, 0]], 0.45, 7, false, 6); k.round(0, L.top - 3, 0, 5.8, 3.05, { tag: 'lamp' }); k.round(0, L.top, 0, 2.4, 5); k.round(0, 149, 0, 20, 20.5, { top: (d) => (d < 5.6 ? 20.5 : 20.5 - ((d - 5.6) / 14.4) * 20.5), tag: 'shade' }); });
  for (const id of Object.keys(LINES) as LineId[]) { if (id === 'plug' || id === 'towel') continue; k.mat('cloth', id === 'thread' ? C.wool : hex('#cdbd95'), 0); k.tube(Array.from({ length: 25 }, (_, i) => { const p = alongLine(id, i / 24); return [p.x, p.y, p.z] as const; }), 0.17, 6); }
  for (let i = 1; i < 16; i++) { const p = alongLine('bunting', i / 16), c = [C.red, C.cream, C.blue, hex('#d8a23a'), C.green][i % 5]!; k.at(p.x, p.y, p.z, () => { k.mat('cloth', c, 0); k.quad([0, -5.2, 0], [0, -5.2, 0], [0, 0, -2.4], [0, 0, 2.4]); k.quad([0.03, -5.2, 0], [0.03, -5.2, 0], [0.03, 0, 2.4], [0.03, 0, -2.4]); }, 0.05, 0.24); }
  // Ties at the ends that have nothing else to hold them.
  k.mat('metal', C.steel, 0.2); for (const id of ['bunting', 'shelf', 'fridge'] as const) for (const e of ['a', 'b'] as const) { const [x, y, z] = LINES[id][e]; if (e === 'b') { k.box(x, 73, z + 3.6, 1.6, 1, 7, 0.3); k.at(x, 75, z + 1, () => k.lathe([[0.8, 0], [0.7, 1], [1.1, 1.4], [0, 1.7]], 14)); } else if (id !== 'bunting') { k.at(x, y - 4.5, z, () => k.lathe([[0, 0], [1.6, 0], [1.4, 0.5], [0.45, 0.9], [0.4, 4.6], [0.8, 5.2], [0, 5.6]], 16)); } else k.tube([[x, y, z - 6], [x, y, z]], 0.5, 8); }
  k.mat('cloth', hex('#d8cba6'), 0.5); drape(k, 24, 60, (u, v) => { const y = 91 - v; return [80 + u + Math.sin(v * 0.12) * 0.7, y, -114.6 + 0.7 * Math.sin(u * 0.7 + v * 0.05) + 0.4] as const; }, 24, 24); k.mat('cloth', C.wool, 0); k.tube([[68, 91, -114.6], [68.3, 50, -113.8], [68, 0.5, -113]], 0.2, 6, true, 6); k.hard(80, 31, -115, 24, 60, 1);
}
export const handle = (k: Kit) => { k.mat('metal', C.steel, 0.15); k.lathe([[1.9, 0], [2.1, 1], [2.1, 2.4], [1.4, 3.2], [0, 3.3]], 20); for (let a = 0; a < 4; a++) k.at(0, 1.6, 0, () => { k.tube([[1.6, 0, 0], [4.6, 0, 0]], (t) => 0.7 + 0.25 * t, 10); k.ball(5, 0, 0, 1.05, 14); }, a * Math.PI / 2); };

function* tableTop(k: Kit, r: Rng): Generator<void, void> {
  const T = AT.table, y = T.y;
  for (let i = 0; i < 7; i++) { const w = (T.z1 - T.z0) / 7; k.mat('wood', C.pine, r.next()).box(0, y - 4, T.z0 + w * (i + 0.5), T.x * 2, 4, w - 0.1, 0.4); } k.hard(0, y - 4, 20, T.x * 2, 4, T.z1 - T.z0, { tag: 'table' });
  k.mat('wood', C.pine2, 0.2); k.box(0, 59, T.z0 + 8, 196, 12, 2.4, 0.4); k.box(0, 59, T.z1 - 8, 196, 12, 2.4, 0.4); k.grain(2); k.box(-99, 59, 20, 2.4, 12, 94, 0.4); k.box(99, 59, 20, 2.4, 12, 94, 0.4); k.grain(1);
  for (const x of [-98, 98]) for (const z of [-26, 66]) k.at(x, 0, z, () => { k.mat('wood', C.pine2, r.next()).grain(1); k.lathe([[0, 0], [2.6, 0], [3.4, 3], [2.4, 6], [3.3, 9], [3.9, 30], [3, 46], [4.2, 49], [3, 52], [4, 55]], 20); k.box(0, 54, 0, 8, 17, 8, 0.6); k.round(0, 0, 0, 4, 71); }); k.grain(0);
  k.at(AT.chairI.x, 0, AT.chairI.z, () => sitter(k, 0.1), Math.PI - 0.16); k.at(AT.chairT.x, 0, AT.chairT.z, () => sitter(k, 0.6));
  // Tom's cushion, which is the cat's, and his cardigan on the back.
  k.at(AT.chairT.x, 45.6, AT.chairT.z + 1, () => { k.mat('cloth', hex('#7a8f4a'), 0.5); k.sheet(30, 30, (i, j) => { const u = i / 15 - 1, v = 1 - j / 15, e = Math.max(Math.abs(u), Math.abs(v)); return [u * 20, 0.2 + 4.2 * Math.sqrt(Math.max(0, 1 - e ** 4)) - 1.6 * Math.exp(-(u * u + v * v) * 4), v * 19] as const; }); k.hard(0, 0, 0, 39, 3.2, 37, { tag: 'cushion' }); });
  k.at(AT.chairT.x, 96, AT.chairT.z - 26.4, () => { k.mat('cloth', hex('#5d5140'), 0); drape(k, 48, 74, (u, v) => { const s = v - 30, over = Math.max(-1, Math.min(1, s / 3)), d = Math.abs(s) > 3 ? Math.abs(s) - 3 : 0, side = 1 + 0.06 * Math.sin(u * 0.8); return [u * (1 - 0.1 * (d / 40)) + Math.sin(d * 0.1) * 0.8, 1 + (1 - over * over) * 1.6 - d, over * 2.6 * side + 0.9 * Math.sin(u * 0.55 + d * 0.04) * Math.min(1, d / 10) * over + 0.4 * d * 0.12 * over] as const; }, 34, 40); });
  yield;
  // The board. Left as it was in March, with one move in it.
  const D = AT.board; k.at(D.x, y, D.z, () => { k.mat('wood', C.dark, 0.35); k.box(0, 0, 0, 44, 1, 44, 0.35); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const odd = (i + j) % 2; k.mat('wood', odd ? hex('#4a2a18') : hex('#d9b27a'), ((i * 5 + j * 3) % 8) / 8); const x = -17.5 + i * 5, z = -17.5 + j * 5; k.quad([x - 2.46, 1.02, z + 2.46], [x + 2.46, 1.02, z + 2.46], [x + 2.46, 1.02, z - 2.46], [x - 2.46, 1.02, z - 2.46]); } k.hard(0, 0, 0, 44, 1, 44, { tag: 'board' }); });
  for (const [i, j] of [[0, 0], [1, 0], [2, 0], [3, 1], [0, 2], [2, 1.4], [1, 1.2]] as const) k.at(D.x - 27 + 0.6 * i + (i % 2) * 0.8, y + j * 0, D.z - 14 + i * 4.3, () => man(k, false)); k.at(D.x + 26.5, y, D.z + 10, () => { man(k, true); k.at(0.3, 0.92, 0.2, () => man(k, true)); k.round(0, 0, 0, 1.9, 1.8); }); k.at(D.x + 27, y, D.z + 15, () => man(k, true));
  k.at(D.x - 26, y + 0.06, D.z + 17, () => { k.print('slip'); k.quad([-3, 0, 2], [3, 0, 2], [3, 0.4, -2], [-3, 0.1, -2]); }, 0.3);
  // Tom's cup, washed up and put back upside down.
  k.at(AT.tomcup.x, y, AT.tomcup.z, () => { k.mat('glaze', C.blue, 0.2); k.lathe([[0, 0], [3.6, 0], [3.9, 0.3], [7.4, 1], [7.5, 1.15], [7.2, 1.15], [4, 0.6], [0, 0.4]], 40); k.round(0, 0, 0, 7.3, 0.95, { tag: 'saucer' }); k.at(0, 9.2, 0, () => cup(k, 4, 8.4), 0.7, Math.PI); k.round(0, 0.6, 0, 4.1, 8.6); });
  // Tea, gone cold, with a skin on it.
  k.at(AT.mug.x, y, AT.mug.z, () => { k.mat('glaze', hex('#d8cdb0'), 0.2); cup(k, 4.3, 9.6); k.mat('glaze', C.red, 0.7); k.lathe([[4.33, 6.4], [4.33, 7.4]], 40); k.mat('wax', hex('#6b3c1c'), 0.1); k.lathe([[0, 7], [3.95, 7]].reverse() as [number, number][], 36); cupSolid(k, 4.3, 9.6); k.round(0, 0, 0, 3.95, 6.9, { tag: 'tea' }); }, -0.5);
  k.at(AT.mug.x + 1.5, y + 0.04, AT.mug.z + 10, () => { k.mat('wax', hex('#7a4a26'), 0.8); k.lathe([[4.1, 0.01], [4.4, 0.03]].reverse() as [number, number][], 40, 0.4, 5.6); });
  yield;
  // Toast, half eaten, on its plate, and honey that has got away.
  const P = AT.plate; k.at(P.x, y, P.z, () => { k.mat('glaze', C.white, 0.2); k.lathe([[0, 0], [7, 0], [7.4, 0.4], [12.2, 1.9], [12.4, 2.1], [12, 2.1], [7.6, 0.9], [6.8, 0.75], [0, 0.7]], 56); k.mat('glaze', C.blue, 0.7); k.lathe([[11.5, 1.97], [11, 1.8]], 56); k.round(0, 0, 0, 12.2, 2.1, { top: (d) => (d < 7 ? 0.72 : 0.72 + (d - 7) * 0.26), tag: 'plate' }); });
  k.at(P.x - 1.5, y + 0.8, P.z + 1, () => toast(k, 0.9), 0.5); k.at(P.x + 5, y + 2.2, P.z - 4, () => toast(k, 0), -0.4, 0.12, 0.05);
  k.at(AT.jar.x, y, AT.jar.z, () => { k.mat('wax', C.honey, 0.2); k.lathe([[0, 0.3], [4, 0.3], [4.3, 1], [4.3, 6.4], [0, 6.6]], 40); k.mat('glaze', hex('#cfe0dc'), 0.7); k.lathe([[4.45, 9.4], [4.6, 9.6], [4.6, 11], [4.4, 11.2], [4.2, 11]], 40); k.lathe([[0, 0], [4.4, 0], [4.55, 0.5]], 40); k.mat('paint', C.red, 0.2); k.round(0, 0, 0, 4.6, 11, { hole: 4.1 }); k.round(0, 0, 0, 4.2, 6.5, { tag: 'jar' }); k.mat('wood', C.pine, 0.4).grain(1); k.at(0.6, 4, 0, () => { k.tube([[0, 0, 0], [0, 15, 0]], 0.42, 8); }, 0, 0, -0.24); k.grain(0); });
  k.at(AT.jar.x + 9, y, AT.jar.z - 9, () => { k.mat('paint', C.red, 0.2); k.lathe([[4.8, 0], [4.8, 1.5], [4.4, 1.9], [0, 1.9]].slice(0) as [number, number][], 36); k.round(0, 0, 0, 4.8, 1.9); });
  honey(k); yield;
  // Sugar, a spoon over a cork, salt on a tin.
  k.at(AT.sugar.x, y, AT.sugar.z, () => { k.mat('glaze', hex('#cfd9d0'), 0.2); k.lathe([[0, 0], [3.4, 0], [3.2, 0.8], [5.6, 3.4], [6, 6.4], [5.7, 6.5], [5.2, 3.6], [0, 2.4]], 40); k.round(0, 0, 0, 5.9, 6.4, { hole: 5.4 }); k.round(0, 0, 0, 5.4, 4.6, { tag: 'sugar' }); const g = new Rng(5); for (let i = 0; i < 24; i++) { const a = g.range(0, 6.28), d = g.range(0, 3.8); k.mat('bread', [0.86, 0.84, 0.78]); k.at(Math.cos(a) * d, 2.6 + g.range(0, 2.2), Math.sin(a) * d, () => k.box(0, 0, 0, 1.6, 1.6, 1.6, 0.18), g.range(0, 3), g.range(-0.5, 0.5), g.range(-0.5, 0.5)); } });
  for (const [x, z, a] of [[48, -9, 0.3], [50.4, -7.6, 0.9], [47, -14, 1.2], [66.5, -7, 0.1], [45, 26, 0.5]] as const) k.at(x, y, z, () => { k.mat('bread', [0.86, 0.84, 0.78]); k.block(0, 0, 0, 1.6, 1.6, 1.6, 0.18, 'cube'); }, a);
  k.at(AT.spoon.x, y, AT.spoon.z, () => { k.mat('bread', hex('#b98a5a')); k.tube([[0, 1.15, -2.2], [0, 1.15, 2.2]], 1.15, 18); }); k.at(AT.salt.x - 5.2, y, AT.salt.z, () => { k.mat('paint', C.blue, 0.4); k.block(0, 0, 0, 5, 5.4, 5, 0.4, 'tin'); });
  // Flowers in a jam jar. They have been there a while.
  k.at(AT.flowers.x, y, AT.flowers.z, () => { k.mat('glaze', hex('#9fb8b0'), 0.7); k.lathe([[0, 0], [3.6, 0], [3.8, 0.6], [3.8, 9], [3.2, 10], [3.2, 11.4], [3, 11.4], [2.9, 10]], 34); k.round(0, 0, 0, 3.8, 11.4); const g = new Rng(12); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + g.range(-0.3, 0.3), h = g.range(15, 25), d = g.range(3, 9), hx = Math.cos(a) * d, hz = Math.sin(a) * d; k.mat('leaf', hex('#6d7a3a')); k.tube([[Math.cos(a) * -1.4, 1, Math.sin(a) * -1.4], [hx * 0.35, 11, hz * 0.35], [hx, h, hz]], 0.2, 5, false, 5); k.at(hx, h, hz, () => { k.mat('leaf', hex('#e9e2cf')); for (let p = 0; p < 13; p++) k.at(0, 0, 0, () => k.sheet(2, 3, (u, w) => [0.5 + w * 0.85, 0.12 * w - 0.05 * w * w * (1 + (p % 3)), (1 - u) * (0.36 - 0.07 * Math.abs(w - 1.4))] as const), (p / 13) * 6.28); k.mat('bread', hex('#d9a020')); k.ball(0, 0.15, 0, 0.8, 12, 0.6); }, a, 0.5 * Math.sin(i * 2), -0.55); } for (let i = 0; i < 6; i++) { k.mat('leaf', hex('#e9e2cf')); const a = g.range(0, 6.28), d = g.range(5, 11); k.at(Math.cos(a) * d, 0.1, Math.sin(a) * d, () => k.sheet(2, 3, (u, w) => [w * 0.85, 0.06 * w * w, (1 - u) * (0.36 - 0.07 * Math.abs(w - 1.4))] as const), a); } });
  // The paper, folded to the crossword, and a pair of glasses.
  k.at(79, y, -12, () => { k.mat('paper', hex('#c9c0a8')); for (let i = 0; i < 5; i++) k.box(0.2 * i, i * 0.14, 0, 28 - i * 0.2, 0.12, 27); k.print('news'); k.quad([-13.6, 0.74, 13.2], [14, 0.74, 13.2], [14, 0.74, -13.4], [-13.6, 0.74, -13.4]); k.hard(0, 0, 0, 28, 0.72, 27, { tag: 'paper' }); k.mat('metal', C.brass, 0.3); for (const x of [-3.3, 3.3]) k.at(x + 5, 2.4, -5, () => k.tube(Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 6.283) * 2.6, Math.sin((i / 24) * 6.283) * 2.1, 0] as const), 0.16, 6, false), 0, -0.25); k.tube([[4.3, 2.9, -5.1], [5, 3.3, -5.2], [5.7, 2.9, -5.1]], 0.16, 6, true, 4); for (const x of [-6, 6]) k.tube([[x + 5, 2.8, -5], [x + 5.2, 2.7, -13], [x + 5.2, 0.9, -17]], 0.16, 6, true, 5); k.hard(5, 0.7, -5, 12, 4, 0.8); }, 0.35);
  // Crumbs.
  const g = new Rng(99); for (let i = 0; i < 90; i++) { const a = g.range(0, 6.28), d = 6 + 24 * g.next() ** 1.6, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d * 0.8; if (x > 108 || z > 73 || Math.hypot(x - P.x, z - P.z) < 13) continue; const q = g.range(0.12, 0.7); k.mat('bread', i % 3 ? C.toast : C.crust); k.ball(x, y + q * 0.55, z, q, 7, 0.8, 0.3, i); if (q > 0.5) k.round(x, y, z, q * 0.9, q); }
}
/** One of the men: 24 of them in a cigar box, and two were always missing. */
export function man(k: Kit, black: boolean) { k.mat('wood', black ? hex('#2b1c16') : hex('#e6cfa2'), black ? 0.2 : 0.6); k.lathe([[0, 0], [1.75, 0], [1.85, 0.12], [1.85, 0.78], [1.72, 0.9], [1.3, 0.9], [1.24, 0.8], [0.8, 0.8], [0.74, 0.9], [0, 0.9]], 30); }
/** Where they stand: column, row, and whether they are Tom's. Ida plays white, up from her own side. */
export const GAME: readonly (readonly [number, number, boolean])[] = [[5, 4, true], [3, 2, true], [1, 0, true], [5, 0, true], [6, 1, true], [6, 5, false], [3, 6, false], [0, 5, false], [6, 7, false], [2, 7, false]];
/** Her move: the sixth of those goes here, and here, and takes the first two. */
export const HOPS = [[6, 5], [4, 3], [2, 1]] as const;
export const cell = (i: number, j: number) => ({ x: AT.board.x - 17.5 + i * 5, z: AT.board.z - 17.5 + j * 5 });
function toast(k: Kit, bite: number) {
  const n = 40, out = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), q = 1 / Math.pow(Math.abs(c) ** 5 + Math.abs(s) ** 5, 0.2); let x = c * q * 5.4, z = s * q * 5.8; if (z < -3) x *= 1 + 0.09 * Math.sin((z + 3) * 1.1); if (bite) for (const [bx, bz] of [[4.5, 4.6], [1.4, 6.2], [5.7, 1.6]] as const) { const d = Math.hypot(x - bx, z - bz); if (d < 2.3) { const f = 2.3 / Math.max(d, 0.2); x = bx + (x - bx) * f; z = bz + (z - bz) * f; if (Math.hypot(x, z) > 5.4) { x *= 0.62; z *= 0.62; } } } return [x, z]; };
  for (const [m, h] of [['top', 1.5], ['foot', 0]] as const) { k.mat('bread', C.toast); k.sheet(n, 8, (i, j) => { const [x, z] = out(-(i / n) * 6.2832), t = m === 'top' ? 1 - j / 8 : j / 8; return [x * t, h + (m === 'top' ? 0.12 * Math.sin(x * t * 1.7) * Math.sin(z * t * 1.3) : 0), z * t] as const; }); }
  k.mat('bread', C.crust); k.sheet(n, 4, (i, j) => { const [x, z] = out(-(i / n) * 6.2832), t = 1 + 0.03 * Math.sin((j / 4) * Math.PI); return [x * t, (j / 4) * 1.5, z * t] as const; });
  k.mat('wax', C.honey, 0.1); if (bite) k.sheet(20, 6, (i, j) => { const a = -(i / 20) * 6.2832, t = 1 - j / 6, d = (3.1 + 0.5 * Math.sin(a * 3)) * t; return [Math.cos(a) * d - 1.2, 1.62 + 0.25 * Math.sqrt(1 - t * t), Math.sin(a) * d - 1.2] as const; });
  k.hard(-0.6, 0, -0.6, 9, 1.5, 9, { tag: 'toast' });
}
/** Where the honey is, and how deep. Centimetres on the table: over 0 is in it. */
export const honeyAt = (x: number, z: number): number => { let d = 0; for (const [cx, cz, r] of POOL) d = Math.max(d, 1 - Math.hypot(x - cx, z - cz) / r); return d; };
const POOL = [[93, 22, 6], [89, 28, 6.4], [83, 32, 8.4], [77, 30, 6], [87, 38, 5.4], [94, 33, 4.6]] as const;
/** Crumbs in it, big enough to stand on. */
export const STEPS = [[92.6, 39.4, 1], [90.4, 37, 1.1], [88.6, 34, 1], [86, 32.4, 1.15], [77, 38.6, 0.9]] as const;
function honey(k: Kit) {
  const y = AT.table.y, n = 72; k.mat('wax', C.honey, 0.05);
  k.sheet(n, n, (i, j) => { const x = 72 + (i / n) * 28, z = 44 - (j / n) * 30; return [x, y - 0.12 + 0.55 * Math.sqrt(Math.max(0, honeyAt(x, z))), z] as const; }, (i, j) => { const x = 72 + ((i + 0.5) / n) * 28, z = 44 - ((j + 0.5) / n) * 30; return honeyAt(x, z) < 0.02; });
  k.tube([[96.8, 85, 17.4], [97.6, 80, 19], [96, 76, 21.4], [93, 75.2, 23]], (t) => 0.5 + 0.7 * t, 10, true, 5);
  STEPS.forEach(([x, z, r], i) => { k.mat('bread', i % 2 ? C.crust : C.toast); k.ball(x, y + 0.3, z, r, 12, 0.7, 0.25, i * 3); k.round(x, y, z, r * 0.92, 0.95, { tag: 'crumb' }); });
}
