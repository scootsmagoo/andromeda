import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { GOOD } from '../universe/goods';
import { ITEM } from '../universe/items';
import { drawings, whenDrawn } from './capital/goods-late';
import { COLONY } from './colonykit';
import type { LitUniforms } from './lit';
import { K, Kit, hullMaterial, hullUniforms, type HullUniforms, type Prof } from './stationkit';
import type { World } from './world';

/**
 * Models of small things, about life size, standing on y 0: every item in items.ts, everything that can be picked up and thrown,
 * boxes with lids, and what falls out of the sky. One material draws them all, so any of them can share a mesh with any other.
 */

type P3 = [number, number, number];
const up = (c: Rgb, k: number): Rgb => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const STEEL: Rgb = [0.3, 0.3, 0.31], DARK: Rgb = [0.045, 0.047, 0.052], PALE: Rgb = [0.5, 0.48, 0.43], RED: Rgb = [0.42, 0.035, 0.02], RUST: Rgb = [0.24, 0.1, 0.045], WOOD: Rgb = [0.2, 0.12, 0.06], BONE: Rgb = [0.56, 0.5, 0.38];

/** Something nobody made: a ball pushed about until it looks like it grew or broke. `sharp` 0 is a pebble, 1 is a splinter. */
export function lump(k: Kit, r: number, seed: number, o: { sq?: P3; rough?: number; sharp?: number; n?: number } = {}) {
  const rng = new Rng(seed), g = new THREE.IcosahedronGeometry(1, o.n ?? 3), p = g.getAttribute('position'), sq = o.sq ?? [1, 1, 1], rough = o.rough ?? 0.22, at = new Map<string, number>();
  const w = Array.from({ length: 7 }, (_, i) => ({ d: new THREE.Vector3(rng.gauss(), rng.gauss(), rng.gauss()).normalize(), f: 1.3 + i * 0.9, a: rough / (1 + i * 0.55), p: rng.range(0, TAU) }));
  // A few flat faces, where it came away from something bigger.
  const cuts = Array.from({ length: Math.round((o.sharp ?? 0) * 11) }, () => ({ d: new THREE.Vector3(rng.gauss(), rng.gauss(), rng.gauss()).normalize(), l: rng.range(0.6, 0.86) }));
  const v = new THREE.Vector3(), pts: THREE.Vector3[] = [], nor: THREE.Vector3[] = [], tri: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const key = `${Math.round(v.x * 999)},${Math.round(v.y * 999)},${Math.round(v.z * 999)}`;
    let j = at.get(key);
    if (j === undefined) {
      let l = 1;
      for (const q of w) l += Math.sin(v.dot(q.d) * q.f * 3 + q.p) * q.a;
      const u = v.clone().multiplyScalar(l);
      for (const c of cuts) { const d = u.dot(c.d); if (d > c.l) u.addScaledVector(c.d, c.l - d); }
      at.set(key, (j = pts.length));
      pts.push(u.set(u.x * r * sq[0], u.y * r * sq[1], u.z * r * sq[2])); nor.push(new THREE.Vector3());
    }
    tri.push(j);
  }
  const e = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i]!, tri[i + 1]!, tri[i + 2]!]; e.copy(pts[b]!).sub(pts[a]!).cross(f.copy(pts[c]!).sub(pts[a]!)); nor[a]!.add(e); nor[b]!.add(e); nor[c]!.add(e); }
  const base = k.nv;
  pts.forEach((q, i) => { const n = nor[i]!.normalize(); k.vert(q.x, q.y, q.z, n.x, n.y, n.z, Math.atan2(q.z, q.x) * r + seed % 7, q.y + q.x * 0.4); });
  for (let i = 0; i < tri.length; i += 3) k.face(base + tri[i]!, base + tri[i + 1]!, base + tri[i + 2]!);
  g.dispose();
}
export function torus(k: Kit, R: number, r: number, n = 20, m = 7, a0 = 0, a1 = TAU) {
  const base = k.nv;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = a0 + ((a1 - a0) * i) / n, b = (j / m) * TAU, c = Math.cos(b), s = Math.sin(b); k.vert(Math.cos(a) * (R + r * c), r * s, Math.sin(a) * (R + r * c), Math.cos(a) * c, s, Math.sin(a) * c, a * R, b * r); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j, b = a + m + 1; k.face(a, a + 1, b); k.face(b, a + 1, b + 1); }
}
/** A six-sided crystal leaning out from the origin. */
function crystal(k: Kit, h: number, r: number, lean: number, yaw: number) { k.at(0, 0, 0, () => k.lathe([[r * 0.8, -h * 0.1], [r, h * 0.2], [r * 0.92, h * 0.74], [0, h]], 6, { flat: true, crease: 0.1 }), yaw, 0, lean); }
const cyl = (r: number, h: number, b = 0.01): Prof[] => [[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]];

