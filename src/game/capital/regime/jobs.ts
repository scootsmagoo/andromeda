import { spotKey } from '../../field';
import type { Job } from '../../../universe/capital/regime/ranks';
import type { Ctx } from '../../field';
import { JOB_MERIT } from '../../../universe/capital/regime/ranks';
import { reignOf } from '../reign';

/** The job that the player is on, if any. Only as long as the game is running: whoever asks again is given it again. `at` is where the streets' part of it (life.ts) has got to. */
export interface Run { job: Exclude<Job, 'dinner' | 'spy'>; /** Seconds on it. */ t: number; /** Doors done, by number, and how: 1 handed over, 2 torn up, 3 nobody at home. */ doors: (0 | 1 | 2 | 3)[] }
export const ON: { run: Run | null } = { run: null };
export const begin = (j: Run['job']) => { ON.run = { job: j, t: 0, doors: [0, 0, 0] }; };
export const PAY: Record<Job, number> = { notices: 1800, escort: 4200, parade: 3000, spy: 3600, dinner: 0 };
export const payFor = (c: Ctx, j: Job) => { const R = reignOf(c), n = R.did(`palace.${j}`); return Math.round((PAY[j] * (n ? 0.35 : 1) * (1 + R.rank() * 0.15)) / 10) * 10; };
export const meritFor = (c: Ctx, j: Job) => Math.round(JOB_MERIT * (reignOf(c).did(`palace.${j}`) ? 0.3 : 1));
/** Off to a plot of the city by its word, as with a driver. */
export function drive(c: Ctx, plot: string) { const s = c.steads().find((q) => q.plot?.def.id === plot), b = c.world.nearest; if (s && b) c.travel(spotKey(b.def.id, s.id), 'appear'); return !!s; }
