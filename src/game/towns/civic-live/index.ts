import { bazaar } from '../../../render/civic/bazaar';
import { breakers } from '../../../render/civic/breakers';
import { court } from '../../../render/civic/court';
import { forge } from '../../../render/civic/forge';
import { harbour } from '../../../render/civic/harbour';
import { observatory } from '../../../render/civic/observatory';
import type { Purpose } from '../../../universe/character';
import type { LiveMaker } from './stand';

/** Which towns' great and lesser buildings have parts that move, or that prisms cannot say. */
export const CIVIC_LIVE: Partial<Record<Purpose, LiveMaker>> = {
  harbour, bazaar, forge, breakers, court, observatory,
};
