import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';

/** Public buildings: what a town is for, and what can be done there. */
export class Civics implements Layer {
  constructor(private body: PlanetBody, private c: Ctx) { void this.body; void this.c; }
  update(_dt: number, _c: Ctx) {}
  dispose() {}
}
