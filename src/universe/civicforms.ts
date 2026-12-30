import type { Rng } from '../core/rng';
import type { Block } from './cityvol';
import { build, type Taste } from './cityforms';
import type { Scheme, Zone } from './zoning';

/** Public buildings: the two that say what a town is for, the precinct, the hub of the lines, and the heart of a people's quarter. */
export function civicBlock(o: Block, rng: Rng, T: Taste, _z: Zone, _s: Scheme) { build(o, rng, T); }
