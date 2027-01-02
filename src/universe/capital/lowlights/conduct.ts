import { Rng } from '../../../core/rng';

/** Beating time for the wrong anthem: which way the stick goes, and on which beat. No key at all is for when the Inspector is in the door, and the hands are to be still. */
export interface Cue { at: number; key: 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD' | null }
export const RAID = [36, 46] as const;
export function cuesOf(seed: number): Cue[] {
  const r = new Rng(seed), out: Cue[] = [], K = ['KeyS', 'KeyA', 'KeyD', 'KeyW'] as const; let was = -1;
  for (let b = 6; b <= 68; b += b < 20 ? 2 : b >= 54 && b % 4 === 0 ? 1 : 2) { if (b > RAID[0] - 1 && b < RAID[1] + 2) { if (b % 4 === 0) out.push({ at: b, key: null }); continue; } let k = b % 8 === 6 ? 0 : r.int(0, 3); if (k === was) k = (k + 1) % 4; was = k; out.push({ at: b, key: K[k]! }); } return out;
}
export const scoreOf = (hit: number, of: number) => (of ? Math.round((100 * hit) / of) : 0);
