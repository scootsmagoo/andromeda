import type { Vec3 } from '../../core/math';
import { build } from '../cityforms';
import type { HullStyle } from '../civ';
import { Pen, Skin as S, type Block, type SkinId } from '../cityvol';
import type { CivicForm } from './index';

type Spot = [x: number, z: number];
/** Where things are at a precinct, block metres. The front looks to +z; the yard is behind, with its gate on the +x side. */
export interface PrecinctPlan {
  /** Foot of the steps, in front of the door; and which way somebody coming out looks. */ foot: Spot; out: Spot;
  /** Where the two on the door stand. */ guard: [Spot, Spot];
  /** Space for a vehicle each, and which way its nose points: see `Fit.a`. */ bays: { x: number; z: number; a: number }[];
  /** On the pavement outside the yard gate, and just inside it. */ gate: Spot; yard: Spot;
}
/** Main house, half its width and its front and back; the yard's back wall. */
const HX = 21, FRONT = 11, DEEP = 19, BACK = 72;
export function precinctPlan(o: Block): PrecinctPlan {
  const [x0, x1, , z1] = o.lot, x = (x0 + x1) / 2, f = z1 - FRONT, g = f - DEEP - 9;
  return {
    foot: [x, f + 4.4], out: [0, 1], guard: [[x - 4.6, f + 4.2], [x + 4.6, f + 4.2]],
    bays: Array.from({ length: 6 }, (_, i) => ({ x: x - 26 + i * 6.4, z: z1 - BACK + 13, a: 0 })), gate: [x1 + 1.5, g], yard: [x1 - 9, g],
  };
}
/** Planet axes of a spot in a block, on a sphere of the block's own ground: good enough to find it by. */
export const across = (o: Block, [x, z]: Spot): Vec3 => [o.eu[0] * x + o.ev[0] * z, o.eu[1] * x + o.ev[1] * z, o.eu[2] * x + o.ev[2] * z];

const WALL: Record<HullStyle, { wall: SkinId; low: SkinId; h: number }> = {
  brass: { wall: S.Brick, low: S.Punched, h: 15 }, clean: { wall: S.Ribbon, low: S.Ribbon, h: 13 }, patched: { wall: S.Industrial, low: S.Punched, h: 14 }, crystal: { wall: S.Crystal, low: S.Curtain, h: 17 }, organic: { wall: S.Terrace, low: S.Terrace, h: 13 },
  iron: { wall: S.Punched, low: S.Punched, h: 26 },
};
/**
 * A town's precinct: a house with steps and a lamp that can be seen from the next street, a wing each side, a watch tower,
 * and a walled yard behind for whatever they drive. The other half of the block is anybody's.
 */
