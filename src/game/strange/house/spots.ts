import type { Vec3 } from '../../../core/math';
import { DECK, H, HALF, out } from './plan';

const D = H - DECK - HALF, N = H - HALF;
/** Where the clock, the piano and the ball belong: the same spot on three floors. */
export const spotOn = (k: number): Vec3 => out(k, [D, -N, D]);
/** Where they start. Each can be got home with nothing but cords, and a test makes sure of it. */
export const STARTS = { wardrobe: [-19.5, 0, -19.5], clock: [3, -14.8, 14.8], piano: [-N, -14.8, 14.8], ball: [-14.8, -N, -14.8] } as Record<'wardrobe' | 'clock' | 'piano' | 'ball', Vec3>;
