import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';

/** Between the towns: roads, farms, works, way stations and hamlets. */
export class Outskirts implements Layer {
  constructor(private body: PlanetBody, private c: Ctx) { void this.body; void this.c; }
  update(_dt: number, _c: Ctx) {}
  dispose() {}
}
