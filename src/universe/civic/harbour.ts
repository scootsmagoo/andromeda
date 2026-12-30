import type { Block } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import { Rng, hash32 } from '../../core/rng';
import type { Plan } from '../streetplan';
import { doorOf, ground } from './doors';
import type { CivicForm } from './index';

const S = Skin;
/** Half length, height and half width of a freight container, and of a stack two abreast. */
export const BOX = { l: 6.1, h: 2.6, w: 1.2, pair: 2.5 };
export interface Slot { x: number; z: number; n: number }

/** Where everything in the Cargo Exchange goes, for the walls and for the cranes over them. */
export function exchange(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, hall = { x: g.x, z: z1 - 31, hx: g.W * 0.62, hz: 14, t: 19 }, r = new Rng(hash32(o.key, 0x5ac)), slots: Slot[] = [];
  const back = hall.z - hall.hz - 9, rows = Math.max(2, Math.floor((back - z0) / 21)), pitch = (back - z0) / rows, n = Math.floor((g.W * 2 - 10) / 13.4);
  // Two rows under each crane, with a lane for lorries between, and always a way through the middle.
  const lanes = Array.from({ length: rows }, (_, i) => ({ z: z0 + pitch * (i + 0.5), half: pitch * 0.5 - 1.6 }));
  for (const [k, l] of lanes.entries()) for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const x = g.x + (i - (n - 1) / 2) * 13.4; if (Math.abs(x - g.x) < 6.5 && n > 5) continue; slots.push({ x, z: l.z + e * (l.half - 5.2), n: r.chance(0.12) ? 0 : r.int(1, 2 + (k & 1)) + (r.chance(0.35) ? 1 : 0) }); }
  return { ...g, z0, z1, hall, tower: { x: hall.x - hall.hx - 6.5, z: hall.z + 3, w: 7, t: 62 }, lanes, slots, back };
}
/** And in the Container docks: a long shed, the harbour master's tower, and a hammerhead crane in the middle of it all. */
export function docks(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, r = new Rng(hash32(o.key, 0x5ad)), shed = { x: g.x, z: z1 - 27, hx: g.W * 0.72, hz: 13, t: 10 }, crane = { x: g.x, z: g.z - g.D * 0.28, h: 44, reach: Math.min(g.W, g.D) * 0.86 }, slots: Slot[] = [];
  for (let a = 0; a < 5; a++) for (let i = 0; i < 9; i++) {
    const x = g.x + (i - 4) * 13.4, z = z0 + 6 + a * 13.2;
    if (Math.abs(x - g.x) > g.W - 7 || z > shed.z - shed.hz - 9 || Math.hypot(x - crane.x, z - crane.z) < 13 || r.chance(0.24)) continue;
    slots.push({ x, z, n: r.int(1, 4) });
  }
  return { ...g, z0, z1, shed, crane, slots, master: { x: g.x + g.W - 9, z: z1 - 24, r: 5.6, t: 30 } };
}

const stacks = (p: Pen, slots: readonly Slot[]) => { for (const s of slots) if (s.n) { p.next(); p.box(s.x, s.z, BOX.l - 0.25, BOX.pair - 0.25, 0, s.n * BOX.h - 0.2, S.Metal); } };

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), E = exchange(o), { hall: h, tower: w } = E, st = T.style, wall = st === 'organic' ? S.Terrace : st === 'clean' ? S.Curtain : st === 'patched' ? S.Industrial : S.Punched;
  // The trading hall: a long house with a great room over it, and offices at each end.
  p.box(h.x, h.z, h.hx + 1.2, h.hz + 1.2, 0, 1, S.Solid);
  p.box(h.x, h.z, h.hx, h.hz, 0, h.t, wall);
  p.box(h.x, h.z, h.hx + 0.8, h.hz + 0.8, h.t, h.t + 1.6, S.Solid);
  // The great room itself, under the glass that render/civic puts over it.
  p.box(h.x, h.z, h.hx * 0.94, h.hz * 0.62, h.t + 1.6, h.t + 7, S.Solid, 0.8);
  p.box(h.x + h.hx + 6, h.z - 1, 6, h.hz - 2, 0, h.t * 0.72, wall); p.box(h.x + h.hx + 6, h.z - 1, 6.3, h.hz - 1.6, h.t * 0.72, h.t * 0.72 + 1.1, S.Solid);
  // Piers down the front, the height of the house.
  const n = 5; for (const s of [-1, 1]) for (let i = 0; i < n; i++) p.box(h.x + s * (9.5 + ((h.hx - 11.5) * i) / (n - 1)), h.z + h.hz + 0.7, 0.9, 0.9, 1, h.t, S.Solid);
  // A frame round the door, taller than the roof.
  p.box(h.x, h.z + h.hz - 0.4, 8, 1.8, 11, h.t + 6, S.Solid); for (const s of [-1, 1]) p.box(h.x + s * 6.9, h.z + h.hz - 0.2, 1.1, 1.9, 0, 11, S.Solid);
  p.next();
  // The clock tower, where the day's prices go up.
  p.box(w.x, w.z, w.w + 0.8, w.w + 0.8, 0, 5, S.Solid); p.box(w.x, w.z, w.w, w.w, 5, w.t * 0.74, st === 'patched' ? S.Industrial : st === 'clean' ? S.Ribbon : wall);
  p.box(w.x, w.z, w.w + 0.7, w.w + 0.7, w.t * 0.74, w.t * 0.74 + 1.4, S.Solid); p.box(w.x, w.z, w.w - 0.6, w.w - 0.6, w.t * 0.74 + 1.4, w.t, S.Solid); p.box(w.x, w.z, w.w + 0.4, w.w + 0.4, w.t, w.t + 1.2, S.Solid);
  p.drum(w.x, w.z, w.w * 0.62, w.t + 1.2, w.t + 6, S.Curtain, 1, 8); p.mast(w.x, w.z, 0.4, w.t + 10, w.t + 22);
  stacks(p, E.slots);
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), E = docks(o), { shed: h, master: m, crane: c } = E, st = T.style, wall = st === 'brass' ? S.Brick : st === 'organic' ? S.Wood : S.Industrial;
  p.box(h.x - 7, h.z, h.hx - 7, h.hz, 0, h.t, wall); p.box(h.x - 7, h.z, h.hx - 6.5, h.hz + 0.5, h.t, h.t + 0.9, S.Solid);
  p.box(h.x - 7, h.z + h.hz + 2.4, h.hx - 7, 2.4, 5.4, 5.9, S.Metal);
  p.next();
  p.drum(m.x, m.z, m.r, 0, m.t * 0.7, st === 'clean' ? S.Ribbon : st === 'organic' ? S.Terrace : wall, 0.84, 8); p.drum(m.x, m.z, m.r * 0.95, m.t * 0.7, m.t * 0.7 + 1, S.Solid, 1.5, 8);
  p.drum(m.x, m.z, m.r * 1.34, m.t * 0.7 + 1, m.t * 0.7 + 5, S.Curtain, 1.08, 8); p.drum(m.x, m.z, m.r * 1.55, m.t * 0.7 + 5, m.t * 0.7 + 5.8, S.Solid, 1, 8); p.mast(m.x, m.z, 0.3, m.t * 0.7 + 5.8, m.t + 12);
  p.next(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.box(c.x + i * 5, c.z + j * 5, 1.2, 1.2, 0, 1.6, S.Solid);
  stacks(p, E.slots);
}

