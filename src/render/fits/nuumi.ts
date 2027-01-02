import { hex, mixRgb, type Rgb } from '../../core/math';
import { PEOPLES } from '../../universe/peoples';
import { Skin } from '../../universe/cityvol';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { arch, dim, lamp, leaf, plain, plate, wares } from './kit';
import { fits } from './index';

/** Nuumi streets: everything grown, everything low, and every light one you can look straight at. */
const { light, cloth: CLOTH } = PEOPLES.nuumi, STALK: Rgb = [0.36, 0.33, 0.46], DARK: Rgb = [0.05, 0.045, 0.08], STONE: Rgb = [0.12, 0.115, 0.16], SKIN = ['#3d3a80', '#1f5868', '#5c3478', '#4a4690'].map(hex), GOODS = ['#c8b8e8', '#58e0c8', '#8a6aff', '#e0a8ff', '#3a6a7a'].map(hex);
const glowing = (d: Draw) => d.r.pick(light);
/** One mushroom: stalk, lit gills, cap. Returns nothing; stands at x, z. `n` sides. */
function shroom(d: Draw, x: number, y: number, z: number, h: number, R: number, r: number, c: Rgb, n = 9, k = 1.5, lean = 0) {
  const { g } = d, X = x + lean * h, tall = d.r.range(0.42, 0.95);
  plain(d, STALK); if (h < 0.7) g.rod(x, y - 0.05, z, X, y + h, z, r * 1.3, r, 3); else g.bend([[x, y - 0.1, z], [x + lean * h * 0.3, y + h * 0.45, z], [X, y + h + 0.05, z]], r * 1.5, r * 0.8, 6);
  lamp(d, c, k); g.turned(X, y + h, z, [[r, 0], [R * 0.98, R * 0.16]], n);
  plain(d, mixRgb(d.r.pick(SKIN), c, 0.14)); g.turned(X, y + h + R * 0.16, z, n < 7 ? [[R, 0], [R * 0.7, R * 0.45 * tall], [0, R * tall]] : [[R * 0.98, 0], [R, R * 0.06], [R * 0.84, R * 0.42 * tall], [R * 0.5, R * 0.8 * tall], [0, R * tall]], n);
  if (R > 0.5) { lamp(d, mixRgb(c, [1, 1, 1], 0.3), k * 0.8); for (let i = 0; i < 5; i++) { const a = i * 2.4, q = R * (0.35 + 0.12 * i); g.bulb(X + Math.cos(a) * q, y + h + R * 0.16 + R * tall * (1 - (q / R) ** 1.8) * 0.97, z + Math.sin(a) * q, R * 0.06); } }
}
/** Bell of dark glass with something alive in it. */
function bell(d: Draw, x: number, y: number, z: number, s: number, c: Rgb) { const { g } = d; lamp(d, c, 3.4); g.turned(x, y - s * 1.5, z, [[s * 0.2, 0], [s * 0.62, s * 0.4], [s * 0.5, s * 1.1], [0, s * 1.3]], 6); plain(d, DARK); g.turned(x, y - s * 0.42, z, [[s * 0.78, 0], [s * 0.4, s * 0.3], [0, s * 0.42]], 6); }
/** Half a cap growing out of the wall behind, lit under. */
function eave(d: Draw, x: number, y: number, z: number, w: number, deep: number, c: Rgb) { const { g } = d; lamp(d, c, 1.1); g.turned(x, y, z, [[0.1, 0], [w, 0.2]], 12, 1, deep / w); plain(d, d.r.pick(SKIN)); g.turned(x, y + 0.2, z, [[w, 0], [w * 1.01, 0.06], [w * 0.72, 0.32], [0, 0.5]], 12, 1, deep / w); }

