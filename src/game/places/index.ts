import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { boons } from './boons';
import { cave } from './cave';
import { mining } from './mining';
import { nest } from './nest';
import { ruin } from './ruin';
import { shrine } from './shrine';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  ruin, shrine, cave, nest,
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [mining, boons];
