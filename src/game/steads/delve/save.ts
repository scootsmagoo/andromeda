import type { PlanetBody } from '../../../render/planet';
import type { Stead } from '../../../universe/steads';
import type { Sort } from '../../../universe/delveplan';
import type { Ctx } from '../../field';

/** What is remembered of one deep place. Bits, mostly: it lives in the browser with everything else. */
export interface Mark { /** The lowest floor reached. */ d: number; /** For each floor: things opened, rooms cleared, and doors, water and the like. */ f: Record<number, [number, number, number]>; /** How it ended, once it has. */ e: number; /** Captives let out, by which. */ c: number; /** The other lot: 0 not met, 1 met, 2 a wager on, 3 got out and came along, 4 got out and went up. */ r: number }
interface Bag { m: Record<string, Mark>; r: string[] }
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v | 0 : 0);
const bag = (c: Ctx): Bag => { const b = c.bag<Bag>('delve', () => ({ m: {}, r: [] })); if (!b.m || typeof b.m !== 'object') b.m = {}; if (!Array.isArray(b.r)) b.r = []; return b; };
export function markOf(c: Ctx, s: Stead, b: PlanetBody): Mark {
  const all = bag(c).m, key = `${c.star}/${b.def.id}/${s.id}`, m = (all[key] ??= { d: 0, f: {}, e: 0, c: 0, r: 0 }); m.d = Math.max(0, Math.min(12, num(m.d))); m.e = num(m.e); m.c = num(m.c); m.r = num(m.r); if (!m.f || typeof m.f !== 'object') m.f = {}; for (const k of Object.keys(m.f)) { const v = m.f[+k]; if (!Array.isArray(v) || v.length !== 3) delete m.f[+k]; else m.f[+k] = [num(v[0]), num(v[1]), num(v[2])]; } return m;
}
export const floorMark = (m: Mark, n: number) => (m.f[n] ??= [0, 0, 0]);
export const hasRelic = (c: Ctx, s: Sort) => bag(c).r.includes(s);
export const giveRelic = (c: Ctx, s: Sort) => { const b = bag(c); if (!b.r.includes(s)) b.r.push(s); c.keep(); };
export const relics = (c: Ctx): Sort[] => bag(c).r as Sort[];
