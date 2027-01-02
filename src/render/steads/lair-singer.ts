import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** An organ on three legs. */
export const SIZE = 10, LEG = 1, NECK = 7, NN = 5, HEAD = NECK + NN, PIPE = HEAD + 1, NP = 5, TAIL = PIPE + NP;
export const HIPS: readonly P3[] = [[0.42, 2.9, 0.35], [-0.42, 2.9, 0.35], [0, 2.85, -0.75]], TOES: readonly P3[] = [[1.15, 0, 0.95], [-1.15, 0, 0.95], [0, 0, -1.55]], KNEES: readonly P3[] = [[1.25, 1.75, 0.5], [-1.25, 1.75, 0.5], [0, 1.75, -1.7]];
export const neckAt = (t: number): P3 => [0, 3.15 + 1.25 * t + 0.25 * Math.sin(t * 3.1), 0.75 + 1.1 * t];
/** Mouths of the pipes, lowest note first, and how long each is. */
export const PIPES: readonly { at: P3; h: number; r: number }[] = [0, 1, 2, 3, 4].map((i) => ({ at: [(i % 2 ? -1 : 1) * 0.24 * (i ? 1 : 0), 3.3 - 0.03 * i, 0.15 - i * 0.28] as P3, h: 2.15 - i * 0.28, r: 0.2 - i * 0.016 }));
export function singerShape(hide: GiantHide): GiantShape {
  const shell: Rgb = mixRgb(hide.belly, [0.6, 0.55, 0.46], 0.5), g = hide.glow;
  return {
    size: SIZE, cell: 0.06, hide: { ...hide, scale: 0.3, lies: 0.25 }, lod: 300,
    bones: [{ a: [0, 3, 0], b: [0, 3, 1] }, ...HIPS.flatMap((h, i) => { const up: P3 = [h[0] * 2.4, 0.35, i === 2 ? -1 : 0.25]; return [{ a: h, b: KNEES[i]!, up }, { a: KNEES[i]!, b: TOES[i]!, up }]; }), ...chain(NN, neckAt), { a: neckAt(1), b: [0, 4.35, 2.9] }, ...PIPES.map((p) => ({ a: p.at, b: [p.at[0] * 1.35, p.at[1] + p.h, p.at[2] - 0.25] as P3, up: [0, 0, 1] as P3 })), ...chain(2, (t) => [0, 2.95 - 0.35 * t, -1.1 - 1.3 * t])],
    build(c) {
      c.egg(0, [0, 3.0, -0.15], [0.66, 0.56, 1.02], { k: 0.2 }).egg(0, [0, 2.72, 0.1], [0.5, 0.42, 0.72], { k: 0.2 }).egg(0, [0, 3.2, 0.5], [0.42, 0.42, 0.45], { k: 0.2 });
      for (const [i, p] of PIPES.entries()) {
        const b = PIPE + i, top: P3 = [p.at[0] * 1.35, p.at[1] + p.h, p.at[2] - 0.25], n = c.far ? 7 : 16, m = 12, at = (v: number): [number, number, number, number] => { const t = Math.min(1, v), q = t * t * (3 - 2 * t); return [p.at[0] + (top[0] - p.at[0]) * q, p.at[1] - 0.25 + (p.h + 0.25) * t, p.at[2] - 0.25 * q, p.r * (1.15 - 0.45 * Math.sin(t * 2.6) + 0.55 * Math.pow(t, 6)) * (1 + 0.06 * Math.sin(t * 40))]; };
        c.sheet(n, c.far ? 4 : m, (u, v, o) => { const [x, y, z, r] = at(v), a = u * 6.2832; o.set(x + Math.sin(a) * r, y, z + Math.cos(a) * r); }, b, (_u, v) => ({ c: v > 0.9 ? mixRgb(shell, g, 0.5) : mixRgb(shell, hide.a, 0.75 - 0.5 * v), grain: 0.35, gloss: 0.3, glow: v > 0.94 ? 0.5 : 0 }), true);
        if (!c.far) c.sheet(n, 5, (u, v, o) => { const [x, y, z, r] = at(1 - v * 0.55), a = u * 6.2832; o.set(x + Math.sin(a) * r * 0.86, y, z + Math.cos(a) * r * 0.86); }, b, (_u, v) => ({ c: mixRgb(g, [0.02, 0.01, 0.02], Math.min(1, v * 1.3)), glow: 0.9 * (1 - v), gloss: 0.4 }), true);
      }
      HIPS.forEach((h, i) => { const b = LEG + i * 2, k = KNEES[i]!, t = TOES[i]!; c.limb(b, h, k, 0.3, 0.17, { k: 0.16 }).limb([b, b + 1], k, [t[0], 0.35, t[2]], 0.17, 0.12, { k: 0.08 }).egg(b + 1, [k[0], k[1], k[2]], [0.21, 0.2, 0.21], { k: 0.1 }).egg(b + 1, [t[0], 0.12, t[2]], [0.3, 0.15, 0.3], { k: 0.14 }); for (let j = 0; j < 3; j++) { const a = Math.atan2(t[0], t[2]) + (j - 1) * 0.95; c.cone(b + 1, [t[0] + Math.sin(a) * 0.2, 0.13, t[2] + Math.cos(a) * 0.2], [t[0] + Math.sin(a) * 0.52, 0.01, t[2] + Math.cos(a) * 0.52], 0.1, 0.025, { c: shell, grain: 0.3, gloss: 0.3 }, 8); } });
      for (let i = 0; i < NN; i++) c.limb(i < NN - 1 ? [NECK + i, NECK + i + 1] : NECK + i, neckAt(i / NN), neckAt((i + 1) / NN), 0.33 - i * 0.033, 0.3 - i * 0.033, { k: 0.12 });
      // A sac that fills before it sings.
      c.egg(NECK + 1, [0, 3.28, 1.32], [0.25, 0.27, 0.25], { k: 0.1, glow: -1, c: [0.42, 0.2, 0.18] });
      const H = neckAt(1); c.egg(HEAD, [0, H[1] + 0.05, H[2] + 0.1], [0.24, 0.24, 0.32], { k: 0.1 });
      c.sheet(c.far ? 7 : 20, c.far ? 4 : 12, (u, v, o) => { const a = u * 6.2832, r = 0.17 - 0.1 * Math.sin(v * 2.2) + 0.38 * Math.pow(v, 5); o.set(Math.sin(a) * r, H[1] - 0.02 - 0.28 * v + 0.2 * v * v + Math.cos(a) * r * 0.95, H[2] + 0.25 + 0.95 * v); }, HEAD, (_u, v) => ({ c: mixRgb(hide.a, v > 0.9 ? g : shell, v * 0.8), gloss: 0.35, grain: 0.3, glow: v > 0.93 ? 0.4 : 0 }), true);
      c.both((s) => { c.eye(HEAD, [s * 0.19, H[1] + 0.13, H[2] + 0.2], 0.085, [s * 0.9, 0.15, 0.45], [0.55, 0.5, 0.25]); c.leaf(HEAD, [s * 0.12, H[1] + 0.2, H[2] - 0.05], [s * 0.55, 0.5, -0.7], [s, 0.3, 0.2], 0.75, 0.34, { c: mixRgb(hide.a, g, 0.25), thin: 0.5, cup: 0.3, bend: 0.1, glow: 0.05 }); });
      for (let i = 0; i < (c.far ? 3 : 9); i++) { const p = neckAt(0.15 + i * 0.09); c.leaf(NECK + Math.min(NN - 1, Math.floor((0.15 + i * 0.09) * NN)), [0, p[1] + 0.2, p[2] - 0.12], [0, 0.65, -0.75], [1, 0, 0], 0.5 - i * 0.02, 0.3, { c: mixRgb(hide.b, g, 0.3), thin: 0.45, glow: 0.05 }); }
      c.limb([TAIL, TAIL + 1], [0, 2.95, -1.0], [0, 2.6, -2.4], 0.3, 0.06, { k: 0.18 }); c.both((s) => c.leaf(TAIL + 1, [0, 2.63, -2.3], [s * 0.45, 0.1, -0.9], [0, 1, 0], 0.9, 0.34, { c: mixRgb(hide.a, g, 0.35), thin: 0.5, glow: 0.08, bend: -0.1 }));
    },
  };
}
export const singerParts: Part[] = [
  { bone: 0, a: [0, 3, 0.45], b: [0, 3, -0.75], r: 0.62, soft: 0.35 }, { bone: NECK + 1, a: [0, 3.35, 1.05], b: [0, 3.35, 1.4], r: 0.38, soft: 2.1, id: 'sac' }, { bone: NECK + 3, a: neckAt(0.5), b: neckAt(1), r: 0.26, soft: 0.9, id: 'neck' }, { bone: HEAD, a: neckAt(1), b: [0, 4.35, 2.8], r: 0.28, soft: 1.2, id: 'head' },
  ...PIPES.map((p, i): Part => ({ bone: PIPE + i, a: p.at, b: [p.at[0] * 1.35, p.at[1] + p.h, p.at[2] - 0.25], r: 0.2, soft: 1.3, id: 'pipe', thin: true })), ...HIPS.flatMap((h, i): Part[] => [{ bone: LEG + i * 2, a: h, b: KNEES[i]!, r: 0.24, soft: 0.5, id: `leg${i}` }, { bone: LEG + 1 + i * 2, a: KNEES[i]!, b: [TOES[i]![0], 0.15, TOES[i]![2]], r: 0.19, soft: 0.25, id: `leg${i}` }]),
];