export const precinct: CivicForm = {
  build(o, r, T) {
    const [x0, x1, z0, z1] = o.lot, st = T.style, W = WALL[st], p = new Pen(o, r), x = (x0 + x1) / 2, f = z1 - FRONT, b = f - DEEP, back = z1 - BACK, zc = (f + b) / 2, h = W.h;
    // Steps and a porch. Low enough to walk up.
    p.box(x, f + 2, 7, 2, 0, 0.3, S.Solid); p.box(x, f + 1.3, 5.6, 1.3, 0.3, 0.6, S.Solid);
    p.box(x - 4.4, f + 1.5, 0.5, 0.5, 0.6, 5, st === 'patched' ? S.Metal : S.Solid); p.box(x + 4.4, f + 1.5, 0.5, 0.5, 0.6, 5, st === 'patched' ? S.Metal : S.Solid);
    p.box(x, f + 1.2, 5.6, 1.7, 5, 6.2, S.Solid);
    // Everything stands on a course of plain stone and goes up in two lifts: nobody rents a shop front, or hangs washing, here.
    const house = (cx: number, cz: number, hx: number, hz: number, t: number, skin: SkinId, n = 4, k = 1) => {
      const mid = Math.min(t, 7.2); p.add(cx, cz, hx + 0.25, hz + 0.25, 0, 2.1, n, 1, st === 'organic' ? S.Wood : S.Solid); p.add(cx, cz, hx, hz, 2.1, mid, n, k, skin);
      if (t > mid) { p.add(cx, cz, hx + 0.15, hz + 0.15, mid, mid + 0.35, n, 1, st === 'organic' ? S.Wood : S.Solid); for (let b = mid + 0.35; b < t - 0.1; b += 9) p.add(cx, cz, hx, hz, b, Math.min(t, b + 9), n, k, skin); }
    };
    if (st === 'brass') {
      house(x, zc, HX, DEEP / 2, h, W.wall); p.box(x, zc, HX + 0.5, DEEP / 2 + 0.5, h, h + 0.7, S.Solid); p.box(x, zc, HX - 0.4, DEEP / 2 - 0.4, h + 0.7, h + 4.2, S.Metal, 0.8);
      tower(12.5, 3.6, 4, h + 11); p.box(x + 12.5, f - 4.4, 4, 4, h + 11, h + 11.6, S.Solid); p.drum(x + 12.5, f - 4.4, 2.2, h + 11.6, h + 14.6, S.Lamp, 1, 8); p.dome(x + 12.5, f - 4.4, 2.7, h + 14.6, S.Metal, 1);
    } else if (st === 'clean') {
      house(x, zc, HX, DEEP / 2, 5.5, S.Curtain); p.box(x, zc + 1, HX + 3, DEEP / 2 + 1, 5.5, h, W.wall); p.box(x, zc + 1, HX + 3.4, DEEP / 2 + 1.4, h, h + 0.5, S.Solid);
      p.drum(x + 14, b + 6, 2.6, h, h + 12, S.Solid); p.drum(x + 14, b + 6, 5.4, h + 12, h + 15, S.Curtain, 1.08); p.drum(x + 14, b + 6, 6, h + 15, h + 15.5, S.Solid); p.drum(x + 14, b + 6, 1.7, h + 15.5, h + 17.5, S.Lamp);
    } else if (st === 'patched') {
      house(x - 5, zc, HX - 5, DEEP / 2, 9, W.wall); p.next(); p.box(x + 13, zc - 1, 7.6, DEEP / 2 - 1, 0, h, S.Metal); p.next(); p.box(x - 9, zc - 2, 9.5, 6, 9, h + 1.5, W.low);
      p.box(x - 14, zc + 3, 1, 1, 9, h + 6, S.Metal);
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) p.box(x + 13 + a * 3, zc - 1 + c * 3, 0.35, 0.35, h, h + 8, S.Metal);
      p.box(x + 13, zc - 1, 4.4, 4.4, h + 8, h + 11, S.Industrial); p.drum(x + 13, zc - 1, 1.6, h + 11, h + 13.4, S.Lamp, 0.8, 8);
    } else if (st === 'crystal') {
      house(x, zc, HX, DEEP / 2, 7, W.low);
      for (const [dx, dz, w, t] of [[-13, 0, 7.6, h], [0, -1, 8.6, h + 6], [13, 1, 7.4, h - 3]] as const) p.add(x + dx, zc + dz, w, w, 7, t, 6, 0.72, W.wall);
      p.add(x, zc - 1, 2.6, 2.6, h + 6, h + 15, 6, 0.7, S.Lamp); p.add(x, zc - 1, 3.4, 3.4, h + 5.4, h + 6.4, 6, 1, S.Solid);
    } else {
      house(x, zc, DEEP / 2 + 1, DEEP / 2 + 1, h - 2, W.wall, 20); p.dome(x, zc, DEEP / 2 + 1.8, h - 2, S.Green, 0.45);
      for (const s of [-1, 1]) { house(x + s * 14.5, zc - 0.5, 7.4, 7.4, 8.5, W.wall, 20); p.dome(x + s * 14.5, zc - 0.5, 8.2, 8.5, S.Green, 0.42); }
      p.drum(x, zc, 1.7, h + 2, h + 11, S.Wood, 0.8, 8); p.drum(x, zc, 3.2, h + 11, h + 11.6, S.Wood, 1, 12); p.dome(x, zc, 2.3, h + 11.6, S.Lamp, 1.1);
    }
    // Wings: the cells one side, the stables the other.
    p.next();
    const w0 = x + HX + 4, w1 = x1 - 12, v0 = x0 + 6, v1 = x - HX - 4;
    for (const [a, c] of [[w0, w1], [v0, v1]] as const) if (c - a > 14) {
      if (st === 'organic') { const m = Math.min(9, (c - a) / 4); for (let i = 0, n = Math.floor((c - a) / (m * 2)); i < n; i++) { house(a + m + i * m * 2, zc - 1, m, m, 6.5, W.low, 20); p.dome(a + m + i * m * 2, zc - 1, m + 0.6, 6.5, S.Green, 0.35); } }
      else { house((a + c) / 2, zc - 2, (c - a) / 2, DEEP / 2 - 3, 7.2, W.low); p.box((a + c) / 2, zc - 2, (c - a) / 2 + 0.4, DEEP / 2 - 2.6, 7.2, 7.8, st === 'patched' ? S.Metal : S.Solid); }
    }
    // The yard: a wall round it, and a long roof along the back that they park under.
    p.next();
    const wall = st === 'organic' ? S.Hedge : st === 'patched' ? S.Metal : st === 'crystal' ? S.Solid : st === 'brass' ? S.Solid : S.Solid, g = b - 9, t = 3.2;
    p.box(x0 + 5, (b + back) / 2, 0.35, (b - back) / 2, 0, t, wall); p.box((x0 + x1) / 2, back, (x1 - x0) / 2 - 4.6, 0.35, 0, t, wall);
    for (const [a, c] of [[back, g - 5], [g + 5, b + 6]] as const) p.box(x1 - 5, (a + c) / 2, 0.35, (c - a) / 2, 0, t, wall);
    for (const s of [-5.6, 5.6]) p.box(x1 - 5, g + s, 0.7, 0.7, 0, 4.4, S.Solid);
    p.box(x - 10, back + 5.5, 22, 4, 0, 4.6, st === 'organic' ? S.Wood : S.Metal); p.box(x - 10, back + 13, 22.5, 4.4, 4.2, 4.7, st === 'organic' ? S.Wood : S.Metal);
    for (let i = 0; i < 7; i++) p.box(x - 29.2 + i * 6.4, back + 16.8, 0.16, 0.16, 0, 4.2, S.Metal);
    // Whoever lives behind gets used to the bells.
    if (back - 6 - z0 > 24) build({ ...o, lot: [x0, x1, z0, back - 6] }, r, T);
    function tower(dx: number, w: number, dz: number, top: number) { house(x + dx, f - 4.4, w, dz - 0.4, top, W.wall); }
  },
  fit(p) {
    const o = p.o, [x0, x1, , z1] = o.lot, x = (x0 + x1) / 2, f = z1 - FRONT, q = precinctPlan(o), b = f - DEEP;
    p.put('x:beatdoor', x, f + 0.35, 2.6, 0.3, 4.4, false);
    for (const s of [-1, 1]) { p.put('x:beatlamp', x + s * 7.8, f + 2.4, 0.3, 0.3, 3.6, true); p.put('x:beatflag', x + s * 12.5, f + 6.4, 0.3, 0.3, 8, false); p.try('planter', x + s * 17, f + 2.2, 2.4, 0.5, 0.7, false, 0, true); p.try('bench', x + s * 22.5, f + 6.6, 0.95, 0.3, 0.5, false, 0, true); p.try('tree', x + s * 28, f + 5, 0.6, 0.6, 6, false, 0, true); }
    for (const c of q.bays) p.put('x:beatbay', c.x, c.z, 2.9, 4.2, 0.02, false, c.a);
    p.put('x:beatbar', x1 - 5, b - 9, 0.3, 4.8, 1.1, false);
    p.try('x:beatrack', x + 20, z1 - BACK + 4, 2.2, 0.5, 2.1, true, 0, true); p.try('barrels', x + 27, z1 - BACK + 4, 1, 0.8, 1, true, 0, true); p.try('lamp', x0 + 14, b - 8, 0.12, 0.12, 4.4, true, 0, true); p.try('lamp', x + 26, z1 - BACK + 10, 0.12, 0.12, 4.4, true, 0, true);
  },
};
