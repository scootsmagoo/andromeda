import { hash32 } from '../core/rng';
import { ITEM, type Item, type ItemKind } from './items';
import type { Port } from './trade';

/** What a counter gives for things out of a pack. A little depends on where the counter is, and for relics a lot does. */

/** By faction: Compact, Assembly, Rustwake, Choir, Verdant, Dominion. Left out is an ordinary price. */
const FOND: readonly Partial<Record<ItemKind, number>>[] = [
  { data: 1.35 }, { ore: 1.2 }, { salvage: 1.4 }, { relic: 1.7, data: 1.1 }, { living: 1.6 }, { relic: 1.3, living: 0.5 },
];
const LIKES = [
  'The Compact pays well for anything with writing in it.', 'The Assembly always wants more ore than it has.', 'Rustwake pays more for scrap than anybody, and does not ask where it was.',
  'The Choir collects old things, and pays as if it minded.', 'The Verdant buy what grew, shed or hatched.', 'The Dominion pays well for anything old enough to have belonged to the Paramount’s ancestors.',
];
type Where = Pick<Port, 'id' | 'faction'>;
const seedOf = (p: Where) => { let h = 7; for (let i = 0; i < p.id.length; i++) h = hash32(h, p.id.charCodeAt(i)); return h; };
/** One counter in six has somebody behind it who knows what a relic is. */
export const collector = (p: Where) => hash32(seedOf(p), 61) % 6 === 0;
/** Credits for one, whole. */
export function offer(p: Where, id: string): number {
  const it = ITEM[id];
  if (!it) return 0;
  let k = 0.9 + (hash32(seedOf(p), hashOf(id)) % 1000) / 1000 * 0.2;
  if (it.kind === 'relic') k *= Math.max(FOND[p.faction]?.relic ?? 0.65, collector(p) ? 2 : 0);
  else k *= FOND[p.faction]?.[it.kind] ?? 1;
  // Second hand, whatever you say.
  if (it.kind === 'supply') k *= 0.6;
  return Math.max(1, Math.round(it.worth * k));
}
const hashOf = (s: string) => { let h = 3; for (let i = 0; i < s.length; i++) h = hash32(h, s.charCodeAt(i)); return h; };
/** What to say about it at the top. */
export const taste = (p: Where) => `${LIKES[p.faction] ?? 'Ordinary prices for ordinary things.'}${collector(p) ? ' And somebody here collects relics, and has the look of it.' : (FOND[p.faction]?.relic ?? 0) > 1 ? '' : ' Relics are paperweights here. Somebody else will pay more.'}`;

export interface Till { pack: Record<string, number>; credits: number }
/** Sells `n` of something, or as many as there are. Returns what came of it. */
export function sellOne(t: Till, p: Where, id: string, n = Infinity): number {
  const k = Math.min(n, t.pack[id] ?? 0);
  if (k <= 0) return 0;
  const got = k * offer(p, id);
  if (!(t.pack[id]! -= k)) delete t.pack[id];
  t.credits += got;
  return got;
}
/** Everything of one kind. */
export const sellKind = (t: Till, p: Where, kind: ItemKind) => Object.keys(t.pack).filter((id) => ITEM[id]?.kind === kind).reduce((sum, id) => sum + sellOne(t, p, id), 0);
export const worthOf = (pack: Record<string, number>, kind: ItemKind, each: (it: Item) => number = (i) => i.worth) => Object.entries(pack).reduce((s, [id, n]) => s + (ITEM[id]?.kind === kind ? n * each(ITEM[id]!) : 0), 0);
