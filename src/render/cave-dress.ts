import * as THREE from 'three';
import { TAU, clamp, lerp, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Cave, Hall, Theme } from '../universe/cave';
import type { ShapeId } from './cave-shapes';

/** What stands, hangs and shines in one cave, and where. Decided by the seed, after the rock has been dug. */

export interface Thing { id: ShapeId; pos: THREE.Vector3; quat: THREE.Quaternion; size: THREE.Vector3; tint: Rgb; glow: Rgb }
/** Light from somewhere. `sky`: it is daylight, and goes when the day does. */
export interface Glow { x: number; y: number; z: number; rgb: Rgb; reach: number; sky?: boolean }
export interface Solid { x: number; y: number; z: number; r: number; high: number }
export interface Shaft { top: THREE.Vector3; foot: THREE.Vector3; r: number }
export type SpotKind = 'chest' | 'body' | 'camp' | 'ore' | 'crystal' | 'eggs' | 'hoard' | 'heart' | 'hull' | 'swimmer';
export interface Spot { id: string; kind: SpotKind; pos: THREE.Vector3; face: THREE.Vector3; up: THREE.Vector3; hall: number; size: number; item?: string }
export interface Dress { things: Thing[]; glows: Glow[]; solids: Solid[]; shafts: Shaft[]; spots: Spot[]; look: Mood; rare: 'heart' | 'hull' | 'lake' | null }
/** The colours of it: linear rgb. */
export interface Mood { rock: Rgb; alt: Rgb; floor: Rgb; vein: Rgb; hue: Rgb; hue2: Rgb; haze: Rgb; thick: number; glow: Rgb; wet: number; water: Rgb }

