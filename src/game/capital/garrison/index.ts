import type { WardKit } from '../kit';
import { Armoury } from './armoury';
import { Barracks } from './barracks';
import { Prison } from './prison';
import { School } from './school';
import { Street } from './street';
import { Walkers } from './walkers';

const kit: WardKit = { plots: { prison: (s, b, c) => new Prison(s, b, c), barracks: (s, b, c) => new Barracks(s, b, c), school: (s, b, c) => new School(s, b, c), armoury: (s, b, c) => new Armoury(s, b, c), walkers: (s, b, c) => new Walkers(s, b, c) }, layer: (b, c) => new Street(b, c) };
export default kit;
