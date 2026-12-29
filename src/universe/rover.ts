import * as THREE from 'three';
import { hash32, Rng } from '../core/rng';
import { clamp, type Rgb } from '../core/math';
import type { Site, SiteKind } from './sites';
import type { Terrain } from './terrain';
import { spend, wanting, type Outfit } from './bench';

/** The rover on paper: what can be done to it and what that takes, how it is remembered, and the old survey courses it can be raced round. */

// ---- Parts

export type RoverPart = 'motor' | 'tyres' | 'springs' | 'armour' | 'battery' | 'jets' | 'lights' | 'cutter' | 'gun' | 'winch';
type Needs = Readonly<Record<string, number>>;
export interface RoverUpgrade { id: RoverPart; name: string; note: string; gives(level: number): string; levels: readonly Needs[] }
const at = (l: readonly number[]) => (level: number) => l[Math.min(level, l.length - 1)]!, pc = (x: number) => `${Math.round((x - 1) * 100)}%`;
export const roverMotor = at([1, 1.22, 1.5]), roverTyre = at([1, 1.14, 1.3]), roverSpring = at([1, 1.12, 1.25]), roverHull = at([100, 150, 220]), roverBattery = at([1, 1.5, 2.2]), roverJets = at([1, 1.3, 1.7]), roverLamps = at([1, 1.6]), roverCut = at([1, 1.7, 2.8]), roverGun = at([0, 14, 24]), roverRope = at([42, 70]);
export const ROVER_PARTS: readonly RoverUpgrade[] = [
  { id: 'motor', name: 'Bigger motors', note: 'One in every wheel, so six of everything.', gives: (l) => `Pulls ${pc(roverMotor(l))} harder`, levels: [{ copper: 8, iron: 10, wiring: 2 }, { titanium: 10, cobalt: 6, coil: 1 }] },
  { id: 'tyres', name: 'Studded tyres', note: 'For ice, and for people who brake late.', gives: (l) => `Holds ${pc(roverTyre(l))} better`, levels: [{ iron: 8, sulphur: 2, scrapmetal: 4 }, { titanium: 8, chitin: 3, resin: 2 }] },
  { id: 'springs', name: 'Long springs', note: 'Lands like a cat. A heavy cat.', gives: (l) => `Lands ${pc(1 + l * 0.35)} softer`, levels: [{ iron: 12, copper: 4 }, { titanium: 9, cobalt: 4 }] },
  { id: 'armour', name: 'Side plates', note: 'It will still be scratched. It will mind less.', gives: (l) => `Hull of ${roverHull(l)}`, levels: [{ iron: 14, scrapmetal: 6 }, { titanium: 14, chitin: 2, cobalt: 4 }] },
  { id: 'battery', name: 'Second battery', note: 'Where a sensible person would put lunch.', gives: (l) => `Rushes ${pc(roverBattery(l))} longer`, levels: [{ copper: 8, powercell: 1 }, { cobalt: 8, powercell: 3, gold: 2 }] },
  { id: 'jets', name: 'Jump jets', note: 'All rovers can jump. This is about how far.', gives: (l) => `Jumps ${pc(roverJets(l))} harder`, levels: [{ titanium: 6, fuelcan: 1, copper: 6 }, { titanium: 14, coil: 1, fuelcan: 2 }] },
  { id: 'lights', name: 'Lamp bar', note: 'Four more eyes, on the roof.', gives: () => 'Lights the way much further ahead', levels: [{ silicate: 10, copper: 6, wiring: 1 }] },
  { id: 'cutter', name: 'Roof cutter lens', note: 'The one on your wrist, but it has been eating.', gives: (l) => `Cuts ${pc(roverCut(l))} faster`, levels: [{ silicate: 10, titanium: 6, circuit: 1 }, { lumen: 5, cobalt: 6, powercell: 1 }] },
  { id: 'gun', name: 'Roof gun', note: 'Two barrels, in case one is shy.', gives: (l) => `${roverGun(l)} damage a shot`, levels: [{ titanium: 8, circuit: 2, scrapmetal: 6 }, { cobalt: 8, uranium: 3, coil: 1 }] },
  { id: 'winch', name: 'Longer cable', note: 'More of it than you would think fits.', gives: (l) => `Reaches ${roverRope(l)} m`, levels: [{ iron: 10, fibre: 6, wiring: 1 }] },
];
export const roverPart = (id: RoverPart) => ROVER_PARTS.find((p) => p.id === id)!;

