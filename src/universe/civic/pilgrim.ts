import type { Rgb } from '../../core/math';
import { Skin, type Block, type SkinId } from '../cityvol';
import { PEOPLES, PEOPLE_IDS, type PeopleId } from '../peoples';
import { Lay, RISE, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
export const EMBER: Rgb = [1, 0.55, 0.18];
const LEAVES: readonly Rgb[] = [[0.08, 0.15, 0.035], [0.12, 0.17, 0.04], [0.06, 0.13, 0.05]];
/** Steep, but a foot still finds the next one: any shallower and the mountain would not fit its block. */
const STEP = 0.54;
/** One small house on the mountain, for one people: where, which way it looks, whose. */
export interface Chapel { x: number; z: number; y: number; a: number; who: PeopleId; half: number }
/** The Thousand Steps (there are seventy-eight): a mountain in tiers, stairs up its front and its back, a chapel for each of the eight peoples, and a fire on top that nobody has let go out. */
export function steps(o: Block) {
  const { W, D } = lotOf(o), back = 8.6, up = STEP * 13, run = 6.95, B = Math.min(W - 9.4, D - run - 1), n = Math.max(3, Math.min(6, Math.floor((B - 18.5) / back) + 1)), half = Array.from({ length: n }, (_, i) => B - i * back), top = n * up, chapels: Chapel[] = [];
  PEOPLE_IDS.forEach((who, i) => { const t = i < 4 ? Math.min(1, n - 2) : Math.min(3, n - 2), h = half[t]! - 4.5, sx = i % 2 ? 1 : -1, sz = i % 4 < 2 ? 1 : -1, off = i >= 4 && t === Math.min(1, n - 2) ? 13 : 0; chapels.push({ x: sx * (h - off), z: sz * h, y: (t + 1) * up, a: sz > 0 ? 0 : Math.PI, who, half: 2.8 }); });
  return { W, D, B, n, half, back, up, run, top, wide: 9, rear: 5, chapels, hall: 11.4, sill: top + RISE * 2, bell: { x: 0, z: half[n - 1]! - 3.4, y: top + 4.6 } };
}
const roofs = (p: Lay, c: Chapel, wall: Rgb, cloth: Rgb, light: Rgb) => {
  const { x, z, y, half: h } = c, i = PEOPLE_IDS.indexOf(c.who), b = y + 4.2, box = (e: number, a: number, t: number, s: SkinId, k = 1, col = wall) => p.c(col).box(x, z, e, e, a, t, s, k);
  // Eight ways to roof a small room: tiers, a block, a spire, a tiled dome, a cap, a thatch of leaves, a comb, a neat box with a lamp.
  if (i === 0) for (let j = 0; j < 3; j++) box(h + 0.7 - j * 0.9, b + j * 1.5, b + j * 1.5 + 1.1, S.Wood, 0.62, mix(cloth, wall, 0.5));
  else if (i === 1) { box(h + 0.3, b, b + 1.4, S.Stone); box(h - 0.7, b + 1.4, b + 2.6, S.Stone); }
  else if (i === 2) { box(h + 0.4, b, b + 0.5, S.Stone); box(h, b + 0.5, b + 7.5, S.Stone, 0.06, mix(wall, cloth, 0.35)); }
  else if (i === 3) { p.c(cloth).drum(x, z, h, b, b + 0.9, S.Stone); p.dome(x, z, h, b + 0.9, S.Metal, 1.15, 4); }
  else if (i === 4) { p.c(mix(wall, light, 0.25)).drum(x, z, h * 1.45, b - 0.2, b + 0.9, S.Stone, 0.86); p.dome(x, z, h * 1.25, b + 0.9, S.Stone, 0.6, 3); }
  else if (i === 5) { p.c(LEAVES[1]).add(x, z, h * 1.3, h * 1.3, b - 0.4, b + 1.6, 8, 0.85, S.Hedge); p.add(x, z, h * 1.05, h * 1.05, b + 1.6, b + 4.2, 8, 0.4, S.Hedge); }
  else if (i === 6) { p.c(wall).add(x, z, h * 1.1, h * 1.1, b, b + 1.6, 6, 0.9, S.Stone); p.c(cloth).add(x, z, h * 0.85, h * 0.85, b + 1.6, b + 3.4, 6, 0.8, S.Stone); }
  else { box(h + 0.2, b, b + 0.4, S.Metal); box(h * 0.5, b + 0.4, b + 2.2, S.Metal); }
  p.lamp(x, z, 0.42, 0.42, b + (i === 1 ? 2.6 : i === 7 ? 2.2 : i === 6 ? 3.4 : 0.1), b + (i === 1 ? 3.3 : i === 7 ? 3 : i === 6 ? 4.2 : 0.2), light, 8);
};
const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = steps(o), c = p.d, { n, half, up, run, wide, rear } = q, green = T.style === 'organic' ? 1 : 0.4;
    for (let i = 0; i < n; i++) {
      const h = half[i]!, y = i * up, t = y + up, tone = i % 2 ? mix(c.stone, c.pale, 0.35) : c.stone;
      p.next();
      p.stone(0, 0, h, h, Math.max(0, y - 0.2), t - 0.75, tone); p.stone(0, 0, h + 0.35, h + 0.35, t - 0.75, t, c.pale); p.stone(0, 0, h + 0.3, h + 0.3, y, y + 0.9, mix(tone, c.dark, 0.25));
      // Light under every ledge, the whole way round, so that the mountain is drawn in lines after dark.
      for (const s of [-1, 1]) { p.lamp(0, s * (h + 0.06), h - 0.5, 0.06, t - 0.98, t - 0.84, EMBER); p.lamp(s * (h + 0.06), 0, 0.06, h - 0.5, t - 0.98, t - 0.84, EMBER); }
      // Stairs, front and back, each flight ending on its own ledge; walls to them with a bowl of fire on every landing.
      p.next(); p.flight(0, wide, h + run, h + 0.6, y, t, c.pale, y, STEP); p.flight(0, rear, -h - run, -h - 0.6, y, t, c.pale, y, STEP); p.stone(0, h + 0.45, wide, 0.16, y, t, c.pale); p.stone(0, -h - 0.45, rear, 0.16, y, t, c.pale);
      for (const s of [-1, 1]) {
        p.stone(s * (wide + 0.7), h + run / 2 - 1.2, 0.7, run / 2 - 1.2, y, y + up * 0.5, tone); p.stone(s * (wide + 0.7), h + 1.8, 0.7, 1.4, y, t + 0.2, tone); p.stone(s * (rear + 0.6), -h - run / 2, 0.6, run / 2 - 0.3, y, y + up * 0.62, tone);
        p.stone(s * (wide + 0.7), h + run - 1.1, 1, 1, y, y + 2.1, c.pale); p.stone(s * (wide + 0.7), h + run - 1.1, 1.25, 1.25, y + 2.1, y + 2.4, c.pale);
      }
      // Low walls along the edge of each ledge, open at the stairs.
      if (i < n - 1) { p.next(); for (const s of [-1, 1]) { p.parapet(-h, h, s * (h - 0.1), t, [s > 0 ? [-wide - 1.6, wide + 1.6] : [-rear - 1.4, rear + 1.4]], 0.9, c.pale); p.stone(s * (h - 0.1), 0, 0.22, h - 0.2, t, t + 0.9, c.pale); } }
      // Green that has got a footing.
      if (i) for (let j = 0; j < 12; j++) { if (!r.chance(green)) continue; const l = r.range(1.6, 5), s = (r.chance(0.5) ? 1 : -1), a = r.range(12 + l, h - l - 1) * (r.chance(0.5) ? 1 : -1), k = r.range(0.35, 0.95) * up; if (h - l - 1 < 12 + l) break; p.c(r.pick(LEAVES)); if (r.chance(0.5)) p.box(a, s * (h + 0.42), l, 0.3, t - k, t + 0.1, S.Hedge); else p.box(s * (h + 0.42), a, 0.3, l, t - k, t + 0.1, S.Hedge); }
    }
    for (const k of q.chapels) {
      const P = PEOPLES[k.who], wall = P.walls[0]!, h = k.half; p.next();
      p.stone(k.x, k.z, h + 0.3, h + 0.3, k.y, k.y + 0.4, c.pale); p.c(wall).add(k.x, k.z, h, h, k.y + 0.4, k.y + 4.2, k.who === 'kyth' ? 6 : k.who === 'thessil' || k.who === 'nuumi' ? 8 : 4, 1, k.who === 'thessil' ? S.Wood : k.who === 'unowned' ? S.Metal : S.Stone); roofs(p, k, wall, P.cloth[0]!, P.light[0]!);
    }
    // The house of the flame: two steps, sixteen columns, a ring and a dome with its eye open.
    const y = q.top, R = q.hall, Y = q.sill, H = Y + 9.6; p.next();
    p.c(c.pale).drum(0, 0, R + 2.1, y, y + RISE, S.Stone); p.drum(0, 0, R + 1.4, y + RISE, Y, S.Stone);
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * 6.2832; p.c(c.pale).drum(Math.cos(a) * R, Math.sin(a) * R, 0.72, Y, H, S.Stone, 0.86); }
    p.c(c.pale).drum(0, 0, R + 1.3, H, H + 1.5, S.Stone); p.c(c.stone).drum(0, 0, R + 1.7, H + 1.5, H + 2.1, S.Stone); p.lamp(0, 0, R + 1.36, R + 1.36, H + 0.55, H + 0.85, EMBER, 20);
    p.c(c.stone).drum(0, 0, R - 0.4, H + 2.1, H + 4.4, S.Stone); const t = p.c(c.roof).dome(0, 0, R - 0.7, H + 4.4, c.dome === S.Green ? S.Metal : c.dome, 1.02, 7);
    p.c(c.pale).drum(0, 0, 2.7, t - 0.8, t + 0.8, S.Stone); p.c(c.metal).drum(0, 0, 1.7, t + 0.8, t + 2.4, S.Metal, 1.7); p.lamp(0, 0, 2.5, 2.5, t + 2.3, t + 2.5, [1, 0.45, 0.12], 20);
    p.next(); p.c(c.stone).drum(0, 0, 2.3, Y, Y + 0.45, S.Stone, 1, 8); p.c(c.pale).drum(0, 0, 1.2, Y + 0.45, Y + 1.3, S.Stone, 0.8, 8); p.c(c.metal).drum(0, 0, 1, Y + 1.3, Y + 1.8, S.Metal, 1.7);
    // The gate at the head of the stairs, with the bell in it.
    const b = q.bell; p.next(); for (const s of [-1, 1]) { p.stone(s * 5.4, b.z, 1.25, 1.25, y, y + 1.2, c.pale); p.stone(s * 5.4, b.z, 0.95, 0.95, y + 1.2, y + 8.4, c.stone); p.stone(s * 5.4, b.z, 1.2, 1.2, y + 8.4, y + 9, c.pale); }
    p.stone(0, b.z, 6.9, 0.8, y + 9, y + 10.2, c.stone); p.c(c.roof).box(0, b.z, 8, 1.7, y + 10.2, y + 10.7, S.Metal); p.box(0, b.z, 7.4, 1.3, y + 10.7, y + 11.5, S.Metal, 0.8);
    // Masts at the four corners of the top, for the flags.
    const e = half[n - 1]! - 1.4; for (const s of [-1, 1]) for (const u of [-1, 1]) { p.next(); p.stone(s * e, u * e, 0.9, 0.9, y, y + 1.4, c.pale); p.c(c.metal).drum(s * e, u * e, 0.24, y + 1.4, y + 13, S.Metal, 0.5, 8); p.lamp(s * e, u * e, 0.3, 0.3, y + 13, y + 13.6, EMBER, 8); }
    for (const s of [-1, 1]) { p.parapet(-e, e, s * (e + 1.1), y, [s > 0 ? [-wide - 1.6, wide + 1.6] : [-rear - 1.4, rear + 1.4]], 0.9, c.pale); p.stone(s * (e + 1.1), 0, 0.22, e + 1, y, y + 0.9, c.pale); }
    // The door in its side, for those who have come to see somebody.
    p.next(); for (const s of [-1, 1]) p.stone(q.B + 0.8, s * 4.6, 1.1, 1, 0, up + 1.8, c.pale); p.stone(q.B + 0.8, 0, 1.2, 5.6, up + 1.8, up + 2.9, c.stone); p.stone(q.B - 0.3, 0, 0.6, 3.7, up, up + 1.8, c.stone);
    for (const s of [-1, 1]) for (const z of [-0.62, -0.3, 0.3, 0.62]) { p.next(); const X = s * (q.W - 2.2), Z = z * q.D; if (s > 0 && Math.abs(Z) < 12) continue; p.stone(X, Z, 0.8, 0.8, 0, 0.7, c.pale); p.stone(X, Z, 0.5, 0.5, 0.7, 2.9, c.stone); p.lamp(X, Z, 0.42, 0.42, 2.9, 3.6, EMBER); p.c(c.roof).box(X, Z, 0.85, 0.85, 3.6, 4.3, S.Metal, 0.1); }
  },
  fit(p) {
    const q = steps(p.o), { n, half, up, run, wide, rear } = q, l = lotOf(p.o);
    for (let i = 0; i < n; i++) {
      const h = half[i]!, y = i * up;
      // Rows of niches with a candle in each, on every face that a stair does not take.
      for (const s of [-1, 1]) { const a = s > 0 ? wide + 1.6 : rear + 1.4, hx = (h - a) / 2 - 0.5; for (const e of [-1, 1]) trim(p, 'pilgrim.niches', e * (a + hx + 0.4), s * h, y, hx, 0.4, up, s > 0 ? 0 : Math.PI); if (i || s < 0) trim(p, 'pilgrim.niches', s * h, 0, y, h - 0.8, 0.4, up, s > 0 ? -Math.PI / 2 : Math.PI / 2); else for (const e of [-1, 1]) trim(p, 'pilgrim.niches', h, e * (h + 5.6) / 2, y, (h - 5.6) / 2 - 0.6, 0.4, up, -Math.PI / 2); }
      for (const s of [-1, 1]) trim(p, 'pilgrim.bowl', s * (wide + 0.7), h + run - 1.1, y + 2.4, 1.1, 1.1, 1);
      if (i < n - 1) for (const s of [-1, 1]) for (const e of [-1, 1]) { trim(p, 'pilgrim.offering', s * (h - 1.4), e * h * 0.45, y + up, 0.8, 0.5, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2); if (h * 0.62 > wide + 3) trim(p, 'pilgrim.bench', s * h * 0.62, e * (h - 1.1), y + up, 1, 0.4, 0.5, e > 0 ? Math.PI : 0); }
    }
    for (const k of q.chapels) trim(p, 'pilgrim.chapel', k.x, k.z + (k.a ? -1 : 1) * k.half, k.y + 0.4, 1, 0.4, 3, k.a, [PEOPLE_IDS.indexOf(k.who), k.half]);
    trim(p, 'pilgrim.door', q.B + 0.2, 0, 0, 2.5, 1, 7.6, -Math.PI / 2);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; trim(p, 'pilgrim.candles', Math.cos(a) * (q.hall - 1.6), Math.sin(a) * (q.hall - 1.6), q.sill, 0.5, 0.5, 1, a + Math.PI / 2); }
    for (const s of [-1, 1]) for (const z of [-0.78, -0.46, 0.46, 0.78]) p.try('tree', l.x + s * (q.W - 2.4), l.z + z * q.D, 0.8, 0.8, 0.1, false, 0, true);
    for (const s of [-1, 1]) p.try('bench', l.x + q.W - 2.2, l.z + s * 9, 1, 0.35, 0.5, false, Math.PI / 2);
  },
};

