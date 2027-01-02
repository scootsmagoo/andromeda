import type { Block, SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import type { Rng } from '../../core/rng';
import type { HullStyle } from '../civ';
import { ground } from './doors';
import { about } from './harbour';
import type { CivicForm } from './index';

const S = Skin, WALL: Record<HullStyle, SkinId> = { brass: S.Brick, clean: S.Curtain, patched: S.Industrial, crystal: S.Crystal, organic: S.Wood, iron: S.Metal };
export interface Rib { x: number; w: number; h: number; y: number; sq: number }
/** The Breaking Yard. Half a ship lies along it on cradles: engines still on at one end, and at the other whatever the week has left. */
export function wreckage(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, z = g.z - g.D * 0.1, x0 = g.x - g.W + 12, long = g.W * 2 - 34, n = 14, w = 15.5, h = 12.5, y = 17.5;
  const ribs: Rib[] = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = t < 0.14 ? 0.74 + t * 1.86 : 1; return { x: x0 + long * t, w: w * k, h: h * k, y, sq: 3 }; });
  // From here on forward the plates are off, more of them each bay; the decks end one after another.
  return { ...g, z0, z1, z, ribs, bay: long / n, cut: 7, decks: [y - 6.6, y - 0.4, y + 5.6].map((b, i) => ({ b, x1: x0 + long * (0.97 - i * 0.16) })), office: { x: g.x - g.W * 0.5, z: z1 - 14 - 6, hx: 14, hz: 6, t: 8.4 }, nose: { x: g.x + g.W * 0.42, z: z1 - 17 }, cranes: [{ x: g.x + g.W * 0.12, z: z0 + 9, h: 58 }, { x: g.x + g.W * 0.8, z: z0 + 11, h: 47 }], piles: [-0.8, -0.56, -0.3].map((k) => ({ x: g.x + g.W * k, z: z0 + 8 })) };
}
/** The Salvage halls: three of them, with somebody's hulls for roofs, and heaps behind for a magnet to pick over. */
export function halls(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, hz = g.D * 0.42, sp = (g.W - 4) * 0.66, z = z1 - 16 - hz;
  return { ...g, z0, z1, z, hz, t: 7.4, hx: sp / 2 - 2.6, halls: [-1, 0, 1].map((k) => ({ x: g.x + k * sp, k })), crane: { x: g.x, z: z0 + 20, h: 36, reach: Math.min(g.W * 0.72, 48) }, heaps: [[-0.66, 15, 13], [-0.34, 27, 9], [0.34, 13, 10], [0.68, 24, 14], [0.02, 6, 6]].map(([k, d, r]) => ({ x: g.x + g.W * k!, z: z0 + d! + 2, r: r!, t: r! * 0.62 })) };
}

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = wreckage(o), { ribs: R, z } = c, first = R[0]!, wall = WALL[T.style];
  // Inside: decks to walk on, bulkheads between, and a keel. The skin over them is in render/civic.
  for (const [i, d] of c.decks.entries()) p.box((first.x + 6 + d.x1) / 2, z, (d.x1 - first.x - 6) / 2, i === 1 ? 14.2 : 12, d.b, d.b + 0.5, S.Metal);
  for (const i of [2, 5, 8, 11]) for (const s of [-1, 1]) { const t = i === 11 ? c.decks[1]!.b + 0.5 : i === 8 ? c.decks[2]!.b : c.decks[2]!.b + 4; p.box(R[i]!.x, z + s * 7.6, 0.35, 5.6, c.decks[0]!.b, t, S.Metal); }
  p.box((first.x + R[14]!.x) / 2, z, (R[14]!.x - first.x) / 2, 1.6, 5.4, 6.8, S.Metal);
  p.next(); for (const i of [1, 4, 7, 10, 13]) for (const s of [-1, 1]) { p.box(R[i]!.x, z + s * 8.6, 1.5, 3.4, 0, 6.3, S.Solid, 0.8); p.box(R[i]!.x, z + s * 11.4, 1.2, 1, 6.3, 9.4, S.Solid); }
  // A stair up to the lowest deck, at the open end.
  const top = c.decks[0]!.b + 0.5, sx = R[14]!.x + 1.2; for (let i = 0; i < 24; i++) p.box(sx - 3, z + 22 - i * 0.7, 1.5, 0.4, 0, ((i + 1) / 24) * top, S.Metal); p.box(sx - 3, z + 4.6, 1.5, 1.3, top - 0.4, top, S.Metal);
  p.next(); const f = c.office; p.box(f.x, f.z, f.hx, f.hz, 0, f.t, wall); p.box(f.x, f.z, f.hx + 0.5, f.hz + 0.5, f.t, f.t + 0.8, S.Solid);
  p.next(); for (const q of c.piles) for (let i = 0; i < 5; i++) p.box(q.x + rng.range(-0.6, 0.6), q.z + rng.range(-0.5, 0.5), 5.6 - i * 0.2, 3.9, i * 0.7, i * 0.7 + 0.55, S.Metal);
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = halls(o), wall = WALL[T.style];
  for (const h of c.halls) {
    p.next(); const zf = c.z + c.hz, mid = !h.k, door = mid ? 4.5 : 5.5;
    // Walls, open at both ends: one may walk through any but the middle, which has the office across the front of it.
    for (const s of [-1, 1]) { p.box(h.x + s * (c.hx - 0.6), c.z, 0.6, c.hz, 0, c.t, S.Metal); p.box(h.x + s * (door + (c.hx - door) / 2), zf - 0.6, (c.hx - door) / 2, 0.6, 0, c.t, S.Metal); p.box(h.x + s * (door + (c.hx - door) / 2), c.z - c.hz + 0.6, (c.hx - door) / 2, 0.6, 0, c.t, S.Metal); }
    p.box(h.x, zf - 0.6, door, 0.6, 5.4, c.t, S.Metal); p.box(h.x, c.z - c.hz + 0.6, door, 0.6, 5.4, c.t, S.Metal); p.box(h.x, c.z, c.hx, c.hz, c.t, c.t + 0.5, S.Metal);
    if (mid) { p.box(h.x, zf - 4, c.hx + 0.4, 4.1, 0, c.t + 5, wall); p.box(h.x, zf - 4, c.hx + 0.9, 4.6, c.t + 5, c.t + 5.9, S.Solid); }
    // Benches down the sides, with what is for sale.
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) p.box(h.x + s * (c.hx - 2.6), c.z - c.hz + 6 + i * ((c.hz * 2 - 18) / 5), 1, 2.6, 0, 0.9, S.Metal);
  }
  for (const h of c.heaps) { p.next(); p.drum(h.x, h.z, h.r, 0, h.t * 0.45, S.Metal, 0.72, 8); p.drum(h.x, h.z, h.r * 0.68, h.t * 0.45, h.t * 0.92, S.Metal, 0.36, 8); }
}

