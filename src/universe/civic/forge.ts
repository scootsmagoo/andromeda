import type { Block, SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import type { Rng } from '../../core/rng';
import type { HullStyle } from '../civ';
import { ground } from './doors';
import { about } from './harbour';
import type { CivicForm } from './index';

const S = Skin, WALL: Record<HullStyle, SkinId> = { brass: S.Solid, clean: S.Solid, patched: S.Metal, crystal: S.Crystal, organic: S.Wood, iron: S.Metal };
/** One pour every ten seconds, twelve moulds in the round. */
export const BEAT = 10, MOULD = { hx: 1.7, hz: 2.3, t: 1.05 };

/** The Great Foundry: one long hall with an opening a ship could be brought in by, blast furnaces behind it, chimneys behind those. */
export function works(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, hall = { x0: g.x - g.W + 3, x1: g.x + g.W - 3, z: z1 - 16 - 17, hz: 17, t: 19, top: 29 }, back = hall.z - hall.hz, port = { x: g.x + g.W * 0.24, half: 13, h: 15.5 };
  const furnaces = [-0.56, 0, 0.56].map((k) => ({ x: g.x + g.W * k, z: (back + z0) / 2 + 3, r: 6, t: 33 })), chimneys = [-0.78, -0.28, 0.28, 0.78].map((k, i) => ({ x: g.x + g.W * k, z: z0 + 6.5, r: 3.4 + (i % 2) * 0.5, t: 84 + ((o.key >>> (i * 3)) & 7) * 4.5 }));
  return { ...g, z0, z1, hall, back, port, furnaces, chimneys, moulds: Array.from({ length: 12 }, (_, i) => ({ x: port.x - 8 + (i - 5.5) * 4.6, z: hall.z - 4 })), loop: { x: g.x, z: (back + z0) / 2 + 3, hx: g.W - 7, hz: 11.5, r: 9 } };
}
/** The Casting yard: moulds in the open, a gantry over them, and whatever turned out well stood by the street. */
export function castings(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, shop = { x: g.x, z: z1 - 14 - 7.5, hx: g.W * 0.64, hz: 7.5, t: 13 }, lane = { z: (shop.z - shop.hz + z0) / 2 + 2, half: 21 };
  return { ...g, z0, z1, shop, lane, moulds: Array.from({ length: 12 }, (_, i) => ({ x: g.x + ((i % 6) - 2.5) * 19, z: lane.z + (i < 6 ? -8.6 : 8.6) })), stock: Array.from({ length: 7 }, (_, i) => ({ x: g.x - g.W * 0.42 + i * g.W * 0.19, z: z0 + 6.5, r: 3 + ((o.key >>> (i * 2)) & 3) * 0.35, kind: ((o.key >>> (i * 3 + 1)) & 7) % 3 })), bell: { x: g.x + g.W - 12, z: z1 - 14 }, cupola: { x: g.x - g.W + 11, z: z0 + 9, r: 5, t: 24 }, stack: { x: g.x - g.W + 24, z: z0 + 7, r: 2.8, t: 66 }, tank: { x: g.x + g.W - 12, z: z0 + 9 } };
}

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), w = works(o), { hall: h, port: q } = w, wall = WALL[T.style], cx = (h.x0 + h.x1) / 2, hx = (h.x1 - h.x0) / 2, zf = h.z + h.hz - 1, zb = h.z - h.hz + 1;
  const along = (a: number, b: number, z: number, b0: number, t: number) => { if (b - a > 0.3) { p.box((a + b) / 2, z, (b - a) / 2, 1, b0, t, wall); if (!b0) p.box((a + b) / 2, z, (b - a) / 2 + 0.2, 1.3, 0, 1.4, S.Solid); } };
  // Front, with the great opening; back, with two for the carts; ends.
  along(h.x0, q.x - q.half, zf, 0, h.t); along(q.x + q.half, h.x1, zf, 0, h.t); along(q.x - q.half, q.x + q.half, zf, q.h, h.t);
  along(h.x0, w.x - 5, zb, 0, h.t); along(w.x + 5, h.x1, zb, 0, h.t); along(w.x - 5, w.x + 5, zb, 8, h.t);
  for (const e of [h.x0 + 1, h.x1 - 1]) p.box(e, h.z, 1, h.hz - 2, 0, h.t, wall);
  // Buttresses, and columns for the crane inside.
  for (let x = h.x0 + 1.4; x <= h.x1 - 1; x += (hx * 2 - 2.8) / 12) { if (Math.abs(x - q.x) > q.half + 0.5 && Math.abs(x - w.x + w.W * 0.45) > 4.6) p.box(x, zf + 1.4, 0.9, 0.7, 0, h.t, S.Solid); if (Math.abs(x - w.x) > 6) p.box(x, zb + 2, 0.55, 0.7, 0, 14.4, S.Metal); if (Math.abs(x - q.x) > q.half) p.box(x, zf - 2, 0.55, 0.7, 0, 14.4, S.Metal); }
  for (const e of [-1, 1]) p.box(q.x + e * (q.half + 1.6), zf + 0.6, 2, 2, 0, h.t + 4, S.Solid); p.box(q.x, zf + 0.6, q.half + 3.6, 1.6, q.h, q.h + 1.8, S.Solid);
  p.box(cx, h.z, hx + 0.6, h.hz + 0.6, h.t, h.t + 0.9, S.Metal);
  p.next(); for (const m of w.moulds) p.box(m.x, m.z, MOULD.hx, MOULD.hz, 0, MOULD.t, S.Solid);
  for (const f of w.furnaces) { p.next(); p.drum(f.x, f.z, f.r + 1.2, 0, 5, S.Solid, 1, 12); p.drum(f.x, f.z, f.r, 5, f.t * 0.45, S.Metal, 1.06, 20); p.drum(f.x, f.z, f.r * 1.06, f.t * 0.45, f.t * 0.86, S.Metal, 0.72, 20); p.drum(f.x, f.z, f.r * 0.95, f.t * 0.86, f.t * 0.86 + 0.7, S.Solid); p.drum(f.x, f.z, f.r * 0.5, f.t * 0.86 + 0.7, f.t, S.Metal, 0.7, 12); }
  for (const c of w.chimneys) { p.next(); p.box(c.x, c.z, c.r + 1.2, c.r + 1.2, 0, 7, S.Solid); p.drum(c.x, c.z, c.r, 7, c.t, T.style === 'clean' ? S.Solid : T.style === 'patched' ? S.Metal : S.Brick, 0.66, 20); p.drum(c.x, c.z, c.r * 0.78, c.t - 3, c.t, S.Solid, 1.06, 20); }
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = castings(o), { shop: h } = c, wall = WALL[T.style];
  p.box(h.x, h.z, h.hx, h.hz, 0, h.t, wall); p.box(h.x, h.z, h.hx + 0.5, h.hz + 0.5, h.t, h.t + 1, S.Solid); p.box(h.x, h.z + h.hz, 4.4, 1.2, 0, h.t + 5, S.Solid); for (const e of [-1, 1]) p.box(h.x + e * (h.hx - 5), h.z, 5.4, h.hz + 0.8, 0, h.t + 3.4, wall);
  p.next(); for (const m of c.moulds) p.box(m.x, m.z, 6.6, 4.4, 0, 1.3, S.Solid);
  p.next(); for (const q of c.stock) if (q.x < c.tank.x - 12) p.drum(q.x, q.z, q.r * 1.05, 0, 0.5, S.Solid, 1, 12);
  p.next(); p.drum(c.bell.x, c.bell.z, 6.4, 0, 1.1, S.Solid, 1, 12);
  p.next(); const f = c.cupola; p.drum(f.x, f.z, f.r + 1, 0, 4, S.Solid, 1, 12); p.drum(f.x, f.z, f.r, 4, f.t * 0.8, S.Metal, 0.86); p.drum(f.x, f.z, f.r * 0.5, f.t * 0.8, f.t, S.Metal, 0.8, 12);
  p.next(); const k = c.stack; p.box(k.x, k.z, k.r + 1, k.r + 1, 0, 6, S.Solid); p.drum(k.x, k.z, k.r, 6, k.t, T.style === 'clean' ? S.Solid : T.style === 'patched' ? S.Metal : S.Brick, 0.66);
  p.next(); for (const [i, j, a, b] of [[0, 1, 7, 0.5], [0, -1, 7, 0.5], [1, 0, 0.5, 4], [-1, 0, 0.5, 4]] as const) p.box(c.tank.x + i * 6.5, c.tank.z + j * 4.5, a, b, 0, 2.4, S.Metal); p.box(c.tank.x, c.tank.z, 6, 4, 0, 1.9, S.Water);
}

