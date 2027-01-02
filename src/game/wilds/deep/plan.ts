import { clamp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { PlanetDef } from '../../../universe/types';

/**
 * The inside of a giant, on paper. Everything is laid out round the eye of its largest storm: metres in the axes of that place, +Y straight up,
 * 0 at the cloud tops as they are painted on the ball. The world curves away from that, which matters after thirty kilometres or so.
 */
export type P3 = readonly [number, number, number];
/** The lowest and highest the tables go, and how low anybody can get. */
export const LOW = -72e3, HIGH = 24e3, BED = -61.5e3;
/** The eye: how wide it is at the top, and where the snow closes it. */
export const EYE = 13e3, LID = -15e3;
/** The town hangs in the middle of the eye. */
export const TOWN_Y = -7600;
/** The jet runs in a ring that passes under the town: its middle, how wide the ring is, how low, and how wide the pipe. */
export const JET = { x: 16e3, r: 16e3, y: -33e3, tube: 720, /** Metres a second it carries a ship. */ run: 3400 } as const;
/** How far round the jet has drawn the town's cable out, radians, and where the end of it is. */
export const CABLE_ROUND = 2.45;
export const jetAt = (a: number): P3 => [JET.x - Math.cos(a) * JET.r, JET.y, Math.sin(a) * JET.r];
export const jetWay = (a: number): P3 => [Math.sin(a), 0, Math.cos(a)];
export const CABLE_END = jetAt(CABLE_ROUND);
/** Where the Floor lies, under the end of the cable. */
export const FLOOR: P3 = [CABLE_END[0] + 1500, -55e3, CABLE_END[2] + 2600];

export type LayerId = 'above' | 'tops' | 'snow' | 'belt' | 'dark' | 'bed';
export const LAYERS: readonly { id: LayerId; from: number; name: string }[] = [
  { id: 'above', from: 9e3, name: 'Above the clouds' }, { id: 'tops', from: -13.5e3, name: 'The cloud tops' }, { id: 'snow', from: -25e3, name: 'The snow' },
  { id: 'belt', from: -41e3, name: 'The storm belt' }, { id: 'dark', from: -58e3, name: 'The warm dark' }, { id: 'bed', from: -1e9, name: 'The crush' },
];
export const layerAt = (y: number) => LAYERS.find((l) => y > l.from)!;

/** Kilometres down a bare hull is good for, what each full cell of helium adds, and how many cells there are. */
export const HULL = { bare: 28, cell: 7, cells: 4, brace: 6 } as const;
export const rated = (cells: number, braced: boolean) => HULL.bare + HULL.cell * cells + (braced ? HULL.brace : 0);
/** How fast the hull tires at a depth, a second: less than nothing is rest. */
export const tiring = (km: number, rate: number) => (km <= rate ? -0.16 : Math.min(0.075, 0.014 + (km - rate) * 0.0034));

/** One height: how much of the air is cloud, how thick it is, how ragged, the haze between; what sun gets there; how much of the light comes from below; the light that is about anyway; how tall the billows are; and the colour of distance. */
export interface Slab { cut: number; sigma: number; ragged: number; haze: number; sun: Rgb; below: number; amb: Rgb; tall: number; air: Rgb; glow: number }
type Curve = readonly (readonly [number, number])[];
const along = (c: Curve, km: number) => { if (km >= c[0]![0]) return c[0]![1]; for (let i = 1; i < c.length; i++) if (km >= c[i]![0]) { const a = c[i - 1]!, b = c[i]!, t = (km - b[0]) / (a[0] - b[0]); return lerp(b[1], a[1], t * t * (3 - 2 * t)); } return c[c.length - 1]![1]; };
type Hues = readonly (readonly [number, Rgb])[];
const tint = (c: Hues, km: number): Rgb => [0, 1, 2].map((k) => along(c.map(([y, q]) => [y, q[k]!] as const), km)) as unknown as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];