type Draw = (k: Kit, t: Rgb, glow: number, rng: Rng) => void;
const ore: Draw = (k, t, _g, rng) => {
  k.mat(mix(t, [0.16, 0.15, 0.14], 0.55), K.leaf, 1).at(0, 0.09, 0, () => lump(k, 0.13, rng.seed(), { sq: [1.25, 0.8, 1], sharp: 0.8 }));
  for (let i = 0; i < 6; i++) { const a = rng.range(0, TAU), q = rng.range(0.04, 0.11); k.mat(up(t, 1.5), K.metal, i).at(Math.cos(a) * q, 0.1 + rng.range(0, 0.07), Math.sin(a) * q, () => lump(k, rng.range(0.03, 0.055), rng.seed(), { sharp: 1, n: 1 })); }
};
const gem: Draw = (k, t, g, rng) => {
  k.mat([0.07, 0.065, 0.075], K.leaf).at(0, 0.03, 0, () => lump(k, 0.11, rng.seed(), { sq: [1.2, 0.45, 1], sharp: 0.7 }));
  for (let i = 0; i < 6; i++) { if (i % 3 === 0) k.glow(t, 1.2 + 4 * g); else k.mat(up(t, 1.6), K.glass, i); if (i % 3) k.glow(t, 0.5 + 1.2 * g); k.at(Math.cos(i * 2.4) * 0.03, 0.04, Math.sin(i * 2.4) * 0.03, () => crystal(k, rng.range(0.1, 0.25) * (i ? 0.8 : 1.15), 0.026, i ? rng.range(0.3, 0.8) : 0.05, i * 2.4)); }
};
const DRAW: Record<string, Draw> = {
  iron: ore, copper: ore, silicate: ore, sulphur: ore, titanium: ore, cobalt: ore, gold: ore, uranium: (k, t, g, r) => { ore(k, t, g, r); k.glow(t, 2).at(0.05, 0.16, 0.02, () => lump(k, 0.03, 5, { sharp: 1, n: 1 })); },
  frost: gem, lumen: gem, voidglass: gem,
  scrapmetal(k, t, _g, rng) { for (let i = 0; i < 5; i++) k.mat(i % 2 ? RUST : up(t, 1.2), i % 3 ? K.metal : K.box, i).at(rng.range(-0.06, 0.06), 0.02 + i * 0.03, rng.range(-0.06, 0.06), () => { k.box(0, 0, 0, rng.range(0.1, 0.26), 0.016, rng.range(0.08, 0.18), 0.004); k.box(0.06, 0, 0.02, 0.02, 0.07, 0.07); }, rng.range(0, 6), rng.range(-0.3, 0.3), rng.range(-0.3, 0.3)); },
  wiring(k, t) { for (let i = 0; i < 5; i++) k.mat(([t, [0.05, 0.12, 0.3], [0.4, 0.34, 0.06], DARK, t] as Rgb[])[i]!, K.metal, i).at(0, 0.02 + i * 0.022, 0, () => torus(k, 0.1 + 0.012 * (i % 2), 0.013, 22, 6), i, 0.12 * (i - 2) * 0.4, 0.1); k.mat([0.5, 0.45, 0.2], K.metal).rod([0.1, 0.12, 0], [0.2, 0.05, 0.05], 0.007, 5); },
  circuit(k, t, _g, rng) { k.at(0, 0.05, 0, () => { k.mat(t, K.metal).box(0, 0, 0, 0.26, 0.012, 0.18); for (let i = 0; i < 9; i++) k.mat(i % 3 ? DARK : [0.45, 0.4, 0.2], K.metal, i).box(-0.09 + (i % 3) * 0.085, 0.012, -0.055 + Math.floor(i / 3) * 0.055, rng.range(0.02, 0.06), rng.range(0.008, 0.03), 0.032); k.glow([0.3, 1, 0.4], 6).box(0.115, 0.012, 0.075, 0.012, 0.01, 0.012); }, 0, 0.16, 0.1); },
  powercell(k, t, g) { k.mat(PALE, K.metal).lathe([[0, 0], [0.065, 0], [0.075, 0.01], [0.075, 0.05]], 20); k.glow(t, 3 + 4 * g).lathe([[0.066, 0.05], [0.066, 0.15]], 20); for (let i = 0; i < 5; i++) k.mat(DARK, K.metal).box(Math.cos(i * 1.2566) * 0.07, 0.05, Math.sin(i * 1.2566) * 0.07, 0.014, 0.1, 0.014); k.mat(PALE, K.metal).lathe([[0.075, 0.15], [0.075, 0.2], [0.065, 0.21], [0.03, 0.212], [0.03, 0.24], [0, 0.24]], 20); },
  coil(k, t) { k.at(0, 0.13, 0, () => { k.mat(DARK, K.metal).lathe([[0, -0.11], [0.12, -0.11], [0.12, -0.09], [0.05, -0.088], [0.05, 0.088], [0.12, 0.09], [0.12, 0.11], [0, 0.11]], 20); for (let i = 0; i < 8; i++) k.mat(up(t, 1.3), K.metal, i).at(0, -0.07 + i * 0.02, 0, () => torus(k, 0.085, 0.011, 20, 6)); }, 0, 0, 1.35); },
  shard(k, t, g, rng) { k.at(0, 0.1, 0, () => { k.mat(up(t, 1.1), K.leaf).in(new THREE.Matrix4().makeScale(0.1, 0.17, 0.028), () => lump(k, 1, rng.seed(), { sharp: 1, rough: 0.1 })); k.glow([0.25, 0.9, 0.85], 1.5 + 4 * g).box(0.005, -0.08, 0.02, 0.008, 0.16, 0.016); k.box(0.025, 0.02, 0.02, 0.045, 0.007, 0.014); k.box(-0.02, -0.03, 0.02, 0.04, 0.007, 0.014); }, 0.4, -0.35, 0.2); },
  idol(k, t) { k.mat(t, K.metal).lathe([[0, 0], [0.07, 0], [0.075, 0.02], [0.05, 0.04], [0.055, 0.1], [0.075, 0.15], [0.06, 0.2], [0.028, 0.215], [0.035, 0.24], [0.045, 0.27], [0.034, 0.31], [0, 0.32]], 14); k.mat(up(t, 0.4), K.metal); for (const s of [-1, 1]) { k.ball(s * 0.018, 0.275, 0.036, 0.009, 7); k.rod([s * 0.065, 0.18, 0], [s * 0.03, 0.12, 0.062], 0.014, 7); } },
  mask(k, t) { k.at(0, 0.02, 0, () => { k.mat(t, K.metal).in(new THREE.Matrix4().makeScale(0.12, 0.17, 0.05), () => lump(k, 1, 77, { rough: 0.07 })); k.mat(DARK, K.glass); for (const [x, y] of [[-0.04, 0.07], [0.05, 0.03], [0.0, -0.05]] as const) k.at(x, y, 0.035, () => k.ball(0, 0, 0, 0.022, 10, 0.028)); k.mat(up(t, 1.4), K.metal).at(0, 0, 0.0, () => torus(k, 0.125, 0.009, 24, 6), 0, 1.57); }, 0, -1.2, 0.15); },
  keystone(k, t, g) { k.at(0, 0.13, 0, () => { k.mat([0.1, 0.11, 0.12], K.metal).at(0, 0, 0, () => torus(k, 0.1, 0.026, 6, 5), 0, 1.3); k.glow(t, 2 + 4 * g).at(0, 0, 0, () => k.lathe([[0, -0.055], [0.045, 0], [0, 0.055]], 6, { flat: true }), 0.4, 0.3); }); },
  songbox(k, t, g) { k.mat(t, K.metal).box(0, 0, 0, 0.24, 0.12, 0.16, 0.02); k.mat([0.5, 0.38, 0.14], K.metal).box(0, 0.05, 0, 0.25, 0.012, 0.17); for (let i = 0; i < 6; i++) k.glow([0.8, 0.5, 1], 1 + 5 * g).box(-0.08 + i * 0.032, 0.12, 0.01 * (i % 2), 0.012, 0.016 + 0.012 * ((i * 5) % 4), 0.05); k.mat([0.5, 0.38, 0.14], K.metal).rod([0.12, 0.07, 0], [0.16, 0.07, 0], 0.008, 6); k.rod([0.16, 0.07, 0], [0.16, 0.13, 0], 0.008, 6); },
  fibre(k, t, _g, rng) { for (let i = 0; i < 16; i++) { const a = rng.range(0, TAU), r = rng.range(0, 0.045); k.mat(mix(t, [0.35, 0.32, 0.12], rng.next() * 0.6), K.leaf, i).rod([-0.19 + rng.range(-0.03, 0.03), 0.05 + Math.sin(a) * r, Math.cos(a) * r], [0.19 + rng.range(-0.05, 0.05), 0.05 + Math.sin(a) * r * 1.5, Math.cos(a) * r * 1.6], 0.009, 5, 0.004); } k.mat(WOOD, K.leaf).at(0, 0.05, 0, () => torus(k, 0.053, 0.01, 14, 5), 0, 0, 1.57); },
  berry(k, t, g, rng) { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.028 * Math.sqrt(i); k.glow(t, 0.9 + 3 * g).ball(Math.cos(a) * r, 0.04 + (i < 4 ? 0.045 : 0), Math.sin(a) * r, rng.range(0.028, 0.037), 9); } k.mat([0.1, 0.2, 0.05], K.leaf); for (let i = 0; i < 4; i++) k.at(0, 0.05, 0, () => { k.tri([0, 0.05, 0], [0.11, 0.05, 0.035], [0.1, 0.03, -0.035]); k.tri([0, 0.05, 0], [0.1, 0.03, -0.035], [0.11, 0.05, 0.035]); }, i * 1.7); },
  resin(k, t, _g, rng) { k.glow(t, 0.75).at(0, 0.08, 0, () => lump(k, 0.085, rng.seed(), { sq: [1, 1.15, 0.9], rough: 0.13 })); k.mat(up(t, 0.7), K.metal).at(0.05, 0.03, 0.04, () => lump(k, 0.045, rng.seed(), { rough: 0.1 })); k.mat(DARK, K.leaf).rod([-0.03, 0.05, 0.02], [0.02, 0.16, 0.05], 0.006, 5); },
  egg(k, t) { k.at(0, 0.13, 0, () => { k.mat(t, K.leaf).lathe([[0, -0.13], [0.06, -0.115], [0.095, -0.06], [0.1, 0], [0.086, 0.06], [0.08, 0.07]], 18, { crease: 1.2 }); k.mat(up(t, 0.5), K.leaf).lathe([[0.078, 0.07], [0.082, 0.02], [0.05, -0.08], [0, -0.1]], 18, { crease: 1.2 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, h = 0.02 + 0.03 * ((i * 7) % 3) / 2; k.mat(t, K.leaf).tri([Math.cos(a) * 0.08, 0.07, Math.sin(a) * 0.08], [Math.cos(a + 0.35) * 0.074, 0.07 + h, Math.sin(a + 0.35) * 0.074], [Math.cos(a + 0.7) * 0.08, 0.07, Math.sin(a + 0.7) * 0.08]); k.tri([Math.cos(a) * 0.08, 0.07, Math.sin(a) * 0.08], [Math.cos(a + 0.7) * 0.08, 0.07, Math.sin(a + 0.7) * 0.08], [Math.cos(a + 0.35) * 0.074, 0.07 + h, Math.sin(a + 0.35) * 0.074]); } }, 0, 0.35, 0.5); },
  chitin(k, t) { for (let i = 0; i < 4; i++) k.mat(up(t, 1 + i * 0.3), K.metal, i).at(0, 0.02 + i * 0.016, -0.08 + i * 0.05, () => k.in(new THREE.Matrix4().makeScale(0.13 - i * 0.016, 0.055, 0.055), () => lump(k, 1, 31 + i, { rough: 0.06, n: 2 }))); },
  gland(k, t, g) { k.glow(t, 0.8 + 2 * g).at(0, 0.07, 0, () => lump(k, 0.065, 9, { rough: 0.16, sq: [1, 1.1, 1] })); k.mat([0.3, 0.08, 0.1], K.metal).rod([0, 0.12, 0], [0.05, 0.19, 0.02], 0.018, 7, 0.009); },
  log(k, t, g) { k.at(0, 0.02, 0, () => { k.mat(DARK, K.metal).box(0, 0, 0, 0.17, 0.026, 0.25, 0.008); k.glow(t, 2 + 4 * g).box(0, 0.026, -0.02, 0.135, 0.002, 0.16); k.mat(DARK).box(-0.02, 0.028, -0.04, 0.09, 0.002, 0.008); k.box(-0.03, 0.028, -0.01, 0.07, 0.002, 0.008); k.box(-0.01, 0.028, 0.02, 0.11, 0.002, 0.008); k.mat([0.5, 0.17, 0.03], K.metal).box(0, 0.026, 0.1, 0.05, 0.008, 0.02); }, 0.3, 0.1, 0.12); },
  chart(k, t, g) { k.at(0, 0.045, 0, () => { k.mat(up(t, 1.5), K.leaf).lathe([[0, -0.15], [0.04, -0.15], [0.04, 0.15], [0, 0.15]], 14); k.glow([0.5, 0.75, 1], 1 + 3 * g); for (const y of [-0.12, 0.12]) k.lathe([[0.042, y - 0.008], [0.042, y + 0.008]], 14); }, 0.4, 0, 1.57); },
  patch(k, t) { k.mat(t, K.metal).box(0, 0, 0, 0.2, 0.09, 0.15, 0.02); k.mat([0.05, 0.3, 0.32], K.metal).box(0, 0.088, 0, 0.09, 0.006, 0.025); k.box(0, 0.088, 0, 0.025, 0.007, 0.09); k.mat(DARK, K.metal).box(0, 0.045, 0.076, 0.05, 0.02, 0.01); },
  charge(k, t, g) { k.mat(STEEL, K.metal).lathe(cyl(0.065, 0.16, 0.012), 20); k.glow(t, 2.5 + 3 * g).lathe([[0.067, 0.06], [0.067, 0.1]], 20); k.mat(DARK, K.metal).at(0, 0.16, 0, () => torus(k, 0.034, 0.008, 14, 5)); },
  fuelcan(k, t) { k.mat(t, K.metal).box(0, 0, 0, 0.24, 0.27, 0.12, 0.025); k.mat(up(t, 0.55), K.metal); k.bar([-0.08, 0.05, 0.062], [0.08, 0.2, 0.062], 0.018, 0.008); k.bar([0.08, 0.05, 0.062], [-0.08, 0.2, 0.062], 0.018, 0.008); k.mat(DARK, K.metal).rod([0.07, 0.26, 0], [0.09, 0.31, 0], 0.02, 10); k.box(-0.03, 0.3, 0, 0.11, 0.018, 0.025); k.box(-0.08, 0.26, 0, 0.016, 0.05, 0.025); k.box(0.02, 0.26, 0, 0.016, 0.05, 0.025); },
  saddle(k, t) { k.mat(t, K.box).box(0, 0, 0, 0.3, 0.07, 0.42, 0.03); k.box(0, 0.06, -0.17, 0.26, 0.11, 0.05, 0.02); k.box(0, 0.06, 0.17, 0.16, 0.08, 0.05, 0.02); k.mat(up(t, 0.6), K.box).box(-0.17, 0, 0, 0.03, 0.05, 0.24, 0.01); k.box(0.17, 0, 0, 0.03, 0.05, 0.24, 0.01); },
  panniers(k, t) { for (const x of [-0.14, 0.14]) { k.mat(t, K.box).box(x, 0, 0, 0.2, 0.2, 0.14, 0.03); k.mat(up(t, 0.5), K.box).box(x, 0.12, 0.005, 0.21, 0.09, 0.15, 0.02); } k.box(0, 0.17, 0, 0.14, 0.02, 0.07); },
  beastlamp(k, t, g) { k.mat(DARK, K.metal).lathe([[0, 0], [0.07, 0], [0.07, 0.02]], 14); k.glow(t, 2 + 4 * g).lathe([[0.055, 0.02], [0.055, 0.14]], 14); k.mat(DARK, K.metal).lathe([[0.07, 0.14], [0.07, 0.16], [0, 0.19]], 14); },
  blanket(k, t) { for (let i = 0; i < 3; i++) k.mat(up(t, 1 - 0.18 * (i % 2)), K.box, i).box(0, i * 0.045, 0, 0.36 - i * 0.012, 0.042, 0.26, 0.018); },
  bomb(k) { for (let i = 0; i < 3; i++) k.mat(RED, K.metal, i).at(Math.cos(i * 2.094) * 0.045, 0, Math.sin(i * 2.094) * 0.045, () => k.lathe(cyl(0.04, 0.22), 14)); k.mat(DARK, K.metal).lathe([[0.088, 0.07], [0.09, 0.075], [0.09, 0.12], [0.088, 0.125]], 16); k.box(0, 0.2, 0, 0.09, 0.05, 0.07, 0.01); k.glow([1, 0.12, 0.03], 9).box(0.02, 0.25, 0, 0.018, 0.008, 0.018); },
};
/** Draws an item as it would lie about. */
export function drawItem(k: Kit, id: string, seed = 1) {
  const it = ITEM[id], f = k.fine;
  if (!it) return;
  k.fine = 5;
  const g = DRAW[id] ? null : GOOD[id], d = drawings(); if (g && d) d.drawGood(k, g, seed); else (DRAW[id] ?? ore)(k, [...it.tint], it.glow ?? 0, new Rng(hash32(seed, id.length, id.charCodeAt(0))));
  k.fine = f;
}

