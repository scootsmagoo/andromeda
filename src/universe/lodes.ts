import * as THREE from 'three';
import { TAU, clamp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { cellsAround, tangents } from '../render/life-mesh';
import { ITEM } from './items';
import { explorable } from './sites';
import type { Terrain } from './terrain';
import type { PlanetDef, PlanetType } from './types';

/**
 * Where there is something worth digging up, what it is and how much of it: worked out from the planet's seed and its ground, so it is
 * the same for everybody. What the player has already taken is in the save, and grows back as if nobody had been (see `spent`).
 */

/** How ore turns up: running through a boulder, between layers, in lumps, as a stand of crystals, inside a hollow ball, and all at once. */
export type LodeForm = 'vein' | 'ledge' | 'nodule' | 'crystal' | 'geode' | 'mother';
export const FORM_NAME: Record<LodeForm, string> = { vein: 'vein', ledge: 'seam', nodule: 'nodules', crystal: 'crystals', geode: 'geode', mother: 'motherlode' };
/** Pieces each comes apart into. Never more than 24: whoever draws them counts on it. */
export const FORM_PIECES: Record<LodeForm, number> = { vein: 11, ledge: 10, nodule: 9, crystal: 9, geode: 10, mother: 22 };

export interface LodeSpec {
  /** Unique on its world, and always the same. */
  id: string; seed: number; form: LodeForm; ore: string; /** Whatever the ore is worth in all, roughly. */ units: number;
  /** Which of the shapes of its form, and how big against ordinary. */ variant: number; size: number;
  dir: THREE.Vector3; h: number; turn: number;
  /** 1 nearly always, 3 for a motherlode. */ tier: 1 | 2 | 3;
}
export const SHAPES = 2;

/** How often each ore turns up, against the others, and the shapes it comes in. */
const ORES: Record<string, { w: number; on?: Partial<Record<PlanetType, number>>; forms: readonly (readonly [LodeForm, number])[] }> = {
  iron: { w: 5, on: { molten: 7, ice: 2.5, exotic: 2 }, forms: [['vein', 3], ['ledge', 3], ['nodule', 2]] },
  copper: { w: 3.6, on: { ice: 1.6, ocean: 4.5 }, forms: [['vein', 3], ['nodule', 2], ['ledge', 1]] },
  silicate: { w: 3, on: { desert: 5.5, ice: 1.4, molten: 1.5 }, forms: [['ledge', 3], ['geode', 2], ['crystal', 1]] },
  frost: { w: 0, on: { ice: 7, barren: 1.6, terran: 0 }, forms: [['crystal', 4], ['geode', 1]] },
  sulphur: { w: 0, on: { molten: 6, toxic: 5, desert: 0.7 }, forms: [['crystal', 3], ['ledge', 2]] },
  titanium: { w: 2.4, on: { barren: 4 }, forms: [['vein', 3], ['nodule', 2]] },
  cobalt: { w: 1.6, on: { exotic: 3, toxic: 2.2 }, forms: [['nodule', 2], ['vein', 2], ['crystal', 1]] },
  gold: { w: 0.8, on: { molten: 1.4, desert: 1.2 }, forms: [['vein', 3], ['nodule', 1]] },
  uranium: { w: 0.7, on: { barren: 1.3, toxic: 1.4 }, forms: [['vein', 2], ['geode', 2]] },
  lumen: { w: 0.6, on: { ice: 1, exotic: 2.6, barren: 0.8 }, forms: [['crystal', 3], ['geode', 2]] },
  voidglass: { w: 0.16, on: { exotic: 0.9, barren: 0.26 }, forms: [['crystal', 2], ['geode', 1]] },
};
/** Only the better sorts come by the houseful. */
const GRAND: Record<string, number> = { iron: 0.6, copper: 1, titanium: 3, cobalt: 2.4, gold: 2, uranium: 1, lumen: 2, frost: 1, sulphur: 1, voidglass: 0.6 };
export const oresOf = (d: PlanetDef): [string, number][] => (explorable(d) ? Object.entries(ORES).map(([id, o]): [string, number] => [id, o.on?.[d.type] ?? o.w]).filter(([, w]) => w > 0) : []);

/** How much ore is in one: about so many credits' worth, so that a rich find is a small one. */
export function unitsOf(ore: string, tier: 1 | 2 | 3, rng: Rng) {
  const worth = ITEM[ore]!.worth;
  // Common stuff is worth stopping for because there is a lot of it; rare stuff because it is rare.
  const aim = [0, 165, 340, 1700][tier]! * rng.range(0.75, 1.3) * (worth / 34) ** 0.38;
  return clamp(Math.round(aim / worth), tier === 3 ? 10 : 4, tier === 3 ? 80 : 26);
}
/** What an ore and a form make between them, for anybody who wants one of their own: a cave, a crash site, somebody's garden. */
export function lodeOf(seed: number, ore: string, form: LodeForm, tier: 1 | 2 | 3 = 1): Omit<LodeSpec, 'id' | 'dir' | 'h' | 'turn'> {
  const rng = new Rng(seed ^ 0x10de);
  return { seed, form, ore, tier, units: unitsOf(ore, tier, rng), variant: rng.int(0, SHAPES - 1), size: form === 'mother' ? rng.range(0.92, 1.12) : [0, 0.86, 1.12, 1.3][tier]! * rng.range(0.92, 1.1) };
}
/** Some ore or other, as this world has them. For caves, which would otherwise have to know geology. */
export function anyLode(seed: number, d: PlanetDef, tier: 1 | 2 | 3 = 1) {
  const rng = new Rng(seed ^ 0x0a7e), bag = oresOf(d), ore = bag.length ? rng.weighted(tier > 1 ? bag.map(([id, w]) => [id, w * (ITEM[id]!.worth > 30 ? 2.5 : 1)] as const) : bag) : 'iron';
  return lodeOf(seed, ore, rng.weighted(ORES[ore]!.forms), tier);
}

/** One to a square this wide, more often than not. */
export const LODE_CELL = 88;
const CHANCE = 0.66, MOTHER = 0.011;

export class Lodes {
  private known = new Map<string, LodeSpec | null>();
  private bag: [string, number][];
  private grand: [string, number][];
  /** `taken` says where somebody has got there first: a town, a ruin, a colony. */
  constructor(readonly terrain: Terrain, private taken: (dir: THREE.Vector3) => boolean = () => false) {
    this.bag = oresOf(terrain.def);
    this.grand = this.bag.filter(([id]) => GRAND[id]).map(([id, w]) => [id, Math.sqrt(w) * GRAND[id]!]);
  }
  /** Those within `reach` metres of a direction. `most` limits how many new ones are looked into in one go; ask again for the rest. */
  around(dir: THREE.Vector3, reach: number, most = Infinity): { list: LodeSpec[]; more: boolean } {
    const list: LodeSpec[] = [], R = this.terrain.R;
    let more = false;
    if (!this.bag.length) return { list, more };
    for (const c of cellsAround(dir, R, LODE_CELL, reach, hash32(this.terrain.def.seed, 0x10de5))) {
      let s = this.known.get(c.key);
      if (s === undefined) {
        if (most-- <= 0) { more = true; continue; }
        s = this.found(c.key, c.dir, c.seed); this.known.set(c.key, s);
      }
      if (s && s.dir.distanceTo(dir) * R < reach) list.push(s);
    }
    if (this.known.size > 6000) this.known.clear();
    return { list, more };
  }
  private found(id: string, middle: THREE.Vector3, seed: number): LodeSpec | null {
    const rng = new Rng(seed);
    if (!rng.chance(CHANCE)) return null;
    const T = this.terrain, R = T.R, [e, f] = tangents(middle), p = new THREE.Vector3(), q = new THREE.Vector3(), H = (v: THREE.Vector3) => T.height(v.x, v.y, v.z);
    const mother = rng.chance(MOTHER / CHANCE) && this.grand.length > 0, ore = rng.weighted(mother ? this.grand : this.bag), form = mother ? 'mother' : rng.weighted(ORES[ore]!.forms), tier = mother ? 3 : rng.chance(0.22) ? 2 : 1, wide = mother ? 5 : 2;
    for (let i = 0; i < 3; i++) {
      p.copy(middle).multiplyScalar(R).addScaledVector(e, rng.range(-0.42, 0.42) * LODE_CELL).addScaledVector(f, rng.range(-0.42, 0.42) * LODE_CELL).normalize();
      const h = H(p);
      // On dry land, or on the shelf: not in the surf, and not where nobody will ever look.
      if ((T.def.ocean && h < 1.6 && (h > -4 || h < -140)) || (T.def.type === 'molten' && h < 6)) continue;
      const [x, z] = tangents(p), at = (a: number, b: number) => H(q.copy(p).multiplyScalar(R).addScaledVector(x, a).addScaledVector(z, b).normalize());
      const hs = [at(wide, 0), at(-wide, 0), at(0, wide), at(0, -wide)], low = Math.min(...hs, h), slope = Math.max(...hs, h) - low;
      if (slope > wide * (mother ? 0.7 : 1.1) || T.cityAt(p.x, p.y, p.z, 1.35) || this.taken(p)) continue;
      // On a slope it stands in the hill, not on stilts.
      return { ...lodeOf(seed, ore, form, tier), id, dir: p.clone(), h: h * 0.65 + low * 0.35, turn: rng.range(0, TAU) };
    }
    return null;
  }
}

// ---- What has been taken

/** By star, world and cell: when, on the clock of the purse, and which pieces are gone, as a set of bits. The oldest first. */
export type Mined = Record<string, [at: number, gone: number]>;
/** Seconds of play until there is more. Frost creeps back, seams are uncovered; a motherlode takes its time about it. */
export const REGROW = 45 * 60, REGROW_MOTHER = 4 * 3600, MINED_MOST = 260;
export function noteMined(all: Mined, key: string, clock: number, gone: number) {
  delete all[key];
  all[key] = [Math.round(clock), gone];
  const keys = Object.keys(all);
  for (let i = 0; i < keys.length - MINED_MOST; i++) delete all[keys[i]!];
}
/** Which pieces are gone, as bits, or 0 for a lode nobody has touched lately. */
export function minedBits(all: Mined, key: string, clock: number, form: LodeForm) {
  const m = all[key];
  if (!m) return 0;
  if (clock - m[0] > (form === 'mother' ? REGROW_MOTHER : REGROW)) { delete all[key]; return 0; }
  return m[1];
}
