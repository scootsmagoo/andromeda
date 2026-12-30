import type { PlanetBody } from '../render/planet';
import { Country } from '../universe/outskirts';
import { Sites, type Site } from '../universe/sites';
import { PLACES } from './places';

const all = new WeakMap<PlanetBody, Country>();
/** The one map there is of what lies between the towns of a world, for whoever builds it, lists it or draws it. Its `survey` may not be done yet. */
export function countryOf(b: PlanetBody): Country { let c = all.get(b); if (!c) all.set(b, (c = new Country(b.terrain!, new Sites(b.terrain!, Object.keys(PLACES) as Site['kind'][]), true))); return c; }
