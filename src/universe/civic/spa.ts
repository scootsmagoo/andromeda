import type { Rgb } from '../../core/math';
import { Skin, type Block } from '../cityvol';
import { Lay, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
/** Colour of hot water over white stone, and of the lamps under it. */
export const POOL: Rgb = [0.2, 0.52, 0.55], UNDER: Rgb = [0.25, 0.95, 0.95], CHALK: Rgb = [0.86, 0.85, 0.8];
/** A round basin: its middle, its breadth and the height of its floor. */
export interface Basin { x: number; z: number; r: number; y: number }
/** Banks of round pools on both sides of a causeway, each step spilling into the one below, and the halls across the back. */
export function baths(o: Block) {
  const { W, D } = lotOf(o), hall = 40, zh = -D + hall, F = D - 9, len = F - zh - 9, n = Math.max(2, Math.round(len / 27)), pitch = len / n, pools: Basin[] = [], wide = (W - 8.5) / 3;
  for (const s of [-1, 1]) for (let l = 0; l < 3; l++) for (let i = 0; i < n + (l & 1); i++) {
    const r = Math.min(pitch * 0.56, wide * 0.62) * (1 + 0.08 * Math.sin(i * 2.7 + l * 1.9 + s)), z = F - (i + (l & 1 ? 0 : 0.5)) * pitch, x = 8.5 + wide * (l + 0.5) + 1.6 * Math.sin(i * 1.7 + l);
    pools.push({ x: s * Math.min(x, W - r - 0.4), z: Math.min(F - r + 5, Math.max(zh + 8 + r, z)), r, y: [0.12, 2.52, 4.92][l]! });
  }
  return { W, D, F, zh, hall, pools, wide, rim: 0.5, water: 0.46 };
}
const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = baths(o), c = p.d, { W, D, F, zh, wide } = q, chalk = mix(CHALK, c.pale, 0.3), rock = mix(CHALK, c.stone, 0.5);
    // Shelves of pale rock under the pools, and the pools: floor, water to the waist, a lip round it drawn by the street kit and stepped over by civic-live.
    for (const s of [-1, 1]) {
      for (let l = 1; l < 3; l++) { p.next(); const y = l * 2.4, x = 8.5 + wide * l + 1; p.stone(s * (x + W) / 2, (F - 4 + zh + 7) / 2, (W - x) / 2, (F - 4 - zh - 7) / 2, 0, y - 0.1, rock); }
      // Steps up from the causeway at the hall end of each bank.
      p.next(); p.climb(zh + 4.6, 2.4, s * (8.5 + wide - 2.4), s * (8.5 + wide + 1.02), 0, 2.4, chalk); p.climb(zh + 4.6, 2.4, s * (8.5 + wide * 2 - 2.4), s * (8.5 + wide * 2 + 1.02), 2.3, 4.8, chalk);
      p.stone(s * (8.5 + wide * 1.5 - 0.7), zh + 4.6, wide / 2 - 1.7, 2.4, 0, 2.4, chalk); p.stone(s * (9.5 + wide * 2 + W) / 2, zh + 4.6, (W - 9.5 - wide * 2) / 2, 2.4, 0, 4.8, chalk);
    }
    for (const b of q.pools) {
      p.next(); p.c(chalk).drum(b.x, b.z, b.r + 0.5, 0, b.y, S.Stone); p.c(POOL).drum(b.x, b.z, b.r - 0.05, b.y, b.y + 0.05, S.Stone);
      p.c(mix(chalk, rock, 0.5)); if (b.y > 1) for (let i = 0; i < 6; i++) { const a = i * 1.05 + b.z, h = b.y * r.range(0.35, 0.85), k = b.r * r.range(0.2, 0.34); p.drum(Math.max(k - W, Math.min(W - k, b.x + Math.cos(a) * (b.r - 0.6))), Math.min(D - k, b.z + Math.sin(a) * (b.r - 0.6)), k, 0, h, S.Stone, 0.92); }
      p.c([0.05, 0.16, 0.17]).drum(b.x, b.z, b.r, b.y + 0.05, b.y + q.water, S.Water);
    }
    p.next(); p.stone(0, (F + zh) / 2 - 1, 8.4 + wide, (F - zh) / 2 - 1, 0, 0.06, chalk); p.stone(0, (F + zh) / 2 - 1, 2.6, (F - zh) / 2 - 1.2, 0, 0.09, rock);
    // The causeway's own spring, in the middle, with room to pass on both sides.
    const zm = (F + zh) / 2; p.next(); p.c(chalk).drum(0, zm, 3.6, 0, 0.5, S.Stone); p.c().drum(0, zm, 3.2, 0.5, 0.56, S.Water); p.c(chalk).drum(0, zm, 1.2, 0.5, 1.7, S.Stone, 0.7); p.drum(0, zm, 1.9, 1.7, 2.05, S.Stone, 1.1);
    // The halls: a long one with three vaults across it, wings, and a colonnade along the whole front.
    const zc = -D + 16.5, hz = 15.5, H = 19;
    for (const s of [-1, 1]) {
      p.next(); p.stone(s * (W + 24) / 2, zc, (W - 24) / 2 - 0.5, hz - 2, 0, 12.4, chalk); p.stone(s * (W + 24) / 2, zc, (W - 24) / 2 - 0.1, hz - 1.6, 12.4, 13.2, c.stone);
      const x = s * (W + 24) / 2, R = Math.min((W - 24) / 2 - 1.5, hz - 3);
      p.c(chalk).drum(x, zc, R, 13.2, 16, S.Stone); p.lamp(x, zc, R + 0.1, R + 0.1, 15.3, 15.6, UNDER, 20); const t = p.c(c.roof).dome(x, zc, R * 0.98, 16, c.dome, 0.72, 4); p.c(chalk).drum(x, zc, R * 0.24, t - 1, t + 1.6, S.Stone); p.lamp(x, zc, R * 0.2, R * 0.2, t + 1.5, t + 1.7, UNDER, 20);
    }
    p.next(); p.stone(0, zc, 24, hz, 0, H, chalk); p.stone(0, zc, 24.7, hz + 0.7, H, H + 1.2, c.stone); p.stone(0, zc, 21, hz - 3, H + 1.2, H + 3.6, chalk);
    p.c(chalk).drum(0, zc, 13.6, H + 3.6, H + 8.4, S.Stone); p.lamp(0, zc, 13.75, 13.75, H + 7.3, H + 7.7, UNDER, 20);
    const t = p.c(c.roof).dome(0, zc, 13.3, H + 8.4, c.dome, T.style === 'crystal' ? 1.3 : 0.92, 6); p.c(chalk).drum(0, zc, 2.8, t - 1.2, t + 2.6, S.Stone, 1, 8); p.lamp(0, zc, 2.4, 2.4, t + 2.6, t + 2.8, UNDER, 8);
    for (const s of [-1, 1]) { p.next(); p.stone(s * 20.6, zc + hz - 3, 3.6, 3.6, H, H + 14, chalk, 0.94); p.stone(s * 20.6, zc + hz - 3, 3.9, 3.9, H + 14, H + 15, c.stone); p.lamp(s * 20.6, zc + hz - 3, 2.4, 2.4, H + 15, H + 17.4, UNDER); p.c(c.roof).box(s * 20.6, zc + hz - 3, 3.7, 3.7, H + 17.4, H + 21, c.dome, 0.12); }
    // Colonnade: a roof to walk under, and a terrace of its own on top.
    p.next(); p.stone(0, zh - 4.2, W - 0.4, 4.4, 0, 0.36, chalk);
    for (const s of [-1, 1]) p.stone(s * (W + 9) / 2, zh - 3.4, (W - 9) / 2 - 0.2, 3.4, 7.6, 8.6, chalk);
    p.stone(0, zh - 3, 9.4, 3.8, 13.4, 15, c.stone); p.c(c.roof).box(0, zh - 3, 9.6, 4, 15, 17.6, T.style === 'clean' ? S.Stone : c.dome, 0.5);
    const nc = Math.round((W - 11) / 5.4); for (const s of [-1, 1]) for (let i = 0; i <= nc; i++) p.c(chalk).drum(s * (10.6 + ((W - 12) * i) / nc), zh - 0.9, 0.62, 0.36, 7.6, S.Stone, 0.9);
    for (const x of [-8.2, -4.9, 4.9, 8.2]) p.c(chalk).drum(x, zh, 0.95, 0.36, 13.4, S.Stone, 0.88);
  },
  fit(p) {
    const q = baths(p.o), { W, D, zh, F } = q, zc = -D + 16.5;
    for (const b of q.pools) trim(p, 'spa.basin', b.x, b.z, b.y, b.r, b.r, q.rim, 0, [b.y > 1 ? 1 : 0, ...q.pools.filter((u) => u !== b && u.y >= b.y && Math.hypot(u.x - b.x, u.z - b.z) < u.r + b.r + 1).flatMap((u) => [u.x - b.x, u.z - b.z, u.r])]);
    trim(p, 'spa.door', 0, zc + 15.5, 0.36, 4, 1, 10);
    for (const s of [-1, 1]) { const n = Math.floor((W - 28) / 6.4); for (let i = 0; i < n; i++) trim(p, 'spa.window', s * (28 + (i + 0.5) * ((W - 28) / n)), zc + 13.5, 0.36, 1.7, 0.3, 7.6); for (const x of [15.5]) trim(p, 'spa.window', s * x, zc + 15.5, 0.36, 2.6, 0.3, 12); for (const z of [-8, 0, 8]) trim(p, 'spa.window', s * (W - 0.5), zc + z, 0.36, 1.9, 0.3, 9, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    trim(p, 'spa.jet', 0, (F + zh) / 2, 1.9, 1, 1, 3.4);
    for (const s of [-1, 1]) for (let i = 0, z = F - 1; z > zh + 9; z -= 9.4, i++) trim(p, i % 2 ? 'spa.lantern' : 'spa.plant', s * 5.4, z, 0, 0.4, 0.4, 1.2);
    const up = 8.5 + q.wide * 3 - 2; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) trim(p, i % 2 ? 'spa.plant' : 'spa.lounger', s * Math.min(W - 2.4, up + 1), zh + 9 + i * 1.9, 4.8, 1, 0.4, 0.5, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    const l = lotOf(p.o); for (const s of [-1, 1]) { p.try('bench', l.x + s * 7.2, l.z + (F + zh) / 2, 1, 0.35, 0.5, false, s > 0 ? Math.PI / 2 : -Math.PI / 2); for (let i = 0; i < 6; i++) p.try('tree', l.x + s * (12 + i * 10.5), l.z + D - 2.2, 0.8, 0.8, 0.1, false, 0, true); }
  },
};

/** The House of Rest: three wings of balconies stepping back from a garden with one still pool in it. */
export function rest(o: Block) { const { W, D } = lotOf(o); return { W: W - 3, D: D - 3, deep: 13, floors: 5, up: 3.9, back: 2.5, pond: Math.min(W * 0.3, 19), zp: 12 }; }
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = rest(o), c = p.d, { W, D, deep, floors, up, back } = q, chalk = mix(CHALK, c.pale, 0.35), glass = mix(c.glow, [1, 1, 1], 0.4);
    // Each floor is a slab, a wall of windows set back under it, and the one above starts further from the garden.
    for (let i = 0; i < floors; i++) {
      const y = i * up, lo = i ? y : 0.6, e = i * back, d = deep + (floors - 1 - i) * back;
      p.next();
      p.c(mix(glass, chalk, 0.55)).box(0, -D + d / 2, W - e * 0.35, d / 2 - 1.4, lo, y + up - 0.45, S.Curtain); if (!i) p.stone(0, -D + d / 2, W + 0.1, d / 2 - 1.3, 0, lo, chalk); p.stone(0, -D + d / 2 + 0.2, W - e * 0.35 + 0.5, d / 2 + 0.2, y + up - 0.45, y + up, chalk);
      for (const s of [-1, 1]) { const x = s * (W - e * 0.35 - (d - e * 0.35) / 2), hx = (d - e * 0.35) / 2, z0 = -D + d - 1, z1 = D - 12 - e * 1.6, zc = (z0 + z1) / 2, hz = (z1 - z0) / 2; p.c(mix(glass, chalk, 0.55)).box(x + s * 0.6, zc, hx - 1, hz - 1, lo, y + up - 0.45, S.Curtain); if (!i) p.stone(x + s * 0.6, zc, hx - 0.9, hz - 0.9, 0, lo, chalk); p.stone(x, zc, hx + 0.3, hz + 0.3, y + up - 0.45, y + up, chalk); }
    }
    const H = floors * up;
    // Glass drums where the wings meet, with the stairs in them, and a sun room on top.
    for (const s of [-1, 1]) { p.next(); const x = s * (W - 9), z = -D + 9; p.c(mix(glass, chalk, 0.4)).drum(x, z, 7.4, 0.6, H + 7, S.Curtain); p.c(chalk).drum(x, z, 8, H + 7, H + 7.6, S.Stone); p.c(c.roof).dome(x, z, 7.4, H + 7.6, c.dome, T.style === 'crystal' ? 1.4 : 0.6, 3); p.lamp(x, z, 7.5, 7.5, H + 6.4, H + 6.7, UNDER, 20); }
    p.next(); p.c(c.wall === S.Terrace ? chalk : c.stone).box(0, -D + 6.4, 17, 5, H, H + 4.4, S.Curtain); p.stone(0, -D + 6.4, 18.4, 6.2, H + 4.4, H + 4.9, chalk); p.c([0.09, 0.15, 0.04]).box(0, -D + 6.4, 17.6, 5.4, H + 4.9, H + 5.3, S.Green);
    // Garden, still water, a round temple to nothing but quiet.
    const zg = q.zp, R = q.pond; p.next(); p.stone(0, 0, W + 1, D + 1, 0, 0.05, chalk); p.c([0.075, 0.13, 0.035]).box(0, zg - 1, W - deep - floors * back - 3.5, D - 18, 0, 0.12, S.Green);
    // Beds in long curves, cut as low hedges, and what flowers between them.
    const gx = W - deep - floors * back - 5; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = zg - D + 24 + i * 19, w = r.range(4, 7); if (z > D - 9) break; p.next(); p.c([0.06, 0.12, 0.03]).drum(s * (gx - w), z, w, 0.1, 0.75, S.Hedge); p.c(r.pick([[0.45, 0.22, 0.3], [0.5, 0.42, 0.16], [0.3, 0.24, 0.45]] as Rgb[])).drum(s * (gx - w), z, w - 1.1, 0.1, 0.95, S.Hedge); p.c([0.09, 0.16, 0.04]).drum(s * (gx - w), z, w - 2.4, 0.1, 1.3, S.Hedge); }
    p.c(chalk).drum(0, zg, R + 1.4, 0, 0.2, S.Stone); p.c(POOL).drum(0, zg, R, 0.2, 0.24, S.Stone); p.c([0.03, 0.1, 0.11]).drum(0, zg, R - 0.02, 0.24, 0.66, S.Water);
    p.c(chalk).drum(0, zg, 6.2, 0, 0.72, S.Stone); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.39; p.drum(Math.cos(a) * 4.7, zg + Math.sin(a) * 4.7, 0.42, 0.72, 5.6, S.Stone, 0.9); } p.drum(0, zg, 5.8, 5.6, 6.4, S.Stone); p.c(c.roof).dome(0, zg, 5.3, 6.4, c.dome, 0.8, 4);
    p.stone(0, zg + 3 + R / 2, 1.5, R / 2 - 1.2, 0, 0.7, chalk); p.stone(0, zg - 3 - R / 2, 1.5, R / 2 - 1.2, 0, 0.7, chalk);
    p.stone(0, (zg + R + D) / 2, 2.6, (D - zg - R) / 2, 0, 0.16, chalk); p.stone(0, (zg - R - D + deep + floors * back) / 2, 5, (D - deep - floors * back + zg - R) / 2 - 0.5, 0, 0.14, chalk);
    // Gate posts and a clipped hedge to keep the street out of it.
    for (const s of [-1, 1]) { p.next(); p.stone(s * 5, D - 1, 0.9, 0.9, 0, 4.4, chalk); p.lamp(s * 5, D - 1, 0.5, 0.5, 4.4, 5.2, UNDER); p.c([0.06, 0.12, 0.03]).box(s * (W + 6) / 2, D - 1, (W - 6) / 2, 0.7, 0, 1.9, S.Hedge); }
  },
  fit(p) {
    const q = rest(p.o), { W, D, deep, floors, up, back } = q, d0 = deep + (floors - 1) * back;
    trim(p, 'spa.door', 0, -D + d0 - 1.4, 0.02, 2.2, 1, 3.3);
    for (let i = 1; i <= floors; i++) {
      const d = deep + (floors - i) * back, y = i * up, e = (i - 1) * back, z = -D + d + 0.35, x1 = W - e * 0.35 - (d - e * 0.35) + 1; 
      trim(p, 'spa.balcony', 0, z, y, x1, 0.1, 1, 0, [i, back]);
      for (const s of [-1, 1]) { const z0 = z, z1 = D - 12 - e * 1.6; trim(p, 'spa.balcony', s * (x1 - 1.4), (z0 + z1) / 2, y, (z1 - z0) / 2, 0.1, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, [i, back]); }
    }
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.2832 + 0.17, R = q.pond + 3 + (i % 3) * 1.6; if (Math.abs(Math.cos(a) * R) > 4) trim(p, i % 3 === 0 ? 'spa.willow' : i % 3 === 1 ? 'spa.lounger' : 'spa.plant', Math.cos(a) * R, q.zp + Math.sin(a) * R, 0.12, 0.8, 0.5, 1, a + Math.PI / 2); }
    for (const s of [-1, 1]) for (let z = q.zp + q.pond + 6; z < D - 4; z += 7) trim(p, 'spa.lantern', s * 3.4, z, 0.12, 0.3, 0.3, 1.2);
    for (const s of [-1, 1]) for (const e of [-1, 1]) trim(p, 'spa.lantern', s * 3.4, q.zp + e * (q.pond + 3.4), 0.12, 0.3, 0.3, 1.4);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, R = q.pond * (0.5 + 0.4 * ((i * 0.37) % 1)); trim(p, 'spa.lily', Math.cos(a) * R, q.zp + Math.sin(a) * R, 0.67, 0.8, 0.8, 0.1); }
  },
};
export const spa = { great, lesser };
export const DOOR: Doors = { great: (o) => { const q = baths(o); return doorAt(o, 0, -q.D + 32, 0.36); }, lesser: (o) => { const q = rest(o); return doorAt(o, 0, -q.D + q.deep + (q.floors - 1) * q.back - 1.4, 0.02); } };
export const STREET: readonly StreetFit[] = [
  { k: 'x:spa.fountain', hx: 0.5, hz: 0.5, t: 1.1, solid: true, weight: 4 }, { k: 'x:spa.footbath', hx: 1.8, hz: 0.7, t: 0.5, solid: true, weight: 2 }, { k: 'x:spa.towels', hx: 0.9, hz: 0.4, t: 1.9, solid: true, weight: 1.5 }, { k: 'x:spa.lamp', hx: 0.25, hz: 0.25, t: 1.5, solid: true, weight: 2.5 },
];
