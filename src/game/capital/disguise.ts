import type { Ctx } from '../field';

/**
 * Looking like somebody else on Venar Prime. The parlour on Threepenny Row makes them (capital/lowlights/parlour.ts) and keeps them in the bag
 * `prime-disguise`; anybody with a guard on a door may ask whether he is taken in: `if (fools(c, 1)) ...`. Each time he looks, it wears a little.
 */
export interface Disguise { /** '' is nobody but yourself. */ id: string; name: string; /** What it gets past: 1 a man on a gate, 2 an officer, 3 somebody who has met the person. */ rank: number; /** Looks left in it. */ left: number }
const bag = (c: Pick<Ctx, 'bag'>): Disguise => { const b = c.bag<Disguise>('prime-disguise', () => ({ id: '', name: '', rank: 0, left: 0 })); if (typeof b.id !== 'string') b.id = ''; if (typeof b.name !== 'string') b.name = ''; if (!Number.isFinite(b.rank)) b.rank = 0; if (!Number.isFinite(b.left)) b.left = 0; return b; };
/** Who the player is got up as, or null. */
export function disguiseOf(c: Pick<Ctx, 'bag'>): Readonly<Disguise> | null { const b = bag(c); return b.id && b.left > 0 ? b : null; }
/** Whether it takes in somebody of a rank. Costs one look, unless `free`. */
export function fools(c: Pick<Ctx, 'bag' | 'keep' | 'say'>, rank = 1, free = false): boolean { const b = bag(c); if (!b.id || b.left <= 0 || b.rank < rank) return false; if (!free) { b.left--; if (!b.left) { c.say('The disguise has come apart', 'Somebody will recognise you now. The parlour on Threepenny Row can make another'); b.id = ''; } c.keep(); } return true; }
export function putOn(c: Pick<Ctx, 'bag' | 'keep'>, d: Disguise | null) { const b = bag(c); Object.assign(b, d ?? { id: '', name: '', rank: 0, left: 0 }); c.keep(); }
