import { TAU, mixRgb, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { K, type Kit } from '../stationkit';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';

/** A crab that found a ship and moved in. */
export const SIZE = 7, LEG = 1, CLAW = 13, EYE = 19;
export const HIPS: readonly P3[] = [0.62, 0, -0.6].flatMap((z) => [1, -1].map((s): P3 => [s * 0.95, 1.55, z])), TOES: readonly P3[] = HIPS.map(([x, , z]) => [Math.sign(x) * (3.15 - Math.abs(z) * 0.35), 0, z * 2.3]), KNEES: readonly P3[] = HIPS.map(([x, , z]) => [Math.sign(x) * 2.35, 2.5, z * 1.7]);
export const SHO: readonly P3[] = [[0.75, 1.45, 1.05], [-0.75, 1.45, 1.05]], ELB: readonly P3[] = [[1.75, 1.75, 1.9], [-1.75, 1.75, 1.9]], WRI: readonly P3[] = [[1.0, 1.1, 2.65], [-1.0, 1.1, 2.65]];
export const HULL: P3 = [0, 2.1, -1.1];
export function tenantShape(hide: GiantHide): GiantShape {
  const shell: Rgb = mixRgb(hide.a, [0.42, 0.13, 0.07], 0.45), pale: Rgb = mixRgb(hide.belly, [0.7, 0.55, 0.4], 0.4), tip: Rgb = [0.06, 0.05, 0.05];
  return {
    size: SIZE, cell: 0.06, hide: { ...hide, a: shell, scale: 0.55, wet: 0.4, lies: 0.22 }, lod: 240,
    bones: [{ a: [0, 1.5, 0], b: [0, 1.5, 1] }, ...HIPS.flatMap((h, i) => [{ a: h, b: KNEES[i]! }, { a: KNEES[i]!, b: TOES[i]!, up: [h[0], 1, 0] as P3 }]), ...[0, 1].flatMap((i) => [{ a: SHO[i]!, b: ELB[i]! }, { a: ELB[i]!, b: WRI[i]! }, { a: WRI[i]!, b: [WRI[i]![0] * 0.7, 0.85, WRI[i]![2] + 1.0] as P3 }]), ...[1, -1].map((s) => ({ a: [s * 0.3, 1.75, 1.25] as P3, b: [s * 0.52, 2.5, 1.6] as P3, up: [0, 0, 1] as P3 }))],
    build(c) {
      c.egg(0, [0, 1.5, 0.15], [1.18, 0.5, 1.15], { k: 0.16 }).egg(0, [0, 1.66, 0.75], [0.86, 0.36, 0.6], { k: 0.16 }).egg(0, [0, 1.25, 0.1], [0.85, 0.36, 0.9], { k: 0.14, c: pale, skin: 0.4 }); c.egg(0, [0, 1.16, 0.55], [0.34, 0.14, 0.34], { k: 0.08, glow: -1, c: [0.5, 0.25, 0.2] }); c.limb(0, [0, 1.6, -0.6], [0, 2.1, -1.7], 0.75, 0.5, { k: 0.2, c: [0.5, 0.3, 0.26], skin: 0.3, gloss: 0.5 });
      for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.5; c.cone(0, [Math.sin(a) * 0.98, 1.78, 0.2 + Math.cos(a) * 1.0], [Math.sin(a) * 1.25, 1.95, 0.2 + Math.cos(a) * 1.3], 0.1, 0.02, { c: pale, grain: 0.4 }, 7); }
      for (let i = 0; i < 6; i++) c.tube(0, [[(i - 2.5) * 0.12, 1.35, 1.2], [(i - 2.5) * 0.17, 1.15, 1.42], [(i - 2.5) * 0.13, 0.92 + 0.04 * (i % 2), 1.36]], [0.05, 0.04, 0.015], { c: pale, sides: 5 });
      HIPS.forEach((h, i) => { const b = LEG + i * 2, k = KNEES[i]!, t = TOES[i]!; c.limb(b, h, k, 0.27, 0.2, { k: 0.1 }).limb(b + 1, k, [(k[0] + t[0]) / 2, 1.1, (k[2] + t[2]) / 2], 0.2, 0.15, { k: 0.07 }).limb(b + 1, [(k[0] + t[0]) / 2, 1.1, (k[2] + t[2]) / 2], [t[0], 0.1, t[2]], 0.13, 0.04, { k: 0.04, c: mixRgb(shell, tip, 0.6) }); c.egg(b + 1, k, [0.19, 0.19, 0.19], { k: 0.05, glow: -1, c: [0.5, 0.3, 0.22] }); for (let j = 0; j < 3; j++) { const f = 0.3 + j * 0.25; c.cone(b, [h[0] + (k[0] - h[0]) * f, h[1] + (k[1] - h[1]) * f + 0.18, h[2] + (k[2] - h[2]) * f], [h[0] + (k[0] - h[0]) * f, h[1] + (k[1] - h[1]) * f + 0.42, h[2] + (k[2] - h[2]) * f], 0.06, 0.01, { c: pale }, 6); } });
      // One claw for work and one for show.
      [1, -1].forEach((s, i) => { const big = i ? 1.35 : 0.85, b = CLAW + i * 3, S = SHO[i]!, E = ELB[i]!, W = WRI[i]!; c.limb(b, S, E, 0.3 * big, 0.25 * big, { k: 0.1 }).limb([b, b + 1], E, W, 0.26 * big, 0.28 * big, { k: 0.1 }).egg(b + 1, [W[0] * 0.92, W[1] - 0.02, W[2] + 0.2], [0.42 * big, 0.5 * big, 0.5 * big], { k: 0.12 }); c.tube(b + 1, [[W[0] + s * 0.2 * big, W[1] - 0.15, W[2] + 0.35], [W[0] + s * 0.28 * big, W[1] - 0.3, W[2] + 0.9 * big], [W[0] - s * 0.05, W[1] - 0.25, W[2] + 1.35 * big]], [0.3 * big, 0.2 * big, 0.03], { c: tip, gloss: 0.5, sides: 9, flat: 0.8 }); c.tube(b + 2, [W, [W[0] - s * 0.25 * big, W[1] + 0.25 * big, W[2] + 0.75 * big], [W[0] - s * 0.1, W[1] - 0.05, W[2] + 1.35 * big]], [0.24 * big, 0.19 * big, 0.03], { c: mixRgb(shell, tip, 0.5), gloss: 0.5, sides: 9 }); if (!c.far) for (let j = 0; j < 7; j++) c.ball(b + 1, [W[0] + Math.sin(j * 2.4) * 0.36 * big, W[1] + 0.3 * big - j * 0.03, W[2] + Math.cos(j * 2.4) * 0.4 * big + 0.2], 0.06 * big, { c: pale, grain: 0.6 }, 7); });
      c.both((s, i) => { c.tube(EYE + i, [[s * 0.3, 1.75, 1.25], [s * 0.4, 2.15, 1.42], [s * 0.52, 2.45, 1.6]], [0.12, 0.07, 0.09], { c: shell, skin: 0.5, sides: 8 }); c.eye(EYE + i, [s * 0.52, 2.56, 1.62], 0.19, [s * 0.35, 0.1, 1], [0.16, 0.5, 0.42]); c.tube(0, [[s * 0.16, 1.72, 1.35], [s * 0.6, 2.2, 2.3], [s * 1.5, 2.0, 3.4], [s * 2.3, 2.3, 3.9]], [0.05, 0.035, 0.02, 0.006], { c: pale, sides: 5 }); });
    },
  };
}
export const tenantParts: Part[] = [
  { bone: 0, a: [-0.5, 1.5, 0.3], b: [0.5, 1.5, 0.3], r: 0.72, soft: 0.25 }, { bone: 0, a: [0, 2.3, 0.4], b: [0, 2.9, -2.6], r: 0.95, soft: 0.08, id: 'hull' }, { bone: 0, a: [0, 1.15, 0.7], b: [0, 1.15, 0.4], r: 0.34, soft: 2.3, id: 'belly', thin: true }, ...[0, 1].map((i): Part => ({ bone: EYE + i, a: [(i ? -1 : 1) * 0.45, 2.3, 1.5], b: [(i ? -1 : 1) * 0.52, 2.55, 1.6], r: 0.2, soft: 2, id: 'eye', thin: true })),
  ...HIPS.flatMap((h, i): Part[] => [{ bone: LEG + i * 2, a: h, b: KNEES[i]!, r: 0.24, soft: 0.5, id: `leg${i}` }, { bone: LEG + 1 + i * 2, a: KNEES[i]!, b: KNEES[i]!, r: 0.27, soft: 1.9, id: `knee${i}` }, { bone: LEG + 1 + i * 2, a: KNEES[i]!, b: TOES[i]!, r: 0.14, soft: 0.4, id: `leg${i}` }]), ...[0, 1].flatMap((i): Part[] => [{ bone: CLAW + i * 3, a: SHO[i]!, b: ELB[i]!, r: i ? 0.36 : 0.26, soft: 0.5, id: 'arm' }, { bone: CLAW + 1 + i * 3, a: WRI[i]!, b: [WRI[i]![0], 0.95, WRI[i]![2] + 1], r: i ? 0.55 : 0.35, soft: 0.2, id: i ? 'big' : 'small' }]),
];
/** Half a ship, metres, nose along +z, its middle at nought. `top` is how high one stands on it. */
export const LONGSHIP = 30;
export const hullTop = (x: number, z: number): number | null => { if (Math.abs(z) > 14 || Math.abs(x) > 3.6) return null; const w = 3.9 * hullWide(z); if (Math.abs(x) > w * 0.8) return null; return 0.6 + hullWide(z) * 3.35 * Math.sqrt(Math.max(0.05, 1 - (x / w) ** 2 * 0.5)) - 0.35; };
const hullWide = (z: number) => 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, (15 - z) / 26)) * 0.62 + 0.35);
export function drawHull(k: Kit, seed: number, worn: boolean): void {
  const r = new Rng(hash32(seed, 0x5419)), paint: Rgb = r.pick([[0.5, 0.49, 0.45], [0.42, 0.2, 0.1], [0.14, 0.26, 0.34], [0.42, 0.36, 0.14], [0.2, 0.3, 0.2]] as Rgb[]), rust: Rgb = [0.2, 0.09, 0.045], dark: Rgb = [0.07, 0.07, 0.08]; const N = 18, M = 15, hole = (i: number, j: number) => (i > 1 && i < 13 && Math.sin(i * 2.3 + j * 1.7 + seed % 9) > (worn ? 0.78 : 0.86) && Math.cos((j / N) * TAU) < 0.45) || i >= 13 && Math.sin(j * 3.1 + seed % 5) > (i - 12) * -0.5 + 0.4;
  const at = (i: number, j: number): [number, number, number] => { const z = 15 - (i / M) * 30, a = (j / N) * TAU, w = hullWide(z) * (i === 0 ? 0.3 : 1), d = 1 + 0.03 * Math.sin(i * 3 + j * 2.2); return [Math.sin(a) * 3.9 * w * d, 0.6 + Math.cos(a) * 3.35 * w * d, z]; };
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { if (hole(i, j)) continue; const q = r.next(), c = mixRgb(mixRgb(paint, rust, q > 0.7 || worn && q > 0.4 ? 0.75 : 0.15), dark, Math.cos((j / N) * TAU) < -0.5 ? 0.4 : 0.1); k.mat(j === 4 || j === 13 ? mixRgb(c, [0.6, 0.58, 0.5], 0.5) : c, K.metal).quad(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i, j)); k.mat(mixRgb(dark, c, 0.2), K.metal).quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)); }
  k.mat(rust, K.metal); for (let i = 1; i <= M; i += 2) for (let j = 0; j < N; j++) { const a = at(i, j), b = at(i, j + 1); k.rod([a[0] * 0.97, a[1], a[2]], [b[0] * 0.97, b[1], b[2]], 0.11, 4); }
  // Bridge windows, an engine, the stump of a wing, the horn.
  k.mat(dark, K.glass); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.34; k.at(Math.sin(a) * 2.5, 0.9 + Math.cos(a) * 2.25, 12.2, () => k.box(0, 0, 0, 0.8, 0.14, 1.3, 0.03), 0, 0.55, -a); } for (const s of [-1, 1]) { k.mat([0.2, 0.2, 0.22], K.metal).at(s * 3.6, 0.4, -10.5, () => k.lathe([[0.5, -2.4], [1.25, -2], [1.45, 0], [1.3, 2], [1.0, 2.6], [0.9, 2], [0, 1.6]], 14), 0, -1.571); k.mat(mixRgb(paint, rust, 0.4), K.metal).box(s * 5, 0.1, -3.5, 3.6 + (s > 0 ? 1.6 : 0), 0.45, 5.2, 0.1); }
  k.mat([0.42, 0.3, 0.1], K.metal).rod([0, 3.9, 6], [0, 4.7, 6.2], 0.12, 8); k.rod([0, 4.7, 5.6], [0, 4.85, 7.6], 0.1, 12, 0.5, true); k.mat(rust, K.metal).rod([0.9, 3.7, -4], [1.4, 9.5, -5], 0.1, 6, 0.03); k.bar([1.05, 5.6, -4.8], [1.5, 5.7, -3.6], 0.06); k.bar([1.2, 7, -5.2], [1.5, 7.1, -4], 0.06);
  for (let i = 0; i < 8; i++) { const z = 9 - i * 2.4, s = i % 2 ? 1 : -1; k.glow([0.9, 0.55, 0.2], worn ? 0.35 : 0.05, K.lamp).at(s * 3.9 * hullWide(z) * 0.985, 1.1, z, () => k.box(0, 0, 0, 0.1, 0.5, 0.5)); }
}