export interface Paint { id: string; name: string; main: Rgb; alt: Rgb; trim: Rgb; /** Golds needed on the survey courses. */ golds?: number }
/** Linear colours. The first is what it comes in, and goes with the ship and the android. */
export const PAINTS: readonly Paint[] = [
  { id: 'cream', name: 'Ship cream', main: [0.6, 0.575, 0.52], alt: [0.055, 0.058, 0.064], trim: [0.72, 0.36, 0.08] },
  { id: 'signal', name: 'Signal orange', main: [0.62, 0.17, 0.025], alt: [0.05, 0.05, 0.055], trim: [0.6, 0.58, 0.53] },
  { id: 'moss', name: 'Moss', main: [0.13, 0.19, 0.085], alt: [0.045, 0.05, 0.042], trim: [0.62, 0.42, 0.09] },
  { id: 'deep', name: 'Deep blue', main: [0.035, 0.1, 0.24], alt: [0.05, 0.053, 0.06], trim: [0.62, 0.6, 0.55] },
  { id: 'oxide', name: 'Old oxide', main: [0.28, 0.065, 0.035], alt: [0.06, 0.05, 0.045], trim: [0.52, 0.45, 0.34] },
  { id: 'coal', name: 'Coal', main: [0.045, 0.046, 0.05], alt: [0.02, 0.02, 0.022], trim: [0.58, 0.12, 0.02] },
  { id: 'gold', name: 'Survey gold', main: [0.62, 0.34, 0.07], alt: [0.05, 0.045, 0.04], trim: [0.65, 0.62, 0.56], golds: 3 },
];

// ---- What is remembered

export type Medal = 0 | 1 | 2 | 3;
export interface Stowed { kind: 'crate' | 'barrel' | 'keg'; seed: number; tier: 1 | 2 | 3; table?: string }
export interface RoverSave {
  parts: Record<RoverPart, number>; paint: number;
  /** 0 to 1. At nothing it is a wreck. */ hull: number;
  /** Where it stands, or null when it is in the ship. */
  at: { star: string; planet: number; p: [number, number, number]; q: [number, number, number, number] } | null;
  rack: Stowed[];
  /** By site: best time in seconds and the medal for it. */
  races: Record<string, { best: number; medal: Medal }>;
  /** Metres driven, longest time off the ground, longest jump. */
  far: number; air: number; jump: number;
  /** Which roof tool is out. */ tool: RoofTool; inside: boolean;
}
export type RoofTool = 'cutter' | 'winch' | 'gun';
const bare = (): RoverSave['parts'] => ({ motor: 0, tyres: 0, springs: 0, armour: 0, battery: 0, jets: 0, lights: 0, cutter: 0, gun: 0, winch: 0 });
export const freshRover = (): RoverSave => ({ parts: bare(), paint: 0, hull: 1, at: null, rack: [], races: {}, far: 0, air: 0, jump: 0, tool: 'cutter', inside: false });
/** The one in a purse, made good where an older game knew nothing about it. */
export function roverOf(purse: { rover?: RoverSave }): RoverSave {
  const r = purse.rover;
  if (r && (r as { ok?: boolean }).ok !== undefined) return r;
  const x = { ...freshRover(), ...r, parts: { ...bare(), ...r?.parts } };
  // Known to be whole, without a mark in the file.
  Object.defineProperty(x, 'ok', { value: true, enumerable: false });
  return (purse.rover = x);
}
export const golds = (r: RoverSave) => Object.values(r.races).filter((x) => x.medal === 3).length;

