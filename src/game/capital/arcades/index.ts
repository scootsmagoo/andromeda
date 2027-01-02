import type { WardKit } from '../kit';
import { Galleria, Market } from './outside';
import { streets } from './streets';
import { Fray } from '../rising/fray';
/** The Arcades: the Great Galleria, Umbrella Market, and the shops in every street of Venar Prime. */
const kit: WardKit = { plots: { galleria: (s, b, c) => new Galleria(s, b, c), bazaar: (s, b, c) => new Market(s, b, c), curtains: (s, b, c) => new Fray(s, b, c) }, layer: streets };
export default kit;
