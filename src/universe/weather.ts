import { clamp, lerp, saturate, smoothstep, TAU } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { dirToFace, faceDir } from './cubesphere';
import { YEAR, yearAt } from './economy';
import { properName } from './names';
import type { PlanetDef, PlanetType } from './types';

/**
 * The weather of a world, worked out and never rolled: which world, what time and where are all it goes by, so that two people on one
 * hill see one storm, and an almanac can be right about Thursday. Three sorts of thing go on:
 *
 *   fronts   round systems that are blown along, and so are seen coming, arrive, pass over and leave the ground wet behind them
 *   hours    what belongs to a time of day and a stretch of country: fog at dawn, mirages at noon, the aurora by night
 *   shadows  an eclipse, which goes right round the lit side of a world that has a dark companion
 *
 * Directions are units in the axes of the planet, times are seconds of the sky's own clock (`Sky.now` in the game).
 */
export interface V3 { x: number; y: number; z: number }
export type WeatherId = 'drizzle' | 'rain' | 'storm' | 'hail' | 'snow' | 'blizzard' | 'gale' | 'sand' | 'acid' | 'ash' | 'ember' | 'fog' | 'halo' | 'mirage' | 'devils' | 'bloom' | 'aurora' | 'meteors' | 'static' | 'eclipse';
type On = Partial<Record<PlanetType, number>>;
export interface Sort {
  id: WeatherId; /** In the middle of a line: "a thunderstorm". */ one: string; name: string; /** What one will see, for the almanac. */ what: string;
  how: 'front' | 'hour' | 'shadow'; /** How much of the weather of each sort of world it is; for an `hour`, the chance of it on any one day. */ on: On;
  /** Kilometres across from the middle, least and most. */ wide: readonly [number, number]; /** Metres a second it is blown along at. */ pace?: readonly [number, number]; /** Share of that which is edge. */ edge: number;
  /** Local hours, from and until. */ hours?: readonly [number, number]; /** Sine of the lowest latitude. */ north?: number;
  /** Metres a second of wind inside it. */ wind: number; /** Lightning strikes a minute round about, at its height. */ bolts?: number;
  /** What comes down, 0 to 1. */ wet: number; /** Cloud over it, and how dark that is, 0 to 1. */ cover: number; dark: number;
  /** How far one sees in the thick of it, metres, and how high that reaches: 0 is up to the clouds. */ see?: number; top?: number;
  /** 0 pleasant, 1 a nuisance, 2 get out of it. */ danger: 0 | 1 | 2; /** What to do about it. */ way?: string;
}
const S = (s: Sort) => s;
export const SORTS: Record<WeatherId, Sort> = {
  drizzle: S({ id: 'drizzle', one: 'drizzle', name: 'Drizzle', what: 'Fine rain. It hardly knows that it is falling.', how: 'front', on: { terran: 3, ocean: 3, city: 3, exotic: 2 }, wide: [7, 11], pace: [55, 80], edge: 0.45, wind: 4, wet: 0.35, cover: 0.72, dark: 0.3, see: 2600, danger: 0 }),
  rain: S({ id: 'rain', one: 'a downpour', name: 'Downpour', what: 'A curtain of rain, and wet ground for an hour behind it. Look away from the sun as it goes.', how: 'front', on: { terran: 3, ocean: 3, city: 2.4, exotic: 2 }, wide: [7, 11], pace: [65, 95], edge: 0.3, wind: 9, wet: 1, cover: 0.95, dark: 0.55, see: 900, danger: 0 }),
  storm: S({ id: 'storm', one: 'a thunderstorm', name: 'Thunderstorm', what: 'Lightning goes for what stands highest: trees, masts, and you in an open field.', how: 'front', on: { terran: 2.2, ocean: 2.4, city: 0.8, exotic: 1.6, desert: 0.4, toxic: 1, molten: 0.8 }, wide: [8, 13], pace: [75, 105], edge: 0.26, wind: 14, bolts: 9, wet: 0.9, cover: 1, dark: 0.85, see: 800, danger: 2, way: 'Get under a roof, or into the ship. Keep away from trees and masts.' }),
  hail: S({ id: 'hail', one: 'hail', name: 'Hail', what: 'Stones of ice the size of a thumb. Loud on any roof, and worse without one.', how: 'front', on: { terran: 0.8, ocean: 0.4, ice: 0.5 }, wide: [4, 6], pace: [70, 95], edge: 0.3, wind: 8, wet: 0.5, cover: 0.95, dark: 0.6, see: 1400, danger: 1, way: 'Any roof will do. It is soon over.' }),
  snow: S({ id: 'snow', one: 'snow', name: 'Snow', what: 'Big slow flakes, and everything quiet.', how: 'front', on: { ice: 3 }, wide: [8, 12], pace: [45, 70], edge: 0.5, wind: 3, wet: 0.6, cover: 0.85, dark: 0.15, see: 700, danger: 0 }),
  blizzard: S({ id: 'blizzard', one: 'a blizzard', name: 'Blizzard', what: 'White above, white below. People have been lost between the door and the well.', how: 'front', on: { ice: 1.8 }, wide: [8, 12], pace: [75, 100], edge: 0.28, wind: 19, wet: 1, cover: 1, dark: 0.3, see: 42, danger: 2, way: 'Get indoors, or into the ship. The marks over the ship and the villages still show: walk to one.' }),
  gale: S({ id: 'gale', one: 'a windstorm', name: 'Windstorm', what: 'A clear sky and a great deal of wind. Jump into it and hold Space: it carries.', how: 'front', on: { terran: 1.5, ocean: 2, desert: 1.5, ice: 0.9, exotic: 1.2, toxic: 0.6 }, wide: [9, 14], pace: [95, 120], edge: 0.35, wind: 21, wet: 0, cover: 0, dark: 0, danger: 0 }),
  sand: S({ id: 'sand', one: 'a sandstorm', name: 'Sandstorm', what: 'A brown wall as high as a mountain, seen an hour before it is felt.', how: 'front', on: { desert: 2.6 }, wide: [8, 13], pace: [75, 105], edge: 0.1, wind: 20, wet: 0, cover: 0.35, dark: 0.3, see: 38, top: 1500, danger: 2, way: 'Get behind a wall, into a doorway or into the ship. Nobody can see you in it either.' }),
  acid: S({ id: 'acid', one: 'acid rain', name: 'Acid rain', what: 'It hisses where it lands. Locals use it for cleaning pans.', how: 'front', on: { toxic: 3 }, wide: [7, 10], pace: [60, 85], edge: 0.3, wind: 7, wet: 0.8, cover: 0.95, dark: 0.4, see: 1000, danger: 2, way: 'Under a roof, or into the ship. A minute in it does no lasting harm.' }),
  ash: S({ id: 'ash', one: 'ash', name: 'Ash fall', what: 'Grey flakes, still warm. Everything wears a coat of it afterwards.', how: 'front', on: { molten: 3 }, wide: [8, 12], pace: [45, 65], edge: 0.45, wind: 3, wet: 0.7, cover: 0.95, dark: 0.8, see: 420, danger: 0 }),
  ember: S({ id: 'ember', one: 'an ember wind', name: 'Ember wind', what: 'Hot wind full of sparks. Very fine from a doorway.', how: 'front', on: { molten: 2 }, wide: [6, 10], pace: [85, 110], edge: 0.3, wind: 18, wet: 0.8, cover: 0.5, dark: 0.5, see: 600, top: 900, danger: 2, way: 'Out of the wind: behind a wall, under a roof or into the ship.' }),
  fog: S({ id: 'fog', one: 'fog', name: 'Fog', what: 'It lies in the low ground and the hills stand out of it like islands. Gone by mid-morning.', how: 'hour', on: { terran: 0.42, ocean: 0.36, exotic: 0.4, toxic: 0.3, ice: 0.2 }, wide: [60, 85], edge: 0.35, hours: [4.3, 8.4], wind: 1, wet: 0.1, cover: 0, dark: 0, see: 130, danger: 0 }),
  halo: S({ id: 'halo', one: 'diamond dust', name: 'Diamond dust', what: 'Ice hangs glittering in still air and draws a ring round the sun, with a false sun to either side.', how: 'hour', on: { ice: 0.5 }, wide: [60, 85], edge: 0.35, hours: [7.5, 17], wind: 0.5, wet: 0.5, cover: 0, dark: 0, danger: 0 }),
  mirage: S({ id: 'mirage', one: 'a mirage', name: 'Mirage', what: 'Water on the plain, and sometimes a good deal more than water. None of it is there.', how: 'hour', on: { desert: 0.6 }, wide: [60, 85], edge: 0.35, hours: [10, 16.5], wind: 1, wet: 0, cover: 0, dark: 0, danger: 0 }),
  devils: S({ id: 'devils', one: 'dust devils', name: 'Dust devils', what: 'Little whirlwinds out for a walk. Step into one and it throws you over its shoulder.', how: 'hour', on: { desert: 0.5 }, wide: [50, 80], edge: 0.35, hours: [9.5, 17.5], wind: 4, wet: 0, cover: 0, dark: 0, danger: 0 }),
  bloom: S({ id: 'bloom', one: 'a spore bloom', name: 'Spore bloom', what: 'Everything that has been holding its breath all day lets go at dusk, and it glows.', how: 'hour', on: { toxic: 0.5, exotic: 0.45 }, wide: [60, 85], edge: 0.35, hours: [17, 23.5], wind: 1, wet: 0.8, cover: 0, dark: 0, see: 1500, top: 260, danger: 0 }),
  aurora: S({ id: 'aurora', one: 'an aurora', name: 'Aurora', what: 'Curtains of light toward the poles. Show it a lamp: H, and H again. It has manners.', how: 'hour', on: { terran: 0.5, ocean: 0.4, ice: 0.75, exotic: 0.6, toxic: 0.25 }, wide: [70, 100], edge: 0.35, hours: [19.3, 28.7], north: 0.42, wind: 0, wet: 0, cover: 0, dark: 0, danger: 0 }),
  meteors: S({ id: 'meteors', one: 'shooting stars', name: 'Meteor shower', what: 'Shooting stars, all from one corner of the sky. Now and then one gets all the way down.', how: 'hour', on: { terran: 0.3, ocean: 0.3, ice: 0.3, exotic: 0.3, desert: 0.35, toxic: 0.2, molten: 0.2 }, wide: [80, 110], edge: 0.3, hours: [20, 28], wind: 0, wet: 0, cover: 0, dark: 0, danger: 0 }),
  static: S({ id: 'static', one: 'charged dust', name: 'Charged dust', what: 'At sunrise and sunset the dust lifts off the ground and stands there, sparking. Jetpacks fill by themselves in it.', how: 'hour', on: { barren: 0.7 }, wide: [60, 85], edge: 0.35, hours: [16.9, 20.6], wind: 0, wet: 0.5, cover: 0, dark: 0, danger: 0 }),
  eclipse: S({ id: 'eclipse', one: 'an eclipse', name: 'Eclipse', what: 'The companion goes over the sun. Stars at noon, and every animal wrong about the time.', how: 'shadow', on: {}, wide: [70, 300], edge: 0.7, wind: 2, wet: 0, cover: 0, dark: 0, danger: 0 }),
};
export const IDS = Object.keys(SORTS) as WeatherId[];

