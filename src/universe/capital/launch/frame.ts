import { type Tone } from './tones';
import { HOME, PERIOD, atOf, openAt, sailing, stageAt, type Bound } from './timetable';

/**
 * The lever frame in the signal box, which decides where the ships are said to go, and so where they go. Each lever is held by others, as in any signal box:
 * number six has no plate on it, and has not been pulled since somebody filed a survey the wrong way up.
 */
export const LEVERS = ['Ferrow', 'Saltmarch', 'Number Nine', 'Osterly Deep', 'Tammerlin', ''] as const;
/** For lever i: the others, and how each has to stand (true is pulled) before it will move. */
export const HELD: readonly (readonly (readonly [number, boolean])[])[] = [[[2, true]], [[3, false]], [[3, false]], [], [[1, true]], [[0, false], [2, true], [4, false]]];
/** How they stand when nobody has touched them. */
export const ASFOUND: readonly boolean[] = [true, false, false, true, true, false];
/** Which lever is in the way of this one, or -1. */
export const holder = (at: readonly boolean[], i: number) => HELD[i]!.find(([j, on]) => at[j] !== on)?.[0] ?? -1;
export function pull(at: readonly boolean[], i: number): boolean[] | null { if (holder(at, i) >= 0) return null; const o = [...at]; o[i] = !o[i]; return o; }

const pad = (s: string, n: number) => s.slice(0, n - 1).padEnd(n);
export interface Row { text: string; tone: Tone }
/** What the board says: one line for each of the next sailings. `w`: letters for when, what, where and how it stands. */
export function rowsAt(t: number, n: number, rows: number, o: { to: Bound | null; home: boolean; straight: boolean }, w: readonly [number, number, number, number]): Row[] {
  const out: Row[] = []; for (let i = 0; i < rows; i++) {
    const q = sailing(n + i, o.home ? HOME : o.to), s = t - q.at, st = stageAt(s, o.home), mins = Math.ceil(-s / 60), when = o.home ? (i ? `${mins}` : s < 0 ? `${Math.max(1, mins)}` : 'IN') : s > 0 ? 'GONE' : `${Math.max(1, mins)}`;
    if (o.straight) { out.push({ text: pad(String(i + 1), w[0]) + pad(`SHIP ${String(((n + i) % 90) + 10)}`, w[1]) + pad('AS DIRECTED', w[2]) + pad('FULL', w[3]), tone: 0 }); continue; }
    const say = o.home ? (i ? 'ON ITS WAY' : st === 'landing' ? 'LANDING' : st === 'boarding' ? 'HERE' : 'ON ITS WAY') : i ? 'FULL' : st === 'away' ? 'GONE' : st === 'count' || st === 'shut' ? 'SHUT' : openAt(s, false) ? (st === 'siren' ? 'LAST CALL' : 'BOARDING') : 'WAIT';
    out.push({ text: pad(when, w[0]) + pad(q.ship, w[1]) + pad(q.bound.name, w[2]) + pad(say, w[3]), tone: i ? 0 : say === 'LAST CALL' || say === 'SHUT' ? 2 : o.home || say === 'BOARDING' ? 3 : 1 });
  } return out;
}
void PERIOD; void atOf;
