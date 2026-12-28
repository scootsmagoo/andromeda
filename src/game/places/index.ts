import type { SiteKind } from '../../universe/sites';
import { CampPlace } from './camp';
import type { LayerMaker, PlaceMaker } from '../field';
<<<<<<< HEAD
import { boons } from './boons';
import { cave } from './cave';
import { mining } from './mining';
import { nest } from './nest';
import { OutpostPlace } from './outpost';
import { PodPlace } from './pod';
import { ruin } from './ruin';
import { shrine } from './shrine';
import { WreckPlace } from './wreck';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  ruin, shrine, cave, nest,
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [mining, boons];
=======
import { Leads } from './leads';
import { OutpostPlace } from './outpost';
import { PodPlace } from './pod';
import { WreckPlace } from './wreck';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  camp: (s, b, c) => new CampPlace(s, b, c), wreck: (s, b, c) => new WreckPlace(s, b, c), outpost: (s, b, c) => new OutpostPlace(s, b, c), pod: (s, b, c) => new PodPlace(s, b, c),
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [
  (b, c) => new Leads(b, c),
];
>>>>>>> wt-scout