// ---- Things to pick up and throw. Drawn about their own middle, since they tumble.

export const PROPS: Record<string, (k: Kit, rng: Rng) => void> = {
  crate(k, rng) {
    const c = rng.pick([[0.33, 0.3, 0.24], [0.13, 0.19, 0.2], [0.36, 0.2, 0.06], [0.2, 0.23, 0.14]] as Rgb[]), s = 0.68, h = s / 2;
    k.mat(c, K.metal, rng.int(0, 99)).box(0, -h + 0.03, 0, s - 0.06, s - 0.06, s - 0.06);
    k.mat(mix(c, DARK, 0.6), K.metal);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (h - 0.045), -h, z * (h - 0.045), 0.09, s, 0.09, 0.012);
    for (const y of [-h, h - 0.09]) for (const q of [-1, 1]) { k.box(0, y, q * (h - 0.045), s - 0.16, 0.09, 0.085, 0.01); k.box(q * (h - 0.045), y, 0, 0.085, 0.09, s - 0.16, 0.01); }
    k.mat(COLONY.trim, K.metal).box(0, -0.04, h - 0.028, 0.3, 0.1, 0.006); k.box(0, -0.04, -h + 0.028, 0.3, 0.1, 0.006);
  },
  barrel(k, rng) {
    const c = rng.pick([[0.09, 0.16, 0.2], [0.3, 0.27, 0.2], [0.15, 0.2, 0.09]] as Rgb[]);
    k.mat(c, K.metal, rng.int(0, 99)).at(0, -0.45, 0, () => k.lathe([[0, 0.02], [0.27, 0.02], [0.28, 0], [0.3, 0.02], [0.29, 0.28], [0.31, 0.3], [0.29, 0.32], [0.29, 0.58], [0.31, 0.6], [0.29, 0.62], [0.3, 0.88], [0.28, 0.9], [0.27, 0.87], [0, 0.87]], 22));
    k.mat(DARK, K.metal).at(0.15, 0.42, 0, () => k.lathe(cyl(0.04, 0.025), 10));
  },
  keg(k) {
    k.at(0, -0.42, 0, () => {
      k.mat(RED, K.metal, 3).lathe([[0, 0.02], [0.25, 0.02], [0.26, 0], [0.28, 0.03], [0.28, 0.26]], 22); k.mat(PALE, K.hazard).lathe([[0.284, 0.26], [0.284, 0.44]], 22);
      k.mat(RED, K.metal, 3).lathe([[0.28, 0.44], [0.28, 0.74], [0.2, 0.83], [0.08, 0.85], [0, 0.85]], 22);
      k.mat(DARK, K.metal).lathe([[0.3, 0.12], [0.3, 0.15]], 22); k.lathe([[0.3, 0.6], [0.3, 0.63]], 22);
      k.mat(STEEL, K.metal).rod([0, 0.84, 0], [0, 0.93, 0], 0.03, 8); k.at(0, 0.93, 0, () => torus(k, 0.055, 0.012, 14, 5));
      k.glow([1, 0.2, 0.04], 9).box(0.12, 0.82, 0, 0.03, 0.035, 0.03);
    });
  },
  rock(k, rng) { k.mat([0.5, 0.5, 0.5], K.leaf, rng.int(0, 99)); lump(k, 0.24, rng.seed(), { sharp: 0.55, rough: 0.16, sq: [1.1, 0.92, 1] }); },
  bone(k, rng) { k.mat(BONE, K.leaf); k.rod([-0.3, 0, 0], [0.3, 0, 0], 0.045, 10, 0.04); for (const s of [-1, 1]) for (const t of [-1, 1]) k.at(s * 0.32, t * 0.045, 0, () => lump(k, 0.066, rng.seed(), { rough: 0.08, n: 2 })); },
  gourd(k, rng) {
    const c: Rgb = rng.pick([[0.5, 0.2, 0.03], [0.32, 0.36, 0.06], [0.42, 0.07, 0.12]] as Rgb[]), n = 9;
    for (let i = 0; i < n; i++) k.mat(i % 2 ? c : up(c, 0.72), K.metal, i).at(0, 0, 0, () => k.at(0.052, 0, 0, () => k.ball(0, 0, 0, 0.112, 14, 0.15)), (i / n) * TAU);
    k.mat([0.12, 0.17, 0.04], K.leaf).rod([0, 0.13, 0], [0.03, 0.2, 0.01], 0.022, 6, 0.014);
  },
  ball(k) {
    k.mat([0.6, 0.58, 0.53], K.metal).ball(0, 0, 0, 0.16, 20);
    k.mat([0.42, 0.09, 0.03], K.metal); for (const q of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]] as const) k.at(0, 0, 0, () => k.lathe([[0.158, -0.022], [0.1635, -0.012], [0.1635, 0.012], [0.158, 0.022]], 24), 0, q[0], q[1]);
  },
  tin(k, rng) { const c = rng.pick([[0.45, 0.07, 0.04], [0.07, 0.22, 0.3], [0.5, 0.36, 0.05], [0.1, 0.28, 0.12]] as Rgb[]); k.at(0, -0.07, 0, () => { k.mat(STEEL, K.metal).lathe([[0, 0.004], [0.042, 0.004], [0.047, 0], [0.047, 0.014]], 16); k.mat(c, K.metal).lathe([[0.045, 0.014], [0.045, 0.126]], 16); k.mat(PALE, K.metal).lathe([[0.0455, 0.05], [0.0455, 0.085]], 16); k.mat(STEEL, K.metal).lathe([[0.047, 0.126], [0.047, 0.14], [0.042, 0.136], [0, 0.134]], 16); }); },
  cup(k) { k.at(0, -0.055, 0, () => { k.mat([0.55, 0.52, 0.46], K.metal).lathe([[0, 0], [0.032, 0], [0.042, 0.11], [0.038, 0.11], [0.03, 0.012], [0, 0.012]], 16); k.mat([0.35, 0.1, 0.03], K.metal).lathe([[0.0365, 0.045], [0.0395, 0.075]], 16); }); },
  // Not to be looked at too closely. Only turns up where the setting allows it.
  limb(k) { k.mat([0.36, 0.32, 0.29], K.metal).rod([-0.28, 0, 0], [0.02, 0.02, 0], 0.052, 10, 0.045); k.rod([0.02, 0.02, 0], [0.27, -0.05, 0], 0.045, 10, 0.034); k.mat([0.3, 0.02, 0.015], K.metal).ball(-0.29, 0, 0, 0.054, 9); k.mat([0.32, 0.18, 0.12], K.leaf).at(0.32, -0.06, 0, () => lump(k, 0.055, 4, { sq: [1.4, 0.6, 1], rough: 0.12, n: 2 })); },
};

