import type { Rgb } from '../../core/math';
import { BULB, CREAM, GOLD, IRON, PINK, RED, TEAL, WHITE } from '../../universe/capital/pleasure/forms';
import { K, type Kit } from '../stationkit';
/** The Back Row: dodgems, a ghost train's carts and its ghosts, a thing to hit with a hammer, and hats to knock off. */
const TAU = Math.PI * 2; type P = [number, number, number];
export function dodgem(k: Kit, c: Rgb = WHITE) {
  k.mat([0.05, 0.05, 0.055], K.leaf); const n = 16, q = (i: number, r: number, y: number): P => { const a = (i / n) * TAU; return [Math.sin(a) * 0.78 * r, y, Math.cos(a) * 1.15 * r]; }; for (let i = 0; i < n; i++) { k.mat([0.05, 0.05, 0.055], K.leaf).rod(q(i, 1.08, 0.3), q(i + 1, 1.08, 0.3), 0.13, 6); k.mat(c, K.paint); k.quad(q(i, 1.02, 0.14), q(i + 1, 1.02, 0.14), q(i + 1, 0.94, 0.62), q(i, 0.94, 0.62)); k.quad(q(i, 0.94, 0.62), q(i + 1, 0.94, 0.62), q(i + 1, 0.72, 0.66), q(i, 0.72, 0.66)); }
  k.mat(c, K.paint).ball(0, 0.56, 0.72, 0.42, 10, 0.2); k.mat(RED, K.leaf).box(0, 0.24, -0.1, 0.9, 0.16, 0.6, 0.04); k.box(0, 0.4, -0.5, 1, 0.55, 0.14, 0.05); k.mat(GOLD, K.metal); k.rod([0, 0.62, 0.55], [0, 0.86, 0.34], 0.03, 6); k.rod([-0.2, 0.86, 0.34], [0.2, 0.86, 0.34], 0.025, 6); k.mat(IRON, K.metal).rod([0, 0.6, -0.8], [0, 4.9, -0.95], 0.025, 5); k.glow([0.5, 0.8, 1], 9).ball(0, 4.95, -0.95, 0.07, 6); for (const s of [-1, 1]) k.glow(BULB, 5).ball(s * 0.36, 0.55, 0.98, 0.09, 7);
}
/** A cart for the ghost train: a bath, more or less. */
export function cart(k: Kit) { k.mat([0.13, 0.05, 0.17], K.paint).box(0, 0.25, 0, 1.5, 0.5, 2, 0.1); k.box(0, 0.6, -0.92, 1.5, 0.85, 0.18, 0.08); for (const s of [-1, 1]) k.box(s * 0.7, 0.6, -0.1, 0.12, 0.36, 1.7, 0.05); k.mat([0.34, 0.9, 0.3], K.paint); for (const s of [-1, 1]) k.ball(s * 0.3, 0.72, 1.02, 0.16, 9); k.mat([0.02, 0.02, 0.02], K.paint); for (const s of [-1, 1]) k.ball(s * 0.26, 0.74, 1.15, 0.06, 6); k.mat(CREAM, K.paint); for (let i = -3; i <= 3; i++) k.tri([i * 0.16 - 0.07, 0.5, 1.02], [i * 0.16 + 0.07, 0.5, 1.02], [i * 0.16, 0.34, 1.04]); k.glow([0.5, 1, 0.3], 4).ball(0, 1.5, -0.95, 0.08, 6); }
/** One of six. A sheet, two holes, and a badge with its name on it. It hangs from y 0. */
const SHEET: readonly { c: Rgb; w: number; h: number }[] = [{ c: [0.45, 0.95, 0.65], w: 1, h: 1 }, { c: [1, 0.5, 0.62], w: 0.9, h: 0.96 }, { c: [0.72, 0.55, 1], w: 1.06, h: 0.9 }, { c: [1, 0.74, 0.34], w: 0.86, h: 1.22 }, { c: [0.4, 0.75, 1], w: 0.8, h: 0.56 }, { c: [0.8, 0.95, 0.3], w: 1.36, h: 0.94 }];
/** Six on the payroll, each with something of their own: Gerald, Pauline with a bow, the other Pauline with spectacles, Mr Oakes in a bowler, the short one, and the one who does the laugh. */
export function ghost(k: Kit, badge = true, who = 0) {
  const n = 14, { c, w, h } = SHEET[who % SHEET.length]!;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (t: number, j: number): P => { const r = [0.02, 0.3, 0.4, 0.62][j]! * w, y = [-0.1, -0.26, -0.8, -1.9][j]! * h + (j === 3 ? 0.12 * Math.sin(t * 5) : 0); return [Math.sin(t) * r, y, Math.cos(t) * r]; }; for (let j = 0; j < 3; j++) { k.glow(c, 0.8).quad(p(a, j), p(a, j + 1), p(b, j + 1), p(b, j)); k.quad(p(a, j), p(b, j), p(b, j + 1), p(a, j + 1)); } }
  const e = who === 4 ? 1.5 : 1; k.mat([0, 0, 0], K.leaf); for (const s of [-1, 1]) k.ball(s * 0.12 * w, -0.46 * h, 0.33 * w, 0.07 * e, 7, 0.1 * e);
  if (who === 5) { k.ball(0, -0.72 * h, 0.4 * w, 0.24, 9, 0.16); k.mat(CREAM, K.leaf).box(0, -0.66 * h, 0.44 * w + 0.12, 0.3, 0.06, 0.1, 0.01); } else k.ball(0, -0.68 * h, 0.38 * w, 0.07 * e, 7, 0.12);
  if (who === 1) { k.mat(RED, K.leaf); for (const s of [-1, 1]) k.ball(s * 0.17, -0.1, 0.06, 0.13, 8, 0.1); k.ball(0, -0.1, 0.08, 0.06, 7); }
  if (who === 2) { k.mat(GOLD, K.metal); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, b = ((i + 1) / 10) * TAU; k.rod([s * 0.14 + Math.sin(a) * 0.12, -0.46 * h + Math.cos(a) * 0.12, 0.43], [s * 0.14 + Math.sin(b) * 0.12, -0.46 * h + Math.cos(b) * 0.12, 0.43], 0.016, 4); } k.rod([-0.03, -0.44, 0.43], [0.03, -0.44, 0.43], 0.016, 4); }
  if (who === 3) { k.mat([0.03, 0.03, 0.035], K.leaf).rod([0, -0.2, 0], [0, -0.17, 0], 0.36, 16); k.ball(0, -0.1, 0, 0.25, 12, 0.22); for (const s of [-1, 1]) k.rod([0, -0.72, 0.37], [s * 0.2, -0.78, 0.33], 0.045, 6, 0.01); }
  if (badge) k.mat(GOLD, K.metal).box(0.2 * w, -1.05 * h, 0.46 * w, 0.22, 0.12, 0.03, 0.01);
  for (const s of [-1, 1]) k.glow(c, 0.8).rod([s * 0.34 * w, -0.8 * h, 0.1], [s * 0.8 * w, -0.55 * h, 0.45], 0.13, 7, 0.05);
}
/** A hat on a wooden head. */
export function dummy(k: Kit, c: Rgb) { k.mat([0.55, 0.36, 0.2], K.deck).rod([0, 0, 0], [0, 0.5, 0], 0.05, 6); k.ball(0, 0.72, 0, 0.23, 12, 0.28); k.mat([0.05, 0.03, 0.02], K.paint); for (const s of [-1, 1]) k.ball(s * 0.08, 0.78, 0.2, 0.03, 5); k.rod([-0.13, 0.67, 0.2], [0.13, 0.67, 0.2], 0.035, 6); void c; }
export function topper(k: Kit, c: Rgb) { k.mat(c, K.leaf).rod([0, 0, 0], [0, 0.03, 0], 0.34, 16); k.rod([0, 0.03, 0], [0, 0.36, 0], 0.2, 14, 0.23); k.mat(GOLD, K.leaf).rod([0, 0.04, 0], [0, 0.1, 0], 0.208, 14); }
/** What one hits with a hammer to find out how strong one is allowed to be. It looks along +z. */
export function striker(k: Kit) { k.mat(RED, K.paint).box(0, 0, 0, 1.5, 0.3, 0.9, 0.05); k.mat(CREAM, K.paint).box(0, 0.3, 0, 0.8, 8, 0.24, 0.04); for (let i = 0; i < 8; i++) { k.mat(i % 2 ? TEAL : PINK, K.paint).box(0, 0.5 + i * 0.95, 0.13, 0.62, 0.8, 0.04, 0.01); k.glow(BULB, 4); for (const s of [-1, 1]) k.ball(s * 0.44, 0.6 + i * 0.95, 0.05, 0.08, 6); } k.mat(GOLD, K.metal).ball(0, 8.7, 0, 0.5, 14, 0.42); k.mat([0.06, 0.06, 0.06], K.leaf).rod([0, 0.16, 1.3], [0, 0.4, 1.3], 0.34, 14); k.mat(RED, K.paint).box(0, 0.06, 0.9, 0.5, 0.12, 1.2, 0.02); }
/** Round the edge of a mirror that is not there. */
export function frame(k: Kit, w: number, h: number) { k.mat(GOLD, K.metal); for (const s of [-1, 1]) k.box(s * (w / 2 + 0.08), 0.1, 0, 0.2, h, 0.26, 0.04); k.box(0, h + 0.05, 0, w + 0.5, 0.24, 0.28, 0.05); k.box(0, 0, 0, w + 0.5, 0.16, 0.28, 0.04); k.ball(0, h + 0.3, 0, 0.17, 10); }
