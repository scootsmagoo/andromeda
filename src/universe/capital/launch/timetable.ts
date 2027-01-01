import { hash32 } from '../../../core/rng';

/**
 * The settler ships keep time: everything about them follows from what the clock says and from which way they go, so that whoever looks,
 * from the fence or from orbit, sees the same ship at the same height. Seconds throughout; `s` is seconds since (or until) a ship’s engines.
 */
export const PERIOD = 360, FIRE = 300;
/** When the next one comes up out of the pit, how long that takes, when the doors shut, when the siren goes, and how long it can be seen going up. */
export const UP = -236, RAISE = 62, SHUT = -24, SIREN = -60, COUNT = -10, GONE = 82;
/** Lengths of a ship, metres. */
export const TALL = 176, GIRTH = 21;

export interface Bound { id: string; name: string; /** What the board says of it. */ line: string; /** What it is. */ truth: string; kind: 'taken' | 'bare' | 'kind' }
/** Where they are sent. Only one of them was ever any good, and it is on no timetable: the survey has a wrong number in it. */
export const BOUNDS: readonly Bound[] = [
  { id: 'ferrow', name: 'Ferrow', line: 'Hills. A house each.', truth: 'Somebody lives there already. They have been told to move up.', kind: 'taken' },
  { id: 'saltmarch', name: 'Saltmarch', line: 'By the sea.', truth: 'The sea went in the spring.', kind: 'bare' },
  { id: 'nine', name: 'Number Nine', line: 'Work for everybody.', truth: 'That part is true.', kind: 'bare' },
  { id: 'osterly', name: 'Osterly Deep', line: 'Warm all year.', truth: 'It is under the ground.', kind: 'bare' },
  { id: 'tammerlin', name: 'Tammerlin', line: 'Old towns with good roofs.', truth: 'The people who made the roofs are in the next valley, waiting.', kind: 'taken' },
];
/** The one with a wrong number. */
export const FAIR: Bound = { id: 'fairweather', name: 'Fairweather', line: 'No entry.', truth: 'Rain twice a week, and nobody’s. The survey says it has no air. The survey was held upside down.', kind: 'kind' };
export const HOME: Bound = { id: 'home', name: 'Home', line: 'Arriving.', truth: 'Whoever wants to.', kind: 'kind' };
const SHIPS = ['Bright Prospect', 'Second Helping', 'Room for All', 'Kind Regards', 'Early Riser', 'New Address', 'Good Neighbour', 'Further Notice', 'Fresh Linen', 'Long Table', 'Open Window', 'With Pleasure'];

export interface Sailing { n: number; /** When its engines light, or go out. */ at: number; ship: string; bound: Bound }
/** The sailing that the pad is about just now: from when the one before has left it until this one has. */
export const nthAt = (t: number) => Math.floor((t - FIRE - GONE) / PERIOD) + 1;
export const atOf = (n: number) => n * PERIOD + FIRE;
export const shipOf = (n: number) => SHIPS[hash32(n, 0x1a7) % SHIPS.length]!;
export const boundOf = (n: number) => BOUNDS[((n % BOUNDS.length) + BOUNDS.length) % BOUNDS.length]!;
export const sailing = (n: number, to?: Bound | null): Sailing => ({ n, at: atOf(n), ship: shipOf(n), bound: to ?? boundOf(n) });

export interface Pose { /** Metres off the pad, and off to the side (the block’s +X). */ h: number; x: number; /** Lean from upright, radians. */ tip: number; /** Metres a second. */ v: number; /** Engines, 0 to 1. */ burn: number; /** Anything to be seen. */ on: boolean }
/** Height after so long: slow off the pad, as anything that heavy is, and then not. */
export const rise = (s: number) => (s <= 0 ? 0 : 1.1 * s * s + 0.0021 * s ** 4), pace = (s: number) => (s <= 0 ? 0 : 2.2 * s + 0.0084 * s ** 3);
const over = (s: number) => (s <= 14 ? 0 : 0.00085 * (s - 14) ** 4 + 0.06 * (s - 14) ** 2), side = (s: number) => (s <= 14 ? 0 : 0.0034 * (s - 14) ** 3 + 0.12 * (s - 14));
const ease = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
/** Where the ship of a sailing is `s` seconds after its hour. Coming home it is the same, run backwards. */
export function poseAt(s: number, home: boolean, o: Pose = { h: 0, x: 0, tip: 0, v: 0, burn: 0, on: true }): Pose {
  const t = home ? -s : s; o.h = o.x = o.tip = o.v = o.burn = 0; o.on = true;
  if (t > GONE) { o.on = false; return o; }
  if (t > 0) { o.h = rise(t); o.x = over(t); o.v = Math.hypot(pace(t), side(t)); o.tip = Math.atan2(side(t), pace(t)); o.burn = 1; return o; }
  if (!home) o.burn = t > -4 ? ease((t + 4) / 4) * 0.55 : 0; else if (t > -2) o.burn = 1 + t / 2;
  // Up out of the pit, or down into it: a ship and a bit.
  const up = ease((t - UP) / RAISE); o.h = -(1 - up) * (TALL + 30); o.on = up > 0.001; return o;
}
/** What is going on, in a word. */
export type Stage = 'empty' | 'raising' | 'boarding' | 'shut' | 'siren' | 'count' | 'away' | 'landing';
export function stageAt(s: number, home: boolean): Stage { if (home) return s < -GONE ? 'empty' : s < 0 ? 'landing' : s < -UP - RAISE ? 'boarding' : 'raising'; return s < UP ? 'empty' : s < UP + RAISE ? 'raising' : s < SIREN ? 'boarding' : s < COUNT ? (s < SHUT ? 'siren' : 'shut') : s < 0 ? 'count' : 'away'; }
/** The doors are open and the arm is across. */
export const openAt = (s: number, home: boolean) => (home ? s > 8 && s < -UP - RAISE - 6 : s > UP + RAISE + 4 && s < SHUT);
