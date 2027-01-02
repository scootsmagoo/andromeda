import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import type { Ctx, Layer } from '../../field';
import type { WardKit } from '../kit';
import { Flow } from './flow';
import { Street } from './street';

/** Who is in the streets of Venar Prime, all over it: the crowd itself (flow.ts), what one runs into, the hour and the curfew (street.ts, happen.ts) and work by the hour (jobs.ts). */
class Crowds implements Layer {
  private flow: Flow | null = null; private street: Street | null = null;
  constructor(private body: PlanetBody) {}
  update(dt: number, c: Ctx) {
    if (!this.flow) { if (!c.city || c.city.layout.empty) return; this.flow = new Flow(this.body, c.city.layout, c); this.street = new Street(this.body, c, this.flow); Object.assign(globalThis, { CROWDS: this.flow, STREET: this.street }); }
    this.street!.update(dt); this.flow.update(dt);
  }
  acts(feet: THREE.Vector3) { return this.street?.acts(feet) ?? []; }
  sights(feet: THREE.Vector3) { return this.street?.sights(feet) ?? []; }
  collide(p: THREE.Vector3, r: number) { this.street?.collide(p, r); }
  goal() { return this.street?.goal() ?? null; }
  dispose() { this.street?.dispose(); this.flow?.dispose(); this.street = null; this.flow = null; }
}
const kit: WardKit = { layer: (b: PlanetBody) => new Crowds(b) };
export default kit;
