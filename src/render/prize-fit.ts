import { TAU, type Rgb } from '../core/math';
import { CARGO } from './hulls';
import { AMBER, GREEN, ICE, RED, WHITE, mix, type Build } from './prize-build';
import type { CrateKind, Piece } from './prize-plan';
import { K, type Prof } from './stationkit';

/** Furniture. Each piece is drawn standing at the origin with its front toward +Z, inside its own box. */

export type Draw = (b: Build, p: Piece) => void;
/** The piece being drawn, for placing its lamps. */
let now: Piece;
const TARPS: readonly Rgb[] = [[0.12, 0.14, 0.09], [0.26, 0.13, 0.04], [0.08, 0.11, 0.15], [0.2, 0.18, 0.14]], TAN: Rgb = [0.27, 0.2, 0.12], STEEL: Rgb = [0.24, 0.24, 0.25];
const HAULS = ['This way up', 'Fragile-ish', 'Property of', 'Turnips', 'Machine parts', 'Not turnips', 'Do not open', 'Open carefully', 'Tea', 'Spare spares', 'Gravel, artisanal', 'Heavy. Sorry'];
const legs = (b: Build, w: number, d: number, h: number, t = 0.05) => { for (const s of [-1, 1]) for (const q of [-1, 1]) b.k.box(s * (w / 2 - t), 0, q * (d / 2 - t), t, h, t); };
const mug = (b: Build, x: number, y: number, z: number) => b.k.mat(b.rng.pick([b.C.trim, b.C.cloth, [0.45, 0.43, 0.4] as Rgb]), K.metal).at(x, y, z, () => b.k.lathe([[0.035, 0], [0.038, 0.09], [0.032, 0.09], [0, 0.07]], 9));
/** Handle, vent and a strip of colour on a cupboard door. */
const door = (b: Build, x: number, y: number, z: number, w: number, h: number, c: Rgb) => { const { k, C } = b; k.mat(c, K.metal, x).box(x, y, z, w - 0.02, h, 0.035, 0.01); k.mat(C.ink, K.metal).box(x + w * 0.34, y + h * 0.42, z + 0.025, 0.03, 0.16, 0.025, 0.006); for (let i = 0; i < 4; i++) k.box(x - w * 0.05, y + h * 0.82 + i * 0.035, z + 0.016, w * 0.5, 0.012, 0.01); };
const crateBox = (b: Build, x: number, y: number, z: number, w: number, h: number, d: number) => {
  const { k, C, rng } = b, c = mix(rng.pick(CARGO), C.wall, 0.25);
  k.mat(c, K.metal, x * 7 + y).box(x, y, z, w, h * 0.8, d, 0.03); k.mat(mix(c, [0, 0, 0], 0.25), K.metal).box(x, y + h * 0.82, z, w * 1.01, h * 0.18, d * 1.01, 0.03);
  k.mat(C.ink, K.metal); for (const s of [-1, 1]) { k.box(x + s * w * 0.32, y, z, 0.05, h * 1.005, d * 1.025, 0.01); k.box(x + s * w * 0.32, y + h * 0.7, z + d / 2 + 0.01, 0.08, 0.1, 0.04, 0.01); }
  if (rng.chance(0.6)) b.stencil(rng.pick(HAULS), x, y + h * 0.4, z + d / 2 + 0.006, Math.min(0.12, h * 0.2), [0.6, 0.57, 0.5], w * 0.5);
};

