import type { Rgb } from '../../core/math';
import { Skin } from '../../universe/cityvol';
import { GROW, LEAF } from '../../universe/civic/granary';
import { dressOf } from '../civic/dress';
import { portal, profile, ribs, round, strap } from '../civic/parts';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { fits } from './index';

const WOOD: Rgb = [0.16, 0.09, 0.045], SOIL: Rgb = [0.05, 0.035, 0.022];
const FRUIT: readonly Rgb[] = [[0.75, 0.06, 0.03], [0.85, 0.4, 0.03], [0.8, 0.65, 0.05], [0.4, 0.05, 0.3], [0.65, 0.75, 0.2]];
const k_ = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** One plant of a sort: 0 cabbages, 1 vines with fruit, 2 corn, 3 a bush in flower, 4 caps that shine. */
export function plant(d: Draw, sort: number, x: number, y: number, z: number, s: number) {
  const { g, r } = d, leaf = k_(LEAF, r.range(0.7, 1.5));
  if (sort === 0) { g.use(Mat.Plain, k_([0.16, 0.3, 0.09], r.range(0.7, 1.2))); g.turned(x, y, z, [[0.05, 0], [0.34 * s, 0.16 * s], [0.42 * s, 0.34 * s], [0.18 * s, 0.3 * s], [0.12 * s, 0.4 * s], [0, 0.44 * s]], 7); }
  else if (sort === 1) { g.use(Mat.Leaf, leaf); g.egg(x, y + 0.75 * s, z, 0.4 * s, 0.85 * s, 0.32 * s, 6, 4); g.use(Mat.Plain, FRUIT[Math.floor(x * 7 + 99) % 2]!); for (let i = 0; i < 5; i++) { const a = i * 2.4 + x; g.bulb(x + Math.cos(a) * 0.36 * s, y + (0.35 + i * 0.22) * s, z + Math.sin(a) * 0.32 * s, 0.085); } }
  else if (sort === 2) { for (let i = 0; i < 3; i++) { const a = i * 2.1 + x, px = x + Math.cos(a) * 0.22, pz = z + Math.sin(a) * 0.22, h = (1.5 + 0.4 * r.next()) * s; g.use(Mat.Plain, k_([0.14, 0.24, 0.05], r.range(0.8, 1.3))); g.rod(px, y, pz, px, y + h, pz, 0.025, 0.012, 3); for (let j = 0; j < 4; j++) { const b = a + j * 2.2, h0 = y + h * (0.25 + j * 0.17), l = 0.42 * s; const p = g.v(px, h0, pz, 0, 1, 0.2), q = g.v(px + Math.cos(b) * l * 0.6 - Math.sin(b) * 0.05, h0 + 0.24, pz + Math.sin(b) * l * 0.6 + Math.cos(b) * 0.05, 0, 1, 0), t = g.v(px + Math.cos(b) * l, h0 + 0.06, pz + Math.sin(b) * l, 0, 1, 0); g.tri(p, q, t); } g.use(Mat.Plain, [0.7, 0.45, 0.08]); g.egg(px + 0.05, y + h * 0.6, pz, 0.06, 0.16, 0.06, 5, 3); } }
  else if (sort === 3) { g.use(Mat.Flower, leaf, FRUIT[Math.floor(Math.abs(x) * 3) % 5]!); g.egg(x, y + 0.45 * s, z, 0.5 * s, 0.5 * s, 0.4 * s, 7, 4); }
  else { const c: Rgb = r.pick([[0.25, 0.9, 0.7], [0.45, 0.6, 1], [0.8, 0.5, 1]] as Rgb[]); for (let i = 0; i < 3; i++) { const a = i * 2.1 + x, px = x + Math.cos(a) * 0.24 * s, pz = z + Math.sin(a) * 0.24 * s, h = (0.35 + 0.35 * r.next()) * s; g.use(Mat.Plain, [0.5, 0.46, 0.4]); g.rod(px, y, pz, px, y + h, pz, 0.045, 0.03, 4); g.use(Mat.Lamp, c, c, 0.9); g.turned(px, y + h - 0.04, pz, [[0.03, 0.02], [0.24 * s, 0], [0.2 * s, 0.1 * s], [0, 0.17 * s]], 7); } }
}
function fruitTree(d: Draw, h: number) {
  const { g, r } = d, c = r.pick(FRUIT);
  g.use(Mat.Plain, WOOD); g.bend([[0, 0, 0], [0.06, h * 0.3, 0.03], [0, h * 0.62, 0]], 0.11, 0.07, 6); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.rod(0, h * 0.45, 0, Math.cos(a) * h * 0.2, h * 0.7, Math.sin(a) * h * 0.2, 0.05, 0.03, 4); }
  g.use(Mat.Leaf, k_(LEAF, r.range(0.8, 1.2))); g.egg(0, h * 0.8, 0, h * 0.36, h * 0.28, h * 0.36, 8, 5); g.egg(h * 0.18, h * 0.68, h * 0.08, h * 0.24, h * 0.2, h * 0.24, 7, 4); g.egg(-h * 0.17, h * 0.7, -h * 0.1, h * 0.22, h * 0.19, h * 0.24, 7, 4);
  g.use(Mat.Plain, c); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = h * (0.24 + 0.12 * ((i * 7) % 5) / 5); g.bulb(Math.cos(a) * q, h * (0.6 + 0.3 * ((i * 3) % 8) / 8), Math.sin(a) * q, 0.095); }
}
fits({
  'granary.vault': (d, f) => {
    const { g } = d, c = dressOf(d).metal, kind = f.p![0]!, hl = f.hx, P = profile(kind, f.hz, (kind === 1 ? 7.4 : kind === 3 ? 6.4 : f.t) - 0.9).map(([z, y]) => [z, y + 0.9] as const), n = Math.max(4, Math.round((hl * 2) / 1.05));
    // Main ribs, thin bars between them, rails along; the glass is hung on them by civic-live.
    for (let i = 0; i <= n; i++) { const x = -hl + (2 * hl * i) / n, big = i % 4 === 0 || i === n; g.use(Mat.Metal, big ? c : k_(c, 1.25)); if (big) g.bend(P.map(([z, y]) => [x, y, z] as const), 0.085, undefined, 4); else strap(g, P.map(([z, y]) => [x, y, z] as const), 0.028); }
    g.use(Mat.Metal, c); for (const j of [2, Math.floor(P.length / 2) - 1, Math.ceil(P.length / 2), P.length - 3]) { const [z, y] = P[j]!; g.rod(-hl, y, z, hl, y, z, 0.05, undefined, 3); }
    for (const s of [-1, 1]) {
      const x = s * hl;
      for (let i = 1; i < 8; i++) { const z = -f.hz + (f.hz * 2 * i) / 8, at = P.findIndex((q) => q[0] >= z), a = P[Math.max(0, at - 1)]!, b = P[Math.max(1, at)]!, y = a[1] + ((b[1] - a[1]) * (z - a[0])) / Math.max(1e-3, b[0] - a[0]); if (Math.abs(z) < 1.7) { if (y > 3.1) g.rod(x, 3.1, z, x, y, z, 0.04, undefined, 3); } else g.rod(x, 0.9, z, x, y, z, 0.04, undefined, 3); }
      g.rod(x, 3.1, -f.hz * 0.93, x, 3.1, f.hz * 0.93, 0.07, undefined, 4); g.use(Mat.Lamp, GROW, GROW, 4); g.rod(x + s * 0.12, 3.24, -1.5, x + s * 0.12, 3.24, 1.5, 0.05, undefined, 3); g.use(Mat.Metal, c); g.glow(x + s * 0.8, 2.8, 0, GROW, 9, 9, 2.8);
    }
    // Pipes for the rain, along under the ridge.
    g.use(Mat.Metal, [0.3, 0.32, 0.33]); for (const z of [-f.hz * 0.64, f.hz * 0.64]) g.rod(-hl + 1, 4.2, z, hl - 1, 4.2, z, 0.05, undefined, 4);
    g.glow(0, 3.5, 0, [0.45, 1, 0.5], 16, 15, 3.5);
  },
  'granary.bed': (d, f) => {
    const { r } = d, [sort] = f.p as [number], step = sort === 0 ? 0.95 : sort === 2 ? 0.9 : 1.25, n = Math.floor((f.hx * 2) / step);
    for (let i = 0; i < n; i++) { const x = -f.hx + (i + 0.5) * step; for (const z of sort === 0 || sort === 4 ? [-0.45, 0.45] : [r.range(-0.2, 0.2)]) plant(d, sort, x, f.t - (sort === 2 || sort === 1 ? 0.3 : 0.08), z * f.hz, r.range(0.85, 1.15)); }
    if (sort === 1) { d.metal(); for (const y of [1, 1.7]) d.g.rod(-f.hx, f.t + y, 0, f.hx, f.t + y, 0, 0.015, undefined, 3); }
  },
  'granary.gate': (d, f) => {
    const { g } = d, c = dressOf(d);
    portal(g, 2.6, 6.6, 1.5, c.pale, c.dark, c.metal, c.glow, d.style === 'crystal' ? 'point' : d.style === 'clean' || d.style === 'patched' ? 'square' : 'arch');
    // Sheaves carved either side, and a wreath over.
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { g.use(Mat.Metal, c.metal); const x = s * (4.5 + (i - 3) * 0.16), t = (i - 3) * 0.2; g.bend([[x, 1, 0.25], [x + t * 0.3, 3.4, 0.35], [x + t * 1.6, 5.2, 0.45]], 0.05, 0.03, 4); g.egg(x + t * 1.75, 5.5, 0.47, 0.1, 0.34, 0.1, 6, 4); }
    g.use(Mat.Metal, c.metal); round(20, (a, b) => g.egg(a * 0.62, 7.75 + b * 0.62, 0.45, 0.14, 0.14, 0.1, 5, 3)); void f;
  },
  'granary.fall': (d, f) => {
    // A sheet of water down the face of the terrace, from the lip of the basin above.
    const { g } = d, h = f.t < 0 ? 0 : f.t, c = dressOf(d); if (h <= 0) return;
    g.use(Mat.Jet, [0.8, 0.9, 0.95]); for (const z of [0.12, 0.3]) for (let i = 0; i < 4; i++) { const x0 = -f.hx + (i * f.hx) / 2, x1 = x0 + f.hx / 2, a = g.v(x0, 0.45, z - 0.1, 0, 0.3, 1, i * 0.37, 1), b = g.v(x1, 0.45, z - 0.1, 0, 0.3, 1, i * 0.37 + 0.35, 1), e = g.v(x1, -h + 0.4, z + 0.35, 0, 0.3, 1, i * 0.37 + 0.35, 0), q = g.v(x0, -h + 0.4, z + 0.35, 0, 0.3, 1, i * 0.37, 0); g.tri(a, b, e); g.tri(a, e, q); }
    d.box(0, 0.35, f.hx + 0.5, 0.5, 0.3, 0.5, Skin.Stone, c.pale);
  },
  'granary.ribs': (d, f) => { const { g } = d, c = dressOf(d).metal; g.use(Mat.Metal, c); ribs(g, f.hx, f.t, f.p![0]!, f.hx > 14 ? 20 : 12, 0.16, 4, 0.2); for (let i = 0; i < (f.hx > 14 ? 20 : 12); i++) { const a = (i / (f.hx > 14 ? 20 : 12)) * 6.2832, x = Math.cos(a) * (f.hx + 0.2), z = Math.sin(a) * (f.hx + 0.2); g.rod(x, 0.4, z, x, f.t, z, 0.18, undefined, 5); } g.glow(0, 4, f.hx + 2, GROW, 24, 16, 4); },
  'granary.urn': (d) => { d.box(0, 0, 0.5, 0.5, 0, 0.35, Skin.Stone, dressOf(d).pale); d.g.use(Mat.Plain, dressOf(d).stone); d.g.turned(0, 0.35, 0, [[0.2, 0], [0.14, 0.12], [0.5, 0.5], [0.58, 0.72], [0.45, 0.7]], 9); plant(d, d.r.pick([1, 3, 3]), 0, 0.95, 0, 0.9); },
  'granary.tree': (d) => { d.box(0, 0, 0.75, 0.75, 0, 0.6, Skin.Wood, WOOD, 8, 1.1); d.g.use(Mat.Plain, SOIL); fruitTree(d, d.r.range(3, 4.2)); },
  'granary.shrub': (d) => { for (let i = 0; i < 3; i++) plant(d, 3, d.r.range(-0.8, 0.8), 0, d.r.range(-0.8, 0.8), d.r.range(0.8, 1.6)); },
  'granary.door': (d, f) => {
    // A plug of steel thirteen metres across, with the wheel that draws its bolts.
    const { g } = d, c = dressOf(d), R = f.hx, y = R + 0.25, steel: Rgb = k_(c.metal, 0.62), disc = (r: number, z: number, n = 40) => { const m = g.v(0, y, z, 0, 0, 1); let p = -1; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, v = g.v(Math.cos(a) * r, y + Math.sin(a) * r, z, 0, 0, 1); if (p >= 0) g.tri(m, p, v); p = v; } };
    const hoop = (r0: number, z0: number, r1: number, z1: number, n = 40) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); g.quad(ca * r0, y + sa * r0, z0, cb * r0, y + sb * r0, z0, cb * r1, y + sb * r1, z1, ca * r1, y + sa * r1, z1); } };
    g.use(Mat.Plain, c.stone); hoop(R + 1.7, 0.1, R + 1.5, 1.5); hoop(R + 1.5, 1.5, R + 0.7, 1.5); hoop(R + 0.7, 1.5, R + 0.4, 0.2);
    g.use(Mat.Lamp, GROW, GROW, 5); hoop(R + 0.34, 0.3, R + 0.1, 0.3);
    g.use(Mat.Metal, steel); hoop(R, 0.2, R, 0.95); hoop(R, 0.95, R - 0.9, 1.2); g.use(Mat.Metal, k_(steel, 0.75)); hoop(R - 0.9, 1.2, R - 1.1, 0.8); disc(R - 1.1, 0.8);
    g.use(Mat.Metal, k_(steel, 1.25)); round(24, (a, b) => g.egg(a * (R - 0.45), y + b * (R - 0.45), 1.12, 0.17, 0.17, 0.14, 6, 3));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + 0.26, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca; for (const e of [-0.42, 0.42]) g.rod(ca * 1.3 + px * e, y + sa * 1.3 + py * e, 1.05, ca * (R - 0.9) + px * e, y + sa * (R - 0.9) + py * e, 1.05, 0.2, undefined, 6); g.use(Mat.Metal, c.metal); g.rod(ca * (R - 2.4), y + sa * (R - 2.4), 1.15, ca * (R - 1.2), y + sa * (R - 1.2), 1.15, 0.42, undefined, 8); g.use(Mat.Metal, k_(steel, 1.25)); }
    g.use(Mat.Metal, k_(steel, 1.1)); hoop(1.9, 0.8, 1.7, 1.55); disc(1.7, 1.55, 24);
    // The wheel.
    g.use(Mat.Metal, c.metal); const N = 24; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832; g.rod(Math.cos(a) * 2.7, y + Math.sin(a) * 2.7, 2.2, Math.cos(b) * 2.7, y + Math.sin(b) * 2.7, 2.2, 0.14, undefined, 6); } round(8, (a, b) => g.rod(0, y, 2.1, a * 3.2, y + b * 3.2, 2.2, 0.09, undefined, 5)); g.rod(0, y, 1.4, 0, y, 2.4, 0.5, 0.35, 10);
    // Seeds, cut in a ring of small lit windows.
    round(12, (a, b, i) => { const q = 2.95 + (i % 2) * 0.5; g.use(Mat.Lamp, i % 2 ? c.glow : GROW, GROW, 2.4); g.egg(a * q * 1.0, y + b * q, 0.84, 0.17, 0.26, 0.05, 6, 4); });
    g.glow(0, 4, 4, GROW, 30, 20, 4);
    // Hinges as thick as a person.
    g.use(Mat.Metal, steel); for (const e of [-3.1, 3.1]) { g.rod(-R - 1.9, y + e - 0.9, 1.7, -R - 1.9, y + e + 0.9, 1.7, 0.55, undefined, 10); g.rod(-R - 1.9, y + e, 1.7, -R + 1.4, y + e * 0.9, 1.1, 0.34, undefined, 6); }
  },
  'granary.jar': (d, f) => {
    const { g } = d, sort = f.p![0]! % 5, h = f.t; g.glow(0, 1.6, 0, GROW, 9, 8, 2.3);
    g.use(Mat.Metal, dressOf(d).metal); round(8, (a, b) => g.rod(a * f.hx, 0, b * f.hx, a * f.hx, h, b * f.hx, 0.035, undefined, 3)); for (const y of [h * 0.33, h * 0.66]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; g.rod(Math.cos(a) * f.hx, y, Math.sin(a) * f.hx, Math.cos(b) * f.hx, y, Math.sin(b) * f.hx, 0.03, undefined, 3); }
    for (let i = 0; i < 5; i++) plant(d, sort, Math.cos(i * 2.4) * 0.28, i * h * 0.19, Math.sin(i * 2.4) * 0.28, 0.8);
    g.use(Mat.Lamp, GROW, GROW, 5); g.turned(0, h - 0.1, 0, [[f.hx * 0.8, 0], [f.hx * 0.8, 0.06]], 8); g.turned(0, 0.02, 0, [[f.hx * 0.95, 0], [f.hx * 0.95, 0.06]], 8);
  },
  // ---- For the streets
  'granary.crops': (d, f) => { const { r, box } = d, c = dressOf(d), sort = r.int(0, 3); box(0, 0, f.hx, f.hz, -0.2, 0.55, d.style === 'clean' || d.style === 'crystal' ? Skin.Stone : Skin.Wood, d.style === 'clean' ? c.pale : d.style === 'crystal' ? c.stone : WOOD, 4, 1.02); box(0, 0, f.hx * 0.94, f.hz * 0.86, 0.5, 0.57, Skin.Solid, SOIL); for (let i = 0; i < 5; i++) plant(d, sort, -f.hx * 0.8 + i * f.hx * 0.4, 0.5, r.range(-0.1, 0.1), r.range(0.8, 1)); d.g.use(Mat.Lamp, GROW, GROW, 3); d.g.rod(-f.hx, 0.1, f.hz + 0.03, f.hx, 0.1, f.hz + 0.03, 0.03, undefined, 3); },
  'granary.trellis': (d, f) => {
    const { g, r } = d, c = r.pick(FRUIT); d.box(0, 0, f.hx, 0.32, -0.2, 0.45, Skin.Wood, WOOD); g.use(Mat.Plain, WOOD); for (const s of [-1, 0, 1]) g.rod(s * f.hx * 0.92, 0.3, 0, s * f.hx * 0.92, 2.4, 0, 0.05, undefined, 4); for (const y of [0.9, 1.6, 2.3]) g.rod(-f.hx, y, 0, f.hx, y, 0, 0.025, undefined, 3);
    g.use(Mat.Leaf, LEAF); for (let i = 0; i < 6; i++) g.egg(r.range(-0.85, 0.85) * f.hx, r.range(0.8, 2.2), 0, 0.6, 0.45, 0.22, 6, 4); g.use(Mat.Plain, c); for (let i = 0; i < 14; i++) g.bulb(r.range(-0.9, 0.9) * f.hx, r.range(0.7, 2.3), r.range(-0.25, 0.25), 0.09);
  },
  'granary.stand': (d, f) => {
    // Somebody's surplus, on an honour table under a cloth.
    const { g, r, box } = d, c = r.pick(d.look.cloth); box(0, 0, f.hx, 0.5, 0.7, 0.78, Skin.Wood, WOOD); g.use(Mat.Plain, WOOD); for (const x of [-1, 1]) for (const z of [-1, 1]) g.rod(x * f.hx * 0.95, 0, z * 0.55, x * f.hx * 0.95, z > 0 ? 2.1 : 2.45, z * 0.62, 0.035, undefined, 4);
    g.use(Mat.Cloth, c, [0.72, 0.67, 0.55], 0.35); g.quad(-f.hx - 0.15, 2.5, -0.75, f.hx + 0.15, 2.5, -0.75, f.hx + 0.15, 2.1, 0.85, -f.hx - 0.15, 2.1, 0.85);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * f.hx * 0.46, q = FRUIT[(i + r.int(0, 4)) % 5]!; box(x, 0.05, 0.25, 0.32, 0.78, 0.94, Skin.Wood, WOOD); g.use(Mat.Plain, q); for (let j = 0; j < 9; j++) g.bulb(x - 0.16 + (j % 3) * 0.16, 1.0 + (j === 4 ? 0.09 : 0), -0.13 + Math.floor(j / 3) * 0.17, 0.1); }
  },
  'granary.tower': (d, f) => { const { g } = d, c = dressOf(d); d.box(0, 0, 0.42, 0.42, -0.2, 0.3, Skin.Stone, c.stone, 8); g.use(Mat.Metal, c.metal); g.rod(0, 0.2, 0, 0, f.t, 0, 0.09, undefined, 6); for (let i = 0; i < 4; i++) { const y = 0.55 + i * 0.62; g.use(Mat.Metal, c.metal); g.turned(0, y, 0, [[0.14, 0], [0.46, 0.12], [0.46, 0.22], [0.4, 0.2]], 8); for (let j = 0; j < 4; j++) { const a = j * 1.57 + i * 0.8; plant(d, 0, Math.cos(a) * 0.27, y + 0.12, Math.sin(a) * 0.27, 0.45); } } g.use(Mat.Lamp, GROW, GROW, 6); g.egg(0, f.t + 0.05, 0, 0.14, 0.16, 0.14, 6, 4); g.glow(0, f.t, 0, GROW, 7, 8, f.t); },
  'granary.tub': (d) => { d.box(0, 0, 0.55, 0.55, -0.2, 0.6, Skin.Wood, WOOD, 8, 1.12); fruitTree(d, d.r.range(2.4, 3)); },
});
