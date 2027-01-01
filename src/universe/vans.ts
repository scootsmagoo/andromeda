import type { WardId } from './capital/kit';
import type { Purpose } from './character';

/**
 * What goes about the streets for a living, in with the ordinary cars: the clock drives them round as it does everybody,
 * and only what they are differs. Which cars these are is in the shader's own sum over lane and number (see
 * render/citytraffic.ts); which kind depends on what the town is for, and on whether it is dark. Pure.
 *
 * A car carries one number for its looks. Below 1 is an ordinary car, 1 to 2 the police, and from `VAN` on one of these.
 */
export const VANS = ['bus', 'float', 'cab', 'sweeper', 'dray', 'scrap', 'limo', 'sport', 'van', 'bike', 'trike', 'track', 'wreck', 'pageant', 'dart', 'kite', 'shrike', 'racer', 'prong', 'lifter', 'tanker', 'taxi', 'wagon', 'carrier'] as const;
export type Van = (typeof VANS)[number];
export const VAN = 10;
/** Out of 256 cars, how many are not the ordinary car. */
export const WORK = 118;
/** What a stretch of street's other traffic is picked from: so many places, dealt out by what the town or the ward is for. */
export const PLACES = 32;

export interface Hull { /** Half sizes, how high the middle is over the foot, and kilos. */ x: number; y: number; z: number; mid: number; mass: number }
/** What it is like to drive, each 1 for the ordinary car: top speed on the street and in the air, how it pulls and stops, how quickly it comes round, how it holds the road, how it climbs, and how far it leans and wallows about it. */
export interface Feel { road: number; sky: number; go: number; stop: number; turn: number; grip: number; lift: number; lean: number }
export const PLAIN: Hull = { x: 1.06, y: 0.64, z: 2.62, mid: 0.84, mass: 1150 };
export const EASY: Feel = { road: 1, sky: 1, go: 1, stop: 1, turn: 1, grip: 1, lift: 1, lean: 1 };
const H = (x: number, y: number, z: number, mid: number, mass: number): Hull => ({ x, y, z, mid, mass }), F = (road: number, sky: number, go: number, stop: number, turn: number, grip: number, lift: number, lean: number): Feel => ({ road, sky, go, stop, turn, grip, lift, lean });
/** What each of them is called, its size, how it drives, and what a new one costs. */
const KINDS: Record<Van, readonly [name: string, hull: Hull, feel: Feel, price: number]> = {
  bus: ['omnibus', H(1.18, 1.32, 4.3, 1.52, 4200), F(0.78, 0.62, 0.5, 0.6, 0.55, 0.9, 0.6, 1.5), 5200],
  float: ['delivery float', H(1.08, 1.0, 3.0, 1.2, 1700), F(0.84, 0.7, 0.8, 0.9, 0.85, 0.8, 0.8, 1.4), 1500],
  cab: ['hooded cab', H(0.84, 0.9, 1.65, 1.08, 520), F(0.82, 0.68, 1.3, 1.3, 1.5, 1, 1, 1.5), 900],
  sweeper: ['street sweeper', H(1.1, 0.95, 2.3, 1.05, 2300), F(0.6, 0.45, 0.6, 1.3, 1.1, 1.5, 0.5, 1), 1900],
  dray: ['freight dray', H(1.24, 1.5, 4.6, 1.7, 6200), F(0.76, 0.6, 0.38, 0.45, 0.45, 0.85, 0.5, 1.6), 6400],
  scrap: ['scrap hauler', H(1.2, 1.25, 4.0, 1.42, 5200), F(0.72, 0.55, 0.42, 0.5, 0.5, 0.75, 0.5, 1.9), 3900],
  limo: ['limousine', H(1.1, 0.7, 4.2, 0.92, 2600), F(1.08, 1.02, 0.72, 0.85, 0.55, 0.95, 0.85, 1.7), 12500],
  sport: ['sports car', H(1.08, 0.5, 2.45, 0.7, 860), F(1.5, 1.34, 1.9, 1.6, 1.35, 1.35, 1.15, 0.7), 14800],
  van: ['delivery van', H(1.1, 1.08, 2.85, 1.28, 2100), F(0.88, 0.76, 0.78, 0.85, 0.8, 0.85, 0.8, 1.6), 2400],
  bike: ['hoverbike', H(0.48, 0.66, 1.25, 0.86, 260), F(1.28, 1.05, 2.1, 1.7, 2.1, 0.85, 1.5, 2.1), 1800],
  trike: ['three-wheeler', H(0.86, 0.72, 1.75, 0.9, 480), F(0.92, 0.72, 1.35, 1.2, 1.7, 0.6, 0.9, 2), 1100],
  track: ['half-track', H(1.24, 1.12, 3.5, 1.32, 7400), F(0.8, 0.5, 0.55, 1.1, 0.7, 1.6, 0.4, 0.8), 15500],
  wreck: ['runner', H(1.06, 0.66, 2.55, 0.84, 940), F(0.8, 0.55, 0.9, 0.55, 0.8, 0.5, 0.6, 2.4), 240],
  pageant: ['parade float', H(1.28, 1.7, 4.4, 1.9, 4800), F(0.5, 0.4, 0.35, 0.6, 0.5, 1, 0.5, 2.2), 7800],
  dart: ['Dart speeder', H(1.24, 0.62, 2.7, 0.84, 780), F(1.3, 1.62, 1.5, 1.1, 1.2, 0.85, 1.7, 1.2), 11200],
  kite: ['Kite speeder', H(1.24, 0.62, 2.6, 0.84, 900), F(1.16, 1.4, 1.25, 1.2, 1.35, 1, 1.8, 1.3), 7600],
  shrike: ['Shrike speeder', H(1.32, 0.78, 2.8, 1.0, 1250), F(1.24, 1.75, 1.35, 1, 1.05, 0.9, 1.5, 1.1), 16900],
  racer: ['loop racer', H(1.0, 0.68, 2.55, 0.9, 720), F(1.56, 1.52, 1.85, 1.5, 1.4, 1.25, 1.35, 0.9), 21500],
  prong: ['yard loader', H(1.2, 0.72, 3.1, 0.92, 3100), F(0.74, 0.66, 0.8, 1.1, 1.1, 1.2, 0.9, 0.9), 3400],
  lifter: ['cargo lifter', H(1.24, 0.86, 3.15, 1.08, 2900), F(0.86, 0.95, 0.7, 0.75, 0.75, 0.8, 1.9, 1.3), 4800],
  tanker: ['twin-hull tanker', H(1.24, 0.94, 3.5, 1.16, 5600), F(0.74, 0.7, 0.45, 0.45, 0.5, 0.7, 0.8, 2.1), 5900],
  taxi: ['taxi', H(1.06, 0.86, 2.4, 1.06, 1350), F(1.06, 0.95, 1.15, 1.25, 1.2, 1.05, 1, 1.5), 3100],
  wagon: ['police wagon', H(1.16, 1.12, 3.15, 1.32, 3000), F(1, 0.8, 0.85, 1, 0.8, 1.05, 0.8, 1.3), 6600],
  carrier: ['car carrier', H(1.24, 1.5, 4.9, 1.7, 6900), F(0.72, 0.55, 0.36, 0.42, 0.42, 0.8, 0.45, 1.9), 7100],
};

