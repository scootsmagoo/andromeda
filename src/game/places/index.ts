import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { mining } from './mining';
import { boons } from './boons';
import { ruin } from './ruin';
import { shrine } from './shrine';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  ruin, shrine,
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
  mining,
  boons,
];
