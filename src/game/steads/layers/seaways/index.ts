import { peopled } from '../../../../universe/steads';
import type { WorldLayer } from '../../kit';
import { SeaLife, seas } from './sealife';

export default { suits: (d) => !!d.ocean && peopled(d) && d.type !== 'toxic', make: (b, c) => { const s = new SeaLife(b, c); seas.set(b, s); return s; } } satisfies WorldLayer;
