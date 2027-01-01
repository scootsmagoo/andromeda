import { Rng, hash32 } from '../core/rng';

/** Steps for a lit floor: which way, on which half beat. Made from a number, and the same number always makes the same dance. */
export interface Step { /** In half beats. */ at: number; /** 0 away, 1 right, 2 near, 3 left. */ way: 0 | 1 | 2 | 3 }
export interface Song { name: string; bpm: number; /** Beats. */ long: number; /** 0 to 1: how full it is. */ full: number; key: number; seed: number; what: string }
export const SONGS: readonly Omit<Song, 'seed'>[] = [{ name: 'Warm Pipes', bpm: 92, long: 56, full: 0.25, key: 45, what: 'Slow. Mostly on the beat' }, { name: 'Nine Lamps Down', bpm: 112, long: 72, full: 0.5, key: 43, what: 'Quicker, and it turns corners' }, { name: 'The Floor Remembers', bpm: 132, long: 88, full: 0.8, key: 41, what: 'Nobody has got all of it' }];
export function steps(s: Song): Step[] {
  const r = new Rng(hash32(s.seed, s.bpm)), out: Step[] = []; let way = r.int(0, 3) as Step['way']; const bars = Math.floor(s.long / 4), phrase = Array.from({ length: 3 }, () => { const p: [number, number][] = []; for (let i = 0; i < 8; i++) if (i % 4 === 0 || (i % 2 === 0 && r.chance(0.45 + s.full * 0.5)) || (i % 2 === 1 && r.chance(s.full * 0.42 - 0.06))) p.push([i, r.chance(0.3) ? 0 : r.chance(0.5) ? 1 : 3]); return p; });
  // Two bars to hear it first, and the last one to stop in. Phrases come round again, so that the third time one knows them.
  for (let b = 2; b < bars - 1; b++) for (const [i, turn] of phrase[b % 8 === 7 ? 2 : b % 4 === 3 ? 1 : 0]!) { way = ((way + turn + (b % 4 === 2 && i === 0 ? 2 : 0)) % 4) as Step['way']; out.push({ at: b * 8 + i, way }); }
  return out;
}
/** Seconds early or late, and what that is called. */
export const SHARP = 0.075, CLOSE = 0.17;
export const judge = (off: number): 0 | 1 | 2 => (Math.abs(off) <= SHARP ? 2 : Math.abs(off) <= CLOSE ? 1 : 0);
/** Per cent: sharp ones count whole, close ones two thirds. */
export const mark = (sharp: number, close: number, all: number) => (all ? Math.round((100 * (sharp + close * 0.66)) / all) : 0);