const YARD = [['x:cutbin', 2.4, 0.95, 0.6, 1.2, true], ['x:nozzle', 2, 0.8, 0.8, 1.2, true], ['x:portholes', 1.4, 0.95, 0.35, 0.9, true], ['crates', 1, 1.1, 0.8, 1.5, true], ['barrels', 1, 0.9, 0.7, 1, true]] as const;
export const breakers: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const c = wreckage(p.o), e = c.x + c.W; for (let x = c.x - c.W * 0.14; x < e - 1.4; x += 2.7) if (Math.abs(x - c.x - c.W * 0.05) > 5) p.try('x:plate', x, c.z1 - 1.2, 1.25, 0.3, 2.6, true, 0);
      about(p, 40, YARD, [c.x - c.W + 4, e - 4, c.z - 17, c.z + 17]); about(p, 22, YARD, [c.x - c.W * 0.1, e - 4, c.z + 19, c.z1 - 4]); about(p, 14, YARD, [c.x - c.W * 0.2, e - 4, c.z0 + 3, c.z - 18]);
      for (const k of [-0.9, -0.24, 0.2, 0.9]) p.try('lamp', c.x + c.W * k, c.z1 - 4, 0.2, 0.2, 4.2); for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) p.try('lamp', c.x + c.W * k, c.z + 18, 0.2, 0.2, 4.2);
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const c = halls(p.o); for (const h of c.halls) { about(p, 14, YARD, [h.x - c.hx + 5, h.x + c.hx - 5, c.z - c.hz + 4, c.z + c.hz - 10]); for (const k of [-0.5, 0.35]) p.put('x:hanglamp', h.x, c.z + c.hz * k, 0.2, 0.2, c.t); }
      about(p, 34, YARD, [c.x - c.W + 3, c.x + c.W - 3, c.z0 + 3, c.z - c.hz - 3]); for (const s of [-1, 1]) for (const k of [0.36, 0.9]) p.try('lamp', c.x + s * c.W * k, c.z1 - 5, 0.2, 0.2, 4.2);
      for (const s of [-1, 1]) for (const k of [0.45, 0.8]) p.try(k > 0.6 ? 'x:nozzle' : 'x:portholes', c.x + s * c.W * k, c.z1 - 9, 0.95, 0.8, 1.2, true, 0);
    },
  },
};
