import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';

/** Trains, trams and whatever else runs to a timetable: stopping, boarding, riding, getting off. */
export class Transit implements Layer {
  constructor(private body: PlanetBody, private c: Ctx) { void this.body; void this.c; }
  update(_dt: number, _c: Ctx) {}
  dispose() {}
}
