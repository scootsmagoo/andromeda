import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';

/** Where everything is round the old star, and the sums the game of it goes by. Metres from its middle, its own axes: the hoop lies in the XZ plane. No drawing here. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How big the star is, the hoop round it, how long its towns' legs are, and how far down the longest one goes. */
export const R = 10e3, HOOP = 17.5e3, LEGS = 760, LAMP = 12.3e3;
/** Out here nothing it throws can reach: where the ferries wait. */
export const HARBOUR = 34e3;
export const at = (angle: number, r: number, y = 0, out = V()) => out.set(Math.cos(angle) * r, y, Math.sin(angle) * r);

export interface Town { name: string; angle: number; /** What it looks like: which of the kits. */ kind: number }
/** The usual way in is at angle 0: what is to be done first is nearest to it. */
export const TOWNS: readonly Town[] = [
  { name: 'Warmside', angle: 0.16, kind: 0 }, { name: 'Toast', angle: 1.0, kind: 1 }, { name: 'Lower Kettle', angle: -0.85, kind: 2 }, { name: 'Ember Row', angle: 2.35, kind: 0 }, { name: 'Mantelpiece', angle: -2.3, kind: 1 },
];
/** The stilt with the lamp house at the bottom of it. */
export const LAMP_AT = 0.52;
/** Round heat shields, hung about for ships to get behind, and three moons that do as well. */
export interface Shade { at: V3; r: number; moon: boolean }
export const SHADES: readonly Shade[] = [
  ...([[-0.12, 21.5e3, 1500, 1050], [0.36, 23e3, -1700, 1150], [0.98, 24e3, 1300, 950], [-0.62, 22.5e3, 1900, 1100], [-1.02, 24.5e3, -1300, 950], [2.2, 23e3, 1200, 1000], [-2.4, 23.5e3, -1500, 1000]] as const).map(([a, r, y, s]) => ({ at: at(a, r, y), r: s, moon: false })),
  ...([[0.68, 28.5e3, -5200, 1700], [-0.36, 30e3, -4600, 1450], [-1.5, 29e3, 5200, 2000]] as const).map(([a, r, y, s]) => ({ at: at(a, r, y), r: s, moon: true })),
];
/** Whether something stands between a point and the star: what it throws comes straight out from the middle. */
export function sheltered(p: V3, shades: readonly Shade[] = SHADES, room = 0): boolean {
  const l = p.length(); if (l < 1) return false;
  for (const s of shades) { const along = (p.x * s.at.x + p.y * s.at.y + p.z * s.at.z) / l; if (along < s.at.length() * 0.6 || l < s.at.length()) continue; const d2 = s.at.lengthSq() - along * along; if (d2 < (s.r * (l / s.at.length()) - room) ** 2 && along > 0) return true; }
  return false;
}
/** The nearest place out of the light, and which of them makes it. */
export function shelter(p: V3, out = V()): Shade { let best = SHADES[0]!, far = Infinity; for (const s of SHADES) { const d = behind(s, out).distanceToSquared(p); if (d < far) { far = d; best = s; } } behind(best, out); return best; }
export const behind = (s: Shade, out = V()) => out.copy(s.at).multiplyScalar(1 + (s.moon ? s.r * 1.55 : 520) / s.at.length());

/** Something it throws: seconds of warning, how fast it comes, metres a second, how wide, as the cosine of half of it, and how long it takes to go by. */
export const FLARE = { warn: 8, speed: 5200, wide: 0.86, long: 9e3, far: 52e3 } as const;
export interface Flare { dir: V3; t: number; hit: boolean; big: number }
/** How far out the front of it has got. */
export const front = (f: Flare) => (f.t < FLARE.warn ? 0 : R + (f.t - FLARE.warn) * FLARE.speed);
export const spentAt = (FLARE.far + FLARE.long - R) / FLARE.speed + FLARE.warn;
/** 0 to 1: how much of it is about a point. */
export function scorch(f: Flare, p: V3): number { const l = p.length(), w = front(f); if (!w || l > w || l < w - FLARE.long || l > FLARE.far || l < R) return 0; return p.dot(f.dir) / l > FLARE.wide ? 1 - smoothstep(FLARE.far * 0.8, FLARE.far, l) : 0; }

/** Seven boats adrift: a loose arc on the near side, so that whoever comes in meets them on the way. */
export function adrift(seed: number): V3[] { const r = new Rng(seed ^ 0xb0a7); return Array.from({ length: 7 }, (_, i) => at(-0.34 + i * 0.125, 24.5e3 + Math.sin(i * 1.9) * 2300 + r.range(-300, 300), Math.cos(i * 1.4) * 1500 + r.range(-250, 250))); }
/** Hoops of fire standing on the star, and the way through under them to the lamp house. Feet as directions, height over the ground at the top. */
export interface Arch { a: V3; b: V3; high: number; /** The hole in the middle of it, and how wide. */ gate: V3; r: number; go: V3 }
export function arches(): Arch[] {
  const out: Arch[] = [], N = 5; for (let i = 0; i < N; i++) {
    const w = i / (N - 1), a = LAMP_AT + 1.05 - w * 0.86, lat = 0.2 * Math.sin(w * 5.2) * (1 - w * 0.75), p = V(Math.cos(a) * Math.cos(lat), Math.sin(lat), Math.sin(a) * Math.cos(lat)), a2 = a - 0.05, lat2 = 0.2 * Math.sin((w + 0.05) * 5.2) * (1 - w * 0.75), go = V(Math.cos(a2) * Math.cos(lat2), Math.sin(lat2), Math.sin(a2) * Math.cos(lat2)).sub(p).normalize(), side = V().crossVectors(go, p).normalize(), half = 0.105 + 0.02 * Math.sin(i * 2.1);
    const foot = (s: number) => p.clone().addScaledVector(side, s * half).normalize(), high = 1950 + 250 * Math.sin(i * 1.7); out.push({ a: foot(-1), b: foot(1), high, gate: p.clone().multiplyScalar(R + 1050), r: 760, go });
  } return out;
}

