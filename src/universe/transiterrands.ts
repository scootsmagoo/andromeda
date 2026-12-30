import { hash32 } from '../core/rng';
import type { Net, Station } from './transit';
import { callFor } from './journey';

/** What goes on at stations besides trains, worked out from the station and the time: somebody with an instrument, a parcel nobody came back for, inspectors. Pure, so that everybody who asks gets the same answer. */
const HOUR = 900, slot = (t: number) => Math.floor(t / HOUR);
/** Whether somebody plays at a station just now: about one in five has somebody. Each stays for a quarter of an hour. */
export const playsAt = (n: Net, s: Station, time: number) => hash32(n.key | 0, s.id, slot(time), 0x9a1) % 5 === 0;
export interface Parcel { key: string; who: number; to: Station; stops: number; pay: number; /** Credits' worth of what is in it. */ worth: number }
/** A parcel left on a platform, about one station in six, for somebody a few stops down the same line. It is there until it is taken, or the quarter of an hour is up. */
export function parcelAt(n: Net, s: Station, time: number): Parcel | null {
  const h = hash32(n.key | 0, s.id, slot(time + HOUR / 2), 0xb0c5), l = n.lines[s.line]!; if (h % 6 || playsAt(n, s, time)) return null;
  const far = l.stops.filter((q) => q !== s.id).map((q) => ({ q, c: callFor(l, s.id, q) })).filter((q) => q.c && q.c.stops >= 2 && q.c.stops <= 6); if (!far.length) return null;
  const { q, c } = far[(h >>> 8) % far.length]!; return { key: `${n.key}:${s.id}:${slot(time + HOUR / 2)}`, who: h, to: n.stations[q]!, stops: c!.stops, pay: 18 + c!.stops * 9, worth: 25 + ((h >>> 12) % 60) };
}
/** Whether an inspector gets on at a call. `turn` counts every one a train has ever made. */
export const inspected = (n: Net, line: number, k: number, turn: number) => hash32(n.key | 0, line * 64 + k, turn, 0xfa) % 100 < 14;
/** Whether a passenger has a ticket, when the player is the one asking. */
export const honest = (seed: number) => hash32(seed, 0x71c) % 10 < 7;
