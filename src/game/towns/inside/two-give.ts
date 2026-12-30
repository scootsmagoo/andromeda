import type { Stable } from '../../../universe/beasts';
/** A good dinner for everything with legs that the player keeps. */
export function feedStable(s: Stable) { for (const b of s.list) { b.full = 1; b.trust = Math.min(1, b.trust + 0.02); } }
