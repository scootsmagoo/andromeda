import type { WardKit } from '../kit';
import { Gantry } from './gantry';
import { Port } from './port';
export { boardShip, homeward, nextLaunch, onLaunch, setBound } from './hook';

/** The Launch Fields: where the surplus of the city is put on ships. */
export default { plots: { gantry: (s, b, c) => new Gantry(s, b, c) }, layer: (b, c) => new Port(b, c) } satisfies WardKit;
