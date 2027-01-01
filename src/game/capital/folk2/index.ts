import { Streets } from '../folk/streets';
import type { WardKit } from '../kit';
import combhall from './combhall';
import festival from './festival';
import glasstheatre from './glasstheatre';
import nightgarden from './nightgarden';

export default { plots: { festival, glasstheatre, nightgarden, combhall }, layer: (b, c) => new Streets('folk2', b, c) } satisfies WardKit;