/** One thing that happens, from beginning to end. */
export interface Event { id: WeatherId; sort: Sort; seed: number; /** Seconds: when it begins to gather, and when the last of it has gone. */ from: number; to: number; /** Middle of it half way through, what it turns about as it goes, and how fast, radians a second. */ mid: V3; axis: V3; spin: number; /** Radius, radians. */ r: number; /** How bad a one it is, 0.7 to 1. */ k: number; /** The dangerous ones are given names. */ name: string | null }

/** Seconds from one batch of fronts to the next, and how far off neighbouring ones begin, metres. */
const BATCH = 900, CELL = 46e3, LAND = 150e3;
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: V3): V3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
/** `v` turned about a unit axis. */
export function turn(v: V3, n: V3, a: number): V3 { const c = Math.cos(a), s = Math.sin(a), d = dot(v, n) * (1 - c), q = cross(n, v); return { x: v.x * c + q.x * s + n.x * d, y: v.y * c + q.y * s + n.y * d, z: v.z * c + q.z * s + n.z * d }; }
/** East and north where `p` is. */
export function rose(p: V3): [V3, V3] { const e = Math.abs(p.y) > 0.9995 ? { x: 1, y: 0, z: 0 } : unit({ x: p.z, y: 0, z: -p.x }); return [e, cross(p, e)]; }
/** Radians between two units. Chord and not arc cosine: that has no digits left at a few metres. */
const apart = (a: V3, b: V3) => 2 * Math.asin(Math.min(1, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 2));

