import { clamp, lerp, smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { dirToFace, faceDir } from './cubesphere';
import { properName } from './names';
import type { Country } from './outskirts';
import type { Site } from './sites';
import type { Stead } from './steads';
import { smin, type Bench, type P3, type Under } from './underland';
import * as THREE from 'three';

/**
 * Small caves that are not halls on a string: each has one thing about it that no other has. They have squares of their own to be in, keep
 * clear of everything that was there before them, and are no business of sites.ts, so that no world loses or moves anything by them.
 */
export const SMALL = ['plumb', 'cells', 'sump', 'bellows', 'lowair', 'den', 'loose'] as const;
export type Small = (typeof SMALL)[number];
/** As far as what remembers, lists and enters it is concerned, a cave like any other. */
export interface Grot extends Site { sort: Small }
export const GROT_CELL = 4200;
export const isGrot = (id: string) => id[0] === 'g';
const NAMES: Record<Small, readonly string[]> = { plumb: ['Drop', 'Plumb', 'Well'], cells: ['Comb', 'Cells', 'Hive'], sump: ['Sump', 'Crossing', 'Siphon'], bellows: ['Bellows', 'Lung', 'Whistle'], lowair: ['Basin', 'Lees', 'Stale'], den: ['Den', 'Snore', 'Lair'], loose: ['Loose', 'Lightness', 'Lift'] };

// ---------------------------------------------------------------------------------------------
// Where they are.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Squares along one edge of a face of the world. */
const across = (R: number) => Math.max(1, Math.ceil((R * Math.PI * 0.5) / GROT_CELL));
export function grotCell(R: number, d: { x: number; y: number; z: number }): string { const n = across(R), c = dirToFace(d.x, d.y, d.z), at = (u: number) => clamp(Math.floor(((u + 1) / 2) * n), 0, n - 1); return `g${c.face}.${at(c.u)}.${at(c.v)}`; }
/** The one in a square, or nothing, from its id alone. `steads`: the roll of the world. */
export function grotAt(C: Country, steads: readonly Stead[], id: string): Grot | null {
  const T = C.terrain, R = T.R, n = across(R), [face, i, j] = id.slice(1).split('.').map(Number) as [number, number, number]; if (!isGrot(id) || !(face >= 0 && face < 6 && i >= 0 && i < n && j >= 0 && j < n) || !C.live) return null;
  const seed = hash32(hash32(T.def.seed, 0x6407), face, i, j), r = new Rng(seed); if (!r.chance(0.6)) return null;
  const mid = V(...faceDir(face, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1, [0, 0, 0])), e = V(0, Math.abs(mid.y) < 0.9 ? 1 : 0, Math.abs(mid.y) < 0.9 ? 0 : 1).cross(mid).normalize(), f = V().crossVectors(mid, e), H = (v: THREE.Vector3) => T.height(v.x, v.y, v.z), q = V();
  for (let k = 0; k < 7; k++) {
    const p = mid.clone().multiplyScalar(R).addScaledVector(e, r.range(-0.3, 0.3) * GROT_CELL).addScaledVector(f, r.range(-0.3, 0.3) * GROT_CELL).normalize(), h = H(p); if ((T.def.ocean && h < 8) || (T.def.type === 'molten' && h < 9) || T.cityAt(p.x, p.y, p.z, 2)) continue;
    // Seat axes, so that the way in looks downhill.
    const x = V(0, 1, 0).cross(p).normalize(); if (x.lengthSq() < 0.5) x.set(1, 0, 0); const z = V().crossVectors(x, p), at = (a: number, b: number) => H(q.copy(p).multiplyScalar(R).addScaledVector(x, a).addScaledVector(z, b).normalize()), gx = (at(15, 0) - at(-15, 0)) / 30, gz = (at(0, 15) - at(0, -15)) / 30, s = Math.hypot(gx, gz); if (s > 0.55) continue;
    if (C.sites.around(p, 700).some((o) => o.dir.distanceTo(p) * R < o.radius + 300) || steads.some((o) => o.dir.distanceTo(p) * R < o.radius + 320) || C.legsNear(p, 70).length || C.around(p, 420).some((o) => o.dir.distanceTo(p) * R < o.radius + 140)) continue;
    const sort = r.pick(SMALL); return { id, sort, kind: 'cave', seed, name: `${properName(new Rng(seed ^ 0x4a3e))} ${new Rng(seed ^ 0x91).pick(NAMES[sort])}`, hint: 'Hollow ground', radius: 24, dir: p, h, turn: Math.atan2(-gx, gz), tier: r.weighted([[1, 5], [2, 3], [3, 1]] as const) };
  }
  return null;
}
/** The squares round a place, its own first. */
export function grotCells(R: number, d: { x: number; y: number; z: number }): string[] {
  const p = V(d.x, d.y, d.z).normalize(), e = V(0, Math.abs(p.y) < 0.9 ? 1 : 0, Math.abs(p.y) < 0.9 ? 0 : 1).cross(p).normalize(), f = V().crossVectors(p, e), out = new Set<string>([grotCell(R, p)]), q = V(); for (let k = 0; k < 8; k++) out.add(grotCell(R, q.copy(p).multiplyScalar(R).addScaledVector(e, Math.cos(k * 0.785) * GROT_CELL * 0.8).addScaledVector(f, Math.sin(k * 0.785) * GROT_CELL * 0.8).normalize())); return [...out];
}

// ---------------------------------------------------------------------------------------------
// What they are like. Spots: `end` is what there is to do, `s0` and `s1` have a box.

export function planSmall(sort: Small, K: Bench): Under {
  const { base, put, lamp, spot, N, r, m, hill } = K, WARM: Rgb = [4.4, 2.6, 1.1], ramp = (u: Under, at: P3[], w = 1.9, thin?: number) => { u.roads.push({ at, w, ...(thin ? { thin } : {}) }); }, sill = (u: Under, z = -13, rad = 5) => { u.pads = [{ x: 0, y: u.door[1], z, r: rad, deep: 6, high: 6 }]; u.roads.unshift({ at: [[0, u.door[1], 1], [0, u.door[1], z]], w: 1.8, thin: 5 }); lamp(u, 0, u.door[1] + 2.6, -9, [2.2, 1.6, 1.1], 4, 18); };
  const fog = (id: string, n: number, s: [number, number], tint: Rgb[], more: object = {}) => ({ id, n, s, tint, off: 2, ...more });
  switch (sort) {
    case 'plumb': {
      // Straight down, with water at the bottom and a hole in the roof as big as a plate.
      const u = base({ A: 19, B: 21, roof: 62, low: -7, Hd: 46, rim: 2, rough: 1.5, cell: 1.1, h: (x, z) => -5 + 7.5 * Math.exp(-((x + 7 * m) ** 2 + (z + 31) ** 2) / 42) + hill(x, z, 9, 0.8), t: () => 62 }); u.sea = 0; sill(u);
      const way: P3[] = []; for (let i = 0; i <= 40; i++) { const a = i * 0.3, y = Math.max(0.6, 46 - i * 1.16); way.push([Math.sin(a) * 16.4 * m, y, u.zc + Math.cos(a) * 18.2]); } way.push([-7 * m, 1.4, -31]); ramp(u, way, 1.7, 2.6); lamp(u, 0, 58, u.zc, [9, 11, 13], 26, 80); lamp(u, 0, -3, u.zc, [0.3, 2.2, 2.6], 9, 34); u.spots.sun = [0, 60, u.zc];
      const a = 2.6, n: P3 = [Math.sin(a) * 21 * m, 24, u.zc + Math.cos(a) * 23]; u.pads.push({ x: n[0], y: n[1], z: n[2], r: 4, deep: 4, high: 4.6 }); u.spots.s0 = [n[0], 24.05, n[2]]; lamp(u, n[0] * 0.95, 26, lerp(n[2], u.zc, 0.1), WARM, 3, 16); spot(u, 'end', -7 * m, -31); spot(u, 's1', 6 * m, -20, -4.6); u.pads.push({ x: 6 * m, y: -4.7, z: -20, r: 2.6, deep: 2, high: 3 }); put(u, 'winch', -7 * m, -31, 0.8, { r: 1 }); put(u, 'post', 3, -12, 1, { y: 46, glow: [1, 1, 1] });
      u.lifts.push({ x: 7 * m, z: -36, r: 3.4, y0: -9, y1: 50 }); u.strew.push(fog('frond', 90, [0.5, 1.4], [[0.1, 0.26, 0.14], [0.14, 0.3, 0.1]], { glow: [0.05, 0.2, 0.14], flat: 0.5, off: 1.4 }), fog('vine', 46, [0.7, 1.2], [[0.1, 0.24, 0.08]], { tall: [6, 20], on: 'roof' }), fog('kelp', 26, [0.5, 0.9], [[0.05, 0.3, 0.26]], { tall: [1.5, 3], glow: [0.1, 0.7, 0.8], y: [-9, -2] })); return u;
    }
    case 'cells': {
      // Round rooms on three floors, joined up by somebody with no opinion about left and right.
      const u = base({ A: 42, B: 40, pow: 4, roof: 30, low: -4, Hd: 12, rim: 0, rough: 0.5, cell: 1, h: () => 90, t: () => -60 }); u.pads = []; const at: P3[] = [], R: number[] = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { if (r.chance(0.16) && !(j === 0 && i === 2)) continue; at.push([(i - 2 + (j % 2) * 0.5 - 0.25) * 14.5 * m, j === 0 && i === 2 ? 12 : [12, 6.5, 1][(i * 2 + j) % 3]! + r.range(-0.6, 0.6), -14 - j * 14.5]); R.push(r.range(3.6, 5.2)); }
      const first = at.findIndex((p) => p[1] === 12 && Math.abs(p[2] + 14) < 0.1 && Math.abs(p[0]) < 5), D = (a: P3, b: P3) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.3, a[2] - b[2]), links: [number, number][] = [], inn = new Set([first]); while (inn.size < at.length) { let b: [number, number] = [0, 0], bd = 1e9; for (const i of inn) at.forEach((q, j) => { if (inn.has(j)) return; const d = D(at[i]!, q) * (0.75 + 0.5 * (hash32(i, j, 5) % 97) / 97); if (d < bd) { bd = d; b = [i, j]; } }); inn.add(b[1]); links.push(b); }
      const deg = (i: number) => links.filter((l) => l.includes(i)).length, far: number[] = at.map(() => 0); for (const [a, b] of links) far[b] = far[a]! + D(at[a]!, at[b]!); const ends = at.map((_, i) => i).filter((i) => i !== first).sort((a, b) => far[b]! - far[a]!), queen = ends[0]!; let more = 0; for (let i = 0; i < at.length && more < 3; i++) for (let j = i + 1; j < at.length && more < 3; j++) if (i !== queen && j !== queen && D(at[i]!, at[j]!) < 17 && !links.some((l) => l.includes(i) && l.includes(j))) { links.push([i, j]); more++; }
      R[queen] = 6.4; at.forEach((p, i) => { u.pads.push({ x: p[0], y: p[1], z: p[2], r: R[i]!, deep: 0.5, high: R[i]! * 1.15 }); lamp(u, p[0] + 1, p[1] + R[i]! * 0.7, p[2], i === queen ? [6, 4, 1.2] : [3.4, 1.8, 0.45], 4.5, 20); put(u, 'hang', p[0], p[2], [0.6, 2.2, 0.6], { y: p[1] + R[i]! * 1.06, glow: [1, 0.55, 0.15], tint: [0.5, 0.3, 0.1] }); }); ramp(u, [[0, 12, -6], at[first]!], 1.8); for (const [a, b] of links) { const p = at[a]!, q = at[b]!; ramp(u, [p, [lerp(p[0], q[0], 0.5) + r.range(-1, 1), lerp(p[1], q[1], 0.5), lerp(p[2], q[2], 0.5) + r.range(-1, 1)], q], 1.35); }
      const Q = at[queen]!, set = (k: string, i: number, dx: number) => { const p = at[i]!; u.spots[k] = [p[0] + dx, p[1] + 0.05, p[2] - 1]; }; u.spots.end = [Q[0], Q[1] + 0.05, Q[2]]; put(u, 'heart', Q[0], Q[2], 1.1, { y: Q[1], tint: [0.9, 0.5, 0.12], glow: [0.8, 0.4, 0.08], wall: [1, 3] }); u.spots.end = [Q[0], Q[1] + 0.05, Q[2] + 2]; const quiet = ends.filter((i) => i !== queen && deg(i) === 1); set('s0', quiet[0] ?? ends[1]!, 1); set('s1', quiet[1] ?? ends[2]!, -1); set('mid', ends[Math.floor(ends.length / 2)]!, 0);
      u.strew = []; for (const [i, p] of at.entries()) for (let k = 0; k < 7; k++) { const a = k * 0.9 + i, q = R[i]! * 0.78; put(u, k % 3 ? 'cap2' : 'cap1', p[0] + Math.cos(a) * q, p[2] + Math.sin(a) * q, k % 3 ? 0.5 : 1, { from: p[1] + 2, tint: [0.6, 0.38, 0.14], glow: [0.8, 0.45, 0.12] }); } return u;
    }
    case 'sump': {
      // A beach, a wall that goes down into the water, and somewhere on the other side of it.
      const u = base({ A: 19, B: 42, pow: 3, roof: 15, low: -10, Hd: 2.4, rim: 2, cell: 1, rough: 1.5, h: (x, z) => -8.5 + 10.3 * smoothstep(-26, -14, z) + 10.5 * smoothstep(-58, -73, z) + hill(x, z, 11, 1), t: (x, z) => 15 + hill(z, x, 14, 3) }); u.sea = 0; sill(u, -13, 5.5); ramp(u, [[0, 2.4, -14], [0, 1, -22]], 2.2);
      u.more = (x, y, z, d) => smin(d, Math.max(Math.abs(z + 46 + N.get(x * 0.1, y * 0.1, 3) * 2.5) - 6, -3.4 - y - 1.1 * Math.cos(x * 0.25)), 1.5); for (let i = 0; i < 5; i++) lamp(u, Math.sin(i * 2) * 3, -5, -30 - i * 8, [0.4, 3.4, 4.2], 7, 30); lamp(u, 3 * m, 6, -76, WARM, 7, 34); lamp(u, 0, 9, -24, [0.8, 1.4, 1.8], 8, 30); u.spots.end = [0, NaN, -79]; spot(u, 's0', -7 * m, -77); spot(u, 's1', 6 * m, -40, -8); u.pads.push({ x: 6 * m, y: -8.2, z: -40, r: 2.6, deep: 2, high: 3 });
      put(u, 'hull', 9 * m, -72, 0.7, { r: 0.9, tilt: 0.2 }); put(u, 'roll', -4 * m, -78, 1, { r: 2 }); put(u, 'post', 2 * m, -20, 1, { glow: [1, 1, 1] }); u.strew.push(fog('kelp', 80, [0.6, 1.1], [[0.05, 0.3, 0.28], [0.1, 0.22, 0.36]], { tall: [2, 4.5], glow: [0.1, 0.9, 1], y: [-12, -3], flat: 0.5 }), fog('spike', 60, [1, 2.4], [[0.3, 0.34, 0.36]], { tall: [1.5, 5], on: 'roof' }), fog('rock', 30, [0.4, 1.4], [[0.15, 0.17, 0.18]], { sink: 0.3 })); return u;
    }
    case 'bellows': {
      // A long throat with pillars in it, and something at the far end that breathes out.
      const mid = (z: number) => m * 5 * Math.sin((z + 12) / 13), u = base({ A: 19, B: 46, pow: 3, roof: 13, low: 0, Hd: 2, rim: 0, rough: 1.3, cell: 1, h: (x, z) => 1 + hill(x, z, 12, 1.2) + 9 * smoothstep(8.5, 13, Math.abs(x - mid(z))), t: (x, z) => 13 + 7 * smoothstep(-74, -90, z) + hill(z, x, 12, 2) - 9 * smoothstep(8, 12, Math.abs(x - mid(z))) }); sill(u);
      const P = Array.from({ length: 8 }, (_, i) => { const z = -23 - i * 8.4; return { x: mid(z) + (i % 2 ? 1 : -1) * r.range(1.6, 4), z, r: r.range(1.4, 2.1) }; }); u.more = (x, y, z, d) => { for (const p of P) d = smin(d, Math.hypot(x - p.x, z - p.z) - p.r - 0.5 * Math.cos(y * 0.9) - 1.4 * Math.exp(-Math.max(0, y - 1) * 1.3), 1); return d; }; P.forEach((p, i) => { u.spots[`h${i}`] = [p.x, NaN, p.z + p.r + 1.7]; if (i % 2) lamp(u, p.x, 4, p.z + p.r + 1.6, WARM, 4, 22); });
      spot(u, 'end', mid(-86), -86); put(u, 'vent', mid(-91), -91, 1.7, { glow: [0.3, 0.5, 0.7] }); lamp(u, mid(-90), 5, -90, [1.2, 2.6, 4.2], 9, 44); u.pads.push({ x: mid(-70) - 11 * m, y: 9, z: -70, r: 3.8, deep: 4, high: 4 }); u.spots.s0 = [mid(-70) - 12 * m, 9.05, -70]; lamp(u, mid(-70) - 10 * m, 11, -70, WARM, 3, 16); spot(u, 's1', mid(-50) + 6 * m, -50); u.strew.push(fog('reed', 90, [0.5, 1], [[0.34, 0.3, 0.2]], { tall: [0.8, 2], flat: 0.6 }), fog('rock', 40, [0.3, 1.2], [[0.2, 0.2, 0.22]], { sink: 0.3 })); return u;
    }
    case 'lowair': {
      // Air too heavy to get out, lying in a basin, and a way over the top of it.
      const u = base({ A: 32, B: 36, roof: 24, low: -4, Hd: 7, rim: 3, rough: 1.1, cell: 1, h: (x, z) => -3 + hill(x, z, 12, 1.3), t: (x, z) => 24 + hill(z, x, 18, 5) }); sill(u, -12, 5); const S: P3[] = []; for (let i = 0; i < 12; i++) { const q = (i + 1) / 12.5; S.push([Math.sin(q * 5) * 10 * m, 6.2 - 2.6 * Math.sin(q * Math.PI), -14.5 - q * 46]); }
      const all = S.map((p, i) => ({ x: p[0], y: p[1], z: p[2], r: i % 3 === 1 ? 2.6 : 2 })); u.more = (x, y, z, d) => { for (const s of all) d = smin(d, Math.max(Math.hypot(x - s.x, z - s.z) - s.r - 1.6 * Math.exp(-(y + 3) / 2.2), y - s.y), 0.7); return d; }; u.pads.push({ x: 0, y: 6, z: -66, r: 6, deep: 6, high: 7 }); S.forEach((p, i) => { u.spots[`t${i}`] = [p[0], p[1] + 0.05, p[2]]; if (i % 2 === 0) { put(u, 'candle', p[0] + 0.8, p[2], 0.7, { y: p[1], glow: [1, 0.8, 0.5] }); lamp(u, p[0], p[1] + 2.4, p[2], WARM, 4, 24); } });
      u.spots.end = [0, 6.05, -66]; put(u, 'sluice', 0, -68.5, 0.8, { y: 6, r: 0 }); lamp(u, 0, 9, -64, [2, 3.4, 3], 6, 30); spot(u, 's0', 13 * m, -40); spot(u, 's1', 3 * m, -69, 6.05); u.roads.push({ at: [S[11]!, [0, 6, -66]], w: 1.4 }); u.strew.push(fog('cap2', 160, [0.3, 1.2], [[0.5, 0.48, 0.2], [0.4, 0.44, 0.24]], { glow: [0.7, 0.8, 0.15], off: 1.2 }), fog('horsetail', 50, [0.9, 1.6], [[0.3, 0.3, 0.1]], { tall: [2, 5], off: 1.4 }), fog('spike', 50, [1, 2.4], [[0.34, 0.32, 0.22]], { tall: [2, 6], on: 'roof' })); return u;
    }
    case 'den': {
      const u = base({ A: 30, B: 32, roof: 21, low: 0, Hd: 3.5, rim: 5, rough: 1.3, cell: 1, h: (x, z) => 1.4 + hill(x, z, 14, 1) - 1.6 * Math.exp(-(x * x + (z + 38) ** 2) / 120), t: (x, z) => 21 + hill(z, x, 15, 4) }); sill(u); ramp(u, [[0, 3.5, -14], [3 * m, 1.9, -20]], 2);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.5; lamp(u, Math.sin(a) * 21, 3, u.zc + Math.cos(a) * 21, i % 2 ? [1.1, 2.6, 2.2] : [2.6, 1.7, 1], 5, 26); } u.spots.beast = [0, NaN, -38]; u.spots.end = [0, NaN, -52]; put(u, 'nest', 0, -52, 2, {}); spot(u, 's0', -14 * m, -58); spot(u, 's1', 21 * m, -30); u.strew.push(fog('reed', 120, [0.5, 1], [[0.3, 0.3, 0.16]], { tall: [0.7, 1.8] }), fog('cap1', 34, [0.8, 2.6], [[0.34, 0.4, 0.4]], { glow: [0.3, 1, 0.85], off: 3 }), fog('rock', 44, [0.4, 2], [[0.2, 0.19, 0.17]], { sink: 0.3, off: 3 }), fog('spike', 50, [1, 2.6], [[0.3, 0.28, 0.25]], { tall: [1.5, 5], on: 'roof' })); return u;
    }
    default: {
      // Rocks that have come loose from the idea of down, round the stone that talked them into it.
      const u = base({ A: 32, B: 34, roof: 50, low: 0, Hd: 6, rim: 5, rough: 0.9, cell: 1.1, h: (x, z) => 1 + hill(x, z, 13, 2), t: (x, z) => 50 + hill(z, x, 15, 4) }); u.gravity = 1.7; sill(u); const B = Array.from({ length: 13 }, (_, i) => { const a = i * 1.05 + 0.5, q = 19 - i * 0.55; return { x: Math.sin(a) * q * m, y: 4.5 + i * 2.6, z: u.zc + Math.cos(a) * q * 0.95, r: r.range(2.9, 3.9) }; }); u.more = (x, y, z, d) => { for (const s of B) { const k = Math.hypot(x - s.x, (y - s.y) * 1.2, z - s.z); if (k < s.r + 9) d = Math.min(d, Math.max((k - s.r - 0.5 * N.get(x * 0.5, y * 0.5, z * 0.5)) * 0.62, y - s.y - s.r * 0.25)); } return d; };
      B.forEach((s, i) => { u.spots[`t${i}`] = [s.x, s.y + s.r * 0.25 + 0.05, s.z]; if (i % 3 === 0) lamp(u, s.x * 0.8, s.y + 4, lerp(s.z, u.zc, 0.2), i % 2 ? [1.3, 1.8, 4.4] : [2.6, 1.3, 4], 6, 32); }); const T = B[12]!; u.spots.end = [T.x * 0.2, 36, lerp(T.z, u.zc, 0.8)]; u.pads.push({ x: u.spots.end[0], y: 36, z: u.spots.end[2], r: 4.4, deep: 3, high: 9 }); put(u, 'heart', u.spots.end[0], u.spots.end[2] - 1.6, 1.2, { y: 36.4, tint: [0.7, 0.6, 1], glow: [0.5, 0.35, 1.1], wall: [1, 3] }); lamp(u, u.spots.end[0], 41, u.spots.end[2], [3.4, 2.4, 7], 12, 62); u.spots.s0 = [B[6]!.x, B[6]!.y + B[6]!.r * 0.25 + 0.05, B[6]!.z]; spot(u, 's1', -12 * m, -52);
      u.strew.push(fog('crystal1', 90, [0.5, 1.7], [[0.6, 0.6, 1], [0.9, 0.6, 1]], { glow: 0.35, lean: 0.5, flat: 0.5 }), fog('crystal2', 30, [1.4, 4], [[0.6, 0.6, 1]], { glow: 0.3, on: 'roof' }), fog('rock', 50, [0.4, 1.8], [[0.2, 0.18, 0.26]], { sink: -0.6 })); return u;
    }
  }
}
