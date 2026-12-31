import * as THREE from 'three';
import { clamp, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';

/**
 * Where the small worlds hang, what shape each is and which way down is on it. No drawing here. Metres, the orchard's own axes: the first
 * world is at the middle, y is up the tree, and the trunk is a kilometre and a half off towards -x -z.
 */
export type V3 = THREE.Vector3;
export const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type WorldId = 'step' | 'pond' | 'winder' | 'snow' | 'storm' | 'desert' | 'mountain' | 'city' | 'ring' | 'hollow' | 'unripe' | 'bruise' | 'fresh';
export interface WorldDef {
  id: WorldId; name: string; /** What it is like, for the name in the air. */ sub: string;
  at: readonly [number, number, number]; R: number; g: number;
  /** The colour of its air by day, how thick it is (0 none), and how far up it goes as a part of its radius. */ air: Rgb; thick: number; deep: number;
  /** Clouds: how many, how high, how big, and their colour. */ clouds: number; low: number; high: number; puff: number; white: Rgb;
}
const D = (id: WorldId, name: string, sub: string, at: [number, number, number], R: number, air: Rgb, thick: number, o: Partial<WorldDef> = {}): WorldDef => ({ id, name, sub, at, R, g: 5.6, air, thick, deep: 0.16, clouds: 0, low: 0.4, high: 2.2, puff: 1.1, white: [1, 1, 1], ...o });
export const WORLDS: readonly WorldDef[] = [
  D('step', 'The Doorstep', 'Meadow. The first world, and the way out', [0, 0, 0], 13, [0.3, 0.52, 1], 1, { clouds: 11 }),
  D('pond', 'The Pond', 'One ocean, one whale', [34, 6, -14], 16, [0.24, 0.6, 1], 1.15, { clouds: 13, high: 3.4, puff: 1.3 }),
  D('winder', 'The Winder', 'Where the sun is wound up', [-20, 14, -10], 6, [1, 0.62, 0.28], 0.8, { deep: 0.22 }),
  D('snow', 'Lamplight', 'Snow. One house, one lamp', [-36, -2, -26], 10, [0.42, 0.55, 1], 0.95, { clouds: 5, low: 2.6, high: 4 }),
  D('storm', 'Bad Temper', 'A storm that never stops', [64, -6, -44], 13, [0.3, 0.36, 0.52], 1.5, { clouds: 46, low: 3.4, high: 5.6, puff: 2.5, white: [0.3, 0.32, 0.4], deep: 0.24 }),
  D('desert', 'The Dry Spell', 'A desert, and a very small sphinx', [70, 14, -8], 11, [1, 0.56, 0.3], 0.95),
  D('mountain', 'The Mountain', 'It is all mountain', [14, 30, -36], 9, [0.45, 0.62, 1], 0.9, { clouds: 12, low: 3.2, high: 4.6, puff: 1.2, deep: 0.3 }),
  D('city', 'Greater Little Pell', 'A city. Mind your feet', [-12, -8, -44], 9.5, [0.86, 0.55, 0.62], 1, { clouds: 5, low: 2.9, high: 3.8, puff: 0.7, white: [1, 0.86, 0.8] }),
  D('ring', 'The Hoop', 'It has a ring you can walk on, both sides', [-58, 18, -4], 9, [0.95, 0.74, 0.42], 1, { clouds: 5 }),
  D('hollow', 'The Long Memory', 'Hollow. There is a hole in the front', [28, -38, -50], 18, [0.5, 0.42, 0.95], 0.75, { clouds: 5, white: [0.8, 0.75, 1], deep: 0.1 }),
  D('unripe', 'The Green One', 'Not ripe yet', [-34, 40, -40], 12, [0.6, 1, 0.5], 0.8, { g: 2.6, clouds: 6, white: [0.85, 1, 0.8] }),
  D('bruise', 'The Bruise', 'Going bad. Something is eating it', [-42, 64, -86], 17, [0.5, 0.36, 0.24], 1.3, { clouds: 9, low: 0.3, high: 1.4, white: [0.5, 0.45, 0.3] }),
  D('fresh', 'The Bud', 'A world that has not happened yet', [22, 28, 20], 11, [0.4, 0.75, 1], 1.1, { clouds: 9 }),
];
export const WORLD = Object.fromEntries(WORLDS.map((w) => [w.id, w])) as Record<WorldId, WorldDef>;
/** How far off the torn bough has drifted before anybody mends it. */
export const ADRIFT = v(-46, 58, -84);
/** Where on a world a thing is: a direction, not of any length in particular. */
export const SPOT = {
  door: v(0.2, 0.74, 0.72), gardener: v(-0.3, 0.92, 0.36), table: v(-0.44, 0.86, 0.2), goat: v(0.7, 0.4, 0.2),
  island: v(-0.62, 0.62, 0.48), key: v(0, 0.55, 0.835), house: v(0.05, 0.44, 0.9), sphinx: v(-0.5, 0.62, 0.6), pyramid: v(-0.12, 0.72, 0.68), twig: v(-0.86, 0.5, 0.2),
  catcher: v(-0.6, 0.66, 0.45), beacon: v(-0.2, 0.62, 0.76), climber: v(-0.5, 0.3, 0.81), mayor: v(0.1, 0.55, 0.83),
  hole: v(-0.2, 0.42, 0.885).normalize(), stump: v(0.12, 0.93, 0.35), pip: v(-0.42, 0.8, 0.43), seedbed: v(-0.12, 0.88, 0.46),
} as const;
export const HOLE = 0.3, RING = { r0: 17.4, w: 2.2, t: 0.32, tilt: v(0.42, 0.88, 0.22).normalize() } as const, SHELL = 1.6;
/** How the sea stands: feet deeper than this swim. */
export const SEA = 0;

const N = new Noise(0x0c4a2d), up0 = v(0, 1, 0);
const near = (u: V3, d: V3, r0: number, r1: number) => 1 - smoothstep(r0, r1, u.angleTo(d));
const flat = (h: number, u: V3, d: V3, r0: number, r1: number, to: number) => h + (to - h) * near(u, d, r0, r1);
/** What the last seed was told to be. */
export type Nature = 'warm' | 'sea' | 'wild';
export const natures: readonly Nature[] = ['warm', 'sea', 'wild'];

/** How far the ground stands from its proper radius, by direction (a unit vector). */
export function groundOf(id: WorldId, nature: Nature = 'warm'): (u: V3) => number {
  const n = (u: V3, f: number, o = 0) => N.get(u.x * f + o, u.y * f + o * 1.7, u.z * f - o), S = Object.fromEntries(Object.entries(SPOT).map(([k, d]) => [k, d.clone().normalize()])) as Record<keyof typeof SPOT, V3>;
  switch (id) {
    case 'step': return (u) => flat(flat(0.55 * n(u, 2.1) + 0.14 * n(u, 5.5, 4), u, S.door, 0.12, 0.32, 0.12), u, S.gardener, 0.16, 0.36, 0.3);
    case 'pond': return (u) => { const a = u.angleTo(S.island), b = u.angleTo(up0), isle = Math.max(1.05 * (1 - smoothstep(0.02, 0.34, a)) , 1.0 * (1 - smoothstep(0.04, 0.24, b))); return -1.32 + isle * 2.1 + 0.12 * n(u, 5) * (isle > 0.1 ? 1 : 0.4); };
    case 'winder': return (u) => 0.03 * Math.sign(Math.sin(u.y * 14));
    case 'snow': return (u) => flat(0.42 * n(u, 2.4, 9) + 0.07 * n(u, 8), u, S.house, 0.3, 0.5, 0.06);
    case 'storm': return (u) => { const q = 1 - Math.abs(n(u, 2.6, 3)), h = 1.5 * (q * q - 0.62) + 0.3 * n(u, 7); return flat(flat(h, u, S.catcher, 0.14, 0.34, 0.35), u, S.beacon, 0.16, 0.34, 0.6); };
    case 'desert': return (u) => { const p = u.x * 7 + 2.2 * n(u, 1.6) + u.z * 4.5, s = Math.sin(p), d = 0.42 * (1 - Math.abs(s)) ** 1.6 - 0.12 + 0.18 * n(u, 2.2, 5); return flat(flat(d, u, S.sphinx, 0.18, 0.36, 0.05), u, S.pyramid, 0.12, 0.3, 0.02); };
    case 'mountain': return (u) => { const a = u.angleTo(up0), k = Math.exp(-((a / 0.52) ** 2)), r = 1 - Math.abs(n(u, 3.1, 7)); return 10.5 * k + (r * r - 0.6) * (0.9 + 1.5 * smoothstep(0.02, 0.4, a) * k) + 0.18 * n(u, 9) * smoothstep(0.03, 0.12, a); };
    case 'city': return () => 0;
    case 'ring': return (u) => 0.38 * n(u, 1.9, 2) + 0.1 * n(u, 6);
    case 'hollow': return (u) => { const a = u.angleTo(S.hole); if (a < HOLE) return -SHELL - 3; return 0.55 * n(u, 2.6, 1) + 0.2 * Math.abs(n(u, 6)) + 0.55 * Math.exp(-(((a - HOLE) / 0.07) ** 2)) - 0.2; };
    case 'unripe': return (u) => flat(0.7 * n(u, 1.5, 8), u, S.stump, 0.1, 0.3, 0.2);
    case 'bruise': return (u) => { let h = 0.6 * n(u, 1.7, 6) + 0.16 * n(u, 6); for (const w of WORMHOLES) { const a = u.angleTo(w) * 17; h += 0.55 * Math.exp(-(((a - 1.7) / 0.55) ** 2)) - 1.5 * (1 - smoothstep(0.7, 1.5, a)); } return h; };
    case 'fresh': return nature === 'sea' ? (u) => { const q = n(u, 1.9, 12); return flat(clamp(-1.1 + 3.4 * Math.max(0, q + 0.12), -1.3, 1.5), u, S.seedbed, 0.22, 0.5, 0.45); }
      : nature === 'wild' ? (u) => { const q = 1 - Math.abs(n(u, 2.2, 13)); return flat(1.7 * q * q * q - 0.5 + 0.2 * n(u, 6), u, S.seedbed, 0.2, 0.45, 0.3); } : (u) => flat(0.7 * n(u, 1.8, 11) + 0.12 * n(u, 6), u, S.seedbed, 0.2, 0.45, 0.25);
  }
}
/** Where the worm comes and goes. */
export const WORMHOLES: readonly V3[] = [[0.1, 0.55, 0.83], [-0.75, 0.3, 0.59], [0.85, 0.35, 0.4], [0.3, -0.5, 0.81], [-0.5, -0.45, 0.74], [-0.9, -0.1, -0.42], [0.72, -0.35, -0.6], [0.1, 0.35, -0.93], [-0.35, 0.86, -0.38], [0.5, 0.82, 0.12]].map((a) => v(a[0], a[1], a[2]).normalize());

const t0 = v(), t1 = v();
/** Something with a down of its own. */
export abstract class Body {
  /** Built things to bump into, from its middle: a line and a thickness. `eye` ones stop a camera too. */
  readonly solids: { a: V3; b: V3; r: number; eye?: boolean }[] = [];
  /** Feet can stand here only once it is there. */
  open = true;
  abstract readonly sea: number;
  constructor(readonly key: string, readonly def: WorldDef, /** Its middle. It may move. */ readonly c: V3, readonly g: number) {}
  abstract height(p: V3): number; abstract setHeight(p: V3, h: number): void; abstract up(p: V3, out: V3): V3; abstract floor(p: V3): number;
  /** How far a point is from any part of it, near enough. */
  gap(p: V3) { return this.height(p); }
  /** Where somebody coming from `p` would set down. */
  land(p: V3, out: V3): V3 { out.copy(p); this.setHeight(out, 0); this.setHeight(out, Math.max(this.floor(out), this.sea)); return out; }
}
export class Ball extends Body {
  sea = -Infinity; ground: (u: V3) => number;
  constructor(def: WorldDef, nature?: Nature) { super(def.id, def, v(...def.at), def.g); this.ground = groundOf(def.id, nature); if (def.id === 'pond' || (def.id === 'fresh' && nature === 'sea')) this.sea = SEA; }
  height(p: V3) { return p.distanceTo(this.c) - this.def.R; }
  setHeight(p: V3, h: number) { t0.copy(p).sub(this.c); if (t0.lengthSq() < 1e-8) t0.set(0, 1, 0); p.copy(this.c).add(t0.setLength(Math.max(0.01, this.def.R + h))); }
  up(p: V3, out: V3) { out.copy(p).sub(this.c); return out.lengthSq() < 1e-8 ? out.set(0, 1, 0) : out.normalize(); }
  /** Planks and the like: flat round places at a height, from its middle. They count once you are up on them. */
  readonly pads: { at: V3; r: number; h: number }[] = [];
  private asked = v(NaN); private said = 0;
  floor(p: V3) { if (this.asked.equals(p)) return this.said; this.asked.copy(p); this.up(p, t1); let f = this.ground(t1); if (this.pads.length) { const h = this.height(p); for (const q of this.pads) if (q.h > f && h > q.h - 0.7 && t1.distanceTo(q.at) * this.def.R < q.r) f = q.h; } return (this.said = f); }
  forget() { this.asked.set(NaN, 0, 0); }
}
/** A flat hoop, round at its edges, with a down on both sides. */
export class Hoop extends Body {
  readonly sea = -Infinity;
  constructor(def: WorldDef, c: V3) { super('hoop', def, c, 5); }
  /** The nearest point of the flat it is built round. */
  private mid(p: V3, out: V3) { const n = RING.tilt, d = t0.copy(p).sub(this.c), z = d.dot(n); d.addScaledVector(n, -z); const r = d.length(); if (r < 1e-4) d.set(1, 0, 0).cross(n).normalize(); else d.divideScalar(r); return out.copy(this.c).addScaledVector(d, clamp(r, RING.r0 - RING.w, RING.r0 + RING.w)); }
  height(p: V3) { return this.mid(p, t1).distanceTo(p) - RING.t; }
  up(p: V3, out: V3) { this.mid(p, t1); out.copy(p).sub(t1); return out.lengthSq() < 1e-8 ? out.copy(RING.tilt) : out.normalize(); }
  setHeight(p: V3, h: number) { this.mid(p, t1); t0.copy(p).sub(t1); if (t0.lengthSq() < 1e-8) t0.copy(RING.tilt); p.copy(t1).add(t0.setLength(Math.max(0.01, RING.t + h))); }
  floor() { return 0; }
}
/** The inside of a hollow one, where down is out. */
export class Within extends Body {
  readonly sea = -Infinity; readonly Ri: number;
  constructor(def: WorldDef, c: V3) { super('within', def, c, 4.6); this.Ri = def.R - SHELL; }
  height(p: V3) { return this.Ri - p.distanceTo(this.c); }
  up(p: V3, out: V3) { out.copy(this.c).sub(p); return out.lengthSq() < 1e-6 ? out.set(0, 1, 0) : out.normalize(); }
  setHeight(p: V3, h: number) { t0.copy(p).sub(this.c); if (t0.lengthSq() < 1e-8) t0.set(0, -1, 0); p.copy(this.c).add(t0.setLength(clamp(this.Ri - h, 0.01, this.Ri + 6))); }
  floor(p: V3) { t1.copy(p).sub(this.c).normalize(); const a = t1.angleTo(SPOT.hole); return a < HOLE - 0.04 ? -SHELL - 3 : within(t1); }
  override gap(p: V3) { const d = p.distanceTo(this.c); return Math.abs(this.Ri - d); }
}
export const within = (u: V3) => 0.4 * N.get(u.x * 2.2 + 5, u.y * 2.2, u.z * 2.2) + 0.1 * N.get(u.x * 6, u.y * 6 + 3, u.z * 6) + 0.35 * near(u, SPOT.hole, HOLE, HOLE + 0.12);

/** Turns `a` towards `b` by at most `by` radians, the way that passes `past` if they are nearly opposite. All unit. Returns how far is left. */
export function turnTo(a: V3, b: V3, by: number, past: V3): number {
  const an = a.angleTo(b); if (an < 1e-4) { a.copy(b); return 0; }
  t0.copy(a).cross(b); if (an > 2.95 || t0.lengthSq() < 1e-6) { t0.copy(a).cross(past); if (t0.lengthSq() < 1e-5) t0.set(a.y, a.z, a.x).cross(a); }
  a.applyAxisAngle(t0.normalize(), Math.min(by, an)).normalize(); return Math.max(0, an - by);
}
/** A long easy curve from one footing to another, `t` 0 to 1. */
export class Arc {
  private a: V3; private b: V3; private c: V3; private d: V3; readonly secs: number; t = 0;
  constructor(from: V3, upFrom: V3, to: V3, upTo: V3, pace = 15, via?: V3) {
    const l = from.distanceTo(to); this.a = from.clone(); this.d = to.clone(); this.b = from.clone().addScaledVector(upFrom, 2 + l * 0.36); this.c = to.clone().addScaledVector(upTo, 1.5 + l * 0.3); if (via) { this.b.copy(via); this.c.lerp(via, 0.5); }
    // Long enough that the ground never swings round faster than a head would turn.
    this.secs = clamp(Math.max(l / pace + 0.6, 0.75 + upFrom.angleTo(upTo) / 2), 1.4, 4.2);
  }
  shift(by: V3) { this.d.add(by); this.c.add(by); }
  at(t: number, out: V3) { t = saturate(t); const s = 1 - t; return out.set(0, 0, 0).addScaledVector(this.a, s * s * s).addScaledVector(this.b, 3 * s * s * t).addScaledVector(this.c, 3 * s * t * t).addScaledVector(this.d, t * t * t); }
}
/** A way round a point on a ball: some direction square to `u`, turned by `a`. */
export function round(u: V3, a: number, out = v()): V3 { const e = Math.abs(u.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0), x = e.cross(u).normalize(), z = u.clone().cross(x); return out.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); }
/** `u` and then `ang` radians along the way `a`. */
export const off = (u: V3, ang: number, a: number) => u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(round(u, a), Math.sin(ang)).normalize();
