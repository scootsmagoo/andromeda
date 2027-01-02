import type { Vec3 } from '../../../core/math';
import type { Aim } from '../../../universe/capital/regime/straighten';
import { DOMINION, FACTIONS } from '../../../universe/civ';
import { distLy, encodeAddress } from '../../../universe/galaxy';
import { generateSystem } from '../../../universe/system';
import { Terrain } from '../../../universe/terrain';
import type { StarRef } from '../../../universe/types';
import { callBattle, heldAt, siegeOf } from '../../../universe/war';
import { outward } from '../../starbook';

/** Worlds on the table: one or two from the near edge of everybody else's space, real ones, with a town that could be landed in. A crumb at a time. */
export function* targets(skip: ReadonlySet<number>, per = 2): Generator<null, Aim[]> {
  const out: Aim[] = [], from = FACTIONS[DOMINION]!.seat;
  for (const f of FACTIONS) {
    if (f.id === DOMINION) continue; let p: Vec3 | null = null; const d = Math.hypot(f.seat[0] - from[0], f.seat[2] - from[2]);
    for (let r = 400, n = 0; r < d; r += 350) { const q: Vec3 = [from[0] + ((f.seat[0] - from[0]) * r) / d, 0, from[2] + ((f.seat[2] - from[2]) * r) / d], h = heldAt(q); if (h.faction?.id === f.id && h.strength > 0.25) { p = q; break; } if (!(++n % 20)) yield null; }
    if (!p) continue; let got = 0, n = 0;
    for (const s of outward(p, 70)) { yield null; if (!s) continue; if (++n > 70 || got >= per) break; if (skip.has(s.seed) || out.some((a) => a.seed === s.seed)) continue; const a = aimAt(s, from); if (a && a.was === f.id) { out.push(a); got++; } }
  }
  return out;
}
/** A star as something to aim at, or null if nobody could take it: capitals and worlds that are one city never change hands. */
export function aimAt(s: StarRef, from: Vec3): Aim | null {
  const sys = generateSystem(s), own = sys.civ.faction; if (!own || own.id === DOMINION) return null; const at = siegeOf({ id: '', a: own.id, b: DOMINION, size: 1, pay: 0, until: 0, seed: 1 }, sys); if (!at) return null; const k = new Terrain(at.planet).cities.find((q) => q.seed === at.city.seed);
  return { seed: s.seed, star: encodeAddress(s), name: s.name, city: at.city.name, key: `c${at.planet.id}-${k?.index ?? 0}`, was: own.id, ly: Math.round(distLy(s.pos, from)), bribe: false, block: false, moon: false, due: 0 };
}
export { callBattle };
