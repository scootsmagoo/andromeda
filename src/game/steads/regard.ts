import type { PlanetBody } from '../../render/planet';
import type { Stead } from '../../universe/steads';
import type { Ctx } from '../field';
import { asSite } from './kit';

/** What a world thinks of the player, village by village: 0 somebody off a ship, 100 somebody they would hide. It adds up, over the world, to belonging there. */
export const STANDINGS = [[0, 'Stranger'], [8, 'Visitor'], [25, 'Regular'], [50, 'Friend'], [80, 'Family']] as const;
export const standing = (n: number) => [...STANDINGS].reverse().find(([k]) => n >= k)![1];
/** By world (star address/planet id), then by stead id. */
export type RegardBag = Record<string, Record<string, number>>;
const sound = new WeakSet<object>();
export const regards = (c: Ctx) => {
  const t = c.bag<RegardBag>('regard', () => ({})); if (sound.has(t)) return t; sound.add(t);
  // Out of a save in any state: what is not a number was never thought.
  for (const [k, w] of Object.entries(t) as [string, unknown][]) { if (typeof w !== 'object' || w === null || Array.isArray(w)) { delete t[k]; continue; } const q = w as Record<string, unknown>; for (const id in q) { const n = q[id]; if (typeof n !== 'number' || !Number.isFinite(n)) delete q[id]; else q[id] = Math.max(0, Math.min(100, n)); } }
  return t;
};
export const worldKey = (c: Pick<Ctx, 'star'>, b: PlanetBody) => `${c.star}/${b.def.id}`;
export interface Regard { readonly n: number; readonly word: string; /** They think better of the player, or worse. Says so only when the word for it changes. */ add(n: number): void }
export function regardOf(c: Ctx, s: Stead, b: PlanetBody): Regard {
  const get = () => regards(c)[worldKey(c, b)]?.[s.id] ?? 0;
  return { get n() { return get(); }, get word() { return standing(get()); }, add(n) {
    const was = get(), now = Math.max(0, Math.min(100, was + n)), all = regards(c); (all[worldKey(c, b)] ??= {})[s.id] = Math.round(now * 10) / 10;
    if (standing(now) !== standing(was)) { c.say(`${s.name}: ${standing(now)}`, now > was ? 'They think better of you here' : 'They think worse of you here', now < was); if (now >= 50) c.done(asSite(s), 'friend'); }
    c.keep();
  } };
}
/** For a whole world: the sum of what its places think, and how many of them know the player at all. */
export function belonging(c: Ctx, b: PlanetBody): { sum: number; known: number } { const l = Object.values(regards(c)[worldKey(c, b)] ?? {}); return { sum: l.reduce((a, x) => a + x, 0), known: l.filter((x) => x >= 8).length }; }
