import type { Rgb } from '../../core/math';
import { K, type Kit } from '../stationkit';

/** What the city puts out for strangers: the stand at a port with a taxi beside it, and the signposts where one ward ends and the next begins. */
const IRON: Rgb = [0.035, 0.045, 0.04], BRASS: Rgb = [0.5, 0.34, 0.12], CREAM: Rgb = [0.62, 0.56, 0.42];

/** A round stand with a striped roof, a counter to the front (+z) and the ward's own colour on it. Its plates go on by themselves. */
export function stand(k: Kit, coat: Rgb, trim: Rgb) {
  k.mat([0.3, 0.28, 0.25], K.tile).lathe([[0, 0], [3.5, 0], [3.5, 0.1], [3.3, 0.14], [0, 0.14]], 32);
  // The back half is a wall of cupboards, and the front half a counter with a gap at one side.
  k.at(0, 0.14, 0, () => {
    for (let i = 0; i < 9; i++) { const a = Math.PI + (Math.PI * (i + 0.5)) / 9; k.at(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9, () => { k.mat(coat).box(0, 0, 0, 0.67, 2.5, 0.12, 0.02); k.mat(trim).box(0, 0.16, 0.07, 0.5, 0.9, 0.02, 0.01); k.box(0, 1.2, 0.07, 0.5, 1.1, 0.02, 0.01); k.mat([0.08, 0.07, 0.06], K.glass).box(0, 1.25, 0.085, 0.4, 1, 0.015); }, Math.PI / 2 - a); }
    for (let i = 1; i < 8; i++) { const a = (Math.PI * (i + 0.5)) / 9, x = Math.cos(a) * 1.9, z = Math.sin(a) * 1.9, r = Math.PI / 2 - a; k.at(x, 0, z, () => { k.mat(coat).box(0, 0, 0, 0.7, 0.98, 0.1, 0.02); k.mat(trim).box(0, 0.14, 0.06, 0.5, 0.66, 0.02, 0.01); k.mat([0.16, 0.08, 0.04], K.deck).box(0, 0.98, 0.02, 0.76, 0.06, 0.46, 0.02); }, r); }
  });
  for (const a of [0.18, 0.82, 1.18, 1.82]) k.mat(BRASS).at(Math.cos(a * Math.PI) * 2.05, 0.14, Math.sin(a * Math.PI) * 2.05, () => k.lathe([[0.09, 0], [0.09, 0.1], [0.045, 0.16], [0.045, 2.5], [0.1, 2.6]], 10));
  // The roof, in two colours, twelve panels, with a fringe of scallops.
  const N = 16; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, p = (t: number, r: number, y: number): [number, number, number] => [Math.cos(t) * r, y, Math.sin(t) * r]; k.mat(i % 2 ? coat : CREAM, K.leaf); k.quad(p(b, 2.75, 2.78), p(a, 2.75, 2.78), p(a, 0.55, 3.75), p(b, 0.55, 3.75)); k.quad(p(a, 2.75, 2.78), p(b, 2.75, 2.78), p(b, 0.55, 3.72), p(a, 0.55, 3.72)); const m = (a + b) / 2; k.tri(p(b, 2.75, 2.78), p(m, 2.77, 2.42), p(a, 2.75, 2.78)); k.tri(p(a, 2.74, 2.78), p(m, 2.76, 2.42), p(b, 2.74, 2.78)); }
  k.mat(BRASS).at(0, 3.6, 0, () => k.lathe([[0.6, 0], [0.6, 0.16], [0.2, 0.3], [0.07, 0.5], [0.07, 2.35], [0, 2.4]], 16)); for (const r of [0, Math.PI / 2]) k.at(0, 0, 0, () => { for (const q of [-1.27, 1.27]) for (const y of [4.68, 5.08]) k.box(0, y, q, 2.6, 0.05, 0.06, 0.01); k.box(0, 4.66, 0, 2.6, 0.05, 0.05); }, r); k.glow([1, 0.72, 0.38], 6).ball(0, 6.1, 0, 0.17, 12);
  k.glow([1, 0.7, 0.36], 5).at(0, 2.5, 0.2, () => k.lathe([[0, 0], [0.2, 0.05], [0.24, 0.2], [0, 0.26]], 12)); k.mat(BRASS).rod([0, 2.72, 0.2], [0, 3.6, 0.1], 0.015, 5);
  // Leaflets, in their rack; and somebody's tea.
  for (let i = 0; i < 4; i++) k.mat(([[0.6, 0.5, 0.3], [0.5, 0.12, 0.08], [0.1, 0.3, 0.3], [0.5, 0.4, 0.1]] as Rgb[])[i]!, K.leaf).at(-0.75 + i * 0.24, 1.2, 1.78, () => k.box(0, 0, 0, 0.18, 0.28, 0.02), 0, -0.3); k.mat([0.6, 0.6, 0.58], K.tile).at(0.9, 1.18, 1.62, () => k.lathe([[0.035, 0], [0.05, 0.09], [0.042, 0.09], [0.03, 0.02], [0, 0.02]], 10));
}
/** A town taxi, tall enough for a hat, with a lamp on its roof. Front is +z. */
export function taxi(k: Kit, band: Rgb) {
  const body: Rgb = [0.5, 0.3, 0.02], dark: Rgb = [0.02, 0.02, 0.025]; k.mat(body, K.hull).loft([[[-0.8, 0.4, 2.25], [0.8, 0.4, 2.25], [0.7, 0.88, 2.25], [-0.7, 0.88, 2.25]], [[-0.92, 0.32, 1.5], [0.92, 0.32, 1.5], [0.84, 1.04, 1.5], [-0.84, 1.04, 1.5]], [[-0.95, 0.32, 0.7], [0.95, 0.32, 0.7], [0.92, 1.1, 0.7], [-0.92, 1.1, 0.7]], [[-0.95, 0.32, -1.7], [0.95, 0.32, -1.7], [0.92, 1.1, -1.7], [-0.92, 1.1, -1.7]], [[-0.8, 0.44, -2.2], [0.8, 0.44, -2.2], [0.78, 0.98, -2.2], [-0.78, 0.98, -2.2]]], { caps: true });
  k.mat(dark, K.glass).box(0, 1.1, -0.52, 1.66, 0.58, 2.2, 0.12); k.mat(body, K.hull).box(0, 1.66, -0.55, 1.72, 0.12, 2.3, 0.05); for (const s of [-1, 1]) for (const z of [0.52, -0.5, -1.56]) k.box(s * 0.82, 1.08, z, 0.07, 0.62, 0.09);
  for (const s of [-1, 1]) { k.mat(band).box(s * 0.945, 0.86, -0.5, 0.02, 0.1, 2.4); for (let i = 0; i < 12; i++) k.mat(i % 2 ? CREAM : dark).box(s * 0.958, 0.74, -1.55 + i * 0.2, 0.012, 0.1, 0.2); k.glow([1, 0.9, 0.66], 6).at(s * 0.58, 0.72, 2.26, () => k.lathe([[0, 0], [0.13, 0], [0.13, 0.04], [0, 0.05]], 14), 0, Math.PI / 2); k.glow([1, 0.06, 0.04], 2.4).box(s * 0.62, 0.72, -2.21, 0.22, 0.1, 0.03); for (const z of [1.42, -1.42]) k.mat([0.03, 0.03, 0.03], K.leaf).at(s * 0.82, 0.34, z, () => { k.lathe([[0, -0.11], [0.34, -0.11], [0.34, 0.11], [0, 0.11]], 18); k.mat([0.5, 0.48, 0.44]).lathe([[0, -0.13], [0.17, -0.13], [0.17, 0.13], [0, 0.13]], 12); }, 0, 0, Math.PI / 2); }
  k.mat([0.5, 0.48, 0.44]).box(0, 0.36, 2.28, 1.7, 0.1, 0.1, 0.03); k.box(0, 0.38, -2.24, 1.6, 0.1, 0.1, 0.03); for (let i = 0; i < 6; i++) k.box(-0.35 + i * 0.14, 0.5, 2.27, 0.04, 0.3, 0.04); k.glow([1, 0.8, 0.4], 4).box(0, 1.8, -0.3, 0.6, 0.2, 0.22, 0.05);
}
/** The arms of a signpost: how high, how long, and the way each points (+x is a turn of nought). */
export interface Arm { y: number; w: number; h: number; a: number }
export const armsOf = (to: readonly (readonly [x: number, z: number])[], big: readonly boolean[]): Arm[] => { let y = 3.5; return to.map(([x, z], i) => { const h = big[i] ? 0.44 : 0.34, r = { y, w: big[i] ? 2.7 : 2.2, h, a: Math.atan2(-z, x) }; y -= h + 0.14; return r; }); };
export function signpost(k: Kit, arms: readonly Arm[], tints: readonly Rgb[]) {
  k.mat(IRON).lathe([[0.24, 0], [0.24, 0.12], [0.15, 0.3], [0.1, 0.5], [0.075, 0.6], [0.065, 4.05], [0.12, 4.1], [0.12, 4.16], [0.03, 4.24]], 14); k.mat(BRASS).ball(0, 4.34, 0, 0.11, 12); for (const y of [0.56, 2.1]) k.at(0, y, 0, () => k.lathe([[0.1, 0], [0.12, 0.03], [0.1, 0.06]], 14));
  arms.forEach((m, i) => k.at(0, m.y, 0, () => { const x0 = 0.07, x1 = m.w, h = m.h; k.mat(tints[i]!).box((x0 + x1) / 2, -h / 2, 0, x1 - x0, h, 0.05, 0.01); k.tri([x1, -h / 2, 0.025], [x1 + h * 0.5, 0, 0], [x1, h / 2, 0.025]); k.tri([x1, h / 2, -0.025], [x1 + h * 0.5, 0, 0], [x1, -h / 2, -0.025]); k.tri([x1, h / 2, 0.025], [x1 + h * 0.5, 0, 0], [x1, h / 2, -0.025]); k.tri([x1, -h / 2, -0.025], [x1 + h * 0.5, 0, 0], [x1, -h / 2, 0.025]); k.mat(BRASS).box(0.09, -h / 2 - 0.03, 0, 0.1, h + 0.06, 0.12, 0.02); }, m.a));
}