/** A purse, as far as this bench cares. */
export type RoverOutfit = Outfit & { rover?: RoverSave };
export const roverNeeds = (o: RoverOutfit, id: RoverPart): Needs | null => roverPart(id).levels[roverOf(o).parts[id]] ?? null;
export const whyNotFit = (o: RoverOutfit, id: RoverPart) => { const n = roverNeeds(o, id); return n ? wanting(o, n) : 'As good as it gets'; };
export function fitPart(o: RoverOutfit, id: RoverPart): boolean {
  const n = roverNeeds(o, id);
  if (!n || !spend(o, n)) return false;
  roverOf(o).parts[id]++;
  return true;
}
/** Scrap to put a tenth of the hull right, and to build it again from nothing. */
export const MEND = { scrap: 1, by: 0.2 }, REBUILD: Needs = { scrapmetal: 6 };

// ---- Races

export interface Gate { dir: THREE.Vector3; h: number; /** Which way through, planet axes. */ way: THREE.Vector3; wide: number }
export interface Course { site: string; seed: number; name: string; /** The beacon it starts from. */ post: THREE.Vector3; postH: number; gates: Gate[]; long: number; /** Seconds for gold, silver and bronze. */ par: readonly [number, number, number] }
const RACES: Partial<Record<SiteKind, number>> = { ruin: 0.6, shrine: 0.6, outpost: 0.75, bones: 0.6, wreck: 0.5, pod: 0.5, geyser: 0.45, grove: 0.4, camp: 0.25 };
/** Whether the surveyors, who had been out here a long time, laid a course round a place. */
export const raced = (s: Pick<Site, 'seed' | 'kind'>) => (hash32(s.seed, 0x4ace) % 1000) / 1000 < (RACES[s.kind] ?? 0);

/** The steepest rise a course may have in it: about 23 degrees. */
const STEEP = 0.42;

