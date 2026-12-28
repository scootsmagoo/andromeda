import type { SiteKind } from '../../universe/sites';
import { CampPlace } from './camp';
import type { LayerMaker, PlaceMaker } from '../field';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  camp: (s, b, c) => new CampPlace(s, b, c),
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
];
