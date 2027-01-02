import type { SiteKind } from '../../universe/sites';
import type { LayerMaker, PlaceMaker } from '../field';
import { Fauna } from '../fauna';
import { Finds } from '../finds';
import { Forage } from '../forage';
import { Moonfall } from '../moonfall';
import { Ranch } from '../ranch';
import { Rover } from '../rover';
import { Outdoors } from '../solids';
import { Streetwise } from '../streetwise';
import { Diving } from '../diving';
import { Sled } from '../sled';
import { TOWN_LAYERS } from '../towns';
import { STEAD_LAYERS } from '../steads';
import { Reef } from './reef';
import { Bones } from './bones';
import { boons } from './boons';
import { CampPlace } from './camp';
import { cave } from './cave';
import { Geysers } from './geyser';
import { Grove } from './grove';
import { Leads } from './leads';
import { mining } from './mining';
import { nest } from './nest';
import { OutpostPlace } from './outpost';
import { PodPlace } from './pod';
import { ReefPlace } from './coral';
import { ruin } from './ruin';
import { shrine } from './shrine';
import { SunkenPlace } from './sunken';
import { DeepPlace } from './deep';
import { DomePlace } from './dome';
import { WreckPlace } from './wreck';

/** Who builds what. A kind of site that is not on this list does not turn up. */
export const PLACES: Partial<Record<SiteKind, PlaceMaker>> = {
  ruin, shrine, cave, nest,
  camp: (s, b, c) => new CampPlace(s, b, c), wreck: (s, b, c) => new WreckPlace(s, b, c), outpost: (s, b, c) => new OutpostPlace(s, b, c), pod: (s, b, c) => new PodPlace(s, b, c),
  geyser: (s, b, c) => new Geysers(s, b, c), bones: (s, b, c) => new Bones(s, b, c), grove: (s, b, c) => new Grove(s, b, c),
  reef: (s, b, c) => new ReefPlace(s, b, c), sunken: (s, b, c) => new SunkenPlace(s, b, c), deep: (s, b, c) => new DeepPlace(s, b, c), dome: (s, b, c) => new DomePlace(s, b, c),
};
/** Things that are everywhere. */
export const LAYERS: readonly LayerMaker[] = [(b, c) => new Outdoors(b, c), mining, boons, (b, c) => new Leads(b, c), (b, c) => new Finds(b, c), (b, c) => new Forage(b, c), (b, c) => new Streetwise(b, c), (b, c) => new Rover(b, c), (b, c) => new Ranch(b, c), (b, c) => new Fauna(b, c), (b, c) => new Diving(b, c), (b, c) => new Reef(b, c), (b, c) => new Sled(b, c), (b, c) => new Moonfall(b, c), ...TOWN_LAYERS, ...STEAD_LAYERS];
