import type { Rng } from '../core/rng';
import type { Block } from './cityvol';
import { build, type Taste } from './cityforms';
import type { Enclave } from './zoning';

/** What each people puts on an ordinary block of its own quarter. */
export function enclaveBlock(o: Block, rng: Rng, T: Taste, _e: Enclave) { build(o, rng, T); }
