import { Rng, hash32 } from '../core/rng';

/** Swapping things under the bridges. One starts with a button; each stall has one thing and would take either of two others for it; and there are only so many swaps before the lamps go out. All of it is written over the stalls, so that it is a matter of thinking and not of asking. */
export const GOODS = ['a button', 'a lamp wick', 'a left boot', 'a jar of sour plums', 'a bird whistle', 'a clock with no hands', 'an umbrella', 'a goat bell', 'a good hat', 'an oar', 'a cellar map', 'a rowing boat'] as const;
export const LAST = GOODS.length - 1;
/** What a stall has, and the two things it would take. */
export interface Stall { has: number; wants: [number, number] }
export interface Fair { stalls: Stall[]; /** Fewest swaps from the button to the boat. */ best: number; /** Swaps there are. */ most: number }
/** How many swaps it takes at least to get from one thing to another; Infinity if it can't be done. */
export function fewest(stalls: readonly Stall[], from = 0, to = LAST): number {
  const d = new Map([[from, 0]]), q = [from]; for (let i = 0; i < q.length; i++) { const g = q[i]!, n = d.get(g)!; if (g === to) return n; for (const s of stalls) if (s.wants.includes(g) && !d.has(s.has)) { d.set(s.has, n + 1); q.push(s.has); } } return Infinity;
}
export function fair(seed: number, season: number): Fair {
  for (let go = 0; go < 200; go++) {
    const r = new Rng(hash32(seed, season, go, 0xfa12)), shuffle = <T>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } return l; }, mid = shuffle(Array.from({ length: LAST - 1 }, (_, i) => i + 1)), line = [0, ...mid.slice(0, 5), LAST], rest = mid.slice(5, 9), stalls: Stall[] = [], other = (...not: number[]) => { let g = 0; do g = r.int(1, LAST - 1); while (not.includes(g)); return g; };
    for (let i = 1; i < line.length; i++) stalls.push({ has: line[i]!, wants: [line[i - 1]!, other(line[i]!, line[i - 1]!)] }); for (const g of rest) { const a = r.chance(0.35) ? 0 : r.pick(line.slice(1, 5)); stalls.push({ has: g, wants: [a, other(g, a)] }); } shuffle(stalls); for (const s of stalls) if (r.chance(0.5)) s.wants.reverse();
    const best = fewest(stalls); if (best >= 5 && best <= 6) return { stalls, best, most: best + 2 };
  }
  // Never yet needed: a plain row of them, one after another.
  const stalls = Array.from({ length: 10 }, (_, i): Stall => (i < 5 ? { has: i + 1, wants: [i, i + 2] } : i === 5 ? { has: LAST, wants: [5, 9] } : { has: i, wants: [1, 2] })); return { stalls, best: 6, most: 8 };
}
/** Points for what one goes home with. */
export const worthOf = (g: number, left: number) => (g === LAST ? 30 + 5 * left : g === 0 ? 0 : 3 + g);