/** What burns at the bottom, and what falls on it. */
const EMBERS: readonly { heat: Rgb; rain: string }[] = [
  { heat: [1, 0.2, 0.03], rain: 'iron' }, { heat: [1, 0.09, 0.06], rain: 'copper' }, { heat: [1, 0.34, 0.05], rain: 'gold' }, { heat: [1, 0.12, 0.13], rain: 'tin' },
];
const COLD: typeof EMBERS = [{ heat: [0.16, 0.75, 1], rain: 'diamonds' }, { heat: [0.3, 1, 0.62], rain: 'glass' }, { heat: [0.62, 0.4, 1], rain: 'diamonds' }];
const TOWNS = ['Tether', 'High Hopes', 'Buoyancy', 'Upward Creek', 'Little Ballast', 'Nether Gently', 'Hangabout', 'Loftbridge', 'Fair Suspense', 'Holding'];
const MASTERS: readonly (readonly [string, string])[] = [['Orla Fennimore', 'Harbourmaster'], ['Tobias Quill', 'Harbourmaster'], ['Marguerite Oduya', 'Winchkeeper'], ['Sefton Bly', 'Harbourmaster'], ['Ines Calloway', 'Winchkeeper']];
const DIVERS = ['Pell Ardlow', 'Hattie Brink', 'Wim Sunder', 'Dov Merriwether', 'Cass Loomis'];
const BELLS = ['Plumb', 'Second Thoughts', 'Doorbell', 'Teacup', 'Thimble'];

