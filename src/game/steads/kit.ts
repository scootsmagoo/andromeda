import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { livery } from '../../render/stationkit';
import { FACTIONS } from '../../universe/civ';
import { cultureOf, type Culture } from '../../universe/culture';
import { PEOPLES } from '../../universe/peoples';
import type { Site } from '../../universe/sites';
import type { Stead, SteadKind } from '../../universe/steads';
import type { PlanetDef } from '../../universe/types';
import { landing, type Act, type Ctx, type Layer, type Place } from '../field';
import { OpenPlace, V, type Soul } from '../places/open';
import { regardOf, type Regard } from './regard';

/**
 * What everybody who builds something on the roll of a world (universe/steads.ts) goes by.
 *
 * A kind of stead is a folder here named after it, whose index.ts default-exports a `SteadMaker`. It is fetched the first time somebody is
 * on a world that has one, and a stead is made when the player comes within `reach` of its edge. Something that goes on all over a world
 * (weather, ships at sea, caravans) is a folder in layers/, whose index.ts default-exports a `WorldLayer`. Nothing has to be registered.
 */
export type SteadMaker = (stead: Stead, body: PlanetBody, c: Ctx) => Place;
export interface WorldLayer { /** Worlds it has any business on. */ suits(d: PlanetDef): boolean; make(body: PlanetBody, c: Ctx): Layer }

/** A stead is a `Site` as far as what remembers, names and enters it is concerned: `c.has(asSite(s), 'word')`, `c.enter(room, asSite(s))`. */
export const asSite = (s: Stead) => s as unknown as Site;
/** Where the empty house of a stead stands, for whoever else wants ground beside one: set by the layer that builds it. */
export const LOTS = new WeakMap<PlanetBody, (s: Stead) => THREE.Vector3 | null>();
/** Hours of a local day, 0 to 24, where the stead is: 6 is sunrise, 12 noon, 18 sunset, whatever the length of the day. */
export function hourAt(body: PlanetBody, dir: THREE.Vector3): number {
  const s = sun.copy(body.sunDir).applyQuaternion(inv.copy(body.quat).invert()), a = Math.atan2(dir.x, dir.z), b = Math.atan2(s.x, s.z), h = ((a - b) / (Math.PI * 2)) * 24 + 12; return ((h % 24) + 24) % 24;
}
const HAILED = new Map<string, number>();
const sun = new THREE.Vector3(), inv = new THREE.Quaternion();

/**
 * A stead in the open, built in slices: the patch of ground, mesh, lamps, fires, people, boxes to bump into and talk of `OpenPlace`
 * (read places/open.ts), and what every stead has besides: its world's culture and what the place thinks of the player.
 */
export abstract class SteadPlace extends OpenPlace {
  readonly culture: Culture; readonly regard: Regard; readonly rng: Rng;
  constructor(readonly stead: Stead, body: PlanetBody, c: Ctx) {
    const f = stead.town ? FACTIONS[stead.town.faction] : body.def.folk != null ? FACTIONS[body.def.folk] : null, P = stead.people ? PEOPLES[stead.people] : null, L = livery(f ?? null);
    super(asSite(stead), body, c, L, { paint: [L.main, L.alt, L.trim].map((q) => [q[0] * 0.8, q[1] * 0.8, q[2] * 0.8] as Rgb), trim: L.trim, light: (P?.light[0] ?? [1, 0.74, 0.45]) as Rgb, ...(P ? { cloth: P.cloth.slice(0, 3).map((q) => [q[0], q[1], q[2]] as Rgb) } : {}) });
    this.rng = new Rng(hash32(stead.seed, 0x5ead)); this.culture = cultureOf(body.def); this.regard = regardOf(c, stead, body);
  }
  /** Whether to be called to on the way in: not if one was only round the corner. True once, and then not for most of a day. */
  protected hail(): boolean { const k = `${this.c.star}${this.stead.id}${this.body.def.seed}`, was = HAILED.get(k), now = this.c.time; HAILED.set(k, now); return was === undefined || now - was > Math.max(600, this.body.def.day * 0.6) || now < was; }
  private wedge = false;
  /** Besides its own ground, a wedge without trees from where a ship is set down: the first look is of the place, and not of a wood with a place in it. */
  protected override clear(list: Parameters<OpenPlace['clear']>[0]) { super.clear(list); if (this.wedge || !this.body.def.atmosphere) return; this.wedge = true; this.later(() => { const p = this.seat.local(V().copy(landing(asSite(this.stead), this.body) as unknown as THREE.Vector3).setLength(this.body.def.radius + this.stead.h), V()), d = Math.hypot(p.x, p.z) || 1, out: typeof list = [{ x: p.x, z: p.z, r: 17, tall: true }]; for (let t = d - 20; t > this.stead.radius * 0.45; t -= 15) out.push({ x: (p.x / d) * t, z: (p.z / d) * t, r: 13 + (d - t) * 0.17, tall: true }); super.clear(out); }); }
  /** Somebody standing about. `folk.ts` has people with a day of their own. */ override add(s: Partial<Soul> & { pos: THREE.Vector3; seed: number }): Soul { return super.add(s); }
  /** Hours, local. */ get hour() { return hourAt(this.body, this.stead.dir); }
}
export { V };
export type { Act, Ctx, Layer, Place, Stead, SteadKind };
