import type { Vec3 } from '../../../core/math';
import type { Deed } from '../kit';

/**
 * The three moons of iron over Venar Prime. They hang in a line over the Metropole and turn with it, so that everybody in the street can always
 * see all three, and the middle one crosses the sun every afternoon. Everything here is pure: who they are, where they hang, and what is solid.
 */
export type MoonId = 0 | 1 | 2;
/** What `Reign.moon` says of one. */
export const HIS = 0, OUT = 1, GONE = 2, YOURS = 3;
export interface MoonDef { id: MoonId; key: string; name: string; /** Metres from its middle to its skin. */ r: number; what: string; todo: string; css: string; commander: string; rank: string; /** Hailing them. */ hail: string }
export const MOONS: readonly [MoonDef, MoonDef, MoonDef] = [
  { id: 0, key: 'moon-0', name: 'The Final Fitting', r: 50_000, css: '#ff5a48', commander: 'Group Captain Barnaby Thrale', rank: 'Commander, the Final Fitting',
    what: 'A death star made of steel slats that tilt to let its light out. It hangs over Venar Prime and works for the Paramount.', todo: 'Hail it, look round it, or fly down the trench at its waist and put its slats out of order.', hail: 'Group Captain Thrale has seen you. Group Captain Thrale sees everything.' },
  { id: 1, key: 'moon-1', name: 'Level Best', r: 43_000, css: '#ffb45c', commander: 'Comptroller Iphigenia Stock', rank: 'Commander, Level Best',
    what: 'A death star in the shape of a plumb bob. It hangs exactly true to the palace tower, and it works for the Paramount.', todo: 'Go aboard by the lift dock, find the three people who keep it level, and give one of them a reason to stop.', hail: 'Level Best. State your business in the order in which it happened.' },
  { id: 2, key: 'moon-2', name: 'Straight Answer', r: 46_000, css: '#9fc4e8', commander: 'Marshal Ottoline Crake', rank: 'Commander, Straight Answer',
    what: 'The oldest of the three. The Paramount dislikes round things, so this one is being planed square.', todo: 'Call its commander and listen. She has been up here a long time and nobody has asked her how it is going.', hail: 'Straight Answer. Crake speaking. Whatever it is, I have heard it.' },
];
export const isMoon = (key: string) => key.startsWith('moon-');

/** How far out they hang: outside the station, inside the Grand Parade, and clear of both by a hundred and more. */
export const HANG = 1_160_000;
/** The middle of the Metropole, planet axes. `tests/prime-moons.test.ts` sees to it that it is still there. */
export const UNDER: Vec3 = [-0.02342, 0.0356, 0.99909];
/** Sine of how far south of the equator the sun stands, hours after noon at which the middle one covers it (as an angle), how far apart they look, and how the line leans from the sun's way. */
const SUN = -0.1145, HOUR = 0.72, APART = 0.37, LEAN = 0.62;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sum = (a: Vec3, k: number, b: Vec3, l: number): Vec3 => [a[0] * k + b[0] * l, a[1] * k + b[1] * l, a[2] * k + b[2] * l];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Where each hangs, planet axes, metres from the middle of a planet of radius `R` that turns about `axis`. */
export function stations(axis: Vec3, R: number): [Vec3, Vec3, Vec3] {
  const X = unit(axis), m = unit(UNDER), a = unit(sum(m, 1, X, -dot(m, X))), b = cross(X, a), c = Math.sqrt(1 - SUN * SUN);
  // The sun goes from east (+b) to west (-b) as the planet turns about its axis: the afternoon is at -b.
  const d = sum(X, SUN, sum(a, Math.cos(HOUR), b, -Math.sin(HOUR)), c), along = unit(sum(a, -Math.sin(HOUR), b, -Math.cos(HOUR))), side = cross(d, along), t = sum(along, Math.cos(LEAN), side, Math.sin(LEAN));
  return [-1, 0, 1].map((k) => {
    const e = sum(d, Math.cos(k * APART), t, Math.sin(k * APART)), u = dot(e, m) * R, far = -u + Math.sqrt(u * u - R * R + HANG * HANG);
    return sum(m, R, e, far);
  }) as [Vec3, Vec3, Vec3];
}

// ---- What is solid, each in its own axes: y up, away from the planet

