import { peopled } from '../../../../universe/steads';
import type { WorldLayer } from '../../kit';
import { openOffices } from './feed';
import { SeaLife, seas } from './sealife';

openOffices();

export default { suits: (d) => !!d.ocean && peopled(d) && d.type !== 'toxic', make: (b, c) => { const s = new SeaLife(b, c); seas.set(b, s); return s; } } satisfies WorldLayer;
