import type { Block } from '../cityvol';
import type { Purpose } from '../character';

/**
 * Where the main door of a public building is, in block metres, and which way one walks out of it: (-sin a, cos a), as for
 * everything on a street plan. In front of it lie eight metres of level, empty paving. Whatever is behind it goes by this.
 */
export interface Door { x: number; z: number; a: number }
type At = (o: Block) => Door;
/** Middle of the open ground of a block, and half of it each way. */
export const ground = (o: Block) => { const [x0, x1, z0, z1] = o.lot; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, W: (x1 - x0) / 2, D: (z1 - z0) / 2 }; };
/** On the side of the block where z is greatest, so many metres in from the pavement and so many along. */
const front = (inset: number, along = 0): At => (o) => { const g = ground(o); return { x: g.x + along, z: o.lot[3] - inset, a: 0 }; };
export const DOORS: Partial<Record<Purpose, { great: At; lesser: At }>> = {
  harbour: { great: front(17), lesser: front(14) },
  bazaar: { great: front(12), lesser: front(12) },
  forge: { great: front(16), lesser: front(14) },
  breakers: { great: front(14), lesser: front(14) },
  court: { great: front(34), lesser: front(12) },
  observatory: { great: front(30), lesser: front(16) },
};
/** The main door of the great or lesser building on a block, or null if that is not what stands there. */
export function doorOf(o: Block): Door | null {
  const c = o.zone?.civic;
  return (c === 'great' || c === 'lesser') && o.scheme ? DOORS[o.scheme.purpose]?.[c](o) ?? null : null;
}
