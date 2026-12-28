import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { ruin } from './ruin';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  ruin,
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
];
