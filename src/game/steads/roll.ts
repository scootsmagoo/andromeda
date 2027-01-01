import type { Vector3 } from 'three';
import type { PlanetBody } from '../../render/planet';
import { enrol, type Stead } from '../../universe/steads';
import { countryOf } from '../countryside';
import type { Place } from '../field';

/** The one roll there is of a world (universe/steads.ts), for whoever lists it, builds it or trades across it. */
export class Roll {
  private gen: Generator<void, Stead[]>; all: readonly Stead[] | null = null; private sorted: Stead[] = []; private from = { x: 9, y: 9, z: 9 };
  constructor(readonly body: PlanetBody) { this.gen = enrol(countryOf(body)); }
  /** Gets on with it by one crumb. True once it is all there. */
  step(): boolean { if (!this.all) { const r = this.gen.next(); if (r.done) this.all = r.value; } return !!this.all; }
  *read(): Generator<void, readonly Stead[]> { while (!this.step()) yield; return this.all!; }
  /** All of it, now, for somebody who cannot wait. */
  finish(): readonly Stead[] { while (!this.step()); return this.all!; }
  /** Nearest first. Sorted again only once somebody has gone a little way. */
  near(p: Vector3): readonly Stead[] {
    if (!this.all) return []; const l = p.length() || 1, x = p.x / l, y = p.y / l, z = p.z / l, f = this.from;
    if (!this.sorted.length || Math.hypot(x - f.x, y - f.y, z - f.z) * this.body.def.radius > 150) { this.from = { x, y, z }; const d = new Map(this.all.map((s) => [s, (s.dir.x - x) ** 2 + (s.dir.y - y) ** 2 + (s.dir.z - z) ** 2])); this.sorted = [...this.all].sort((a, b) => d.get(a)! - d.get(b)!); }
    return this.sorted;
  }
}
const all = new WeakMap<PlanetBody, Roll>();
export function rollOf(b: PlanetBody): Roll { let r = all.get(b); if (!r) all.set(b, (r = new Roll(b))); return r; }

/** The steads of a world that stand just now, as built: for whoever goes on all over it and wants a word with the people in one. */
export const upOn = new WeakMap<PlanetBody, ReadonlyMap<string, { readonly s: Stead; readonly p: Place }>>();
