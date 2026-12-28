import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { Finds } from '../finds';
import { Forage } from '../forage';
import { Streetwise } from '../streetwise';
import { Bones } from './bones';
import { Geysers } from './geyser';
import { Grove } from './grove';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  geyser: (s, b, c) => new Geysers(s, b, c), bones: (s, b, c) => new Bones(s, b, c), grove: (s, b, c) => new Grove(s, b, c),
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
  (b, c) => new Finds(b, c), (b, c) => new Forage(b, c), (b, c) => new Streetwise(b, c),
];
