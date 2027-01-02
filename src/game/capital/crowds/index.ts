import type { Ctx, Layer } from '../../field';
import type { PlanetBody } from '../../../render/planet';
import type { WardKit } from '../kit';
import { Flow } from './flow';

/** Who is in the streets of Venar Prime, all over it: the crowd (flow.ts), what one runs into (happen.ts) and what there is to earn by the hour (jobs.ts). */
class Crowds implements Layer {
  private flow: Flow | null = null;
  constructor(private body: PlanetBody) {}
  update(dt: number, c: Ctx) {
    if (!this.flow) { if (!c.city || c.city.layout.empty) return; this.flow = new Flow(this.body, c.city.layout, c); (globalThis as { CROWDS?: unknown }).CROWDS = this.flow; }
    this.flow.update(dt);
  }
  dispose() { this.flow?.dispose(); this.flow = null; }
}
const kit: WardKit = { layer: (b: PlanetBody) => new Crowds(b) };
export default kit;
