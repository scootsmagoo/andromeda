import type { Rng } from '../../core/rng';
import type { Block } from '../cityvol';
import type { Taste } from '../cityforms';
import type { Purpose } from '../character';
import type { Plan } from '../streetplan';
import type { Scheme } from '../zoning';
import { bazaar } from './bazaar';
import { breakers } from './breakers';
import { court } from './court';
import { forge } from './forge';
import { granary } from './granary';
import { harbour } from './harbour';
import { hub } from './hub';
import { observatory } from './observatory';
import { pilgrim } from './pilgrim';
import { pleasure } from './pleasure';
import { precinct } from './precinct';
import { signal } from './signal';
import { spa } from './spa';
import { university } from './university';

/** A public building: its walls, and what stands about it (after the usual kerb things). */
export interface CivicForm { build(o: Block, rng: Rng, T: Taste, s: Scheme): void; fit?(p: Plan, s: Scheme): void }
/** The two that say what a town is for. */
export const GREAT: Record<Purpose, { great: CivicForm; lesser: CivicForm }> = { harbour, bazaar, granary, spa, forge, breakers, pleasure, signal, pilgrim, university, court, observatory };
export { hub, precinct };
export const civicForm = (what: 'great' | 'lesser' | 'precinct' | 'hub', s: Scheme): CivicForm => (what === 'hub' ? hub : what === 'precinct' ? precinct : GREAT[s.purpose][what]);
