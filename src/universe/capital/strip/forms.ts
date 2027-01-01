import type { Rgb } from '../../../core/math';
import { RIDGE, Skin, type Block } from '../../cityvol';
import { Lay, mix } from '../../civic/lay';
import type { PlotForm } from '../kit';

/**
 * The five houses of The Level Strip, as the city draws them from any distance. The Golden Mean and The Even Temper face +z and the other three
 * face -z: one street between them, and everybody in it. What moves, falls, burns or plays is put on top of these by game/capital/strip.
 */
const S = Skin;
export const GOLD: Rgb = [0.95, 0.62, 0.2], PALE: Rgb = [0.86, 0.78, 0.62], BULB: Rgb = [1, 0.74, 0.38], ROSE: Rgb = [1, 0.16, 0.34], TEAL: Rgb = [0.08, 0.85, 0.8], VIOLET: Rgb = [0.55, 0.2, 1], LIME: Rgb = [0.5, 1, 0.16];
const k = (c: Rgb, n: number): Rgb => [c[0] * n, c[1] * n, c[2] * n];

/** The great ring: its middle, both its edges, and how thick it is. And the two halves of the lake, with a way between. */
export const MEAN = { ring: { y: 82, z: -50, R: 78, r: 51, hz: 11 }, hall: { hx: 58, z0: -76, z1: -6, h: 17 }, door: { x: 0, z: 3.4 }, pool: { x0: 7.5, x1: 66, z0: 17, z1: 74 }, ball: 15 } as const;
const golden: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), { ring: q, hall: h, pool: w } = MEAN, zc = (h.z0 + h.z1) / 2, hz = (h.z1 - h.z0) / 2;
  // A ring is a great many flat storeys, which is also how one fits rooms in it.
  const st = 4; for (let y = q.y - q.R; y < q.y + q.R - 0.1; y += st) {
    const m = y + st / 2 - q.y, a = Math.sqrt(Math.max(0, q.R * q.R - m * m)), b = Math.abs(m) < q.r ? Math.sqrt(q.r * q.r - m * m) : 0, lo = Math.max(0, y); if (y + st <= 1) continue; p.next();
    const bit = (x: number, hx: number) => { p.c([0.72, 0.47, 0.16]).box(x, q.z, hx, q.hz, lo, y + st - 0.7, S.Curtain); p.c(k(GOLD, 0.62)).box(x, q.z, hx + 0.5, q.hz + 0.5, y + st - 0.7, y + st, S.Stone); };
    if (b) for (const s of [-1, 1]) { bit((s * (a + b)) / 2, (a - b) / 2); for (const e of [-1, 1]) { p.lamp(s * (b - 0.2), q.z + e * (q.hz - 0.6), 0.25, 1, lo, y + st, k(BULB, 0.9)); p.lamp(s * (a + 0.3), q.z + e * (q.hz - 0.6), 0.25, 0.7, lo, y + st, k(ROSE, 0.6)); } } else bit(0, a);
  }
  // The ball in the middle of it, which hangs there on nothing at all, and which nobody has ever seen go in.
  const B = MEAN.ball, N = 5; p.next(); for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a0 = (i / N) * 1.45, a1 = ((i + 1) / N) * 1.45, r0 = B * Math.cos(a0), r1 = B * Math.cos(a1), y0 = B * Math.sin(a0), y1 = B * Math.sin(a1); p.c(k(GOLD, i % 2 ? 1 : 0.8)); if (s > 0) p.drum(0, q.z, r0, q.y + y0, q.y + y1, i % 2 ? S.Show : S.Stone, r1 / r0); else p.drum(0, q.z, r1, q.y - y1, q.y - y0, i % 2 ? S.Show : S.Stone, r0 / r1); }
  // The hall under it: a temple to getting on for even money.
  p.next(); p.stone(0, zc, h.hx + 2, hz + 2, 0, 0.9, [0.3, 0.24, 0.17]); p.c([0.6, 0.38, 0.14]).box(0, zc, h.hx, hz, 0.9, h.h, S.Curtain); p.stone(0, zc, h.hx + 2.4, hz + 2.4, h.h, h.h + 2.2, PALE); p.lamp(0, zc, h.hx + 2.5, hz + 2.5, h.h + 0.7, h.h + 1.2, BULB); p.stone(0, zc - 4, h.hx - 10, hz - 12, h.h + 2.2, h.h + 7, PALE); p.lamp(0, zc - 4, h.hx - 9.9, hz - 11.9, h.h + 5.6, h.h + 6, GOLD);
  for (let i = -8; i <= 8; i++) if (Math.abs(i) > 1) { const x = i * 6.9; p.next(); p.stone(x, h.z1 + 3.4, 1.5, 1.5, 0, 1.2, PALE); p.c(PALE).drum(x, h.z1 + 3.4, 1.05, 1.2, h.h - 1, S.Stone, 0.88); p.stone(x, h.z1 + 3.4, 1.5, 1.5, h.h - 1, h.h, PALE); p.lamp(x, h.z1 + 4.9, 0.8, 0.1, 1.2, 1.5, BULB); }
  p.next(); p.stone(0, h.z1 + 3.2, h.hx + 2.4, 3.4, h.h, h.h + 2.2, PALE); p.lamp(0, h.z1 + 6.65, h.hx + 2.2, 0.1, h.h + 0.7, h.h + 1.3, BULB);
  // Porch.
  for (const s of [-1, 1]) { p.next(); p.c(GOLD).drum(s * 9.5, h.z1 + 9, 1.4, 0, 21, S.Show); p.lamp(s * 9.5, h.z1 + 9, 1.5, 1.5, 21, 22, k(BULB, 1.5), 20); } p.next(); p.c(k(GOLD, 0.5)).box(0, h.z1 + 8, 11, 7, 8, 9.2, S.Metal); p.lamp(0, h.z1 + 15.1, 10.6, 0.12, 8.2, 9, BULB); p.lamp(0, h.z1 + 8, 10, 6, 7.9, 8, k(BULB, 0.7)); p.c(GOLD).box(0, h.z1 + 7, 9.4, 5, 9.2, 15, S.Show);
  // Two halves of a lake, and a walk between them that the water goes over.
  for (const s of [-1, 1]) { const x = (s * (w.x0 + w.x1)) / 2, hx = (w.x1 - w.x0) / 2, z = (w.z0 + w.z1) / 2, hw = (w.z1 - w.z0) / 2; p.next(); p.c([0.03, 0.09, 0.1]).box(x, z, hx, hw, 0, 0.5, S.Water); for (const e of [-1, 1]) { p.stone(x, z + e * (hw + 0.4), hx + 0.8, 0.4, 0, 0.95, PALE); p.stone(x + e * (hx + 0.4), z, 0.4, hw, 0, 0.95, PALE); p.lamp(x, z + e * (hw + 0.82), hx, 0.04, 0.3, 0.45, BULB); p.lamp(x + e * (hx + 0.82), z, 0.04, hw, 0.3, 0.45, BULB); } }
  for (const s of [-1, 1]) for (const z of [20, 38, 56, 74]) { p.next(); p.stone(s * 73, z, 1, 1, 0, 1, PALE); p.c([0.05, 0.1, 0.03]).drum(s * 73, z, 0.9, 1, 7.5, S.Hedge, 0.15, 8); p.lamp(s * 73, z, 1.02, 1.02, 0.5, 0.7, GOLD); }
  for (const s of [-1, 1]) { p.next(); p.stone(s * 9, 79, 1.8, 1.8, 0, 2, PALE); p.c(GOLD).drum(s * 9, 79, 1.1, 2, 15, S.Show, 1, 8); p.lamp(s * 9, 79, 1.5, 1.5, 15, 16.4, k(BULB, 1.6), 20); }
};

