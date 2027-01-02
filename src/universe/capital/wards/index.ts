import type { WardDef, WardId } from '../kit';
import garrison from './garrison';
import oldtown from './oldtown';
import exchange from './exchange';
import heights from './heights';
import launch from './launch';
import palace from './palace';
import arcades from './arcades';
import strip from './strip';
import motor from './motor';
import folk1 from './folk1';
import folk2 from './folk2';
import folk3 from './folk3';
import lowlights from './lowlights';
import stacks from './stacks';
import voice from './voice';
import pleasure from './pleasure';

export const WARDS: Record<WardId, WardDef> = { garrison, oldtown, exchange, heights, launch, palace, arcades, strip, motor, folk1, folk2, folk3, lowlights, stacks, voice, pleasure };
