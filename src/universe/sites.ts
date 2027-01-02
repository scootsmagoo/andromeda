import * as THREE from 'three';
import { cellsAround, tangents } from '../render/life-mesh';
import { dirToFace, faceDir } from './cubesphere';
import { Rng, hash32 } from '../core/rng';
import { properName } from './names';
import type { Terrain } from './terrain';
import type { PlanetDef, PlanetType } from './types';

/**
 * Places worth walking to, away from towns. Which there are, and where, comes from the planet's seed and its ground alone,
 * so a site is the same for everybody and nothing about it is stored until somebody has done something there.
 */

export type SiteKind =
  /** Left by the surveyors. */
  | 'ruin' | 'shrine'
  /** Under the ground, or full of whatever dug it. */
  | 'cave' | 'nest'
  /** People, or what is left of their plans. */
  | 'camp' | 'wreck' | 'outpost' | 'pod'
  /** The world showing off. */
  | 'geyser' | 'bones' | 'grove'
  /** Under the sea. */
  | 'reef' | 'sunken' | 'deep' | 'dome';

export interface SiteRule {
  /** What it is called before anybody has been there, and after. */
  hint: string; name(rng: Rng): string;
  /** Metres of ground it takes up, from the middle. */
  radius: number;
  /** Slope it will stand for: rise over run. */
  slope: readonly [number, number];
  /** On the sea bed, between these many metres down. Everything else keeps its feet dry. */
  wet?: readonly [number, number];
  weight: number; worlds?: Partial<Record<PlanetType, number>>;
}
const pick = (l: readonly string[]) => (rng: Rng) => rng.pick(l);
const of = (l: readonly string[]) => (rng: Rng) => `${properName(rng)} ${rng.pick(l)}`;
export const SITE: Record<SiteKind, SiteRule> = {
  ruin: { hint: 'Old stonework', name: of(['Halls', 'Court', 'Stair', 'Observatory', 'Archive', 'Terraces']), radius: 60, slope: [0, 0.2], weight: 1.5 },
  shrine: { hint: 'Humming stones', name: of(['Circle', 'Stones', 'Shrine', 'Lamps']), radius: 22, slope: [0, 0.25], weight: 1.2 },
  cave: { hint: 'Hollow ground', name: of(['Cave', 'Deep', 'Hollow', 'Caverns', 'Sink']), radius: 26, slope: [0.02, 0.75], weight: 2.2 },
  nest: { hint: 'Creatures moving', name: of(['Nest', 'Warren', 'Brood']), radius: 34, slope: [0, 0.35], weight: 1.1, worlds: { barren: 0.5, molten: 0.3, ice: 0.7 } },
  camp: { hint: 'Heat and voices', name: of(['Camp', 'Hideout', 'Landing', 'Post']), radius: 42, slope: [0, 0.18], weight: 1.5 },
  wreck: { hint: 'A lot of metal', name: (rng) => `Wreck of the ${properName(rng)}`, radius: 46, slope: [0, 0.3], weight: 1.4 },
  outpost: { hint: 'Weak radio', name: of(['Station', 'Survey', 'Relay', 'Outpost']), radius: 38, slope: [0, 0.16], weight: 1.2 },
  pod: { hint: 'Distress beacon', name: pick(['Escape pod', 'Drop pod', 'Supply drop']), radius: 12, slope: [0, 0.4], weight: 1.1 },
  geyser: { hint: 'Hot ground', name: of(['Springs', 'Geysers', 'Vents']), radius: 40, slope: [0, 0.16], weight: 0.8, worlds: { barren: 0.2, desert: 0.7, molten: 1.6, ice: 1.4 } },
  bones: { hint: 'Giant bones', name: of(['Bones', 'Ribs', 'Rest']), radius: 48, slope: [0, 0.2], weight: 0.7, worlds: { barren: 0.5, molten: 0.3 } },
  reef: { hint: 'Colour in the water', name: of(['Reef', 'Shoals', 'Gardens']), radius: 60, slope: [0, 0.4], weight: 1.6, wet: [9, 45] },
  sunken: { hint: 'Sunken metal', name: (rng) => `The ${properName(rng)}, sunk`, radius: 50, slope: [0, 0.4], weight: 1.4, wet: [18, 140] },
  deep: { hint: 'Deep water', name: of(['Trench', 'Deep', 'Drop', 'Blue']), radius: 80, slope: [0, 0.6], weight: 0.9, wet: [45, 260] },
  dome: { hint: 'Lights below', name: of(['Dome', 'Station', 'Halls']), radius: 46, slope: [0, 0.3], weight: 0.9, wet: [25, 120] },
  grove: { hint: 'Glowing trees', name: of(['Grove', 'Garden', 'Glade']), radius: 36, slope: [0, 0.25], weight: 0.9 },
};
export const SITE_KINDS = Object.keys(SITE) as SiteKind[];

