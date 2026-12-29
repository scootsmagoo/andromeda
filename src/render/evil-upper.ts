import type { Relic } from '../universe/lost';
import { Garden, Reactor } from './flagship-upper';
import type { Livery, Signs } from './stationkit';

/** Two rooms with a view that a battle moon has other uses for: the gallery under the glass, and the works of the great gun. */

export class Trophies extends Garden {
  constructor(L: Livery, signs: Signs, seed: number, protected relics: readonly Relic[]) { super(L, signs, seed); }
}
export class GunWorks extends Reactor {}
