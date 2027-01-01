import { hex, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { HullStyle } from './civ';

/**
 * What makes one town itself and not the next. Every people has its own way of building (HullStyle);
 * inside that, each city has a temper, a taste in colour and one great thing you can see from everywhere.
 */
export type Temper = 'market' | 'garden' | 'works' | 'neon' | 'old' | 'grand';
export interface CityLook {
  temper: Temper;
  /** Wall colours the whole town leans toward, most loved first. */
  walls: Rgb[];
  /** Awnings, banners, shutters, stalls. */
  cloth: Rgb[];
  /** Signs and lit boards. */
  neon: Rgb[];
  /** Times the ordinary height of its people's buildings. */
  tall: number;
  /** 0 bare to 1 overgrown. */
  green: number;
  /** 0 quiet to 1 all night long: signs, boards, people about. */
  lively: number;
  /** Nobody here but grown-ups. */ adults?: boolean;
  seed: number;
  /** In a ward of Venar Prime: whose ways of building are mixed here, if not the town's own, and how many times as high. */ hands?: readonly HullStyle[]; lift?: number;
}
const h = (...c: string[]) => c.map(hex);
/** What goes with each, before one town's own taste. */
export const TEMPERS: Record<Temper, Omit<CityLook, 'temper' | 'walls' | 'seed'>> = {
  market: { cloth: h('#c8452f', '#e0a030', '#2f7d78', '#e8dcc0', '#7a3b62'), neon: h('#ffb35c', '#ff6a4a', '#59d6c4'), tall: 0.85, green: 0.45, lively: 0.9 },
  garden: { cloth: h('#e6e0c8', '#6f9a58', '#d98a6a', '#4f7f8a'), neon: h('#ffe2a8', '#9fe08a', '#8fd0ff'), tall: 0.9, green: 1, lively: 0.5 },
  works: { cloth: h('#d07a28', '#5c6670', '#a33a2a', '#c9b27a'), neon: h('#ff9a3c', '#ffd24a', '#ff5a36'), tall: 1, green: 0.15, lively: 0.55 },
  neon: { cloth: h('#d23a78', '#2a6fd0', '#7a3fd0', '#20242c', '#e8e8ee'), neon: h('#ff3f8e', '#38d6ff', '#a45cff', '#ffe14a', '#4dff9e'), tall: 1.35, green: 0.2, lively: 1 },
  old: { cloth: h('#8a3a30', '#3f5a4a', '#c9a45a', '#3a4a6a'), neon: h('#ffc47a', '#ffa25a'), tall: 0.75, green: 0.55, lively: 0.6 },
  grand: { cloth: h('#1f3f6a', '#b08a3a', '#e8e4da', '#7a2030'), neon: h('#ffe9c4', '#a8d4ff', '#ffd27a'), tall: 1.25, green: 0.6, lively: 0.7 },
};
const WALLS: Record<HullStyle, Rgb[][]> = {
  brass: [h('#c9ad82', '#b8926a', '#8f6a4d', '#d3c0a0'), h('#b0623f', '#c98a5e', '#dcc3a0', '#7f4a38'), h('#d8c9a8', '#c2ae8c', '#a3b0a2', '#9a7a58')],
  clean: [h('#e4e6e6', '#c2cacf', '#e9e4da', '#8b98a3'), h('#e9dfce', '#d8c4a8', '#c9d2d4', '#f0ece2'), h('#9fb2be', '#dfe6ea', '#6f8492', '#c9d6dc')],
  patched: [h('#94644a', '#857462', '#66756f', '#a08258'), h('#3f6a6e', '#a8643c', '#8c8a7c', '#c09a4a'), h('#7a4a44', '#5a6a80', '#9a8a6a', '#6f6a62')],
  crystal: [h('#7d74b8', '#5f63a8', '#9a86c4', '#5a6f9e'), h('#4f8f9e', '#6ab0b0', '#7a86c0', '#3f6f8e'), h('#b07aa8', '#8a5f9e', '#c49ab8', '#6a5a90')],
  organic: [h('#cbbd98', '#b8ab88', '#d8cfb4', '#8f8a6a'), h('#d0a98a', '#c4937a', '#e2d2b8', '#a08a70'), h('#a9b89a', '#c4ccb0', '#8a9a80', '#dcd8c4')],
  iron: [h('#74726f', '#5f5d5a', '#8b8883', '#4a4847'), h('#555250', '#6a6765', '#3d3b3c', '#7f7b77'), h('#96928b', '#716e6b', '#5a5756', '#a39f98')],
};
const LEAN: Record<HullStyle, readonly (readonly [Temper, number])[]> = {
  brass: [['market', 4], ['old', 4], ['grand', 2], ['works', 1.5]],
  clean: [['grand', 3], ['neon', 3], ['garden', 2], ['market', 1]],
  patched: [['works', 4], ['market', 3], ['neon', 2.5]],
  crystal: [['neon', 3], ['garden', 2], ['grand', 3]],
  organic: [['garden', 5], ['old', 2], ['market', 2]],
  iron: [['grand', 1]],
};

/** Whether a people ever builds towns of this temper. */
export const leans = (style: HullStyle, t: Temper) => LEAN[style].some(([k]) => k === t);

/** The look of a town. A city world has one per district, so it changes as you cross it. */
export function cityLook(seed: number, style: HullStyle): CityLook {
  const r = new Rng(seed ^ 0x10ac), temper = r.weighted(LEAN[style]), t = TEMPERS[temper];
  // One tailor, one colour, one idea.
  if (style === 'iron') return { temper, cloth: h('#a80f1c', '#8f0c18', '#a80f1c', '#17151a'), neon: h('#ff3a2a', '#ffe0c4', '#ff2418'), walls: r.pick(WALLS[style]), tall: 1.3 * r.range(0.95, 1.15), green: 0.12, lively: 0.42, seed };
  return { temper, ...t, walls: r.pick(WALLS[style]), tall: t.tall * r.range(0.9, 1.15), green: Math.min(1, t.green * r.range(0.8, 1.2)), lively: Math.min(1, t.lively * r.range(0.85, 1.1)), seed };
}
