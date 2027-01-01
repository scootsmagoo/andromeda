import type { Ctx } from '../field';
import type { PlanetBody } from '../../render/planet';
import type { Stead } from '../../universe/steads';

/**
 * Opens the counter of a stead: what it sells, what it is short of, and what it pays, as against the rest of the world. Anybody with a stall
 * calls this, and needs nothing else. The page and the sums are fetched the first time: see economy.ts beside this for asking about prices,
 * and universe/economy.ts for how they come about.
 */
export let openMarket: (c: Ctx, s: Stead, b: PlanetBody) => void = (c, s, b) => { void import('./stalls').then((m) => m.atStead(c, s, b)); };
export const setMarket = (fn: typeof openMarket) => { openMarket = fn; };
/** The same for a city of this world, by its number. */
export const openCity = (c: Ctx, city: number, b: PlanetBody) => { void import('./stalls').then((m) => m.atCity(c, city, b)); };
