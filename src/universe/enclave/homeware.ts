import { RIDGE, Skin, type Block, type SkinId } from '../cityvol';
import type { FitKind, Plan } from '../streetplan';
import type { PeopleId } from '../peoples';
import { crowded, facing, low, mid, on, open, set, walls } from './lay';

/**
 * What makes a street of theirs lived in rather than built: cloth out to dry, bells, a table with room at it, colour on a wall
 * at the height of an eye. Put out last, where the rest has left room. Drawn in render/fits/homeware.ts.
 */
const S = Skin;
type Wares = { /** On bare wall at the ground: what, how high, half its width, how often, and what it hangs on. */ wall: readonly (readonly [k: FitKind, t: number, half: number, often: number])[]; skins: readonly SkinId[]; /** Metres of wall to each. */ step: number; /** Out in the open: what, half extents, height, whether one walks into it, how many at the heart and elsewhere, how far from its like. */ yard: readonly (readonly [k: FitKind, hx: number, hz: number, t: number, solid: boolean, heart: number, rest: number, gap: number])[] };
const WARES: Partial<Record<PeopleId, Wares>> = {
  veshi: { wall: [['x:veshi.awn.trim', 2.9, 1.7, 0.4]], skins: [S.Lattice], step: 5, yard: [['x:veshi.dyeline', 2.3, 0.3, 4.6, false, 16, 9, 7], ['x:veshi.table', 0.9, 0.45, 0.7, true, 10, 5, 5]] },
  korrum: { wall: [['x:korrum.boss.trim', 3.2, 1.1, 0.42], ['x:korrum.hide.trim', 2.9, 1.8, 0.7]], skins: [S.Carved], step: 5.5, yard: [['x:korrum.bell', 0.9, 0.55, 3.3, true, 5, 2, 14], ['x:korrum.table', 1.5, 0.5, 0.75, true, 9, 4, 6]] },
  kyth: { wall: [], skins: [], step: 5, yard: [['x:kyth-veil', 0.4, 0.4, 5, true, 12, 6, 8], ['x:kyth-table', 0.75, 0.75, 0.7, true, 9, 4, 5.5], ['x:kyth-tapers', 0.55, 0.55, 0.5, true, 10, 5, 5]] },
  unowned: { wall: [['x:unowned-face', 2.6, 1.5, 0.24]], skins: [S.Cabin], step: 4.2, yard: [['x:unowned-table', 0.8, 0.8, 0.8, true, 8, 4, 6]] },
};
/** Seats go with a table: which, and how far from its middle. */
const SEATS: Partial<Record<string, readonly [FitKind, number, number]>> = { 'x:veshi.table': ['x:veshi.seat', 1, 2], 'x:korrum.table': ['x:korrum.seat', 1.05, 2], 'x:kyth-table': ['x:kyth-seat', 1.35, 2], 'x:unowned-table': ['x:unowned-seat', 1.3, 2] };

/** Whether a spot is out of the water: on a deck, or nowhere near any. */
export function ashore(o: Block) {
  const all = o.intact ?? o.vols, wet = all.filter((v) => v.skin === S.Water), deck = wet.length ? all.filter((v) => v.skin !== S.Water && v.b <= 0 && v.t > 0.3 && v.t < 1.4 && v.n !== RIDGE) : [];
  return (x: number, z: number) => !wet.some((v) => Math.abs(x - v.x) < v.hx && Math.abs(z - v.z) < v.hz) || deck.some((v) => { const a = Math.abs(x - v.x), b = Math.abs(z - v.z); return a < v.hx - 0.4 && b < v.hz - 0.4 && (v.n === 4 || Math.hypot(a / v.hx, b / v.hz) < 0.92); });
}
export function dress(p: Plan, people: PeopleId, heart: boolean) {
  const W = WARES[people]; if (!W) return;
  const { o, r } = p, l = o.lot, c = mid(l);
  for (const w of W.wall.length ? walls(o, W.skins, 1.7) : []) {
    const n = Math.max(1, Math.round((w.half * 2) / W.step)); if (w.edge < 0.4) continue;
    for (let i = 0; i < n; i++) {
      const at = ((2 * i + 1) / n - 1) * w.half, [k, t, half, often] = W.wall[W.wall.length > 1 && r.chance(0.5) ? 1 : 0]!; if (!r.chance(often) || half > w.half + 0.2 || w.v.t - w.v.b < t + 0.3) continue;
      if (!open(p, w, at, half, 0.9)) continue; const [x, z] = on(w, at, 0);
      // Not across a door or a shop: those hang flat on the wall and are in nobody's way.
      if (p.out.some((f) => Math.abs(f.x - x) + Math.abs(f.z - z) < half + f.hx + 0.2 && Math.hypot(f.x - x, f.z - z) < half + f.hx)) continue;
      p.put(k, x, z, half, 0.1, t, false, w.a);
    }
  }
  const dry = ashore(o);
  for (const [k, hx, hz, t, solid, most, rest, gap] of W.yard) {
    let got = 0; const want = heart ? most : rest, had: [number, number][] = [];
    for (let i = 0; i < 220 && got < want; i++) {
      // Towards the middle at the heart, all over the plot elsewhere; and never in the two ways straight through.
      const q = heart ? Math.sqrt(r.next()) * 0.85 : 1, x = c.x + r.range(-1, 1) * (c.hx - 2) * q, z = c.z + r.range(-1, 1) * (c.hz - 2) * q, d = Math.hypot(x - c.x, z - c.z), a = r.int(0, 3) * 1.5707963;
      if (d < 10 || Math.min(Math.abs(x - c.x), Math.abs(z - c.z)) < 3.2 || !dry(x, z) || had.some(([u, v]) => Math.hypot(u - x, v - z) < gap)) continue;
      const seat = SEATS[k], room = seat ? seat[1] + 1.1 : 0.9; if (!clear(o, x, z, Math.max(hx, hz) + room, p)) continue;
      if (!set(p, k, x, z, hx, hz, t, solid, a, 0.3)) continue; got++; had.push([x, z]);
      if (seat) for (const s of [-1, 1]) { const u = x - Math.sin(a) * seat[1] * s, v = z + Math.cos(a) * seat[1] * s; if (dry(u, v)) p.put(seat[0], u, v, 1.1, 0.34, 0.45, false, facing(x - u, z - v)); }
    }
  }
}
/** Open ground all round, and nobody's things on it. */
const clear = (o: Block, x: number, z: number, r: number, p: Plan) => !low(o).some((v) => Math.abs(x - v.x) < v.hx + r && Math.abs(z - v.z) < v.hz + r) && !crowded(p, x, z, r, r);

/** Lit paper boats let go on the water of an evening, in strings, as the stream has them. */
export function afloat(p: Plan, wet: (x: number, z: number) => boolean, n: number) {
  const { r, o } = p, l = o.lot; let got = 0;
  for (let i = 0; i < n * 12 && got < n; i++) { const x = r.range(l[0] + 2, l[1] - 2), z = r.range(l[2] + 2, l[3] - 2); if ([[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].every(([a, b]) => wet(x + a!, z + b!)) && !crowded(p, x, z, 1.1, 1.1)) { p.put('x:veshi.raft.flat', x, z, 1.1, 1.1, 0.3, false, r.range(0, 6.28)); got++; } }
}
