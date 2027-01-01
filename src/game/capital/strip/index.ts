import type { WardKit } from '../kit';
import { Angle, Golden, Still, Temper, Upended } from './outside';
import { Street } from './street';

/** The Level Strip: five houses, one street, and a game that has never been lost. */
const kit: WardKit = {
  plots: { grandcasino: (s, b, c) => new Golden(s, b, c), eventemper: (s, b, c) => new Temper(s, b, c), stillwaters: (s, b, c) => new Still(s, b, c), arcadia: (s, b, c) => new Angle(s, b, c), upended: (s, b, c) => new Upended(s, b, c) },
  layer: (b, c) => new Street(b, c),
};
export default kit;
