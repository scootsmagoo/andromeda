import type { Rgb } from '../../core/math';
import { Skin, type Block } from '../cityvol';
import { Lay, RISE, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
/** A reading lamp's green shade, and what comes out under it. */
export const SHADE: Rgb = [0.12, 0.8, 0.4], PAGE: Rgb = [1, 0.74, 0.4];
const LAWN: Rgb = [0.075, 0.135, 0.035], BOX: Rgb = [0.055, 0.115, 0.03];
/** The Library: a drum of books under a dome, four arms, a porch, four glass stacks in the corners between, and gardens to read in. */
export function library(o: Block) {
  const { W, D } = lotOf(o), base = RISE * 4, porch = D - 3.4, door = porch - 10.9, z = (door - D + 4) / 2 - 1, R = Math.min(27, W * 0.38), arm = 13, H = base + 17, cx = W - 3, back = -D + 4;
  const s = R * 0.72 + 8.6, stacks = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: a * s, z: z + b * s, h: 30, w: 6.2 })));
  return { W, D, base, porch, door, z, R, arm, H, ends: cx, back, stacks, drum: base + 29 };
}
const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = library(o), c = p.d, { W, D, base, porch, door, z, R, arm, H, ends, back } = q, wall = c.stone, roofs = T.style === 'organic' ? S.Wood : S.Metal;
    p.next(); p.stone(0, 0, W, D, 0, 0.05, mix(c.pale, c.stone, 0.5));
    // A platform in the plan of the building, with steps to the front of it.
    p.stone(0, (door + back) / 2, arm + 2, (door - back) / 2 + 1, 0, base, c.pale); p.stone(0, z, ends, arm + 2, 0, base, c.pale); p.c(c.pale).drum(0, z, R + 3, 0, base, S.Stone); p.stone(0, (porch - 2.2 + door) / 2, arm + 5, (porch - 2.2 - door) / 2, 0, base, c.pale); p.flight(0, arm + 5, porch, porch - 2.3, 0, base, c.pale);
    // The arms, with a roof that goes up in courses to a lit ridge.
    const wing = (x: number, zz: number, hx: number, hz: number) => {
      p.next(); p.stone(x, zz, hx, hz, base, H, wall); p.stone(x, zz, hx + 0.35, hz + 0.35, base, base + 1.4, c.pale); p.stone(x, zz, hx + 0.6, hz + 0.6, H, H + 1.1, c.pale); const long = hx > hz, k = Math.min(hx, hz) / 6;
      for (let i = 0; i < 5; i++) p.c(mix(c.roof, c.dark, (i % 2) * 0.12)).box(x, zz, hx + 0.2 - (long ? 0.3 : k) * i, hz + 0.2 - (long ? k : 0.3) * i, H + 1.1 + i * 1.15, H + 2.25 + i * 1.15, roofs); p.c(mix(PAGE, [1, 1, 1], 0.2)).box(x, zz, long ? hx - 3 : 1.5, long ? 1.5 : hz - 3, H + 6.8, H + 8.3, S.Curtain); p.c(c.metal).box(x, zz, long ? hx - 2.7 : 1.8, long ? 1.8 : hz - 2.7, H + 8.3, H + 8.7, S.Metal);
    };
    for (const s of [-1, 1]) wing(s * (ends + R * 0.7) / 2, z, (ends - R * 0.7) / 2, arm); wing(0, (z - R * 0.7 + back) / 2, arm, (z - R * 0.7 - back) / 2); wing(0, (z + R * 0.7 + door) / 2, arm, (door - z - R * 0.7) / 2);
    // Porch: eight columns in a row, and four more behind the end ones. The gap in the middle is the wide one.
    p.next(); for (const s of [-1, 1]) { for (const x of [3.4, 7.2, 11, 14.8]) p.c(c.pale).drum(s * x, porch - 3.6, 0.98, base, base + 13.4, S.Stone, 0.86); p.c(c.pale).drum(s * 14.8, porch - 7.6, 0.98, base, base + 13.4, S.Stone, 0.86); }
    p.stone(0, (porch - 2.4 + door) / 2, arm + 3.4, (porch - 2.4 - door) / 2, base + 13.4, base + 16, c.pale); for (let i = 0; i < 7; i++) p.stone(0, (porch - 2.2 + door) / 2, (arm + 3.8) * (1 - i * 0.135), (porch - 2.1 - door) / 2 - (i % 2) * 0.12, base + 16 + i * 0.95, base + 16.95 + i * 0.95, i % 2 ? c.pale : c.stone);
    // The drum: a ring of tall lights between pillars, a walk round the outside over it, a dome in coffers and its lantern.
    const Y = q.drum; p.next(); p.c(wall).drum(0, z, R, base, H + 3, S.Stone); p.c(c.pale).drum(0, z, R + 0.7, H + 3, H + 4, S.Stone); p.c(mix(PAGE, c.pale, 0.35)).drum(0, z, R - 2.4, H + 4, Y, S.Curtain);
    for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * 6.2832; p.c(c.pale).drum(Math.cos(a) * (R - 0.9), z + Math.sin(a) * (R - 0.9), 0.66, H + 4, Y, S.Stone, 0.88, 8); }
    p.c(c.pale).drum(0, z, R + 0.3, Y, Y + 1.5, S.Stone); p.lamp(0, z, R + 0.36, R + 0.36, Y + 0.5, Y + 0.76, PAGE, 20); p.c(wall).drum(0, z, R - 2, Y + 1.5, Y + 4, S.Stone); const t = p.c(c.roof).dome(0, z, R - 2.4, Y + 4, c.dome === S.Green ? S.Metal : c.dome, T.style === 'crystal' ? 1.15 : 0.92, 9);
    p.c(c.pale).drum(0, z, 4.4, t - 1.4, t + 0.6, S.Stone); p.lamp(0, z, 3.2, 3.2, t + 0.6, t + 6, PAGE, 8); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; p.c(c.pale).drum(Math.cos(a) * 3.7, z + Math.sin(a) * 3.7, 0.36, t + 0.6, t + 6, S.Stone, 1, 8); } p.c(c.pale).drum(0, z, 4.3, t + 6, t + 6.7, S.Stone); p.c(c.roof).dome(0, z, 3.9, t + 6.7, S.Metal, 1.1, 4); p.mast(0, z, 0.3, t + 10.6, t + 16);
    // Glass stacks: shelves to the top, seen from the street.
    for (const k of q.stacks) { p.next(); p.stone(k.x, k.z, k.w + 0.6, k.w + 0.6, 0, base + 0.6, c.pale); p.c(mix(PAGE, [1, 1, 1], 0.15)).box(k.x, k.z, k.w - 0.5, k.w - 0.5, base + 0.6, k.h, S.Curtain); for (const a of [-1, 1]) for (const b of [-1, 1]) p.stone(k.x + a * k.w, k.z + b * k.w, 0.75, 0.75, base, k.h + 1, c.pale); p.stone(k.x, k.z, k.w + 0.9, k.w + 0.9, k.h + 1, k.h + 2, c.pale); p.c(c.roof).box(k.x, k.z, k.w + 0.3, k.w + 0.3, k.h + 2, k.h + 7, roofs, 0.12); p.lamp(k.x, k.z, 0.5, 0.5, k.h + 6.6, k.h + 7.8, PAGE, 8); }
    // Four courts: a lawn, a hedge round it with a way in, a basin.
    for (const g of courts(o)) { p.next(); p.c(LAWN).box(g.x, g.z, g.hx, g.hz, 0.05, 0.14, S.Green); for (const s of [-1, 1]) { for (const e of [-1, 1]) { p.c(BOX).box(g.x + e * (g.hx / 2 + 1), g.z + s * g.hz, g.hx / 2 - 1, 0.45, 0, 1, S.Hedge); p.box(g.x + s * g.hx, g.z + e * (g.hz / 2 + 1), 0.45, g.hz / 2 - 1, 0, 1, S.Hedge); } } p.c(c.pale).drum(g.x, g.z, 2.7, 0, 0.55, S.Stone); p.c().drum(g.x, g.z, 2.35, 0.55, 0.6, S.Water); p.c(c.pale).drum(g.x, g.z, 0.5, 0.55, 1.5, S.Stone, 0.8, 8); }
  },
  fit(p) {
    const q = library(p.o), { base, porch, door, z, R, arm, ends, back } = q, P = Math.PI, l = lotOf(p.o);
    trim(p, 'university.door', 0, door, base, 2.7, 1.1, 8.6); for (const s of [-1, 1]) trim(p, 'university.window', s * 7.7, door, base + 1.4, 1.7, 0.4, 10);
    const row = (x0: number, z0: number, x1: number, z1: number, a: number) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(d / 5); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; trim(p, 'university.window', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, base + 1.4, 1.55, 0.4, 13, a); } }, near = R * 0.7 + 14.4;
    for (const s of [-1, 1]) { row(s * near, z + arm, s * ends, z + arm, 0); row(s * near, z - arm, s * ends, z - arm, P); row(s * ends, z - arm + 1, s * ends, z + arm - 1, s > 0 ? -P / 2 : P / 2); row(s * arm, z + near, s * arm, door, s > 0 ? -P / 2 : P / 2); row(s * arm, back, s * arm, z - near, s > 0 ? -P / 2 : P / 2); } row(-arm + 1, back, arm - 1, back, P);
    trim(p, 'university.pediment', 0, porch - 2.3, base + 16, arm + 3.4, 0.5, 6);
    for (const k of q.stacks) { const a = Math.sign(k.x), b = Math.sign(k.z - z); trim(p, 'university.shelves', k.x, k.z + b * (k.w - 0.45), base + 0.7, k.w - 1.2, 0.4, k.h - base - 1, b > 0 ? 0 : P); trim(p, 'university.shelves', k.x + a * (k.w - 0.45), k.z, base + 0.7, k.w - 1.2, 0.4, k.h - base - 1, a > 0 ? -P / 2 : P / 2); }
    for (const g of courts(p.o)) { trim(p, 'university.jet', g.x, g.z, 1.4, 0.5, 0.5, 1.2); for (const s of [-1, 1]) for (const e of [-1, 1]) { trim(p, 'university.table', g.x + s * g.hx * 0.52, g.z + e * g.hz * 0.52, 0.14, 1.6, 0.8, 0.8, 0); trim(p, 'university.tree', g.x + s * (g.hx - 2), g.z + e * (g.hz - 2), 0.14, 1, 1, 6); } }
    for (const s of [-1, 1]) { trim(p, 'university.globe', s * (arm + 3.6), porch - 3.4, base, 0.9, 0.9, 3, 0); for (const z of [porch + 1.4]) for (const x of [24, 40, 56]) if (x < q.W - 3) p.try('bench', l.x + s * x, l.z + z, 1, 0.35, 0.5, false, 0); }
  },
};
/** The four gardens in the corners of the Library's lot. */
export function courts(o: Block) { const q = library(o), x0 = q.stacks[2]!.x + q.stacks[2]!.w + 3.2, out: { x: number; z: number; hx: number; hz: number }[] = []; for (const s of [-1, 1]) for (const e of [-1, 1]) { const a = q.z + e * (q.arm + 3.6), b = e > 0 ? q.D - 5.5 : -q.D + 2, hx = (q.W - 2.2 - x0) / 2, hz = Math.abs(b - a) / 2; if (hx > 5 && hz > 5) out.push({ x: s * (x0 + hx), z: (a + b) / 2, hx, hz }); } return out; }

