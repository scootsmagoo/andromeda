import type { Rgb } from '../../core/math';
import { BULB, CREAM, GOLD, IRON, PINK, RED, TEAL, WHITE } from '../../universe/capital/pleasure/forms';
import { K, type Kit } from '../stationkit';

/** What is on the Regulation Lake: swans that one pedals, a stage in the shape of a shell, and instruments. */
type P = [number, number, number]; const TAU = Math.PI * 2;
/** A swan for two. It looks along +z and the water is at y 0. */
export function swan(k: Kit, c: Rgb = WHITE, hat = false) {
  k.mat(c, K.paint); const n = 14, at = (i: number, e: number): P => { const a = (i / n) * TAU, r = [0.5, 1, 1.02, 0.84][e]!, y = [-0.35, 0, 0.42, 0.62][e]!; return [Math.sin(a) * 1.02 * r, y + (Math.cos(a) < -0.5 ? 0.3 * (e > 1 ? 1 : 0) : 0), Math.cos(a) * 1.7 * r]; }; for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) { k.quad(at(i, e), at(i + 1, e), at(i + 1, e + 1), at(i, e + 1)); k.quad(at(i, e), at(i, e + 1), at(i + 1, e + 1), at(i + 1, e)); }
  k.mat([0.24, 0.15, 0.09], K.deck).box(0, -0.05, 0, 1.6, 0.1, 2.4, 0.02); k.mat(RED, K.leaf).box(0, 0.12, -0.5, 1.5, 0.3, 0.6, 0.08); k.box(0, 0.4, -0.85, 1.5, 0.55, 0.16, 0.06);
  k.mat(c, K.paint); let a: P = [0, 0.4, 1.3]; for (const [b, r, r1] of [[[0, 0.85, 1.66], 0.3, 0.22], [[0, 1.4, 1.6], 0.22, 0.17], [[0, 1.9, 1.35], 0.17, 0.15], [[0, 2.2, 1.45], 0.15, 0.17]] as [P, number, number][]) { k.rod(a, b, r, 9, r1); k.ball(b[0], b[1], b[2], r1, 9); a = b; } k.ball(0, 2.25, 1.55, 0.24, 11); k.mat([0.9, 0.4, 0.05], K.paint).rod([0, 2.22, 1.72], [0, 2.1, 2.08], 0.11, 7, 0.03); k.mat([0.02, 0.02, 0.02], K.paint); for (const s of [-1, 1]) { k.ball(s * 0.19, 2.32, 1.66, 0.045, 6); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = 0.5 - i * 0.55, h = 0.75 + i * 0.1; k.mat(i % 2 ? [c[0] * 0.86, c[1] * 0.86, c[2] * 0.9] : c, K.paint); const q: P[] = [[s * 1, 0.25, z + 0.4], [s * 1.1, h, z + 0.1], [s * 1.02, h + 0.1, z - 0.6], [s * 0.96, 0.3, z - 0.3]]; k.quad(q[0]!, q[1]!, q[2]!, q[3]!); k.quad(q[0]!, q[3]!, q[2]!, q[1]!); } if (hat) k.mat([0.02, 0.02, 0.03], K.paint).rod([0, 2.44, 1.52], [0, 2.62, 1.5], 0.2, 12, 0.26), k.rod([0, 2.46, 1.56], [0, 2.48, 1.56], 0.3, 12);
  k.glow(BULB, 5).ball(0, 1.05, -1.5, 0.1, 7); k.mat(GOLD, K.metal).rod([0, 0.5, -1.45], [0, 1, -1.5], 0.03, 5);
}
/** A stage on the water, in the shape of a shell. It looks along -z, its boards at y 0.9. */
export function shell(k: Kit) {
  k.mat([0.3, 0.19, 0.11], K.deck).box(0, 0.5, 0, 14, 0.4, 8, 0.03); k.mat(RED, K.paint).box(0, 0.3, -4.05, 14.2, 0.62, 0.2, 0.03); for (let i = -6; i <= 6; i++) k.glow(i % 2 ? BULB : PINK, 4).ball(i * 1.05, 1, -4, 0.1, 6);
  for (let j = 0; j < 4; j++) { const r0 = 7 - j * 1.1, r1 = 7 - (j + 1) * 1.1, z0 = -2.6 + j * 1.7, z1 = z0 + 1.7; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI, b = ((i + 1) / 12) * Math.PI, q = (t: number, r: number, z: number): P => [Math.cos(t) * r, 0.9 + Math.sin(t) * r * 0.95, z]; k.mat(i % 2 ? CREAM : j % 2 ? TEAL : PINK, K.paint); k.quad(q(a, r0, z0), q(b, r0, z0), q(b, r1, z1), q(a, r1, z1)); k.quad(q(a, r0, z0), q(a, r1, z1), q(b, r1, z1), q(b, r0, z0)); if (!j) { k.glow(i % 2 ? BULB : GOLD, 4.5).ball(...q(a, 7.12, z0 - 0.05), 0.13, 6); } } }
  // His cradle, for the pageant, with the sun coming up behind it.
  k.mat(GOLD, K.metal).box(0, 0.9, 1.1, 1.6, 0.6, 0.9, 0.1); for (const s of [-1, 1]) k.rod([s * 0.8, 0.9, 1.1], [s * 0.9, 1.9, 1.1], 0.07, 7); k.glow([1, 0.7, 0.2], 1.6).lathe([[0, 0], [1.3, 0]], 24); k.at(0, 2.6, 2.3, () => { k.glow([1, 0.62, 0.16], 1.3); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.tri([Math.cos(a - 0.1) * 1, Math.sin(a - 0.1) * 1, 0], [Math.cos(a + 0.1) * 1, Math.sin(a + 0.1) * 1, 0], [Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0]); k.tri([Math.cos(a + 0.1) * 1, Math.sin(a + 0.1) * 1, 0], [Math.cos(a - 0.1) * 1, Math.sin(a - 0.1) * 1, 0], [Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0]); } });
  for (const s of [-1, 1]) k.at(s * 4.6, 0.9, 0.4, () => { k.mat([0.5, 0.56, 0.62], K.leaf); for (const [x, y, r] of [[0, 1.5, 0.7], [0.7, 1.3, 0.5], [-0.7, 1.35, 0.5]] as const) k.ball(x, y, 0, r, 9, r * 0.8); k.mat(IRON, K.metal).rod([0, 0, 0], [0, 1, 0], 0.05, 6); });
}
/** A big brass horn with its mouth up, on a stand; a drum; and a fiddle as tall as the man. */
export function horn(k: Kit) { k.mat(GOLD, K.metal).lathe([[0.02, 0.5], [0.14, 0.7], [0.18, 1.3], [0.62, 1.95], [0.66, 1.96]], 16); k.rod([0, 0.6, 0], [0.24, 1.25, -0.24], 0.04, 7); }
export function drum(k: Kit) { k.mat(RED, K.paint).rod([0, 0.75, -0.3], [0, 0.75, 0.3], 0.55, 18); k.mat(CREAM, K.leaf).rod([0, 0.75, -0.32], [0, 0.75, 0.32], 0.52, 18); k.mat(GOLD, K.metal); for (const s of [-1, 1]) k.rod([s * 0.5, 0, 0], [s * 0.2, 0.4, 0], 0.03, 6); }
export function bass(k: Kit) { k.mat([0.34, 0.13, 0.04], K.paint).ball(0, 0.62, 0, 0.42, 12, 0.48); k.ball(0, 1.16, 0, 0.3, 12, 0.34); k.mat([0.06, 0.04, 0.03], K.paint).box(0, 1.2, 0.14, 0.07, 1, 0.05, 0.01); k.rod([0, 0, 0], [0, 0.3, 0], 0.02, 5); }
/** A hat, floating. */ export function lostHat(k: Kit, c: Rgb) { k.mat(c, K.leaf).rod([0, 0.02, 0], [0, 0.05, 0], 0.34, 14); k.rod([0, 0.05, 0], [0, 0.26, 0], 0.2, 12, 0.17); k.mat(CREAM, K.leaf).rod([0, 0.06, 0], [0, 0.1, 0], 0.206, 12); }