/** Every sort of furniture there is. Other files may add their own. */
export const DRAW: Record<string, Draw> = {
  suits(b, { w, d }) {
    const { k, C } = b;
    k.mat(C.frame, K.metal).box(0, 0, -d * 0.3, w, 2, d * 0.35, 0.03); k.glow(C.lamp, 3).box(0, 1.94, 0.02, w * 0.8, 0.02, 0.05); b.lamp(now, 0, 1.8, 0.4, C.lamp, 2, 2.4);
    for (const s of [-1, 1]) {
      const x = s * w * 0.25, c = s > 0 ? C.trim : mix(C.wall, [0.5, 0.48, 0.44], 0.5);
      k.mat(c, K.leaf); k.box(x, 0.72, 0.02, 0.44, 0.72, 0.26, 0.09); for (const a of [-1, 1]) { k.box(x + a * 0.27, 0.78, 0.02, 0.13, 0.6, 0.16, 0.05); k.box(x + a * 0.11, 0.1, 0.02, 0.17, 0.66, 0.2, 0.06); k.mat(C.ink, K.metal).box(x + a * 0.11, 0.02, 0.04, 0.16, 0.13, 0.27, 0.04); k.mat(c, K.leaf); }
      k.mat([0.5, 0.48, 0.45], K.metal).ball(x, 1.62, 0.02, 0.17, 16); k.mat([0.02, 0.02, 0.025], K.glass).ball(x, 1.62, 0.07, 0.14, 14); k.mat(C.steel, K.metal).box(x, 0.98, 0.15, 0.24, 0.2, 0.06, 0.02); k.glow(GREEN, 3).box(x, 1.1, 0.185, 0.06, 0.02, 0.01);
    }
  },
  bench(b, { w, d }) { const { k, C } = b; k.mat(C.cloth, K.leaf).box(0, 0.36, 0, w, 0.1, d, 0.03); k.mat(C.frame, K.metal); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.15), 0, 0, 0.08, 0.37, d * 0.8, 0.01); k.mat(C.low, K.metal).box(0, 0.06, -d * 0.1, w * 0.7, 0.24, d * 0.5, 0.02); },
  table(b, { w }) {
    const { k, C, rng } = b;
    k.mat(mix(C.wall, TAN, 0.4), K.metal).box(0, 0.73, 0, w, 0.05, 0.76, 0.02); k.mat(C.steel, K.metal).box(0, 0.7, 0, w * 0.98, 0.03, 0.74); k.mat(C.frame, K.metal); for (const s of [-1, 1]) { k.box(s * w * 0.32, 0.04, 0, 0.1, 0.68, 0.1, 0.02); k.box(s * w * 0.32, 0, 0, 0.12, 0.05, 0.6, 0.02); }
    for (const s of [-1, 1]) { k.mat(C.cloth, K.leaf).box(0, 0.38, s * 0.675, w - 0.2, 0.08, 0.31, 0.03); k.mat(C.frame, K.metal); for (const q of [-1, 1]) k.box(q * (w / 2 - 0.3), 0, s * 0.675, 0.06, 0.38, 0.24); }
    const n = Math.round(w / 0.6);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = -w / 2 + ((i + 0.5) * w) / n; if (rng.chance(0.55)) { k.mat([0.42, 0.41, 0.38], K.metal).at(x, 0.78, s * 0.2, () => k.lathe([[0.07, 0], [0.12, 0.016], [0.115, 0.02], [0, 0.006]], 12)); k.mat(rng.pick([C.cloth, TAN, [0.12, 0.2, 0.05]] as Rgb[]), K.leaf).ball(x, 0.79, s * 0.2, 0.05, 6, 0.025); } if (rng.chance(0.5)) mug(b, x + 0.17, 0.78, s * 0.12); }
    // A game somebody was winning.
    k.mat([0.5, 0.47, 0.4], K.metal); for (let i = 0; i < 7; i++) k.at(rng.range(-0.25, 0.25), 0.781, rng.range(-0.08, 0.08), () => k.box(0, 0, 0, 0.06, 0.002, 0.085), rng.range(0, 3));
  },
  kitchen(b, { w, d, h }) {
    const { k, C } = b, n = Math.max(2, Math.round(w / 0.6)), c = mix(C.wall, C.low, 0.35);
    k.mat(C.low, K.metal).box(0, 0, -0.02, w, h - 0.05, d - 0.06, 0.01); for (let i = 0; i < n; i++) door(b, -w / 2 + ((i + 0.5) * w) / n, 0.12, d / 2 - 0.04, w / n, h - 0.24, i % 3 === 1 ? C.trim : c);
    k.mat([0.32, 0.32, 0.33], K.metal).box(0, h - 0.05, 0, w, 0.05, d, 0.015); k.mat(C.ink, K.metal).box(-w * 0.25, h - 0.005, 0.02, 0.5, 0.012, 0.36, 0.004); k.glow([1, 0.3, 0.08], 2.5).at(-w * 0.25 - 0.12, h + 0.008, 0.02, () => k.lathe([[0.075, 0], [0.09, 0.001]], 18));
    k.mat(C.ink, K.glass).box(w * 0.25, h - 0.003, 0.02, 0.46, 0.008, 0.36); k.mat(C.steel, K.metal).rod([w * 0.25, h, -0.18], [w * 0.25, h + 0.26, -0.18], 0.015, 7); k.rod([w * 0.25, h + 0.26, -0.18], [w * 0.25, h + 0.24, 0], 0.013, 7);
    k.mat(C.steel, K.metal).at(-w * 0.25 + 0.12, h + 0.008, 0, () => k.lathe([[0.09, 0], [0.1, 0.12], [0.03, 0.17], [0.02, 0.2], [0, 0.2]], 14)); for (let i = 0; i < 3; i++) mug(b, w * 0.02 + i * 0.1, h, -0.1 + 0.05 * i);
    k.mat(c, K.metal, 3).box(0, h + 0.62, -d * 0.24, w, 0.45, d * 0.42, 0.015); for (let i = 0; i < n; i++) k.mat(C.ink, K.metal).box(-w / 2 + ((i + 0.5) * w) / n, h + 0.65, -d * 0.03, w / n - 0.06, 0.02, 0.02);
    k.glow(C.lamp, 6).box(0, h + 0.6, -d * 0.2, w * 0.9, 0.018, 0.05); b.lamp(now, 0, h + 0.5, 0.05, C.lamp, 3.4, 2.4);
  },
  fridge(b, { w, d, h }) { const { k, C } = b; k.mat(mix(C.wall, [0.5, 0.5, 0.5], 0.4), K.metal, 2).box(0, 0, 0, w, h, d, 0.03); k.mat(C.ink, K.metal).box(0, h * 0.42, d / 2 + 0.002, w * 0.96, 0.015, 0.01); k.mat(C.steel, K.metal).box(-w * 0.36, h * 0.5, d / 2 + 0.03, 0.03, 0.4, 0.04, 0.01); b.screen(w * 0.16, h * 0.72, d / 2 + 0.006, 0.26, 0.17, 7, 1.8); b.stencil('Cold things', 0, h * 0.9, d / 2 + 0.005, 0.07, [0.25, 0.24, 0.22], w * 0.7); b.stencil('Not yours', w * 0.1, h * 0.3, d / 2 + 0.005, 0.06, b.C.trim, w * 0.5); },
  counter(b, { w, d, h }) {
    const { k, C } = b;
    k.mat(C.low, K.metal, 4).box(0, 0, 0, w, h - 0.06, d - 0.08, 0.03); k.mat(mix(C.wall, TAN, 0.35), K.metal).box(0, h - 0.06, 0, w + 0.0, 0.06, d, 0.02); k.mat(C.trim, K.metal); for (const s of [-1, 1]) k.box(0, h - 0.17, s * (d / 2 - 0.035), w * 0.98, 0.05, 0.012); k.mat(C.ink, K.metal).box(0, 0, 0, w * 0.97, 0.1, d - 0.02);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.mat(mix(C.low, C.wall, 0.35), K.metal, i).box((i - 1) * w * 0.32, 0.16, s * (d / 2 - 0.035), w * 0.29, h - 0.4, 0.02, 0.008);
    mug(b, w * 0.3, h, 0.05); k.mat(C.ink, K.metal).box(-w * 0.2, h, 0, 0.3, 0.02, 0.22, 0.008); k.glow(C.tone, 1.6).box(-w * 0.2, h + 0.018, 0, 0.26, 0.004, 0.18);
  },
  planter(b, { w, d, h }) {
    const { k, C, rng } = b, H = h * 0.72, leaf: Rgb[] = [[0.05, 0.13, 0.03], [0.09, 0.19, 0.04], [0.035, 0.09, 0.03]];
    k.mat(mix(C.low, C.wall, 0.3), K.metal, 1).box(0, 0, 0, w, H, d, 0.04); k.mat([0.035, 0.025, 0.018], K.leaf).box(0, H - 0.02, 0, w - 0.08, 0.03, d - 0.08); k.glow([1, 0.72, 0.86], 2.2).box(0, h + 0.33, -d * 0.36, w * 0.88, 0.02, 0.07); k.mat(C.frame, K.metal).box(0, h + 0.35, -d * 0.37, w * 0.94, 0.05, 0.12, 0.015); for (const s of [-1, 1]) k.box(s * w * 0.45, H, -d * 0.42, 0.025, h - H + 0.36, 0.025); b.lamp(now, 0, h + 0.3, 0, [1, 0.72, 0.86], 2.6, 2.4);
    for (let i = 0; i < w * 26; i++) { const x = rng.range(-w / 2 + 0.08, w / 2 - 0.08), z = rng.range(-d / 2 + 0.07, d / 2 - 0.07), a = rng.range(0, TAU), l = rng.range(0.15, 0.42), q = 0.035; k.mat(rng.pick(leaf), K.leaf, i); const e: [number, number, number] = [x + Math.cos(a) * l * 0.6, H + l, z + Math.sin(a) * l * 0.4], s = Math.sin(a) * q, c = Math.cos(a) * q; k.tri([x - s, H, z + c], [x + s, H, z - c], e); k.tri([x + s, H, z - c], [x - s, H, z + c], e); }
    for (let i = 0; i < 4; i++) k.mat([0.45, 0.06, 0.03], K.metal).ball(rng.range(-w / 2 + 0.1, w / 2 - 0.1), H + rng.range(0.1, 0.25), d * 0.3, 0.035, 7);
  },
  bunk(b, { w, d }) {
    const { k, C, rng } = b;
    k.mat(C.frame, K.metal); for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(s * (w / 2 - 0.04), 0, q * (d / 2 - 0.04), 0.07, 1.95, 0.07, 0.012);
    for (const y of [0.42, 1.3]) { k.mat(C.low, K.metal).box(0, y - 0.1, 0, w - 0.04, 0.1, d - 0.02, 0.02); k.mat([0.34, 0.32, 0.28], K.leaf).box(0, y, 0, w - 0.16, 0.13, d - 0.1, 0.05); k.mat(rng.pick([C.cloth, TARPS[2]!, TARPS[0]!, TAN]), K.leaf, y).box(w * 0.12, y + 0.05, 0.01, w * 0.68, 0.12, d - 0.06, 0.05); k.mat([0.46, 0.45, 0.42], K.leaf).box(-w * 0.38, y + 0.11, 0, 0.32, 0.1, 0.5, 0.045); k.glow(AMBER, 5).box(-w * 0.46, y + 0.5, -d * 0.3, 0.02, 0.05, 0.16); b.lamp(now, -w * 0.36, y + 0.5, 0, AMBER, 1.7, 1.8); }
    k.mat(C.wall, K.metal).box(0, 0, -d / 2 + 0.02, w - 0.05, 1.93, 0.03); k.mat(C.low, K.metal).box(0, 0.02, 0.02, w - 0.2, 0.28, d - 0.1, 0.02); k.mat(C.steel, K.metal); for (let i = 0; i < 4; i++) k.box(w / 2 - 0.34, 0.45 + i * 0.26, d / 2 + 0.0, 0.34, 0.025, 0.03); k.box(w / 2 - 0.5, 0.4, d / 2, 0.025, 1.0, 0.03); k.box(-w * 0.1, 1.5, d / 2 - 0.03, w * 0.5, 0.03, 0.03);
    b.stencil(rng.pick(['Reserved', 'Moss', 'Do not wake', 'Pell', 'Ask Ines']), 0, 1.24, d / 2 - 0.008, 0.06, [0.5, 0.47, 0.4], 0.5);
  },
  bed(b, { w, d, h }) { const { k, C } = b, t = Math.min(h, 0.62); k.mat(C.low, K.metal).box(0, 0, 0, w, t - 0.2, d, 0.04); k.mat([0.4, 0.39, 0.36], K.leaf).box(0, t - 0.2, 0, w - 0.08, 0.18, d - 0.08, 0.06); k.mat(C.cloth, K.leaf).box(w * 0.14, t - 0.12, 0, w * 0.68, 0.12, d - 0.04, 0.05); k.mat([0.5, 0.49, 0.46], K.leaf).box(-w * 0.38, t - 0.03, 0, 0.32, 0.11, d * 0.6, 0.05);
    if (h > 0.8) { k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.rod([-w * 0.1, h - 0.1, s * (d / 2 - 0.03)], [w * 0.42, h - 0.1, s * (d / 2 - 0.03)], 0.018, 6); k.mat(C.wall, K.metal).box(-w * 0.49, 0, 0, 0.06, h + 0.35, d * 0.9, 0.02); k.at(-w * 0.44, h + 0.15, 0, () => b.screen(0, 0, 0, 0.5, 0.3, 2, 2.4, ICE), Math.PI / 2); b.lamp(now, -w * 0.2, h + 0.3, 0, ICE, 1.6, 2); } },
  desk(b, { w, d, h }) {
    const { k, C } = b, n = Math.max(1, Math.round(w / 0.75));
    k.mat(C.low, K.metal, 2).box(0, 0, -0.05, w, 0.7, d * 0.62, 0.03); k.mat(C.ink, K.metal).box(0, 0.7, 0, w, 0.05, d, 0.015); k.mat(C.frame, K.metal).quad([-w / 2, 0.75, d * 0.42], [w / 2, 0.75, d * 0.42], [w / 2, 0.86, -d * 0.2], [-w / 2, 0.86, -d * 0.2]);
    for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n, s = (w / n) * 0.44; k.mat(C.ink, K.metal).box(x, h - 0.38, -d * 0.36, s * 2 + 0.05, 0.52, 0.05, 0.015); b.screen(x, h - 0.12, -d * 0.36 + 0.03, s * 2, 0.45); for (let q = 0; q < 6; q++) for (let j = 0; j < 3; j++) k.glow(b.rng.pick([C.tone, WHITE, C.tone, RED]), b.rng.chance(0.5) ? 1.6 : 0.25).at(x - s * 0.7 + q * s * 0.28, 0.79 + j * 0.02, d * 0.26 - j * 0.11, () => k.box(0, 0, 0, 0.045, 0.008, 0.045), 0, 0.18); }
    b.lamp(now, 0, h - 0.05, d * 0.3, C.tone, 2.2, 2.6); mug(b, w * 0.42, 0.755, d * 0.36);
  },
  console(b, { w, d, h }) { const { k, C } = b, n = Math.max(2, Math.round(w / 0.5)); k.mat(C.low, K.metal, 1).box(0, 0, 0, w, h - 0.16, d, 0.03); k.mat(C.ink, K.metal).quad([-w / 2, h - 0.17, d / 2], [w / 2, h - 0.17, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]); for (const s of [-1, 1]) k.tri(...(s > 0 ? [[w / 2, h - 0.17, d / 2], [w / 2, h - 0.17, -d / 2], [w / 2, h, -d / 2]] : [[-w / 2, h - 0.17, -d / 2], [-w / 2, h - 0.17, d / 2], [-w / 2, h, -d / 2]]) as [[number, number, number], [number, number, number], [number, number, number]]); k.at(0, h - 0.085, 0, () => { for (let i = 0; i < n; i++) i % 2 ? k.glow(b.rng.pick([C.tone, GREEN, AMBER]), 1.5).box(-w / 2 + ((i + 0.5) * w) / n, 0.0, 0.02, 0.2, 0.012, 0.03) : k.at(-w / 2 + ((i + 0.5) * w) / n, 0.008, 0, () => b.screen(0, 0, 0, (w / n) * 0.84, d * 0.74), 0, -Math.PI / 2); k.mat(C.steel, K.metal); for (let i = 0; i < n; i++) if (i % 2) for (let q = 0; q < 4; q++) k.box(-w / 2 + ((i + 0.5) * w) / n - 0.09 + q * 0.06, 0, -0.12, 0.02, 0.05, 0.02); }, 0, Math.atan2(0.17, d)); b.lamp(now, 0, h + 0.25, 0.05, C.tone, 1.7, 2.2); k.mat(C.trim, K.metal).box(0, h * 0.5, d / 2, w, 0.05, 0.015); },
  bank(b, { w, d, h }) {
    const { k, C, rng } = b, n = Math.max(2, Math.round(w / 0.6));
    k.mat(C.frame, K.metal, 1).box(0, 0, -0.03, w, h, d - 0.08, 0.02);
    for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n, q = w / n - 0.05; let y = 0.1; while (y < h - 0.25) { const e = rng.range(0.14, 0.42), t = rng.next(); if (t < 0.3 && e > 0.24) { k.mat(C.ink, K.metal).box(x, y, d / 2 - 0.06, q, e - 0.02, 0.03); b.screen(x, y + e / 2 - 0.01, d / 2 - 0.028, q * 0.86, e * 0.78); } else { k.mat(t < 0.65 ? C.ink : mix(C.low, C.wall, 0.3), K.metal, y * 9).box(x, y, d / 2 - 0.05, q, e - 0.025, 0.03, 0.008); for (let j = 0; j < 7; j++) if (rng.chance(0.6)) k.glow(rng.pick([GREEN, C.tone, AMBER, ICE]), 2.6).box(x - q * 0.4 + j * q * 0.13, y + e * 0.4, d / 2 - 0.019, 0.02, 0.02, 0.005); k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.box(x + s * q * 0.46, y + 0.02, d / 2 - 0.02, 0.015, e - 0.06, 0.03); } y += e; } }
    b.lamp(now, 0, h * 0.6, d, C.tone, 1.8, 2.4);
  },
  holo(b, { w, h }) {
    const { k, C, rng } = b, r = w / 2;
    k.mat(C.frame, K.metal, 2).lathe([[r, 0], [r * 0.8, 0.08], [r * 0.72, h - 0.24], [r, h - 0.1], [r, h], [r * 0.9, h + 0.005], [r * 0.88, h - 0.04], [0, h - 0.04]] as Prof[], 8, { flat: true, a0: TAU / 16, a1: TAU + TAU / 16 }); k.glow(C.tone, 0.8).at(0, h - 0.035, 0, () => k.lathe([[r * 0.86, 0], [0, 0.001]], 8, { a0: TAU / 16, a1: TAU + TAU / 16 }));
    // This ship, and everything unkind near it.
    k.glow(C.tone, 2.2); for (let i = 1; i < 4; i++) k.at(0, h + 0.04, 0, () => k.lathe([[r * 0.26 * i, 0], [r * 0.26 * i + 0.012, 0.001]], 40)); k.at(0, h + 0.34, 0, () => { k.lathe([[0, -0.03], [0.1, 0], [0, 0.03]], 4); k.box(0, -0.01, -0.12, 0.07, 0.03, 0.34); });
    for (let i = 0; i < 6; i++) { const a = rng.range(0, TAU), q = rng.range(0.4, 0.8) * r, y = rng.range(0.15, 0.6); k.glow(i < 2 ? RED : C.tone, 3).ball(Math.cos(a) * q, h + y, Math.sin(a) * q, 0.022, 7); k.rod([Math.cos(a) * q, h + 0.04, Math.sin(a) * q], [Math.cos(a) * q, h + y, Math.sin(a) * q], 0.003, 3); } b.lamp(now, 0, h + 0.4, 0, C.tone, 4.5, 3.6);
    k.mat(C.trim, K.metal).at(0, h - 0.17, 0, () => k.lathe([[r * 0.93, 0], [r * 0.99, 0.05]], 8, { flat: true, a0: TAU / 16, a1: TAU + TAU / 16 }));
  },
  rack(b, { w, d, h }) {
    const { k, C, rng } = b, n = Math.round(w / 0.24);
    k.mat(C.ink, K.metal, 1).box(0, 0, -d * 0.3, w, h, d * 0.36, 0.02); k.mat(C.frame, K.metal); for (const y of [0.5, 1.15, 1.72]) k.box(0, y, d * 0.02, w * 0.97, 0.05, d * 0.5, 0.01); k.glow(C.lamp, 6).box(0, h - 0.06, d * 0.15, w * 0.9, 0.02, 0.05); b.lamp(now, 0, h - 0.15, d * 0.8, C.lamp, 4, 2.8);
    for (let i = 0; i < n; i++) { if (rng.chance(0.14)) continue; const x = -w / 2 + ((i + 0.5) * w) / n; k.mat(rng.pick([STEEL, [0.07, 0.07, 0.075], C.trim, TARPS[0]!] as Rgb[]), K.metal, i); k.box(x, 0.58, d * 0.16, 0.055, 0.3, 0.12, 0.015); k.box(x, 0.86, d * 0.14, 0.05, 0.34, 0.09, 0.012); k.mat([0.05, 0.05, 0.055], K.metal).rod([x, 1.2, d * 0.16], [x, 1.68, d * 0.16], 0.014, 7); k.box(x, 0.9, d * 0.28, 0.035, 0.17, 0.07, 0.01); if (rng.chance(0.4)) k.rod([x, 1.05, d * 0.32], [x, 1.25, d * 0.32], 0.022, 8); }
    for (let i = 0; i < 5; i++) k.mat(i % 2 ? TARPS[0]! : C.trim, K.metal).box(-w * 0.4 + i * w * 0.2, 0.08, d * 0.05, w * 0.15, 0.26, d * 0.5, 0.015); b.stencil('Count them back in', 0, h - 0.17, d * -0.11, 0.08, [0.5, 0.47, 0.4], w * 0.8);
  },
  workbench(b, { w, d, h }) {
    const { k, C, rng } = b;
    k.mat(C.frame, K.metal); legs(b, w, d, h - 0.08, 0.07); k.mat(mix(TAN, C.low, 0.3), K.metal).box(0, h - 0.08, 0, w, 0.08, d, 0.015); k.mat(C.low, K.metal, 3).box(0, 0.12, 0, w - 0.1, 0.62, d - 0.14, 0.02); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.mat(i === 1 ? C.trim : C.wall, K.metal, i).box((i - 1) * w * 0.31, 0.18, s * (d / 2 - 0.07), w * 0.28, 0.5, 0.02, 0.008);
    k.mat([0.06, 0.06, 0.065], K.metal).box(-w * 0.15, h, 0.05, 0.6, 0.06, 0.1, 0.015); k.rod([-w * 0.15 - 0.3, h + 0.035, 0.05], [-w * 0.15 - 0.62, h + 0.035, 0.05], 0.014, 7); k.mat(C.trim, K.metal).box(w * 0.32, h, 0, 0.28, 0.16, 0.2, 0.02); k.mat(STEEL, K.metal); for (let i = 0; i < 6; i++) k.at(rng.range(0, w * 0.25), h, rng.range(-0.25, 0.25), () => k.box(0, 0, 0, 0.16, 0.015, 0.025), rng.range(0, 3));
    k.mat(C.ink, K.metal).rod([w * 0.42, h, -d * 0.3], [w * 0.38, h + 0.42, -d * 0.2], 0.012, 6); k.at(w * 0.34, h + 0.42, -d * 0.12, () => { k.lathe([[0.09, 0], [0.04, 0.1], [0, 0.1]], 12); k.glow(AMBER, 12).ball(0, 0.02, 0, 0.035, 8); }); b.lamp(now, w * 0.3, h + 0.36, 0, AMBER, 2.6, 2.4);
  },
  shelf(b, { w, d, h }) {
    const { k, C, rng } = b;
    k.mat(C.frame, K.metal); for (const s of [-1, 0, 1]) for (const q of [-1, 1]) k.box(s * (w / 2 - 0.025), 0, q * (d / 2 - 0.025), 0.045, h, 0.045); for (let y = 0.1; y < h; y += 0.62) k.box(0, y, 0, w, 0.04, d, 0.008); k.mat(C.wall, K.metal).box(0, 0.1, 0, w - 0.05, h - 0.12, 0.02);
    for (let y = 0.14; y < h - 0.3; y += 0.62) for (const q of [-1, 1]) for (let x = -w / 2 + 0.08; x < w / 2 - 0.2;) { const e = rng.range(0.16, 0.42), hh = rng.range(0.16, 0.5), t = rng.next(); if (x + e > w / 2 - 0.06) break; if (t < 0.65) { k.mat(rng.pick([...CARGO, ...TARPS]), K.metal, x * 9).box(x + e / 2, y, q * d * 0.26, e, hh, d * 0.4, 0.015); k.mat([0.5, 0.48, 0.42], K.metal).box(x + e / 2, y + hh * 0.4, q * d * 0.465, e * 0.5, 0.06, 0.006); } else if (t < 0.88) k.mat(rng.pick([C.trim, STEEL, TAN]), K.metal).at(x + e / 2, y, q * d * 0.24, () => k.lathe([[e * 0.4, 0], [e * 0.4, hh * 0.9], [e * 0.3, hh], [0, hh]], 12)); x += e + 0.04; }
  },
  locker(b, { w, d, h }) { const { k, C, rng } = b, n = Math.max(2, Math.round(w / 0.42)), c = mix(C.wall, C.trim, rng.chance(0.5) ? 0.25 : 0.05); k.mat(C.frame, K.metal, 1).box(0, 0, -0.02, w, h, d - 0.05, 0.02); for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; door(b, x, 0.08, d / 2 - 0.04, w / n, h - 0.14, mix(c, [0.08, 0.08, 0.08], 0.16 * (i % 3))); if (rng.chance(0.5)) k.mat(rng.pick([C.trim, C.cloth, [0.45, 0.42, 0.3] as Rgb]), K.metal).box(x - 0.03, h * rng.range(0.55, 0.7), d / 2 - 0.016, 0.11, 0.08, 0.006); } k.mat(TARPS[1]!, K.leaf).box(-w * 0.15, h, 0, w * 0.5, 0.18, d * 0.7, 0.06); },
  sofa(b, { w, d, h }) { const { k, C } = b; k.mat(C.frame, K.metal).box(0, 0, 0, w, 0.16, d, 0.03); k.mat(C.cloth, K.leaf); for (const s of [-1, 1]) { k.box(s * w * 0.225, 0.16, 0.06, w * 0.42, 0.28, d * 0.74, 0.08); k.box(s * w * 0.225, 0.38, -d * 0.3, w * 0.42, h - 0.4, d * 0.28, 0.08); k.box(s * (w / 2 - 0.06), 0.14, 0, 0.13, 0.46, d * 0.94, 0.05); } k.mat(C.trim, K.leaf).at(-w * 0.28, 0.5, -0.02, () => k.box(0, 0, 0, 0.34, 0.34, 0.12, 0.05), 0.2, -0.4); },
  dash(b, { w, d, h }) {
    const { k, C } = b, n = Math.max(3, Math.round(w / 0.85));
    k.mat(C.low, K.metal, 2).box(0, 0, -0.06, w, h - 0.14, d - 0.12, 0.04); k.mat(C.ink, K.metal).quad([-w / 2, h - 0.2, d / 2], [w / 2, h - 0.2, d / 2], [w / 2, h, -0.05], [-w / 2, h, -0.05]); k.quad([-w / 2, h, -0.05], [w / 2, h, -0.05], [w / 2, h - 0.02, -d / 2], [-w / 2, h - 0.02, -d / 2]); k.quad([-w / 2, h - 0.34, d / 2 - 0.1], [w / 2, h - 0.34, d / 2 - 0.1], [w / 2, h - 0.2, d / 2], [-w / 2, h - 0.2, d / 2]);
    k.at(0, h - 0.1, d / 4 - 0.025, () => { for (let i = 0; i < n; i++) k.at(-w / 2 + ((i + 0.5) * w) / n, 0.006, 0, () => b.screen(0, 0, 0, (w / n) * 0.86, d * 0.46, i % 8, 2), 0, -Math.PI / 2); }, 0, Math.atan2(0.2, d / 2 + 0.05));
    k.mat(C.frame, K.metal); for (const s of [-1, 1]) { k.box(s * w * 0.07, h - 0.34, d / 2 - 0.02, 0.06, 0.2, 0.1, 0.02); } k.mat(C.trim, K.metal).box(0, 0.42, d / 2 - 0.12, w, 0.05, 0.02);
    // The thing on the dashboard. Every dashboard has one.
    k.mat(b.rng.pick([[0.5, 0.3, 0.05], C.trim, [0.1, 0.3, 0.2]] as Rgb[]), K.leaf).ball(w * 0.24, h + 0.05, -0.12, 0.055, 10); k.ball(w * 0.24, h + 0.13, -0.12, 0.04, 10); for (const s of [-1, 1]) k.ball(w * 0.24 + s * 0.03, h + 0.165, -0.12, 0.015, 6);
    b.lamp(now, 0, h + 0.15, d * 0.6, C.tone, 2.4, 3);
  },
  seat(b, { w, d }) {
    const { k, C } = b;
    k.mat(C.frame, K.metal).lathe([[0.3, 0], [0.28, 0.05], [0.09, 0.08], [0.09, 0.36]], 16); k.mat(C.cloth, K.leaf).box(0, 0.36, 0.04, w * 0.72, 0.14, d * 0.72, 0.05); k.mat(C.ink, K.metal).box(0, 0.32, 0.02, w * 0.8, 0.07, d * 0.8, 0.02);
    k.at(0, 0.44, -d * 0.32, () => { k.mat(C.ink, K.metal).box(0, 0, -0.04, w * 0.76, 0.74, 0.07, 0.03); k.mat(C.cloth, K.leaf); for (let i = 0; i < 3; i++) k.box(0, 0.04 + i * 0.22, 0.02, w * 0.66, 0.2, 0.1, 0.04); k.box(0, 0.74, 0.01, w * 0.4, 0.18, 0.1, 0.045); k.mat(C.trim, K.leaf); for (const s of [-1, 1]) k.box(s * w * 0.17, 0.06, 0.075, 0.045, 0.62, 0.012); }, 0, -0.14);
    for (const s of [-1, 1]) { k.mat(C.ink, K.metal).box(s * w * 0.44, 0.5, 0.02, w * 0.12, 0.1, d * 0.62, 0.025); k.box(s * w * 0.44, 0.34, -0.05, 0.05, 0.18, 0.08); } k.rod([w * 0.44, 0.6, d * 0.26], [w * 0.44, 0.74, d * 0.3], 0.02, 7); k.mat(C.trim, K.metal).ball(w * 0.44, 0.75, d * 0.3, 0.032, 8);
  },
  dais(b, { w, d }) { const { k, C } = b; for (const [q, y0, y1] of [[0, 0, 0.2], [0.4, 0.2, 0.4]] as const) { k.mat(C.floor, K.tile).sheet([-w / 2 + q, y1, d / 2 - q], [w - q * 2, 0, 0], [0, 0, -d + q * 2], 0.6); k.mat(C.low, K.metal, q); k.sheet([-w / 2 + q, y0, d / 2 - q], [w - q * 2, 0, 0], [0, y1 - y0, 0], 0.7); k.sheet([w / 2 - q, y0, -d / 2 + q], [q * 2 - w, 0, 0], [0, y1 - y0, 0], 0.7); k.sheet([w / 2 - q, y0, d / 2 - q], [0, 0, q * 2 - d], [0, y1 - y0, 0], 0.7); k.sheet([-w / 2 + q, y0, -d / 2 + q], [0, 0, d - q * 2], [0, y1 - y0, 0], 0.7); k.glow(C.tone, 3); for (const s of [-1, 1]) { k.box(0, y1 - 0.05, s * (d / 2 - q), w - q * 2, 0.02, 0.015); k.box(s * (w / 2 - q), y1 - 0.05, 0, 0.015, 0.02, d - q * 2); } } },
  stand(b, { w, d, h }) { const { k, C } = b; k.mat(C.frame, K.metal).box(0, 0, 0, w * 0.5, h - 0.1, d * 0.5, 0.04); k.mat(C.ink, K.metal).at(0, h - 0.1, 0, () => { k.box(0, 0, 0, w, 0.05, d * 0.9, 0.02); k.at(0, 0.056, 0, () => b.screen(0, 0, 0, w * 0.86, d * 0.74), 0, -Math.PI / 2); }, 0, 0.3); b.lamp(now, 0, h + 0.3, 0.2, C.tone, 1.6, 2); },

  rug(b, { w, d }) { const { k, C } = b, lift = 0.006, f = k.fine; k.fine = 1; const cells = (x: number, z: number, h: number, c: Rgb) => { k.mat(c, K.leaf, 3).sheet([-x / 2, h, z / 2], [x, 0, 0], [0, 0, -z], 0.5); }; cells(w, d, lift, mix(C.cloth, C.ink, 0.45)); cells(w - 0.24, d - 0.24, lift + 0.003, mix(C.trim, C.ink, 0.35)); cells(w - 0.32, d - 0.32, lift + 0.006, mix(C.cloth, C.ink, 0.3)); k.fine = f; },
  bag(b, { w, d, h }) { const { k, C, rng } = b, c = rng.pick([C.cloth, ...TARPS]); k.mat(c, K.leaf, 2).box(0, 0, 0, w * 0.95, h * 0.85, d * 0.8, 0.11); k.mat(C.ink, K.leaf); for (const s of [-1, 1]) k.box(s * w * 0.22, 0, 0, 0.035, h * 0.87, d * 0.83, 0.1); },
  boots(b, { h }) { const { k, C, rng } = b; for (const s of [-1, 1]) k.at(s * 0.09, 0, 0, () => { k.mat(mix(C.ink, TAN, 0.3), K.leaf).box(0, 0.02, 0, 0.11, 0.1, 0.27, 0.035); k.box(0, 0.08, -0.07, 0.11, h * 0.7, 0.12, 0.035); k.mat(C.ink, K.leaf).box(0, 0, 0, 0.12, 0.03, 0.28); }, rng.range(-0.3, 0.3)); },
  coil(b, { d }) { const { k, C, rng } = b, r = d * 0.42; k.mat(rng.pick([C.trim, C.ink, [0.4, 0.28, 0.04]] as Rgb[]), K.leaf); for (let i = 0; i < 4; i++) k.at(rng.range(-0.02, 0.02), 0.03 + i * 0.045, 0, () => k.lathe([[r - 0.025, 0], [r, 0.022], [r + 0.025, 0], [r, -0.022], [r - 0.025, 0]], 18)); },
  toolbox(b, { w, d, h }) { const { k, C } = b; k.mat(mix(C.trim, C.ink, 0.2), K.metal).box(0, 0, 0, w * 0.85, h * 0.6, d * 0.6, 0.025); k.mat(C.steel, K.metal).box(0, h * 0.72, 0, w * 0.4, 0.025, 0.03, 0.008); for (const s of [-1, 1]) { k.box(s * w * 0.19, h * 0.58, 0, 0.02, h * 0.18, 0.025); k.box(s * w * 0.26, h * 0.4, d * 0.31, 0.05, 0.07, 0.015); } },
  cans(b, { h }) { const { k, C, rng } = b; for (let i = 0; i < 4; i++) k.mat(rng.pick([C.trim, C.steel, TAN, C.cloth]), K.metal, i).at(-0.18 + (i % 3) * 0.17, 0, i > 2 ? 0.1 : -0.04, () => k.lathe([[0.075, 0], [0.075, h * rng.range(0.5, 0.95)], [0.06, h], [0, h]], 12)); },

  // Holds and engines.
  container(b, { w, d, h, y, s }) {
    const { k, C, rng } = b, c = mix(rng.pick(CARGO), C.wall, 0.12), X = w / 2, Z = d / 2, f = k.fine;
    k.fine = 1; k.mat(c, K.box, s % 97);
    k.sheet([-X + 0.06, 0.1, Z - 0.04], [w - 0.12, 0, 0], [0, h - 0.2, 0], 0.8); k.sheet([X - 0.06, 0.1, -Z + 0.04], [0.12 - w, 0, 0], [0, h - 0.2, 0], 0.8); k.sheet([X - 0.04, 0.1, Z - 0.06], [0, 0, 0.12 - d], [0, h - 0.2, 0], 0.8); k.sheet([-X + 0.04, 0.1, -Z + 0.06], [0, 0, d - 0.12], [0, h - 0.2, 0], 0.8); k.sheet([-X + 0.05, h - 0.04, Z - 0.05], [w - 0.1, 0, 0], [0, 0, 0.1 - d], 0.8); k.fine = f;
    k.mat(mix(c, [0, 0, 0], 0.4), K.metal, 1); for (const a of [-1, 1]) for (const q of [-1, 1]) { k.box(a * (X - 0.06), 0, q * (Z - 0.06), 0.12, h, 0.12, 0.015); } for (const yy of [0, h - 0.12]) { for (const a of [-1, 1]) { k.box(a * (X - 0.05), yy, 0, 0.1, 0.12, d - 0.1, 0.01); k.box(0, yy, a * (Z - 0.05), w - 0.1, 0.12, 0.1, 0.01); } }
    // Doors at one end: two leaves, four bars.
    k.mat(c, K.metal, 3); for (const a of [-1, 1]) k.box(a * w * 0.235, 0.14, Z - 0.03, w * 0.45, h - 0.28, 0.05, 0.015); k.mat(C.steel, K.metal); for (const a of [-0.34, -0.12, 0.12, 0.34]) { k.rod([a * w, 0.12, Z + 0.015], [a * w, h - 0.12, Z + 0.015], 0.02, 6); k.box(a * w + 0.05, h * 0.4, Z + 0.03, 0.18, 0.04, 0.025); }
    if (y < 1 || rng.chance(0.4)) { const ink: Rgb = [0.55, 0.52, 0.45], n = `${rng.pick(['CMP', 'MRD', 'RWK', 'COG', 'VRD'])} ${rng.int(100, 999)} ${rng.int(10, 99)}`; for (const a of [-1, 1]) k.at(a * (X + 0.004), 0, 0, () => { b.stencil(n, 0, h * 0.78, 0, 0.2, ink, d * 0.7); b.stencil(rng.pick(HAULS), 0, h * 0.5, 0, 0.34, ink, d * 0.8); }, (a * Math.PI) / 2); b.stencil(n, 0, h * 0.8, Z + 0.004, 0.11, ink, w * 0.8); }
  },
  crates(b, { w, d, h }) { const { rng } = b, n = w > 1.4 ? 2 : 1, e = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * e, two = i === 0 || rng.chance(0.6); crateBox(b, x, 0, 0, e * 0.95, two ? h * 0.55 : h, d * 0.94); if (two) crateBox(b, x + rng.range(-0.02, 0.02), h * 0.555, rng.range(-0.03, 0.03), e * 0.86, h * 0.44, d * 0.84); } },
  pallet(b, { w, d, h }) {
    const { k, rng } = b, c = rng.pick(TARPS);
    k.mat(TAN, K.metal); for (let i = 0; i < 5; i++) k.box(-w / 2 + (i + 0.5) * (w / 5), 0.09, 0, w / 5 - 0.03, 0.03, d); for (const s of [-1, 0, 1]) k.box(s * (w / 2 - 0.08), 0, 0, 0.1, 0.09, d);
    k.mat(c, K.leaf, 2).box(-0.02, 0.12, 0, w * 0.93, h * 0.62, d * 0.92, 0.09); k.box(0.05, 0.12 + h * 0.5, 0.03, w * 0.72, h * 0.37, d * 0.74, 0.13); k.mat([0.32, 0.22, 0.05], K.leaf);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(-w * 0.44 + (i / 5) * w * 0.86, 0.1, s * d * 0.468, 0.02, h * 0.62, 0.012); for (let i = 0; i < 3; i++) { k.box(-0.02, 0.24 + i * h * 0.18, 0, w * 0.95, 0.022, d * 0.94); } for (let i = 0; i < 4; i++) k.box(-w * 0.28 + i * w * 0.21, 0.13, 0.03, 0.022, h * 0.875, d * 0.76);
  },
  drums(b, { w, d, h }) { const { k, C, rng } = b, r = Math.min(0.31, d / 3.6), n = Math.max(2, Math.floor(w / (r * 2.05))); for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = -w / 2 + ((i + 0.5) * w) / n, z = (j - 0.5) * r * 2.1, c = rng.pick([C.trim, [0.07, 0.13, 0.18], [0.26, 0.22, 0.05], STEEL] as Rgb[]), H = h * rng.range(0.9, 1); k.mat(c, K.metal, i + j).at(x, 0, z, () => { k.lathe([[r * 0.96, 0], [r, 0.03], [r * 0.95, H * 0.32], [r, H * 0.35], [r * 0.95, H * 0.38], [r * 0.95, H * 0.65], [r, H * 0.68], [r * 0.95, H * 0.71], [r, H - 0.03], [r * 0.95, H], [r * 0.9, H - 0.03], [0, H - 0.03]], 16); k.mat(C.ink, K.metal).box(r * 0.5, H - 0.03, 0, 0.07, 0.03, 0.07, 0.01); }); if (j) b.stencil(rng.pick(['Coolant', 'Lamp oil', 'Soup', 'Grey water', 'Brine']), x, H * 0.52, z + r * 0.96, 0.07, [0.6, 0.57, 0.5], r); } },
  loader(b, { w, d, h }) {
    const { k, C } = b, y: Rgb = [0.42, 0.27, 0.03];
    k.mat(y, K.metal, 1).box(0, 0.3, -d * 0.18, w * 0.78, 0.7, d * 0.5, 0.08); k.box(0, 0.95, -d * 0.36, w * 0.7, 0.3, d * 0.16, 0.05); k.mat([0.42, 0.3, 0.04], K.hazard).box(0, 0.36, d * 0.08, w * 0.7, 0.3, 0.03); k.mat([0.025, 0.025, 0.027], K.leaf); for (const a of [-1, 1]) for (const z of [-0.36, 0.06]) k.at(a * w * 0.38, 0.3, z * d, () => k.lathe([[0, -0.12], [0.24, -0.12], [0.3, -0.08], [0.3, 0.08], [0.24, 0.12], [0, 0.12]], 18), 0, 0, Math.PI / 2);
    k.mat(C.ink, K.metal); for (const a of [-1, 1]) for (const z of [-0.36, 0.02]) k.box(a * w * 0.34, 0.95, z * d, 0.06, h - 0.98, 0.06); k.mat(y, K.metal).box(0, h - 0.06, -d * 0.17, w * 0.74, 0.06, d * 0.44, 0.02); k.mat(C.cloth, K.leaf).box(0, 0.98, -d * 0.2, 0.46, 0.12, 0.4, 0.04); k.box(0, 1.08, -d * 0.28, 0.44, 0.5, 0.1, 0.04); k.mat(STEEL, K.metal); for (const a of [-1, 1]) { k.box(a * w * 0.22, 0.1, d * 0.13, 0.09, h - 0.2, 0.1); k.box(a * w * 0.22, 0.12, d * 0.32, 0.13, 0.05, d * 0.34, 0.01); }
    for (const a of [-1, 1]) k.glow(WHITE, 9).box(a * w * 0.3, h - 0.18, d * 0.055, 0.14, 0.08, 0.03); b.lamp(now, 0, h - 0.2, d * 0.4, WHITE, 4, 4); b.stencil('Gladys', 0, 0.86, d * 0.074, 0.12, [0.05, 0.05, 0.05], 0.7);
  },
  walkway(b, { w, d }) {
    const { k, C } = b, a = d > w, L = a ? d : w, S = a ? w : d;
    k.fine = 11; k.mat(mix(C.floor, STEEL, 0.55), K.radiator).sheet([-w / 2, 0.15, d / 2], [w, 0, 0], [0, 0, -d], 0.7); k.mat(mix(C.floor, STEEL, 0.25), K.radiator, 1).sheet([-w / 2, 0, -d / 2], [w, 0, 0], [0, 0, d], 0.7); k.fine = 2; k.mat(C.trim, K.metal); for (const s of [-1, 1]) a ? k.box(s * (S / 2 - 0.03), -0.05, 0, 0.07, 0.21, L, 0.01) : k.box(0, -0.05, s * (S / 2 - 0.03), L, 0.21, 0.07, 0.01);
    k.mat(C.frame, K.metal); const n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) { const u = -L / 2 + 0.1 + (i / n) * (L - 0.2); a ? k.box(0, -0.14, u, S, 0.14, 0.1) : k.box(u, -0.14, 0, 0.1, 0.14, S); }
    for (let i = 0; i < n; i++) { const u = -L / 2 + ((i + 0.5) / n) * L; k.glow(C.lamp, 5).at(a ? 0 : u, -0.05, a ? u : 0, () => k.box(0, 0, 0, a ? 0.1 : 0.7, 0.04, a ? 0.7 : 0.1)); b.lamp(now, a ? 0 : u, -0.3, a ? u : 0, C.lamp, 5, 4.2); }
  },
  rail(b, { w, d, h }) { const { k, C } = b, a = d > w, L = a ? d : w, n = Math.max(1, Math.round(L / 1.4)), P = (u: number, y: number): [number, number, number] => (a ? [0, y, u] : [u, y, 0]); k.mat(C.steel, K.metal); for (let i = 0; i <= n; i++) { const q = P(-L / 2 + 0.03 + (i / n) * (L - 0.06), 0); k.box(q[0], 0, q[2], 0.045, h - 0.03, 0.045); } k.mat([0.42, 0.28, 0.04], K.metal).rod(P(-L / 2, h - 0.02), P(L / 2, h - 0.02), 0.032, 7); k.mat(C.steel, K.metal); for (const y of [0.35, 0.68]) k.rod(P(-L / 2, y), P(L / 2, y), 0.014, 5); },
  stairs(b, { w, d, h, solids }) {
    const { k, C } = b, n = solids.length, run = d / n, rise = h / n;
    for (let i = 0; i < n; i++) { const z = -d / 2 + (i + 0.5) * run, y = (i + 1) * rise; k.fine = 11; k.mat(mix(C.floor, STEEL, 0.5), K.radiator).box(0, y - 0.05, z, w - 0.1, 0.05, run + 0.03); k.fine = 2; k.mat([0.42, 0.28, 0.04], K.metal).box(0, y - 0.03, z - run / 2 - 0.012, w - 0.1, 0.034, 0.03); k.mat(C.ink, K.metal).box(0, y - rise, z + run / 2 - 0.02, w - 0.12, rise - 0.05, 0.02); }
    k.mat(C.trim, K.metal); for (const s of [-1, 1]) k.bar([s * (w / 2 - 0.03), 0, -d / 2 - 0.05], [s * (w / 2 - 0.03), h - 0.08, d / 2], 0.05, 0.24);
    // Lockers built in beneath, because space is space.
    k.mat(C.low, K.wall, 2); for (const s of [-1, 1]) for (let i = 1; i < n; i++) { const z = -d / 2 + i * run, x = s * (w / 2 - 0.08), y = i * rise - 0.12; if (y < 0.1) continue; s > 0 ? k.quad([x, 0, z + run], [x, 0, z], [x, y, z], [x, y, z + run]) : k.quad([x, 0, z], [x, 0, z + run], [x, y, z + run], [x, y, z]); }
  },
  'stair-rail'(b, { d, h }) { const { k, C } = b, H = h - 1.05, n = 5, y = (i: number) => (i / n) * H; k.mat(C.steel, K.metal); for (let i = 0; i <= n; i++) k.box(0, y(i), -d / 2 + 0.05 + (i / n) * (d - 0.1), 0.045, 1.02, 0.045); k.mat([0.42, 0.28, 0.04], K.metal).rod([0, 1.03, -d / 2], [0, H + 1.03, d / 2], 0.032, 7); k.mat(C.steel, K.metal); for (const q of [0.4, 0.72]) k.rod([0, q, -d / 2], [0, H + q, d / 2], 0.014, 5); },
  post(b, { w, d, h }) { const { k, C, rng } = b; k.mat(C.frame, K.metal, 1).box(0, 0, 0, w, h, d, 0.07); k.mat([0.42, 0.28, 0.04], K.hazard).box(0, 0.1, 0.012, w * 1.02, 0.9, d * 0.97, 0.07); k.mat(C.trim, K.metal).box(0, 1.95, 0.01, w * 1.03, 0.08, d * 0.98, 0.02); b.stencil(`${rng.int(1, 9)}${rng.pick(['A', 'B', 'C', 'D'])}`, 0, 1.55, d / 2 + 0.006, 0.24, [0.6, 0.57, 0.5], w * 0.7); k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.rod([s * (w / 2 + 0.02), 0, -d * 0.2], [s * (w / 2 + 0.02), h, -d * 0.2], 0.035, 7); },
  core(b, { w, h }) {
    const { k, C } = b, r = w / 2, hot: Rgb = b.C.mixed > 0.5 ? [1, 0.5, 0.16] : [0.45, 0.78, 1], y1 = h - 0.95;
    k.mat(C.frame, K.metal, 1).lathe([[r, 0], [r, 0.3], [r * 0.82, 0.42], [r * 0.82, 0.72], [r * 0.7, 0.8]], 12, { flat: true }); k.mat([0.42, 0.28, 0.04], K.hazard).at(0, 0.04, 0, () => k.lathe([[r * 1.005, 0], [r * 1.005, 0.2]], 12, { flat: true }));
    k.glow(hot, 7, K.engine).lathe([[r * 0.42, 0.78], [r * 0.3, 0.8 + (y1 - 0.8) * 0.3], [r * 0.3, 0.8 + (y1 - 0.8) * 0.7], [r * 0.42, y1 + 0.02]], 20); k.mat(C.frame, K.metal, 2).lathe([[r * 0.7, y1], [r * 0.86, y1 + 0.1], [r * 0.86, h - 0.35], [r, h - 0.25], [r, h]], 12, { flat: true });
    const n = Math.max(2, Math.round((y1 - 0.9) / 0.42)); for (let i = 0; i < n; i++) k.mat(i % 2 ? C.steel : C.trim, K.metal, i).at(0, 0.95 + ((i + 0.3) * (y1 - 0.95)) / n, 0, () => k.lathe([[r * 0.46, 0], [r * 0.64, 0.03], [r * 0.64, 0.14], [r * 0.46, 0.17]], 16));
    k.mat(C.frame, K.metal); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; k.box(Math.cos(a) * r * 0.76, 0.6, Math.sin(a) * r * 0.76, 0.12, y1 - 0.4, 0.12, 0.02); k.mat(i % 2 ? [0.3, 0.16, 0.07] : C.steel, K.metal).rod([Math.cos(a + 0.5) * r * 0.78, 0.7, Math.sin(a + 0.5) * r * 0.78], [Math.cos(a + 0.5) * r * 0.78, y1 + 0.1, Math.sin(a + 0.5) * r * 0.78], 0.04, 7); k.mat(C.frame, K.metal); }
    for (const a of [0.02, TAU / 4, TAU / 2, (TAU * 3) / 4]) b.lamp(now, Math.cos(a) * r * 1.15, (h - 0.2) * 0.5, Math.sin(a) * r * 1.15, hot, 5.5, 6); b.stencil('Warm', 0, 0.56, r * 0.84, 0.16, [0.6, 0.55, 0.45], 0.8);
  },
  turbine(b, { w, d, h }) {
    const { k, C } = b, r = Math.min(w * 0.46, h * 0.42), y = h - r - 0.02;
    k.mat(C.low, K.metal, 1); for (const s of [-1, 1]) k.box(0, 0, s * d * 0.3, w * 0.94, y, d * 0.16, 0.05); k.mat(mix(C.wall, C.steel, 0.4), K.metal, 2).at(0, y, 0, () => k.lathe([[0, -d * 0.5], [r * 0.7, -d * 0.48], [r * 0.95, -d * 0.4], [r, -d * 0.2], [r, d * 0.24], [r * 0.86, d * 0.34], [r * 0.86, d * 0.46], [r * 0.6, d * 0.46], [r * 0.2, d * 0.34], [0, d * 0.34]], 22), 0, Math.PI / 2);
    k.mat(C.trim, K.metal); for (const q of [-0.2, 0.02, 0.24]) k.at(0, y, q * d, () => k.lathe([[r * 1.0, -0.05], [r * 1.07, -0.03], [r * 1.07, 0.03], [r * 1.0, 0.05]], 22), 0, Math.PI / 2); k.mat(C.frame, K.metal); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.bar([Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, -d * 0.4], [Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, -d * 0.44], 0.05, 0.12); }
    k.mat(C.ink, K.metal).box(w * 0.4, 0.75, 0, 0.12, 0.34, 0.5, 0.02); k.at(w * 0.465, 0.93, 0, () => b.screen(0, 0, 0, 0.42, 0.24, 6), Math.PI / 2); k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.rod([s * w * 0.35, y, -d * 0.1], [s * w * 0.35, 0.05, -d * 0.1], 0.06, 8); b.lamp(now, w * 0.75, 1.1, 0, C.tone, 1.6, 2.4);
  },
  gen(b, { w, d, h }) { const { k, C } = b; k.mat(b.rng.pick([C.low, C.trim, mix(C.wall, C.low, 0.5)]), K.metal, 1).box(0, 0.08, 0, w, h - 0.14, d, 0.06); k.mat(C.ink, K.metal).box(0, 0, 0, w * 0.96, 0.09, d * 0.94); k.mat(C.ink, K.radiator); for (const s of [-1, 1]) k.box(-w * 0.14, 0.24, s * (d / 2 - 0.02), w * 0.6, h * 0.5, 0.06, 0.012); k.mat(C.steel, K.metal); k.box(w * 0.32, h - 0.3, d / 2, w * 0.26, 0.2, 0.05, 0.01); for (const [i, c] of [GREEN, AMBER, RED].entries()) k.glow(c, i ? 1 : 4).box(w * 0.32 - 0.07 + i * 0.07, h - 0.22, d / 2 + 0.028, 0.035, 0.035, 0.008); k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.at(s * w * 0.25, h - 0.06, 0, () => k.lathe([[0.13, 0], [0.13, 0.04], [0.06, 0.06], [0, 0.06]], 12)); },
  crusher(b, { w, d, h }) { const { k, C } = b; k.mat(mix(C.trim, C.low, 0.4), K.metal, 1).box(0, 0, 0, w, h * 0.42, d, 0.1); k.mat(C.frame, K.metal, 2).box(0, h * 0.42, 0, w * 0.7, h * 0.3, d * 0.7, 0.06); k.mat(C.low, K.metal, 3).at(0, h * 0.7, 0, () => k.lathe([[w * 0.32, 0], [w * 0.66, h * 0.3], [w * 0.6, h * 0.3], [w * 0.28, 0.05]], 4, { flat: true, a0: TAU / 8, a1: TAU + TAU / 8 })); k.mat([0.42, 0.28, 0.04], K.hazard); for (const s of [-1, 1]) { k.box(0, 0.12, s * d * 0.5, w * 0.9, 0.35, 0.03); k.box(s * w * 0.5, 0.12, 0, 0.03, 0.35, d * 0.9); } b.stencil('No arms, legs or elbows', 0, h * 0.32, d / 2 + 0.008, 0.16, [0.6, 0.57, 0.5], w * 0.85); k.mat(C.ink, K.metal).box(w * 0.3, 0.75, d / 2, 0.4, 0.5, 0.1, 0.02); k.glow(RED, 5).box(w * 0.3, 0.92, d / 2 + 0.055, 0.12, 0.12, 0.02, 0.01); },
  hopper(b, { w, d, h }) {
    const { k, C, rng } = b, t = 0.16;
    k.mat(mix(C.trim, C.low, 0.55), K.metal, 1); for (const s of [-1, 1]) { k.box(s * (w / 2 - t / 2), 0, 0, t, h, d, 0.03); k.box(0, 0, s * (d / 2 - t / 2), w - t, h, t, 0.03); } k.mat(C.frame, K.metal); const n = Math.max(2, Math.round(d / 1.5)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.box(s * (w / 2 - 0.005), 0, -d / 2 + 0.1 + (i / n) * (d - 0.2), 0.05, h - 0.05, 0.13, 0.01); k.mat([0.42, 0.28, 0.04], K.hazard); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.0), h - 0.24, 0, 0.012, 0.14, d * 0.98);
    const ores: Rgb[] = [[0.13, 0.09, 0.07], [0.19, 0.12, 0.07], [0.09, 0.085, 0.09], [0.22, 0.15, 0.09]], m = Math.round(w * d * 5); for (let i = 0; i < m; i++) { const x = rng.range(-1, 1), z = rng.range(-1, 1), q = rng.range(0.12, 0.34), top = h - 0.22 + 0.55 * (1 - x * x) * (1 - z * z); k.mat(rng.chance(0.05) ? [0.1, 0.3, 0.36] : rng.pick(ores), K.leaf, i).at(x * (w / 2 - 0.3), top - q * 0.4, z * (d / 2 - 0.3), () => k.ball(0, 0, 0, q, 5, q * rng.range(0.6, 0.9)), rng.range(0, 6), rng.range(0, 1)); } k.mat(ores[2]!, K.leaf).box(0, h - 0.35, 0, w - 0.3, 0.05, d - 0.3);
  },
  cart(b, { w, d, h }) { const { k, C, rng } = b; k.mat(mix(C.trim, STEEL, 0.4), K.metal, 1).at(0, 0.3, 0, () => { k.lathe([[w * 0.45, 0], [w * 0.68, h - 0.36], [w * 0.62, h - 0.36], [w * 0.42, 0.05]], 4, { flat: true, a0: TAU / 8, a1: TAU + TAU / 8 }); }); k.box(0, 0.24, 0, w * 0.7, 0.1, d * 0.96, 0.03); k.box(0, 0.3, 0, w * 0.86, h - 0.42, d * 0.9, 0.12); k.mat([0.03, 0.03, 0.032], K.metal); for (const s of [-1, 1]) for (const q of [-1, 1]) k.at(s * w * 0.36, 0.17, q * d * 0.33, () => k.lathe([[0, -0.05], [0.17, -0.05], [0.17, 0.05], [0, 0.05]], 14), 0, 0, Math.PI / 2); for (let i = 0; i < 26; i++) k.mat(rng.pick([[0.13, 0.09, 0.07], [0.2, 0.14, 0.09]] as Rgb[]), K.leaf, i).ball(rng.range(-0.4, 0.4) * w, h - 0.14 + rng.range(0, 0.12), rng.range(-0.4, 0.4) * d, rng.range(0.1, 0.2), 5); },
};


