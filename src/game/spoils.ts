import type { ShipClass } from '../render/hulls';
import type { Rng } from '../core/rng';
import { rollLoot, type Loot } from '../universe/items';

/** What comes out of a beaten ship, by the canister. */
export type Spoil = { kind: 'goods'; size: number } | { kind: 'money'; n: number } | { kind: 'things'; loot: Loot } | { kind: 'missiles'; n: number } | { kind: 'patch'; k: number };
export const SPOIL_LOOK: Record<Spoil['kind'], { css: string; label: string }> = {
  goods: { css: '#6fc6ff', label: 'Cargo' }, money: { css: '#ffcf6b', label: 'Strongbox' }, things: { css: '#c79bff', label: 'Lost luggage' }, missiles: { css: '#ff7a4d', label: 'Missiles' }, patch: { css: '#7dffa6', label: 'Repair foam' },
};
const COUNT: Record<ShipClass, readonly [number, number]> = { shuttle: [1, 1], courier: [1, 2], interceptor: [1, 2], gunship: [3, 4], freighter: [3, 5], hauler: [4, 6], barge: [3, 5], capital: [8, 11] };
const HAULS: ReadonlySet<ShipClass> = new Set(['freighter', 'hauler', 'barge']);

/** `skill` 0 to 3 is how good they were at it, and so how long they have been saving. `need` tips the scales toward what the player is short of. */
export function spoils(rng: Rng, cls: ShipClass, skill: number, need: { missiles: boolean; hull: boolean }): Spoil[] {
  const n = rng.int(...COUNT[cls]), tier = Math.max(1, Math.min(3, Math.round(skill))) as 1 | 2 | 3, out: Spoil[] = [];
  for (let i = 0; i < n; i++) {
    const k = HAULS.has(cls) && i < n - 1 ? 'goods' : rng.weighted([['money', 4], ['things', 4], ['goods', 2.5], ['missiles', need.missiles ? 5 : 2], ['patch', need.hull ? 3 : 0.8]] as const);
    if (k === 'goods') out.push({ kind: k, size: HAULS.has(cls) ? 2 : 1 });
    else if (k === 'money') out.push({ kind: k, n: Math.round((rng.range(45, 130) * (1 + skill * 0.7) * (cls === 'capital' ? 8 : cls === 'gunship' ? 2.5 : 1)) / 5) * 5 });
    else if (k === 'things') out.push({ kind: k, loot: rollLoot(rng, rng.chance(0.3) ? 'locker' : 'wreck', tier) });
    else if (k === 'missiles') out.push({ kind: k, n: cls === 'interceptor' ? 2 : 4 });
    else out.push({ kind: k, k: 0.22 });
  }
  return out;
}
