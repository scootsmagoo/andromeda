import { Rng } from '../../core/rng';

/** The sums of the peoples' customs, with nothing drawn: what counts as in time, in tune, too long, and grown. */

/** Whether a blow at `at` (0 to 1 from one fall of the big hammer to the next) comes in between. It gets less forgiving. */
const HALF = (beat: number) => 0.17 - 0.008 * Math.min(8, beat);
export const onBeat = Object.assign((at: number, beat: number, _of: number) => Math.abs(at - 0.5) < HALF(beat), { half: HALF });
const TUNE = (round: number) => 0.085 - 0.009 * Math.min(4, round);
export const inTune = Object.assign((at: number, zone: number, round: number) => Math.abs(at - zone) < TUNE(round), { half: TUNE });

/** A silence across the cloth. The price comes down fast and then hardly at all; patience runs out all at once, and only the fingers say when. */
export function haggle(seed: number) {
  const patience = new Rng(seed).range(8.5, 13);
  return {
    patience,
    price: (ask: number, s: number) => Math.round(ask * (0.34 + 0.66 * Math.exp(-s / 4.6))),
    /** Seconds until the next tap: quicker as it nears the end. */ tap: (s: number) => 0.13 + 0.62 * Math.max(0, 1 - s / patience) ** 0.8,
    over: (s: number) => s > patience,
  };
}

/** Seconds of play from a seed in the ground to something to pick. */
export const GROWTH = 900;
export interface Plant { name: string; note: string; tall: number; tint: readonly [number, number, number]; glow?: boolean; gives: readonly [string, number] }
export const PLANTS: Record<string, Plant> = {
  berry: { name: 'Lamp berry', note: 'Bears lamp berries', tall: 0.95, tint: [0.6, 0.14, 0.2], glow: true, gives: ['berry', 5] },
  resin: { name: 'Amber thorn', note: 'Weeps resin', tall: 1.5, tint: [0.55, 0.27, 0.05], gives: ['resin', 4] },
  fibre: { name: 'Rope reed', note: 'Gives plant fibre', tall: 1.7, tint: [0.4, 0.42, 0.16], gives: ['fibre', 14] },
  egg: { name: 'Egg gourd', note: 'Its fruit is hollow, and collectors like it', tall: 0.8, tint: [0.55, 0.5, 0.38], gives: ['egg', 2] },
};
/** 0 in the ground, 1 a shoot that wants water, 2 growing, 3 there. Without water it stays a shoot. */
export function stageOf(p: { t: number; wet: boolean }, now: number): 0 | 1 | 2 | 3 { const g = (now - p.t) / GROWTH; return g < 0.08 ? 0 : !p.wet || g < 0.32 ? 1 : g < 1 ? 2 : 3; }
