import { Rng, hash32 } from '../core/rng';
import type { PlanetDef, PlanetType } from './types';

/** Who lives where: one giant to a lair, no two alike on one world, and the same ones for everybody. No drawing and no doing. */
export type GiantId = 'walker' | 'moth' | 'swimmer' | 'tenant' | 'sitter' | 'mother' | 'grasper' | 'singer' | 'stoker' | 'sleeper';
export const GIANTS: readonly GiantId[] = ['walker', 'moth', 'swimmer', 'tenant', 'sitter', 'mother', 'grasper', 'singer', 'stoker', 'sleeper'];
/** How commonly each is found on a sort of world. */
const HOMES: Partial<Record<PlanetType, Partial<Record<GiantId, number>>>> = {
  terran: { walker: 3, moth: 2, mother: 2, tenant: 1, singer: 1, grasper: 1 }, ocean: { tenant: 3, walker: 2, singer: 2, moth: 1, mother: 1 }, exotic: { grasper: 3, moth: 2, singer: 2, mother: 1, walker: 1 },
  desert: { swimmer: 4, sitter: 2, mother: 1, tenant: 1 }, ice: { singer: 3, sitter: 2, sleeper: 2, walker: 1 }, toxic: { grasper: 4, mother: 2, tenant: 1 }, molten: { stoker: 5, sitter: 1 }, barren: { sleeper: 3, sitter: 3, tenant: 1 },
};
export function giantAt(d: Pick<PlanetDef, 'seed' | 'type' | 'atmosphere'>, nth: number): GiantId {
  const own = HOMES[d.type] ?? { sitter: 1, sleeper: 1 }, all = (Object.entries(own) as [GiantId, number][]).filter(([g]) => d.atmosphere || g === 'sitter' || g === 'sleeper' || g === 'tenant'); if (!all.length) return 'sleeper';
  // Drawn from a hat, one after the other, so that the second is never the first again.
  const hat = all.map(([g, w]) => ({ g, k: Math.pow(new Rng(hash32(d.seed, 0x1a12, ...[...g].map((c) => c.charCodeAt(0)))).next(), 1 / w) })).sort((a, b) => b.k - a.k); return hat[nth % hat.length]!.g;
}
export interface Deeds { /** What was done about each lair, by world and then by stead. */ [world: string]: Record<string, 'friend' | 'slain' | 'gone'> }
/** As it ought to be, whatever the browser gave back. */
export function mendDeeds(raw: unknown): Deeds { const o: Deeds = {}; if (typeof raw !== 'object' || !raw) return o; for (const [w, l] of Object.entries(raw)) if (typeof l === 'object' && l) for (const [s, v] of Object.entries(l as object)) if (v === 'friend' || v === 'slain' || v === 'gone') (o[w] ??= {})[s] = v; return o; }

/** A tune to be played back: notes of five, never the same twice running, longer each time. */
export function phrase(seed: number, round: number): number[] { const r = new Rng(hash32(seed, 0x50, round)), out: number[] = []; for (let i = 0; i < 3 + round; i++) { let n = r.int(0, 4); if (n === out[i - 1]) n = (n + 1 + r.int(0, 2)) % 5; out.push(n); } return out; }
/** What has been played against what was asked: how many right so far, or -1 as soon as one is wrong. */
export const heard = (ask: readonly number[], got: readonly number[]) => (got.every((n, i) => n === ask[i]) ? got.length : -1);

/** A hill to climb: height over its foot at a point, metres. A long way up on one side and a drop on the other. `R` is how far it reaches. */
export interface Hill { x: number; z: number; R: number; h: number; /** Which way the easy side faces. */ way: number; /** Half the flat top. */ top: number; seed: number }
export function hillAt(H: Hill, x: number, z: number): number {
  const dx = x - H.x, dz = z - H.z, r = Math.hypot(dx, dz); if (r >= H.R) return 0; const a = Math.atan2(dx, dz) - H.way, easy = Math.pow(0.5 + 0.5 * Math.cos(a), 2.2), edge = H.top + (H.R - H.top) * (0.3 + 0.7 * easy), w = Math.sin(a * 5 + H.seed % 7) * 0.05 + Math.sin(a * 11 + H.seed % 5) * 0.03;
  const t = Math.min(1, Math.max(0, (edge * (1 + w) - r) / (edge * (1 + w) - H.top))), k = t * (1.15 - 0.15 * t), rough = (Math.sin(x * 0.7 + H.seed) * Math.sin(z * 0.62) * 0.35 + Math.sin(x * 0.23) * Math.cos(z * 0.27 + H.seed) * 0.6) * (1 - easy) * t * (1 - t) * 3; return Math.max(0, H.h * Math.min(1, k) + rough);
}
