import { TAU, mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** A flower with six arms. Each arm ends in a leaf that could carry a cart. */
export const SIZE = 8, ARMS = 6, AN = 7, ARM = 1, PETAL = ARM + ARMS * AN, NP = 8, BUD = PETAL + NP;
export const armWay = (i: number) => (i / ARMS) * TAU + 0.26; export const ROOT = (i: number): P3 => [Math.sin(armWay(i)) * 0.95, 1.1, Math.cos(armWay(i)) * 0.95];
export const petalWay = (i: number) => (i / NP) * TAU; export const PBASE = (i: number): P3 => [Math.sin(petalWay(i)) * 0.66, 2.75, Math.cos(petalWay(i)) * 0.66];
const along = (i: number, t: number): P3 => { const a = armWay(i), r = 0.95 + 5.2 * t; return [Math.sin(a) * r, 1.1, Math.cos(a) * r]; };
export function grasperShape(hide: GiantHide, leaf: Rgb): GiantShape {
  const g = hide.glow, bark: Rgb = mixRgb(hide.a, [leaf[0] * 0.5 + 0.03, leaf[1] * 0.5 + 0.03, leaf[2] * 0.5 + 0.02], 0.55), pink: Rgb = mixRgb(g, [0.75, 0.2, 0.3], 0.4), pale: Rgb = mixRgb(pink, [0.85, 0.75, 0.6], 0.55);
  return {
    size: SIZE, cell: 0.075, hide: { ...hide, a: bark, belly: mixRgb(bark, pale, 0.45), strong: 0.5, lies: 0.3, scale: 0.35, pattern: 1 }, lod: 380,
    bones: [{ a: [0, 1, 0], b: [0, 2, 0], up: [0, 0, 1] }, ...Array.from({ length: ARMS }, (_, i) => chain(AN, (t) => along(i, t))).flat(), ...Array.from({ length: NP }, (_, i) => { const a = petalWay(i), b = PBASE(i); return { a: b, b: [b[0] + Math.sin(a) * 2.2, b[1], b[2] + Math.cos(a) * 2.2] as P3, up: [0, 1, 0] as P3 }; }), { a: [0, 2.6, 0], b: [0, 3.6, 0], up: [0, 0, 1] }],
    build(c) {
      c.egg(0, [0, 0.75, 0], [1.25, 1.05, 1.25], { k: 0.3 }).limb(0, [0, 1.2, 0], [0, 2.6, 0], 0.85, 0.6, { k: 0.3 }).egg(0, [0, 2.7, 0], [0.82, 0.3, 0.82], { k: 0.2 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; c.limb(0, [Math.sin(a) * 0.8, 0.5, Math.cos(a) * 0.8], [Math.sin(a + 0.2) * 1.95, -0.1, Math.cos(a + 0.2) * 1.95], 0.3, 0.1, { k: 0.2 }); } for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.8; c.egg(0, [Math.sin(a) * 0.72, 1.9, Math.cos(a) * 0.72], [0.22, 0.3, 0.22], { k: 0.1, glow: -1, c: pink }); }
      for (let i = 0; i < ARMS; i++) {
        const a = armWay(i), b = ARM + i * AN, s = Math.sin(a), k = Math.cos(a); for (let j = 0; j < AN; j++) c.limb(j < AN - 1 ? [b + j, b + j + 1] : b + j, along(i, j / AN), along(i, (j + 1) / AN), 0.36 - j * 0.038, 0.325 - j * 0.038, { k: 0.1 });
        for (let j = 0; j < (c.far ? 5 : 17); j++) { const t = 0.12 + j * 0.049, p = along(i, t), w = 0.33 - t * 0.24, q = j % 2 ? 1 : -1; c.ball(b + Math.min(AN - 1, Math.floor(t * AN)), [p[0] + k * w * 0.45 * q, p[1] - w * 0.85, p[2] - s * w * 0.45 * q], [w * 0.42, w * 0.25, w * 0.42], { c: pale, gloss: 0.5, glow: 0.12 }, 8); if (!c.far && j % 3 === 0) c.leaf(b + Math.min(AN - 1, Math.floor(t * AN)), [p[0], p[1] + w * 0.8, p[2]], [k * q * 0.8 + s * 0.4, 0.7, -s * q * 0.8 + k * 0.4], [0, 1, 0], 0.85, 0.34, { c: leaf, cup: 0.3, bend: -0.1, thin: 0.5 }); }
        const e = along(i, 0.97); for (const o of [-0.55, 0, 0.55]) c.leaf(b + AN - 1, e, [Math.sin(a + o), 0.02, Math.cos(a + o)], [0, 1, 0], 1.15 - Math.abs(o) * 0.3, 0.75, { c: leaf, lookAt: (t, u) => ({ c: mixRgb(leaf, pale, Math.abs(u) < 0.08 || t > 0.9 ? 0.5 : t * 0.15) }), cup: 0.25, thin: 0.45 });
      }
      for (let i = 0; i < NP; i++) { const a = petalWay(i), b = PBASE(i), inner = i % 2; c.leaf(PETAL + i, b, [Math.sin(a), 0, Math.cos(a)], [0, 1, 0], 2.3 - inner * 0.25, 1.35, { c: pink, lookAt: (t, u) => ({ c: mixRgb(mixRgb(pale, pink, Math.min(1, t * 1.6)), g, Math.abs(Math.sin(u * 7)) > 0.93 ? 0.7 : 0), glow: 0.12 + (Math.abs(Math.sin(u * 7)) > 0.93 ? 0.5 : 0) }), cup: 0.55, bend: 0.14, thin: 0.55, fat: 0.6, gloss: 0.3 }); }
      c.egg(BUD, [0, 2.85, 0], [0.55, 0.16, 0.55], { k: 0.1, c: pale, gloss: 0.6 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.1 + i * 0.035, h = 3.35 + 0.35 * Math.sin(i * 1.9); c.tube(BUD, [[Math.sin(a) * r * 0.6, 2.9, Math.cos(a) * r * 0.6], [Math.sin(a) * r, 3.15, Math.cos(a) * r], [Math.sin(a) * r * 1.8, h, Math.cos(a) * r * 1.8]], [0.05, 0.035, 0.025], { c: pale, sides: 5 }); c.ball(BUD, [Math.sin(a) * r * 1.8, h + 0.04, Math.cos(a) * r * 1.8], 0.085, { c: g, glow: 1 }, 8); }
    },
  };
}
export const grasperParts: Part[] = [
  { bone: 0, a: [0, 0.8, 0], b: [0, 2.4, 0], r: 0.95, soft: 0.25, id: 'stem' }, ...[0, 1, 2].map((i): Part => { const a = i * 2.094 + 0.8; return { bone: 0, a: [Math.sin(a) * 0.8, 1.8, Math.cos(a) * 0.8], b: [Math.sin(a) * 0.8, 2, Math.cos(a) * 0.8], r: 0.27, soft: 2, id: 'sap', thin: true }; }), { bone: BUD, a: [0, 2.9, 0], b: [0, 3.3, 0], r: 0.62, soft: 2.4, id: 'bud', thin: true },
  ...Array.from({ length: ARMS }, (_, i) => [0, 2, 4, 6].map((j): Part => ({ bone: ARM + i * AN + j, a: along(i, j / AN), b: along(i, (j + 1) / AN), r: 0.34 - j * 0.035, soft: 0.5, id: `arm${i}`, thin: j > 0 }))).flat(),
];