/** Where the sun stands, axes of the planet. As `PlanetBody.spin` turns it. */
export function sunAt(d: Pick<PlanetDef, 'pos' | 'axis' | 'day' | 'phase'>, t: number): V3 { const l = Math.hypot(...d.pos) || 1; return turn({ x: -d.pos[0] / l, y: -d.pos[1] / l, z: -d.pos[2] / l }, { x: d.axis[0], y: d.axis[1], z: d.axis[2] }, -(((t / d.day) * TAU + d.phase) % TAU)); }
/** Hours, 0 to 24, as `hourAt` of steads/kit.ts has them. */
export function hourOf(d: PlanetDef, p: V3, t: number): number { const s = sunAt(d, t), h = ((Math.atan2(p.x, p.z) - Math.atan2(s.x, s.z)) / TAU) * 24 + 12; return ((h % 24) + 24) % 24; }

export interface Felt { e: Event; /** How much of it there is here, 0 to 1. */ k: number; /** Distance from its middle in its own radii. */ d: number }
/** When somebody at a place has it. */
export interface Visit { e: Event; /** Seconds on the sky's clock: the first of it, the height of it, the last of it. */ from: number; peak: number; to: number; /** How much of it at the height. */ k: number; /** Which quarter of the sky it comes out of, or null for what does not come from anywhere. */ out: string | null }
const QUARTER = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;

