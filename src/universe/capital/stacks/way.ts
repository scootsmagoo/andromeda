import type { Rng } from '../../../core/rng';
import { Skin, type Block, type SkinId, type Vol } from '../../cityvol';
import type { PlotForm } from '../kit';

/** The Way Down: what still shows of the city underneath. The top of a clock tower leans out of the paving, with one or two roofs and the chimneys of a street round it, and new towers stand about it on legs so as not to touch. Pure. */
export const CLOCK = { x: 0, z: -6, half: 7, eaves: 17, face: 6.2 };
/** Ridges of old roofs, sunk to the gutters: x, z, half length, half width, height, which way they run. */
export const ROOFS: readonly (readonly [number, number, number, number, number, 0 | 1])[] = [[-36, 16, 15, 6, 6, 0], [34, 20, 12, 6, 7, 0], [-40, -20, 6, 13, 5, 1], [38, -18, 6, 15, 6.5, 1], [-16, 40, 11, 5.5, 4, 0], [22, 46, 5.5, 9, 4.6, 1]];
const S = Skin;
export const wayForm: PlotForm = (o: Block, rng: Rng) => {
  const box = (x: number, z: number, hx: number, hz: number, b: number, t: number, skin: SkinId, hue: [number, number, number], n = 4, taper = 1) => void o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed: rng.seed(), hue, bare: true } as Vol), stone: [number, number, number] = [0.34, 0.26, 0.17], slate: [number, number, number] = [0.1, 0.13, 0.15], C = CLOCK;
  box(C.x, C.z, C.half, C.half, 0, C.eaves, S.Stone, stone); box(C.x, C.z, C.half + 0.9, C.half + 0.9, C.eaves, C.eaves + 1.2, S.Stone, stone); box(C.x, C.z, C.half - 0.4, C.half - 0.4, C.eaves + 1.2, C.eaves + 21, S.Metal, [0.09, 0.3, 0.24], 4, 0.06); for (const a of [-1, 1]) for (const b of [-1, 1]) { box(C.x + a * C.half, C.z + b * C.half, 1.2, 1.2, C.eaves + 1.2, C.eaves + 5, S.Stone, stone); box(C.x + a * C.half, C.z + b * C.half, 1.3, 1.3, C.eaves + 5, C.eaves + 9, S.Metal, [0.09, 0.3, 0.24], 4, 0.05); }
  for (const [x, z, hx, hz, h, along] of ROOFS) { const n = 4; for (let i = 0; i < n; i++) { const f = 1 - i / n; box(x, z, along ? hx * f : hx, along ? hz : hz * f, (h * i) / n, (h * (i + 1)) / n, S.Solid, slate); } box(x + (along ? 0 : hx * 0.7), z + (along ? hz * 0.7 : 0), 0.9, 0.9, 0, h + 3.4, S.Brick, [0.35, 0.16, 0.1]); }
  // The new town, standing over it on stilts at the back, where there is somewhere to put a foot.
  for (const [x, z, h] of [[-58, -62, 120], [0, -66, 168], [58, -62, 138]] as const) { for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * 9, z + b * 8, 1.7, 1.7, 0, 24, S.Solid, [0.2, 0.2, 0.2]); box(x, z, 13, 12, 24, h, S.Industrial, [0.24, 0.24, 0.25]); box(x + 4, z - 2, 8, 8, h, h + 22, S.Punched, [0.27, 0.24, 0.2]); }
};
