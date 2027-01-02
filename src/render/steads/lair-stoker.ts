import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** A salamander that lives on heat. Where its crust has cracked one can see that it is lit inside. */
export const SIZE = 8, BODY = 3, HEAD = 3, JAW = 4, TAIL = 5, NT = 5, LEG = TAIL + NT;
export const spine = (i: number): P3 => [0, 1.0, 1.15 - i * 0.85];
export const HIPS: readonly P3[] = [[0.5, 0.92, 0.95], [-0.5, 0.92, 0.95], [0.46, 0.9, -1.05], [-0.46, 0.9, -1.05]], TOES: readonly P3[] = [[1.35, 0, 1.2], [-1.35, 0, 1.2], [1.25, 0, -1.35], [-1.25, 0, -1.35]], KNEES: readonly P3[] = HIPS.map((h, i): P3 => [h[0] * 2.25, 0.95, (h[2] + TOES[i]![2]) / 2 - 0.18]);
export const tailAt = (t: number): P3 => [0, 0.95 - 0.55 * t, -1.4 - 3.1 * t];
export function stokerShape(hide: GiantHide): GiantShape {
  const crust: Rgb = [0.055, 0.047, 0.045], hot: Rgb = [1, 0.34, 0.06], ash: Rgb = mixRgb(crust, [0.3, 0.27, 0.25], 0.4);
  return {
    size: SIZE, cell: 0.058, hide: { ...hide, a: mixRgb(hide.a, crust, 0.75), b: [0.2, 0.06, 0.03], belly: [0.3, 0.1, 0.05], glow: hot, flush: [1, 0.7, 0.2], scale: 0.6, stone: 0.35, lies: 0.12, cover: ash, pattern: 3, strong: 0.5 }, lod: 260,
    bones: [...Array.from({ length: BODY }, (_, i) => ({ a: spine(i), b: spine(i + 1) })), { a: [0, 1.05, 1.5], b: [0, 1.0, 2.6] }, { a: [0, 0.9, 1.65], b: [0, 0.78, 2.6] }, ...chain(NT, tailAt), ...HIPS.flatMap((h, i) => [{ a: h, b: KNEES[i]!, up: [0, 1, 0] as P3 }, { a: KNEES[i]!, b: TOES[i]!, up: [h[0], 1, 0] as P3 }])],
    build(c) {
      c.egg(0, [0, 1.0, 1.0], [0.62, 0.52, 0.7], { k: 0.2 }).egg(1, [0, 0.98, 0.15], [0.72, 0.56, 0.75], { k: 0.2 }).egg(2, [0, 0.97, -0.75], [0.62, 0.5, 0.75], { k: 0.2 }); c.egg(1, [0, 0.55, 0.15], [0.42, 0.16, 0.75], { k: 0.1, glow: -1, c: [0.5, 0.2, 0.1] });
      for (let i = 0; i < NT; i++) c.limb(i < NT - 1 ? [TAIL + i, TAIL + i + 1] : TAIL + i, tailAt(i / NT), tailAt((i + 1) / NT), 0.46 - i * 0.075, 0.385 - i * 0.075, { k: 0.1 });
      c.egg(HEAD, [0, 1.1, 1.75], [0.5, 0.36, 0.5], { k: 0.14 }).egg(HEAD, [0, 1.05, 2.25], [0.44, 0.24, 0.46], { k: 0.14 }); c.egg(JAW, [0, 0.82, 2.12], [0.42, 0.12, 0.58], { k: 0.05, c: [0.3, 0.1, 0.05], skin: 0.3 }); c.ball(JAW, [0, 0.93, 2.0], [0.33, 0.07, 0.48], { c: hot, glow: 0.9 }, 14);
      c.both((s) => {
        c.eye(HEAD, [s * 0.36, 1.33, 1.95], 0.115, [s * 0.8, 0.45, 0.4], [0.95, 0.62, 0.1]); c.egg(HEAD, [s * 0.34, 1.4, 1.9], [0.16, 0.1, 0.18], { k: 0.06 });
        // Gills, which are more of a chimney.
        for (let j = 0; j < 3; j++) { const b: P3 = [s * 0.42, 1.14 + 0.1 * (j - 1), 1.42 - j * 0.06], d: P3 = [s * (0.85 - 0.12 * j), 0.5 + 0.35 * (1 - j), -0.75]; c.leaf(HEAD, b, d, [0, 0.4, 1], 0.95 - j * 0.1, 0.34, { c: hot, lookAt: (t) => ({ c: mixRgb([0.35, 0.07, 0.04], hot, t), glow: 0.25 + 0.75 * t }), cup: 0.25, bend: -0.1 }); }
        c.egg(HEAD, [s * 0.44, 1.05, 1.5], [0.13, 0.2, 0.16], { k: 0.08, glow: -1, c: [0.5, 0.2, 0.1] });
        for (let j = 0; j < (c.far ? 3 : 9); j++) { const z = 1.35 - j * 0.33, w = 0.64 + 0.05 * Math.sin(j * 1.9); c.tube(j < 3 ? 0 : j < 6 ? 1 : 2, [[s * w * 0.55, 1.42 - 0.03 * (j % 2), z], [s * w * 0.95, 1.22, z + 0.07 * (j % 3 - 1)], [s * w * 1.1, 0.98, z - 0.05], [s * w * 0.9, 0.72, z + 0.04]], [0.014, 0.034, 0.03, 0.012], { c: hot, glow: 0.95, sides: 5, sub: 4 }); }
      });
      // Crust along the back, in plates, with the light coming up between them.
      for (let i = 0; i < 12; i++) { const t = i / 11, z = 1.3 - t * 2.6, b = t < 0.35 ? 0 : t < 0.68 ? 1 : 2, h = 0.3 + 0.16 * Math.sin(t * 3.14); c.leaf(b, [0, 1.4, z], [0, 0.9, -0.5], [1, 0, 0], h * 1.7, 0.34, { c: crust, lookAt: (v) => ({ c: mixRgb(hot, crust, Math.min(1, v * 2.4)), glow: Math.max(0, 0.9 - v * 2.2), grain: 0.8 }) }); for (const s of [-1, 1]) c.ball(b, [s * (0.2 + h * 0.25), 1.43, z - 0.06], [0.17, 0.08, 0.14], { c: crust, grain: 0.9 }, 9); }
      for (let i = 0; i < (c.far ? 4 : 11); i++) { const t = 0.03 + i * 0.085, p = tailAt(t), w = 0.45 - t * 0.36; c.leaf(TAIL + Math.min(NT - 1, Math.floor(t * NT)), [0, p[1] + w * 0.8, p[2]], [0, 0.75, -0.65], [1, 0, 0], 0.5 * (1 - t * 0.5), 0.3, { c: crust, lookAt: (v) => ({ c: mixRgb(hot, crust, Math.min(1, v * 2)), glow: Math.max(0, 0.9 - v * 2), grain: 0.8 }) }); } c.ball(TAIL + NT - 1, tailAt(1), [0.16, 0.14, 0.26], { c: hot, glow: 1 }, 10);
      HIPS.forEach((h, i) => { const b = LEG + i * 2, k = KNEES[i]!, t = TOES[i]!; c.limb(b, h, k, 0.3, 0.2, { k: 0.14 }).limb([b, b + 1], k, [t[0], 0.16, t[2]], 0.2, 0.15, { k: 0.08 }).egg(b + 1, [t[0], 0.08, t[2] + 0.06], [0.26, 0.1, 0.27], { k: 0.08 }); for (let j = 0; j < 4; j++) { const a = Math.atan2(h[0], 1.1) + (j - 1.5) * 0.5; c.limb(b + 1, [t[0], 0.08, t[2]], [t[0] + Math.sin(a) * 0.46, 0.05, t[2] + Math.cos(a) * 0.46], 0.09, 0.065, { k: 0.04 }); c.ball(b + 1, [t[0] + Math.sin(a) * 0.5, 0.05, t[2] + Math.cos(a) * 0.5], 0.085, { c: hot, glow: 0.45, gloss: 0.5 }, 7); } });
    },
  };
}
export const stokerParts: Part[] = [
  { bone: 0, a: [0, 1, 1.1], b: [0, 1, 0.7], r: 0.58, soft: 0.25, id: 'body' }, { bone: 1, a: [0, 1, 0.3], b: [0, 1, -0.1], r: 0.6, soft: 0.25, id: 'body' }, { bone: 2, a: [0, 0.97, -0.6], b: [0, 0.97, -1], r: 0.54, soft: 0.25, id: 'body' }, { bone: 1, a: [0, 0.55, 0.5], b: [0, 0.55, -0.3], r: 0.32, soft: 2.2, id: 'belly', thin: true }, { bone: HEAD, a: [0, 1.08, 1.8], b: [0, 1, 2.35], r: 0.42, soft: 0.8, id: 'head' },
  ...[1, -1].map((s): Part => ({ bone: HEAD, a: [s * 0.46, 1.08, 1.45], b: [s * 0.8, 1.3, 1.1], r: 0.24, soft: 2.4, id: 'gill', thin: true })), ...Array.from({ length: NT }, (_, i): Part => ({ bone: TAIL + i, a: tailAt(i / NT), b: tailAt((i + 1) / NT), r: 0.4 - i * 0.07, soft: 0.4, id: 'tail' })), ...HIPS.map((_, i): Part => ({ bone: LEG + 1 + i * 2, a: KNEES[i]!, b: [TOES[i]![0], 0.1, TOES[i]![2]], r: 0.2, soft: 0.4, id: `leg${i}` })),
];
