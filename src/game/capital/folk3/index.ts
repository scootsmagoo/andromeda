import { Streets } from '../folk/streets';
import type { WardKit } from '../kit';
import namingworks from './namingworks';
import sanctuary from './sanctuary';
import slowmoot from './slowmoot';

export default { plots: { sanctuary, slowmoot, namingworks }, layer: (b, c) => new Streets('folk3', b, c) } satisfies WardKit;