/** What it is like at one spot at one moment: everything the rest of the game needs to know. */
export interface Air {
  /** The most of what is going on, or null on a fine day. */ id: WeatherId | null; k: number;
  /** What falls, 0 to 1 each. */ rain: number; snow: number; hail: number; ash: number; acid: number; sand: number; ember: number; spores: number; glitter: number;
  /** Metres a second, and where to: a unit, level. */ wind: number; to: V3; /** Strikes a minute round about. */ bolts: number;
  /** Cloud and the dark under it, 0 to 1. */ cover: number; dark: number;
  /** How wet the ground is, and how much bow there is to be seen, 0 to 1; whether it is a double one. */ wet: number; bow: number; twice: boolean;
  /** How much of the sun is covered, 0 to 1, and by what: how far off its middle the companion stands, 0 dead on to 1 just touching, in two directions level with the ground: east and north. */ eclipse: number; shade: readonly [number, number];
  aurora: number; meteors: number; fog: number; halo: number; mirage: number; devils: number; static: number;
}
/** How cold it is, as far as rain is concerned: metres over the datum where it turns to snow. Winter brings that down, toward the poles to the sea. */
export function snowLine(d: PlanetDef, lat: number, year: number): number {
  if (d.type === 'ice') return -1e9; if (d.snowLine > 1e8 || d.type === 'desert' || d.type === 'toxic' || d.type === 'city') return 1e9;
  const a = Math.abs(lat), w = Math.cos((year - 0.875) * TAU), base = d.snowLine - smoothstep(0.62, 0.98, a) * (d.snowLine + 500); return base - Math.max(0, w) * (700 + 2900 * smoothstep(0.1, 0.75, a));
}
/** Leaves and grass through the year: a colour to turn them toward and how far, and how full of colour the rest is. All of it nothing at midsummer, which is how the worlds were painted. */
export interface Dress { tint: [number, number, number]; k: number; /** Bare boughs, 0 to 1. */ bare: number }
export function dressAt(d: PlanetDef, lat: number, year: number): Dress {
  const a = smoothstep(0.08, 0.5, Math.abs(lat)), bump = (at: number, w: number) => { const q = Math.abs(((year - at + 1.5) % 1) - 0.5); return 1 - smoothstep(0, w, q); }, spring = bump(0.08, 0.2), fall = bump(0.63, 0.17), cold = bump(0.88, 0.2);
  const mix = (...l: [readonly [number, number, number], number, number][]): Dress => { let n = 0; const t: [number, number, number] = [0, 0, 0]; let bare = 0; for (const [c, k, b] of l) { n += k; for (let i = 0; i < 3; i++) t[i]! += c[i]! * k; bare += b * k; } if (n > 0) for (let i = 0; i < 3; i++) t[i]! /= n; return { tint: t, k: saturate(n) * a, bare: saturate(bare) * a }; };
  switch (d.type) {
    // Every world has an autumn of its own: some burn red, some go yellow all at once.
    case 'terran': { const h = (hash32(d.seed, 0xfa11) % 100) / 100; return mix([[0.3, 0.5, 0.1], spring * 0.4, 0], [[lerp(0.62, 0.72, h), lerp(0.15, 0.4, h), 0.035], fall * 0.85, 0], [[0.27, 0.2, 0.13], cold * 0.75, 0.9]); }
    case 'ocean': return mix([[0.5, 0.44, 0.16], fall * 0.4, 0], [[0.1, 0.42, 0.12], spring * 0.3, 0]);
    case 'exotic': { const h = (hash32(d.seed, 0xfa12) % 100) / 100; return mix([[0.7, 0.25 + 0.3 * h, 0.55 - 0.4 * h], fall * 0.55, 0], [[0.2 + 0.4 * h, 0.35, 0.7], cold * 0.45, 0]); }
    case 'toxic': return mix([[0.55, 0.24, 0.1], fall * 0.45, 0], [[0.4, 0.5, 0.12], spring * 0.35, 0]);
    case 'desert': return mix([[0.25, 0.42, 0.12], spring * 0.5, 0]); default: return { tint: [0, 0, 0], k: 0, bare: 0 };
  }
}