export const vanOf = (seed: number): Van | null => (seed >= VAN ? VANS[Math.floor(seed) - VAN] ?? null : null);
export const vanName = (seed: number) => { const v = vanOf(seed); return v && KINDS[v][0]; };
export const vanSeed = (v: Van, k: number) => VAN + VANS.indexOf(v) + Math.min(0.999, Math.max(0, k));
export const hullOf = (seed: number): Hull => { const v = vanOf(seed); return v ? KINDS[v][1] : PLAIN; };
export const feelOf = (seed: number): Feel => { const v = vanOf(seed); return v ? KINDS[v][2] : EASY; };
export const priceOf = (v: Van) => KINDS[v][3];

type Fleet = Partial<Record<Van, number>>;
/** Omnibuses run everywhere. The rest is what the town lives on. */
const FLEETS: Record<Purpose, Fleet> = {
  harbour: { dray: 6, bus: 3, float: 2, lifter: 3, carrier: 2, prong: 2, van: 1, trike: 1, bike: 1 }, bazaar: { float: 6, cab: 4, bus: 3, trike: 4, bike: 3, van: 3, taxi: 2, wreck: 1 }, granary: { float: 5, dray: 4, bus: 3, tanker: 3, van: 2, trike: 2, prong: 2 },
  spa: { cab: 6, bus: 4, float: 1, limo: 3, taxi: 3, kite: 3, sport: 1 }, forge: { dray: 6, scrap: 1, bus: 3, tanker: 4, prong: 3, carrier: 2, van: 1, track: 0.5 }, breakers: { scrap: 7, dray: 2, bus: 3, wreck: 4, prong: 3, carrier: 2, bike: 2, trike: 1 },
  pleasure: { cab: 7, bus: 3, float: 1, limo: 3, sport: 3, taxi: 4, dart: 2, pageant: 1, bike: 1 }, signal: { bus: 5, float: 3, cab: 2, van: 4, kite: 2, taxi: 2, bike: 3 }, pilgrim: { bus: 6, cab: 4, float: 1, trike: 3, pageant: 2, taxi: 2, van: 1 },
  university: { bus: 5, cab: 4, float: 2, bike: 4, trike: 3, wreck: 1.5, taxi: 2, kite: 1 }, court: { bus: 6, cab: 3, float: 1, limo: 4, taxi: 3, shrike: 1.5, wagon: 2, sport: 1 }, observatory: { bus: 5, float: 2, cab: 2, van: 3, kite: 2, bike: 2, taxi: 1, lifter: 1 },
};
/** And in the sixteen wards of the Metropole, one not like the next. */
const WARDS: Record<WardId, Fleet> = {
  garrison: { track: 8, wagon: 3, bus: 3, lifter: 3, tanker: 2, shrike: 2, carrier: 1, dray: 2 }, oldtown: { cab: 5, trike: 5, bus: 3, float: 3, bike: 3, wreck: 2, taxi: 2, van: 1 }, exchange: { limo: 6, taxi: 5, bus: 3, bike: 4, sport: 2, shrike: 2, van: 2, wagon: 1 }, heights: { limo: 7, sport: 4, shrike: 3, kite: 3, bus: 2, taxi: 2, van: 1, dart: 2 },
  launch: { lifter: 6, tanker: 5, dray: 4, track: 2, prong: 4, bus: 3, carrier: 2 }, palace: { limo: 7, track: 5, wagon: 2, pageant: 2, bus: 3, shrike: 2, sweeper: 1 }, arcades: { float: 4, van: 4, taxi: 4, cab: 3, trike: 3, bike: 3, bus: 3, kite: 1 }, strip: { limo: 6, sport: 5, taxi: 5, dart: 3, pageant: 2, bus: 2, cab: 2, racer: 1 },
  motor: { carrier: 4, racer: 3, sport: 3, dart: 2, kite: 2, shrike: 2, prong: 2, wreck: 3, bus: 2, van: 2, dray: 2, scrap: 2, bike: 2, trike: 1, limo: 1, tanker: 1, taxi: 1, track: 1 }, folk1: { trike: 5, float: 4, cab: 4, bus: 3, bike: 3, wreck: 1, van: 2, pageant: 1 }, folk2: { cab: 5, float: 4, bike: 4, taxi: 3, bus: 3, trike: 3, van: 2 }, lowlights: { taxi: 6, sport: 3, bike: 5, limo: 3, cab: 2, wreck: 2, bus: 2, wagon: 2, dart: 1 },
  stacks: { bike: 9, trike: 5, wreck: 5, bus: 4, scrap: 2, float: 2, cab: 2, wagon: 1, van: 1 }, folk3: { float: 4, trike: 4, bike: 4, bus: 3, van: 3, cab: 2, lifter: 1, wreck: 2 }, voice: { van: 5, bus: 4, track: 2, wagon: 3, taxi: 3, kite: 2, pageant: 2, limo: 1 }, pleasure: { pageant: 4, taxi: 4, bus: 4, cab: 4, trike: 2, kite: 3, float: 2, sport: 1 },
};
/** What a stretch of street runs on: a town's purpose, or a ward of the Metropole (`ward/motor`). */
export type Patch = Purpose | `ward/${WardId}`;
const fleetOf = (p: Patch): Fleet => (p.startsWith('ward/') ? WARDS[p.slice(5) as WardId] : FLEETS[p as Purpose]);
/** High over the roofs it is the same everywhere: whoever can afford to be up there, and freight. */
const SKY: readonly Van[] = ['dart', 'limo', 'lifter', 'kite', 'taxi', 'shrike', 'sport', 'tanker', 'van', 'dart', 'bus', 'kite'];
/** Number of a kind (from 1) for a car in the lanes overhead, or 0 for the ordinary one. */
export const skyKind = (k: number) => (k < 0.5 ? VANS.indexOf(SKY[Math.floor(k * 2 * SKY.length)]!) + 1 : 0);
const tables = new Map<string, Uint8Array>();
/** What stands in each of the places, by number from 1. `free`: a ward that is not the Paramount's any more, where his people do not drive about. */
export function dealt(p: Patch, dark: boolean, free = false): Uint8Array {
  const key = `${p}${dark}${free}`; let t = tables.get(key); if (t) return t; t = new Uint8Array(PLACES);
  for (let i = 0; i < PLACES; i++) { let v = vanFor(p, dark, (i + 0.5) / PLACES, ((i * 13 + 5) % PLACES) / PLACES); if (free && (v === 'track' || v === 'wagon')) v = i & 1 ? 'bike' : 'pageant'; t[i] = VANS.indexOf(v) + 1; }
  tables.set(key, t); return t;
}
/** Those that go home when the shops shut. */
const WARES = new Set<Van>(['float', 'cab', 'sweeper', 'dray', 'scrap', 'van', 'tanker', 'prong']);
/** Which kind somebody is, for two throws of 0 to 1. After dark the shops are shut and the brushes come out. */
export function vanFor(purpose: Patch, dark: boolean, k: number, j: number): Van {
  const f = fleetOf(purpose), all = Object.values(f).reduce((a, b) => a + b, 0);
  let t = k * all;
  for (const v of VANS) { const w = f[v] ?? 0; if (t < w) return dark && WARES.has(v) && j < (v === 'float' ? 0.85 : v === 'cab' ? 0.2 : 0.45) ? 'sweeper' : v; t -= w; }
  return 'bus';
}
