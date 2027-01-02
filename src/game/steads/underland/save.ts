import type { PlanetBody } from '../../../render/planet';
import type { Ctx } from '../../field';
import type { Stead } from '../kit';

/** What is remembered of one country: met, work done (bits), what was decided (0 nothing, 1, 2), secrets found (bits), and how the mirrors stand. */
export interface Mark { m: number; w: number; e: number; s: number; t: number }
const num = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0);
/** Whatever the save says, something that can be used. */
export const mend = (q: unknown): Mark => { const o = (typeof q === 'object' && q ? q : {}) as Record<string, unknown>; return { m: num(o.m, 1), w: num(o.w, 255), e: num(o.e, 2), s: num(o.s, 15), t: num(o.t, 9999) }; };
export function markOf(c: Ctx, s: Stead, b: PlanetBody): Mark { const all = c.bag<Record<string, Mark>>('under', () => ({})), key = `${c.star}/${b.def.id}/${s.id}`, now = all[key], was = mend(now); return (all[key] = now && typeof now === 'object' ? Object.assign(now, was) : was); }