/** All the weather of one world. Ask it about any place and any time, past or to come. */
export class Forecast {
  readonly R: number; private n: number; private m: number; private pool: [WeatherId, number][]; private days: WeatherId[]; private drift: number;
  /** Seconds between eclipses, or 0 for a world with no companion. */ readonly eclipses: number; private cells = new Map<string, Event | null>();
  /** `clock` is the seconds of play at the sky's zero: the year goes by that, as the economy has it. */
  constructor(readonly def: PlanetDef, public clock = 0) {
    const d = def, R = (this.R = d.radius), h = hash32(d.seed, 0x3ea7), on = (s: Sort) => s.on[d.type] ?? 0; this.n = Math.max(2, Math.round((R * Math.PI * 0.5) / CELL)); this.m = Math.max(1, Math.round((R * Math.PI * 0.5) / LAND));
    this.pool = IDS.filter((i) => SORTS[i].how === 'front' && on(SORTS[i]) > 0).map((i) => [i, on(SORTS[i])]); this.days = IDS.filter((i) => SORTS[i].how === 'hour' && on(SORTS[i]) > 0);
    this.drift = ((h % 628) / 100); this.eclipses = d.type !== 'gas' && d.type !== 'icegiant' && h % 5 < 2 ? d.day * (4 + (h % 4)) : 0;
  }
  year(p: V3, t: number) { return yearAt(this.def, p.y, this.clock + t); }

