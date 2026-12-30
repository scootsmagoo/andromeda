import type { PlanetBody } from '../../../render/planet';
import type { Purpose } from '../../../universe/character';
import type { Block } from '../../../universe/cityvol';
import type { Ctx, Layer } from '../../field';
import { granary } from './granary';
import { pilgrim } from './pilgrim';
import { pleasure } from './pleasure';
import { signal } from './signal';
import { spa } from './spa';
import { university } from './university';

/** The parts of public buildings that move, make a noise or can be used, by purpose. */
export type LiveMaker = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser') => Layer;
export const CIVIC_LIVE: Partial<Record<Purpose, LiveMaker>> = { granary, pilgrim, pleasure, signal, spa, university };