export interface DeepPlan {
  seed: number; ice: boolean; bands: readonly Rgb[]; heat: Rgb; rain: string; spark: Rgb;
  town: string; master: readonly [string, string]; diver: string; bell: string;
  /** Moves the clouds, so that no two are cut from the same piece. */ drift: P3; swirl: 1 | -1;
  /** Hues of what lives here. */ bag: Rgb; bagTrim: Rgb; ray: Rgb; lamp: Rgb;
  at(y: number): Slab;
}
export function deepPlan(def: Pick<PlanetDef, 'bands' | 'type'>, seed: number): DeepPlan {
  const r = new Rng(seed), ice = def.type === 'icegiant', b = def.bands, white: Rgb = [1, 0.97, 0.92], e = r.pick(ice ? COLD : EMBERS), H = e.heat;
  const pale = mix(b[2]!, white, 0.35), bolt: Rgb = r.pick([[0.55, 0.62, 1], [0.8, 0.55, 1], [0.5, 0.85, 1]] as const);
  // The snow is nearly white and the belt nearly black, but both remember whose they are.
  const snow = mix(mix(b[0]!, [0.8, 0.9, 1], 0.42), white, 0.15), belt = mix(dim(b[1]!, 0.5), dim(bolt, 0.4), 0.45), sky: Rgb = ice ? [0.5, 0.85, 1.25] : mix([0.62, 0.8, 1.1], pale, 0.35);
  const thick = r.range(-0.02, 0.025), tall = r.range(0.75, 1.25);
  const cut: Curve = [[13, 1.1], [8, 0.86], [5, 0.71], [2, 0.6], [-1, 0.53], [-8, 0.49], [-11.5, 0.58], [-13.5, 0.6], [-16.5, 0.47], [-21, 0.53], [-24.5, 0.66], [-27, 0.55], [-33, 0.49], [-38, 0.53], [-41.5, 0.68], [-46, 0.75], [-53, 0.74], [-57.5, 0.66], [-61, 0.52], [-64, 0.3]];
  const sigma: Curve = [[8, 2], [2, 3.2], [-10, 3], [-14, 1.6], [-18, 1.3], [-22, 1.1], [-26, 1.4], [-38, 1.5], [-44, 0.7], [-56, 0.7], [-62, 2.6]];
  const ragged: Curve = [[6, 0.24], [0, 0.2], [-12, 0.18], [-15, 0.16], [-18, 0.12], [-24, 0.1], [-28, 0.16], [-40, 0.18], [-48, 0.12], [-60, 0.08]];
  const haze: Curve = [[24, 0], [10, 0.0006], [2, 0.002], [-6, 0.005], [-12, 0.01], [-14.5, 0.014], [-17, 0.03], [-20, 0.04], [-24.5, 0.036], [-28, 0.07], [-36, 0.07], [-41, 0.026], [-48, 0.016], [-56, 0.022], [-60, 0.09], [-63, 0.6]];
  const sun: Hues = [[4, [1, 1, 1]], [-1, [0.95, 0.9, 0.84]], [-6, dim(mix([1, 0.8, 0.62], pale, 0.4), 0.42)], [-10, dim(mix([1, 0.75, 0.55], pale, 0.4), 0.22)], [-15, dim(mix(snow, white, 0.4), 0.95)], [-20, dim(mix(snow, white, 0.3), 0.8)], [-25, dim(snow, 0.2)], [-32, [0.012, 0.011, 0.014]], [-40, [0, 0, 0]]];
  const amb: Hues = [[9, dim(sky, 0.62)], [0, dim(sky, 0.5)], [-6, dim(mix(sky, b[0]!, 0.15), 0.32)], [-11, dim(mix(sky, b[1]!, 0.25), 0.26)], [-16, dim(mix(snow, sky, 0.5), 0.5)], [-21, dim(mix(snow, sky, 0.5), 0.34)], [-25.5, dim(mix(snow, belt, 0.7), 0.3)], [-33, dim(belt, 0.5)], [-40, dim(mix(belt, H, 0.4), 0.14)], [-47, dim(H, 0.02)], [-55, dim(H, 0.025)], [-60, dim(H, 0.05)], [-64, dim(H, 0.3)]];
  const air: Hues = [[12, dim(sky, 1.1)], [2, dim(mix(sky, pale, 0.35), 0.95)], [-8, dim(mix(b[0]!, sky, 0.45), 0.5)], [-14, dim(mix(snow, sky, 0.3), 0.7)], [-20, dim(mix(snow, sky, 0.45), 0.55)], [-25, dim(mix(snow, belt, 0.65), 0.26)], [-33, dim(belt, 0.17)], [-40, dim(mix(belt, H, 0.45), 0.09)], [-48, dim(mix(belt, H, 0.7), 0.045)], [-54, dim(H, 0.035)], [-58, dim(H, 0.08)], [-61, dim(H, 0.2)], [-64, dim(H, 0.7)]];
  const below: Curve = [[-34, 0], [-43, 1], [-70, 1]], glow: Curve = [[-50, 0], [-56, 0.05], [-60, 0.3], [-64, 1]];
  const bagHue = r.pick([[0.9, 0.42, 0.2], [0.85, 0.3, 0.42], [0.3, 0.62, 0.66], [0.92, 0.7, 0.3], [0.52, 0.36, 0.74]] as const);
  return {
    seed, ice, bands: b, heat: H, rain: e.rain, spark: bolt, town: r.pick(TOWNS), master: r.pick(MASTERS), diver: r.pick(DIVERS), bell: r.pick(BELLS),
    drift: [r.range(-9e4, 9e4), 0, r.range(-9e4, 9e4)], swirl: r.chance(0.5) ? 1 : -1, bag: bagHue as unknown as Rgb, bagTrim: mix(pale, white, 0.4), ray: mix(dim(b[1]!, 0.55), [0.05, 0.12, 0.2], 0.45), lamp: r.pick([[0.35, 1, 0.8], [0.45, 0.75, 1], [1, 0.75, 0.35], [0.95, 0.45, 0.9]] as const),
    at(y) { const k = y / 1000; return { cut: along(cut, k) - thick, sigma: along(sigma, k) * 1e-3, ragged: along(ragged, k), haze: along(haze, k) * 1e-3, sun: tint(sun, k), below: along(below, k), amb: tint(amb, k), tall: tall * (k > -14 ? 1 : 0.7), air: tint(air, k), glow: along(glow, k) }; },
  };
}
/** How much of the sun comes down the eye to a place: it stands at a slant, so one wall is lit and the other is not. `sun` is towards it. */
export function eyeLight(x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const up = Math.max(sy, 0.15), q = (2000 - y) / up, d = Math.hypot(x + sx * q, z + sz * q);
  return y > 2000 ? 1 : smoothstep(EYE * 1.12, EYE * 0.9, d) * smoothstep(-19e3, -12.5e3, y);
}
/** Beads of helium to fly through: strings of places, a few hundred metres apart. */
export function beadStrings(seed: number): P3[][] {
  const r = new Rng(seed ^ 0xbead), out: P3[][] = [], a0 = r.range(0, 6.28);
  // Down round the eye to the town.
  const way: P3[] = []; for (let i = 0; i < 46; i++) { const t = i / 45, a = a0 + t * 3.4, q = lerp(EYE * 0.86, 1500, smoothstep(0.35, 1, t)); way.push([Math.cos(a) * q, lerp(2500, TOWN_Y + 300, Math.pow(t, 0.8)), Math.sin(a) * q]); } out.push(way);
  // Two loops about the eye, over and under one another.
  for (const s of [0, 1]) { const l: P3[] = [], c = a0 + 2 + s * 2.4, R = r.range(2300, 3400), m: P3 = [Math.cos(c) * 6800, TOWN_Y + r.range(-1800, 2600), Math.sin(c) * 6800]; for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; l.push([m[0] + Math.cos(a) * R, m[1] + Math.sin(a * 2) * 900, m[2] + Math.sin(a) * R]); } out.push(l); }
  // Down the cable, winding.
  const down: P3[] = []; for (let i = 0; i < 34; i++) { const t = i / 33, a = t * 14; down.push([Math.cos(a) * 260, lerp(TOWN_Y - 1600, -30.5e3, t), Math.sin(a) * 260]); } out.push(down);
  // And along the jet, from side to side of the pipe.
  const jet: P3[] = []; for (let i = 0; i < 44; i++) { const a = 0.12 + (i / 43) * (CABLE_ROUND - 0.2), p = jetAt(a), w = jetWay(a), s = Math.sin(i * 0.42) * 300, u = Math.cos(i * 0.42) * 260; jet.push([p[0] + w[2] * s, p[1] + u, p[2] - w[0] * s]); } out.push(jet);
  return out;
}
/** Places to rest on the way down to the Floor: the lantern bells. */
export function bellPlaces(seed: number): { at: P3; r: number }[] {
  const r = new Rng(seed ^ 0xbe11), out: { at: P3; r: number }[] = [];
  for (let i = 0; i < 9; i++) { const a = r.range(0, 6.28), q = i < 3 ? r.range(300, 1600) : r.range(3500, 13e3); out.push({ at: [FLOOR[0] + Math.cos(a) * q, i < 3 ? -42.5e3 - i * 4200 : r.range(-53e3, -42e3), FLOOR[2] + Math.sin(a) * q], r: r.range(230, 420) }); }
  return out;
}
/** The way the Floor comes up: `t` 0 to 1 from where it lies to the top of its leap, in the eye and well past the town. */
export function riseAt(t: number, out: { set(x: number, y: number, z: number): unknown }) {
  const u = clamp(t, 0, 1), k = smoothstep(0.05, 0.86, u), side = Math.sin(u * Math.PI) * 5000;
  // Up through everything at a slant, then steeply in the eye.
  const y = u < 0.8 ? lerp(FLOOR[1], -15e3, Math.pow(u / 0.8, 1.15)) : lerp(-15e3, 3600, Math.sin(((u - 0.8) / 0.2) * Math.PI * 0.5));
  return out.set(lerp(FLOOR[0], 4600, k), y, lerp(FLOOR[2], -2500, k) + side);
}