/** Lays the gates out: a loop past a site, over the kindest ground there is without making it dull. */
export function course(s: Site, T: Terrain): Course | null {
  const rng = new Rng(s.seed ^ 0x4ace), R = T.R, H = (v: THREE.Vector3) => T.height(v.x, v.y, v.z), wet = !!T.def.ocean, V = () => new THREE.Vector3();
  const up = s.dir, e = V().set(0, 1, 0); if (Math.abs(up.y) > 0.9) e.set(1, 0, 0); e.cross(up).normalize(); const f = V().crossVectors(up, e);
  const spot = (x: number, z: number) => V().copy(up).multiplyScalar(R).addScaledVector(e, x).addScaledVector(f, z).normalize();
  const steep = (x: number, z: number) => { const h = H(spot(x, z)); return [Math.hypot(H(spot(x + 7, z)) - H(spot(x - 7, z)), H(spot(x, z + 7)) - H(spot(x, z - 7))) / 14, h] as const; };
  const n = rng.int(8, 11), spin = rng.chance(0.5) ? 1 : -1, a0 = rng.range(0, 6.283), off = s.radius + 34, ring = rng.range(150, 230), pts: { x: number; z: number; h: number }[] = [];
  const cx = Math.cos(a0) * (off + ring), cz = Math.sin(a0) * (off + ring), wild = Array.from({ length: 3 }, () => [rng.range(0, 6.283), rng.range(0.06, 0.24)] as const);
  for (let i = 0; i < n; i++) {
    const a = a0 + Math.PI + spin * (i / n) * Math.PI * 2; let best: (typeof pts)[number] | null = null, cost = Infinity;
    for (let k = 0; k < 7; k++) {
      const r = ring * (1 + wild.reduce((q, [p, v], j) => q + v * Math.sin(a * (j + 2) + p), 0) * 1.1 + (k ? rng.range(-0.22, 0.22) : 0)), b = a + (k ? rng.range(-0.12, 0.12) : 0), x = cx + Math.cos(b) * r, z = cz + Math.sin(b) * r, [g, h] = steep(x, z);
      if (Math.hypot(x, z) < s.radius + 16) continue;
      const c = g * 1.6 + (wet && h < 2.5 ? 50 : 0) + (T.def.type === 'molten' && h < 8 ? 50 : 0) + (T.cityAt(...spot(x, z).toArray(), 1.5) ? 80 : 0) + k * 0.02;
      if (c < cost) { cost = c; best = { x, z, h }; }
    }
    if (!best || cost > 2) return null;
    pts.push(best);
  }
  // Nothing between two gates that six wheels in snow could not get up.
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!, m = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 9), step = Math.hypot(q.x - p.x, q.z - p.z) / m; for (let k = 1, h = p.h; k <= m; k++) { const g = H(spot(p.x + ((q.x - p.x) * k) / m, p.z + ((q.z - p.z) * k) / m)); if (g - h > step * STEEP) return null; h = g; } }
  let long = 0, climb = 0, bend = 0;
  const gates = pts.map((p, i): Gate => {
    const q = pts[(i + 1) % n]!, o = pts[(i + n - 1) % n]!, dir = spot(p.x, p.z), way = V().copy(e).multiplyScalar(q.x - o.x).addScaledVector(f, q.z - o.z);
    const l = Math.hypot(q.x - p.x, q.z - p.z); long += l; climb += Math.max(0, q.h - p.h);
    const t1 = Math.atan2(p.z - o.z, p.x - o.x), t2 = Math.atan2(q.z - p.z, q.x - p.x); bend += Math.abs(Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1)));
    return { dir, h: H(dir), way: way.addScaledVector(dir, -way.dot(dir)).normalize(), wide: 9 };
  });
  const heavy = 0.95 * clamp(1.12 - T.def.gravity * 0.012, 0.95, 1.1), cold = T.def.type === 'ice' ? 1.12 : T.def.type === 'desert' ? 1.05 : 1, gold = (long / 21.5 + climb * 0.055 + bend * 0.75 + 3) * heavy * cold;
  // The beacon is a little way back from the first gate, and the line runs through it.
  const g0 = gates[0]!, post = V().copy(g0.dir).multiplyScalar(R).addScaledVector(g0.way, -20).addScaledVector(V().crossVectors(g0.dir, g0.way), 6).normalize();
  return { site: s.id, seed: s.seed, name: s.name, post, postH: H(post), gates, long, par: [Math.round(gold), Math.round(gold * 1.22), Math.round(gold * 1.6)] };
}
export const medalFor = (t: number, par: Course['par']): Medal => (t <= par[0] ? 3 : t <= par[1] ? 2 : t <= par[2] ? 1 : 0);
export const MEDAL = ['No medal', 'Bronze', 'Silver', 'Gold'] as const;
/** What the beacon still has to give away, the first time each medal is earned. */
export const PRIZE: readonly { credits: number; items: readonly (readonly [string, number])[] }[] = [{ credits: 0, items: [] }, { credits: 150, items: [['scrapmetal', 4], ['copper', 6]] }, { credits: 350, items: [['circuit', 2], ['titanium', 6]] }, { credits: 800, items: [['coil', 1], ['gold', 3], ['shard', 1]] }];
export const clockOf = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// ---- Showing off

/** What is said about a stunt, now and then. */
const SAID = {
  air: ['Briefly an aircraft', 'The wheels have asked what happened', 'That was mostly sky', 'Gravity sends its regards'],
  far: ['The ground was over there', 'Nobody measured, but it was far', 'You could have walked under that'],
  roll: ['All the way round', 'The other way up is also a way up', 'The coffee did not make it'],
  tight: ['Sideways is a direction', 'The tyres would like a word'],
} as const;
export function remark(kind: keyof typeof SAID, n: number) { const l = SAID[kind]; return l[n % l.length]!; }
