import type { WardKit } from '../kit';
import { Circuit } from './circuit';
import { Mile } from './mile';
import { Scrapyard } from './scrapyard';
import { Showroom } from './showroom';
import { Viaduct } from './viaduct';
import { Works } from './works';

/** The Motor Mile: a showroom, a race, a works, a breaker's yard and whoever lives under the viaduct; and the jobs that start there. */
export default { plots: { showroom: (s, b, c) => new Showroom(s, b, c), circuit: (s, b, c) => new Circuit(s, b, c), viaduct: (s, b, c) => new Viaduct(s, b, c), scrapyard: (s, b, c) => new Scrapyard(s, b, c), halftrack: (s, b, c) => new Works(s, b, c) }, layer: (b, c) => new Mile(b, c) } satisfies WardKit;