const HUES: readonly (readonly [Rgb, Rgb])[] = [[[0.16, 0.62, 1], [0.55, 0.2, 1]], [[1, 0.25, 0.52], [0.5, 0.22, 1]], [[0.2, 1, 0.72], [0.12, 0.45, 1]], [[1, 0.55, 0.16], [1, 0.2, 0.32]], [[0.62, 0.3, 1], [0.2, 0.75, 1]]];
export function moodOf(theme: Theme, seed: number): Mood {
  const r = new Rng(hash32(seed, 0x300d)), [a, b] = r.pick(HUES), k = r.range(0.85, 1.15);
  const m = (rock: Rgb, alt: Rgb, floor: Rgb, vein: Rgb, hue: Rgb, hue2: Rgb, haze: Rgb, thick: number, glow: Rgb, wet: number, water: Rgb = [0.02, 0.09, 0.1]): Mood => ({ rock: [rock[0] * k, rock[1] * k, rock[2] * k], alt, floor, vein, hue, hue2, haze, thick, glow, wet, water });
  switch (theme) {
    case 'crystal': return m([0.125, 0.105, 0.14], [0.06, 0.052, 0.085], [0.115, 0.1, 0.115], [0.3, 0.27, 0.33], a, b, [lerp(a[0], 0.4, 0.45) * 0.5, lerp(a[1], 0.4, 0.45) * 0.5, lerp(a[2], 0.45, 0.45) * 0.5], 0.016, [0.05, 0.045, 0.065], 0.35);
    case 'ice': return m([0.3, 0.46, 0.56], [0.1, 0.25, 0.38], [0.52, 0.62, 0.68], [0.7, 0.85, 0.95], [0.3, 0.72, 1], [0.45, 0.85, 0.95], [0.2, 0.42, 0.6], 0.014, [0.05, 0.085, 0.12], 0.6, [0.03, 0.13, 0.2]);
    case 'lava': return m([0.062, 0.052, 0.05], [0.028, 0.024, 0.025], [0.05, 0.042, 0.04], [0.12, 0.07, 0.05], [1, 0.27, 0.035], [1, 0.45, 0.08], [0.42, 0.13, 0.045], 0.015, [0.05, 0.028, 0.02], 0.1);
    case 'fungal': { const c = r.pick<readonly [Rgb, Rgb]>([[[0.12, 1, 0.55], [0.75, 0.2, 1]], [[0.1, 0.75, 1], [1, 0.35, 0.12]], [[0.75, 1, 0.16], [0.08, 0.8, 0.75]]]); return m([0.13, 0.105, 0.075], [0.06, 0.055, 0.04], [0.085, 0.08, 0.045], [0.1, 0.17, 0.05], c[0], c[1], [c[0][0] * 0.22 + 0.05, c[0][1] * 0.22 + 0.05, c[0][2] * 0.22 + 0.05], 0.021, [0.035, 0.045, 0.035], 0.45); }
    case 'flooded': return m([0.26, 0.215, 0.16], [0.13, 0.115, 0.095], [0.19, 0.16, 0.12], [0.42, 0.36, 0.28], [0.12, 0.55, 1], [0.15, 0.95, 0.8], [0.09, 0.2, 0.28], 0.015, [0.035, 0.045, 0.055], 0.75, [0.015, 0.1, 0.11]);
    case 'bone': return m([0.34, 0.225, 0.13], [0.2, 0.115, 0.065], [0.36, 0.26, 0.16], [0.46, 0.34, 0.22], [1, 0.62, 0.22], [1, 0.8, 0.45], [0.42, 0.28, 0.15], 0.019, [0.06, 0.045, 0.032], 0);
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k], mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function dressCave(cave: Cave): Dress {
  const { plan, rock: R } = cave, { theme, tier } = plan, r = new Rng(hash32(plan.seed, 0xd2e55)), look = moodOf(theme, plan.seed);
  const D: Dress = { things: [], glows: [], solids: [], shafts: [], spots: [], look, rare: null };
  const segs = plan.ways.flatMap((w) => w.pts.slice(1).map((p, i) => [w.pts[i]!, p] as const));
  for (const h of plan.halls) for (const w of plan.ways) if (w.a !== w.b && (w.a === h.id || w.b === h.id)) segs.push([[h.x, h.y, h.z], w.a === h.id ? w.pts[0]! : w.pts[w.pts.length - 1]!]);
  /** Metres from where people walk, on the map. */
  const lane = (x: number, z: number) => { let d = 1e9; for (const [a, b] of segs) { const ux = b[0] - a[0], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz || 1), 0, 1); d = Math.min(d, Math.hypot(x - a[0] - ux * t, z - a[2] - uz * t)); } return d; };
  const add = (id: ShapeId, pos: THREE.Vector3, up: THREE.Vector3, size: number | THREE.Vector3, tint: Rgb, glow: Rgb = [1, 1, 1], yaw = r.range(0, TAU)) => { const quat = new THREE.Quaternion().setFromUnitVectors(UP, up).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw)), t: Thing = { id, pos: pos.clone(), quat, size: typeof size === 'number' ? V(size, size, size) : size, tint, glow }; D.things.push(t); return t; };
  const lamp = (p: THREE.Vector3, rgb: Rgb, k: number, reach: number, sky = false) => D.glows.push({ x: p.x, y: p.y, z: p.z, rgb: mul(rgb, k), reach, ...(sky ? { sky } : {}) });
  const n = V();
  const dry = (h: Hall, x: number, z: number, m = 0.4) => !h.pool || Math.hypot(x - h.pool.x, z - h.pool.z) > h.pool.r * 1.12 + m;
  const taken: THREE.Vector3[] = [], free = (p: THREE.Vector3, d: number) => taken.every((q) => q.distanceTo(p) > d);
  /** Somewhere on the floor of a hall. `out`: how far from the middle, as a share. */
  const ground = (h: Hall, lo: number, hi: number, off: number, tries = 14): THREE.Vector3 | null => {
    for (let i = 0; i < tries; i++) {
      const a = r.range(0, TAU), q = Math.sqrt(r.range(lo * lo, hi * hi)), c = Math.cos(h.yaw), s = Math.sin(h.yaw), u = Math.cos(a) * q * h.rx, w = Math.sin(a) * q * h.rz, x = h.x + u * c - w * s, z = h.z + u * s + w * c, y = R.floor(x, h.y + 0.6, z, 5);
      if (y === null || Math.abs(y - h.y) > 1.6 || lane(x, z) < off || !dry(h, x, z) || plan.posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.5)) continue;
      return V(x, y, z);
    }
    return null;
  };
  /** Out sideways from a point until there is wall. */
  const wall = (x: number, y: number, z: number, a: number, max = 24): { p: THREE.Vector3; n: THREE.Vector3 } | null => { const h = R.ray({ x, y, z }, { x: Math.cos(a), y: 0, z: Math.sin(a) }, max); return h && h.d > 0.5 ? { p: V(x + Math.cos(a) * h.d, y, z + Math.sin(a) * h.d), n: V(h.normal.x, h.normal.y, h.normal.z) } : null; };
  const ice = theme === 'ice', tone = (): Rgb => { const k = r.range(0.75, 1.15); return mul(mix(look.rock, look.vein, r.range(0, 0.35)), k); };

  // Overhead: what has been dripping for a very long time.
  const hang = (x: number, y: number, z: number, big: number) => {
    const top = R.ceiling(x, y + 1, z), room = top - y;
    if (room < 3 || !Number.isFinite(top)) return;
    R.normal(x, top - 0.05, z, n);
    if (n.y > -0.55) return;
    const count = r.int(2, 6);
    for (let i = 0; i < count; i++) { const a = i * 2.4, q = 0.28 * Math.sqrt(i) * big, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, t = R.ceiling(px, y + 1, pz), l = Math.min((i ? r.range(0.3, 0.8) : r.range(0.8, 1.6)) * big, t - y - 2.5); if (l > 0.18 && Number.isFinite(t)) add(ice ? `ice${r.int(0, 1)}` : `spike${r.int(0, 2)}`, V(px, t + 0.04, pz), UP, V(Math.min(1.5, l * 1.1), l, Math.min(1.5, l * 1.1)), ice ? [1, 1, 1] : tone(), ice ? mul(look.hue, 0.02) : [0, 0, 0]); }
  };
  const drips = theme === 'lava' ? 0.02 : theme === 'bone' ? 0.045 : 0.085;
  for (const h of plan.halls) for (let i = h.rx * h.rz * Math.PI * drips; i > 0; i--) { const a = r.range(0, TAU), q = Math.sqrt(r.next()) * 0.92; hang(h.x + Math.cos(a) * h.rx * q, h.y, h.z + Math.sin(a) * h.rz * q, r.range(0.6, 1.5)); }
  for (const w of plan.ways) for (const p of w.pts) if (r.chance(drips * 5)) hang(p[0] + r.range(-1, 1), p[1], p[2] + r.range(-1, 1), 0.55);
  // Underfoot: what has come down.
  for (const h of plan.halls) for (let i = h.rx * h.rz * 0.42; i > 0; i--) { const p = ground(h, 0, 0.98, 0, 2); if (!p) continue; const s = 0.05 + 0.3 * Math.pow(r.next(), 3); add(`rubble${r.int(0, 1)}`, p, UP, V(s, s * r.range(0.6, 1), s * r.range(0.8, 1.3)), mix(look.floor, look.rock, r.next())); }
  for (const w of plan.ways) for (const p of w.pts) for (let i = 0; i < 3; i++) { const x = p[0] + r.range(-2, 2), z = p[2] + r.range(-2, 2), y = R.floor(x, p[1], z, 3); if (y !== null && Math.abs(y - p[1]) < 0.8) { const s = 0.04 + 0.17 * r.next() ** 2; add(`rubble${r.int(0, 1)}`, V(x, y, z), UP, V(s, s, s), mix(look.floor, look.rock, r.next())); } }

  const ways = plan.ways.filter((w) => w.a !== w.b), pick2 = () => (r.chance(0.68) ? look.hue : look.hue2);
  /** Every so often along the tunnels, so that there is always something to walk towards. */
  const along = (every: number, f: (x: number, y: number, z: number, across: number) => void) => { for (const w of ways) for (let i = r.int(1, 2); i < w.pts.length - 1; i += every) { const p = w.pts[i]!, q = w.pts[i + 1] ?? p; f(p[0], p[1], p[2], Math.atan2(q[2] - p[2], q[0] - p[0]) + (r.chance(0.5) ? 1.57 : -1.57)); } };
  const stand = (p: THREE.Vector3, q: number, high: number) => D.solids.push({ x: p.x, y: p.y, z: p.z, r: q, high });
  const tuft = (h: Hall, i: number) => {
    // One good piece of light for each part of each hall.
    if (theme === 'crystal') {
      const floor = i % 3 !== 2, c = pick2();
      if (floor) { const p = ground(h, 0.45, 0.95, 2.1); if (!p || !free(p, 2.4)) return; R.normal(p.x, p.y + 0.1, p.z, n); const s = r.range(0.7, 1.5) * (h.kind === 'end' ? 1.4 : 1), up = V(n.x, n.y, n.z).lerp(UP, 0.4).normalize(); taken.push(p); add(`crystal${r.int(0, 2)}`, p, up, V(s, s * r.range(0.9, 1.5), s), mix(c, [1, 1, 1], 0.25), mul(c, 0.75)); stand(p, 0.42 * s, s * 1.1); lamp(p.clone().addScaledVector(up, s * 0.9 + 0.3), c, 9 + 9 * s, 7 + 3.4 * s); }
      else { const a = r.range(0, TAU), q = wall(h.x, h.y + r.range(2.4, 4.5), h.z, a); if (!q) return; const s = r.range(0.8, 1.7); add(`crystal${r.int(0, 2)}`, q.p.addScaledVector(q.n, -0.1), q.n, V(s, s * 1.2, s), mix(c, [1, 1, 1], 0.25), mul(c, 0.75)); lamp(q.p.clone().addScaledVector(q.n, s + 0.4), c, 14, 10); }
    } else if (theme === 'fungal') {
      const p = ground(h, 0.4, 0.96, 1.7); if (!p || !free(p, 1.9)) return;
      taken.push(p); const c = pick2(), k = r.int(0, 2), big = r.range(1.1, 2.6) * (h.high > 7 ? 1.25 : 1);
      add(`shroom${k}`, p, V(r.range(-0.12, 0.12), 1, r.range(-0.12, 0.12)).normalize(), big, mix(c, [0.55, 0.42, 0.36], 0.62), mul(c, 0.55)); stand(p, 0.09 * big + 0.05, big * 0.8); lamp(p.clone().setY(p.y + big * 0.72), c, 7 + big * 3, 5.5 + big * 1.9);
      for (let j = r.int(3, 7); j > 0; j--) { const a = r.range(0, TAU), q = r.range(0.4, 1.7), x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, y = R.floor(x, p.y + 0.3, z, 2); if (y !== null && lane(x, z) > 0.9) { const s = r.range(0.16, 0.6); add(`shroom${r.int(0, 2)}`, V(x, y, z), V(r.range(-0.3, 0.3), 1, r.range(-0.3, 0.3)).normalize(), s, mix(c, [0.6, 0.45, 0.4], 0.55), mul(c, 0.5)); } }
    } else if (theme === 'flooded') {
      // A sky of their own, low down.
      const a = r.range(0, TAU), q = r.range(0, 0.7), x = h.x + Math.cos(a) * h.rx * q, z = h.z + Math.sin(a) * h.rz * q, top = R.ceiling(x, h.y + 1, z); if (top - h.y < 4) return;
      for (let j = 0; j < 22; j++) { const b = j * 2.4, w = 0.42 * Math.sqrt(j), px = x + Math.cos(b) * w, pz = z + Math.sin(b) * w, t = R.ceiling(px, h.y + 1, pz); if (t - h.y < 3.6 || t > h.y + 20) continue; const l = Math.min(r.range(0.4, 1.9), t - h.y - 2.8); add(`thread${j % 2}`, V(px, t, pz), UP, V(1, l, 1), look.hue, mul(look.hue, r.range(0.7, 1.5))); }
      lamp(V(x, top - 1.3, z), look.hue, 26, 15);
    } else if (theme === 'ice') {
      const a = r.range(0, TAU), q = r.range(0.1, 0.55), x = h.x + Math.cos(a) * h.rx * q, z = h.z + Math.sin(a) * h.rz * q, top = R.ceiling(x, h.y + 1, z), low = R.floor(x, h.y + 0.5, z, 6);
      if (i === 0 && h.kind !== 'pocket' && low !== null && top - h.y > 4.5) { D.shafts.push({ top: V(x, top + 0.4, z), foot: V(x + r.range(-1.6, 1.6), low, z + r.range(-1.6, 1.6)), r: r.range(0.8, 1.5) }); lamp(V(x, top - 0.7, z), [0.62, 0.86, 1], 34, 17, true); lamp(V(x, low + 1.2, z), [0.4, 0.75, 1], 9, 9, true); }
      else { const w = wall(h.x, h.y + r.range(1.2, 3), h.z, a); if (w) { const s = r.range(0.5, 1.1); add(`crystal${r.int(0, 2)}`, w.p.addScaledVector(w.n, -0.08), w.n, V(s, s * 1.3, s), [0.6, 0.88, 1], mul(look.hue, 0.55)); lamp(w.p.clone().addScaledVector(w.n, 1), look.hue, 10, 10); } }
    } else if (theme === 'bone') {
      const p = ground(h, 0.4, 0.96, 1.6); if (!p || !free(p, 2.2)) return;
      taken.push(p); const k = r.next();
      if (i === 0 && h.kind !== 'pocket' && r.chance(0.75)) { const top = R.ceiling(p.x, h.y + 1, p.z); D.shafts.push({ top: V(p.x, top + 0.4, p.z), foot: V(p.x + r.range(-2, 2), p.y, p.z + r.range(-2, 2)), r: r.range(0.35, 0.7) }); lamp(V(p.x, top - 0.8, p.z), [1, 0.86, 0.62], 24, 15, true); lamp(p.clone().setY(p.y + 0.8), [1, 0.8, 0.52], 10, 8, true); }
      if (k < 0.3 && h.kind !== 'pocket') { const s = r.range(0.8, 1.5); add('ribs', p.setY(p.y - 0.25), V(r.range(-0.25, 0.25), 1, r.range(-0.2, 0.2)).normalize(), s, [1, 1, 1]); }
      else if (k < 0.55) { const s = r.range(0.6, 1.3); add('skull', p, V(r.range(-0.2, 0.2), 1, r.range(-0.2, 0.2)).normalize(), s, [1, 1, 1]); stand(p, 0.35 * s, 0.4 * s); }
      else for (let j = 0; j < 4; j++) add('bones', V(p.x + r.range(-0.8, 0.8), p.y, p.z + r.range(-0.8, 0.8)), UP, r.range(0.7, 1.3), [1, 1, 1]);
      // Something small and amber lives on what is left.
      const w = wall(h.x, h.y + r.range(0.9, 2.4), h.z, r.range(0, TAU)); if (w) { for (let j = 0; j < 5; j++) { const q = V(w.p.x + r.range(-0.7, 0.7), w.p.y + r.range(-0.5, 0.5), w.p.z + r.range(-0.7, 0.7)), d = R.at(q.x, q.y, q.z); q.addScaledVector(w.n, -d); add('shroom2', q, w.n.clone().lerp(UP, 0.4).normalize(), r.range(0.14, 0.34), [0.9, 0.6, 0.3], mul(look.hue, 1.6)); } lamp(w.p.clone().addScaledVector(w.n, 0.7), look.hue, 11, 9.5); }
    }
  };
  if (theme !== 'lava') {
    for (const h of plan.halls) { const c = h.kind === 'entry' ? 1 : Math.max(2, Math.round((h.rx * h.rz) / (theme === 'fungal' ? 15 : theme === 'bone' ? 26 : 22))); for (let i = 0; i < c; i++) tuft(h, i); }
    along(theme === 'ice' ? 4 : 3, (x, y, z, a) => {
      const w = wall(x, y + r.range(0.7, 1.9), z, a, 5); if (!w) return; const c = pick2(), s = r.range(0.35, 0.7);
      if (theme === 'crystal' || theme === 'ice') add(`crystal${r.int(0, 2)}`, w.p.addScaledVector(w.n, -0.08), w.n, s, mix(c, [1, 1, 1], 0.3), mul(c, ice ? 0.6 : 1.4));
      else if (theme === 'flooded') { const t = R.ceiling(x, y + 1, z); for (let j = 0; j < 9; j++) { const px = x + r.range(-0.9, 0.9), pz = z + r.range(-0.9, 0.9), q = R.ceiling(px, y + 1, pz); add(`thread${j % 2}`, V(px, q, pz), UP, V(1, clamp(q - y - 2.4, 0.15, 0.8), 1), look.hue, mul(look.hue, 1.1)); } w.p.set(x, t - 0.6, z); w.n.set(0, 0, 0); }
      else for (let j = 0; j < 5; j++) { const q = V(w.p.x + r.range(-0.5, 0.5), w.p.y + r.range(-0.45, 0.45), w.p.z + r.range(-0.5, 0.5)); q.addScaledVector(w.n, -R.at(q.x, q.y, q.z)); add(`shroom${theme === 'bone' ? 2 : r.int(0, 2)}`, q, w.n.clone().lerp(UP, 0.55).normalize(), r.range(0.12, 0.36), mix(c, [0.6, 0.45, 0.4], 0.5), mul(c, 1.4)); }
      lamp(w.p.clone().addScaledVector(w.n, 0.6), c, theme === 'flooded' ? 8 : 7.5, 7.5);
    });
  } else {
    // The light comes from where the floor has not finished being made.
    along(2, (x, y, z, a) => { const w = wall(x, y + 0.5, z, a, 5); if (w) lamp(w.p.addScaledVector(w.n, 0.5), look.hue, 6.5, 6.5); });
    for (const h of plan.halls) for (let i = 0; i < (h.rx * h.rz) / 30; i++) { const w = wall(h.x, h.y + r.range(0.4, 2.5), h.z, r.range(0, TAU)); if (w) lamp(w.p.addScaledVector(w.n, 0.7), look.hue, 11, 9); }
  }
  for (const h of plan.halls) if (h.pool) { const p = h.pool; if (theme === 'lava') for (let i = 0; i < 3; i++) lamp(V(p.x + Math.cos(i * 2.1) * p.r * 0.5, p.level + 0.9, p.z + Math.sin(i * 2.1) * p.r * 0.5), look.hue, 17, 11 + p.r); else if (theme === 'flooded' || theme === 'fungal') lamp(V(p.x, p.level + 0.5, p.z), look.hue2, 5, 6 + p.r); }

  // The far end of the way in: outdoors, as seen from inside.
  lamp(V(0, 1.7, 1.2), [1, 0.95, 0.86], 26, 12, true);

  // What there is to find.
  const spot = (kind: SpotKind, hall: number, pos: THREE.Vector3, face: THREE.Vector3, size = 1, o: { up?: THREE.Vector3; item?: string } = {}) => { const s: Spot = { id: `${kind}${D.spots.length}`, kind, pos: pos.clone(), face: face.clone().setY(0).normalize(), up: o.up ?? UP.clone(), hall, size, item: o.item }; D.spots.push(s); taken.push(s.pos); return s; };
  /** Against the wall of a hall, facing in. */
  const niche = (h: Hall, off = 1.6): { p: THREE.Vector3; f: THREE.Vector3 } | null => { for (let i = 0; i < 22; i++) { const p = ground(h, 0.55, 0.92, off, 3); if (p && free(p, 2.6)) return { p, f: V(h.x - p.x, 0, h.z - p.z).normalize() }; } return null; };
  const end = plan.halls.find((h) => h.kind === 'end')!, pockets = plan.halls.filter((h) => h.kind === 'pocket'), halls = plan.halls.filter((h) => h.kind === 'hall');
  // One in three has something nobody will believe.
  if (theme === 'crystal' && (tier > 1 || r.chance(0.3))) D.rare = 'heart'; else if (theme === 'flooded' && plan.halls.some((h) => h.pool && h.pool.r > 3.6)) D.rare = 'lake'; else if (r.chance(0.2 + 0.12 * tier)) D.rare = r.chance(0.5) ? 'hull' : 'heart';
  const far = V(end.x, end.y, end.z).sub(V(...cave.nodes[cave.path[Math.max(0, cave.path.length - 5)]!]!.pos)).setY(0).normalize();
  { let p: THREE.Vector3 | null = null; for (let k = 0.72; k > 0.2 && !p; k -= 0.06) { const x = end.x + far.x * end.rx * k, z = end.z + far.z * end.rz * k, y = R.floor(x, end.y + 0.6, z, 4); if (y !== null && Math.abs(y - end.y) < 1 && dry(end, x, z, 0.8) && R.at(x, y + 0.9, z) > 0.8 && !plan.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1)) p = V(x, y, z); } p ??= V(end.x, R.floor(end.x, end.y + 0.6, end.z) ?? end.y, end.z); spot('hoard', end.id, p, far.clone().negate(), 1.15); stand(p, 0.62, 0.7); lamp(p.clone().setY(p.y + 1.5), [1, 0.7, 0.36], 13, 7); }
  if (D.rare === 'heart') { const q = niche(end, 2.6); if (q) { spot('heart', end.id, q.p, q.f, 1.7); stand(q.p, 0.9, 2.4); lamp(q.p.clone().setY(q.p.y + 2), look.hue, 34, 17); } }
  if (D.rare === 'hull') { const h = r.pick(halls.filter((x) => x.high > 6.5).concat(end)), q = niche(h, 3); if (q) { const top = R.ceiling(q.p.x, h.y + 1, q.p.z); spot('hull', h.id, q.p, q.f, clamp((top - q.p.y) / 3.6, 1, 2.4)); stand(q.p, 1.2, 9); } }
  if (D.rare === 'lake') { const h = plan.halls.filter((x) => x.pool).sort((a, b) => b.pool!.r - a.pool!.r)[0]!; spot('swimmer', h.id, V(h.pool!.x, h.pool!.level - 0.45, h.pool!.z), V(1, 0, 0), clamp(h.pool!.r / 6, 0.5, 1)); }
  { const h = r.pick(pockets.length ? pockets : halls), q = niche(h, 1.2) ?? niche(r.pick(halls)); if (q) { const c = V().copy(q.p); spot('camp', h.id, c, q.f); stand(c.clone().add(V(0.9, 0, 0.6)), 0.5, 0.7); lamp(c.clone().add(V(0, 1.4, 0)), [1, 0.62, 0.28], 15, 9.5); const b = wall(c.x, c.y + 0.6, c.z, r.range(0, TAU), 6); if (b) { const p = b.p.addScaledVector(b.n, 0.45), y = R.floor(p.x, c.y + 0.4, p.z, 2); if (y !== null) spot('body', h.id, p.setY(y), b.n); } } }
  if (r.chance(0.5) || !D.spots.some((s) => s.kind === 'body')) { const q = niche(r.pick(halls)); if (q) spot('body', -1, q.p, q.f); }
  for (const h of pockets) if (r.chance(0.72)) { const q = niche(h, 1.1); if (q) { spot('chest', h.id, q.p, q.f); stand(q.p, 0.5, 0.6); } }
  if (r.chance(0.5)) { const h = r.pick(halls), q = niche(h); if (q) { spot('chest', h.id, q.p, q.f); stand(q.p, 0.5, 0.6); } }
  const ORES: Record<Theme, readonly [string, number][]> = { crystal: [['lumen', 2], ['cobalt', 3], ['silicate', 2], ['voidglass', tier > 1 ? 1 : 0]], ice: [['frost', 5], ['titanium', 2], ['cobalt', 1]], lava: [['iron', 2], ['sulphur', 3], ['gold', 1.5], ['uranium', 1]], fungal: [['copper', 3], ['iron', 2], ['uranium', 0.8]], flooded: [['copper', 3], ['silicate', 2], ['gold', 1.2]], bone: [['iron', 3], ['silicate', 2], ['sulphur', 1.4], ['gold', 0.8]] };
  for (const h of plan.halls) if (h.kind !== 'entry') for (let i = h.kind === 'pocket' ? 2 : 2 + Math.round((h.rx * h.rz) / 70); i > 0; i--) {
    const w = wall(h.x, h.y + r.range(0.5, 1.5), h.z, r.range(0, TAU)); if (!w || !free(w.p, 1.6)) continue;
    const y = R.floor(w.p.x + w.n.x * 0.7, h.y + 0.6, w.p.z + w.n.z * 0.7, 3); if (y === null || w.p.y - y > 2.2 || w.p.y < y) continue;
    spot(theme === 'crystal' && r.chance(0.5) ? 'crystal' : 'ore', h.id, w.p.addScaledVector(w.n, -0.05), w.n, r.range(0.6, 1.05), { up: w.n.clone().lerp(UP, 0.25).normalize(), item: r.weighted(ORES[theme]) });
  }
  const broods = [end, ...halls.slice(1)].slice(0, tier);
  for (const h of broods) for (let i = h === end ? 1 + tier : 1; i > 0; i--) { const q = niche(h, 2); if (q) { spot('eggs', h.id, q.p, q.f, r.range(0.8, 1.35)); lamp(q.p.clone().setY(q.p.y + 0.6), [1, 0.42, 0.14], 5, 4.5); } }

  return D;
}