/** Things on the paving that a place like this cannot do without, clear of the door. */
export function about(p: Plan, n: number, kinds: readonly (readonly [Parameters<Plan['put']>[0], number, number, number, number, boolean])[], where: readonly [number, number, number, number], turns = true) {
  const d = doorOf(p.o), { r } = p;
  for (let i = 0; i < n; i++) {
    const [k, , hx, hz, t, solid] = r.weighted(kinds.map((q) => [q, q[1]] as const)), x = r.range(where[0], where[1]), z = r.range(where[2], where[3]);
    if (d && Math.abs(x - d.x) < 9 && z > d.z - 2) continue;
    p.try(k, x, z, hx, hz, t, solid, turns ? r.int(0, 3) * 1.5707963 : 0, true);
  }
}
const YARD = [['x:pallet', 3, 0.85, 0.6, 1.3, true], ['x:handtruck', 2, 0.75, 0.5, 1.4, true], ['x:lashings', 1.2, 0.7, 0.45, 0.6, false], ['x:tractor', 1.4, 2.3, 1.1, 2.4, true], ['crates', 2, 1.1, 0.8, 1.5, true]] as const;

export const harbour: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const E = exchange(p.o), { hall: h } = E, f = E.z1 - 6;
      for (let i = -3; i <= 3; i++) if (i) p.try('x:flagpole', E.x + i * 11 + Math.sign(i) * 2, f, 0.25, 0.25, 9, true);
      for (const s of [-1, 1]) for (const k of [17, 33]) p.try('x:prices', E.x + s * k, f - 6.4, 3.4, 0.35, 3.4, true);
      for (const s of [-1, 1]) { p.try('lamp', E.x + s * 8, f + 2, 0.2, 0.2, 4.2); p.try('lamp', E.x + s * (h.hx + 8), f, 0.2, 0.2, 4.2); }
      for (const l of E.lanes) for (const s of [-1, -0.45, 0.45, 1]) p.try('lamp', E.x + s * (E.W - 2.4), l.z, 0.2, 0.2, 4.2);
      for (const l of E.lanes) about(p, 12, YARD, [E.x - E.W + 4, E.x + E.W - 4, l.z - 3.2, l.z + 3.2]);
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const E = docks(p.o);
      for (const s of [-1, -0.5, 0.5, 1]) p.try('lamp', E.x + s * (E.W - 2.5), E.shed.z - E.shed.hz - 4, 0.2, 0.2, 4.2); for (const s of [-1, 1]) p.try('lamp', E.x + s * 9, E.z1 - 4, 0.2, 0.2, 4.2);
      about(p, 34, YARD, [E.x - E.W + 4, E.x + E.W - 4, E.z0 + 3, E.shed.z - E.shed.hz - 3]);
      about(p, 14, [YARD[0], YARD[1], YARD[4], ['barrels', 1, 0.9, 0.7, 1, true]], [E.x - E.W + 4, E.x + E.W - 18, E.z1 - 12, E.z1 - 3]);
    },
  },
};
