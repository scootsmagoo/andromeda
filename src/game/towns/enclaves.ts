import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';

/** The peoples' quarters: who is about, who keeps shop, what there is to eat, see and do. */
export class Enclaves implements Layer {
  constructor(private body: PlanetBody, private c: Ctx) { void this.body; void this.c; }
  update(_dt: number, _c: Ctx) {}
  dispose() {}
}
