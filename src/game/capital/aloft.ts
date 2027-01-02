import type { Ctx } from '../field';

/** Whether the player is well above the street: on a terrace, a roof, a deck. Nobody runs into anybody by chance up there. */
export function aloft(c: Ctx, by = 12): boolean {
  const L = c.city?.layout, T = L?.terrain; if (!L || L.empty || !T || !c.feet) return false;
  const r = c.feet.length(); return r - (L.R + T.height(c.feet.x / r, c.feet.y / r, c.feet.z / r)) > by;
}
