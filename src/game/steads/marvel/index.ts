import type { PlanetBody } from '../../../render/planet';
import { marvelAt, type Marvel } from '../../../universe/marvels';
import type { Ctx, Place, Stead, SteadMaker } from '../kit';
import { Carousel, Isles } from './aloft';
import { Glasswood, Splash } from './glass';
import { Pipes, Terraces } from './heat';
import { Hole } from './hole';
import { Icebridge } from './ice';
import { Canyon } from './stone';
import { Tree } from './tree';
import { Arch, Upfall } from './water';

type Make = new (s: Stead, b: PlanetBody, c: Ctx) => Place;
const OF: Record<Marvel, Make> = { tree: Tree, upfall: Upfall, arch: Arch, isles: Isles, carousel: Carousel, terraces: Terraces, pipes: Pipes, splash: Splash, glasswood: Glasswood, icebridge: Icebridge, canyon: Canyon, hole: Hole };
/** One of the great sights of a world. Which, is universe/marvels.ts; what they have in common is place.ts. */
const make: SteadMaker = (s, b, c) => new OF[marvelAt(b.def, s.nth)](s, b, c);
export default make;
