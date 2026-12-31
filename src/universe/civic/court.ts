import type { Block, SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import { type Rng, hash32 } from '../../core/rng';
import type { HullStyle } from '../civ';
import { ground } from './doors';
import type { CivicForm } from './index';

const S = Skin, UPPER: Record<HullStyle, SkinId> = { brass: S.Punched, clean: S.Curtain, patched: S.Brick, crystal: S.Crystal, organic: S.Terrace, iron: S.Punched };
/** The Assembly House: in at the street by a door under the terrace, or up either stair to the columns; a chamber behind, wings, and the dome over all of it. */
export function assembly(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, zp = z1 - 34, pod = 4.8, hx = g.W * 0.4, house = { x: g.x, z: zp - 13 - 18, hx, hz: 18, t: pod + 16 }, wing = { x: g.W * 0.4 + g.W * 0.235, hx: g.W * 0.235, z: zp - 15 - 11, hz: 11, t: pod + 11 };
  return { ...g, z0, z1, zp, pod, house, wing, drum: { r: 15, b: house.t + 1.4, t: house.t + 11 }, cols: { z: zp - 4.2, n: 8, x: hx - 2.6, t: pod + 12.6 }, stair: { x: 16.5, hw: 5 }, pool: { x: 9 + (g.W - 26) / 2, hx: (g.W - 26) / 2, z: (zp + 11 + z1 - 5) / 2, hz: (z1 - 5 - zp - 11) / 2 }, poles: Array.from({ length: 10 }, (_, i) => ({ x: g.x + (i < 5 ? -1 : 1) * (8 + (i % 5) * ((g.W - 11) / 4)), z: z1 - 2.6 })) };
}
const ALL: readonly HullStyle[] = ['brass', 'clean', 'patched', 'crystal', 'organic', 'iron'];
/** Embassy Row: three houses a side, each as they build them at home, and the House of Protocol at the end to keep them talking. */
export function row(o: Block) {
  const g = ground(o), z1 = g.z + g.D, z0 = g.z - g.D, mall = 8.5, end = { x: g.x, z: z0 + 5 + 11, hx: g.W * 0.66, hz: 11, t: 15 }, from = z0 + 27 + 9, pitch = (z1 - 3 - from) / 3, off = hash32(o.key, 0xe4b);
  const villas = [0, 1, 2, 3, 4, 5].map((i) => { const s = i & 1 ? 1 : -1, r = hash32(o.key, i, 0xe4c); return { s, x: g.x + s * (mall + 9 + (g.W - mall - 12) / 2), z: from + pitch * ((i >> 1) + 0.5), hx: (g.W - mall - 12) / 2, hz: pitch / 2 - 4, t: 9 + (r % 3) * 2, style: ALL[(off + i) % 5]!, r }; });
  return { ...g, z0, z1, mall, end, villas, pitch, from };
}

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = assembly(o), { house: h, wing: w, drum: d, cols, stair: st, pool: q } = c, up = UPPER[T.style], back = c.z0 + 6;
  p.box(c.x, (c.zp + back) / 2, c.W * 0.9, (c.zp - back) / 2, 0, c.pod - 0.5, S.Solid); p.box(c.x, (c.zp + back) / 2, c.W * 0.9 + 0.5, (c.zp - back) / 2 + 0.5, c.pod - 0.5, c.pod, S.Solid);
  // Two flights, one each side of the door below.
  for (const s of [-1, 1]) { const n = 12; for (let i = 0; i < n; i++) p.box(c.x + s * st.x, c.zp + 0.5 + (n - i - 0.5) * 0.75, st.hw, 0.375, 0, (c.pod * (i + 1)) / n, S.Solid); for (const e of [-1, 1]) p.box(c.x + s * st.x + e * (st.hw + 0.6), c.zp + 4.9, 0.6, 4.4, 0, 2.6, S.Solid); }
  p.box(h.x, h.z, h.hx, h.hz, c.pod, h.t, S.Solid); p.box(h.x, h.z, h.hx + 0.9, h.hz + 0.9, h.t, h.t + 1.4, S.Solid);
  // What the columns hold up, and the cores of them.
  p.box(h.x, (cols.z + h.z + h.hz) / 2, h.hx + 0.6, (cols.z - h.z - h.hz) / 2 + 1.6, cols.t, cols.t + 2.6, S.Solid); for (let i = 0; i < cols.n; i++) p.drum(h.x + (i / (cols.n - 1) - 0.5) * 2 * cols.x, cols.z, 0.85, c.pod, cols.t, S.Solid, 0.86, 8);
  for (const s of [-1, 1]) { p.box(c.x + s * w.x, w.z, w.hx, w.hz, c.pod, w.t, S.Solid); p.box(c.x + s * w.x, w.z, w.hx + 0.7, w.hz + 0.7, w.t, w.t + 1.1, S.Solid); p.box(c.x + s * (w.x + w.hx * 0.72), w.z, w.hx * 0.34, w.hz + 2.4, c.pod, w.t + 4, S.Solid); p.box(c.x + s * (w.x + w.hx * 0.72), w.z, w.hx * 0.34 + 0.6, w.hz + 3, w.t + 4, w.t + 5, S.Solid); }
  p.next(); p.box(h.x, (h.z - h.hz + back) / 2, h.hx * 0.8, (h.z - h.hz - back) / 2, c.pod, h.t - 4, up);
  p.next(); p.box(h.x, h.z, d.r + 2, d.r + 2, d.b, d.b + 2.4, S.Solid); p.drum(h.x, h.z, d.r - 2.4, d.b + 2.4, d.t, S.Solid); p.drum(h.x, h.z, d.r + 0.4, d.t, d.t + 1.4, S.Solid);
  p.next(); for (const s of [-1, 1]) { const x = c.x + s * q.x; p.box(x, q.z, q.hx - 0.6, q.hz - 0.6, 0, 0.42, S.Water); for (const e of [-1, 1]) { p.box(x, q.z + e * (q.hz - 0.3), q.hx, 0.3, 0, 0.6, S.Solid); p.box(x + e * (q.hx - 0.3), q.z, 0.3, q.hz - 0.6, 0, 0.6, S.Solid); } }
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), c = row(o), e = c.end;
  p.box(e.x, e.z, e.hx, e.hz, 0, 5, S.Solid); p.box(e.x, e.z, e.hx - 0.3, e.hz - 0.3, 5, e.t, UPPER[T.style]); p.box(e.x, e.z, e.hx + 0.6, e.hz + 0.6, e.t, e.t + 1.2, S.Solid); p.box(e.x, e.z + e.hz - 1, 8, 1.4, 5, e.t + 3, S.Solid);
  p.drum(e.x, e.z, 7, e.t + 1.2, e.t + 4.4, S.Solid);
  for (const v of c.villas) {
    p.next(); const u = UPPER[v.style], f = v.style === 'crystal' ? 8 : 4;
    if (v.style === 'organic') { p.drum(v.x, v.z, v.hz * 0.96, 0, 4.4, S.Solid); p.drum(v.x, v.z, v.hz * 0.92, 4.4, v.t, u); p.box(v.x - v.s * 3, v.z, v.hx - 4, 4.4, 0, 6.4, S.Solid); }
    else if (f === 8) { p.drum(v.x, v.z, v.hz, 0, 4.4, S.Solid, 1, 8); p.drum(v.x, v.z, v.hz * 0.94, 4.4, v.t + 5, u, 0.8, 8); }
    else { p.box(v.x, v.z, v.hx - 2, v.hz, 0, 4.4, S.Solid); p.box(v.x, v.z, v.hx - 2.3, v.hz - 0.3, 4.4, v.t, u); p.box(v.x, v.z, v.hx - 1.5, v.hz + 0.5, v.t, v.t + 0.8, S.Solid); }
    // Railings and gateposts to the mall, hedges between neighbours.
    const x = v.x - v.s * (v.hx + 4); for (const k of [-1, 1]) { p.box(x, v.z + k * 2.6, 0.55, 0.55, 0, 3.4, S.Solid); p.box(x, v.z + k * (3.1 + (c.pitch / 2 - 3.1) / 2), 0.3, (c.pitch / 2 - 3.1) / 2, 0, 0.7, S.Solid); }
    if (v.z < c.villas[4]!.z - 1) p.box(v.x - v.s * 1.5, v.z + c.pitch / 2, v.hx + 1.6, 0.7, 0, 2, S.Hedge);
  }
}

