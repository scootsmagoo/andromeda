import type { Block } from '../cityvol';
import type { CityLook } from '../citylook';
import type { HullStyle } from '../civ';
import { streetPlan, type Fit } from '../streetplan';

/** Somewhere for somebody to be. `a` faces them the way they would look: see streetplan.ts for what an angle means. */
export interface Spot { x: number; z: number; a: number; k: 'stall' | 'shop' | 'sit' | 'stage' | 'shrine' | 'cook' }
/** What the end of a kind's name says goes on there; how far from its middle one stands, behind it (-) or before it (+). */
const DOES: readonly (readonly [RegExp, Spot['k'], number])[] = [[/stall$/, 'stall', -1], [/counter$/, 'shop', 1], [/grill$/, 'cook', -1], [/seat$/, 'sit', 0], [/stage$/, 'stage', 0], [/shrine$/, 'shrine', 1]];

/**
 * Where people belong in a quarter, worked out from the things that stand in its streets, so that nobody has to keep a second
 * list. Whoever keeps a stall or a fire is behind it facing out, customers and the devout are in front facing in.
 */
export function spotsOf(o: Block, look: CityLook, style: HullStyle): Spot[] {
  const plan = streetPlan(o, look, style), solid = plan.filter((f) => f.solid), out: Spot[] = [];
  const shut = (x: number, z: number) => {
    for (const v of o.vols) if (v.t > 1.5 && v.b < 1.8 && Math.abs(x - v.x) < v.hx + 0.2 && Math.abs(z - v.z) < v.hz + 0.2) return true;
    return solid.some((f) => { const c = Math.cos(f.a), s = Math.sin(f.a), dx = x - f.x, dz = z - f.z, w = Math.abs(c) * f.hx + Math.abs(s) * f.hz, d = Math.abs(s) * f.hx + Math.abs(c) * f.hz; return Math.abs(dx) < w && Math.abs(dz) < d; });
  };
  for (const f of plan) {
    if (f.k[1] !== ':') continue;
    const does = DOES.find(([re]) => re.test(f.k)); if (!does) continue;
    const [, k, way] = does, at = (s: number): Spot => { const d = s ? s * (deep(f) + 0.45) : 0; return { x: f.x - Math.sin(f.a) * d, z: f.z + Math.cos(f.a) * d, a: s > 0 ? f.a + Math.PI : f.a, k }; };
    // Against a wall there is no behind: they come round the front instead.
    let p = at(way); if (way && shut(p.x, p.z)) p = at(-way); if ((way || f.solid) && shut(p.x, p.z)) continue;
    out.push(p);
  }
  return out;
}
const deep = (f: Fit) => f.hz;