/** The mountain: where its middle is, how wide and high, and how wide the hole in the top. `slope` is how far out its side is at a height. */
export const FIRE = { x: 0, z: -22, R: 56, H: 92, r: 11, lake: { x: 0, z: 40, hx: 60, hz: 15 }, bar: { z: 66, hx: 30 } } as const;
export const slope = (y: number) => { const f = Math.max(0, Math.min(1, y / FIRE.H)); return FIRE.r + (FIRE.R - FIRE.r) * Math.pow(1 - f, 1.55); };
const volcano: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), q = FIRE, n = 9, rock: Rgb = [0.1, 0.075, 0.07];
  for (let i = 0; i < n; i++) { const y0 = (i / n) * q.H, y1 = ((i + 1) / n) * q.H, r0 = slope(y0) - 1.5, r1 = slope(y1) - 1.5; p.c(mix(rock, [0.2, 0.08, 0.05], i / n)).add(q.x, q.z, r0, r0, y0, y1, 20, r1 / r0, S.Stone); } p.lamp(q.x, q.z, q.r - 2.4, q.r - 2.4, q.H, q.H + 0.3, [2.4, 0.7, 0.12], 20);
  for (const [x, z, r, h] of [[-44, -40, 22, 40], [42, -46, 24, 52], [38, 4, 17, 24], [-40, 2, 16, 19]] as const) { p.next(); p.c(rock).add(x, z, r, r, 0, h * 0.5, 8, 0.66, S.Stone); p.c(mix(rock, [0.2, 0.1, 0.07], 0.5)).add(x, z, r * 0.66, r * 0.66, h * 0.5, h, 8, 0.3, S.Stone); }
  // Two blocks of rooms, standing well back, with the best view anybody was ever overcharged for.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (70 - i * 0.5), z = -70 + i * 17, h = [118, 96, 72, 46][i]!; p.next(); p.c([0.34, 0.12, 0.08]).box(x, z, 9, 7.6, 0, h, S.Curtain); p.c([1, 0.3, 0.06]).box(x - s * 9.2, z, 0.3, 5, 6, h - 3, S.Show); p.stone(x, z, 9.8, 8.3, h, h + 1.2, [0.3, 0.2, 0.17]); p.lamp(x, z, 9.9, 8.4, h + 0.3, h + 0.7, [1, 0.35, 0.08]); }
  // Warm water at its foot, where the fire goes out. Then somewhere to stand with a glass.
  const l = q.lake; p.next(); p.c([0.05, 0.05, 0.05]).box(l.x, l.z, l.hx, l.hz, 0, 0.5, S.Water); for (const e of [-1, 1]) { p.stone(l.x, l.z + e * (l.hz + 0.4), l.hx + 0.8, 0.4, 0, 0.95, [0.16, 0.12, 0.11]); p.stone(l.x + e * (l.hx + 0.4), l.z, 0.4, l.hz, 0, 0.95, [0.16, 0.12, 0.11]); }
  for (const s of [-1, 1]) { p.next(); p.stone(s * 36, 72, 2.6, 2.6, 0, 3.4, rock); p.c([1, 0.28, 0.05]).drum(s * 36, 72, 1.7, 3.4, 17, S.Show, 1, 8); p.c([0.3, 0.16, 0.08]).drum(s * 36, 72, 1.8, 17, 19, S.Metal, 1.9, 8); }
};

