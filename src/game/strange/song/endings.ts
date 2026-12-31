import type { Rgb } from '../../../core/math';
import { ENDS, type End } from './score';

/** What colour the light is once it has ended, by how it did. */
export const DAWN: Record<End, Rgb> = { home: [1, 0.62, 0.2], away: [0.2, 0.85, 0.75], again: [1, 0.4, 0.5], yours: [0.75, 0.6, 1] };
/** How it ended last time, if it has. */
export const ended = (c: { has(w: string): boolean }): End | null => ENDS.find((e) => c.has(`end-${e}`)) ?? null;
