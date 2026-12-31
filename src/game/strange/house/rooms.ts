import type { Box } from './plan';

/** The rooms that are bigger than the house. Each has axes of its own, y 0 where its door is. */

// ---- The stair that goes down for ever: one turn of it, over and over.

/** One turn is this high. Half the hole down the middle, and half the whole shaft. */
export const TURN_UP = 12, VOID = 3, SHAFT = 6.4, FLIGHT = 10;
const mk = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: Partial<Box> = {}): Box => ({ a: [Math.min(x0, x1), y0, Math.min(z0, z1)], b: [Math.max(x0, x1), y1, Math.max(z0, z1)], ...o });
/** Landing `i` is a quarter of a turn up from the last: which corner. The door is on number 0 and he is on number 2. */
export const CORNER = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
export function stairPlan(turns = 2): Box[] {
  const L: Box[] = [], m = (VOID + SHAFT) / 2, h = (SHAFT - VOID) / 2;
  for (let t = -turns; t <= turns; t++) for (let i = 0; i < 4; i++) {
    const [cx, cz] = CORNER[i]!, nx = CORNER[(i + 1) % 4]![0], y = t * TURN_UP + i * 3; L.push(mk(cx * m - h, y - 0.35, cz * m - h, cx * m + h, y, cz * m + h));
    for (let k = 0; k < FLIGHT; k++) { const a = -VOID + (k / FLIGHT) * 2 * VOID, b = a + (2 * VOID) / FLIGHT, top = y + ((k + 1) * 3) / FLIGHT; if (nx !== cx) L.push(mk(-a * cx, top - 0.6, cz * m - h, -b * cx, top, cz * m + h)); else L.push(mk(cx * m - h, top - 0.6, -a * cz, cx * m + h, top, -b * cz)); }
    // The rail on the inside, following the steps.
    for (let k = 0; k < 3; k++) { const a = -VOID + k * 2, y0 = y + k, x = VOID + 0.07; if (nx !== cx) L.push(mk(-a * cx, y0, cz * x - 0.07, -(a + 2) * cx, y0 + 2, cz * x + 0.07, { thin: true })); else L.push(mk(cx * x - 0.07, y0, -a * cz, cx * x + 0.07, y0 + 2, -(a + 2) * cz, { thin: true })); }
  }
  const lo = -(turns + 1) * TURN_UP, hi = (turns + 1) * TURN_UP, S = SHAFT, T = 0.6; L.push(mk(-S - T, lo, -S - T, S + T, hi, -S), mk(-S - T, lo, -S, -S, hi, S), mk(S, lo, -S, S + T, hi, S), mk(-S - T, lo, S, DOOR_X - 1.1, hi, S + T), mk(DOOR_X + 1.1, lo, S, S + T, hi, S + T), mk(DOOR_X - 1.1, 3.2, S, DOOR_X + 1.1, hi, S + T), mk(DOOR_X - 1.1, lo, S, DOOR_X + 1.1, 0, S + T));
  return L;
}
export const DOOR_X = 4.7;

// ---- The linen cupboard

export const LINEN = { half: 14, high: 24, long: 72, /** Where the carpet goes up the wall and over. */ at: 46, chest: [-5, 46] as const };
/** Shelves stand out from both walls, in bays. Those on the wall with the carpet leave room for it. */
export const bays = (s: number) => Array.from({ length: 11 }, (_, i) => 5 + i * 6).filter((z) => !(s > 0 && Math.abs(z - LINEN.at) < 4.6) && z < LINEN.long - 6);
export function linenPlan(): Box[] {
  const { half: X, high: Y, long: Z } = LINEN, T = 1, L: Box[] = [mk(-X - T, -T, -T, X + T, 0, Z + T), mk(-X - T, Y, -T, X + T, Y + T, Z + T), mk(-X - T, 0, -T, -X, Y, Z + T), mk(X, 0, -T, X + T, Y, Z + T), mk(-X, 0, Z, X, Y, Z + T), mk(-X, 0, -T, -1.1, Y, 0), mk(1.1, 0, -T, X, Y, 0), mk(-1.1, 3.2, -T, 1.1, Y, 0)];
  for (const s of [-1, 1]) for (const z of bays(s)) L.push(mk(s * X, 0, z - 0.25, s * (X - 3), 19, z + 0.25), ...[0.2, 3.9, 7.6, 11.3, 15, 18.7].map((y) => mk(s * X, y, z, s * (X - 2.8), y + 0.3, Math.min(z + 6, s > 0 && z < LINEN.at && z + 6 > LINEN.at - 4.6 ? LINEN.at - 4 : z + 6, Z - 4))));
  const [cx, cz] = LINEN.chest; L.push(mk(cx - 1.3, Y - 1.1, cz - 0.8, cx + 1.3, Y, cz + 0.8));
  // Tables down the middle for folding on.
  for (const z of [14, 30]) L.push(mk(-2, 0, z - 4, 2, 1, z + 4)); return L;
}
