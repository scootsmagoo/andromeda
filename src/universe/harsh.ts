import type { Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { PlanetType } from './types';

/**
 * Where nothing ought to live there is usually a crack in the ground with something warm coming out of it, and everybody for a kilometre
 * round sitting beside it. What such a place has, and when it blows. Numbers only.
 */
export type VentKind = 'smoker' | 'frost' | 'mud' | 'spring';
export const KIND: Partial<Record<PlanetType, VentKind>> = { molten: 'smoker', barren: 'frost', toxic: 'mud', ice: 'spring' };
/** One to a square this wide, or none. */
export const VENT_CELL = 760, OFTEN = 0.62;
export interface Look { name: string; note: string; /** What the chimneys are made of, and the crust on them. */ rock: Rgb; crust: Rgb; throat: Rgb; hot: number; /** Mats, from the middle out. */ mats: [Rgb, Rgb, Rgb]; step: Rgb; tube: Rgb; plume: Rgb; lit: number; smoke: Rgb; /** What grows in the chimney that somebody would pay for. */ gift: string; /** What the blast does to whoever stands in it. */ hurt: number }
export const LOOK: Record<VentKind, Look> = {
  smoker: { name: 'Smoking vent', note: 'Hot enough to cook on. Something has moved in round it.', rock: [0.045, 0.04, 0.042], crust: [0.5, 0.36, 0.04], throat: [1, 0.36, 0.06], hot: 3.2, mats: [[0.5, 0.4, 0.06], [0.36, 0.09, 0.03], [0.05, 0.2, 0.18]], step: [1, 0.5, 0.1], tube: [0.5, 0.46, 0.4], plume: [0.62, 0.03, 0.05], lit: 0.25, smoke: [0.16, 0.14, 0.14], gift: 'sulphur', hurt: 26 },
  frost: { name: 'Cold vent', note: 'Gas and frost from deep down. Low gravity does the rest: stand on it when it blows.', rock: [0.34, 0.44, 0.52], crust: [0.62, 0.72, 0.8], throat: [0.3, 0.75, 1], hot: 1.6, mats: [[0.12, 0.05, 0.22], [0.05, 0.07, 0.16], [0.16, 0.14, 0.15]], step: [0.25, 0.85, 1], tube: [0.5, 0.62, 0.7], plume: [0.14, 0.62, 0.8], lit: 1.3, smoke: [0.8, 0.92, 1], gift: 'frost', hurt: 0 },
  mud: { name: 'Mud pot', note: 'It bubbles, it stinks, and it is the best address for miles.', rock: [0.2, 0.17, 0.08], crust: [0.42, 0.42, 0.1], throat: [0.7, 0.9, 0.2], hot: 0.9, mats: [[0.3, 0.36, 0.05], [0.28, 0.08, 0.26], [0.09, 0.14, 0.05]], step: [0.75, 1, 0.25], tube: [0.46, 0.4, 0.2], plume: [0.66, 0.34, 0.04], lit: 0.5, smoke: [0.62, 0.66, 0.36], gift: 'resin', hurt: 14 },
  spring: { name: 'Hot spring', note: 'Warm water under the ice has found the way out. So has everybody else.', rock: [0.52, 0.5, 0.46], crust: [0.66, 0.62, 0.54], throat: [0.15, 0.7, 0.75], hot: 0.8, mats: [[0.08, 0.34, 0.34], [0.6, 0.3, 0.03], [0.3, 0.16, 0.05]], step: [1, 0.72, 0.25], tube: [0.56, 0.52, 0.46], plume: [0.66, 0.08, 0.05], lit: 0.35, smoke: [0.9, 0.95, 1], gift: 'lumen', hurt: 12 },
};
export interface Chimney { x: number; z: number; h: number; r: number; lean: number; turn: number; seed: number }
export interface Tube { x: number; z: number; h: number; lean: number; turn: number; hue: number }
export interface VentPlan { kind: VentKind; look: Look; seed: number; /** The first is the one that blows. */ chimneys: Chimney[]; tubes: Tube[]; /** How far the mats reach, about. */ reach: number; /** Seconds from one blast to the next, and how long one lasts. */ every: number; last: number; phase: number; /** Metres a second. */ speed: number }

export const hasVent = (seed: number) => (hash32(seed, 0x7e47) >>> 0) / 4294967296 < OFTEN;
export function ventPlan(kind: VentKind, seed: number, gravity: number): VentPlan {
  const r = new Rng(hash32(seed, 0x6a5)), look = LOOK[kind], tall = kind === 'mud' ? 0.45 : kind === 'spring' ? 0.5 : 1, n = r.int(3, 6), reach = r.range(9, 13), chimneys: Chimney[] = [{ x: 0, z: 0, h: r.range(2.2, 3.4) * tall, r: r.range(1.1, 1.5), lean: 0, turn: r.range(0, 6.28), seed: r.next() * 9 }];
  for (let i = 1; i < n; i++) { const a = i * 2.4 + r.range(-0.4, 0.4), d = r.range(2.6, 5.4); chimneys.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, h: r.range(1.6, 6.5) * tall, r: r.range(0.45, 0.95), lean: r.range(0, 0.22), turn: r.range(0, 6.28), seed: r.next() * 9 }); }
  // In clumps, close to the warmth, and never in a doorway.
  const tubes: Tube[] = [], clumps = r.int(6, 9); for (let c = 0; c < clumps; c++) { const a = (c / clumps) * 6.283 + r.range(-0.3, 0.3), d = r.range(3.6, reach * 0.82), x = Math.cos(a) * d, z = Math.sin(a) * d, hue = r.next(), m = r.int(9, 22), wide = 0.35 + m * 0.035; for (let i = 0; i < m; i++) { const q = i * 2.4, e = Math.sqrt((i + 0.5) / m) * wide, px = x + Math.cos(q) * e, pz = z + Math.sin(q) * e; if (chimneys.some((k) => Math.hypot(k.x - px, k.z - pz) < k.r * 1.25)) continue; tubes.push({ x: px, z: pz, h: r.range(0.5, 1.5) * (1.15 - 0.5 * (e / wide)), lean: 0.1 + 0.4 * (e / wide), turn: q + r.range(-0.3, 0.3), hue: hue * 0.7 + r.next() * 0.3 }); } }
  const H = kind === 'frost' ? 46 : kind === 'smoker' ? 24 : kind === 'spring' ? 20 : 7; return { kind, look, seed, chimneys, tubes, reach, every: r.range(70, 130), last: kind === 'mud' ? 3.5 : 7, phase: r.next(), speed: Math.sqrt(2 * Math.max(0.4, gravity) * H) };
}
/** When the blast that is on, or was last on, began, by a clock in seconds; and when the next does. */
export function blasts(p: VentPlan, t: number): { from: number; next: number } { const k = Math.floor(t / p.every - p.phase), from = (k + p.phase) * p.every; return { from, next: from + p.every }; }
/** Of somebody knocking in time with a hammer that falls every `beat`: how far out they were, 0 right on it to 1 exactly wrong. */
export const offBeat = (t: number, beat: number) => { const q = (((t / beat) % 1) + 1) % 1; return Math.min(q, 1 - q) * 2; };
