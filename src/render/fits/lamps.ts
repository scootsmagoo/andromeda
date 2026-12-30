import type { Purpose } from '../../universe/character';
import type { CityLook } from '../../universe/citylook';
import { purposeBy } from '../../universe/civic/streets';
import type { CitySigns } from '../citysigns';
import type { Draw } from '../citystreet';

/** What a town's trade hangs on its street lamps. The frame is the lamp's own: z out over the road, its light at about `h`. Kept to a few triangles: there are thousands. */
export type LampDress = (d: Draw, h: number, wide: boolean, style: string, S: CitySigns) => void;
export const LAMP_DRESS: Partial<Record<Purpose, LampDress>> = {};
/** Where the sky is what people came for, lamps are low. */
export const lampScale = (look: CityLook) => (purposeBy(look) === 'observatory' ? 0.6 : 1);