const YARD = [['x:ingots', 3, 0.9, 0.6, 1, true], ['x:quench', 1.4, 0.75, 0.5, 1.1, true], ['x:anvil', 1.2, 0.6, 0.35, 1, true], ['barrels', 1.4, 0.9, 0.7, 1, true], ['crates', 1, 1.1, 0.8, 1.5, true]] as const;
export const forge: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const w = works(p.o), { hall: h, port: q } = w;
      for (const k of [0, 4, 8, 11]) p.put('x:heat', w.moulds[k]!.x, w.moulds[k]!.z, 19, 19, 3); p.put('x:heat', q.x, h.z + h.hz + 5, 15, 15, 2.5); for (const f of w.furnaces) p.put('x:heat', f.x, f.z + f.r + 3, 11, 11, 2);
      about(p, 34, [...YARD, ['x:handtruck', 1, 0.75, 0.5, 1.4, true]], [w.x - w.W * 0.3, w.x + w.W - 3, w.z1 - 12, w.z1 - 3]); about(p, 26, YARD, [h.x0 + 5, h.x1 - 5, h.z + 5, h.z + h.hz - 5], false); about(p, 16, YARD, [w.x - w.W + 5, w.x + w.W - 5, w.back - 4.5, w.back - 2]);
      for (const k of [-0.9, -0.7, -0.2, 0.62, 0.9]) p.try('lamp', w.x + w.W * k, w.z1 - 4, 0.2, 0.2, 4.2); for (const k of [-0.62, -0.3, 0.66, 0.84]) p.try('x:steampipe', w.x + w.W * k, h.z + h.hz + 2.6, 0.9, 0.5, 2.2, true); for (const k of [0.6, 0.72, 0.8]) p.try('x:ingots', w.x + w.W * k, w.z1 - 8, 0.9, 0.6, 1, true, 0);
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const c = castings(p.o); for (const m of c.moulds) if (Math.abs(m.x - c.x) < 40) p.put('x:heat', m.x, m.z, 12, 12, 2);
      about(p, 40, YARD, [c.x - c.W + 4, c.x + c.W - 4, c.lane.z + c.lane.half + 2.5, c.shop.z - c.shop.hz - 1.5]); about(p, 24, YARD, [c.x - c.W + 4, c.x + c.W - 4, c.z0 + 3, c.lane.z - c.lane.half - 3]);
      for (const k of [-0.9, -0.5, -0.18, 0.18, 0.5]) p.try('lamp', c.x + c.W * k, c.z1 - 4, 0.2, 0.2, 4.2); for (const k of [-0.86, -0.74, 0.62]) p.try('x:steampipe', c.x + c.W * k, c.shop.z, 0.9, 0.5, 2.2, true);
    },
  },
};
