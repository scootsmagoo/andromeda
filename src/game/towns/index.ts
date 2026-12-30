import type { LayerMaker } from '../field';
import { Civics } from './civics';
import { Enclaves } from './enclaves';
import { Outskirts } from './outskirts';
import { Patrol } from './patrol';
import { Cruisers } from './pursuit-cars';
import { Transit } from './transit';

/** Everything that goes on in and around towns, as layers of the outdoors: field.ts. They are there on every solid world, so each looks at `c.city` first. */
export const TOWN_LAYERS: readonly LayerMaker[] = [(b, c) => new Transit(b, c), (b, c) => new Civics(b, c), (b, c) => new Enclaves(b, c), (b, c) => new Outskirts(b, c), (b, c) => new Patrol(b, c), (b, c) => new Cruisers(b, c)];
