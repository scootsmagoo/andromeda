import type { Block } from './citylayout';

/** Every loose thing on every pavement has a number: its block's, and which of the block's things it is. Lamps come after whatever is in the plan. */
const EACH = 4096, POSTS = 4000;
export const thingId = (o: Block, i: number) => o.key * EACH + i;
export const lampId = (o: Block, side: number, i: number) => o.key * EACH + POSTS + side * 8 + i;
