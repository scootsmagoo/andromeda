import { hash32 } from '../core/rng';

/** When stones fall on a world with no air to burn them up. By the clock, so that it can be seen coming and is the same for whoever asks. */
export const ROUND = 480, WARN = 25;
export interface Shower { /** Game seconds. */ from: number; to: number; /** Stones a second, round about the player. */ rate: number }
/** The shower that is on, or the next. */
export function showerAt(seed: number, t: number): Shower {
  const one = (n: number): Shower => { const h = hash32(seed, n, 0x57f1), from = n * ROUND + 40 + (h % 260); return { from, to: from + 45 + ((h >>> 9) % 40), rate: 0.8 + ((h >>> 17) % 80) / 100 }; }, n = Math.floor(t / ROUND), s = one(n);
  return t < s.to ? s : one(n + 1);
}
/** Seconds from the ring on the ground to the stone in it. Long enough to walk out of from the middle. */
export const NOTICE = 3.2, HARD = 2.4, WIDE = 6.5;
/** What a stone does to somebody so many metres from where it lands. */
export const struck = (d: number) => (d < HARD ? 46 : d < WIDE ? 14 * (1 - (d - HARD) / (WIDE - HARD)) : 0);