/** The Hospice: a garden with a covered walk round it on two floors, rooms behind that, a tower with a lamp in it over the door. */
export function hospice(o: Block) {
  const { W, D } = lotOf(o), X = W - 2.5, z1 = D - 10.5, z0 = -D + 2.5, deep = 14, walk = 5, xi = X - deep, zi1 = z1 - deep, zi0 = z0 + deep + 3, up = RISE * 10;
  return { W, D, X, z1, z0, deep, walk, xi, zi1, zi0, up, zc: (zi0 + zi1) / 2, gx: xi - walk, gz: (zi1 - zi0) / 2 - walk, pass: 13.5, eave: 14.2 };
}
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = hospice(o), c = p.d, { X, z1, z0, xi, zi1, zi0, walk, up, zc, pass, eave } = q, wall = mix(c.pale, c.stone, 0.3), skin = c.wall;
    /** A range of rooms with a tiled roof; `x` and `z` its middle. */
    const range = (x: number, z: number, hx: number, hz: number, b = 0) => {
      p.next(); if (!b) p.stone(x, z, hx, hz, 0, 0.9, mix(c.stone, c.dark, 0.3)); p.c(wall).box(x, z, hx - 0.05, hz - 0.05, Math.max(b, 0.9), eave, skin); p.stone(x, z, hx + 0.45, hz + 0.45, eave, eave + 0.5, c.pale);
      const long = hx > hz, k = Math.min(hx, hz) / 5; for (let i = 0; i < 5; i++) p.c(mix(c.roof, c.dark, (i % 2) * 0.12)).box(x, z, hx + 0.5 - (long ? 0.25 : k) * i, hz + 0.5 - (long ? k : 0.25) * i, eave + 0.5 + i * 0.85, eave + 1.35 + i * 0.85, T.style === 'organic' ? S.Wood : S.Metal);
    };
    // Front range in three pieces, with a way through on either side of the tower.
    const zf = (z1 + zi1) / 2, hz = (z1 - zi1) / 2; range(0, zf, pass - 2.6, hz); for (const s of [-1, 1]) { range(s * (X + pass + 2.6) / 2, zf, (X - pass - 2.6) / 2, hz); p.next(); p.c(wall).box(s * pass, zf, 2.6, hz - 0.6, 5.6, eave - 1.6, skin); p.stone(s * pass, zf, 2.65, hz - 0.2, eave - 1.6, eave - 1, c.pale); }
    for (const s of [-1, 1]) range(s * (X + xi) / 2, (zi1 + z0) / 2, (X - xi) / 2, (zi1 - z0) / 2);
    range(0, (z0 + zi0) / 2, xi, (zi0 - z0) / 2);
    // Covered walk: a deck over it, a roof over that, posts. The stairs come up through a gap at the back of either side.
    p.next(); const gz = (zi0 + zi1) / 2, L = (zi1 - zi0) / 2;
    const deck = (b: number, t: number, w: number, tone: Rgb, sk: SkinId, hole: boolean) => {
      p.c(tone); for (const s of [-1, 1]) { const z = s > 0 ? zi1 - w / 2 : zi0 + w / 2; p.box(0, z, xi, w / 2, b, t, sk);
        const a = zi0 + w, e = zi1 - w; if (!hole) p.box(s * (xi - w / 2), gz, w / 2, L - w, b, t, sk); else { p.box(s * (xi - w / 2), (a + 6 + e) / 2, w / 2, (e - a - 6) / 2, b, t, sk); p.box(s * (xi - w + (w - 2.2) / 2), a + 3, (w - 2.2) / 2, 3, b, t, sk); } }
    };
    deck(up - 0.45, up, walk, c.pale, S.Stone, true); deck(up + 4, up + 4.35, walk + 0.4, c.roof, T.style === 'organic' ? S.Wood : S.Metal, false); deck(up + 4.35, up + 4.8, walk - 1.4, c.roof, T.style === 'organic' ? S.Wood : S.Metal, false);
    for (const s of [-1, 1]) p.flight(s * (xi - 1.1), 1.05, zi0 + walk + 0.2, zi0 + walk + 6.05, 0, up, c.stone);
    const ax = q.gx + 0.3, az = q.gz + 0.3, nx = Math.max(3, Math.round((ax * 2) / 4.6)), nz = Math.max(3, Math.round((az * 2) / 4.6));
    for (const s of [-1, 1]) { for (let i = 0; i <= nx; i++) p.c(c.pale).drum(-ax + (2 * ax * i) / nx, zc + s * az, 0.33, 0, 2.6, S.Stone, 0.9, 8); for (let i = 1; i < nz; i++) p.c(c.pale).drum(s * ax, zc - az + (2 * az * i) / nz, 0.33, 0, 2.6, S.Stone, 0.9, 8); }
    // The garden: paths in a cross, a round one inside it, four beds, and an old tree that was here first.
    p.next(); p.c([0.075, 0.13, 0.035]).box(0, zc, q.gx - 0.2, q.gz - 0.2, 0, 0.12, S.Green); p.stone(0, zc, 1.7, q.gz + 0.3, 0, 0.17, c.pale); p.stone(0, zc, q.gx + 0.3, 1.7, 0, 0.17, c.pale); p.c(c.pale).drum(0, zc, 9.5, 0, 0.18, S.Stone); p.c([0.075, 0.13, 0.035]).drum(0, zc, 6.3, 0.18, 0.22, S.Green); p.c(c.stone).drum(0, zc, 3, 0.18, 0.75, S.Stone, 1, 8);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = s * (q.gx / 2 + 3), z = zc + e * (q.gz / 2 + 2.5), w = q.gx / 2 - 6, d = q.gz / 2 - 5; if (w < 3 || d < 2) continue; p.next(); for (const u of [-1, 1]) { p.c(LEAVES[0]).box(x, z + u * d, w, 0.4, 0, 0.75, S.Hedge); p.box(x + u * w, z, 0.4, d, 0, 0.75, S.Hedge); } if (s === e) { p.stone(x, z, w * 0.45, d * 0.45, 0, 0.5, c.pale); p.c([0.05, 0.12, 0.12]).box(x, z, w * 0.45 - 0.3, d * 0.45 - 0.3, 0.5, 0.56, S.Water); } }
    // The hall where everybody eats, under a dome at the back.
    const zh = (z0 + zi0) / 2; p.next(); p.c(wall).drum(0, zh, 8.4, eave, eave + 6.6, S.Stone); p.lamp(0, zh, 8.5, 8.5, eave + 5.6, eave + 6, c.glow, 20); p.c(c.pale).drum(0, zh, 8.9, eave + 6.6, eave + 7.2, S.Stone); const t = p.c(c.roof).dome(0, zh, 8.2, eave + 7.2, c.dome === S.Green ? S.Metal : c.dome, 0.95, 6); p.lamp(0, zh, 0.9, 0.9, t - 0.3, t + 1.6, c.glow, 8); p.c(c.metal).drum(0, zh, 1.2, t + 1.6, t + 3.2, S.Metal, 0.1, 8);
    // The tower over the door: rooms, a lamp that is never put out, and a hat.
    const zt = z1 - 4.4; p.next(); p.stone(0, zt, 5.4, 5.1, 0, 25, wall); p.stone(0, zt, 5.8, 5.5, 10, 10.6, c.pale); p.stone(0, zt, 5.8, 5.5, 25, 25.8, c.pale); for (const s of [-1, 1]) for (const e of [-1, 1]) { p.stone(s * 4.7, zt + e * 4.4, 0.75, 0.75, 0, 27, c.pale); p.stone(s * 3.6, zt + e * 3.6, 0.7, 0.7, 25.8, 33.4, c.pale); }
    p.lamp(0, zt, 1.7, 1.7, 26.2, 30.6, EMBER, 8); p.c(c.metal).drum(0, zt, 2.2, 25.8, 26.2, S.Metal, 1, 8); p.drum(0, zt, 2.2, 30.6, 31.2, S.Metal, 0.7, 8); p.stone(0, zt, 4.9, 4.9, 33.4, 34.3, c.pale); p.c(c.roof).box(0, zt, 4.8, 4.8, 34.3, 36.5, S.Metal, 0.72); p.box(0, zt, 3.4, 3.4, 36.5, 45, S.Metal, 0.05); p.mast(0, zt, 0.14, 44, 48);
    // Herbs along the front.
    for (const s of [-1, 1]) for (const x of [24, 38, 52]) if (x + 5 < X) { p.next(); p.stone(s * x, z1 + 1.6, 5, 0.9, 0, 0.6, c.stone); }
  },
  fit(p) {
    const q = hospice(p.o), { X, z1, zi1, zi0, zc, pass, up } = q, l = lotOf(p.o), P = Math.PI;
    trim(p, 'pilgrim.door', 0, z1 + 0.7, 0, 1.9, 1, 5.4);
    for (const s of [-1, 1]) { trim(p, 'pilgrim.gateway', s * pass, z1, 0, 2.6, 0.5, 5.6); trim(p, 'pilgrim.gateway', s * pass, zi1, 0, 2.6, 0.5, 5.6, P); }
    // Arches between the posts of the walk, and rails with a post over each on the floor above.
    const ax = q.gx + 0.3, az = q.gz + 0.3, nx = Math.max(3, Math.round((ax * 2) / 4.6)), nz = Math.max(3, Math.round((az * 2) / 4.6));
    for (const s of [-1, 1]) { trim(p, 'pilgrim.cloister', 0, zc + s * az, 0, ax, 0.4, up, s > 0 ? P : 0, [nx]); trim(p, 'pilgrim.cloister', s * ax, zc, 0, az, 0.4, up, s > 0 ? P / 2 : -P / 2, [nz]); }
    trim(p, 'pilgrim.oldtree', 0, zc, 0.7, 3, 3, 9);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = s * (q.gx / 2 + 3), z = zc + e * (q.gz / 2 + 2.5), w = q.gx / 2 - 6, d = q.gz / 2 - 5; if (w < 3 || d < 2) continue; if (s !== e) for (let i = 0; i < 5; i++) trim(p, 'pilgrim.herbs', x, z + (i - 2) * d * 0.36, 0.12, w * 0.85, 1, 0.8, 0, [i % 3]); else for (const u of [-1, 1]) for (const v of [-1, 0, 1]) trim(p, 'pilgrim.blossom', x + u * w * 0.75, z + v * d * 0.72, 0.12, 1, 1, 4.5); if (s === e) trim(p, 'pilgrim.lilies', x, z, 0.56, w * 0.4, d * 0.4, 0.2); }
    for (const s of [-1, 1]) for (const x of [24, 38, 52]) if (x + 5 < X) trim(p, 'pilgrim.herbs', s * x, z1 + 1.6, 0.55, 4.7, 0.7, 0.8, 0, [Math.round(x / 14) % 3]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.39; trim(p, i % 2 ? 'pilgrim.bench' : 'pilgrim.lantern', Math.cos(a) * 7.7, zc + Math.sin(a) * 7.7, 0.18, 1, 0.4, 0.5, a + (i % 2 ? P / 2 : 0)); }
    for (const s of [-1, 1]) for (const x of [18, 31, 45, 59]) if (x < X - 2) p.try('tree', l.x + s * x, l.z + q.D - 3, 0.8, 0.8, 0.1, false, 0, true);
    void zi0;
  },
};
export const pilgrim = { great, lesser };
export const DOOR: Doors = { great: (o) => doorAt(o, steps(o).B + 0.3, 0, 0, -Math.PI / 2), lesser: (o) => doorAt(o, 0, hospice(o).z1 + 0.7) };
export const STREET: readonly StreetFit[] = [
  { k: 'x:pilgrim.shrine', hx: 0.6, hz: 0.5, t: 2.5, solid: true, weight: 4 }, { k: 'x:pilgrim.poles', hx: 1.9, hz: 0.3, t: 4.6, solid: false, weight: 3 }, { k: 'x:pilgrim.lantern', hx: 0.35, hz: 0.35, t: 0.5, solid: true, weight: 3 },
  { k: 'x:pilgrim.cairn', hx: 0.7, hz: 0.7, t: 1.3, solid: true, weight: 1.5 }, { k: 'x:pilgrim.staffs', hx: 0.9, hz: 0.4, t: 2, solid: true, weight: 1.5 },
];
