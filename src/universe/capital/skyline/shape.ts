import { hex, type Rgb } from '../../../core/math';
import type { HullStyle } from '../../civ';
import { cellHash } from '../../citylayout';
import type { Temper } from '../../citylook';
import type { WardId } from '../kit';

/**
 * How a part of Venar Prime stands out from the rest when one looks down on it: how high, how crowded with giants, how green, of what colour
 * and by what light. The layout builds by these numbers and the ground shader paints by the same ones (`uBook` in render/citypaint.ts), so a
 * ward looks like itself from the street, from the air and from orbit. Change a number here and both change.
 */
export interface Shape {
  /** Times the ordinary height. */ tall: number;
  /** Times the size of the giants that the district would have here; 0 for none. */ giants: number;
  /** A cluster of giants of the ward's own round its middle, 0 to 1. */ core: number;
  /** Metres its middle is heaped up above its edge, a block at a time. */ mount: number;
  /** Blocks in 256 that are parks. */ park: number;
  /** 0 as it comes to 1 everything level. */ even: number;
  /** How much grows between the houses; under 0 is whatever the district has. */ green: number;
  /** Lights after dark, times the ordinary. */ bright: number;
  walls: Rgb[]; /** What it looks like after dark. */ glow: Rgb;
}
const c = (...l: string[]) => l.map(hex), S = (tall: number, giants: number, core: number, mount: number, park: number, even: number, green: number, bright: number, walls: Rgb[], glow: Rgb): Shape => ({ tall, giants, core, mount, park, even, green, bright, walls, glow });
export const WARD_SHAPE: Record<WardId, Shape> = {
  garrison: S(0.5, 0, 0, 0, 0, 0.95, -1, 0.55, c('#5c5d55', '#4a4b47', '#6b6a5f', '#3c3d3c'), [1, 0.5, 0.28]),
  oldtown: S(0.3, 0, 0, 0, 10, 0, 0.5, 0.8, c('#b0704a', '#c99a68', '#8e4f38', '#d8c19a'), [1, 0.6, 0.26]),
  exchange: S(1.5, 1, 0.66, 0, 2, 0.1, 0.1, 1.5, c('#6f8fa8', '#93aebd', '#4f6a80', '#b7c4c8'), [0.66, 0.86, 1]),
  heights: S(1.05, 0.55, 0.2, 0, 56, 0.1, 1, 0.9, c('#ded6c2', '#c9c4b2', '#b9c0a8', '#e8e2d4'), [1, 0.85, 0.62]),
  launch: S(0.42, 0, 0, 0, 0, 0.55, 0, 1, c('#8d8f8c', '#a7a59c', '#70757a', '#c07a34'), [1, 0.66, 0.34]),
  palace: S(0.66, 0, 0, 0, 0, 1, 0.3, 1.1, c('#cfc4ab', '#bfb296', '#ddd4bf', '#a99a7c'), [1, 0.86, 0.6]),
  arcades: S(0.5, 0, 0, 0, 0, 0.7, 0.2, 1.3, c('#b98a5a', '#7f9f92', '#d1b98c', '#9c5e44'), [1, 0.76, 0.46]),
  strip: S(0.85, 0.4, 0.26, 0, 0, 0.1, 0, 2.6, c('#3a3340', '#6a5340', '#8f7340', '#4a3a52'), [1, 0.56, 0.5]),
  motor: S(0.42, 0, 0, 0, 0, 0.3, 0, 1, c('#8a4a30', '#5f6468', '#a5692f', '#4c5054'), [1, 0.5, 0.18]),
  folk1: S(0.45, 0, 0, 0, 10, 0, 0.3, 0.9, c('#b5683e', '#c79a5c', '#7d6a50', '#a84e38'), [1, 0.66, 0.36]),
  folk2: S(0.5, 0, 0, 0, 8, 0, 0.3, 1.5, c('#6a5a88', '#8a6a78', '#4f6a84', '#a58a60'), [0.9, 0.62, 1]),
  lowlights: S(0.62, 0, 0, 0, 0, 0.05, 0, 1.7, c('#3b2c35', '#5a3a3c', '#2e2b36', '#6b4a44'), [1, 0.2, 0.42]),
  stacks: S(0.75, 0, 0, 560, 0, 0.55, 0, 1.5, c('#8c7862', '#a08a6c', '#6f655b', '#94644a'), [1, 0.72, 0.42]),
  folk3: S(0.42, 0, 0, 0, 30, 0, 0.8, 0.75, c('#a8a888', '#8f9a78', '#c4b894', '#7c8468'), [0.8, 1, 0.66]),
  voice: S(0.9, 0.7, 0.3, 0, 2, 0.1, 0.1, 1.3, c('#a9b4b8', '#8795a0', '#c6c9c6', '#5f6d78'), [0.42, 0.92, 1]),
  pleasure: S(0.32, 0, 0, 0, 92, 0, 1, 1.2, c('#d8c4a4', '#c9a184', '#b8c0a0', '#e0d4bc'), [0.95, 0.9, 0.55]),
};
/** What an ordinary district of the planet is mostly given to, and how many of them there are for each. */
export const FLAVOURS = ['homes', 'finance', 'lights', 'market', 'works', 'folk', 'grand', 'green'] as const;
export type Flavour = (typeof FLAVOURS)[number];
/** Where one ends and the next begins, of 1. */
export const CUTS = [0.267, 0.367, 0.467, 0.6, 0.733, 0.833, 0.933] as const;
export const FLAVOUR_SHAPE: Record<Flavour, Shape & { temper: Temper; lively: number; /** Painted and built so much less like the rest. */ }> = {
  homes: { ...S(1.05, 0.35, 0, 0, 5, 0.7, 0.15, 1.15, c('#9a8d7c', '#84796c', '#b0a08a', '#6f6a66'), [1, 0.74, 0.44]), temper: 'old', lively: 0.45 },
  finance: { ...S(1.5, 1, 0, 0, 2, 0.1, 0.1, 1.5, c('#7d97a8', '#a3b3ba', '#56687a', '#c3c9c8'), [0.7, 0.88, 1]), temper: 'grand', lively: 0.6 },
  lights: { ...S(0.9, 0.6, 0, 0, 2, 0.05, 0, 2.3, c('#3c3440', '#574a50', '#2f3440', '#73583e'), [1, 0.36, 0.66]), temper: 'neon', lively: 1 },
  market: { ...S(0.55, 0.2, 0, 0, 5, 0.15, 0.3, 1.2, c('#c08a58', '#a8683f', '#d2b184', '#87705a'), [1, 0.68, 0.34]), temper: 'market', lively: 0.95 },
  works: { ...S(0.5, 0, 0, 0, 0, 0.25, 0, 1, c('#7a4a36', '#5d6063', '#96602f', '#494b4e'), [1, 0.44, 0.14]), temper: 'works', lively: 0.5 },
  folk: { ...S(0.55, 0.15, 0, 0, 14, 0, 0.5, 0.95, c('#a9744e', '#8a8a68', '#7a6a84', '#bf9c6a'), [0.95, 0.72, 0.62]), temper: 'market', lively: 0.85 },
  grand: { ...S(0.9, 0.8, 0, 0, 22, 0.85, 0.5, 1.15, c('#d2c6ab', '#bdb097', '#e0d8c6', '#a4967a'), [1, 0.86, 0.6]), temper: 'grand', lively: 0.6 },
  green: { ...S(0.5, 0.2, 0, 0, 86, 0.1, 1, 0.6, c('#c6c0a2', '#a7ab88', '#dcd5bd', '#8b9474'), [0.9, 1, 0.66]), temper: 'garden', lively: 0.5 },
};
/** A district's, by nothing but its address. */
export const flavourAt = (face: number, cx: number, cy: number, N: number): Flavour => { const b = (cellHash(face + 140, cx >> 5, cy >> 5, N) & 255) / 255; let i = 0; while (i < CUTS.length && b >= CUTS[i]!) i++; return FLAVOURS[i]!; };

