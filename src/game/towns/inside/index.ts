import type { Purpose } from '../../../universe/character';
import type { HullStyle } from '../../../universe/civ';
import type { Block } from '../../../universe/cityvol';
import type { Scheme } from '../../../universe/zoning';
import type { Ctx, Room } from '../../field';
import { INSIDE_ONE } from './one';
import { INSIDE_TWO } from './two';

/** What an inside gets to know about where it is. Two towns with the same purpose must not have the same rooms: use `seed` and `style`. */
export interface InsideOf { what: 'great' | 'lesser'; purpose: Purpose; /** What the building is called. */ name: string; town: string; style: HullStyle; seed: number; scheme: Scheme; block: Block }
export type InsideMaker = (c: Ctx, of: InsideOf) => Room;
type Table = Partial<Record<Purpose, { great?: InsideMaker; lesser?: InsideMaker }>>;
/** The insides of public buildings. What is not here has its doors shut. */
export const INSIDES: Table = { ...INSIDE_ONE, ...INSIDE_TWO };
export type { Table as InsideTable };
