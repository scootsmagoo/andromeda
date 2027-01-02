import type { WardKit } from '../kit';
import { Farewell } from './farewell';
import { Gantry } from './gantry';
import { Harbour } from './harbour';
import { Port } from './port';
import { Terminal } from './terminal';
import { Yard } from './yard';
export { boardShip, homeward, nextLaunch, onLaunch, setBound } from './hook';

/** The Launch Fields: where the surplus of the city is put on ships. */
export default { plots: { terminal: (s, b, c) => new Terminal(s, b, c), gantry: (s, b, c) => new Gantry(s, b, c), harbour: (s, b, c) => new Harbour(s, b, c), yard: (s, b, c) => new Yard(s, b, c), farewell: (s, b, c) => new Farewell(s, b, c) }, layer: (b, c) => new Port(b, c) } satisfies WardKit;
