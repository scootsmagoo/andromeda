import type { Purpose } from './character';

/**
 * What goes about the streets for a living, in with the ordinary cars: the clock drives them round as it does everybody,
 * and only what they are differs. Which cars these are is in the shader's own sum over lane and number (see
 * render/citytraffic.ts); which kind depends on what the town is for, and on whether it is dark. Pure.
 *
 * A car carries one number for its looks. Below 1 is an ordinary car, 1 to 2 the police, and from `VAN` on one of these.
 */
export const VANS = ['bus', 'float', 'cab', 'sweeper', 'dray', 'scrap'] as const;
export type Van = (typeof VANS)[number];
export const VAN = 10;
/** Out of 256 cars, how many work. */
export const WORK = 46;

export interface Hull { /** Half sizes, how high the middle is over the foot, and kilos. */ x: number; y: number; z: number; mid: number; mass: number }
export const PLAIN: Hull = { x: 1.06, y: 0.64, z: 2.62, mid: 0.84, mass: 1150 };
const HULLS: Record<Van, Hull> = {
  bus: { x: 1.18, y: 1.32, z: 4.3, mid: 1.52, mass: 4200 }, float: { x: 1.08, y: 1.0, z: 3.0, mid: 1.2, mass: 1700 }, cab: { x: 0.84, y: 0.9, z: 1.65, mid: 1.08, mass: 520 },
  sweeper: { x: 1.1, y: 0.95, z: 2.3, mid: 1.05, mass: 2300 }, dray: { x: 1.24, y: 1.5, z: 4.6, mid: 1.7, mass: 6200 }, scrap: { x: 1.2, y: 1.25, z: 4.0, mid: 1.42, mass: 5200 },
};
const NAMES: Record<Van, string> = { bus: 'omnibus', float: 'delivery float', cab: 'hooded cab', sweeper: 'street sweeper', dray: 'freight dray', scrap: 'scrap hauler' };

export const vanOf = (seed: number): Van | null => (seed >= VAN ? VANS[Math.floor(seed) - VAN] ?? null : null);
export const vanName = (seed: number) => { const v = vanOf(seed); return v && NAMES[v]; };
export const vanSeed = (v: Van, k: number) => VAN + VANS.indexOf(v) + Math.min(0.999, Math.max(0, k));
export const hullOf = (seed: number): Hull => { const v = vanOf(seed); return v ? HULLS[v] : PLAIN; };

/** Omnibuses run everywhere. The rest is what the town lives on. */
const FLEETS: Record<Purpose, Partial<Record<Van, number>>> = {
  harbour: { dray: 5, bus: 2, float: 2 }, bazaar: { float: 5, cab: 3, bus: 2 }, granary: { float: 4, dray: 3, bus: 2 }, spa: { cab: 5, bus: 3, float: 1 }, forge: { dray: 5, scrap: 1, bus: 3 }, breakers: { scrap: 5, dray: 2, bus: 2 },
  pleasure: { cab: 6, bus: 3, float: 1 }, signal: { bus: 4, float: 3, cab: 2 }, pilgrim: { bus: 5, cab: 4, float: 1 }, university: { bus: 4, cab: 4, float: 2 }, court: { bus: 5, cab: 3, float: 1 }, observatory: { bus: 5, float: 2, cab: 2 },
};
/** Which kind somebody is, for two throws of 0 to 1. After dark the shops are shut and the brushes come out. */
export function vanFor(purpose: Purpose, dark: boolean, k: number, j: number): Van {
  const f = FLEETS[purpose], all = Object.values(f).reduce((a, b) => a + b, 0);
  let t = k * all;
  for (const v of VANS) { const w = f[v] ?? 0; if (t < w) return dark && v !== 'bus' && j < (v === 'float' ? 0.85 : v === 'cab' ? 0.2 : 0.45) ? 'sweeper' : v; t -= w; }
  return 'bus';
}
