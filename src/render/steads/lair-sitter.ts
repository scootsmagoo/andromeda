import { TAU, mixRgb, type Rgb } from '../../core/math';
import { K, type Kit } from '../stationkit';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';

/** Seventy metres of somebody sitting down, in stone, with one hand held out. */
export const SIZE = 10, CHEST = 1, HEAD = 2, ARM = 3, HAND = [5, 8] as const;
export const SHO: readonly P3[] = [[1.25, 4.2, 0], [-1.25, 4.2, 0]], ELB: readonly P3[] = [[2.0, 2.7, 0.35], [-2.0, 2.7, 0.35]], WRI: readonly P3[] = [[1.95, 1.45, 1.55], [-1.95, 1.55, 1.55]], PALM: P3 = [-1.95, 1.6, 2.15];
export function sitterShape(hide: GiantHide): GiantShape {
  const g = hide.glow, old: Rgb = mixRgb(hide.a, [0.3, 0.28, 0.25], 0.65), worn: Rgb = mixRgb(old, [0.5, 0.47, 0.4], 0.5);
  return {
    size: SIZE, cell: 0.085, hide: { ...hide, a: old, b: mixRgb(hide.b, old, 0.5), belly: mixRgb(old, [0.12, 0.11, 0.1], 0.4), stone: 1, strong: 0.35, lies: 0.55 }, lod: 420,
    bones: [{ a: [0, 1, 0], b: [0, 1, 1] }, { a: [0, 1.7, -0.1], b: [0, 4.4, 0] }, { a: [0, 4.75, 0.1], b: [0, 5.6, 0.25] }, ...[0, 1].flatMap((i) => [{ a: SHO[i]!, b: ELB[i]!, up: [0, 0, -1] as P3 }, { a: ELB[i]!, b: WRI[i]!, up: [0, 1, 0] as P3 }, { a: WRI[i]!, b: [WRI[i]![0], WRI[i]![1], WRI[i]![2] + 1] as P3 }])],
    build(c) {
      c.egg(0, [0, 0.85, -0.1], [1.75, 1.0, 1.35], { k: 0.3 }); c.both((s) => { c.limb(0, [s * 0.7, 0.75, 0.2], [s * 2.35, 0.72, 1.55], 0.72, 0.62, { k: 0.3 }); c.limb(0, [s * 2.3, 0.62, 1.6], [-s * 0.55, 0.42, 2.25], 0.56, 0.42, { k: 0.25 }); c.egg(0, [-s * 0.95, 0.34, 2.3], [0.62, 0.34, 0.4], { k: 0.2 }); });
      c.egg(CHEST, [0, 2.2, -0.05], [1.3, 1.1, 0.95], { k: 0.35 }).egg(CHEST, [0, 3.5, 0], [1.5, 1.15, 0.95], { k: 0.35 }).limb([CHEST, HEAD], [0, 4.2, 0], [0, 4.9, 0.12], 0.62, 0.5, { k: 0.25 }); for (let i = 0; i < 4; i++) c.egg(CHEST, [0, 2.0 + i * 0.62, 0.72 + 0.1 * Math.sin(i)], [1.1 - i * 0.04, 0.09, 0.3], { k: 0.12 });
      // Where the lamp was taken from has never closed.
      c.egg(CHEST, [0.1, 3.45, 0.88], [0.26, 0.4, 0.16], { k: 0.1, glow: -1, c: [0.12, 0.08, 0.06] });
      // A face that the wind has been at.
      c.egg(HEAD, [0, 5.75, 0.15], [0.86, 1.0, 0.88], { k: 0.25 }).egg(HEAD, [0, 6.05, 0.75], [0.72, 0.17, 0.3], { k: 0.16 }).limb(HEAD, [0, 6.0, 0.9], [0, 5.55, 1.12], 0.16, 0.2, { k: 0.12 }).egg(HEAD, [0, 5.12, 0.72], [0.5, 0.25, 0.35], { k: 0.16 }).egg(HEAD, [0, 5.3, 0.95], [0.34, 0.055, 0.14], { k: 0.06 }); c.both((s) => { c.egg(HEAD, [s * 0.36, 5.82, 0.92], [0.22, 0.085, 0.1], { k: 0.05 }); c.ball(HEAD, [s * 0.36, 5.76, 0.9], [0.19, 0.1, 0.1], { c: g, glow: 1 }, 14); c.egg(HEAD, [s * 0.55, 5.45, 0.66], [0.25, 0.22, 0.25], { k: 0.12 }); c.egg(HEAD, [s * 0.9, 5.65, 0.1], [0.12, 0.36, 0.22], { k: 0.08 }); });
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6; c.cone(HEAD, [Math.sin(a) * 0.72, 6.35 + 0.28 * Math.cos(a), 0.1], [Math.sin(a) * 1.05, 6.55 + 0.75 * Math.cos(a), 0], 0.2, 0.08, { c: worn, grain: 1 }, 7); }
      [1, -1].forEach((s, i) => { const b = ARM + i * 3, S = SHO[i]!, E = ELB[i]!, W = WRI[i]!; c.egg([CHEST, b][1]!, S, [0.6, 0.58, 0.58], { k: 0.25 }).limb(b, S, E, 0.5, 0.4, { k: 0.2 }).limb([b, b + 1], E, W, 0.4, 0.31, { k: 0.16 }); c.egg(b + 1, [E[0], E[1] - 0.05, E[2] - 0.2], [0.28, 0.28, 0.24], { k: 0.1, glow: -1, c: [0.14, 0.1, 0.08] }); const H = HAND[i]!; if (i) { c.egg(H, [W[0], W[1] - 0.1, W[2] + 0.55], [0.58, 0.2, 0.62], { k: 0.12 }); for (let j = 0; j < 4; j++) c.limb(H, [W[0] + (j - 1.5) * 0.28, W[1] - 0.08, W[2] + 0.95], [W[0] + (j - 1.5) * 0.31, W[1] + 0.2, W[2] + 1.55 - Math.abs(j - 1.5) * 0.08], 0.14, 0.11, { k: 0.06 }); c.limb(H, [W[0] + 0.5, W[1] - 0.05, W[2] + 0.35], [W[0] + 0.85, W[1] + 0.3, W[2] + 0.75], 0.14, 0.11, { k: 0.07 }); } else { c.egg(H, [W[0], W[1] - 0.18, W[2] + 0.4], [0.5, 0.24, 0.5], { k: 0.12 }); for (let j = 0; j < 4; j++) c.limb(H, [W[0] + (j - 1.5) * 0.26, W[1] - 0.15, W[2] + 0.75], [W[0] + (j - 1.5) * 0.29, W[1] - 0.5, W[2] + 1.15], 0.14, 0.11, { k: 0.06 }); } void s; });
      if (!c.far) for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 1.3 + i * 0.19; c.ball(CHEST, [Math.sin(a) * 1.35, y, Math.cos(a) * 0.9 - 0.1], [0.25, 0.14, 0.2], { c: i % 3 ? old : hide.cover, grain: 1 }, 7); }
    },
  };
}
export const sitterParts: Part[] = [
  { bone: 0, a: [-1, 0.8, 0.2], b: [1, 0.8, 0.2], r: 1.15, soft: 0.1 }, ...[1, -1].map((s): Part => ({ bone: 0, a: [s * 2.25, 0.65, 1.5], b: [-s * 0.3, 0.45, 2.2], r: 0.52, soft: 0.1 })), { bone: CHEST, a: [0, 2.2, 0], b: [0, 3.6, 0], r: 1.15, soft: 0.18 }, { bone: CHEST, a: [0.1, 3.3, 0.9], b: [0.1, 3.65, 0.9], r: 0.32, soft: 2.3, id: 'heart', thin: true }, { bone: HEAD, a: [0, 5.5, 0.15], b: [0, 6.0, 0.15], r: 0.88, soft: 0.5, id: 'head' }, ...[1, -1].map((s): Part => ({ bone: HEAD, a: [s * 0.36, 5.76, 0.9], b: [s * 0.36, 5.76, 0.95], r: 0.22, soft: 2, id: 'eyes', thin: true })),
  ...[0, 1].flatMap((i): Part[] => [{ bone: ARM + i * 3, a: SHO[i]!, b: ELB[i]!, r: 0.46, soft: 0.25, id: 'arm' }, { bone: ARM + 1 + i * 3, a: ELB[i]!, b: ELB[i]!, r: 0.46, soft: 1.9, id: 'elbow' }, { bone: ARM + 1 + i * 3, a: ELB[i]!, b: WRI[i]!, r: 0.36, soft: 0.25, id: 'arm' }, { bone: HAND[i]!, a: WRI[i]!, b: [WRI[i]![0], WRI[i]![1] - 0.1, WRI[i]![2] + 1], r: 0.42, soft: 0.2, id: i ? 'palm' : 'hand', thin: i === 1 }]),
];
/** The lamp, which somebody's grandmother's grandmother went up there and took. */
export function drawLamp(k: Kit, glow: Rgb, lit: boolean): void { k.mat([0.46, 0.32, 0.12], K.metal).lathe([[0.55, 0], [0.6, 0.1], [0.3, 0.2], [0.24, 0.4], [0.62, 0.62], [0.66, 0.72], [0, 0.72]], 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.rod([Math.sin(a) * 0.58, 0.7, Math.cos(a) * 0.58], [Math.sin(a) * 0.4, 1.75, Math.cos(a) * 0.4], 0.045, 5); } k.at(0, 1.72, 0, () => k.lathe([[0.55, 0], [0.44, 0.12], [0.16, 0.42], [0.08, 0.6], [0, 0.62]], 14)); k.glow(glow, lit ? 5 : 1, K.lamp).at(0, 0.78, 0, () => k.lathe([[0, 0], [0.26, 0.15], [0.34, 0.45], [0.14, 0.82], [0, 0.9]], 12)); }
