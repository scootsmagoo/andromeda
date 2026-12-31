import type * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import type { Giant } from '../../../render/strange/sleeper-giant';

/** How it can end, by the words left in the save. */
export type End = 'wake' | 'better' | 'leave';
export const ended = (c: { has(w: string): boolean }): End | null => (c.has('wake') ? 'wake' : c.has('better') ? 'better' : c.has('leave') ? 'leave' : null);
/** What it does to the one who is asleep, `t` seconds after it happens. Big things do not hurry. */
export function pose(g: Giant, e: End | null, t: number) {
  const s = (a: number, b: number) => smoothstep(a, b, t); g.open = 0; g.jaw = 0; g.warm = 0; g.tuck = 0; g.ease = 0; if (!e) return;
  if (e === 'wake') { g.ease = s(0, 4); g.open = 0.16 * s(3, 6) * (1 - s(7, 8.5)) + s(9, 19); g.jaw = 0.5 * s(1, 4) * (1 - s(5, 9)) + 0.12 * s(18, 24); g.warm = 0.35 * s(6, 24); }
  else if (e === 'better') { g.ease = s(0, 6); g.warm = s(4, 22); g.tuck = s(6, 24); g.jaw = 0.5 * s(1, 6) * (1 - s(8, 14)); }
  else { g.jaw = 0.7 * s(1, 6) * (1 - s(8, 14)); g.ease = 0.45 * s(6, 14); g.warm = 0.15 * s(6, 20); }
}
export const SAYS: Record<End, [string, string]> = {
  wake: ['The Sleeper is waking', 'Watch the eyes.'],
  better: ['The Sleeper is sleeping better', 'The frown has gone, and the blanket has been pulled up.'],
  leave: ['The Sleeper sighs, and sleeps on', 'Nothing else has changed. That was the idea.'],
};
export type { THREE };
