import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { Finds } from '../finds';
import { Forage } from '../forage';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
  (b, c) => new Finds(b, c), (b, c) => new Forage(b, c),
];