/** The waterway round the island, by its middle line; half its width; the bell tower; and the bridge one comes in over. */
export const WATER = { x: 52, z0: -56, z1: 22, hw: 7, tower: { x: 24, z: -24, r: 6.5, h: 96 }, bridges: [[0, -56, 0], [-52, -18, 1], [52, -18, 1], [0, 22, 0]] as readonly (readonly [number, number, 0 | 1])[] } as const;
const canal: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), w = WATER, x1 = w.x + w.hw, x0 = w.x - w.hw, a0 = w.z0 - w.hw, a1 = w.z0 + w.hw, b0 = w.z1 - w.hw, b1 = w.z1 + w.hw, wet: Rgb = [0.03, 0.11, 0.11], st: Rgb = [0.72, 0.62, 0.5]; p.next();
  for (const z of [w.z0, w.z1]) p.c(wet).box(0, z, x1, w.hw, 0, 0.5, S.Water); for (const s of [-1, 1]) p.c(wet).box(s * w.x, (a1 + b0) / 2, w.hw, (b0 - a1) / 2, 0, 0.5, S.Water);
  // A wall at the water's edge, left open where a bridge comes down.
  const gap = 4.2, side = (x: number, z: number, hx: number, hz: number) => p.stone(x, z, hx, hz, 0, 0.95, st); for (const z of [a0 - 0.4, a1 + 0.4]) for (const s of [-1, 1]) { const e = z < w.z0 ? x1 + 0.8 : x0; side((s * (e + gap)) / 2, z, (e - gap) / 2, 0.4); } side(0, b0 - 0.4, x0, 0.4); side(0, b1 + 0.4, x1 + 0.8, 0.4);
  for (const x of [x0 - 0.4, x1 + 0.4]) for (const s of [-1, 1]) { const u0 = x < w.x ? a1 : a0, u1 = x < w.x ? b0 : b1, m = -18; side(s * x, (u0 + m - gap) / 2, 0.4, (m - gap - u0) / 2); side(s * x, (u1 + m + gap) / 2, 0.4, (u1 - m - gap) / 2); }
  // Bridges, which go up and come down again: that is most of what they are for.
  for (const [x, z, t] of w.bridges) { if (z === w.z1) continue; p.next(); const n = 9, L = w.hw + 7; for (let i = -n; i < n; i++) { const u0 = (i / n) * L, u1 = ((i + 1) / n) * L, m = (u0 + u1) / 2, y = 0.42 * Math.min(9, Math.ceil((1 - Math.abs(m) / L) * 10.5)), hu = (u1 - u0) / 2 + 0.01, lo = Math.abs(m) < w.hw - 0.6 ? y - 0.55 : 0; const put = (v: number, hv: number, b: number, h: number, c: Rgb) => (t ? p.stone(x + m, z + v, hu, hv, b, h, c) : p.stone(x + v, z + m, hv, hu, b, h, c)); put(0, 3.9, Math.max(0, lo), y, st); for (const s of [-1, 1]) put(s * 3.7, 0.22, y, y + 0.95, [0.85, 0.78, 0.66]); } for (const s of [-1, 1]) for (const e of [-1, 1]) { const u = s * (w.hw + 7), v = e * 3.7; p.lamp(t ? x + u : x + v, t ? z + v : z + u, 0.28, 0.28, 2.6, 3.2, k(BULB, 1.8), 8); p.c([0.1, 0.1, 0.1]).drum(t ? x + u : x + v, t ? z + v : z + u, 0.1, 0, 2.6, S.Metal, 1, 8); } }
  // Tall thin houses on three sides, each its own colour, leaning on each other like people who have known each other a long time.
  const hues: Rgb[] = [[0.62, 0.2, 0.1], [0.7, 0.42, 0.14], [0.55, 0.13, 0.16], [0.72, 0.56, 0.34], [0.2, 0.36, 0.36], [0.66, 0.34, 0.24], [0.34, 0.16, 0.3]]; let i = 0; const house = (x: number, z: number, hx: number, hz: number) => { const h = rng.range(17, 32), c = hues[i++ % hues.length]!; p.next(); p.c(k(c, 0.9)).box(x, z, hx, hz, 0, 4.6, S.Shop); p.c(c).box(x, z, hx, hz, 4.6, h, i % 3 ? S.Punched : S.Brick); p.stone(x, z, hx + 0.3, hz + 0.3, h, h + 0.6, st); p.c([0.42, 0.14, 0.08]).add(x, z, hx * 0.98, hz * 0.98, h + 0.6, h + 5, 4, 0.3, S.Scales); };
  for (let x = -72; x < 73; x += 12) house(x, 72 - (i % 2), 5.9, 9 + (i % 2)); for (const s of [-1, 1]) for (let z = -14; z < 60; z += 12) house(s * 75, z, 7.5, 5.9);
  // The palace on the island: an arcade, a pink wall, a row of points along the top.
  p.next(); p.c([0.75, 0.42, 0.3]).box(-10, 1, 24, 9, 7, 21, S.Tiled); p.stone(-10, 1, 24.6, 9.6, 21, 22.2, [0.86, 0.78, 0.66]); p.c([0.4, 0.22, 0.14]).box(-10, 2, 22, 7, 0, 7, S.Curtain); for (let j = 0; j < 9; j++) for (const s of [-1, 1]) { const x = -33 + j * 5.75; p.c([0.86, 0.78, 0.66]).drum(x, 1 + s * 8.4, 0.55, 0, 7, S.Stone, 0.9, 8); p.stone(x, 1 + s * 9, 0.5, 0.3, 22.2, 24.4, [0.86, 0.78, 0.66], 0.1); } p.lamp(-10, 1, 24.1, 9.1, 6.7, 6.95, BULB); p.lamp(-10, 1, 24.7, 9.7, 21.4, 21.7, TEAL);
  const t = w.tower; p.next(); p.c([0.66, 0.26, 0.16]).box(t.x, t.z, t.r, t.r, 0, t.h * 0.7, S.Brick); p.stone(t.x, t.z, t.r + 0.7, t.r + 0.7, t.h * 0.7, t.h * 0.7 + 1.6, st); for (const a of [-1, 1]) for (const b of [-1, 1]) p.stone(t.x + a * (t.r - 1), t.z + b * (t.r - 1), 1, 1, t.h * 0.7 + 1.6, t.h * 0.82, st); p.lamp(t.x, t.z, t.r * 0.5, t.r * 0.5, t.h * 0.7 + 1.6, t.h * 0.8, k(BULB, 1.5), 8); p.stone(t.x, t.z, t.r + 0.6, t.r + 0.6, t.h * 0.82, t.h * 0.85, st); p.c([0.16, 0.42, 0.36]).add(t.x, t.z, t.r * 0.96, t.r * 0.96, t.h * 0.85, t.h * 1.12, 4, 0.04, S.Metal); p.lamp(t.x, t.z, 0.7, 0.7, t.h * 1.12, t.h * 1.14, k(GOLD, 2.4), 20);
};

