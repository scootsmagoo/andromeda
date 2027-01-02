import * as THREE from 'three';
import { TAU, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Away, Where } from './quest';

/** Where everything is, metres. The hall runs along z, from the heap people land on (+z) to the counter and the edge (-z). Beyond that it is shelves. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const HALL = { half: 15, south: 44, north: -62, tall: 170, gallery: 14, heap: V(0, 0, 33), door: V(0, 0, 41), counter: -38, clerk: V(0, 0, -41.6), machine: V(3.4, 0, 22), bell: V(1.5, 1.2, -37.7), ledger: V(-2.6, 1.2, -37.8), home: V(0, 0, 2) } as const;
export const BAY = { w: 11, d: 9, h: 12 } as const;
/** Which bay each of the eight goes in: the side and how far along. */
export const BAYS: Record<Away, { side: 1 | -1; z: number }> = { kitchen: { side: -1, z: 24 }, orchard: { side: -1, z: 8 }, animal: { side: -1, z: -8 }, house: { side: -1, z: -24 }, tuesday: { side: 1, z: 24 }, song: { side: 1, z: 8 }, sleeper: { side: 1, z: -8 }, mirror: { side: 1, z: -24 } };
/** The little room of last places, off the right-hand wall; and the long drawer, off the left-hand gallery. */
export const LAST = { x0: 16.2, x1: 27, z0: -51, z1: -39, h: 4.4, door: -44 } as const;
export const DRAWER = { z: -16, w: 3.6, y: 13.4, x0: -12.4, long: 25 } as const;
export const LADDER = { x: -11.7, z0: -31, z1: 33 } as const;

export interface Isle { at: THREE.Vector3; /** Half its size, along x and z, and whether it is round. */ hx: number; hz: number; round: boolean; /** Where the tube comes out, which way they face, and where the train stops. */ tube: THREE.Vector3; face: THREE.Vector3; stop: THREE.Vector3; label: string }
export type IsleId = Extract<Where, 'gloves' | 'tempers' | 'words' | 'lake' | 'causes'>;
export const ISLES: Record<IsleId, Isle> = {
  gloves: { at: V(-170, 0, -210), hx: 34, hz: 52, round: false, tube: V(-151, 0, -163.5), face: V(-0.9, 0, -0.35), stop: V(-139, 0, -166), label: 'Gloves' },
  tempers: { at: V(-192, -12, -430), hx: 28, hz: 28, round: true, tube: V(-170, -12, -416), face: V(-1, 0, -0.5), stop: V(-166.5, -12, -430), label: 'Tempers' },
  lake: { at: V(10, -30, -430), hx: 62, hz: 62, round: true, tube: V(16, -30, -374), face: V(0, 0, -1), stop: V(10, -30, -489), label: 'Afternoons' },
  causes: { at: V(205, 6, -400), hx: 16, hz: 34, round: false, tube: V(196, 6, -371), face: V(0.5, 0, -1), stop: V(191.5, 6, -384), label: 'Lost Causes' },
  words: { at: V(168, 18, -190), hx: 28, hz: 28, round: true, tube: V(146, 18, -178), face: V(1, 0, -0.5), stop: V(142.8, 18, -190), label: 'Words' },
};
export const ISLE_IDS = Object.keys(ISLES) as IsleId[];
/** Rails are this far below a platform, and a coach's floor is level with it. */
export const RAIL = 1.15;

