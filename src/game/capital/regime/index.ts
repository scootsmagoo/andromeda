import type { WardKit } from '../kit';
import { Life } from './life';

/** In his service: the officer with the card, the jobs, what each rank does to a street, and what is left of it all. The Bureau itself is a plot of the palace ward. */
export default { layer: (b, c) => new Life(b, c) } satisfies WardKit;