/** The Quadrangle: three floors of rooms round a square of grass, a covered walk on the inside, a gate under a tower, a hall opposite and a clock. */
export function quad(o: Block) {
  const { W, D } = lotOf(o), X = W - 2.2, z1 = D - 5, z0 = -D + 2.2, deep = 13, walk = 4.6, xi = X - deep, zi1 = z1 - deep, zi0 = z0 + deep + 6, H = 15, gate = 3.1;
  return { W, D, X, z1, z0, deep, walk, xi, zi1, zi0, H, gate, zc: (zi0 + zi1) / 2, clock: { x: X - 7, z: z0 + 7.2, w: 5.6, h: 58 }, terrace: 9 };
}
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = quad(o), c = p.d, { X, z1, z0, xi, zi1, zi0, walk, H, gate } = q, wall = T.style === 'brass' ? mix(c.accent, c.stone, 0.45) : c.stone, roofs = T.style === 'organic' ? S.Wood : S.Metal;
    p.next(); p.stone(0, 0, q.W, q.D, 0, 0.05, mix(c.pale, c.stone, 0.5));
    const range = (x: number, z: number, hx: number, hz: number) => {
      p.next(); p.stone(x, z, hx + 0.12, hz + 0.12, 0, 1.1, mix(c.stone, c.dark, 0.25)); p.c(wall).box(x, z, hx, hz, 1.1, H, c.wall); for (const y of [5, H]) p.stone(x, z, hx + 0.35, hz + 0.35, y - 0.4, y + (y === H ? 1.1 : 0), c.pale); const long = hx > hz, k = Math.min(hx, hz) / 5.4;
      for (let i = 0; i < 5; i++) p.c(mix(c.roof, c.dark, (i % 2) * 0.12)).box(x, z, hx - 0.7 - (long ? 0.2 : k) * i, hz - 0.7 - (long ? k : 0.2) * i, H + 0.3 + i, H + 1.3 + i, roofs);
    };
    const zf = (z1 + zi1) / 2, hf = (z1 - zi1) / 2, gx = 7.2; for (const s of [-1, 1]) { range(s * (X + gx) / 2, zf, (X - gx) / 2, hf); range(s * (X + xi) / 2, (zi1 + z0) / 2, (X - xi) / 2, (zi1 - z0) / 2); } range(0, (z0 + zi0 - 6) / 2, xi, (zi0 - 6 - z0) / 2);
    // Buttresses with a pinnacle on each, and a chimney now and then.
    for (const s of [-1, 1]) for (let x = gx + 7; x < X - 3; x += 7.6) { p.next(); p.stone(s * x, z1 + 0.5, 0.65, 0.9, 0, H + 1.4, c.pale); p.stone(s * x, z1 + 0.5, 0.5, 0.5, H + 1.4, H + 4.4, c.pale, 0.1); if (r.chance(0.5)) { p.c(wall).box(s * (x + 2), zf - 2, 0.9, 0.7, H, H + 9, S.Brick); p.c(c.dark).box(s * (x + 2), zf - 2, 1.05, 0.85, H + 9, H + 9.5, S.Stone); } }
    // The gate: a way right through, rooms over it, four turrets.
    p.next(); for (const s of [-1, 1]) p.stone(s * (gate + gx) / 2, zf, (gx - gate) / 2, hf + 1, 0, 8, c.pale); p.c(wall).box(0, zf, gx - 0.1, hf + 0.9, 8, 25, c.wall); p.stone(0, zf, gx + 0.3, hf + 1.3, 7.4, 8.2, c.pale); p.stone(0, zf, gx + 0.4, hf + 1.4, 25, 26.3, c.pale);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = s * gx, z = zf + e * (hf + 0.9); p.next(); p.c(c.pale).drum(x, z, 1.7, 0, 30, S.Stone, 1, 8); p.drum(x, z, 2, 30, 31, S.Stone, 1, 8); p.c(c.roof).drum(x, z, 1.8, 31, 37, roofs, 0.05, 8); p.lamp(x, z, 1.74, 1.74, 28.6, 29, PAGE, 8); }
    // The hall across the end: tall lights, a steep roof, a small spire; a terrace in front of it.
    const zh = zi0 - 6 - 2, hh = 6.4; p.next(); p.c(wall).box(0, zh, 21, hh + 2, 1, 21, S.Stone); p.stone(0, zh, 21.5, hh + 2.5, 21, 22.2, c.pale); for (let i = 0; i < 7; i++) p.c(mix(c.roof, c.dark, (i % 2) * 0.12)).box(0, zh, 20.6 - i * 0.2, (hh + 1.4) * (1 - i * 0.145), 22.2 + i * 1.5, 23.7 + i * 1.5, roofs); for (const s of [-1, 1]) for (const e of [-1, 1]) { p.stone(s * 20.6, zh + e * (hh + 1.6), 1.3, 1.3, 0, 24, c.pale); p.stone(s * 20.6, zh + e * (hh + 1.6), 1.1, 1.1, 24, 29, c.pale, 0.08); }
    p.c(c.pale).drum(0, zh, 2, 31, 35, S.Stone, 1, 8); p.lamp(0, zh, 1.6, 1.6, 35, 37.4, PAGE, 8); p.c(c.roof).drum(0, zh, 2.2, 37.4, 47, S.Metal, 0.04, 8);
    // Covered walk along the other three sides.
    p.next(); const w = walk; p.stone(0, zi1 - w / 2, xi, w / 2, 5.2, 5.8, c.pale); for (const s of [-1, 1]) { p.stone(s * (xi - w / 2), (zi0 + zi1 - w) / 2, w / 2, (zi1 - w - zi0) / 2, 5.2, 5.8, c.pale); }
    const ax = xi - w + 0.35, az1 = zi1 - w + 0.35, nx = Math.max(4, Math.round((ax * 2) / 4.6)), nz = Math.max(3, Math.round((az1 - zi0) / 4.6)); for (let i = 0; i <= nx; i++) { const x = -ax + (2 * ax * i) / nx; if (Math.abs(x) > 1.5) p.c(c.pale).drum(x, az1, 0.36, 0, 2.9, S.Stone, 0.9, 8); } for (const s of [-1, 1]) for (let i = 0; i < nz; i++) p.c(c.pale).drum(s * ax, zi0 + ((az1 - zi0) * i) / nz, 0.36, 0, 2.9, S.Stone, 0.9, 8);
    // The grass, which may be walked on, and paths corner to corner that prove it.
    const lx = ax - 2.4, za = zi0 + q.terrace, zb = az1 - 2.4, zm = (za + zb) / 2, hz = (zb - za) / 2; p.next(); for (const s of [-1, 1]) for (const e of [-1, 1]) p.c(LAWN).box(s * (lx + 2.2) / 2, zm + e * (hz + 2.2) / 2, (lx - 2.2) / 2, (hz - 2.2) / 2, 0.05, 0.16, S.Green); p.c(c.pale).drum(0, zm, 7.4, 0.05, 0.18, S.Stone); p.drum(0, zm, 2.2, 0.18, 0.62, S.Stone, 1, 8); p.drum(0, zm, 0.75, 0.62, 1.9, S.Stone, 0.7, 8);
    // The clock: stone to the bells, a face to each side, a crown.
    const k = q.clock; p.next(); p.stone(k.x, k.z, k.w, k.w, 0, k.h - 20, wall); for (const y of [16, 27, k.h - 20]) p.stone(k.x, k.z, k.w + 0.4, k.w + 0.4, y, y + 0.9, c.pale); p.stone(k.x, k.z, k.w - 0.2, k.w - 0.2, k.h - 19.1, k.h - 7.4, c.pale); p.stone(k.x, k.z, k.w + 0.6, k.w + 0.6, k.h - 7.4, k.h - 6.2, c.stone); for (const s of [-1, 1]) for (const e of [-1, 1]) { p.stone(k.x + s * (k.w - 0.5), k.z + e * (k.w - 0.5), 1, 1, 0, k.h - 1.4, c.pale); p.stone(k.x + s * (k.w - 0.5), k.z + e * (k.w - 0.5), 0.9, 0.9, k.h - 1.4, k.h + 3.4, c.pale, 0.08); } p.lamp(k.x, k.z, 2.4, 2.4, k.h - 6.2, k.h - 1.2, PAGE, 8); p.stone(k.x, k.z, k.w, k.w, k.h - 1.2, k.h - 0.2, c.pale); p.c(c.roof).box(k.x, k.z, k.w - 0.6, k.w - 0.6, k.h - 0.2, k.h + 17, S.Metal, 0.03);
  },
  fit(p) {
    const q = quad(p.o), { X, z1, zi1, zi0, walk, gate, xi } = q, P = Math.PI, l = lotOf(p.o), zh = zi0 - 8; trim(p, 'university.door', 0, zi0 + 0.45, 0.05, 2.4, 1, 7.4); for (const s of [-1, 1]) for (const x of [6.6, 11.4, 16.2]) trim(p, 'university.window', s * x, zh + 8.4, 3, 1.5, 0.4, 15);
    trim(p, 'university.arch', 0, z1 + 1, 0, gate, 0.6, 8); trim(p, 'university.arch', 0, zi1 - 1, 0, gate, 0.6, 8, P); trim(p, 'university.window', 0, z1 + 0.9, 10, 2.2, 0.4, 12);
    const ax = xi - walk + 0.35, az1 = zi1 - walk + 0.35, nx = Math.max(4, Math.round((ax * 2) / 4.6)), nz = Math.max(3, Math.round((az1 - zi0) / 4.6)); trim(p, 'university.arcade', 0, az1, 0, ax, 0.4, 5.8, P, [nx]); for (const s of [-1, 1]) trim(p, 'university.arcade', s * ax, (az1 + zi0) / 2, 0, (az1 - zi0) / 2, 0.4, 5.8, s > 0 ? P / 2 : -P / 2, [nz]);
    const lx = ax - 2.4, za = zi0 + q.terrace, zb = az1 - 2.4, zm = (za + zb) / 2, hz = (zb - za) / 2; trim(p, 'university.sundial', 0, zm, 1.9, 0.7, 0.7, 1);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { trim(p, 'university.bigtree', s * lx * 0.6, zm + e * hz * 0.58, 0.16, 1, 1, 10); trim(p, 'university.bigtree', s * lx * 0.9, zm + e * hz * 0.24, 0.16, 1, 1, 8); trim(p, 'university.bigtree', s * lx * 0.26, zm + e * hz * 0.86, 0.16, 1, 1, 7); for (const v of [0.2, 0.45, 0.8]) trim(p, 'university.table', s * lx * v, zm + e * hz * (v === 0.45 ? 0.84 : 0.55), 0.16, 1.6, 0.8, 0.8, s * e * v); trim(p, 'university.rug', s * lx * 0.42, zm + e * hz * 0.33, 0.17, 1, 0.8, 0.3, s + e * 0.4); for (const x of [0.33, 0.66]) trim(p, 'university.lamp', s * lx * x, zm + e * 2.5, 0.05, 0.2, 0.2, 3.2); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52; trim(p, 'university.bench', Math.cos(a) * 5.8, zm + Math.sin(a) * 5.8, 0.18, 0.9, 0.3, 0.5, a - P / 2); } for (const s of [-1, 1]) { trim(p, 'university.racks', s * 13, zi0 + 1.4, 0.05, 2.2, 0.6, 1); for (const x of [16, 31, 46]) if (x < X - 2) p.try('bench', l.x + s * x, l.z + q.D - 2, 1, 0.35, 0.5, false, 0); }
  },
};
export const university = { great, lesser };
export const DOOR: Doors = { great: (o) => { const q = library(o); return doorAt(o, 0, q.door, q.base); }, lesser: (o) => doorAt(o, 0, quad(o).zi0 + 0.45, 0.05) };
export const STREET: readonly StreetFit[] = [
  { k: 'x:university.kiosk', hx: 1.4, hz: 0.9, t: 2.7, solid: true, weight: 3 }, { k: 'x:university.racks', hx: 2.2, hz: 0.6, t: 1, solid: true, weight: 3 }, { k: 'x:university.table', hx: 1.6, hz: 0.8, t: 0.8, solid: true, weight: 2 },
  { k: 'x:university.lamp', hx: 0.2, hz: 0.2, t: 3.2, solid: true, weight: 2 }, { k: 'x:university.box', hx: 0.35, hz: 0.3, t: 1.7, solid: true, weight: 2 },
];
