import type { Ctx } from '../field';
import type { PlanetBody } from '../../render/planet';
import type { Stead } from '../../universe/steads';

/** Opens the counter of a stead: what it sells, what it is short of, and what it pays, as against the rest of the world. Anybody with a stall calls this. */
export let openMarket: (c: Ctx, s: Stead, b: PlanetBody) => void = (c) => c.say('The stall is shut', 'Come back later.');
export const setMarket = (fn: typeof openMarket) => { openMarket = fn; };