/** Smooth, closed or not, and the same speed all the way along. */
export class Way {
  readonly len: number; private at: Float32Array; private n: number;
  constructor(readonly pts: readonly THREE.Vector3[], readonly closed = false, step = 1.2) {
    const c = new THREE.CatmullRomCurve3([...pts], closed, 'centripetal'); c.arcLengthDivisions = 1200; this.len = c.getLength(); this.n = Math.ceil(this.len / step); this.at = new Float32Array((this.n + 1) * 3); const p = V(); for (let i = 0; i <= this.n; i++) { c.getPointAt(Math.min(1, i / this.n), p); this.at.set([p.x, p.y, p.z], i * 3); }
  }
  /** Metres along. */
  pos(d: number, out: THREE.Vector3): THREE.Vector3 { const L = this.len, q = (this.closed ? ((d % L) + L) % L : Math.max(0, Math.min(L, d))) / L * this.n, i = Math.min(this.n - 1, Math.floor(q)), f = q - i, a = this.at, o = i * 3; return out.set(a[o]! + (a[o + 3]! - a[o]!) * f, a[o + 1]! + (a[o + 4]! - a[o + 1]!) * f, a[o + 2]! + (a[o + 5]! - a[o + 2]!) * f); }
  dir(d: number, out: THREE.Vector3): THREE.Vector3 { const e = 0.8; this.pos(this.closed ? d + e : Math.min(this.len, d + e), out); return out.sub(this.pos(this.closed ? d - e : Math.max(0, d - e), t0)).normalize(); }
  /** How far along is nearest to a point. */
  near(p: THREE.Vector3): number { let b = 0, bd = Infinity; for (let i = 0; i <= this.n; i++) { const d = (this.at[i * 3]! - p.x) ** 2 + (this.at[i * 3 + 1]! - p.y) ** 2 + (this.at[i * 3 + 2]! - p.z) ** 2; if (d < bd) { bd = d; b = i; } } return (b / this.n) * this.len; }
  gap(p: { x: number; z: number }): number { let bd = Infinity; for (let i = 0; i <= this.n; i += 4) bd = Math.min(bd, Math.hypot(this.at[i * 3]! - p.x, this.at[i * 3 + 2]! - p.z)); return bd; }
}
const t0 = V();
const low = (v: THREE.Vector3, dx = 0, dz = 0) => V(v.x + dx, v.y - RAIL, v.z + dz);
const S = ISLES;
/** Round everything, and back to the hall. */
export const LINE = new Way([V(20, -RAIL, -65.2), V(0, -RAIL, -65.2), V(-20, -RAIL, -65.2), V(-80, -RAIL, -84), V(-128, -RAIL, -130), low(S.gloves.stop, 1.7, 14), low(S.gloves.stop, 1.7, -14), V(-140, -5, -300), low(S.tempers.stop, 1.7, 14), low(S.tempers.stop, 1.7, -14), V(-140, -22, -505), V(-60, -30 - RAIL, -512), low(S.lake.stop, -14, -1.7), low(S.lake.stop, 14, -1.7), V(110, -22, -500), V(172, -4, -450), low(S.causes.stop, -1.7, -14), low(S.causes.stop, -1.7, 14), V(160, 12, -290), low(S.words.stop, -1.7, -14), low(S.words.stop, -1.7, 14), V(118, 10, -110), V(70, 1, -72)], true);
export const HALT: { id: IsleId | 'hall'; at: THREE.Vector3 }[] = [{ id: 'hall', at: V(0, 0, -60) }, ...ISLE_IDS.map((id) => ({ id, at: ISLES[id].stop }))];
/** Brass tubes, from the ring behind the counter. */
export const RING = V(-9.4, 0, -53.5);
export const mouth = (i: number) => { const a = Math.PI * (0.18 + (i / 4) * 1.02); return V(RING.x - Math.cos(a) * 3.1, 0, RING.z + 0.6 - Math.sin(a) * 2.6); };
export const TUBES: Record<IsleId, Way> = Object.fromEntries(ISLE_IDS.map((id, i) => { const a = mouth(i), b = ISLES[id].tube, m = V().lerpVectors(a, b, 0.5), up = Math.max(a.y, b.y) + 34 + i * 7; return [id, new Way([V(a.x, 0.3, a.z), V(a.x, 9, a.z), V(a.x + (b.x - a.x) * 0.03, 24 + i * 3, a.z - 12), V(m.x, up, m.z), V(b.x + (a.x - b.x) * 0.05, b.y + 22, b.z + 9), V(b.x, b.y + 9, b.z), V(b.x, b.y + 0.3, b.z)])]; })) as Record<IsleId, Way>;

export interface Tower { x: number; z: number; w: number; d: number; top: number; low: number }
/** Shelves, as far as anybody has walked. Kept clear of anything that people go along or stand on. */
export function towers(): Tower[] {
  const out: Tower[] = [], r = new Rng(0x5e1f), lines = [LINE, ...Object.values(TUBES)];
  for (let i = -17; i <= 17; i++) for (let j = 0; j < 24; j++) {
    const x = i * 62 + r.range(-13, 13), z = -120 - j * 60 + r.range(-12, 12), w = r.range(20, 36), d = r.range(20, 36), top = r.range(-60, 55) + Math.min(120, Math.abs(i) * 9 + j * 5) + (r.chance(0.16) ? 90 : 0), g = Math.hypot(w, d) / 2 + 7;
    if (z > -900 && z < 0 && lines.some((l) => l.gap({ x, z }) < g + 2)) continue;
    if (ISLE_IDS.some((id) => { const q = ISLES[id]; return Math.abs(x - q.at.x) < q.hx + w / 2 + 10 && Math.abs(z - q.at.z) < q.hz + d / 2 + 10; })) continue;
    // Straight ahead from the counter is kept open for a long way, so that there is a long way to see.
    if (Math.abs(x) < 34 + w / 2 && z > -640) continue;
    out.push({ x, z, w, d, top, low: -420 });
  }
  return out;
}
export const GOLD: Rgb = [0.62, 0.42, 0.15], WOOD: Rgb = [0.2, 0.09, 0.038], DARKWOOD: Rgb = [0.1, 0.045, 0.02], GREEN: Rgb = [0.035, 0.12, 0.08], LINO: Rgb = [0.12, 0.17, 0.115], CREAM: Rgb = [0.6, 0.52, 0.38], WARM: Rgb = [15, 10, 5.2];

// ---- The canyon of gloves
/** Middle of the canyon at a z, from the middle of the island. */
export const bend = (z: number) => 7.5 * Math.sin(z / 13) * Math.min(1, Math.max(0, (46 - Math.abs(z)) / 14));
/** How high the ground is in there: a floor, a terrace part of the way up each side, and the top. Island axes. */
export function canyon(x: number, z: number): number {
  const d = Math.abs(x - bend(z)), end = Math.max(0, z - 34) * 1.2, wide = 3.6 + end + 0.8 * Math.sin(z * 0.37), s = (a: number, b: number, q: number) => { const k = Math.min(1, Math.max(0, (q - a) / (b - a))); return k * k * (3 - 2 * k); };
  const t = Math.min(1, Math.max(0, (40 - z) / 9)); return t * (5.2 * s(wide, wide + 1.5, d) + 7.2 * s(wide + 4.2, wide + 6, d));
}
/** Where the shy one hides, in turn, island axes. */
export const HIDES: readonly [number, number][] = [[bend(14) + 6.4, 14], [bend(-12) - 6.3, -12], [bend(-37) + 0.5, -40]];
export const jar = (i: number) => { const a = (i / 7) * TAU + 0.35; return V(Math.cos(a) * 17, 0, Math.sin(a) * 17); };
