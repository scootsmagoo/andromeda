import type { WonderMaker } from '../../wilds/kit';
import { Fitting } from './fitting';
import { Level } from './level';
import { Straight } from './straight';
import { moonId } from './spots';
import { Triad } from './triad';

Triad.maker = (t, id, c) => (id === 0 ? new Fitting(t, id, c) : id === 1 ? new Level(t, id, c) : new Straight(t, id, c));
const make: WonderMaker = (c) => Triad.of(c).thing(moonId(c.def.id), c);
export default make;