/** The Final Fitting: so many slats to each side of the waist, how thick they are, the ball of light inside them, half the trench at the waist, and how far down its floor is. */
export const SLATS = 11, THICK = 620, CORE = 0.4, TRENCH = 950, DEEP = 2600, DRUM = 800;
const R0 = MOONS[0].r, FROM = Math.asin(TRENCH / R0), STEP = (Math.PI / 2 - 0.12 - FROM) / SLATS;
/** Angle up from the waist to the middle of slat `i`, 0 nearest the waist; half its width in metres. */
export const slatAt = (i: number) => FROM + (i + 0.5) * STEP, SLAT_HALF = (R0 * STEP) / 2 * 0.985;
/** How wide the caps at the poles are, for a ball of 1. */
const CAP = 0.155;
/** Which way a slat lies when it is open: 0 shut, flush with the ball, to about 1 edge on. */
export const SLANT = { shut: 0.1, rest: 0.34, wide: 1.15 };
/** What lies across the trench, by angle: some have to be gone over and some under. Radial extents, metres from the middle. */
export interface Bar { a: number; lo: number; hi: number }
export const BAR_HALF = 130;
export const BARS: readonly Bar[] = Array.from({ length: 84 }, (_, i) => { const a = (i / 84) * Math.PI * 2 + 0.03, k = (i * 7 + (i >> 2) * 3) % 5; return k < 2 ? { a, lo: R0 - DEEP, hi: R0 - DEEP + 900 + k * 250 } : k < 4 ? { a, lo: R0 - 1500 + (k - 2) * 250, hi: R0 - 350 } : { a, lo: R0 - DEEP + 850, hi: R0 - DEEP + 1150 }; });
function gapBars(a: number, q: number) { let g = 1e9; const i = Math.round((((a - 0.03) / (Math.PI * 2)) * 84 + 84) % 84); for (let k = i - 1; k <= i + 1; k++) { const b = BARS[(k + 84) % 84]!; let d = a - b.a; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; const ex = Math.abs(d) * q - BAR_HALF, ey = Math.max(b.lo - q, q - b.hi); g = Math.min(g, ex > 0 || ey > 0 ? Math.hypot(Math.max(0, ex), Math.max(0, ey)) : Math.max(ex, ey)); } return g; }
/** The four machines in the trench that tilt the slats: angle round the waist. */
export const MOTORS = [0.62, 1.06, 1.5, 1.94];
/** Metres to the nearest slat from a point, given how they are tilted; and to the core and the poles. Less than nothing inside. */
export function gapFitting(x: number, y: number, z: number, tilt: number, hollow = true): number {
  const q = Math.hypot(x, z), ay = Math.abs(y), l = Math.hypot(q, ay); if (l > R0 * 1.25) return l - R0 - THICK - SLAT_HALF * Math.sin(Math.min(1.2, tilt)); let g = l - R0 * CORE;
  // The caps at top and bottom are one piece, and a post goes from one to the other.
  const cap = R0 * CAP; g = Math.min(g, Math.hypot(Math.max(0, q - cap), Math.max(0, Math.abs(ay - R0 * 0.975) - 900)) || -1, Math.max(q - R0 * 0.045, ay - R0));
  if (!hollow) return Math.min(g, l - R0 - THICK);
  // The drum that is the floor of the trench, and the bars across it.
  const ex0 = Math.abs(q - (R0 - DEEP - DRUM / 2)) - DRUM / 2, ey0 = ay - TRENCH * 1.6; g = Math.min(g, ex0 > 0 || ey0 > 0 ? Math.hypot(Math.max(0, ex0), Math.max(0, ey0)) : Math.max(ex0, ey0));
  if (ay < TRENCH * 1.3 && q > R0 - DEEP - 400) g = Math.min(g, gapBars(Math.atan2(x, z), q));
  for (let i = 0; i < SLATS; i++) {
    const la = slatAt(i), cr = R0 * Math.cos(la), cy = R0 * Math.sin(la); if (Math.abs(q - cr) + Math.abs(ay - cy) > SLAT_HALF * 2 + g) continue;
    // Along the slat and out from it, turned by the tilt.
    const nx = Math.cos(la - tilt), ny = Math.sin(la - tilt), dx = q - cr, dy = ay - cy, out = dx * nx + dy * ny, up = -dx * ny + dy * nx, ex = Math.abs(out) - THICK / 2, ey = Math.abs(up) - SLAT_HALF;
    g = Math.min(g, ex > 0 || ey > 0 ? Math.hypot(Math.max(0, ex), Math.max(0, ey)) : Math.max(ex, ey));
  }
  return g;
}
/** Level Best, as a turned piece: metres from its middle line to its skin, by height. The point is down. */
export const BOB: readonly (readonly [number, number])[] = (() => {
  const R = MOONS[1].r, out: [number, number][] = [[0, -R * 2.35], [R * 0.012, -R * 2.3], [R * 0.05, -R * 2.02], [R * 0.05, -R * 1.98], [R * 0.16, -R * 1.42], [R * 0.2, -R * 1.4], [R * 0.2, -R * 1.34], [R * 0.17, -R * 1.32], [R * 0.3, -R * 1.02], [R * 0.36, -R * 1], [R * 0.36, -R * 0.96]];
  for (let i = 0; i <= 44; i++) { const a = -1.19 + (i / 44) * 2.38; out.push([R * Math.cos(a), R * Math.sin(a)]); }
  out.push([R * 0.3, R * 0.97], [R * 0.3, R * 1.05], [R * 0.13, R * 1.08], [R * 0.1, R * 1.3], [R * 0.17, R * 1.31], [R * 0.17, R * 1.35], [R * 0.05, R * 1.37], [R * 0.03, R * 1.9], [R * 0.006, R * 1.92], [0, R * 2.15]); return out;
})();
export function gapBob(x: number, y: number, z: number): number {
  const q = Math.hypot(x, z); let g = 1e9, inside = false;
  for (let i = 0; i + 1 < BOB.length; i++) {
    const [r0, y0] = BOB[i]!, [r1, y1] = BOB[i + 1]!, dx = r1 - r0, dy = y1 - y0, t = Math.min(1, Math.max(0, ((q - r0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))); g = Math.min(g, Math.hypot(q - r0 - dx * t, y - y0 - dy * t));
    if (y >= Math.min(y0, y1) && y < Math.max(y0, y1) && q < r0 + (dx * (y - y0)) / (dy || 1)) inside = true;
  }
  return inside ? -g : g;
}
/** Straight Answer: how far from the middle its flat faces are. */
export const FLAT = MOONS[2].r * 0.725;
export function gapSquare(x: number, y: number, z: number): number {
  const R = MOONS[2].r, l = Math.hypot(x, y, z), b = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - FLAT; return Math.max(l - R, b);
}
export const gapMoon = (i: MoonId, x: number, y: number, z: number, tilt = SLANT.rest): number => (i === 0 ? gapFitting(x, y, z, tilt) : i === 1 ? gapBob(x, y, z) : gapSquare(x, y, z));

// ---- What there is to do

export const MOON_DEEDS: readonly Deed[] = [
  { key: 'moons.fitting', side: 'rising', name: 'Jam the slats of the Final Fitting', todo: 'Fly along the trench at its waist, shoot out the four tilt motors, and go in between the slats.', plot: 'moon-0', sway: -4 },
  { key: 'moons.level', side: 'rising', name: 'Put Level Best out of true', todo: 'Get aboard by the lift dock and find the gun crew, the computer or the valves. Any one of them will do.', plot: 'moon-1', sway: -4 },
  { key: 'moons.straight', side: 'rising', name: 'Get a straight answer out of Marshal Crake', todo: 'Hail the Straight Answer and ask the Marshal how she is. Then listen.', plot: 'moon-2', sway: -4 },
  { key: 'moons.drill', side: 'regime', name: 'Gunnery practice', todo: 'Report to Group Captain Thrale on the Final Fitting, and mark targets for the big gun on a rock nobody lives on.', plot: 'moon-0', sway: 2 },
  { key: 'moons.saboteur', side: 'regime', name: 'Somebody is leaning on things', todo: 'Go aboard Level Best for Comptroller Stock and find out which of her crew is the saboteur.', plot: 'moon-1', sway: 2 },
  { key: 'moons.square', side: 'regime', name: 'Inspect the Straight Answer', todo: 'Measure its six faces for Marshal Crake, and decide what to write down.', plot: 'moon-2', sway: 2 },
];
