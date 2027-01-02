import type { Good } from '../../universe/goods';
import type { Rgb } from '../../core/math';
import type { Kit } from '../stationkit';

/**
 * The drawings of what shops sell (shopgoods.ts) are a good deal to fetch, and most games begin with none of it in sight. They come when the first such thing is
 * wanted, or with the first shop; whoever wanted one before that is told when they are here.
 */
export interface Drawings { drawGood(k: Kit, g: Good, seed?: number): void; umbrella(k: Kit, t: Rgb, u: Rgb, open?: boolean, glow?: number): void; SHAPE: Readonly<Record<string, unknown>> }
let here: Drawings | null = null, asked = false; const waiting: (() => void)[] = [];
export const drawings = () => here;
/** Runs it now if they are here, and as soon as they are if not. */
export function whenDrawn(f: () => void) { if (here) return f(); waiting.push(f); if (asked) return; asked = true; void import('./shopgoods').catch(() => { asked = false; }); }
/** Said by shopgoods.ts itself, so that nothing of a shop is ever built from what was only standing in. */
export function arrived(d: Drawings) { here = d; for (const f of waiting.splice(0)) f(); }
