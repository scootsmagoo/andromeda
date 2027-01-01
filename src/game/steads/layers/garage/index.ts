import { Garage } from '../../../motor/garage';
import type { WorldLayer } from '../../kit';

/** The player's own vehicles, wherever there are streets to drive them in. */
export default { suits: (d) => !!d.prime || d.type === 'city' || d.cities.length > 0, make: (b, c) => new Garage(b, c) } satisfies WorldLayer;