// ---- Boxes with something in them. The lid turns about `hinge`; both parts are drawn where they stand when shut.

export type BoxKind = 'crate' | 'chest' | 'locker' | 'toolbox' | 'cask';
export interface BoxShape { w: number; h: number; d: number; hinge: P3; axis: 'x' | 'y'; swing: number; body(k: Kit, rng: Rng): void; lid(k: Kit, rng: Rng, locked: boolean): void; /** Where what is inside comes from. */ mouth: P3 }
const lampAt = (k: Kit, locked: boolean, x: number, y: number, z: number) => k.glow(locked ? [1, 0.13, 0.03] : [0.2, 1, 0.45], 7).box(x, y, z, 0.05, 0.03, 0.014);
const shellOf = (k: Kit, w: number, h: number, d: number, t: number, c: Rgb, kind: number, inner: Rgb) => {
  k.mat(c, kind).box(0, 0, 0, w, t, d); for (const s of [-1, 1]) { k.box(s * (w - t) / 2, t, 0, t, h - t, d); k.box(0, t, s * (d - t) / 2, w - t * 2, h - t, t); }
  k.glow(inner, 2.6).box(0, h - 0.055, -d / 2 + t + 0.012, w - t * 3, 0.018, 0.016);
  k.mat([0.2, 0.17, 0.12], K.leaf).box(0, t, 0, w - t * 2, h * 0.3, d - t * 2);
};
export const BOX: Record<BoxKind, BoxShape> = {
  crate: {
    w: 1.15, h: 0.62, d: 0.72, hinge: [0, 0.62, -0.36], axis: 'x', swing: -1.85, mouth: [0, 0.6, 0],
    body(k, rng) {
      const c = rng.pick([[0.36, 0.33, 0.27], [0.14, 0.2, 0.21], [0.3, 0.17, 0.05], [0.19, 0.22, 0.13]] as Rgb[]);
      k.at(0, 0.06, 0, () => shellOf(k, 1.09, 0.56, 0.66, 0.035, c, K.metal, [1, 0.78, 0.45]));
      k.mat(mix(c, DARK, 0.65), K.metal); for (const x of [-0.5, 0.5]) for (const z of [-0.29, 0.29]) k.box(x, 0, z, 0.15, 0.6, 0.14, 0.02);
      for (const z of [-0.345, 0.345]) { k.box(0, 0.05, z, 0.88, 0.07, 0.03); for (const x of [-0.24, 0.24]) k.box(x, 0.12, z, 0.04, 0.42, 0.028); }
      for (const s of [-1, 1]) { k.mat(DARK, K.metal).rod([s * 0.585, 0.36, -0.12], [s * 0.585, 0.36, 0.12], 0.014, 7); for (const z of [-0.12, 0.12]) k.rod([s * 0.545, 0.36, z], [s * 0.585, 0.36, z], 0.014, 6); }
      k.mat(COLONY.trim, K.metal).box(0, 0.26, 0.332, 0.36, 0.1, 0.008);
    },
    lid(k, rng, locked) {
      const c = rng.pick([[0.36, 0.33, 0.27], [0.14, 0.2, 0.21], [0.3, 0.17, 0.05], [0.19, 0.22, 0.13]] as Rgb[]);
      k.mat(c, K.metal).box(0, 0.62, 0, 1.12, 0.09, 0.7, 0.025); k.mat(mix(c, DARK, 0.65), K.metal); for (const x of [-0.5, 0, 0.5]) k.box(x, 0.615, 0, 0.13, 0.115, 0.725, 0.018);
      k.mat(STEEL, K.metal); for (const x of [-0.3, 0.3]) k.box(x, 0.54, 0.362, 0.08, 0.15, 0.03, 0.008);
      k.mat(DARK, K.metal).box(0, 0.55, 0.366, 0.15, 0.12, 0.035, 0.008); lampAt(k, locked, 0, 0.605, 0.386);
    },
  },
  chest: {
    w: 1.05, h: 0.58, d: 0.66, hinge: [0, 0.5, -0.32], axis: 'x', swing: -1.75, mouth: [0, 0.5, 0],
    body(k) {
      const c: Rgb = [0.12, 0.15, 0.15], b: Rgb = [0.42, 0.29, 0.1];
      k.at(0, 0.05, 0, () => shellOf(k, 1, 0.45, 0.62, 0.05, c, K.leaf, [0.35, 0.9, 0.85]));
      k.mat(b, K.metal); for (const x of [-0.36, 0.36]) { k.box(x, 0.02, 0, 0.09, 0.03, 0.68); for (const z of [-0.325, 0.325]) k.box(x, 0.02, z, 0.09, 0.47, 0.025); }
      for (const x of [-0.49, 0.49]) for (const z of [-0.3, 0.3]) k.box(x, 0, z, 0.09, 0.5, 0.09, 0.02);
      k.box(0, 0.45, 0.32, 0.98, 0.05, 0.022); k.glow([0.2, 0.85, 0.8], 1.6); for (let i = 0; i < 7; i++) k.box(-0.24 + i * 0.08, 0.22 + 0.03 * ((i * 3) % 4), 0.314, 0.035, 0.012, 0.008);
    },
    lid(k, _r, locked) {
      const c: Rgb = [0.13, 0.165, 0.165], b: Rgb = [0.42, 0.29, 0.1];
      k.mat(c, K.leaf).at(0, 0.5, 0, () => k.lathe([[0, -0.5], [0.31, -0.5], [0.31, 0.5], [0, 0.5]], 14, { a0: Math.PI / 2, a1: Math.PI * 1.5 }), 0, 0, -Math.PI / 2);
      k.mat(b, K.metal); for (const x of [-0.36, 0.36]) k.at(x, 0.5, 0, () => k.lathe([[0.3, -0.045], [0.325, -0.045], [0.325, 0.045], [0.3, 0.045]], 14, { a0: Math.PI / 2, a1: Math.PI * 1.5 }), 0, 0, -Math.PI / 2);
      k.box(0, 0.5, 0.31, 0.2, 0.09, 0.04, 0.012); lampAt(k, locked, 0, 0.535, 0.334);
    },
  },
  locker: {
    w: 0.72, h: 1.9, d: 0.55, hinge: [-0.34, 0, 0.27], axis: 'y', swing: -1.9, mouth: [0, 1.1, 0.25],
    body(k) {
      const c: Rgb = [0.15, 0.19, 0.2], t = 0.035;
      k.mat(c, K.metal).box(0, 0.05, -0.27 + t / 2, 0.72, 1.85, t); for (const s of [-1, 1]) k.box(s * (0.36 - t / 2), 0.05, 0, t, 1.85, 0.52); for (const y of [0.05, 1.865]) k.box(0, y, 0, 0.65, t, 0.52);
      k.mat(DARK, K.metal).box(0, 0, 0, 0.66, 0.05, 0.46); k.mat(STEEL, K.metal); for (const y of [0.62, 1.15, 1.55]) k.box(0, y, -0.02, 0.64, 0.02, 0.44);
      k.glow([1, 0.85, 0.6], 4).box(0, 1.83, 0.1, 0.4, 0.02, 0.05);
      k.mat([0.3, 0.2, 0.08], K.leaf).box(-0.14, 0.64, -0.05, 0.22, 0.2, 0.2, 0.02); k.mat([0.07, 0.16, 0.2], K.metal).box(0.14, 1.17, -0.05, 0.2, 0.13, 0.22, 0.02);
    },
    lid(k, _r, locked) {
      k.mat([0.17, 0.215, 0.225], K.metal).box(0, 0.07, 0.275, 0.68, 1.81, 0.03, 0.01); k.mat(COLONY.trim, K.metal).box(0, 1.35, 0.291, 0.68, 0.06, 0.004);
      k.mat(DARK, K.metal); for (let i = 0; i < 5; i++) { k.box(0, 1.55 + i * 0.045, 0.291, 0.34, 0.016, 0.004); k.box(0, 0.22 + i * 0.045, 0.291, 0.34, 0.016, 0.004); }
      k.box(0.24, 0.86, 0.3, 0.07, 0.24, 0.03, 0.01); k.mat(STEEL, K.metal).rod([0.24, 0.9, 0.33], [0.24, 1.06, 0.33], 0.012, 7); lampAt(k, locked, 0.24, 1.14, 0.296);
    },
  },
  toolbox: {
    w: 0.56, h: 0.3, d: 0.28, hinge: [0, 0.2, -0.13], axis: 'x', swing: -1.7, mouth: [0, 0.2, 0],
    body(k) { shellOf(k, 0.54, 0.2, 0.26, 0.018, RED, K.metal, [1, 0.8, 0.5]); k.mat(STEEL, K.metal).rod([-0.18, 0.12, 0.03], [0.16, 0.14, -0.03], 0.012, 6); k.rod([-0.1, 0.12, -0.05], [0.2, 0.13, 0.05], 0.009, 6); },
    lid(k, _r, locked) { k.mat(up(RED, 0.9), K.metal).box(0, 0.2, 0, 0.56, 0.055, 0.28, 0.02); k.mat(DARK, K.metal); for (const x of [-0.12, 0.12]) k.box(x, 0.25, 0, 0.02, 0.06, 0.03); k.rod([-0.13, 0.31, 0], [0.13, 0.31, 0], 0.016, 8); k.mat(STEEL, K.metal); for (const x of [-0.17, 0.17]) k.box(x, 0.16, 0.14, 0.05, 0.08, 0.012); if (locked) lampAt(k, true, 0, 0.2, 0.142); },
  },
  cask: {
    w: 0.9, h: 0.78, d: 0.62, hinge: [0, 0.6, -0.28], axis: 'x', swing: -1.9, mouth: [0, 0.6, 0],
    body(k) { for (const s of [-1, 1]) k.mat(STEEL, K.metal).box(s * 0.36, 0, 0, 0.08, 0.1, 0.6); k.at(0, 0.08, 0, () => shellOf(k, 0.86, 0.52, 0.58, 0.06, [0.34, 0.36, 0.36], K.metal, [0.5, 0.8, 1])); k.mat(PALE, K.hazard).box(0, 0.14, 0.292, 0.84, 0.09, 0.006); k.mat(DARK, K.metal); for (const s of [-1, 1]) k.box(s * 0.435, 0.2, 0, 0.03, 0.26, 0.3, 0.01); },
    lid(k, _r, locked) { k.mat([0.36, 0.38, 0.38], K.metal).box(0, 0.6, 0, 0.88, 0.14, 0.6, 0.05); k.mat(DARK, K.metal).box(0, 0.73, 0, 0.5, 0.03, 0.3, 0.012); k.box(0, 0.56, 0.305, 0.22, 0.13, 0.03, 0.01); k.mat(STEEL, K.metal).at(0, 0.625, 0.325, () => torus(k, 0.05, 0.01, 16, 5), 0, 1.57); lampAt(k, locked, 0.08, 0.66, 0.318); },
  },
};