fits({
  'nuumi-lamp'(d, f) {
    const { g } = d, h = f.t, c = light[(f.s >>> 3) % 3]!, wide = h > 8; plain(d, STALK); g.turned(0, -0.2, 0, [[0.3, 0], [0.16, 0.5], [0.1, 1.2]], 7);
    for (const s of wide ? [1, -0.7] : [1]) { plain(d, STALK); const q = h * (s > 0 ? 1 : 0.62); g.bend([[0, 0.8, 0], [0, q * 0.6, -0.12 * s], [0, q * 0.9, 0.15 * s], [0, q * 0.96, 0.7 * s], [0, q * 0.9, 1.1 * s]], 0.1, 0.045, 5); lamp(d, c, 5); g.turned(0, q * 0.9 - 0.62, 1.12 * s, [[0.1, 0], [0.3, 0.2], [0.26, 0.5]], 8); plain(d, SKIN[0]!); g.turned(0, q * 0.9 - 0.2, 1.12 * s, [[0.5, -0.1], [0.42, 0.12], [0, 0.32]], 9); }
    for (let i = 0; i < 3; i++) shroom(d, Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3, d.r.range(0.15, 0.4), 0.13, 0.03, c, 5, 2);
  },
  'nuumi-door'(d) {
    const { g, r } = d, c = glowing(d), w = 0.62, h = 2.05;
    d.box(0, -0.1, w + 0.34, 0.34, -0.2, 0.1, Skin.Solid, STONE); plain(d, dim(STALK, 0.8)); arch(g, 0, 0, 0.17, w + 0.24, h + 0.26, 8); plain(d, mixRgb(DARK, r.pick(CLOTH), 0.55)); arch(g, 0, 0.1, 0.22, w, h, 8);
    lamp(d, c, 1.5); plate(g, 0, 1.52, 0.24, 0.24, 10); plain(d, DARK); g.rod(0, 1.28, 0.25, 0, 1.76, 0.25, 0.018, 0.018, 3); g.rod(-0.24, 1.52, 0.25, 0.24, 1.52, 0.25, 0.018, 0.018, 3); d.metal(d.brass); g.bulb(0.42, 1.02, 0.27, 0.05);
    eave(d, 0, h + 0.36, 0, 1.15, 0.95, c); bell(d, -w - 0.42, 2.15, 0.42, 0.17, c); g.glow(0, 2, 0.9, c, 11, 8);
    for (const s of [-1, 1]) if (r.chance(0.7)) for (let i = 0; i < 3; i++) shroom(d, s * (w + 0.45 + i * 0.13), 0, 0.3 + (i % 2) * 0.16, r.range(0.2, 0.7), r.range(0.1, 0.2), 0.035, c, 6, 2);
  },
  'nuumi-shop'(d, _f, S) {
    const { g, r } = d, c = glowing(d), w = 1.3, room = mixRgb(c, [1, 0.8, 0.9], 0.3);
    d.box(0, 0.12, w, 0.5, -0.2, 0.92, Skin.Stem, STALK); d.box(0, 0.22, w + 0.08, 0.55, 0.92, 1, Skin.Solid, STONE); lamp(d, room, 0.62); g.quad(-w, 2.3, 0.16, w, 2.3, 0.16, w, 1, 0.16, -w, 1, 0.16);
    plain(d, DARK); for (const y of [1.4, 1.8]) { g.quad(-w, y, 0.32, w, y, 0.32, w, y - 0.04, 0.32, -w, y - 0.04, 0.32); wares(d, 0, y + 0.1, 0.24, w * 0.9, 0.02, 7, GOODS, 0.09); } for (const s of [-1, 0, 1]) g.rod(s * w, 0.95, 0.2, s * w, 2.4, 0.2, 0.05, 0.05, 4);
    wares(d, 0, 1.1, 0.42, w * 0.85, 0.2, 6, GOODS, 0.12); lamp(d, c, 3); g.bulb(-w * 0.6, 1.14, 0.5, 0.09); g.bulb(w * 0.7, 1.14, 0.45, 0.08);
    eave(d, 0, 2.38, 0, w + 0.45, 1.35, c); g.glow(0, 2, 1.1, room, 15, 10);
    // Its name hangs out sideways, for people coming along the lane.
    if (r.chance(0.55)) { const k = r.pick(S.shops); g.use(Mat.Neon, DARK, mixRgb(c, [1, 1, 1], 0.25), 3.6); for (const t of [0, Math.PI]) g.sign(0, 3.42, 0.86 + (t ? -0.02 : 0.02), 1.15, 0.145, k.cell, t); }
    else for (let i = 0; i < 3; i++) bell(d, -w * 0.8 + i * w * 0.8, 2.36, 1.05, 0.12, r.pick(light));
  },
  'nuumi-stall'(d) {
    const { g, r } = d, c = glowing(d), w = 1.55, h = 2.15; plain(d, STALK); g.bend([[0.1, 0, -0.75], [0, 1.2, -0.85], [0, h, -0.3], [0, h + 0.2, 0]], 0.17, 0.09, 6);
    lamp(d, c, 1.25); g.turned(0, h, 0, [[0.1, 0], [1.95, 0.22]], 14, 1, 0.78); plain(d, r.pick(SKIN)); g.turned(0, h + 0.22, 0, [[1.95, 0], [1.98, 0.08], [1.6, 0.42], [0.9, 0.75], [0, 0.88]], 14, 1, 0.78);
    d.box(0, 0.35, w, 0.45, 0, 0.8, Skin.Stem, dim(STALK, r.range(0.5, 0.9))); d.box(0, 0.35, w + 0.06, 0.5, 0.8, 0.86, Skin.Solid, STONE); const k = r.int(0, 2);
    if (k === 0) for (let i = 0; i < 7; i++) { const x = ((i + 0.5) / 7 - 0.5) * 2.8, e = r.pick(light); lamp(d, e, 2.2); g.turned(x, 0.88, 0.35 + (i % 2) * 0.25, [[0.1, 0], [0.12, 0.2], [0.05, 0.3]], 6); plain(d, DARK); g.turned(x, 1.18, 0.35 + (i % 2) * 0.25, [[0.07, 0], [0, 0.07]], 5); }
    else if (k === 1) for (let i = 0; i < 9; i++) shroom(d, ((i + 0.5) / 9 - 0.5) * 2.8, 0.86, 0.35 + ((i * 7) % 3) * 0.17 - 0.12, r.range(0.12, 0.3), r.range(0.1, 0.17), 0.03, r.pick(light), 6, 1.3);
    else { wares(d, 0, 0.96, 0.4, 1.4, 0.3, 16, GOODS, 0.12); lamp(d, c, 3); g.bulb(-1.2, 1.05, 0.4, 0.1); g.bulb(1.2, 1.05, 0.4, 0.1); }
    for (const s of [-1, 1]) bell(d, s * 1.45, h + 0.12, 0.75, 0.14, r.pick(light)); g.glow(0, 1.9, 0.8, c, 16, 10);
  },
  'nuumi-counter'(d) {
    // Broth, mostly.
    const { g, r } = d, c = glowing(d), w = 1.6; d.box(0, 0.15, w, 0.5, 0, 1, Skin.Stem, STALK); d.box(0, 0.25, w + 0.1, 0.66, 1, 1.07, Skin.Solid, STONE);
    for (const x of [-0.95, 0, 0.95]) { plain(d, DARK); g.turned(x, 1.07, -0.05, [[0.16, 0], [0.27, 0.12], [0.25, 0.32]], 8); lamp(d, x ? c : light[1]!, 1.6); g.turned(x, 1.36, -0.05, [[0.24, 0], [0, 0.02]], 8); g.use(Mat.Jet, [0.7, 0.7, 0.8]); g.turned(x, 1.45, -0.05, [[0.1, 0], [0.2, 0.5], [0.06, 1.1]], 5); }
    plain(d, STALK); for (const s of [-1, 1]) g.bend([[s * w, 0, -0.4], [s * w * 1.05, 1.5, -0.5], [s * w * 0.8, 2.7, -0.1]], 0.09, 0.06, 5); lamp(d, c, 0.9); g.turned(0, 2.6, 0, [[0.4, 0], [2.1, 0.18]], 14, 1, 0.66); plain(d, r.pick(SKIN)); g.turned(0, 2.78, 0, [[2.1, 0], [2.12, 0.08], [1.4, 0.36], [0, 0.5]], 14, 1, 0.66);
    for (const x of [-1.1, -0.35, 0.4, 1.15]) shroom(d, x, 0, 1.25, 0.5, 0.24, 0.07, c, 7, 0.5); for (let i = 0; i < 4; i++) { plain(d, r.pick(GOODS)); g.turned(-1.2 + i * 0.8, 1.07, 0.6, [[0.05, 0], [0.12, 0.09]], 6); } g.glow(0, 2.2, 0.7, c, 18, 10);
  },
  'nuumi-seat'(d) {
    const { g, r } = d, c = glowing(d); plain(d, STALK); for (const s of [-0.5, 0.5]) g.turned(s, -0.05, 0, [[0.2, 0], [0.13, 0.2], [0.24, 0.42]], 7); plain(d, r.pick(SKIN)); g.turned(0, 0.38, 0, [[0.7, 0], [0.98, 0.05], [0.92, 0.12], [0, 0.17]], 12, 1, 0.42);
    lamp(d, c, 1.1); g.turned(0, 0.34, 0, [[0.6, 0], [0.96, 0.05]], 12, 1, 0.42); if (r.chance(0.6)) for (let i = 0; i < 3; i++) shroom(d, 1.05 + i * 0.12, 0, -0.1 + (i % 2) * 0.2, r.range(0.25, 0.8), r.range(0.12, 0.2), 0.035, c, 6, 2);
  },
  'nuumi-bed'(d, f) {
    const { g, r } = d, w = Math.min(f.hx, 2.4), c = glowing(d); d.box(0, 0, w, 0.42, -0.2, 0.42, Skin.Bark, [0.1, 0.085, 0.11]); leaf(d, [0.05, 0.075, 0.07]); for (let i = 0; i < w * 1.4; i++) g.egg(r.range(-0.85, 0.85) * w, 0.45, r.range(-0.2, 0.2), 0.4, 0.17, 0.3, 6, 3);
    const n = Math.round(w * 4.5); for (let i = 0; i < n; i++) shroom(d, ((i + 0.5) / n - 0.5) * 1.8 * w, 0.42, r.range(-0.24, 0.24), r.range(0.15, 0.75), r.range(0.09, 0.24), 0.032, i % 4 ? c : r.pick(light), 6, 2);
  },
  'nuumi-tuft'(d) { const { r, g } = d, c = glowing(d), n = r.int(4, 8); leaf(d, [0.045, 0.07, 0.065]); g.egg(0, 0.04, 0, 0.7, 0.14, 0.6, 6, 2); for (let i = 0; i < n; i++) { const a = i * 2.4, q = 0.16 * i ** 0.75; shroom(d, Math.cos(a) * q, 0, Math.sin(a) * q, r.range(0.2, 0.95) * (1 - i * 0.07), r.range(0.1, 0.28), 0.035, c, 6, 2.1); } },
  'nuumi-jar'(d) { const { g } = d, c = glowing(d); plain(d, STONE); g.turned(0, -0.1, 0, [[0.34, 0], [0.3, 0.25]], 8); lamp(d, c, 1.7); g.turned(0, 0.15, 0, [[0.24, 0], [0.31, 0.25], [0.27, 0.6]], 9); plain(d, DARK); g.turned(0, 0.74, 0, [[0.36, 0], [0.3, 0.12], [0, 0.26]], 9); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; g.rod(Math.cos(a) * 0.3, 0.14, Math.sin(a) * 0.3, Math.cos(a) * 0.31, 0.78, Math.sin(a) * 0.31, 0.025, 0.025, 3); } g.glow(0, 0.7, 0.2, c, 6, 6); },
  'nuumi-shroom'(d) {
    const { r, g } = d, c = glowing(d), h = r.range(2.9, 4.6), R = r.range(1.1, 1.75), l = r.range(-0.05, 0.05); shroom(d, 0, 0, 0, h, R, 0.13, c, 12, 1.5, l); if (r.chance(0.7)) shroom(d, 0.4, 0, 0.25, h * r.range(0.35, 0.55), R * 0.5, 0.07, c, 7, 1.8, 0.06);
    for (let i = 0; i < 4; i++) shroom(d, Math.cos(i * 1.7) * 0.42, 0, Math.sin(i * 1.7) * 0.42, r.range(0.15, 0.5), r.range(0.1, 0.18), 0.03, c, 5, 2); g.glow(l * h, h - 0.3, 0, c, 13, 10);
  },
  'nuumi-shrine'(d) {
    // A stone with a hollow, and in the hollow the one light everybody agrees on.
    const { g } = d; d.box(0, 0, 0.62, 0.42, -0.2, 0.3, Skin.Solid, STONE); plain(d, dim(STONE, 1.3)); g.egg(0, 0.95, 0, 0.55, 0.78, 0.36, 9, 6); plain(d, DARK); g.egg(0, 1.05, 0.2, 0.3, 0.38, 0.22, 8, 5); lamp(d, [0.95, 0.85, 1], 4.5); g.egg(0, 1.02, 0.4, 0.09, 0.13, 0.07, 6, 4); plain(d, d.r.pick(GOODS)); for (const s of [-0.35, 0, 0.35]) g.turned(s, 0.3, 0.32, [[0.05, 0], [0.1, 0.08]], 6);
    leaf(d, [0.05, 0.08, 0.07]); g.egg(0, 1.68, -0.05, 0.42, 0.12, 0.3, 7, 3); g.glow(0, 1.1, 0.8, [0.8, 0.7, 1], 9, 7);
  },
  'nuumi-string'(d, f) {
    const { g, r } = d, w = f.hx, h = f.t, n = Math.max(3, Math.round(w * 0.95)), at: [number, number, number][] = []; plain(d, dim(STALK, 0.6)); g.sag(-w, h, 0, w, h, 0, Math.min(1.1, w * 0.1), 0.022, n, (x, y, z) => at.push([x, y, z]));
    at.forEach(([x, y, z], i) => { const c = light[(i + (f.s & 3)) % 3]!, l = r.range(0.1, 0.7); plain(d, DARK); g.rod(x, y, z, x, y - l, z, 0.012, 0.012, 3); bell(d, x, y - l + 0.05, z, r.range(0.15, 0.27), c); }); g.glow(0, h - 1, 0, glowing(d), 20, 13);
  },
  'nuumi-post'(d) { const { r } = d, c = glowing(d); shroom(d, 0, 0, 0, 4.9, 1.5, 0.3, c, 12, 1.4); for (let i = 0; i < 5; i++) shroom(d, Math.cos(i * 1.26) * 0.6, 0, Math.sin(i * 1.26) * 0.6, r.range(0.4, 1.5), r.range(0.2, 0.4), 0.06, c, 7, 1.8); },
  'nuumi-arch'(d, f) { const { g } = d, c = glowing(d), w = f.hx; plain(d, STALK); g.bend(Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI; return [-Math.cos(t) * w, 4.4 + Math.sin(t) * 2.3, 0] as const; }), 0.17, 0.17, 6); for (let i = 0; i < 9; i++) { const t = ((i + 1) / 10) * Math.PI; bell(d, -Math.cos(t) * w, 4.35 + Math.sin(t) * 2.3 - (i % 3) * 0.2, 0, 0.2, light[i % 3]!); } shroom(d, 0, 6.6, 0, 0.5, 1.6, 0.2, c, 12, 1.4); g.glow(0, 4.6, 0, c, 20, 12); },
  'nuumi-gatepost'(d, f) {
    const { g, r } = d, h = f.t, c = light[0]!; plain(d, STALK); g.turned(0, -0.2, 0, [[0.62, 0], [0.5, 0.9], [0.36, h * 0.5], [0.33, h]], 10); d.box(0, 0, 0.62, 0.62, -0.2, 0.35, Skin.Solid, STONE, 8);
    for (let i = 0; i < 5; i++) { const a = i * 1.9, y = 2.7 + i * 1.05, R = 0.95 - i * 0.08; lamp(d, light[i % 3]!, 1.5); g.turned(Math.cos(a) * 0.35, y, Math.sin(a) * 0.35, [[0.12, 0], [R, 0.14]], 9); plain(d, SKIN[i % 4]!); g.turned(Math.cos(a) * 0.35, y + 0.14, Math.sin(a) * 0.35, [[R, 0], [R * 0.8, 0.16], [0, 0.26]], 9); }
    shroom(d, 0, h - 0.2, 0, 0.5, 2.5, 0.33, c, 16, 1.4); g.glow(0.6, 5, 0, c, 20, 13); for (let i = 0; i < 4; i++) shroom(d, 0.1, 0, (i - 1.5) * 0.42, r.range(0.3, 0.9), 0.2, 0.05, light[1]!, 6, 2);
  },
  'nuumi-gate'(d, f) {
    // Two stalks that bent toward one another over the road, one cap for both, and a curtain of small lights.
    const { g, r } = d, w = f.hx, h = f.t, top = h + 2.1, P = (t: number) => [-Math.cos(t * Math.PI) * w, h - 0.4 + Math.sin(t * Math.PI) * 2.3, 0] as const; plain(d, STALK); for (const z of [-0.28, 0.28]) g.bend(Array.from({ length: 13 }, (_, i) => { const [x, y] = P(i / 12); return [x, y, z * Math.cos(i * 1.4)] as const; }), 0.22, 0.22, 6);
    const n = Math.round(w * 2.4); for (let i = 0; i < n; i++) { const [x, y] = P((i + 0.5) / n), l = 0.5 + 1.5 * Math.abs(Math.sin(i * 1.3)) * r.range(0.6, 1), c = light[i % 3]!; plain(d, DARK); g.rod(x, y, 0, x, Math.max(6.3, y - l), 0, 0.012, 0.012, 3); lamp(d, c, 4); g.bulb(x, Math.max(6.25, y - l), 0, 0.12); }
    const R = Math.min(4.6, w * 0.5); lamp(d, light[0]!, 1.1); g.turned(0, top - 0.3, 0, [[0.3, 0], [R, 0.7]], 20, 1, 0.55); d.box(0, 0, R, R * 0.55, top + 0.4, top + 0.55, Skin.Cap, SKIN[0]!, 20, 0.98); d.box(0, 0, R * 0.98, R * 0.54, top + 0.55, top + 1.5, Skin.Cap, SKIN[0]!, 20, 0.72); d.box(0, 0, R * 0.7, R * 0.385, top + 1.5, top + 2.2, Skin.Cap, SKIN[0]!, 20, 0.1); g.glow(0, h - 0.6, 0, light[0]!, 40, 20);
  },
});
