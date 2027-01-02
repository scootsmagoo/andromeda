import type { Vector3 } from 'three';
import type { Walker } from './walker';

/** How squarely the player faces something, 1 straight at it to -1 behind them, on the flat. What is underfoot counts as ahead. */
export function ahead(w: Walker, p: Vector3): number {
  const a = w.pos, u = w.on.body ? 1 / (a.length() || 1) : 0, ux = a.x * u, uy = u ? a.y * u : 1, uz = a.z * u, l = w.look;
  let x = p.x - a.x, y = p.y - a.y, z = p.z - a.z; const k = x * ux + y * uy + z * uz; x -= ux * k; y -= uy * k; z -= uz * k;
  const d = Math.hypot(x, y, z);
  return d < 0.5 ? 1 : (x * l.x + y * l.y + z * l.z) / d;
}
/** Of several things within reach, E is about the one with the least of this: near counts, and so does being looked at. */
export const claim = (d: number, facing: number) => d * (1.35 - 0.65 * facing);
/** Whether a passer-by is plainly who the player has turned to, before `other` that E could be about, or a car going by if there is none. Streets are full: only just. */
export function turnedTo(w: Walker, who: Vector3, other: Vector3 | null): boolean {
  const d = who.distanceTo(w.pos), a = ahead(w, who);
  return other ? d < 1.6 && a > 0.9 && ahead(w, other) < 0.6 : d < 2.6 && a > 0.75;
}
