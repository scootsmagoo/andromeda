import type { ArmId, SmallArm } from './smallarms';

/**
 * What still works with water in the barrel, and how many metres it is good for there. Light goes until the sea has eaten it, a rail
 * slug until the sea has stopped it, and a thing that bends space does not notice the sea at all. Fire, lightning and loose shot stay dry.
 */
const REACH: Partial<Record<ArmId, number>> = { sidearm: 26, carbine: 24, longrifle: 55, rail: 95, disc: 34, frost: 8, well: 40, shove: 8, lift: 34 };
export const wetArm = (id: ArmId | null | undefined) => !!id && id in REACH;
const known = new Map<ArmId, SmallArm>();
/** The same weapon as it behaves under water. */
export function wetted(a: SmallArm): SmallArm {
  let w = known.get(a.id);
  if (!w) known.set(a.id, (w = { ...a, range: Math.min(a.range, REACH[a.id] ?? 3), damage: a.damage * (a.way === 'rail' || a.way === 'disc' ? 1 : 0.85), punch: a.punch * 0.5 }));
  return w;
}
