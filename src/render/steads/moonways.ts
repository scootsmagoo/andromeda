import type { Rgb } from '../../core/math';
import { TAU } from '../../core/math';
import { PALE, WARM } from '../outskirts-yard';
import { K, Kit } from '../stationkit';
type P3 = [number, number, number];
const RIB: Rgb = [0.36, 0.36, 0.37];
/** The line between the bases of a moon. Along +z; the rail's top at nought. */
export const SPAN = 60;
/** A leg, a metre of it at a time: stretched to the ground by whoever puts it up. */
export function legKit(): Kit { const k = new Kit(); k.mat([0.44, 0.44, 0.43], K.hull, 1); k.loft([[0, 1.3], [-0.15, 0.85], [-1, 0.9]].map(([h, r]) => Array.from({ length: 8 }, (_, i) => { const a = -((i + 0.5) / 8) * TAU; return [Math.cos(a) * r! * 0.55, h!, Math.sin(a) * r!] as P3; })), { crease: 0.3 }); return k; }
/** What the rail sits in on top of a leg, and a lamp to say so. */
export function yokeKit(c: Rgb): Kit { const k = new Kit(); k.mat(c, K.metal, 1); for (const s of [-1, 1]) k.bar([s * 0.3, -1.5, 0], [s * 1.5, 0.3, 0], 0.34); k.mat(RIB, K.metal).box(0, -1.7, 0, 1.2, 0.5, 1.2, 0.1); for (const s of [-1, 1]) { k.mat(RIB).box(s * 1.5, 0.2, 0, 0.3, 0.4, 0.5, 0.05); k.glow([0.5, 0.85, 1], 4).box(s * 1.67, 0.34, 0, 0.04, 0.12, 0.3); } return k; }
/** One span, a metre long in z, for stretching. */
export function beamKit(): Kit { const k = new Kit(); k.mat([0.5, 0.5, 0.49], K.metal, 1); const p = (z: number): P3[] => [[-0.9, -0.35, z], [-0.35, -1.1, z], [0.35, -1.1, z], [0.9, -0.35, z], [0.9, 0, z], [0.45, 0, z], [0.45, -0.25, z], [-0.45, -0.25, z], [-0.45, 0, z], [-0.9, 0, z]]; const a = p(0), b = p(1); for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; k.mat(i > 3 ? [0.2, 0.2, 0.21] : [0.5, 0.5, 0.49], K.metal, 1).quad(a[i]!, b[i]!, b[j]!, a[j]!); } k.glow([0.4, 0.75, 1], 1.6).box(0, -0.24, 0.5, 0.1, 0.03, 1); return k; }
/** A carriage: a long bubble with benches in it. Floor at nought, both ends the same. */
export function carKit(c: Rgb): Kit {
  const k = new Kit(), ring = (z: number, w: number, h: number): P3[] => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [Math.cos(a) * w, 1.25 + Math.sin(a) * h, z] as P3; }); k.fine = 1.6;
  k.mat(c, K.hull, 2); const Z = [-6.4, -5.9, -5, -3, 3, 5, 5.9, 6.4], W = [0.5, 1, 1.4, 1.5, 1.5, 1.4, 1, 0.5], H = [0.4, 0.9, 1.3, 1.45, 1.45, 1.3, 0.9, 0.4], R = Z.map((z, i) => ring(z, W[i]!, H[i]!)); for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < 16; j++) { const a = R[i]![j]!, b = R[i]![(j + 1) % 16]!, d = R[i + 1]![j]!, e = R[i + 1]![(j + 1) % 16]!, side = j === 0 || j === 7 || j === 1 || j === 6, win = (side && i > 1 && i < 5) || (i <= 1 || i >= 5 ? j >= 1 && j <= 6 : false); if (win && side && i > 1 && i < 5) k.glow([1, 0.78, 0.5], 1.5); else k.mat(win ? [0.03, 0.036, 0.046] : j > 8 && j < 15 ? [0.3, 0.3, 0.31] : c, win ? K.glass : K.hull, j); k.quad(a, b, e, d); }
  k.fine = 1; for (const s of [-1, 1]) { k.glow(WARM, 2.6).box(s * 1.49, 2.05, 0, 0.04, 0.09, 9); k.mat(PALE, K.metal).box(s * 1.5, 0.5, 0, 0.06, 0.16, 9.6); k.mat([0.14, 0.14, 0.15], K.metal, 1).box(s * 0.95, -0.35, 0, 0.3, 0.5, 8, 0.1); for (const e of [-1, 1]) { k.glow(e > 0 ? [1, 0.95, 0.85] : [1, 0.2, 0.1], 8).box(s * 0.62, 0.72, e * 6, 0.3, 0.14, 0.2); } } return k;
}
/** Where one gets on: a platform beside the end of the line, its top at nought, the car on its +x side. */
export function platformKit(c: Rgb): Kit {
  const k = new Kit(); k.mat([0.42, 0.42, 0.41], K.deck, 2).box(-3.4, -0.3, 0, 4.4, 0.3, 14, 0.05); k.mat([0.5, 0.36, 0.05], K.hazard).box(-1.35, 0.005, 0, 0.3, 0.02, 14); k.mat(RIB, K.metal, 1); for (const z of [-6, 0, 6]) for (const x of [-5, -1.9]) k.rod([x, -9, z], [x, -0.3, z], 0.16, 7); k.mat(c, K.metal, 1); for (const z of [-4.5, 4.5]) k.bar([-5.2, 0, z], [-5.2, 3.2, z], 0.2); k.bar([-5.2, 3.2, -6], [-5.2, 3.2, 6], 0.2); k.mat(c, K.hull, 2).quad([-5.6, 3.3, 7], [-1.4, 3.9, 7], [-1.4, 3.9, -7], [-5.6, 3.3, -7]); k.glow(WARM, 4).box(-3.4, 3.35, 0, 0.16, 0.08, 9); k.mat([0.34, 0.2, 0.1], K.leaf).box(-4.8, 0.42, 0, 0.5, 0.08, 4, 0.02); k.mat(RIB).box(-4.8, 0, -1.6, 0.4, 0.42, 0.1); k.box(-4.8, 0, 1.6, 0.4, 0.42, 0.1);
  // A slope up to it, one in four.
  k.mat([0.42, 0.42, 0.41], K.deck, 1).quad([-5.6, 0, 7], [-1.2, 0, 7], [-1.2, -9, 43], [-5.6, -9, 43]); k.mat(c, K.metal); for (const x of [-5.55, -1.25]) { k.bar([x, 1, 7], [x, -8, 43], 0.08); for (let i = 0; i < 12; i++) k.rod([x, -i * 0.75, 7 + i * 3], [x, 1 - i * 0.75, 7 + i * 3], 0.04, 5); } return k;
}
/** Somebody said "can you hear me" here once, and built this to find out. */
export function mastKit(): Kit { const k = new Kit(); k.mat(RIB, K.metal, 1).truss([0, -1, 0], [0, 34, 0], 1.3, 0.13); for (const [h, a] of [[22, 0.4], [27, 2.6], [30, 4.4]] as const) k.at(Math.sin(a) * 1, h, Math.cos(a) * 1, () => k.mat([0.58, 0.58, 0.56], K.metal, 2).lathe([[0, 0], [0.8, 0.12], [1.3, 0.42], [1.36, 0.42], [0.8, 0.02], [0, -0.12]], 18, { crease: 1 }), a, Math.PI / 2 - 0.1); k.mat([0.45, 0.45, 0.44], K.hull, 2).box(2, -0.6, 0, 2, 2.2, 2.6, 0.1); k.glow([1, 0.16, 0.08], 7).ball(0, 34.2, 0, 0.2, 8); return k; }
/** What is left of a small ship whose pilot was looking at the view. */
export function debrisKit(c: Rgb, r: () => number): Kit {
  const k = new Kit(); k.fine = 1.8; k.at(0, 0.9, 0, () => { k.mat(c, K.hull, 3).lathe([[0, -3.4], [1, -3], [1.5, -1.4], [1.5, 1.2], [1.1, 1.9], [0.7, 1.4]], 9, { crease: 0.3 }); k.mat([0.08, 0.07, 0.07], K.metal, 1).lathe([[1.4, 1.1], [0, 0.4]], 9); }, r() * 6, 1.35, 0.2); k.fine = 1; for (let i = 0; i < 15; i++) { const a = r() * TAU, d = 3 + r() * 13, w = 0.3 + r() * 1.1; k.at(Math.sin(a) * d, 0.1, Math.cos(a) * d, () => k.mat(i % 3 ? [0.4, 0.4, 0.39] : c, K.hull, i).box(0, 0, 0, w * 1.6, 0.08 + r() * 0.2, w, 0.02), r() * 6, r() * 0.5, r() * 0.4); } k.mat(RIB).rod([3, -0.3, 1], [5.5, 1.6, 2.4], 0.09, 6); k.glow([1, 0.5, 0.15], 4).ball(0.4, 1.9, 1.1, 0.09, 8); return k;
}