export interface Site {
  /** Unique on its world, and always the same. */
  id: string; kind: SiteKind; seed: number; name: string; hint: string; radius: number;
  /** Which way is up there, planet axes: `dir * (R + h)` is its middle, on the ground. */
  dir: THREE.Vector3; h: number;
  /** Its own turn about up. For a cave the way in faces downhill. */
  turn: number;
  /** 1 nearly everywhere, 3 once in a while: how hard, and how much is there. */
  tier: 1 | 2 | 3;
}

/** One site to a square this wide, or none. */
export const SITE_CELL = 2400;
/** Whether a world has sites at all. */
export const explorable = (d: PlanetDef) => !d.rubble && d.type !== 'gas' && d.type !== 'icegiant' && d.type !== 'city';

/** Finds sites, and remembers the ones it has found. `kinds` limits it to those somebody knows how to build. */
export class Sites {
  private known: Map<string, Site | null>;
  /** What has been found on a world, for everybody who asks with the same kinds in mind: there are half a dozen of them. */
  private static all = new WeakMap<Terrain, Map<string, Map<string, Site | null>>>();
  private bag: [SiteKind, number][]; private sea: [SiteKind, number][];
  constructor(readonly terrain: Terrain, kinds: readonly SiteKind[] = SITE_KINDS) {
    const d = terrain.def;
    this.sea = explorable(d) && d.ocean ? kinds.filter((k) => SITE[k].wet).map((k): [SiteKind, number] => [k, SITE[k].weight]) : [];
    this.bag = explorable(d) ? kinds.filter((k) => !SITE[k].wet).map((k): [SiteKind, number] => [k, SITE[k].weight * (SITE[k].worlds?.[d.type] ?? 1)]) : [];
    const key = `${this.sea.join()}|${this.bag.join()}`; let w = Sites.all.get(terrain); if (!w) Sites.all.set(terrain, (w = new Map())); let k = w.get(key); if (!k) w.set(key, (k = new Map())); this.known = k;
  }
  /** Those within `reach` metres of a direction, nearest first. */
  around(dir: THREE.Vector3, reach: number): Site[] {
    if (!this.bag.length && !this.sea.length) return [];
    const R = this.terrain.R, out: Site[] = [];
    for (const c of cellsAround(dir, R, SITE_CELL, reach, hash32(this.terrain.def.seed, 0x517e))) {
      let s = this.known.get(c.key);
      if (s === undefined) { s = this.found(c.key, c.dir, c.seed); this.known.set(c.key, s); }
      if (s && s.dir.distanceTo(dir) * R < reach) out.push(s);
    }
    if (this.known.size > 4000) this.known.clear();
    return out.sort((a, b) => a.dir.distanceToSquared(dir) - b.dir.distanceToSquared(dir));
  }
  /** Squares along one edge of a face of the world. */
  get across() { return Math.max(1, Math.ceil((this.terrain.R * Math.PI * 0.5) / SITE_CELL)); }
  /** Which square a direction is in: the id of whatever is there. */
  cellOf(d: { x: number; y: number; z: number }) {
    const n = this.across, c = dirToFace(d.x, d.y, d.z), at = (u: number) => Math.min(n - 1, Math.max(0, Math.floor(((u + 1) / 2) * n)));
    return `${c.face}.${at(c.u)}.${at(c.v)}`;
  }
  /** The same site again from nothing but its id, wherever on the world that is. `want` turns down the wrong kinds before any real work is done. */
  byId(id: string, want?: (k: SiteKind) => boolean): Site | null {
    const was = this.known.get(id);
    if (was !== undefined) return was && (!want || want(was.kind)) ? was : null;
    const [face, i, j] = id.split('.').map(Number) as [number, number, number], n = this.across;
    if (!(face >= 0 && face < 6 && i >= 0 && i < n && j >= 0 && j < n) || (!this.bag.length && !this.sea.length)) return null;
    const dir = new THREE.Vector3(...faceDir(face, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1, [0, 0, 0])), s = this.found(id, dir, hash32(hash32(this.terrain.def.seed, 0x517e), face, i, j), want);
    if (s || !want) this.known.set(id, s);
    return s;
  }
  /** Whether this world could have any of a kind at all. */
  has(kind: SiteKind) { return [...this.bag, ...this.sea].some(([k, w]) => k === kind && w > 0); }
  private found(id: string, middle: THREE.Vector3, seed: number, want?: (k: SiteKind) => boolean): Site | null {
    const rng = new Rng(seed), T = this.terrain, R = T.R;
    if (!rng.chance(0.82)) return null;
    // A cell with its middle in the water has something in the water, or nothing.
    const wet = !!T.def.ocean && T.height(middle.x, middle.y, middle.z) < -4;
    if (wet ? !this.sea.length : !this.bag.length) return null;
    const kind = rng.weighted(wet ? this.sea : this.bag);
    if (want && !want(kind)) return null;
    const rule = SITE[kind], [lo, hi] = rule.slope, [e, f] = tangents(middle), p = new THREE.Vector3(), q = new THREE.Vector3(), H = (v: THREE.Vector3) => T.height(v.x, v.y, v.z);
    let best: { dir: THREE.Vector3; h: number; down: number } | null = null, cost = 0.12;
    for (let i = 0; i < 9; i++) {
      p.copy(middle).multiplyScalar(R).addScaledVector(e, rng.range(-0.33, 0.33) * SITE_CELL).addScaledVector(f, rng.range(-0.33, 0.33) * SITE_CELL).normalize();
      const h = H(p);
      if ((rule.wet ? h > -rule.wet[0] || h < -rule.wet[1] : T.def.ocean && h < 6) || (T.def.type === 'molten' && h < 8) || T.cityAt(p.x, p.y, p.z, 1.9)) continue;
      const [x, z] = tangents(p), r = Math.max(8, rule.radius * 0.6), at = (a: number) => H(q.copy(p).multiplyScalar(R).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r).normalize());
      const gx = (at(0) - at(Math.PI)) / (2 * r), gz = (at(Math.PI / 2) - at(-Math.PI / 2)) / (2 * r), s = Math.hypot(gx, gz), rough = Math.abs((at(0) + at(Math.PI) + at(Math.PI / 2) + at(-Math.PI / 2)) / 4 - h) / r;
      const c = Math.max(0, lo - s, s - hi) + rough * 0.25 + (kind === 'cave' ? Math.max(0, 0.3 - s) * 0.1 : s * 0.1);
      if (s <= hi * 1.2 && c < cost) { cost = c; best = { dir: p.clone(), h, down: Math.atan2(-gx, gz) }; }
    }
    if (!best) return null;
    return { id, kind, seed, name: rule.name(new Rng(seed ^ 0x4a3e)), hint: rule.hint, radius: rule.radius, dir: best.dir, h: best.h, turn: kind === 'cave' ? best.down : rng.range(0, Math.PI * 2), tier: rng.weighted([[1, 6], [2, 3], [3, 1]] as const) };
  }
}
