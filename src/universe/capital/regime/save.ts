import type { WardId } from '../kit';
import { NAMEABLE } from './ranks';
import { freshStraight, mendStraight, type Straight } from './straighten';

/** What the Bureau of Room keeps about the player, in the bag `prime-regime`. */
export interface RegimeSave {
  /** The card has been given; the oath has been said, and how: 1 as read out, 2 corrected, 3 with something of one's own in it. */ card: boolean; oath: number;
  /** Working against him from the inside: 0 no, 1 doubts that somebody has heard, 2 in earnest, on somebody's side. `slips` is how near they are to finding out, 0 to 100. */ inside: 0 | 1 | 2; slips: number;
  merit: number; /** Deeds already counted for it, by key. */ seen: Record<string, number>; /** What has happened, in single words: 'neighbour', 'wrong-lemmy'. */ notes: string[];
  straight: Straight; /** The ward that has the player's name, and the one the flat looks at. */ ward: WardId | null; /** Who was blamed for the spy. */ blamed: string;
  /** Decrees in force, by word, and how many there have been. */ laws: string[]; decreed: number; /** Names put back after it was all straight. */ undone: number;
}
export const freshRegime = (): RegimeSave => ({ card: false, oath: 0, inside: 0, slips: 0, merit: 0, seen: {}, notes: [], straight: freshStraight(), ward: null, blamed: '', laws: [], decreed: 0, undone: 0 });
export function mendRegime(x: RegimeSave): RegimeSave {
  const n = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo), words = (v: unknown, most: number) => (Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string' && q.length < 40).slice(-most) : []);
  x.card = x.card === true; x.oath = n(x.oath, 0, 3); x.inside = n(x.inside, 0, 2) as 0; x.slips = n(x.slips, 0, 100); x.merit = n(x.merit, 0, 99_999); const s = typeof x.seen === 'object' && x.seen && !Array.isArray(x.seen) ? x.seen : {}; x.seen = {}; for (const k of Object.keys(s).slice(0, 80)) { const v = n(s[k], 0, 1e6); if (v) x.seen[k] = v; }
  x.notes = words(x.notes, 60); x.straight = mendStraight(typeof x.straight === 'object' && x.straight && !Array.isArray(x.straight) ? x.straight : freshStraight()); x.ward = NAMEABLE.includes(x.ward as WardId) ? x.ward : null; x.blamed = typeof x.blamed === 'string' ? x.blamed.slice(0, 40) : ''; x.laws = words(x.laws, 12); x.decreed = n(x.decreed, 0, 9999); x.undone = n(x.undone, 0, 999); return x;
}