  /** The front of one cell and batch, if that has one. */
  private front(f: number, i: number, j: number, b: number): Event | null {
    const key = `${f}.${i}.${j}.${b}`; let e = this.cells.get(key); if (e !== undefined) return e; if (this.cells.size > 6000) this.cells.clear(); e = null;
    const r = new Rng(hash32(this.def.seed, 0xf407, f * 4096 + i * 64 + j, b));
    if (this.pool.length && r.chance(0.72)) {
      const id = r.weighted(this.pool), s = SORTS[id], c = faceDir(f, ((i + r.range(0.1, 0.9)) / this.n) * 2 - 1, ((j + r.range(0.1, 0.9)) / this.n) * 2 - 1, [0, 0, 0]), mid = { x: c[0], y: c[1], z: c[2] }, [east, north] = rose(mid);
      // Belts of wind, as on any world with weather: one way in the middle, the other toward the poles, and every storm a little of its own mind.
      const a = (Math.abs(mid.y) < 0.42 ? Math.PI : 0) + Math.sin(this.drift + mid.y * 5) * 0.5 + r.range(-0.5, 0.5), go = { x: east.x * Math.cos(a) + north.x * Math.sin(a), y: east.y * Math.cos(a) + north.y * Math.sin(a), z: east.z * Math.cos(a) + north.z * Math.sin(a) };
      const from = (b + r.next()) * BATCH, to = from + r.range(760, 1060), k = r.range(0.78, 1); e = { id, sort: s, seed: r.seed(), from, to, mid, axis: unit(cross(mid, go)), spin: r.range(...s.pace!) / this.R, r: (r.range(...s.wide) * 1e3) / this.R, k, name: s.danger > 1 ? properName(r) : null };
    }
    this.cells.set(key, e); return e;
  }
  /** What one stretch of country has on one local day, of the sorts that go by the hour. */
  private *day(f: number, i: number, j: number, t0: number, t1: number): Generator<Event> {
    const d = this.def, c = faceDir(f, ((i + 0.5) / this.m) * 2 - 1, ((j + 0.5) / this.m) * 2 - 1, [0, 0, 0]), mid0 = { x: c[0], y: c[1], z: c[2] }, hour0 = hourOf(d, mid0, 0);
    for (const id of this.days) {
      const s = SORTS[id], [h0, h1] = s.hours!, len = ((h1 - h0) / 24) * d.day, first = (((h0 - hour0 + 48) % 24) / 24) * d.day; if (s.north && Math.abs(c[1]) < s.north) continue;
      for (let q = Math.floor((t0 - first - len) / d.day); q <= Math.ceil((t1 - first) / d.day); q++) {
        const from = first + q * d.day; if (from > t1 || from + len < t0) continue; const r = new Rng(hash32(d.seed, 0xda75, f * 4096 + i * 64 + j, q, IDS.indexOf(id))); if (!r.chance(s.on[d.type]!)) continue;
        const [e, n] = rose(mid0), ja = r.range(-20e3, 20e3) / this.R, jb = r.range(-20e3, 20e3) / this.R, mid = unit({ x: mid0.x + e.x * ja + n.x * jb, y: mid0.y + e.y * ja + n.y * jb, z: mid0.z + e.z * ja + n.z * jb });
        yield { id, sort: s, seed: r.seed(), from, to: from + len, mid, axis: { x: 0, y: 1, z: 0 }, spin: 0, r: (r.range(...s.wide) * 1e3) / this.R, k: r.range(0.75, 1), name: null };
      }
    }
  }
  /** Squares of a grid with so many to an edge that come within `reach` metres of a place. */
  private squares(p: V3, n: number, size: number, reach: number): [number, number, number][] {
    const [e, f] = rose(p), q = Math.ceil(reach / (size * 0.55)), out: [number, number, number][] = [], had = new Set<number>();
    for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { const u = (a * size * 0.55) / this.R, v = (b * size * 0.55) / this.R, w = dirToFace(p.x + e.x * u + f.x * v, p.y + e.y * u + f.y * v, p.z + e.z * u + f.z * v), i = clamp(Math.floor(((w.u + 1) / 2) * n), 0, n - 1), j = clamp(Math.floor(((w.v + 1) / 2) * n), 0, n - 1), k = w.face * 65536 + i * 256 + j; if (!had.has(k)) { had.add(k); out.push([w.face, i, j]); } }
    return out;
  }
  /** Everything that could come within `reach` metres of a place between two times. Not for every frame: a list like this is good for some minutes and kilometres. */
  near(p: V3, t0: number, t1: number, reach = 60e3): Event[] {
    const out: Event[] = [];
    if (this.pool.length) for (const [f, i, j] of this.squares(p, this.n, CELL, reach + 62e3)) for (let b = Math.floor(t0 / BATCH) - 2; b <= Math.floor(t1 / BATCH); b++) { const e = this.front(f, i, j, b); if (e && e.to > t0 && e.from < t1 && this.closest(e, p, t0, t1) < reach / this.R + e.r) out.push(e); }
    if (this.days.length) for (const [f, i, j] of this.squares(p, this.m, LAND, 90e3)) for (const e of this.day(f, i, j, t0, t1)) if (apart(e.mid, p) < e.r) out.push(e);
    for (const e of this.shadows(t0, t1)) out.push(e); return out.sort((a, b) => a.from - b.from || a.seed - b.seed);
  }
  private closest(e: Event, p: V3, t0: number, t1: number) { let best = 9; const a = Math.max(t0, e.from), b = Math.min(t1, e.to); for (let i = 0; i <= 6; i++) best = Math.min(best, apart(middle(e, lerp(a, b, i / 6)), p)); return best; }
  /** Eclipses between two times. */
  shadows(t0: number, t1: number): Event[] {
    const E = this.eclipses; if (!E) return []; const out: Event[] = []; for (let q = Math.floor((t0 - 900) / E); q <= Math.ceil(t1 / E); q++) { const h = hash32(this.def.seed, 0xec11, q), at = (q + 0.5) * E + ((h % 1000) / 1000 - 0.5) * this.def.day, half = 560; if (at + half < t0 || at - half > t1) continue; out.push({ id: 'eclipse', sort: SORTS.eclipse, seed: h, from: at - half, to: at + half, mid: { x: 0, y: 1, z: 0 }, axis: { x: 0, y: 1, z: 0 }, spin: 0, r: 0, k: 1, name: null }); } return out;
  }
  /** How the companion stands to the sun for somebody: across and up, 1 is just touching, and how much of the sun that leaves covered. */
  private cast(e: Event, p: V3, t: number): { k: number; x: number; y: number } {
    const d = this.def, s = sunAt(d, t), up = dot(s, p); if (up < -0.05) return { k: 0, x: 9, y: 9 };
    const n = { x: d.axis[0], y: d.axis[1], z: d.axis[2] }, a = unit(cross(n, s)), b = cross(s, a), at = (e.from + e.to) / 2, X = -(t - at) * 0.0023, Y = ((e.seed >>> 10) % 1000) / 1000 * 1.1 - 0.55, wide = 300e3 / this.R, x = (X - dot(p, a)) / wide, y = (Y - dot(p, b)) / wide;
    return { k: smoothstep(1, 0.3, Math.hypot(x, y)), x, y };
  }
  /** How much of one thing there is at a place and moment. */
  felt(e: Event, p: V3, t: number): Felt {
    if (t < e.from || t > e.to) return { e, k: 0, d: 9 }; if (e.id === 'eclipse') { const c = this.cast(e, p, t); return { e, k: c.k, d: Math.hypot(c.x, c.y) }; }
    const d = apart(middle(e, t), p) / e.r; return { e, k: (1 - smoothstep(1 - e.sort.edge, 1, d)) * swell(e, t) * e.k, d };
  }
  /** What it is like. `list` from `near`; `h` metres over the datum. */
  at(list: readonly Event[], p: V3, t: number, h = 0): Air {
    const o: Air = { id: null, k: 0, rain: 0, snow: 0, hail: 0, ash: 0, acid: 0, sand: 0, ember: 0, spores: 0, glitter: 0, wind: 0, to: { x: 0, y: 0, z: 0 }, bolts: 0, cover: 0, dark: 0, wet: 0, bow: 0, twice: false, eclipse: 0, shade: [9, 9], aurora: 0, meteors: 0, fog: 0, halo: 0, mirage: 0, devils: 0, static: 0 };
    const d = this.def, cold = h > snowLine(d, p.y, this.year(p, t)), [east, north] = rose(p); let fx = 0, fy = 0, over = 0;
    // The air is never quite still: a light wind that wanders, and the fronts on top of it.
    if (d.atmosphere) { const a = this.drift + Math.sin(t / 913 + this.drift) * 0.9; fx = Math.cos(a) * 3; fy = Math.sin(a) * 3; }
    for (const e of list) {
      const s = e.sort; if (s.how === 'front') {
        const f = this.felt(e, p, t), k = f.k; if (k > 0.003) {
          over = Math.max(over, s.cover * k); const c = middle(e, t), go = unit(cross(e.axis, c)), w = s.wind * Math.sqrt(k); fx += dot(go, east) * w; fy += dot(go, north) * w; if (k > o.k) { o.k = k; o.id = e.id; }
          o.cover = Math.max(o.cover, s.cover * k); o.dark = Math.max(o.dark, s.dark * k); o.bolts += (s.bolts ?? 0) * k; const dry = d.type === 'desert' ? 0.25 : d.type === 'molten' ? 0 : 1, v = s.wet * saturate((k - 0.15) / 0.5) * dry;
          if (e.id === 'sand') o.sand = Math.max(o.sand, k); else if (e.id === 'ash' || (e.id === 'storm' && d.type === 'molten')) o.ash = Math.max(o.ash, saturate((k - 0.15) / 0.5) * 0.8); else if (e.id === 'ember') o.ember = Math.max(o.ember, k); else if (e.id === 'hail') { o.hail = Math.max(o.hail, saturate((k - 0.2) / 0.5)); o.rain = Math.max(o.rain, cold ? 0 : 0.3 * v); } else if (v > 0) { if (e.id === 'acid' || (d.type === 'toxic' && e.id === 'storm')) o.acid = Math.max(o.acid, v); else if (cold || e.id === 'snow' || e.id === 'blizzard') o.snow = Math.max(o.snow, v); else o.rain = Math.max(o.rain, v); }
        }
        // What it leaves behind: wet ground, and for a while drops in the air between here and there.
        if (s.wet > 0.3 && !cold && d.type !== 'molten' && d.type !== 'ice' && t < e.to + 420) { const gone = this.since(e, p, t); if (gone >= 0) { const b = (e.sort.wet * e.k) * (d.type === 'desert' ? 0.25 : 1); o.wet = Math.max(o.wet, b * Math.exp(-gone / 170)); if (e.id !== 'acid' && gone < 260) { const q = b * smoothstep(0, 20, gone) * smoothstep(260, 120, gone); if (q > o.bow) { o.bow = q; o.twice = e.seed % 3 === 0 || e.id === 'storm'; } } } }
      } else { const f = this.felt(e, p, t), k = f.k; if (k < 0.003) continue; if (e.id === 'eclipse') { const c = this.cast(e, p, t); if (k > o.eclipse) { o.eclipse = k; o.shade = [c.x, c.y]; } } else if (e.id === 'bloom') o.spores = Math.max(o.spores, k); else if (e.id === 'halo') o.glitter = o.halo = Math.max(o.halo, k); else if (e.id === 'fog') o.fog = Math.max(o.fog, k); else o[e.id as 'aurora'] = Math.max(o[e.id as 'aurora'], k); if (k > o.k && k > 0.1) { o.k = k; o.id = e.id; } }
    }
    // Under a storm nobody sees a mirage.
    const clear = 1 - saturate(over * 1.5); for (const k of ['halo', 'glitter', 'mirage', 'devils', 'fog'] as const) o[k] *= k === 'fog' ? 1 - 0.7 * (1 - clear) : clear; o.bow *= clear;
    o.wet = Math.max(o.wet, saturate(o.rain * 1.6), saturate(o.acid * 1.4), o.hail * 0.4); if (o.wind === 0) o.wind = Math.hypot(fx, fy); const w = o.wind || 1; o.to = { x: (east.x * fx + north.x * fy) / w, y: (east.y * fx + north.y * fy) / w, z: (east.z * fx + north.z * fy) / w }; return o;
  }
  /** Seconds since the last of a front left a place, or -1 if it is still here, or never was. */
  private since(e: Event, p: V3, t: number): number { const v = this.visit(e, p); return !v || t < v.to ? -1 : t - v.to; }
  private visits = new WeakMap<Event, { p: V3; v: Visit | null }>();
  /** When a place has it, or null if it goes by. */
  visit(e: Event, p: V3): Visit | null {
    const had = this.visits.get(e); if (had && apart(had.p, p) * this.R < 60) return had.v; let v: Visit | null = null; const ok = e.sort.how === 'front' ? 0.15 : 0.12, N = 36, step = (e.to - e.from) / N; let a = -1, b = -1, peak = e.from, most = 0;
    for (let i = 0; i <= N; i++) { const t = e.from + i * step, k = this.felt(e, p, t).k; if (k > ok) { if (a < 0) a = i; b = i; } if (k > most) { most = k; peak = t; } }
    if (a >= 0) { const edge = (i: number, j: number) => { let lo = e.from + i * step, hi = e.from + j * step; for (let q = 0; q < 7; q++) { const m = (lo + hi) / 2; if (this.felt(e, p, m).k > ok) lo = m; else hi = m; } return lo; }, from = a === 0 ? e.from : edge(a, a - 1), to = b === N ? e.to : edge(b, b + 1); v = { e, from, to, peak, k: most, out: e.sort.how === 'front' ? this.quarter(p, middle(e, from - 60)) : null }; }
    this.visits.set(e, { p: { x: p.x, y: p.y, z: p.z }, v }); return v;
  }
  /** Which way something lies from a place, in words. */
  quarter(p: V3, q: V3): string { const [e, n] = rose(p), a = Math.atan2(dot(q, e), dot(q, n)); return QUARTER[((Math.round(a / (TAU / 8)) % 8) + 8) % 8]!; }
  /** Everything a place will have between two times, in order. */
  ahead(p: V3, t0: number, t1: number): Visit[] { return this.near(p, t0, t1, 0).map((e) => this.visit(e, p)).filter((v): v is Visit => !!v && v.to > t0 && v.from < t1 && v.k > 0.3).sort((a, b) => a.from - b.from); }
  /** How full a barrel left out here is, 0 to 1, by the rain of the last day or so and the sun since. */
  barrel(p: V3, t: number, h = 0): number { let n = 0; for (const v of this.ahead(p, t - this.def.day * 1.3, t)) { const w = v.e.sort.wet * v.k; if (v.e.sort.how !== 'front' || w < 0.2 || v.e.id === 'ash' || v.e.id === 'ember') continue; n += (w * (Math.min(t, v.to) - v.from)) / 260; } void h; return saturate(n); }
}
/** Where the middle of it is. */
export function middle(e: Event, t: number): V3 { return e.spin ? turn(e.mid, e.axis, e.spin * (t - (e.from + e.to) / 2)) : e.mid; }
/** It gathers, and it blows itself out. */
export const swell = (e: Event, t: number) => { const q = e.sort.how === 'front' ? 110 : (e.to - e.from) * 0.16; return smoothstep(e.from, e.from + q, t) * smoothstep(e.to, e.to - q, t); };
export { YEAR };

const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** So many seconds of a world's day, as people say it. */
export function span(secs: number, day: number): string { const h = (secs / day) * 24; if (h < 0.4) return 'a few minutes'; if (h < 0.8) return 'half an hour'; if (h < 1.3) return 'an hour'; if (h < 12.5) return `${COUNT[Math.round(h)]} hours`; const d = Math.round(h / 24); return d < 1 ? 'half a day' : d === 1 ? 'a day' : `${COUNT[Math.min(12, d)]} days`; }
/** "7:40", on the local clock. */
export const clockOf = (h: number) => { const q = Math.round((h * 60) / 10) * 10 % 1440; return `${Math.floor(q / 60)}:${String(q % 60).padStart(2, '0')}`; };
