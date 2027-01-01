import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** A hundred and twenty metres of it, with whiskers, and feathers it rows with. */
export const SIZE = 4.2, NS = 24, SPINE = 2, WHISK = SPINE + NS, FIN = WHISK + 4, Y = 1;
export const thick = (i: number) => 0.66 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.3 + 0.72 * (i / NS))), 0.7) + 0.07;
export function swimmerShape(hide: GiantHide): GiantShape {
  const sand = hide.cover, pale: Rgb = mixRgb(hide.belly, [0.62, 0.52, 0.38], 0.5), plume: Rgb = mixRgb(hide.glow, hide.b, 0.45);
  return {
    size: SIZE, cell: 0.085, hide: { ...hide, a: mixRgb(hide.a, sand, 0.35), scale: 1, strong: 0.85, pattern: 1, wide: 11, lies: 0.3 }, lod: 420,
    bones: [{ a: [0, Y, 0], b: [0, Y, 1.5] }, { a: [0, Y - 0.16, 0.25], b: [0, Y - 0.24, 1.6] }, ...chain(NS, (t) => [0, Y, -t * NS]), ...[1, -1].flatMap((s) => [{ a: [s * 0.3, Y + 0.08, 1.45] as P3, b: [s * 1.5, Y + 0.3, 2.3] as P3 }, { a: [s * 0.26, Y - 0.3, 1.35] as P3, b: [s * 0.8, Y - 0.6, 2.0] as P3 }]), ...[1, -1].map((s) => ({ a: [s * 0.55, Y - 0.1, -1.6] as P3, b: [s * 2.2, Y - 0.1, -2.6] as P3 }))],
    build(c) {
      for (let i = 0; i < NS; i++) c.limb(i < NS - 1 ? [SPINE + i, SPINE + i + 1] : SPINE + i, [0, Y, -i], [0, Y, -i - 1], thick(i), thick(i + 1), { k: 0.06 });
      c.egg(0, [0, Y + 0.05, 0.45], [0.66, 0.5, 0.8], { k: 0.2 }).egg(0, [0, Y, 1.15], [0.5, 0.3, 0.62], { k: 0.18 }).egg(0, [0, Y + 0.16, 1.5], [0.28, 0.2, 0.25], { k: 0.12 }); c.egg(1, [0, Y - 0.3, 0.95], [0.45, 0.14, 0.72], { k: 0.05, c: pale, skin: 0.4 });
      c.both((s, i) => {
        c.egg(0, [s * 0.44, Y + 0.38, 0.72], [0.18, 0.12, 0.26], { k: 0.08 }); c.eye(0, [s * 0.47, Y + 0.25, 0.8], 0.13, [s * 0.95, 0.15, 0.35], [0.85, 0.66, 0.2]);
        c.tube(WHISK + i * 2, [[s * 0.3, Y + 0.08, 1.45], [s * 0.95, Y + 0.34, 1.95], [s * 1.5, Y + 0.3, 2.3]], [0.06, 0.04, 0.01], { c: pale, sides: 6 }); c.tube(WHISK + 1 + i * 2, [[s * 0.26, Y - 0.3, 1.35], [s * 0.55, Y - 0.5, 1.75], [s * 0.8, Y - 0.6, 2.0]], [0.05, 0.035, 0.01], { c: pale, sides: 6 });
        // A ruff behind the head, and what it breathes with under that.
        for (let j = 0; j < 6; j++) { const a = 0.15 + j * 0.36; c.leaf(SPINE, [s * Math.sin(a) * 0.55, Y + Math.cos(a) * 0.5, 0.0], [s * Math.sin(a) * 0.9, Math.cos(a) * 0.9, -0.55], [0, 0.2, 1], 1.15 - j * 0.07, 0.4, { c: plume, lookAt: (t) => ({ c: mixRgb(hide.b, plume, t), glow: t > 0.75 ? 0.35 : 0 }), cup: 0.2, bend: -0.15, thin: 0.35 }); } c.egg(SPINE + 1, [s * 0.5, Y - 0.1, -1.3], [0.22, 0.28, 0.42], { k: 0.1, glow: -1, c: [0.45, 0.2, 0.13] });
        for (let j = 0; j < 7; j++) c.leaf(FIN + i, [s * (0.55 + j * 0.16), Y - 0.1, -1.6 - j * 0.08], [s * (1 - j * 0.02), 0, -0.25 - j * 0.16], [0, 1, 0], 1.7 - j * 0.1, 0.42, { c: plume, lookAt: (t) => ({ c: mixRgb(hide.b, plume, t) }), cup: 0.15, thin: 0.3 });
      });
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) c.cone(0, [s * 0.38, Y - 0.1, 0.75 + i * 0.09], [s * 0.39, Y - 0.27, 0.77 + i * 0.09], 0.035, 0.005, { c: [0.6, 0.55, 0.42], gloss: 0.4 }, 5);
      // Feathers all the way down, smaller and smaller.
      for (let i = 1; i < NS; i++) { const r = thick(i), q = i / NS; for (const s of c.far ? [0] : [-0.5, 0, 0.5]) c.leaf(SPINE + i, [s * r * 0.9, Y + r * 0.85, -i - 0.3 - Math.abs(s) * 0.5], [s * 0.7, 0.55, -1], [s, 1, 0.4], (1.05 - Math.abs(s) * 0.4) * (1.1 - q * 0.55), 0.42 * (1.1 - q * 0.5), { c: mixRgb(plume, hide.b, q * 0.5), lookAt: (t) => ({ c: mixRgb(hide.b, plume, t * (1 - 0.5 * q)) }), cup: 0.3, bend: 0.12, thin: 0.25 }); }
      for (let j = 0; j < 7; j++) { const a = (j / 6 - 0.5) * 1.8; c.leaf(SPINE + NS - 1, [0, Y, -NS + 0.1], [Math.sin(a), 0.1, -Math.cos(a)], [0, 1, 0], 2.2 - Math.abs(a) * 0.5, 0.5, { c: plume, lookAt: (t) => ({ c: mixRgb(hide.b, plume, t), glow: t > 0.8 ? 0.3 : 0 }), thin: 0.35 }); }
    },
  };
}
export const swimmerParts: Part[] = [
  { bone: 0, a: [0, Y, 0.3], b: [0, Y, 1.4], r: 0.5, soft: 0.7, id: 'head' }, ...[1, -1].map((s): Part => ({ bone: SPINE + 1, a: [s * 0.45, Y - 0.1, -1.1], b: [s * 0.45, Y - 0.1, -1.6], r: 0.34, soft: 2.3, id: 'gill', thin: true })), ...Array.from({ length: NS / 2 }, (_, i): Part => ({ bone: SPINE + i * 2, a: [0, Y, -i * 2], b: [0, Y, -i * 2 - 1.6], r: thick(i * 2 + 1), soft: i > 8 ? 0.6 : 0.25, id: i > 8 ? 'tail' : 'coil' })),
];
