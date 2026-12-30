import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';

/** The law on the street: officers, cars, drones, and what happens when they catch up. */
export class Patrol implements Layer {
  constructor(private body: PlanetBody, private c: Ctx) { void this.body; void this.c; }
  update(_dt: number, _c: Ctx) {}
  dispose() {}
}