export function drawPiece(b: Build, p: Piece) {
  now = p;
  if (p.t.startsWith('crate-')) BODY[p.t.slice(6) as CrateKind](b, p);
  else DRAW[p.t]?.(b, p);
}

// ------------------------------------------------------------ things that open

/** A lid or door drawn about its own hinge, and how far it swings. */
export interface Lid { hinge: [number, number, number]; axis: 'x' | 'y'; swing: number; draw: Draw }
const GOLD: Rgb = [0.5, 0.34, 0.08];
/** An open-topped tub with something in it. */
const tub = (b: Build, w: number, h: number, d: number, c: Rgb) => { const { k, C } = b, t = 0.05; k.mat(c, K.metal, 2); for (const s of [-1, 1]) { k.box(s * (w / 2 - t / 2), 0, 0, t, h, d, 0.015); k.box(0, 0, s * (d / 2 - t / 2), w - t, h, t, 0.015); } k.mat(C.ink, K.metal).box(0, 0.02, 0, w - t * 2, 0.05, d - t * 2); };
const BODY: Record<CrateKind, Draw> = {
  cargo(b, { w, d, h }) {
    const { k, C, rng } = b, H = h * 0.8, c = mix(C.trim, C.low, 0.35);
    tub(b, w, H, d, c); k.mat(C.ink, K.metal); for (const s of [-1, 1]) { k.box(s * w * 0.34, 0, 0, 0.07, H - 0.02, d + 0.02, 0.01); } k.mat(C.steel, K.metal).box(0, H - 0.16, d / 2 + 0.01, 0.2, 0.12, 0.04, 0.01); k.glow(AMBER, 5).box(0, H - 0.11, d / 2 + 0.034, 0.07, 0.03, 0.006); b.stencil(rng.pick(['Probably cargo', 'Yours now', 'Supplies', 'Handle nicely']), 0, H * 0.4, d / 2 + 0.006, 0.1, [0.6, 0.57, 0.5], w * 0.5);
    for (let i = 0; i < 5; i++) k.mat(rng.pick([...TARPS, GOLD, C.cloth]), K.metal, i).box(-w * 0.36 + i * w * 0.18, H * 0.2, rng.range(-0.08, 0.08), w * 0.15, H * rng.range(0.35, 0.65), d * 0.5, 0.02); k.glow(AMBER, 3).box(0, H - 0.05, -d / 2 + 0.06, w * 0.8, 0.02, 0.01);
  },
  arms(b, { w, d, h }) {
    const { k, C } = b, H = h * 0.78;
    tub(b, w, H, d, mix(TARPS[0]!, C.low, 0.3)); k.mat([0.42, 0.28, 0.04], K.hazard).box(0, H * 0.62, 0, w * 1.005, 0.08, d * 1.012); k.mat(C.steel, K.metal); for (const s of [-1, 1]) { k.box(s * w * 0.3, H - 0.17, d / 2 + 0.01, 0.1, 0.13, 0.04, 0.01); k.box(s * (w / 2 + 0.015), H * 0.45, 0, 0.03, 0.04, 0.24, 0.01); } k.glow(RED, 5).box(0, H - 0.1, d / 2 + 0.012, 0.12, 0.03, 0.008); b.stencil('Arms. Not the hugging kind', 0, H * 0.32, d / 2 + 0.006, 0.09, [0.6, 0.57, 0.5], w * 0.8);
    k.mat([0.03, 0.03, 0.03], K.leaf).box(0, H * 0.6, 0, w - 0.12, 0.08, d - 0.12); for (const s of [-1, 1]) { k.mat(s > 0 ? STEEL : [0.07, 0.07, 0.075], K.metal).box(s * 0.1, H * 0.6 + 0.08, s * d * 0.18, w * 0.42, 0.07, 0.11, 0.015); k.rod([s * 0.1 - w * 0.2, H * 0.6 + 0.12, s * d * 0.18], [s * 0.1 - w * 0.4, H * 0.6 + 0.12, s * d * 0.18], 0.016, 7); k.mat(C.trim, K.metal).box(s * 0.1 + w * 0.15, H * 0.6 + 0.08, s * d * 0.18, 0.12, 0.075, 0.08, 0.01); }
  },
  locker(b, { w, d, h }) { const { k, C, rng } = b, t = 0.04, c = mix(C.wall, C.trim, 0.3); k.mat(c, K.metal, 1); for (const s of [-1, 1]) k.box(s * (w / 2 - t / 2), 0, -0.02, t, h, d - 0.04, 0.01); k.box(0, 0, -d / 2 + 0.03, w - t, h, 0.04); k.box(0, h - t, -0.02, w - t, t, d - 0.05); k.box(0, 0, -0.02, w - t, 0.08, d - 0.05); k.mat(C.steel, K.metal).box(0, h * 0.8, -0.03, w - 0.1, 0.025, d - 0.12); k.box(0, h * 0.28, -0.03, w - 0.1, 0.025, d - 0.12); k.glow(AMBER, 5).box(0, h - 0.07, 0.05, w * 0.6, 0.02, 0.03); k.mat(C.cloth, K.leaf).box(-w * 0.16, h * 0.4, -0.02, 0.18, h * 0.37, 0.24, 0.06); k.mat(TARPS[2]!, K.leaf).box(w * 0.12, h * 0.45, -0.02, 0.2, h * 0.32, 0.22, 0.06); for (let i = 0; i < 3; i++) k.mat(rng.pick([...TARPS, GOLD]), K.metal, i).box(-w * 0.26 + i * w * 0.26, h * 0.28 + 0.025, 0, w * 0.2, 0.16, d * 0.5, 0.02); k.mat([0.45, 0.43, 0.4], K.metal).ball(0, h * 0.8 + 0.14, -0.02, 0.12, 12); },
  safe(b, { w, d, h }) { const { k, C } = b, t = 0.09, c = mix(C.ink, C.low, 0.5); k.mat(c, K.metal, 1); for (const s of [-1, 1]) k.box(s * (w / 2 - t / 2), 0.04, -0.03, t, h - 0.04, d - 0.06, 0.02); k.box(0, 0.04, -d / 2 + 0.06, w - t, h - 0.04, 0.09); k.box(0, h - t, -0.03, w - t, t, d - 0.06, 0.02); k.box(0, 0.04, -0.03, w - t, t, d - 0.06, 0.02); k.mat(C.steel, K.metal).box(0, h * 0.52, -0.03, w - 0.2, 0.02, d - 0.2); k.glow(AMBER, 5).box(0, h - t - 0.02, 0.05, w * 0.5, 0.015, 0.03); for (let i = 0; i < 8; i++) k.mat(GOLD, K.metal).box(-0.16 + (i % 4) * 0.1, h * 0.54 + Math.floor(i / 4) * 0.045, 0.02, 0.08, 0.04, 0.16, 0.008); k.mat([0.42, 0.4, 0.34], K.metal).box(0, 0.14, 0, 0.36, 0.09, 0.26, 0.01); k.mat(C.cloth, K.metal).box(0.02, 0.23, 0, 0.3, 0.03, 0.22, 0.006); },
};
export function lidOf(p: Piece): Lid {
  const { w, d, h } = p;
  switch (p.t) {
    case 'crate-cargo': return { hinge: [0, h * 0.8, -d / 2], axis: 'x', swing: -1.75, draw: (b) => { const { k, C } = b; k.mat(mix(C.trim, C.ink, 0.25), K.metal, 3).box(0, 0, d / 2, w + 0.02, h * 0.19, d + 0.02, 0.05); k.mat(C.ink, K.metal); for (const s of [-1, 1]) k.box(s * w * 0.34, 0.0, d / 2, 0.07, h * 0.2, d + 0.035, 0.02); k.box(0, h * 0.18, d / 2, 0.34, 0.03, 0.05, 0.012); } };
    case 'crate-arms': return { hinge: [0, h * 0.78, -d / 2], axis: 'x', swing: -1.7, draw: (b) => { const { k, C } = b; k.mat(mix(TARPS[0]!, C.ink, 0.35), K.metal, 3).box(0, 0, d / 2, w + 0.02, h * 0.2, d + 0.02, 0.05); k.mat(C.steel, K.metal); for (const s of [-1, 1]) k.box(s * w * 0.3, 0.005, d / 2, 0.06, h * 0.2, d + 0.03, 0.01); } };
    case 'crate-locker': return { hinge: [-w / 2 + 0.02, 0, d / 2 - 0.04], axis: 'y', swing: -1.9, draw: (b) => { const { k, C } = b; door(b, w / 2 - 0.02, 0.05, 0, w - 0.04, h - 0.08, mix(C.wall, C.trim, 0.45)); k.glow(AMBER, 5).box(w * 0.82, h * 0.56, 0.03, 0.04, 0.03, 0.008); b.stencil(b.rng.pick(['Private', 'Lost property', 'Mine', 'Ours']), w * 0.42, h * 0.7, 0.024, 0.09, [0.6, 0.57, 0.5], w * 0.6); } };
    default: return { hinge: [-w / 2 + 0.02, 0.06, d / 2 - 0.05], axis: 'y', swing: -1.8, draw: (b) => { const { k, C } = b, W = w - 0.04, H = h - 0.08; k.mat(mix(C.ink, C.steel, 0.35), K.metal, 2).box(W / 2, 0, 0, W, H, 0.08, 0.02); k.mat(C.steel, K.metal).at(W * 0.42, H * 0.52, 0.04, () => { k.lathe([[0.13, 0], [0.13, 0.03], [0.1, 0.045], [0, 0.045]], 20); for (let i = 0; i < 3; i++) k.at(0, 0.05, 0, () => k.box(0, 0, 0, 0.3, 0.025, 0.03, 0.008), (i / 3) * Math.PI); }, 0, Math.PI / 2); k.mat(C.ink, K.metal).box(W * 0.78, H * 0.44, 0.045, 0.1, 0.18, 0.02); for (let i = 0; i < 6; i++) k.glow(GREEN, 1.6).box(W * 0.78 - 0.022 + (i % 2) * 0.044, H * 0.46 + Math.floor(i / 2) * 0.05, 0.058, 0.025, 0.025, 0.004); b.stencil('Nothing in here', W * 0.5, H * 0.86, 0.043, 0.06, [0.5, 0.47, 0.4], W * 0.8); } };
  }
}