/** The house: where it stands, which is on its chimneys; the one with the door in; how high its eaves, its foundations and its garden are. */
export const ROOF = { x: 0, z: 14, hx: 40, hz: 25, ridge: 9, eaves: 31, floor: 69, soil: 92, chimney: { x: -17, z: 4, r: 4.6 } } as const;
const upended: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), q = ROOF, brick: Rgb = [0.52, 0.16, 0.1], cream: Rgb = [0.86, 0.79, 0.62], tile: Rgb = [0.13, 0.2, 0.32];
  // Chimneys first, since everything else is on them.
  for (const [x, z, r] of [[q.chimney.x, q.chimney.z, q.chimney.r], [19, 20, 4.2], [-22, 26, 3.4], [24, 4, 3]] as const) { p.next(); p.c(brick).box(x, z, r, r, 1.4, q.eaves - 6, S.Brick); p.stone(x, z, r + 0.7, r + 0.7, 0, 1.4, cream); p.lamp(x, z, r + 0.75, r + 0.75, 1.5, 1.75, ROSE); }
  p.next(); const ridge = (hz: number, b: number, t: number, top: number, c: Rgb, sk: typeof S.Scales | typeof S.Lamp, e = 0) => p.c(c).add(q.x, q.z, q.hx + 3 + e, hz, b, t, RIDGE, top / hz, sk); ridge(0.6, q.ridge, q.eaves, q.hz + 4, tile, S.Scales); p.lamp(q.x, q.z, q.hx + 3.2, 0.7, q.ridge - 0.3, q.ridge + 0.2, TEAL); p.lamp(q.x, q.z, q.hx + 3.3, q.hz + 4.2, q.eaves, q.eaves + 0.5, k(BULB, 1.2)); p.stone(q.x, q.z, q.hx + 2.4, q.hz + 3, q.eaves + 0.5, q.eaves + 1.6, cream);
  // Walls, a bay at each end, a door nobody can reach with a light on over it, which is to say under it.
  p.next(); p.c([0.8, 0.62, 0.4]).box(q.x, q.z, q.hx, q.hz, q.eaves + 1.6, q.floor - 2, S.Punched); for (const s of [-1, 1]) { p.next(); p.c([0.72, 0.5, 0.3]).add(q.x + s * 25, q.z - q.hz - 1, 9, 5, q.eaves + 5, q.floor - 2, 8, 1, S.Punched); p.c(tile).add(q.x + s * 25, q.z - q.hz - 1, 1, 0.6, q.eaves - 4, q.eaves + 5, 8, 10, S.Scales); for (const e of [-1, 1]) p.stone(q.x + s * (q.hx - 0.8), q.z + e * (q.hz - 0.4), 1.4, 1, q.eaves + 1.6, q.floor - 2, cream); }
  p.next(); p.stone(q.x, q.z - q.hz - 1.4, 6, 1.6, q.floor - 17, q.floor - 2, cream); p.c([0.5, 0.05, 0.06]).box(q.x, q.z - q.hz - 3.1, 2.6, 0.2, q.floor - 12, q.floor - 2.4, S.Wood); p.lamp(q.x, q.z - q.hz - 3.4, 2.6, 0.2, q.floor - 14.6, q.floor - 12.4, k(BULB, 1.8)); for (let i = 0; i < 4; i++) p.stone(q.x, q.z - q.hz - 2 - i * 0.9, 6 - i * 0.3, 1 + i * 0.9, q.floor - 2 + i * 0.5, q.floor - 1.5 + i * 0.5, cream);
  // The ground it was pulled up with, roots and all, and what was growing round the edge of it.
  p.next(); p.c([0.09, 0.15, 0.04]).box(q.x, q.z, q.hx + 15, q.hz + 15, q.floor - 0.4, q.floor + 1, S.Hedge); const soil: Rgb = [0.17, 0.1, 0.055]; let a = q.hx + 15, b = q.hz + 15, y = q.floor + 1; for (let i = 0; i < 5; i++) { const t = y + [5, 7, 6, 8, 9][i]!, f = [0.9, 0.78, 0.74, 0.6, 0.3][i]!; p.next(); p.c(mix(soil, [0.26, 0.2, 0.15], i / 6)).add(q.x + rng.range(-2, 2), q.z + rng.range(-2, 2), a, b, y, t, i % 2 ? 6 : 8, f, S.Stone); a *= f; b *= f; y = t; }
  for (const [x, z, h] of [[-46, -18, 15], [44, -16, 12], [47, 18, 17], [-48, 22, 13], [-34, -23, 8], [30, -23, 9]] as const) { p.next(); p.c([0.16, 0.1, 0.05]).drum(x, q.z + z, 0.7, q.floor - h * 0.5, q.floor, S.Wood, 1, 8); p.c([0.08, 0.17, 0.05]).drum(x, q.z + z, 0.4, q.floor - h, q.floor - h * 0.34, S.Hedge, 9, 8); p.lamp(x, q.z + z, 0.5, 0.5, q.floor - h - 0.5, q.floor - h, k(BULB, 2), 8); }
  for (let i = 0; i < 9; i++) { const u = rng.range(-30, 30), v = rng.range(-20, 20), h = rng.range(5, 13); p.c(soil).add(q.x + u, q.z + v, 0.9, 0.9, q.floor + 14, q.floor + 20 + h, 6, 0.1, S.Wood); }
  // A lawn under it, laid on the ground for once, with a fence, and lamps that light the thing from beneath.
  p.next(); for (const s of [-1, 1]) { p.c([0.07, 0.13, 0.03]).box(s * 50, -46, 24, 16, 0, 0.3, S.Green); p.stone(s * 26, -46, 0.3, 16, 0, 0.8, cream); } for (const [x, z] of [[-60, -8], [60, -8], [-60, 44], [60, 44]] as const) { p.next(); p.stone(x, z, 2, 2, 0, 1.2, cream); p.lamp(x, z, 1.5, 1.5, 1.2, 1.5, k(VIOLET, 2.2), 20); }
  for (const s of [-1, 1]) { p.next(); p.c(s > 0 ? VIOLET : ROSE).drum(s * 12, -74, 1.3, 1.4, 13, S.Show, 1, 8); p.stone(s * 12, -74, 2, 2, 0, 1.4, cream); p.c(cream).add(s * 12, -74, 0.4, 0.4, 13, 16, 4, 7, S.Stone); }
};

