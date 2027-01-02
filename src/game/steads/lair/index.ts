import type { SteadMaker } from '../kit';
import { Lair } from './place';
/** The home of a giant that is the only one of its kind. What each is like is in a file of its own; how they are drawn, in render/steads/lair-*.ts. */
const make: SteadMaker = (s, b, c) => new Lair(s, b, c);
export default make;
