import type { WardKit } from '../kit';
import { Upright } from './hotel';
import { Terraces } from './terraces';
import { layer } from './layer';

/** The Heights: the Upright, the Hanging Terraces, the Stalks, the Great Organ, and what goes between them. */
const kit: WardKit = { plots: { hotel: (s, b, c) => new Upright(s, b, c), terraces: (s, b, c) => new Terraces(s, b, c) }, layer };
export default kit;