// ---- What came down

export function drawSatellite(k: Kit, rng: Rng) {
  const foil: Rgb = [0.5, 0.32, 0.08];
  // On its side, one wing under it and the other in the air.
  k.at(0, 0.62, 0, () => {
    k.mat(foil, K.metal, 4).box(0, -0.6, 0, 1.25, 1.2, 1.25, 0.05); for (let i = 0; i < 18; i++) { const s = rng.pick([-1, 1]); k.mat(i % 3 ? up(foil, rng.range(0.6, 1.2)) : DARK, K.metal, i).at(rng.range(-0.5, 0.5), rng.range(-0.5, 0.5), s * 0.63, () => k.box(0, -0.08, 0, rng.range(0.1, 0.35), rng.range(0.05, 0.25), 0.03), 0, rng.range(-0.1, 0.1)); }
    k.mat(PALE, K.metal).at(0, 0.68, 0.1, () => k.lathe([[0.06, -0.1], [0.08, 0.05], [0.4, 0.14], [0.78, 0.36], [0.8, 0.38], [0.76, 0.375], [0.4, 0.18], [0.06, 0.1]], 28), 0, 0.5, 0.3); k.mat(STEEL, K.metal).rod([0.1, 0.7, 0.2], [0.28, 1.2, 0.5], 0.018, 6); k.mat(DARK, K.metal).ball(0.28, 1.22, 0.5, 0.06, 9);
    const wing = (s: number, tilt: number, n: number) => k.at(s * 0.68, 0, 0, () => { k.mat(STEEL, K.metal).rod([0, 0, 0], [s * 0.4, 0, 0], 0.035, 7); for (let i = 0; i < n; i++) k.at(s * (0.42 + i * 1.02), i * i * 0.05, 0, () => { k.mat([0.02, 0.03, 0.09], K.solar, i).box(s * 0.48, -0.02, 0, 0.94, 0.03, 1.05); k.mat(STEEL, K.metal); for (const z of [-0.54, 0.54]) k.box(s * 0.48, -0.03, z, 0.98, 0.05, 0.03); }, rng.range(-0.08, 0.08), rng.range(-0.18, 0.18), s * rng.range(-0.06, 0.14) * i); }, 0, 0, tilt);
    wing(1, 0.52, 3); wing(-1, 0.5, 1);
    k.mat(DARK, K.metal).at(-0.2, -0.1, -0.66, () => k.lathe([[0.05, 0], [0.09, 0.08], [0.2, 0.3], [0.19, 0.3], [0.07, 0.08]], 16), 0, -Math.PI / 2);
    k.glow([1, 0.16, 0.04], 9).box(0.5, 0.6, 0.5, 0.05, 0.05, 0.05);
  }, 0.3, 0.16, -0.22);
  for (let i = 0; i < 6; i++) k.mat(i % 2 ? foil : DARK, K.metal, i).at(rng.range(-3, 3.4), 0.04, rng.range(-2.6, 2.2), () => k.box(0, 0, 0, rng.range(0.15, 0.5), 0.03, rng.range(0.1, 0.35)), rng.range(0, 6), rng.range(-0.2, 0.2), rng.range(-0.2, 0.2));
}
export function drawProbe(k: Kit) {
  k.at(0, 0, 0, () => {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); k.mat(STEEL, K.metal).rod([c * 0.32, 0.85, s * 0.32], [c * 0.95, 0.06, s * 0.95], 0.03, 7, 0.022); k.rod([c * 0.3, 0.5, s * 0.3], [c * 0.72, 0.36, s * 0.72], 0.018, 6); k.mat(DARK, K.metal).at(c * 0.95, 0, s * 0.95, () => k.lathe([[0, 0], [0.16, 0], [0.17, 0.03], [0.05, 0.07], [0, 0.07]], 14)); }
    k.mat([0.42, 0.4, 0.35], K.metal, 2).at(0, 0.95, 0, () => k.lathe([[0, -0.4], [0.2, -0.38], [0.36, -0.22], [0.42, 0], [0.36, 0.22], [0.2, 0.38], [0, 0.4]], 24, { crease: 1.2 }));
    k.mat(DARK, K.metal).at(0, 0.95, 0, () => torus(k, 0.425, 0.022, 28, 6)); k.mat(COLONY.trim, K.metal).at(0, 1.08, 0, () => k.lathe([[0.408, -0.03], [0.392, 0.03]], 24));
    k.mat(DARK, K.glass).at(0, 1.0, 0.36, () => k.lathe([[0.13, 0], [0.13, 0.06], [0.1, 0.09], [0, 0.1]], 16), 0, Math.PI / 2); k.glow([0.35, 0.8, 1], 5).at(0, 1.0, 0.452, () => k.lathe([[0.05, 0], [0, 0.012]], 12), 0, Math.PI / 2);
    k.mat(STEEL, K.metal).rod([0.12, 1.3, -0.05], [0.18, 2.2, -0.1], 0.012, 5, 0.005); k.rod([-0.14, 1.28, 0], [-0.3, 1.75, 0.1], 0.01, 5); k.mat(PALE, K.metal).at(-0.3, 1.75, 0.1, () => k.lathe([[0.02, 0], [0.17, 0.07], [0.16, 0.08], [0.02, 0.02]], 16), 0, 0.5, 0.5);
    k.mat([0.02, 0.03, 0.09], K.solar).at(0.38, 1.15, -0.2, () => k.box(0.3, 0, 0, 0.6, 0.025, 0.42), 0.6, 0, 0.35); k.at(-0.4, 1.1, -0.22, () => k.box(-0.3, 0, 0, 0.6, 0.025, 0.42), -0.6, 0, -0.3);
  }, 0, 0.1, 0.07);
}

