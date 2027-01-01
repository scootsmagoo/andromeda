import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';

/** Eight fat legs, no neck, and no idea that anything is ever wrong. */
export const SIZE = 9, SEG = 5, HEAD = SEG, LEG = SEG + 1;
export const segZ = (i: number) => 1.25 - i * 0.68;
export const HIPS: readonly P3[] = [0, 1, 2, 3].flatMap((i) => [1, -1].map((s): P3 => [s * 0.5, 0.72, segZ(i) - 0.05])), TOES: readonly P3[] = HIPS.map(([x, , z], i) => [x * 1.75, 0, z + (i < 2 ? 0.25 : i > 5 ? -0.3 : 0)]);
export function sleeperShape(hide: GiantHide): GiantShape {
  const pale: Rgb = mixRgb(hide.belly, [0.72, 0.68, 0.6], 0.55), claw: Rgb = [0.1, 0.075, 0.06];
  return {
    size: SIZE, cell: 0.062, hide: { ...hide, a: mixRgb(hide.a, pale, 0.5), b: mixRgb(hide.b, pale, 0.4), strong: 0.4, lies: 0.3, wet: 0.35 }, lod: 260,
    bones: [...Array.from({ length: SEG }, (_, i) => ({ a: [0, 1, segZ(i)] as P3, b: [0, 1, segZ(i) - 0.68] as P3 })), { a: [0, 1.0, 1.55], b: [0, 0.9, 2.35] }, ...HIPS.map((h, i) => ({ a: h, b: TOES[i]!, up: [0, 0, 1] as P3 }))],
    build(c) {
      for (let i = 0; i < SEG; i++) { const w = [0.72, 0.86, 0.9, 0.84, 0.62][i]!; c.egg(i, [0, 1.02, segZ(i)], [w, w * 0.9, 0.5], { k: 0.1 }); if (!c.far) for (const q of [-0.16, 0.14]) c.egg(i, [0, 1.06, segZ(i) + q], [w * 1.03, w * 0.93, 0.09], { k: 0.05 }); if (i) c.egg(i, [0, 1.02 + w * 0.72, segZ(i) + 0.34], [w * 0.5, 0.1, 0.07], { k: 0.05, glow: -1, c: [0.4, 0.24, 0.2] }); }
      c.egg(HEAD, [0, 1.0, 1.72], [0.56, 0.54, 0.5], { k: 0.14 }).egg(HEAD, [0, 0.9, 2.12], [0.36, 0.34, 0.34], { k: 0.14, c: pale, skin: 0.4 });
      // The mouth: a ring of folds round a hole that only ever wanted water.
      for (let j = 0; j < 3; j++) c.sheet(18, 4, (u, v, o) => { const a = u * 6.2832, r = (0.25 - 0.06 * j) * (1 + 0.09 * Math.sin(a * 9 + j)), q = v * 3.14; o.set(Math.sin(a) * (r + 0.05 * Math.cos(q)), 0.88 + Math.cos(a) * (r + 0.05 * Math.cos(q)), 2.36 + 0.05 * j + 0.05 * Math.sin(q)); }, HEAD, { c: mixRgb(pale, [0.5, 0.25, 0.22], 0.4 + j * 0.2), gloss: 0.5, glow: -1 }, true); c.ball(HEAD, [0, 0.88, 2.4], [0.13, 0.13, 0.08], { c: [0.02, 0.01, 0.01], gloss: 0.6 }, 12);
      c.both((s) => { c.ball(HEAD, [s * 0.43, 1.18, 1.96], 0.062, { c: [0.01, 0.01, 0.012], gloss: 1 }, 12); c.tube(HEAD, [[s * 0.3, 1.0, 2.28], [s * 0.5, 1.02, 2.5], [s * 0.56, 1.14, 2.68]], [0.035, 0.022, 0.008], { c: pale, sides: 5 }); c.tube(HEAD, [[s * 0.42, 1.4, 1.75], [s * 0.72, 1.7, 1.7], [s * 0.9, 2.1, 1.5]], [0.03, 0.02, 0.006], { c: claw, sides: 5 }); c.tube(4, [[s * 0.4, 1.35, -1.7], [s * 0.62, 1.7, -2.2], [s * 0.7, 2.1, -2.7]], [0.03, 0.02, 0.006], { c: claw, sides: 5 }); });
      HIPS.forEach((h, i) => { const t = TOES[i]!, b = LEG + i; c.limb([Math.floor(i / 2), b], [h[0] * 0.7, h[1] + 0.1, h[2]], [(h[0] + t[0]) / 2, 0.42, (h[2] + t[2]) / 2], 0.34, 0.27, { k: 0.14 }).limb(b, [(h[0] + t[0]) / 2, 0.42, (h[2] + t[2]) / 2], [t[0], 0.16, t[2]], 0.27, 0.2, { k: 0.1 }); for (let j = 0; j < 4; j++) { const a = Math.atan2(h[0], i > 5 ? -0.5 : 0.5) + (j - 1.5) * 0.45, x = t[0] + Math.sin(a) * 0.13, z = t[2] + Math.cos(a) * 0.13; c.tube(b, [[x, 0.15, z], [x + Math.sin(a) * 0.19, 0.12, z + Math.cos(a) * 0.19], [x + Math.sin(a) * 0.25, 0.0, z + Math.cos(a) * 0.25]], [0.06, 0.04, 0.008], { c: claw, gloss: 0.7, sides: 6 }); } });
    },
  };
}
export const sleeperParts: Part[] = [
  ...Array.from({ length: SEG }, (_, i): Part => ({ bone: i, a: [0, 0.95, segZ(i) + 0.15], b: [0, 0.95, segZ(i) - 0.15], r: [0.7, 0.82, 0.86, 0.8, 0.6][i]!, soft: 0.34, id: 'body' })), { bone: HEAD, a: [0, 1, 1.7], b: [0, 0.9, 2.2], r: 0.48, soft: 2.35, id: 'head' },
  ...Array.from({ length: SEG - 1 }, (_, i): Part => ({ bone: i + 1, a: [-0.5, 1.68, segZ(i + 1) + 0.34], b: [0.5, 1.68, segZ(i + 1) + 0.34], r: 0.26, soft: 2.3, id: 'fold', thin: true })), ...HIPS.map((h, i): Part => ({ bone: LEG + i, a: h, b: [TOES[i]![0], 0.18, TOES[i]![2]], r: 0.24, soft: 0.6, id: `leg${i}` })),
];