// ---------------------------------------------------------------- the run
/** How long the run is, metres; where the front of the convoy waits; and how the wall behind comes on: metres a second at the start and at the end. */
export const RUN = { from: 36.5e3, to: 208e3, slow: 1750, fast: 2650, lead: 7000 } as const;
/** How fast the wall comes at a point along the way, 0 to 1, with so much room left. It never quite lets go of anybody, nor quite catches somebody who is trying. */
export const chase = (k: number, gap: number) => (RUN.slow + (RUN.fast - RUN.slow) * smoothstep(0, 1, k)) * (0.62 + 0.62 * clamp(gap / RUN.lead, 0, 1.4));
export interface Rib { /** Metres along, and to the side and up. */ z: number; x: number; y: number; r: number }
export interface Lump extends Rib { spin: number; kind: 'hoop' | 'rock' | 'dust'; seed: number }
/** The way out: streams left by the boats in front, to be ridden; pieces of the hoop and of the shields, tumbling; and the great balls of dust. The middle of the way winds a little. */
const bend = (z: number) => 2300 * Math.sin(z / 21e3) + 900 * Math.sin(z / 9.7e3 + 1), hill = (z: number) => 1700 * Math.sin(z / 17e3 + 2) + 380 * Math.sin(z / 6.1e3);
export const winding = (z: number, out = V()) => { const k = smoothstep(RUN.from, RUN.from + 9000, z); return out.set((bend(z) - bend(RUN.from)) * k, (hill(z) - hill(RUN.from)) * k, z); };
export function course(seed: number): { ribs: Rib[]; lumps: Lump[] } {
  const r = new Rng(seed ^ 0x9e11), ribs: Rib[] = [], lumps: Lump[] = [], w = V();
  for (let z = RUN.from + 7000; z < RUN.to - 9000; z += 5400 + r.range(0, 1700)) { winding(z, w); ribs.push({ z, x: w.x + r.range(-420, 420), y: w.y + r.range(-300, 300), r: 330 }); }
  for (let z = RUN.from + 11e3; z < RUN.to - 14e3; z += 2100 + r.range(0, 1300)) {
    winding(z, w); const a = r.range(0, TAU), far = r.range(260, 2600), near = ribs.reduce((m, q) => Math.min(m, Math.hypot(q.z - z, q.x - w.x - Math.cos(a) * far, q.y - w.y - Math.sin(a) * far)), 1e9); const kind = lumps.length % 4 === 3 ? 'rock' : 'hoop', size = kind === 'rock' ? r.range(150, 330) : r.range(130, 260);
    if (near < size + 700) continue; lumps.push({ z, x: w.x + Math.cos(a) * far, y: w.y + Math.sin(a) * far, r: size, spin: r.range(-0.8, 0.8), kind, seed: r.next() });
  }
  // Dust, as big as moons, one side and then the other, with the way going close by.
  [[62e3, 1, 4200], [92e3, -1, 5200], [124e3, 1, 6300], [155e3, -1, 5400], [184e3, 1, 7600]].forEach(([z, s, size], i) => { winding(z!, w); lumps.push({ z: z!, x: w.x + s! * (size! + 1500), y: w.y + (i % 2 ? -900 : 700), r: size!, spin: 0.02, kind: 'dust', seed: i * 0.21 + 0.1 }); });
  return { ribs, lumps };
}

// ---------------------------------------------------------------- how it went
/** What there was to get out, and what of it the player brought out themselves. */
export const WORTH = { boats: 7, tow: 5, herd: 8, bus: 10, keep: 6 } as const;
export type Job = keyof typeof WORTH;
export const JOBS = Object.keys(WORTH) as Job[];
export const verdict = (n: number, of = Object.values(WORTH).reduce((a, b) => a + b, 0)) => (n >= of ? 'Nobody else had to lift a finger' : n > of * 0.8 ? 'The ferries hardly had to help' : n > of * 0.5 ? 'The ferries fetched the rest' : 'The ferries were busy');
/** How far gone the star is with so many jobs behind it: 0 to 1. */
export const age = (done: number) => clamp(done / 5, 0, 1);
/** Seconds from one beat of it to the next. */
export const beat = (a: number) => 3.4 - 2.55 * a ** 0.8;
/** Metres a second that the small bang puts on something of some size, so far away: less the further, and very little for what is as big as a station. */
export const blown = (far: number, radius: number, reach: number) => 950 * clamp(1.15 - far / reach, 0, 1) * Math.min(1, 30 / Math.max(radius, 1));
