import { hash32 } from '../../core/rng';
import type { Site } from '../../universe/sites';
import type { Ctx } from '../field';

/** What people out here can do for the player, whoever they are. */

/** Marks every site within so many metres as known. How many of them were news. */
export function marksNear(c: Ctx, reach: number): number {
  let n = 0;
  for (const s of c.around(reach)) if (!c.has(s, 'seen')) { c.done(s, 'seen'); n++; }
  return n;
}
/** The best thing nearby that nobody has been to. */
export function rarest(c: Ctx, reach: number, not?: Site): Site | null {
  return c.around(reach).filter((s) => s.id !== not?.id && !c.has(s, 'been')).sort((a, b) => b.tier - a.tier)[0] ?? null;
}

/** Passengers: an ordinary job, taken on the spot, to a port the ship can reach. */
export const passage = {
  can(c: Ctx) { return !!ports(c).length; },
  /** The name of the port, or null if they could not come after all. */
  take(c: Ctx, who: string, seed: number, k = 1): string | null {
    const list = ports(c), D = c.deals, q = list[hash32(seed, 0x9a55) % Math.max(1, list.length)];
    if (!q) return null;
    const pay = Math.round((260 + (hash32(seed, 3) % 180)) * k / 10) * 10, id = `open-${seed}`;
    if (D.p.jobs.some((j) => j.id === id)) return null;
    D.p.jobs.push({ id, kind: 'people', what: who, units: 1, pay, hot: false, from: 'out here', faction: q.faction, to: { id: q.id, key: q.key, star: q.star, name: q.name, system: q.system }, ly: 0, limit: 0, due: 0, group: -1 });
    c.say(`${who} is coming with you`, `To ${q.name}. ${pay} credits when you arrive`);
    c.audio.confirm();
    return q.name;
  },
};
function ports(c: Ctx) { return c.deals.local; }