/** Giants of Venar Prime stop short of the palace, by law: 560 metres and up to so many more. Everybody else's may go higher. */
export const GIANT = { prime: 1120, world: 1950 } as const;
/** How much bigger than the district would have it a giant on this block may be: 0 to 1. Mirrored in the shader. */
export const shaped = (s: Shape, hub: number, cx: number, cy: number) => Math.max(hub * s.giants, s.core && s.core * Math.max(0, 1 - Math.hypot((cx & 7) - 3.5, (cy & 7) - 3.5) / 4.6));
/** What is added for living in a heap. Mirrored in the shader. */
export const heaped = (s: Shape, r: number, cx: number, cy: number) => (s.mount ? s.mount * (0.82 + 0.3 * r) * Math.max(0, 1 - Math.max(Math.abs((cx & 7) - 3.5), Math.abs((cy & 7) - 3.5)) / 4.1) : 0);

/** What the districts of a people's world are roofed and faced with as seen from above, four of each: they lie across it in strips, this way and that, like something woven. Linear. */
export const WEAVE: Record<HullStyle, readonly [Rgb, Rgb, Rgb, Rgb]> = {
  iron: [[0.185, 0.19, 0.205], [0.3, 0.19, 0.1], [0.47, 0.335, 0.14], [0.43, 0.4, 0.35]],
  brass: [[0.42, 0.31, 0.19], [0.36, 0.18, 0.1], [0.16, 0.24, 0.2], [0.5, 0.42, 0.3]],
  clean: [[0.5, 0.51, 0.52], [0.24, 0.3, 0.36], [0.14, 0.25, 0.29], [0.44, 0.4, 0.34]],
  patched: [[0.27, 0.12, 0.07], [0.1, 0.18, 0.18], [0.34, 0.23, 0.09], [0.2, 0.19, 0.17]],
  crystal: [[0.17, 0.14, 0.34], [0.1, 0.22, 0.32], [0.34, 0.16, 0.32], [0.28, 0.28, 0.42]],
  organic: [[0.13, 0.2, 0.08], [0.42, 0.37, 0.24], [0.2, 0.25, 0.11], [0.36, 0.25, 0.15]],
};
/** Which of the four a district has. Oblongs of two to sixteen districts a side, each in strips one way or the other. Mirrored in the shader. */
export function weaveAt(face: number, cx: number, cy: number): number {
  const X = cx >> 5, Y = cy >> 5;
  for (let k = 5; ; k--) {
    const x = X >> k, y = Y >> k, h = cellHash(face + 150, x, y, k); if (k > 1 && (k === 5 || (h & 255) >= 96)) continue;
    const n = k > 1 ? 2 : 1, i = (((h >>> 8) & 1 ? X - (x << k) : Y - (y << k)) << n) >> k; return (cellHash(face + 151, x * 4 + i, y, k) >>> 5) & 3;
  }
}
