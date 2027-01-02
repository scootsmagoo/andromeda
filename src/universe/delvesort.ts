import { hash32, type Rng } from '../core/rng';
import { properName } from './names';

/** What sorts of deep place there are, which one is where, and what it is called. Apart from the planning, because the roll of a world wants only this much. */
export const SORTS = ['hold', 'bank', 'mine', 'crypt', 'hulk', 'pumps', 'works', 'gaol', 'library'] as const;
export type Sort = (typeof SORTS)[number];
/** No two alike on a world until all of them have been used. */
export const sortOf = (world: number, nth: number): Sort => SORTS[(hash32(world, 0xde1e) + nth * [1, 2, 4, 5, 7, 8][hash32(world, 0xde1f) % 6]!) % SORTS.length]!;
const WORD: Record<Sort, readonly string[]> = { hold: ['Hold', 'Deeps'], bank: ['Vaults', 'Reserve'], mine: ['Mines', 'Diggings'], crypt: ['Crypts', 'Catacombs'], hulk: ['Hulk', 'Wreck'], pumps: ['Pumps', 'Waterworks'], works: ['Works', 'Foundry'], gaol: ['Keep', 'Gaol'], library: ['Library', 'Archive'] };
export const deepName = (r: Rng, world: number, nth: number) => `${properName(r)} ${r.pick(WORD[sortOf(world, nth)])}`;
