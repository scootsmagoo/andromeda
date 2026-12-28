import { clamp } from '../core/math';

/** What depth does to whatever goes down into it. Nobody here breathes, so this is the only thing that says how far. */

/** Metres of water a suit is made for, by how often its plates have been improved. */
export const RATED = [60, 130, 240, 420] as const;
export const rated = (level: number) => RATED[clamp(level, 0, RATED.length - 1)]!;
/** How much of the depth a hull was made for it is at: over 1 is too much. Heavy water, or a heavy world, counts for more. */
export const strain = (deep: number, limit: number, gravity = 9.8) => (Math.max(0, deep) * clamp(gravity / 9.8, 0.35, 2)) / limit;
/** Points of hull a second: none up to what it was made for and a little past it, then slowly, then not slowly. */
export const crush = (k: number) => (k <= 1.04 ? 0 : Math.min(14, 1.2 + (k - 1.04) * 16));
/** What the hull has to say about it: nothing, creaking, and too deep. */
export const plight = (k: number): 0 | 1 | 2 => (k > 1 ? 2 : k > 0.82 ? 1 : 0);
