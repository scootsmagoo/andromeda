import type { Block, SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import { type Rng, hash32 } from '../../core/rng';
import type { HullStyle } from '../civ';
import { ground } from './doors';
import type { CivicForm } from './index';

const S = Skin, WALL: Record<HullStyle, SkinId> = { brass: S.Punched, clean: S.Curtain, patched: S.Brick, crystal: S.Crystal, organic: S.Terrace, iron: S.Punched };
/** The Great Eye: a round house on two steps, with the roof that turns, and the nearer worlds stood about in front. */
export function eye(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, front = z1 - 30, r2 = Math.min(33, (front - 7 - z0 - 3) / 2, g.W - 6), z = front - 7 - r2;
  const worlds = [[14, 9, 2.4], [25, 16, 3.4], [39, 9, 2], [51, 18, 2.8]].flatMap(([x, d, r], i) => [-1, 1].map((s) => ({ x: g.x + s * x! * Math.min(1, g.W / 62), z: front + d! + (s > 0 ? 3 : 0), r: r! * (s > 0 ? 1 : 0.85), k: i * 2 + (s > 0 ? 1 : 0) })));
  return { ...g, z0, z1, front, z, r2, base: 6.5, r: r2 * 0.76, spring: 23, worlds, small: [-1, 1].map((s) => ({ x: g.x + s * (g.W - 11), z: z0 + 13, r: 7, t: 9 })) };
}
/** The Museum of Worlds: a long house with one of them set in its roof, and all the others going round behind. */
export function museum(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, hall = { x: g.x, z: z1 - 16 - 14, hx: g.W * 0.84, hz: 14, t: 10.5 }, z = (hall.z - hall.hz + z0) / 2 - 1, R = Math.min((hall.z - hall.hz - z0) / 2 - 2, g.W - 4);
  return { ...g, z0, z1, hall, ball: 13.5, yard: { x: g.x, z, R }, key: hash32(o.key, 0x0b5) };
}

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = eye(o), wall = WALL[T.style], { x, z } = c;
  p.drum(x, z, c.r2, 0, c.base, S.Solid, 0.98); p.drum(x, z, c.r2 + 0.6, c.base, c.base + 0.9, S.Solid);
  p.drum(x, z, c.r, c.base + 0.9, c.spring - 1.6, wall); p.drum(x, z, c.r + 1, c.spring - 1.6, c.spring - 0.4, S.Solid);
  // Ribs up the round house, a pillar to each.
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * 6.28319; p.drum(x + Math.cos(a) * (c.r + 0.7), z + Math.sin(a) * (c.r + 0.7), 0.95, c.base + 0.9, c.spring - 1.6, S.Solid, 1, 8); }
  // The way in: a plain square porch, which has to look like something under all that.
  p.box(x, c.front - 6, 8.5, 6, 0, 10.6, S.Solid); p.box(x, c.front - 6, 9.2, 6.6, 10.6, 11.8, S.Solid);
  // Reading rooms either side, and a small dome at each back corner for the students.
  for (const s of [-1, 1]) { p.next(); const hx = (c.W - 12) / 2; p.box(x + s * (11 + hx), z - 4, hx, 8, 0, 4.4, S.Solid); p.box(x + s * (11 + hx), z - 4, hx - 0.3, 7.7, 4.4, 9, wall); p.box(x + s * (11 + hx), z - 4, hx + 0.5, 8.5, 9, 9.9, S.Solid); }
  for (const q of c.small) { p.next(); p.drum(q.x, q.z, q.r, 0, q.t, S.Solid); p.drum(q.x, q.z, q.r + 0.5, q.t, q.t + 0.8, S.Solid); }
  // Lawns behind, kept dark, for lying on.
  p.next(); for (const s of [-1, 1]) { const a = 11, b = c.W - 20; p.box(x + s * (a + b) / 2, c.z0 + 9, (b - a) / 2, 6.5, 0, 0.16, S.Green); p.box(x + s * (c.W - 1.4), z + 1, 0.7, 20, 0, 1.5, S.Hedge); p.box(x + s * (c.W * 0.62), c.front - 5, c.W * 0.3, 5, 0, 0.16, S.Green); }
  p.next(); for (const w of c.worlds) { p.drum(w.x, w.z, w.r * 0.8, 0, 0.5, S.Solid, 1, 12); p.drum(w.x, w.z, w.r * 0.42, 0.5, 1.5, S.Solid, 0.8, 12); }
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = museum(o), h = c.hall, wall = WALL[T.style];
  p.box(h.x, h.z, h.hx, h.hz, 0, 1, S.Solid); p.box(h.x, h.z - 1.6, h.hx - 1, h.hz - 2.4, 1, h.t, wall === S.Curtain ? S.Solid : wall); p.box(h.x, h.z, h.hx + 0.4, h.hz + 0.4, h.t, h.t + 1.6, S.Solid);
  const n = 7; for (const s of [-1, 1]) for (let i = 0; i < n; i++) p.box(h.x + s * (7.4 + ((h.hx - 8.6) * i) / (n - 1)), h.z + h.hz - 0.9, 0.6, 0.6, 1, h.t, S.Solid);
  p.box(h.x, h.z + h.hz - 2.4, 6.2, 2.4, 0, h.t, S.Solid);
  p.drum(h.x, h.z, c.ball * 0.86, h.t + 1.6, h.t + 4, S.Solid); p.drum(h.x, h.z, c.ball * 0.6, h.t + 4, h.t + 6, S.Solid);
  p.next(); const y = c.yard; p.drum(y.x, y.z, 3.4, 0, 0.6, S.Solid); p.drum(y.x, y.z, 1.3, 0.6, 7, S.Solid, 0.6, 8);
}

