import { PEOPLE_IDS, PEOPLES } from '../../universe/peoples';
import { fits, type Drawer } from './index';

/** Light that comes from something bigger than a lamp, for every people in their own colours. */
fits(Object.fromEntries(PEOPLE_IDS.map((p): [string, Drawer] => [`${p}-halo`, (d, f) => d.g.glow(0, f.t, 0, d.r.pick(PEOPLES[p].light), 14 + f.hx * 3, f.hx * 1.5)])));
