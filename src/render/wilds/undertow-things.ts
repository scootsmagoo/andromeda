import * as THREE from 'three';
import { globe } from '../ball';
import { TAU, clamp, lerp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { ThingKind } from '../../game/wilds/undertow/course';
import { buildHull } from '../hulls';
import { makeLit } from '../lit';
import { Floating, K, Kit, hullMaterial, hullUniforms, livery, type Prof } from '../stationkit';
import type { World } from '../world';

/** What the river has swallowed. Every one of these stood somewhere once. Metres, y up, the middle of it at nothing. */
type P3 = [number, number, number];
const BRICK: Rgb = [0.30, 0.10, 0.06], CREAM: Rgb = [0.62, 0.55, 0.42], SLATE: Rgb = [0.07, 0.08, 0.10], TIMBER: Rgb = [0.20, 0.11, 0.05], EARTH: Rgb = [0.10, 0.065, 0.04], GRASS: Rgb = [0.07, 0.15, 0.045], STONE: Rgb = [0.24, 0.23, 0.22], BRASS: Rgb = [0.55, 0.36, 0.10], IRON: Rgb = [0.10, 0.10, 0.11], RUST: Rgb = [0.28, 0.10, 0.035], WHITE: Rgb = [0.72, 0.70, 0.66], RED: Rgb = [0.55, 0.05, 0.035];
const WARM: Rgb = [1, 0.62, 0.26], LAMP: Rgb = [1, 0.8, 0.5];

/** A lump of something, a ball knocked out of shape. `flat`: cut off level at the top at y 0, as ground torn out of a field is. */
function lump(k: Kit, g: Rng, r: number, h: number, n: number, rough: number, flat?: { col: Rgb; edge?: number }) {
  const ph = Array.from({ length: 9 }, () => g.range(0, TAU)), bump = (a: number, b: number) => 1 + rough * (0.34 * Math.sin(a * 2 + ph[0]!) * Math.cos(b * 2 + ph[1]!) + 0.26 * Math.sin(a * 3 - b * 4 + ph[2]!) + 0.2 * Math.sin(a * 5 + b * 3 + ph[3]!) * Math.cos(b * 5 + ph[4]!) + 0.13 * Math.sin(a * 9 + ph[5]! - b * 7) + 0.09 * Math.sin(a * 14 + ph[6]! + b * 11));
  const m = Math.max(5, n >> 1), P = (i: number, j: number): P3 => { const a = (i / n) * TAU, b = flat ? -(j / m) * (Math.PI / 2) : Math.PI / 2 - (j / m) * Math.PI, q = r * bump(a, b), c = Math.cos(b); return [Math.cos(a) * c * q, Math.sin(b) * h * (flat ? bump(a, b) * (0.75 + 0.25 * Math.sin(a * 6 + b * 9 + ph[7]!)) : bump(a, b)), Math.sin(a) * c * q]; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); k.tri(a, b, c); if (j < m - 1) k.tri(a, c, d); else k.tri(a, c, d); }
  if (flat) { k.mat(flat.col, K.leaf); for (let i = 0; i < n; i++) k.tri([0, 0.6, 0], P(i + 1, 0), P(i, 0)); }
}
/** Light in a window, four corners by where it is on a wall. */
const pane = (k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number, col: Rgb, on: number) => k.at(x, y, z, () => { k.glow(col, on); k.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]); k.mat(WHITE, K.paint); }, ry);
function house(k: Kit, g: Rng, x: number, z: number, w: number, d: number, h: number, ry: number, wall: Rgb, shop = false) {
  k.at(x, 0, z, () => {
    k.mat(wall, K.leaf); k.box(0, 0, 0, w, h, d); k.mat(SLATE, K.leaf); const e = 1.4, t = w * 0.42;
    k.quad([-w / 2 - e, h - 0.5, d / 2 + e], [w / 2 + e, h - 0.5, d / 2 + e], [w / 2 + e, h + t, 0], [-w / 2 - e, h + t, 0]); k.quad([w / 2 + e, h - 0.5, -d / 2 - e], [-w / 2 - e, h - 0.5, -d / 2 - e], [-w / 2 - e, h + t, 0], [w / 2 + e, h + t, 0]);
    k.mat(wall, K.leaf); k.tri([-w / 2, h, -d / 2], [-w / 2, h, d / 2], [-w / 2, h + t - 1, 0]); k.tri([w / 2, h, d / 2], [w / 2, h, -d / 2], [w / 2, h + t - 1, 0]); k.mat(BRICK, K.leaf); k.box(w * 0.28, h, d * 0.1, 3, t + 6, 3);
    const nf = Math.max(1, Math.round(h / 9)), nw = Math.max(2, Math.round(w / 7.5)); for (const s of [1, -1]) for (let f = 0; f < nf; f++) for (let i = 0; i < nw; i++) { const lit = g.chance(0.62), X = lerp(-w / 2, w / 2, (i + 0.5) / nw), Y = 2.6 + f * (h - 2) / nf; if (shop && !f && s > 0) continue; k.mat(WHITE, K.paint); k.box(X * s, Y - 0.6, (d / 2) * s, 4.4, 0.6, 1); pane(k, X * s, Y, (d / 2 + 0.12) * s, 3.4, 4.6, s > 0 ? 0 : Math.PI, g.chance(0.8) ? WARM : [0.6, 0.8, 1], lit ? g.range(2.2, 5) : 0.05); }
    if (shop) { pane(k, 0, 1.4, d / 2 + 0.15, w * 0.8, 5.4, 0, [1, 0.75, 0.42], 5); k.mat(g.pick([RED, [0.04, 0.2, 0.14], [0.05, 0.08, 0.3]]), K.leaf); k.quad([-w * 0.46, 7.4, d / 2 + 5], [w * 0.46, 7.4, d / 2 + 5], [w * 0.46, 9.6, d / 2], [-w * 0.46, 9.6, d / 2]); }
    else { k.mat(TIMBER, K.leaf); k.box(-w * 0.26, 0, d / 2 + 0.2, 4, 7, 0.6); }
  }, ry);
}
const tree = (k: Kit, g: Rng, x: number, z: number, s: number, leaf: Rgb) => k.at(x, 0, z, () => { k.mat(TIMBER, K.leaf); k.rod([0, -1, 0], [g.range(-1, 1), s * 0.55, g.range(-1, 1)], s * 0.05, 6, s * 0.03); for (let i = 0; i < 4; i++) { const a = g.range(0, TAU), r = s * g.range(0.12, 0.26); k.mat([leaf[0] * g.range(0.8, 1.2), leaf[1] * g.range(0.8, 1.2), leaf[2] * g.range(0.8, 1.2)], K.leaf); k.ball(Math.cos(a) * s * 0.17, s * g.range(0.55, 0.85), Math.sin(a) * s * 0.17, r * 1.15, 9); } });
const lampPost = (k: Kit, x: number, z: number, h: number) => { k.mat(IRON, K.metal); k.rod([x, 0, z], [x, h, z], 0.35, 5); k.glow(LAMP, 14); k.ball(x, h + 0.8, z, 1.3, 8); k.mat(IRON, K.metal); };

