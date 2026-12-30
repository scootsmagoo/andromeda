import { hex } from '../../core/math';
import { PEOPLE_IDS, PEOPLES, type PeopleId } from '../../universe/peoples';
import { Skin } from '../../universe/cityvol';
import { fits, type Drawer } from './index';

/** Each people's own ground, one flat sheet to a block, and light that comes from something bigger than a lamp. */
const LAID: Partial<Record<PeopleId, readonly [number, string]>> = { nuumi: [1, '#35344c'], thessil: [2, '#5a4630'], kyth: [3, '#8a5a24'], unowned: [4, '#8c9196'] };
const t: Record<string, Drawer> = {};
for (const p of PEOPLE_IDS) {
  const l = LAID[p]; if (l) t[`${p}-yard`] = (d, f) => d.box(0, 0, f.hx, f.hz, -0.4, f.t, Skin.Yard, hex(l[1]), 4, 1, l[0]);
  t[`${p}-halo`] = (d, f) => d.g.glow(0, f.t, 0, d.r.pick(PEOPLES[p].light), 14 + f.hx * 3, f.hx * 1.5);
}
fits(t);