export const observatory: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const c = eye(p.o), { r } = p;
      for (const s of [-1, 1]) { for (const d of [5, 14, 23]) p.try('lamp', c.x + s * 7.6, c.front + d, 0.2, 0.2, 4.2); for (const k of [0.32, 0.56, 0.86]) p.try('x:starseat', c.x + s * c.W * k, c.z1 - 3, 1.2, 0.5, 0.9, true, r.range(-0.3, 0.3)); p.try('x:spyglass', c.x + s * c.W * 0.7, c.z1 - 3.4, 0.5, 0.5, 1.8, true); p.try('x:sundial', c.x + s * 10.5, c.front + 24, 0.5, 0.5, 1.4, true, 0); for (const k of [0.4, 0.62, 0.84]) p.put('tree', c.x + s * c.W * k, c.front - 5, 0.9, 0.9, 0.1); for (const k of [0.94]) p.try('tree', c.x + s * c.W * k, c.front + 1.5, 0.9, 0.9, 0.1); p.try('x:starseat', c.x + s * c.W * 0.5, c.z0 + 6, 1.2, 0.5, 0.9, true, 0); p.try('x:spyglass', c.x + s * c.W * 0.4, c.z0 + 5, 0.5, 0.5, 1.8, true); }
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const c = museum(p.o), y = c.yard, n = 14; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319 + 0.2, x = y.x + Math.cos(a) * (y.R - 0.6), z = y.z + Math.sin(a) * (y.R - 0.6); p.try(i % 3 === 0 ? 'lamp' : i % 3 === 1 ? 'x:starseat' : 'x:spyglass', x, z, i % 3 === 1 ? 1.2 : 0.4, 0.5, 1.8, true, i % 3 === 1 ? a + Math.PI / 2 : 0); }
      for (const s of [-1, 1]) { for (const k of [0.16, 0.5, 0.86]) p.try('lamp', c.x + s * c.W * k, c.z1 - 3.4, 0.2, 0.2, 4.2); for (const k of [0.3, 0.64]) { p.try('x:globe', c.x + s * c.W * k, c.z1 - 7.6, 0.8, 0.8, 2.4, true); p.try('x:starseat', c.x + s * c.W * (k + 0.12), c.z1 - 5, 1.2, 0.5, 0.9, true, 0); } for (const e of [-1, 1]) p.try('tree', y.x + s * (c.W - 4), y.z + e * y.R * 0.8, 0.9, 0.9, 0.1); }
    },
  },
};
