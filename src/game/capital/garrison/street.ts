import type { PlanetBody } from '../../../render/planet';
import { Custody } from '../../towns/custody';
import type { Ctx, Layer } from '../../field';
import { enterGaol } from './gaol';

/** What the Garrison has outside its own walls: whoever is arrested anywhere on Venar Prime is brought here, and by then it is all forgotten but the corner. */
export class Street implements Layer {
  private mine = (c: Ctx, charge: { what: string; fine: number }) => enterGaol(c, 'jailed', { ...charge, free: () => { /* Whatever there was has been struck out at the door. */ } });
  constructor(_b: PlanetBody, _c: Ctx) { Custody.sent = this.mine; }
  update() { /* It is enough to be here. */ }
  dispose() { if (Custody.sent === this.mine) Custody.sent = null; }
}