export const court: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const c = assembly(p.o), { x, zp, z1 } = c;
      for (const s of [-1, 1]) { p.try('lamp', x + s * 7.4, zp + 13, 0.2, 0.2, 4.2); p.try('lamp', x + s * 7.4, z1 - 7, 0.2, 0.2, 4.2); p.try('x:standard', x + s * 7.4, zp + 9.6, 0.4, 0.4, 2.6, true, 0); p.try('x:edict', x + s * 26, zp + 5.5, 0.8, 0.3, 2.1, true, 0);
        for (const k of [0.62, 0.84]) { p.try('x:parterre', x + s * c.W * k, zp + 5.2, 3.2, 3.2, 3, true, 0); } for (const k of [0.98]) for (const z of [zp - 8, zp - 20, zp - 32, zp - 44]) p.try('x:clipped', x + s * c.W * k, z, 1.6, 0.5, 1.4, true, Math.PI / 2);
        p.put('jet', x + s * c.pool.x, c.pool.z, 0.9, 0.9, 7); for (const e of [-1, 1]) p.put('jet', x + s * c.pool.x + e * c.pool.hx * 0.55, c.pool.z, 0.6, 0.6, 4.4); for (const k of [0.3, 0.55, 0.8]) p.try('bench', x + s * c.W * k, z1 - 1.2, 1.1, 0.35, 0.5, false, Math.PI); }
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const c = row(p.o);
      for (const s of [-1, 1]) for (let z = c.from - 2; z < c.z1 - 4; z += 12) { p.try('tree', c.x + s * 6.6, z, 0.9, 0.9, 0.1); p.try('lamp', c.x + s * 6.6, z + 6, 0.2, 0.2, 4.2); }
      for (const v of c.villas) { const x = v.x - v.s * (v.hx + 1.4); for (const k of [-1, 1]) { p.try('x:clipped', x, v.z + k * 4.6, 1.6, 0.5, 1.4, true, Math.PI / 2); if (c.pitch > 30) p.try('x:parterre', x - v.s * 0.2, v.z + k * (c.pitch / 2 - 4.6), 2.2, 2.2, 3, true, 0); } }
      for (const s of [-1, 1]) { p.try('x:standard', c.x + s * 4.6, c.from - 6, 0.4, 0.4, 2.6, true, 0); p.try('x:edict', c.x + s * 12, c.from - 6.4, 0.8, 0.3, 2.1, true, 0); }
    },
  },
};