const MAKE: Record<Exclude<ThingKind, 'sea' | 'hulk' | 'traveller'> | 'hand' | 'dobbin' | 'arm' | 'grab' | 'pin', (k: Kit, g: Rng) => void> = {
  rock: (k, g) => { k.mat([0.13, 0.12, 0.125], K.leaf); lump(k, g, 1, 0.82, 16, 0.62); },
  beam: (k, g) => { k.mat(RUST, K.metal); k.truss([-1.3, -0.1, 0], [1.2, 0.15, 0.1], 0.3, 0.05); k.mat(IRON, K.hull); k.at(0.5, 0.1, 0.1, () => k.box(0, 0, 0, 0.8, 0.03, 0.66), 0.3, 0.2, 0.4); k.at(-0.7, -0.2, 0, () => k.box(0, 0, 0, 0.6, 0.03, 0.9), 0.8, -0.4, 0.2); k.glow([1, 0.25, 0.08], 6); k.ball(1.2, 0.3, 0.1, 0.04, 6); void g; },
  crate: (k, g) => { for (let i = 0; i < 4; i++) k.at(g.range(-0.5, 0.5), g.range(-0.5, 0.3), g.range(-0.4, 0.4), () => { k.mat(g.pick([[0.34, 0.09, 0.03], [0.04, 0.17, 0.22], [0.38, 0.27, 0.04], [0.09, 0.22, 0.08]] as Rgb[]), K.box); k.box(0, 0, 0, 0.42, 0.42, 1.05, 0.01); }, g.range(0, 3), g.range(-0.5, 0.5), g.range(-0.5, 0.5)); },
  lighthouse: (k, g) => {
    k.mat(STONE, K.leaf); lump(k, g, 88, 74, 26, 0.45, { col: GRASS }); for (let i = 0; i < 9; i++) { const a = g.range(0, TAU), r = g.range(55, 80); k.mat(STONE, K.leaf); k.at(Math.cos(a) * r, -3, Math.sin(a) * r, () => lump(k, g, g.range(5, 13), g.range(5, 10), 9, 0.6)); }
    const p: Prof[] = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([15 - 6.5 * t ** 0.8, 118 * t, K.leaf, i % 2 ? RED : WHITE]); } k.mat(WHITE, K.leaf); k.lathe(p, 20); k.mat(IRON, K.metal); k.lathe([[8.6, 118], [13.5, 119], [13.5, 121], [7.5, 121]], 20); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.rod([Math.cos(a) * 13, 121, Math.sin(a) * 13], [Math.cos(a) * 13, 125.5, Math.sin(a) * 13], 0.25, 4); }
    k.glow([1, 0.88, 0.6], 30); k.lathe([[0.1, 122], [5.6, 122], [5.6, 133], [0.1, 133]], 12); k.mat(RED, K.metal); k.lathe([[8.4, 133], [8.8, 134.5], [0.2, 145]], 16); k.rod([0, 144, 0], [0, 152, 0], 0.4, 4); for (let i = 0; i < 4; i++) pane(k, 0, 18 + i * 24, 14.4 - i * 1.7, 3, 5, 0, WARM, 5);
    house(k, g, 36, 12, 34, 22, 15, 0.4, WHITE); k.mat(TIMBER, K.leaf); for (let i = 0; i < 12; i++) { const a = 2 + i * 0.16; k.box(Math.cos(a) * 62, 0, Math.sin(a) * 62, 1, 5, 1); } tree(k, g, -38, 30, 26, [0.09, 0.2, 0.07]); lampPost(k, 14, 32, 13);
  },
  street: (k, g) => {
    // Half of one: the other half is wherever it was taken from.
    k.mat(EARTH, K.leaf); k.in(new THREE.Matrix4().makeScale(1, 1, 0.42), () => lump(k, g, 200, 52, 30, 0.35, { col: [0.1, 0.1, 0.105] })); k.mat([0.055, 0.055, 0.06], K.leaf); k.box(0, 0.2, 0, 340, 0.8, 34); k.mat(CREAM, K.leaf); for (let i = -8; i <= 8; i++) k.box(i * 19, 1.02, 0, 9, 0.1, 0.8);
    for (const s of [1, -1]) { k.mat(STONE, K.leaf); k.box(0, 0.4, 24 * s, 330, 1.4, 13); let x = -152; while (x < 138) { const w = g.range(22, 32); if (g.chance(0.94)) house(k, g, x + w / 2, 43 * s, w - 0.6, 26, g.range(24, 40), s > 0 ? Math.PI : 0, g.pick([BRICK, CREAM, [0.35, 0.3, 0.25], [0.17, 0.22, 0.26], [0.4, 0.2, 0.12]] as Rgb[]), g.chance(0.5)); x += w; } for (let i = 0; i < 7; i++) lampPost(k, -135 + i * 45, 19 * s, 15); }
    // A tram that was half way along at the time.
    k.at(30, 1.5, 7, () => { k.mat([0.42, 0.06, 0.04], K.leaf); k.box(0, 1, 0, 40, 5, 9, 0.8); k.mat(CREAM, K.leaf); k.box(0, 9.4, 0, 40, 2, 9, 0.6); k.glow(WARM, 6); k.box(0, 6, 0, 38.6, 3.4, 8.4); k.mat(IRON, K.metal); for (let i = 0; i < 9; i++) k.box(-19 + i * 4.8, 6, 0, 0.7, 3.5, 9.1); k.rod([0, 11, 0], [-14, 20, 0], 0.3, 4); }); for (let i = 0; i < 5; i++) tree(k, g, -120 + i * 62, -18, 15, [0.1, 0.22, 0.07]);
    k.mat(STONE, K.metal); for (let i = 0; i < 6; i++) k.rod([g.range(-160, 160), -14, g.range(-40, 40)], [g.range(-170, 170), -48, g.range(-30, 30)], g.range(1, 3), 6);
  },
  clock: (k, g) => {
    // The top of a town hall. It still keeps time, though nobody knows whose.
    k.mat(STONE, K.leaf); k.at(0, -118, 0, () => lump(k, g, 44, 26, 16, 0.5)); k.mat([0.42, 0.34, 0.24], K.leaf); k.box(0, -118, 0, 62, 118, 62, 2); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.mat([0.5, 0.42, 0.3], K.leaf); k.box(x * 32, -118, z * 32, 9, 150, 9, 1); k.mat([0.08, 0.22, 0.18], K.metal); k.at(x * 32, 32, z * 32, () => k.lathe([[7, 0], [5, 4], [0.1, 24]], 8)); }
    for (let f = 0; f < 4; f++) k.at(0, 0, 0, () => { for (let i = 0; i < 3; i++) for (const j of [0, 1]) pane(k, -17 + i * 17, -100 + j * 34, 31.3, 8, 20, 0, WARM, 3.2); }, (f * Math.PI) / 2);
    k.mat([0.5, 0.42, 0.3], K.leaf); k.box(0, -4, 0, 72, 6, 72, 1); k.mat([0.42, 0.34, 0.24], K.leaf); k.box(0, 2, 0, 60, 60, 60, 2);
    for (let f = 0; f < 4; f++) k.at(0, 32, 0, () => k.at(0, 0, 30.4, () => { k.mat(BRASS, K.metal); k.lathe([[27, 0], [28, 2], [25, 2.4]], 32); k.glow([1, 0.9, 0.66], 3.4); k.lathe([[25, 1.2], [0.05, 1.2]], 32); k.mat([0.01, 0.01, 0.012], K.metal); for (let h = 0; h < 12; h++) { const a = (h / 12) * TAU; k.at(Math.cos(a) * 21, 1.3, Math.sin(a) * 21, () => k.box(0, 0, 0, h % 3 ? 4 : 6, 0.5, h % 3 ? 1.1 : 2), -a); } }, 0, Math.PI / 2), (f * Math.PI) / 2);
    k.mat([0.08, 0.22, 0.18], K.metal); k.lathe([[44, 62], [42, 64], [26, 84], [15, 98], [15, 112], [18, 113], [9, 126], [0.1, 162]], 4, { flat: true, a0: Math.PI / 4, a1: Math.PI / 4 + TAU }); k.mat(BRASS, K.metal); k.ball(0, 160, 0, 3, 10);
  },
  hand: (k) => { k.mat([0.012, 0.012, 0.014], K.metal); k.box(0, -0.16, 0, 0.09, 1, 0.03); k.box(0, 0.62, 0, 0.16, 0.1, 0.03); },
  orchard: (k, g) => {
    k.mat(EARTH, K.leaf); lump(k, g, 118, 62, 28, 0.4, { col: GRASS }); for (let i = 0; i < 34; i++) { const a = i * 2.39996, r = 100 * Math.sqrt((i + 0.6) / 34); if (r < 20) continue; tree(k, g, Math.cos(a) * r, Math.sin(a) * r, g.range(17, 27), i % 5 ? [0.72, 0.30, 0.40] : [0.72, 0.66, 0.62]); } for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 35 + 8 * i; k.mat(TIMBER, K.leaf); k.rod([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r, 8, Math.sin(a) * r], 0.3, 4); k.glow([1, 0.6, 0.2], 11); k.ball(Math.cos(a) * r, 9, Math.sin(a) * r, 1.6, 8); }
    house(k, g, 0, 0, 24, 18, 12, 0.7, CREAM); k.mat(TIMBER, K.leaf); for (let i = 0; i < 14; i++) k.rod([g.range(-60, 60), -20, g.range(-60, 60)], [g.range(-80, 80), -80, g.range(-80, 80)], 1.2, 5, 0.2);
  },
  carriage: (k, g) => {
    for (let c = 0; c < 3; c++) k.at((c - 1) * 78, -Math.abs(c - 1) * 7 + 4, (c - 1) * (c - 1) * 9, () => { k.mat([0.025, 0.09, 0.055], K.leaf); k.box(0, 0, 0, 72, 9, 17, 1.2); k.glow(WARM, 5.2); k.box(0, 9, 0, 69, 6, 16); k.mat([0.025, 0.09, 0.055], K.leaf); for (let i = 0; i < 11; i++) k.box(-34 + i * 6.8, 9, 0, 2, 6.1, 17); k.mat(CREAM, K.leaf); k.box(0, 15, 0, 72, 1.6, 17.6, 0.5); k.mat(SLATE, K.metal); k.lathe([[8.7, 0], [8.7, 0.01]], 4); k.box(0, 16.6, 0, 71, 2.6, 13, 1.2); k.mat(IRON, K.metal); for (const x of [-26, -18, 18, 26]) for (const z of [-7, 7]) k.at(x, -1, z, () => k.lathe([[0.1, -0.8], [4, -0.8], [4, 0.8], [0.1, 0.8]], 14), 0, Math.PI / 2); }, (c - 1) * -0.2, 0, (c - 1) * -0.12);
    // And some of what it was running on.
    k.mat(TIMBER, K.leaf); for (let i = 0; i < 30; i++) { const t = i / 29 - 0.5, x = t * 270, y = -14 - 60 * t * t; k.at(x, y, 40 * t * t, () => k.box(0, 0, 0, 3.4, 1.6, 28), -t * 0.4, 0, -t * 0.4); } k.mat(IRON, K.metal); for (const z of [-9, 9]) for (let i = 0; i < 29; i++) { const p = (j: number): P3 => { const t = j / 29 - 0.5; return [t * 270, -12 - 60 * t * t, 40 * t * t + z]; }; k.bar(p(i), p(i + 1), 0.9, 1.4); } void g;
  },
  wheel: (k) => {
    // Flown through, so there is a good deal of nothing in it. Axis along z, one metre across: scaled up.
    k.mat(BRASS, K.metal); const N = 40, ring = (r: number, z: number, w: number) => { for (let i = 0; i < N; i++) { const p = (j: number): P3 => [Math.cos((j / N) * TAU) * r, Math.sin((j / N) * TAU) * r, z]; k.bar(p(i), p(i + 1), w); } }; ring(1, -0.09, 0.07); ring(1, 0.09, 0.07); ring(1.2, 0, 0.035);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(i % 2 ? TIMBER : RUST, K.leaf); k.at(c * 1.14, s * 1.14, 0, () => k.box(0, -0.015, 0, 0.32, 0.03, 0.3), 0, 0, a); if (i % 2) { k.glow([1, 0.7, 0.25], 16); k.ball(c * 0.955, s * 0.955, 0, 0.022, 6); } } k.mat(IRON, K.metal); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.truss([Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0], [Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0.25], 0.09, 0.014); }
  },
  dobbin: (k, g) => {
    // A dredger: broad, slow, and looks worried. Nose along -z, a hundred and eighty metres of it.
    const Y: Rgb = [0.52, 0.30, 0.03], D: Rgb = [0.05, 0.055, 0.06]; k.mat(Y, K.hull); k.loft([[-86, 0.62, -6], [-62, 0.95, 0], [40, 1, 0], [84, 0.82, 4]].map(([z, w, y]) => [[-40 * w!, y! - 18 * w!, z!], [40 * w!, y! - 18 * w!, z!], [46 * w!, y! + 4, z!], [34 * w!, y! + 22 * w!, z!], [-34 * w!, y! + 22 * w!, z!], [-46 * w!, y! + 4, z!]] as P3[]), { caps: true });
    k.mat(D, K.metal); k.box(0, -24, 0, 66, 8, 140, 2); for (const s of [-1, 1]) { k.box(s * 44, -16, 6, 18, 30, 120, 4); k.mat([0.5, 0.42, 0.05], K.hazard); k.box(s * 53.5, -4, 6, 1.5, 7, 116); k.mat(D, K.metal); for (let i = 0; i < 6; i++) k.at(s * 54, -12, -44 + i * 20, () => k.lathe([[0.1, -2], [7.5, -2], [7.5, 2], [0.1, 2]], 16), 0, 0, Math.PI / 2); }
    // The wheelhouse, with nobody in it, and never anybody needed.
    k.mat(CREAM, K.hull); k.box(0, 20, 26, 44, 24, 36, 3); k.mat(D, K.metal); k.box(0, 44, 26, 50, 3, 42, 1); k.glow(WARM, 4); for (let i = 0; i < 5; i++) k.box(-16 + i * 8, 32, 7.6, 6, 7, 1); k.mat(RED, K.metal); for (const x of [-12, 12]) { k.rod([x, 40, 54], [x, 82, 60], 5.5, 12, 4.5); } k.mat(D, K.metal); k.rod([0, 46, 26], [0, 74, 26], 0.8, 5); k.glow([1, 0.3, 0.05], 22); k.ball(0, 75, 26, 2, 8);
    // Two lamps where a face would be, with lids.
    for (const s of [-1, 1]) { k.mat(D, K.metal); k.at(s * 17, 12, -84, () => k.lathe([[13, 0], [15, 3], [15, 9], [12, 11]], 20), 0, -Math.PI / 2); k.glow([1, 0.93, 0.74], 9); k.at(s * 17, 12, -91, () => k.ball(0, 0, 0, 11, 14)); k.mat([0.01, 0.01, 0.01], K.metal); k.ball(s * 16, 11, -99.5, 3.6, 8); k.mat(Y, K.hull); k.at(s * 17, 21.5, -92, () => k.box(0, 0, 0, 30, 5, 20, 2), 0, 0, s * -0.22); } k.mat(D, K.metal); for (let i = 0; i < 9; i++) k.box(-20 + i * 5, -16, -88, 3, 9, 5);
    // The ladder of buckets it has been doing it all with.
    k.mat(RUST, K.metal); k.truss([0, 20, -20], [0, 62, -78], 12, 1.6); for (let i = 0; i < 7; i++) k.at(0, 28 + i * 6.6, -26 - i * 8.6, () => { k.mat(i % 2 ? D : [0.2, 0.2, 0.21], K.metal); k.box(0, 0, 0, 17, 7, 6, 1.4); }, 0, 0.6); void g;
  },
  // One metre of arm along -z, and a hand on the end of it.
  arm: (k) => { k.mat([0.52, 0.30, 0.03], K.hull); k.box(0, -0.045, -0.5, 0.09, 0.09, 1, 0.01); k.mat([0.05, 0.055, 0.06], K.metal); k.ball(0, 0, 0, 0.075, 8); k.ball(0, 0, -1, 0.065, 8); k.rod([0.055, 0.03, -0.1], [0.055, 0.02, -0.75], 0.016, 6); },
  grab: (k) => { k.mat([0.05, 0.055, 0.06], K.metal); k.ball(0, 0, 0, 7, 10); for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { k.mat([0.52, 0.30, 0.03], K.hull); k.bar([5, 0, -4], [22, 0, -16], 5); k.bar([22, 0, -16], [21, 0, -36], 4.4); k.mat([0.2, 0.2, 0.21], K.metal); k.bar([21, 0, -36], [11, 0, -46], 3.4, 6); }, 0, 0, (i / 4) * TAU + 0.4); },
  // What holds the dam together: an old lock gate's paddle, glowing with the strain. Base at nothing, up is out.
  pin: (k) => { k.mat(IRON, K.metal); k.lathe([[70, -40], [62, 6], [44, 14], [0.1, 14]], 12, { flat: true }); k.mat(BRASS, K.metal); k.lathe([[30, 14], [26, 60], [40, 66], [40, 74], [26, 80], [22, 120], [34, 128], [30, 142], [0.1, 150]], 12); k.glow([1, 0.35, 0.06], 14); k.lathe([[31, 86], [33, 90], [33, 108], [31, 112]], 16); k.lathe([[30, 26], [31.5, 30], [31, 46], [28, 50]], 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.mat(RUST, K.metal); k.bar([Math.cos(a) * 62, 4, Math.sin(a) * 62], [Math.cos(a) * 27, 58, Math.sin(a) * 27], 6); } },
  house: (k, g) => {
    // The lock-keeper's. It was never meant to go anywhere, and has turned out to be good at it.
    k.mat(TIMBER, K.leaf); k.loft([[-44, 0.2], [-34, 0.85], [0, 1], [34, 0.85], [44, 0.2]].map(([x, w]) => [[x!, 0, 20 * w!], [x!, 0, -20 * w!], [x!, -9, -15 * w!], [x!, -12, 0], [x!, -9, 15 * w!]] as P3[]), { caps: true }); k.mat([0.24, 0.15, 0.08], K.leaf); k.box(0, -0.2, 0, 72, 0.8, 34); house(k, g, -4, -1, 34, 22, 15, 0, CREAM); k.mat(TIMBER, K.leaf); k.box(17, 0.4, 9, 12, 1, 14); k.quad([12, 13, 17], [24, 11, 17], [24, 13, 4], [12, 15, 4]); k.rod([23, 0, 16], [23, 12, 16], 0.5, 5);
    k.glow([1, 0.72, 0.32], 26); k.ball(29, 15, 0, 2, 10); k.mat(IRON, K.metal); k.rod([29, 0, 0], [29, 13, 0], 0.5, 5); for (let i = 0; i < 9; i++) { k.mat(BRICK, K.leaf); k.box(-20 + i * 4, 0.6, 13.5, 3, 1.8, 2); k.mat(i % 2 ? [0.8, 0.1, 0.12] : [0.85, 0.55, 0.08], K.leaf); k.ball(-20 + i * 4, 3.2, 13.5, 1.5, 7); } k.mat(WHITE, K.leaf); for (const s of [1, -1]) for (let i = 0; i < 12; i++) k.rod([-34 + i * 6, 0, 17 * s], [-34 + i * 6, 4.4, 17 * s], 0.3, 4); for (const s of [1, -1]) k.bar([-34, 4.4, 17 * s], [32, 4.4, 17 * s], 0.6);
    // The balance beam off the old gate, for a tiller.
    k.mat(BRICK, K.leaf); k.bar([-36, 5, 0], [-66, 11, 0], 2.6); k.mat(WHITE, K.leaf); k.bar([-60, 9.8, 0], [-66.5, 11.1, 0], 2.8); k.mat([0.05, 0.2, 0.25], K.leaf); k.box(6, 0.6, -13, 7, 3, 4); 
  },
};