// ---- Keeping them

const geos = new Map<string, THREE.BufferGeometry>();
/** A model, built the first time anybody asks and kept for good: there are not many, and they are small. */
export function thingGeo(name: string, draw: (k: Kit) => void): THREE.BufferGeometry {
  let g = geos.get(name);
  if (!g) { const k = new Kit(); k.fine = 2.5; draw(k); geos.set(name, (g = k.build())); g.computeBoundingSphere(); }
  return g;
}
export function itemGeo(id: string) {
  const g = thingGeo(`item:${id}`, (k) => drawItem(k, id));
  // Whatever has it in hand already sees it become what it is.
  if (!DRAW[id] && GOOD[id] && !drawings() && !late.has(id)) { late.add(id); whenDrawn(() => { const k = new Kit(); k.fine = 2.5; drawItem(k, id); g.dispose(); g.copy(k.build()); g.computeBoundingSphere(); }); }
  return g;
}
const late = new Set<string>();
/** `n` picks one of a few versions. */
export const propGeo = (kind: string, n = 0) => thingGeo(`prop:${kind}:${n % 4}`, (k) => PROPS[kind]!(k, new Rng(hash32(n % 4, kind.length, 0x9e1))));

/** Paint and dirt: a crate that mirrors the sky looks like it belongs to somebody important. */
function dull(m: THREE.MeshStandardMaterial) {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('metalnessFactor = gMetal;', 'gMetal *= 0.35; metalnessFactor = gMetal;'); };
  m.customProgramCacheKey = () => 'lit-hull-open-dull';
  return m;
}
export interface ThingMat { mat: THREE.MeshStandardMaterial; u: HullUniforms }
const mats = new WeakMap<LitUniforms, ThingMat>();
/** What all of them are drawn with, one for each world's own light: `body.lit` out of doors, `world.self` under a roof. */
export function thingMat(world: World, lit: LitUniforms): ThingMat {
  let m = mats.get(lit);
  if (!m) { const u = hullUniforms(world.tex.detail, COLONY, null); u.uShadowOn!.value = 0; mats.set(lit, (m = { u, mat: dull(hullMaterial(lit, u, 'open')) })); }
  return m;
}
const tinted = new WeakMap<LitUniforms, Map<string, THREE.MeshStandardMaterial>>();
/** The same in the colours of the place: loose stones match the ground they came from. */
export function tintMat(world: World, lit: LitUniforms, c: Rgb): THREE.MeshStandardMaterial {
  const key = c.map((x) => x.toFixed(2)).join();
  let all = tinted.get(lit);
  if (!all) tinted.set(lit, (all = new Map()));
  let m = all.get(key);
  if (!m) {
    m = hullMaterial(lit, thingMat(world, lit).u, 'open');
    m.color.setRGB(...c);
    const was = m.onBeforeCompile;
    // The hull paints over whatever colour it is given, so give it again afterwards.
    m.onBeforeCompile = (s, r) => { was.call(m!, s, r); s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb = base;', 'diffuseColor.rgb = base * 2.0 * diffuse;'); };
    m.customProgramCacheKey = () => 'lit-hull-open-tint';
    all.set(key, m);
  }
  return m;
}
