import { PURPOSES, type Purpose } from './character';
import { purposeBy } from './civic/streets';
import type { CityLook } from './citylook';
import type { Block, Ward } from './cityvol';
import { folkOf } from './zoning';

/**
 * What the walls of a block know about the street they stand in: which sort of neighbourhood it is and what the town lives by.
 * It decides who works on the ground floor, when the lights go out upstairs and what colour the quarter is from the air.
 * One number from 0 to 1, small enough to ride behind the decimal point of something else on its way to the graphics card.
 */
export const WARD: readonly Ward[] = ['core', 'mid', 'market', 'old', 'works', 'garden', 'suburb'];
/** After the wards comes a people's quarter, whatever ward it was cut out of. */
export const FOLK = WARD.length;
export const TOWNS = Object.keys(PURPOSES) as Purpose[];
export const districtCode = (o: Block, look: CityLook) => (TOWNS.indexOf(purposeBy(look)) + 12 * (folkOf(o) ? FOLK : WARD.indexOf(o.ward)) + 0.5) / 128;

type V = { x: number; y: number; z: number };
/** How far the night has got at a place: 0 as the sun goes, 0.5 at midnight, 1 as it comes back. By day it is whichever end is nearer. `up`, `sun` and the pole the planet turns on, all in the same axes. */
export function lateness(up: V, sun: V, pole: V): number {
  const a = up.x * pole.x + up.y * pole.y + up.z * pole.z, b = sun.x * pole.x + sun.y * pole.y + sun.z * pole.z, ux = up.x - pole.x * a, uy = up.y - pole.y * a, uz = up.z - pole.z * a, sx = sun.x - pole.x * b, sy = sun.y - pole.y * b, sz = sun.z - pole.z * b;
  // t: 0 at noon, 0.5 at sunset, 1 and -1 at midnight, -0.5 at sunrise.
  const t = Math.atan2(pole.x * (sy * uz - sz * uy) + pole.y * (sz * ux - sx * uz) + pole.z * (sx * uy - sy * ux), sx * ux + sy * uy + sz * uz) / Math.PI;
  return t >= 0 ? Math.max(0, t - 0.5) : Math.min(1, t + 1.5);
}
