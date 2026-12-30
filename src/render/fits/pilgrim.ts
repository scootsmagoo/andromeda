import type { Rgb } from '../../core/math';
import { Skin } from '../../universe/cityvol';
import { EMBER } from '../../universe/civic/pilgrim';
import { PEOPLES, PEOPLE_IDS } from '../../universe/peoples';
import { dressOf } from '../civic/dress';
import { arcade, portal, rail } from '../civic/parts';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { fits } from './index';

const WOOD: Rgb = [0.17, 0.1, 0.05], LEAF: Rgb = [0.07, 0.13, 0.035], WAX: Rgb = [0.75, 0.68, 0.52];
const k_ = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const candle = (d: Draw, x: number, y: number, z: number, h: number, r = 0.045) => { const { g } = d; g.use(Mat.Plain, WAX); g.rod(x, y, z, x, y + h, z, r, undefined, 5); g.use(Mat.Lamp, EMBER, EMBER, 9); g.turned(x, y + h, z, [[0.012, 0], [0.032, 0.05], [0, 0.15]], 4); };
/** Flat stones, each a little smaller than the one it is on, as everybody who passes adds. */
const heap = (d: Draw, x: number, y: number, z: number, n: number, s: number) => { const { g, r } = d; let h = y; for (let i = 0; i < n; i++) { const q = s * (1 - i / (n + 1)), t = q * r.range(0.28, 0.42); g.use(Mat.Plain, k_(r.pick([[0.42, 0.38, 0.33], [0.3, 0.29, 0.29], [0.5, 0.44, 0.35]] as Rgb[]), r.range(0.8, 1.2))); g.egg(x + r.range(-0.08, 0.08) * s, h + t, z + r.range(-0.08, 0.08) * s, q, t, q * r.range(0.75, 1), 8, 4); h += t * 1.75; } return h; };
/** Little flags on a line, all the peoples' colours by turns and nobody's sign on any. */
const line = (d: Draw, ax: number, ay: number, az: number, bx: number, by: number, bz: number, drop: number, size = 0.32) => { const { g } = d, l = Math.hypot(bx - ax, bz - az) || 1, ux = ((bx - ax) / l) * size * 0.45, uz = ((bz - az) / l) * size * 0.45; g.use(Mat.Plain, WOOD); g.sag(ax, ay, az, bx, by, bz, drop, 0.012, Math.round(l / (size * 1.15)), (x, y, z, i) => { const c = PEOPLES[PEOPLE_IDS[i % 8]!].cloth[0]!; g.use(Mat.Cloth, c, c, 0.3); g.quad(x - ux, y, z - uz, x + ux, y, z + uz, x + ux, y - size, z + uz, x - ux, y - size, z - uz); }); };
fits({
  'pilgrim.niches': (d, f) => {
    // A row of round-headed holes in the wall, a flame in most, and what is left under them of the ones before.
    const { g, r } = d, c = dressOf(d), n = Math.max(1, Math.round((f.hx * 2) / 3.6)), B = (f.hx * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = -f.hx + (i + 0.5) * B, y = 1.9, w = 0.62, h = 1.5, P: [number, number][] = [[-w, 0], [-w, h]]; for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; P.push([-Math.cos(a) * w, h + Math.sin(a) * w * (d.style === 'crystal' ? 1.5 : 1)]); } P.push([w, h], [w, 0]);
      const lit = r.chance(0.85); g.use(Mat.Plain, k_(c.dark, 0.5)); if (lit) g.use(Mat.Lamp, k_(EMBER, 0.9), EMBER, 0.55); const m = g.v(x, y + 0.5, 0.03, 0, 0, 1); let was = -1; for (const [px, py] of P) { const v = g.v(x + px, y + py, 0.03, 0, 0, 1); if (was >= 0) g.tri(m, was, v); was = v; } g.tri(m, was, m + 1);
      g.use(Mat.Plain, k_(c.pale, 1.08)); g.bend(P.map(([px, py]) => [x + px * 1.12, y + py, 0.06] as const), 0.11, undefined, 4); g.quad(x - 0.95, y, 0.42, x + 0.95, y, 0.42, x + 0.95, y - 0.24, 0.42, x - 0.95, y - 0.24, 0.42); g.quad(x - 0.95, y, 0, x + 0.95, y, 0, x + 0.95, y, 0.42, x - 0.95, y, 0.42);
      if (lit) { for (let k = 0, e = r.int(1, 3); k < e; k++) candle(d, x + (k - (e - 1) / 2) * 0.3, y, 0.24, r.range(0.12, 0.36)); if (i % 3 === 1) g.glow(x, y + 0.4, 1, EMBER, 6, 7, y + 0.4); }
      if (i) { g.use(Mat.Plain, c.pale); const q = x - B / 2; g.quad(q - 0.28, f.t - 0.78, 0.2, q + 0.28, f.t - 0.78, 0.2, q + 0.28, 0.9, 0.2, q - 0.28, 0.9, 0.2); for (const e of [-1, 1]) g.quad(q + e * 0.28, f.t - 0.78, 0, q + e * 0.28, f.t - 0.78, 0.2, q + e * 0.28, 0.9, 0.2, q + e * 0.28, 0.9, 0); }
    }
  },
  'pilgrim.bowl': (d) => { const { g } = d, c = dressOf(d); g.use(Mat.Metal, c.metal); g.turned(0, 0, 0, [[0.35, 0], [0.22, 0.15], [0.5, 0.4], [0.95, 0.75], [1, 0.9], [0.8, 0.82], [0, 0.7]], 14); g.use(Mat.Lamp, [1, 0.3, 0.06], EMBER, 4); g.turned(0, 0.74, 0, [[0.78, 0], [0.4, 0.12], [0, 0.18]], 9); g.glow(0, 1.6, 0, EMBER, 22, 15, 2.6); },
  'pilgrim.offering': (d, f) => { const { g, r } = d, c = dressOf(d); d.box(0, 0, f.hx, f.hz, 0, 0.12, Skin.Stone, c.pale); const k = r.int(0, 2); if (k === 0) heap(d, 0, 0.1, 0, r.int(4, 7), 0.42); else if (k === 1) for (let i = 0; i < 9; i++) candle(d, (i % 5) * 0.28 - 0.56, 0.12, i < 5 ? -0.12 : 0.2, r.range(0.08, 0.34)); else { g.use(Mat.Plain, k_(c.stone, 0.9)); g.turned(0, 0.12, 0, [[0.2, 0], [0.5, 0.3], [0.52, 0.4], [0.4, 0.36], [0, 0.3]], 10); d.flowers(0, 0.5, 0, 0.45, 0.35); } },
  'pilgrim.bench': (d) => { const c = dressOf(d); d.box(0, 0, 1, 0.26, 0.36, 0.47, Skin.Stone, c.pale); for (const s of [-1, 1]) d.box(s * 0.7, 0, 0.14, 0.2, 0, 0.36, Skin.Stone, c.stone); },
  'pilgrim.chapel': (d, f) => {
    // A way in hung with that people's cloth, their light over it, and what their pilgrims leave.
    const { g, r } = d, P = PEOPLES[PEOPLE_IDS[f.p![0]!]!], w = 0.95, wall = P.walls[1] ?? P.walls[0]!, L = P.light[0]!, z0 = f.p![0] === 6 || f.p![0] === 5 || f.p![0] === 4 ? 0.05 : 0.06;
    g.use(Mat.Plain, [0.02, 0.018, 0.016]); g.quad(-w, 2.7, z0, w, 2.7, z0, w, 0, z0, -w, 0, z0); g.use(Mat.Lamp, L, L, 0.5); g.quad(-w * 0.8, 1.1, z0 + 0.02, w * 0.8, 1.1, z0 + 0.02, w * 0.8, 0.1, z0 + 0.02, -w * 0.8, 0.1, z0 + 0.02);
    g.use(Mat.Plain, k_(wall, 1.1)); for (const s of [-1, 1]) g.rod(s * (w + 0.15), 0, 0.15, s * (w + 0.15), 2.8, 0.15, 0.17, 0.14, 6); g.rod(-w - 0.6, 2.95, 0.15, w + 0.6, 2.95, 0.15, 0.18, undefined, 5);
    P.cloth.slice(0, 3).forEach((c, i) => { g.use(Mat.Cloth, c, P.cloth[(i + 1) % P.cloth.length]!, 0.4); const x = (i - 1) * 0.62; g.quad(x - 0.29, 2.8, 0.24, x + 0.29, 2.8, 0.24, x + 0.29, 1.75 - (i % 2) * 0.25, 0.3, x - 0.29, 1.75 - (i % 2) * 0.25, 0.3); });
    for (const s of [-1, 1]) { g.use(Mat.Metal, [0.2, 0.17, 0.13]); g.rod(s * 1.75, 3.1, 0.05, s * 1.75, 3.1, 0.65, 0.03); g.use(Mat.Lamp, L, L, 5); g.turned(s * 1.75, 2.35, 0.6, [[0.06, 0], [0.2, 0.18], [0.2, 0.42], [0.05, 0.6], [0, 0.62]], 7); }
    for (let i = 0; i < 6; i++) candle(d, -1.9 + (i % 3) * 0.2 + (i > 2 ? 3.2 : 0), -0.38, 0.7 + r.range(-0.15, 0.2), r.range(0.1, 0.3)); g.glow(0, 2.2, 1.6, L, 16, 10, 2.2);
  },
  'pilgrim.door': (d, f) => { const c = dressOf(d); portal(d.g, f.hx, f.t, 0.8, c.pale, c.dark, c.metal, EMBER, d.style === 'crystal' ? 'point' : 'arch'); },
  'pilgrim.candles': (d) => { const { g, r } = d; g.use(Mat.Metal, [0.16, 0.12, 0.08]); g.rod(-0.55, 0.55, 0, 0.55, 0.55, 0, 0.03); for (const s of [-1, 1]) g.rod(s * 0.5, 0, 0, s * 0.5, 0.95, 0, 0.03); for (let i = 0; i < 9; i++) candle(d, (i - 4) * 0.13, 0.56 + (i % 2) * 0.06, 0, r.range(0.1, 0.4), 0.03); },
  'pilgrim.gateway': (d, f) => { const { g } = d, c = dressOf(d); arcade(g, -f.hx, f.hx, 0.1, 1, f.t - 2.4, f.t + 0.3, 0.9, 0.86, c.pale, c.pale, 0.4, d.style === 'crystal' ? 1.4 : 1); g.use(Mat.Lamp, EMBER, EMBER, 5); g.turned(0, f.t - 1.5, 0, [[0.05, 0], [0.24, 0.2], [0.24, 0.5], [0, 0.8]], 7); g.use(Mat.Metal, c.metal); g.rod(0, f.t - 0.7, 0, 0, f.t, 0, 0.02); g.glow(0, 3.6, 1, EMBER, 14, 11, 3.6); },
  'pilgrim.cloister': (d, f) => {
    const { g, r } = d, c = dressOf(d), n = f.p![0]!, B = (f.hx * 2) / n, u = f.t; arcade(g, -f.hx, f.hx, 0, n, 2.6, u - 0.4, 0.5, 0.82, c.pale, c.stone, 0.3, d.style === 'crystal' ? 1.35 : 1, 0, false);
    rail(g, -f.hx, u, 0.1, f.hx, u, 0.1, 1, WOOD, 1.2); for (let i = 0; i <= n; i++) { g.use(Mat.Plain, WOOD); const x = -f.hx + i * B; g.rod(x, u, 0, x, u + 4, 0, 0.13, undefined, 5); for (const s of [-1, 1]) if (Math.abs(x + s) < f.hx + 0.2) g.rod(x, u + 3, 0, x + s * 0.9, u + 4, 0, 0.07, undefined, 4); }
    for (let i = 0; i < n; i++) { const x = -f.hx + (i + 0.5) * B; if (r.chance(0.5)) d.flowers(x, u + 1, 0.2, B * 0.32, 0.28); if (i % 3 === 1) { g.use(Mat.Lamp, EMBER, EMBER, 4); g.turned(x, u - 1.35, -1.6, [[0.04, 0], [0.17, 0.15], [0.17, 0.4], [0, 0.55]], 6); g.glow(x, 2.9, -1.4, EMBER, 11, 10, 2.9); } }
    // Climbers up some of the posts.
    for (let i = 1; i < n; i++) if (r.chance(0.4)) { g.use(r.chance(0.5) ? Mat.Flower : Mat.Leaf, LEAF, r.pick(PEOPLES.veshi.cloth)); const x = -f.hx + i * B; g.egg(x, 1.9, 0.2, 0.42, 1.8, 0.34, 6, 4); g.egg(x + 0.4, 3.8, 0.25, 0.9, 0.42, 0.25, 6, 4); }
  },
  'pilgrim.oldtree': (d, f) => {
    // Four people could just about get their arms round it. Lanterns hang in it, and ribbons that somebody tied.
    const { g, r } = d, h = f.t; g.use(Mat.Plain, k_(WOOD, 0.9)); g.bend([[0, -0.4, 0], [0.2, 1.4, 0.1], [-0.1, 3, 0.2], [0.1, 4.2, 0]], 0.85, 0.5, 9); for (let i = 0; i < 5; i++) { const a = i * 1.257; g.bend([[Math.cos(a) * 1.5, -0.1, Math.sin(a) * 1.5], [Math.cos(a) * 0.7, 0.35, Math.sin(a) * 0.7], [0, 1.2, 0]], 0.14, 0.32, 5); }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898 + 0.2, l = r.range(3.4, 5.6), y = r.range(5, 7), c = Math.cos(a), s = Math.sin(a); g.use(Mat.Plain, WOOD); g.bend([[0, 3.4, 0], [c * l * 0.5, y - 0.9, s * l * 0.5], [c * l, y, s * l]], 0.3, 0.1, 5); g.use(Mat.Leaf, k_(LEAF, r.range(0.8, 1.4))); g.egg(c * l, y + 0.8, s * l, 2.5, 1.5, 2.5, 8, 5);
      g.use(Mat.Metal, WOOD); g.rod(c * l * 0.75, y - 0.4, s * l * 0.75, c * l * 0.75, y - 1.8, s * l * 0.75, 0.012); const L = PEOPLES[PEOPLE_IDS[i]!].light[0]!; g.use(Mat.Lamp, L, L, 5); g.turned(c * l * 0.75, y - 2.3, s * l * 0.75, [[0.05, 0], [0.18, 0.15], [0.18, 0.38], [0, 0.52]], 7);
      for (let j = 0; j < 3; j++) { const q = r.range(0.45, 0.95) * l, C = r.pick(PEOPLES[PEOPLE_IDS[(i + j) % 8]!].cloth); g.use(Mat.Cloth, C, C, 0.2); g.quad(c * q - 0.05, y - 0.7, s * q, c * q + 0.05, y - 0.7, s * q, c * q + 0.05, y - 1.9, s * q + 0.1, c * q - 0.05, y - 1.9, s * q + 0.1); }
    }
    g.use(Mat.Leaf, LEAF); g.egg(0, h - 1, 0, 3.6, 2, 3.6, 9, 5); g.glow(0, 4, 0, EMBER, 24, 14, 4);
  },
  'pilgrim.herbs': (d, f) => { const { g, r } = d, n = Math.floor(f.hx / 0.36), k = f.p![0]!; for (let i = 0; i < n; i++) { const x = -f.hx + (i + 0.5) * ((f.hx * 2) / n), s = r.range(0.32, 0.56), z = r.range(-0.4, 0.4) * f.hz; if (k === 0) { g.use(Mat.Flower, k_(LEAF, 1.4), r.pick([[0.4, 0.2, 0.75], [0.55, 0.3, 0.8]] as Rgb[])); g.egg(x, s, z, s, s * 1.5, s, 6, 4); } else if (k === 1) { g.use(Mat.Leaf, [0.17, 0.24, 0.14]); g.egg(x, s * 0.7, z, s * 1.2, s, s * 1.1, 6, 4); } else { g.use(Mat.Flower, k_(LEAF, 1.2), r.pick([[0.9, 0.7, 0.1], [0.9, 0.35, 0.1], [0.9, 0.88, 0.8]] as Rgb[])); g.egg(x, s, z, s, s * 1.2, s, 6, 4); } } },
  'pilgrim.blossom': (d, f) => { const { g, r } = d, h = f.t * r.range(0.8, 1.15), c: Rgb = r.pick([[0.85, 0.5, 0.58], [0.85, 0.78, 0.72], [0.8, 0.38, 0.45]] as Rgb[]); g.use(Mat.Plain, WOOD); g.bend([[0, -0.1, 0], [0.15, h * 0.35, 0], [-0.05, h * 0.6, 0.1]], 0.14, 0.08, 6); for (let i = 0; i < 5; i++) { const a = i * 1.257 + r.next(), l = h * 0.27, y = h * r.range(0.62, 0.82); g.use(Mat.Plain, WOOD); g.rod(0, h * 0.42, 0, Math.cos(a) * l, y, Math.sin(a) * l, 0.06, 0.03, 4); g.use(Mat.Flower, k_(c, 0.45), c); g.egg(Math.cos(a) * l, y + 0.2, Math.sin(a) * l, h * 0.23, h * 0.15, h * 0.23, 8, 4); } g.use(Mat.Flower, k_(c, 0.45), c); g.egg(0, h * 0.9, 0, h * 0.24, h * 0.14, h * 0.24, 8, 4); },
  'pilgrim.lilies': (d, f) => { const { g, r } = d; for (let i = 0; i < 12; i++) { const x = r.range(-f.hx, f.hx) * 0.85, z = r.range(-f.hz, f.hz) * 0.85; g.use(Mat.Plain, k_([0.07, 0.16, 0.05], r.range(0.8, 1.5))); g.turned(x, 0.01, z, [[r.range(0.18, 0.34), 0], [0, 0.015]], 9); if (i % 3 === 0) { g.use(Mat.Plain, [0.8, 0.72, 0.66]); g.turned(x, 0.03, z, [[0.03, 0], [0.15, 0.12], [0.02, 0.04]], 7); } } },
  // ---- For the streets
  'pilgrim.shrine': (d) => {
    const { g, r } = d, c = dressOf(d), i = r.int(0, 7), P = PEOPLES[PEOPLE_IDS[i]!], L = P.light[0]!; d.box(0, 0, 0.5, 0.42, -0.2, 0.85, Skin.Stone, c.stone); d.box(0, 0, 0.6, 0.5, 0.85, 0.97, Skin.Stone, c.pale); d.box(0, -0.12, 0.42, 0.24, 0.97, 1.85, Skin.Stone, c.stone); d.box(0, 0, 0.62, 0.5, 1.85, 2.4, Skin.Wood, k_(P.cloth[0]!, 0.7), 4, 0.25);
    g.use(Mat.Lamp, L, L, 1.1); g.quad(-0.3, 1.72, 0.125, 0.3, 1.72, 0.125, 0.3, 1.02, 0.125, -0.3, 1.02, 0.125); for (let k = 0; k < 4; k++) candle(d, -0.3 + k * 0.2, 0.97, 0.3, r.range(0.06, 0.24), 0.03); heap(d, 0.38, 0.97, 0.28, 3, 0.12); d.flowers(0, 0.1, 0.55, 0.4, 0.22); g.glow(0, 1.5, 0.8, L, 7, 7, 1.5);
  },
  'pilgrim.poles': (d, f) => { const { g } = d; for (const s of [-1, 1]) { g.use(Mat.Plain, WOOD); g.rod(s * f.hx, -0.2, 0, s * f.hx, f.t, 0, 0.07, 0.04, 6); g.use(Mat.Metal, dressOf(d).metal); g.egg(s * f.hx, f.t + 0.08, 0, 0.09, 0.13, 0.09, 6, 4); } for (const [y, e] of [[f.t - 0.1, 0.5], [f.t - 0.9, 0.4], [f.t - 1.6, 0.35]] as const) line(d, -f.hx, y, 0, f.hx, y, 0, e); },
  'pilgrim.lantern': (d) => { const { g } = d, c = dressOf(d); d.box(0, 0, 0.3, 0.3, -0.2, 0.3, Skin.Stone, c.pale); d.box(0, 0, 0.16, 0.16, 0.3, 1.1, Skin.Stone, c.stone); d.box(0, 0, 0.32, 0.32, 1.1, 1.2, Skin.Stone, c.pale); g.use(Mat.Lamp, EMBER, EMBER, 3); g.turned(0, 1.2, 0, [[0.2, 0], [0.22, 0.2], [0.18, 0.4]], 6); d.box(0, 0, 0.42, 0.42, 1.58, 1.95, Skin.Stone, c.stone, 4, 0.15); g.glow(0, 1.4, 0, EMBER, 9, 9, 1.4); },
  'pilgrim.cairn': (d) => { const t = heap(d, 0, -0.05, 0, 8, 0.62), { g } = d; g.use(Mat.Plain, WOOD); g.rod(0, t - 0.1, 0, 0, t + 1.3, 0, 0.03, 0.02, 4); line(d, 0, t + 1.25, 0, 0.75, 0.2, 0.3, 0.08, 0.2); line(d, 0, t + 1.25, 0, -0.7, 0.2, 0.35, 0.08, 0.2); },
  'pilgrim.staffs': (d) => { const { g, r } = d; g.use(Mat.Plain, WOOD); for (const y of [0.3, 1]) g.rod(-0.9, y, 0, 0.9, y, 0, 0.04, undefined, 4); for (const s of [-1, 1]) g.rod(s * 0.9, -0.1, 0, s * 0.9, 1.2, 0, 0.05, undefined, 5); for (let i = 0; i < 8; i++) { const x = -0.75 + i * 0.21, h = r.range(1.5, 2); g.use(Mat.Plain, k_([0.3, 0.2, 0.1], r.range(0.6, 1.3))); g.rod(x, 0, 0.25, x + r.range(-0.05, 0.05), h, -0.12, 0.025, 0.02, 4); if (i % 2) { const c = r.pick(PEOPLES[PEOPLE_IDS[i]!].cloth); g.use(Mat.Cloth, c, c, 0.2); g.quad(x - 0.06, h - 0.15, -0.05, x + 0.06, h - 0.15, -0.05, x + 0.05, h - 0.6, 0.05, x - 0.05, h - 0.6, 0.05); } } },
});
