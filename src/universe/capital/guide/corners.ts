import { WARDS, metropole, wardAt, type WardId } from '..';
import { AVENUE, type Block, type CityLayout } from '../../citylayout';
import { SIDE_BLOCKS } from './size';

/** A finger of a street sign: what it says, how far, and which way it points: patch axes, +x right of the block and +z down it. */
export interface Finger { text: string; far: string; to: [number, number]; /** The ward across the street, and not a place in this one. */ big: boolean }
export interface Corner { key: number; cx: number; cy: number; /** Where the post stands, patch metres of the block. */ x: number; z: number; fingers: Finger[] }

const walk = (m: number) => `${Math.max(1, Math.round(m / 75))} min`;
/** The signpost of a block that lies along the edge of its ward, if it does: over the street is another ward, and here are two things worth the walk. */
export function cornerOf(L: CityLayout, o: Pick<Block, 'face' | 'cx' | 'cy' | 'lot'>): Corner | null {
  const M = metropole(L); if (!M || o.face !== M.face) return null; const x = o.cx - M.x0, y = o.cy - M.y0; if (x < 0 || y < 0 || x >= SIDE_BLOCKS || y >= SIDE_BLOCKS) return null;
  const own = wardAt(L, o.face, o.cx, o.cy)!, m = (v: number) => ((v % AVENUE) + AVENUE) % AVENUE, sx = m(x) === AVENUE - 1 ? 1 : m(x) === 0 ? -1 : 0, sy = m(y) === AVENUE - 1 ? 1 : m(y) === 0 ? -1 : 0; if (!sx && !sy) return null;
  const over: { w: WardId; to: [number, number] }[] = []; for (const [i, j] of [[sx, 0], [0, sy]] as const) { if (!i && !j) continue; const w = wardAt(L, o.face, o.cx + i, o.cy + j); if (w && w !== own) over.push({ w, to: [i, j ? -j : 0] }); }
  if (!over.length) return null;
  // At the corner of the block that is nearest to the other ward; along the edge, always the same end, so that there is one to a crossing.
  const ex = sx || 1, ey = sy || 1, px = ex > 0 ? o.lot[1] + 1.5 : o.lot[0] - 1.5, pz = ey > 0 ? o.lot[3] + 1.5 : o.lot[2] - 1.5, fingers: Finger[] = over.map((q) => ({ text: WARDS[q.w].name, far: '', to: q.to, big: true }));
  const near = M.plots.filter((p) => p.ward === own && (p.cx !== o.cx || p.cy !== o.cy)).map((p) => ({ p, dx: p.cx - o.cx, dy: p.cy - o.cy, d: Math.abs(p.cx - o.cx) + Math.abs(p.cy - o.cy) })).sort((a, b) => a.d - b.d).slice(0, 2);
  for (const q of near) fingers.push({ text: q.p.def.name, far: walk(q.d * 190), to: Math.abs(q.dx) >= Math.abs(q.dy) ? [Math.sign(q.dx), 0] : [0, -Math.sign(q.dy)], big: false });
  return { key: o.cx * 8192 + o.cy, cx: o.cx, cy: o.cy, x: px, z: -pz, fingers };
}