/** The tower and its arm, which meet at exactly what they ought to; where the seats come down; and the hall at the foot. */
export const ANGLE = { tower: { x: 50, z: 34, h: 176, r: 15 }, arm: { x0: -66, y0: 152, y1: 172, hz: 8 }, drop: { x: -54, z: 20, top: 146 }, hall: { x: 0, z: 24, hx: 46, hz: 34, h: 16 }, door: { x: 0, z: -12 } } as const;
const angle: PlotForm = (o, rng, T) => {
  const p = new Lay(o, rng, T), { tower: t, arm: m, hall: h, drop: d } = ANGLE, dark: Rgb = [0.1, 0.05, 0.13];
  p.next(); p.stone(t.x, t.z, t.r + 2, t.r + 2, 0, 1.2, dark); p.c([0.3, 0.1, 0.34]).box(t.x, t.z, t.r, t.r, 1.2, t.h - 2, S.Curtain); for (const s of [-1, 1]) for (const e of [-1, 1]) { p.c(s * e > 0 ? ROSE : LIME).box(t.x + s * (t.r - 1), t.z + e * (t.r - 1), 2.6, 2.6, 1.2, t.h + 3, S.Show); p.lamp(t.x + s * (t.r - 1), t.z + e * (t.r - 1), 2.7, 2.7, t.h + 3, t.h + 4, k(BULB, 1.6)); }
  for (let y = 24; y < m.y0 - 8; y += 22) { p.stone(t.x, t.z, t.r + 0.9, t.r + 0.9, y, y + 1, [0.5, 0.42, 0.5]); p.lamp(t.x, t.z, t.r + 1, t.r + 1, y + 0.35, y + 0.65, y % 44 === 24 ? LIME : ROSE); }
  // The arm. It is checked every morning by a man with a set square, and has been passed each time.
  const ax = (m.x0 + t.x - t.r) / 2, hx = (t.x - t.r - m.x0) / 2; p.next(); p.c([0.3, 0.1, 0.34]).box(ax, t.z, hx, m.hz, m.y0 + 2, m.y1 - 2, S.Curtain); p.c(ROSE).box(ax, t.z, hx, m.hz + 0.6, m.y0, m.y0 + 2, S.Show); p.c(LIME).box(ax, t.z, hx, m.hz + 0.6, m.y1 - 2, m.y1, S.Show); p.lamp(ax, t.z, hx, m.hz + 0.7, m.y0 - 0.5, m.y0, BULB); p.c(LIME).box(m.x0 + 1, t.z, 1.6, m.hz + 0.8, m.y0 - 1, m.y1 + 2, S.Show); p.lamp(m.x0 + 1, t.z, 1, 1, m.y1 + 2, m.y1 + 12, [1.6, 0.1, 0.08], 8);
  // The little square in the corner that says what sort of corner it is.
  p.next(); for (const [x, hw, y0, y1] of [[t.x - t.r - 15, 1, m.y0 - 16, m.y0], [t.x - t.r - 7.5, 7.5, m.y0 - 16, m.y0 - 14]] as const) p.c([1, 0.7, 0.2]).box(x, t.z, hw, 2, y0, y1, S.Show);
  // What the seats ride down on, and the pad they stop just short of.
  p.next(); for (const s of [-1, 1]) { p.c([0.3, 0.3, 0.32]).drum(d.x + s * 3.4, d.z + 3, 0.35, 0, m.y0, S.Metal, 1, 8); for (let y = 8; y < m.y0; y += 12) p.lamp(d.x + s * 3.4, d.z + 3, 0.5, 0.5, y, y + 0.5, y % 24 === 8 ? ROSE : LIME, 8); } p.c(dark).box(d.x, t.z - 9, 5, 2, m.y0 + 1, m.y0 + 5, S.Metal); p.stone(d.x, d.z, 7, 7, 0, 0.45, [0.3, 0.26, 0.32], 1); p.lamp(d.x, d.z, 7.05, 7.05, 0.15, 0.3, LIME);
  // The hall: low, wide, and never off.
  p.next(); p.stone(h.x, h.z, h.hx, h.hz, 0, 0.9, dark); p.c([0.34, 0.1, 0.2]).box(h.x, h.z, h.hx - 0.4, h.hz - 0.4, 0.9, 7, S.Shop); p.c(ROSE).box(h.x, h.z, h.hx, h.hz, 7, h.h - 1, S.Show); p.stone(h.x, h.z, h.hx + 0.6, h.hz + 0.6, h.h - 1, h.h, [0.5, 0.42, 0.5]); for (let i = 0; i < 5; i++) { const w = h.hx - 6 - i * 8; p.next(); p.c(i % 2 ? VIOLET : LIME).box(h.x, h.z - 6, w, 20 - i * 3, h.h + i * 3.4, h.h + 3 + i * 3.4, S.Show); p.lamp(h.x, h.z - 6, w + 0.3, 20.3 - i * 3, h.h + 3 + i * 3.4, h.h + 3.4 + i * 3.4, BULB); }
  p.next(); p.c(dark).box(0, -16, 15, 6, 6.4, 7.4, S.Metal); p.lamp(0, -16, 14, 5.4, 6.3, 6.4, k(BULB, 0.8)); p.c(LIME).box(0, -18, 13, 3.4, 7.4, 13, S.Show); for (const s of [-1, 1]) { p.c(s > 0 ? ROSE : LIME).drum(s * 14, -21, 0.7, 0, 6.4, S.Show, 1, 8); }
  // Two dice by the road, each the size of a house somebody lost.
  for (const [x, z, r, n] of [[-34, -52, 6.5, 5], [-20, -62, 4.6, 3], [34, -56, 5.4, 4]] as const) { p.next(); p.stone(x, z, r, r, 0, r * 2, [0.9, 0.86, 0.82]); for (const [u, v] of n === 5 ? [[0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1]] : n === 4 ? [[-1, -1], [1, 1], [1, -1], [-1, 1]] : [[0, 0], [-1, -1], [1, 1]]) { p.lamp(x + u! * r * 0.52, z - r - 0.05, r * 0.15, 0.1, r + v! * r * 0.52 - r * 0.15, r + v! * r * 0.52 + r * 0.15, k(ROSE, 1.4)); p.lamp(x + u! * r * 0.52, z + v! * r * 0.52, r * 0.15, r * 0.15, r * 2, r * 2 + 0.06, k(ROSE, 1.2)); } }
};
/** All of the above is in the metres of a patch (a `Seat`), whose z runs the other way from the grid's: turned over as it goes in, so that what stands and what moves agree. */
const over = (f: PlotForm): PlotForm => (o, rng, T) => { const n = o.vols.length; f(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; };
export const FORMS = { golden: over(golden), volcano: over(volcano), canal: over(canal), upended: over(upended), angle: over(angle) };
/** Where each front door is and which way one comes out of it, block metres. */
export const DOORS = { grandcasino: { x: 0, z: 1.6, out: 1 }, arcadia: { x: 0, z: -11.6, out: -1 }, upended: { x: ROOF.chimney.x, z: ROOF.chimney.z - ROOF.chimney.r - 0.6, out: -1 } } as const;
export type Lot = Block;