interface Lot { mesh: THREE.InstancedMesh; n: number; cap: number }
export type Model = Exclude<ThingKind, 'sea'> | 'hand' | 'courier' | 'shuttle' | 'dobbin' | 'arm' | 'grab' | 'pin';
const CAP: Record<Model, number> = { rock: 170, beam: 110, crate: 110, lighthouse: 2, street: 2, clock: 2, orchard: 2, carriage: 3, hulk: 3, traveller: 6, wheel: 2, house: 1, hand: 16, courier: 6, shuttle: 6, dobbin: 1, arm: 4, grab: 2, pin: 6 };
/** All of them, as many of each as are wanted this frame. Lit by the water: `light` says from where and what colour. */
export class Things {
  readonly lit = makeLit(); private group: Floating; private origin = new THREE.Vector3(); private lots = new Map<Model, Lot>(); private mat: THREE.MeshStandardMaterial; private hu: ReturnType<typeof hullUniforms>; private bin: { dispose(): void }[] = []; private work: Generator<void, void>; ready = false;
  private beams: THREE.InstancedMesh; private nb = 0; private sun = new THREE.Vector3(0, 0, -1); private m = new THREE.Matrix4();
  constructor(private world: World) {
    this.group = new Floating(world, this.origin); this.hu = hullUniforms(world.tex.detail, livery(null), null); this.mat = hullMaterial(this.lit, this.hu, 'ship'); this.mat.side = THREE.DoubleSide; this.bin.push(this.mat); this.lit.uPR.value = 1; this.lit.uStarAmb.value.setRGB(0.4, 0.5, 0.6); this.lit.uSunE.value.setRGB(1, 1, 1);
    const cone = new THREE.CylinderGeometry(1, 0.045, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying float vK; varying vec3 vN, vV; void main() { vK = -position.z; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(position.xy, 0.0); vV = p.xyz; gl_Position = projectionMatrix * p;\n#include <logdepthbuf_vertex>\n}', fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying float vK; varying vec3 vN, vV; void main() {\n#include <logdepthbuf_fragment>\n float e = abs(dot(normalize(vN + 1e-5), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * e * e * (1.0 - vK) * (1.0 - vK) * 0.9, 1.0); }' });
    this.beams = new THREE.InstancedMesh(cone, cm, 16); this.beams.frustumCulled = false; this.beams.renderOrder = 4; this.beams.count = 0; this.group.add(this.beams); this.bin.push(cone, cm, this.beams); world.scene.add(this.group); this.work = this.build();
  }
  private *build(): Generator<void, void> {
    const g = new Rng(0x5a110);
    for (const id of Object.keys(CAP) as Model[]) {
      let geo: THREE.BufferGeometry;
      if (id === 'hulk') geo = buildHull('freighter', 2, 1).geo.build(); else if (id === 'traveller') geo = buildHull('shuttle', 1, 0).geo.build(); else if (id === 'courier') geo = buildHull('courier', 0, 1).geo.build(); else if (id === 'shuttle') geo = buildHull('hauler', 3, 0).geo.build(); else { const k = new Kit(); MAKE[id](k, g); geo = k.build(); }
      const cap = CAP[id], inst = new Float32Array(cap * 4); for (let i = 0; i < cap; i++) { inst[i * 4] = 1; inst[i * 4 + 1] = 1; inst[i * 4 + 2] = id === 'rock' ? 0 : i * 0.13; } geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
      const mesh = new THREE.InstancedMesh(geo, this.mat, cap); mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(mesh); this.lots.set(id, { mesh, n: 0, cap }); this.bin.push(geo, mesh); yield;
    }
    this.ready = true;
  }
  /** A step of making them. True when they are all made. */
  step() { return !!this.work.next().done; }
  radius(id: Model) { const l = this.lots.get(id); if (!l) return 1; if (!l.mesh.geometry.boundingSphere) l.mesh.geometry.computeBoundingSphere(); return l.mesh.geometry.boundingSphere!.radius; }
  begin(origin: THREE.Vector3) { this.origin.copy(origin); this.nb = 0; for (const l of this.lots.values()) l.n = 0; }
  /** One more of something: system space. */
  put(id: Model, pos: THREE.Vector3, quat: THREE.Quaternion, size: number | THREE.Vector3 = 1) { const l = this.lots.get(id); if (!l || l.n >= l.cap) return; l.mesh.setMatrixAt(l.n++, this.m.compose(tmp.copy(pos).sub(this.origin), quat, typeof size === 'number' ? one.setScalar(size) : size)); }
  /** A beam of light, from `pos` along -z of `quat`. */
  beam(pos: THREE.Vector3, quat: THREE.Quaternion, long: number, wide: number) { if (this.nb < 16) this.beams.setMatrixAt(this.nb++, this.m.compose(tmp.copy(pos).sub(this.origin), quat, one.set(wide, wide, long))); }
  /** `from`: towards the light, system space. */
  light(from: THREE.Vector3, key: THREE.Color, all: THREE.Color) { this.sun.copy(from); this.lit.uSunE.value.copy(key); this.lit.uStarAmb.value.copy(all); }
  end(time: number) { for (const l of this.lots.values()) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; if (l.n) l.mesh.instanceMatrix.needsUpdate = true; } this.beams.count = this.nb; this.beams.visible = this.nb > 0; if (this.nb) this.beams.instanceMatrix.needsUpdate = true; this.hu.uTime!.value = time % 600; this.lit.uSunV.value.copy(this.sun).transformDirection(this.world.camera.matrixWorldInverse); }
  dispose() { this.world.scene.remove(this.group); for (const b of this.bin) b.dispose(); }
}
const tmp = new THREE.Vector3(), one = new THREE.Vector3();

/** A sea that fell in and kept its shape, and what lived in it. */
export class Sea {
  readonly group: Floating; readonly pos = new THREE.Vector3(); private u: Record<string, THREE.IUniform>; private bin: { dispose(): void }[] = []; private fish: THREE.Mesh;
  constructor(private world: World, readonly radius: number) {
    this.group = new Floating(world, this.pos); const u = this.u = { uT: { value: 0 }, uGlow: { value: new THREE.Color(0.1, 0.5, 0.8) }, uVol: { value: world.tex.volume }, uR: { value: radius }, uE: { value: new THREE.Vector3() }, uSky: { value: world.sky.cube.texture } };
    const lg = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', lf = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
    // The fish: a body turned along z, with fins, that swims by bending.
    const p: number[] = [], uv: number[] = [], ix: number[] = [], NZ = 54, NA = 20, wide = (t: number) => 0.21 * Math.sin(Math.PI * clamp(t, 0, 1) ** 0.62) * (1 - 0.35 * t) + 0.012, tall = (t: number) => wide(t) * (1.25 - 0.3 * t);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) { const t = j / NZ, a = (i / NA) * TAU; p.push(Math.cos(a) * wide(t), Math.sin(a) * tall(t), t); uv.push(i / NA, t); } for (let j = 0; j < NZ; j++) for (let i = 0; i < NA; i++) { const o = j * (NA + 1) + i; ix.push(o, o + 1, o + NA + 1, o + 1, o + NA + 2, o + NA + 1); }
    const fin = (q: P3[]) => { const at = p.length / 3; for (const [x, y, z] of q) { p.push(x, y, z); uv.push(9, z); } for (let i = 1; i + 1 < q.length; i++) ix.push(at, at + i, at + i + 1); };
    for (const s of [1, -1]) { fin([[0.17 * s, -0.06, 0.30], [0.34 * s, -0.13, 0.42], [0.52 * s, -0.17, 0.60], [0.36 * s, -0.13, 0.55], [0.15 * s, -0.07, 0.42]]); fin([[0, 0.02 * s, 0.95], [0, 0.13 * s, 1.06], [0, 0.30 * s, 1.22], [0, 0.17 * s, 1.18], [0, 0.0, 1.05]]); } fin([[0, 0.2, 0.32], [0, 0.40, 0.50], [0, 0.36, 0.62], [0, 0.20, 0.78], [0, 0.13, 0.8]]); fin([[0, -0.1, 0.72], [0, -0.22, 0.84], [0, -0.05, 0.9]]);
    const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(ix); const fa: number[] = [1, 0, 0, 0], g = new Rng(5); for (let i = 0; i < 40; i++) fa.push(g.range(0.045, 0.085), g.next(), g.next(), g.next()); fg.setAttribute('aF', new THREE.InstancedBufferAttribute(new Float32Array(fa), 4)); fg.instanceCount = 41;
    this.fish = new THREE.Mesh(fg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `${lg} attribute vec4 aF; uniform float uT, uR; varying vec2 vU; varying vec3 vN, vP; varying float vBig; void main() { float big = step(0.5, aF.x), t = position.z, ph = uT * (big > 0.5 ? 1.5 : 7.0) + aF.y * 6.28; vec3 p = position; p.x += sin(ph - t * 4.4) * 0.16 * t * t; float an = big > 0.5 ? uT * 0.16 : uT * (0.24 + 0.1 * aF.z) + aF.y * 6.28, r = big > 0.5 ? 0.36 : 0.42 + 0.42 * aF.z; vec3 f = vec3(-sin(an), 0.0, cos(an)), s = vec3(cos(an), 0.0, sin(an)); float L = big > 0.5 ? 0.86 : aF.x; vec3 c = s * r + vec3(0.0, big > 0.5 ? 0.06 * sin(uT * 0.3) : (aF.w - 0.5) * 1.1 * sqrt(1.0 - r * r), 0.0); vec3 q = c + (s * p.x + vec3(0.0, 1.0, 0.0) * p.y - f * (p.z - 0.5)) * L; vU = uv; vN = normalize(s * position.x + vec3(0.0, 1.0, 0.0) * position.y + 1e-4); vP = q; vBig = big; vec4 m = modelViewMatrix * vec4(q * uR, 1.0); gl_Position = projectionMatrix * m;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `${lf} uniform vec3 uGlow; uniform float uT; uniform highp sampler3D uVol; varying vec2 vU; varying vec3 vN, vP; varying float vBig; void main() {\n#include <logdepthbuf_fragment>\n float up = dot(normalize(vN), vec3(0.0, 1.0, 0.0)), belly = smoothstep(0.15, -0.5, up), fin = step(5.0, vU.x); vec3 back = mix(vec3(0.02, 0.06, 0.13), vec3(0.5, 0.16, 0.03), 1.0 - vBig), c = mix(back, vec3(0.42, 0.44, 0.40), belly * (1.0 - fin)); float spot = smoothstep(0.56, 0.62, texture(uVol, vec3(vU * vec2(1.3, 2.1), 0.3)).r) * (1.0 - belly); float ca = texture(uVol, vP * 0.9 + vec3(0.0, uT * 0.05, 0.0)).b, caus = exp(-pow((ca - 0.5) * 15.0, 2.0)); vec3 col = c * (0.35 + 0.5 * max(up, 0.0) + 1.2 * caus * max(up + 0.4, 0.0)) * (uGlow * 0.4 + vec3(0.7, 1.1, 1.2)) + vec3(0.25, 0.9, 1.0) * spot * 0.9 * vBig; vec2 e = vec2(abs(abs(vU.x - 0.25) - 0.215), vU.y - 0.085); float eye = vBig * (1.0 - fin) * (1.0 - smoothstep(0.016, 0.022, length(e * vec2(1.0, 1.0)))); col = mix(col, vec3(1.6, 1.2, 0.4), eye); col = mix(col, vec3(0.0), vBig * (1.0 - fin) * (1.0 - smoothstep(0.006, 0.009, length(e)))); float mouth = vBig * (1.0 - smoothstep(0.0, 0.006, abs(vU.x - 0.75 + 0.0))) * 0.0; gl_FragColor = vec4(col * (1.0 - mouth), 1.0); }` }));
    const wg = globe(1, 24), wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: `${lg} uniform float uT, uR; varying vec3 vN, vP; void main() { vec3 n = position; float w = 0.018 * sin(n.x * 9.0 + uT * 1.3) * sin(n.y * 7.0 - uT) + 0.012 * sin(n.z * 17.0 + n.x * 8.0 - uT * 2.1); vN = normalize(n + 0.12 * vec3(cos(n.x * 9.0 + uT * 1.3) * sin(n.y * 7.0 - uT), sin(n.x * 9.0 + uT * 1.3) * cos(n.y * 7.0 - uT), cos(n.z * 17.0 + n.x * 8.0 - uT * 2.1))); vP = n * (1.0 + w); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP * uR, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `${lf} uniform vec3 uGlow, uE; uniform float uT; uniform highp sampler3D uVol; uniform samplerCube uSky; varying vec3 vN, vP; void main() {\n#include <logdepthbuf_fragment>\n vec3 v = normalize(vP - uE), n = normalize(vN); float f = clamp(-dot(v, n), 0.0, 1.0), fr = 0.03 + 0.97 * pow(1.0 - f, 4.0); float ca = texture(uVol, vP * 0.8 + vec3(uT * 0.03)).b, cb = texture(uVol, vP * 1.9 - vec3(uT * 0.06)).a, caus = exp(-pow((ca - 0.5) * 16.0, 2.0)) * 0.6 + exp(-pow((cb - 0.5) * 12.0, 2.0)) * 0.25; vec3 deep = uGlow * 0.03 + vec3(0.004, 0.075, 0.12), sky = textureCube(uSky, reflect(v, n)).rgb * 0.9 + uGlow * 0.35 + 0.08; float thick = f; vec3 col = deep * thick * 0.75 + mix(uGlow, vec3(0.15, 0.75, 0.85), 0.75) * caus * caus * (0.14 + 0.30 * max(n.y, 0.0)) + sky * fr + vec3(1.0) * pow(max(dot(reflect(v, n), normalize(vec3(0.4, 0.8, 0.3))), 0.0), 90.0) * 2.0; gl_FragColor = vec4(min(col, vec3(6.0)), clamp(0.12 + 0.30 * thick + fr, 0.0, 1.0)); }` });
    const water = new THREE.Mesh(wg, wm); for (const m of [this.fish, water]) { m.frustumCulled = false; this.group.add(m); this.bin.push(m.geometry, m.material as THREE.Material); } water.renderOrder = 2; world.scene.add(this.group); this.group.visible = false;
  }
  update(time: number, glow: THREE.Color) { this.u.uT!.value = time % 3000; (this.u.uGlow!.value as THREE.Color).copy(glow); (this.u.uE!.value as THREE.Vector3).copy(this.world.camPos).sub(this.pos).divideScalar(this.radius); }
  set visible(v: boolean) { this.group.visible = v; }
  dispose() { this.world.scene.remove(this.group); for (const b of this.bin) b.dispose(); }
}
