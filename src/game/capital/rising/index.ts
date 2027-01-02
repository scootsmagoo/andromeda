import type { WardKit } from '../kit';
import { Rising } from './layer';
/** The Rising: the story of getting him out. Fray's itself is a plot of the Arcades. */
export default { layer: (b, c) => new Rising(b, c) } satisfies WardKit;
