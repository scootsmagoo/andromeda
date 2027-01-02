import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { spend } from '../../core/spare';
import { Floating, K, Kit, hullMaterial, hullUniforms, livery, oval, type Prof, type Ring } from '../stationkit';
import type { World } from '../world';

type V3 = THREE.Vector3; type Rgb = [number, number, number];
/** The scrap trade: enamel green gone chalky, warning yellow, bare steel, and other people's gold. */
const GREEN: Rgb = [0.09, 0.2, 0.15], CREAM: Rgb = [0.5, 0.46, 0.34], YELLOW: Rgb = [0.62, 0.4, 0.05], IRON: Rgb = [0.12, 0.12, 0.13], STEEL: Rgb = [0.32, 0.31, 0.3], SOOT: Rgb = [0.04, 0.04, 0.045], GOLD: Rgb = [1, 0.6, 0.16], VIOLET: Rgb = [0.5, 0.28, 1], LAMP: Rgb = [1, 0.8, 0.5];
const box = (k: Kit, x: number, y: number, z: number, sx: number, sy: number, sz: number, b = 0) => k.box(x, y - sy / 2, z, sx, sy, sz, b);
const lying = (k: Kit, z: number, fn: () => void) => k.at(0, 0, z, fn, 0, -Math.PI / 2);
/** A funnel with teeth in it: `R` across the lip. Opens towards -Z. */
const funnel = (k: Kit, z: number, R: number, deep: number) => {
  lying(k, z, () => { k.mat(YELLOW, K.hull, 0.3).lathe([[R * 0.42, -deep], [R * 0.6, -deep * 0.62], [R * 0.98, -R * 0.06], [R * 1.06, 0], [R * 1.02, R * 0.07], [R * 0.9, R * 0.02], [R * 0.52, -deep * 0.62], [R * 0.34, -deep]] as Prof[], 36); });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(i % 2 ? SOOT : YELLOW, K.hull, 0.6); k.bar([c * R * 1.03, s * R * 1.03, z - R * 0.08], [c * R * 0.62, s * R * 0.62, z + deep * 0.6], R * 0.1, R * 0.07); if (i % 3 === 0) { k.glow(VIOLET, 7); k.ball(c * R * 1.02, s * R * 1.02, z - R * 0.12, R * 0.045, 8); } }
  k.glow(GOLD, 5); lying(k, z + deep * 0.96, () => k.lathe([[0, 0], [R * 0.36, 0]] as Prof[], 20)); for (const r of [0.8, 0.62]) lying(k, z + deep * (1 - r) * 0.95, () => { k.glow(VIOLET, 4).lathe([[R * r * 0.93, 0], [R * r * 0.93, R * 0.03]] as Prof[], 36); });
};
/** The harvester: a mouth, a hopper with a window in it, and an engine that has been mended with another engine. 270 metres. */
export const harvesterKit = () => {
  const k = new Kit(), r = new Rng(17); k.fine = 0.8; funnel(k, -96, 74, 84);
  k.loft([oval(-20, 34, 32, 0, 4, 18), oval(10, 46, 42, 0, 5, 18), oval(66, 46, 42, 0, 5, 18), oval(104, 32, 30, 2, 4, 18), oval(120, 20, 20, 3, 4, 18)] as Ring[], { paint: (_i, j) => { k.mat(j % 6 < 3 ? GREEN : CREAM, K.hull, 0.3); } });
  for (const s of [-1, 1]) { k.glow(GOLD, 2.6); for (let i = 0; i < 4; i++) k.ball(s * 44, 8, 18 + i * 15, 6.5, 10); k.mat(IRON); for (let i = 0; i < 5; i++) k.bar([s * 47, -8, 10 + i * 15], [s * 47, 24, 10 + i * 15], 3); k.mat(GREEN, K.hull, 0.5).rod([s * 58, -14, 30], [s * 58, -14, 112], 15, 14, 13, true); k.glow([1, 0.5, 0.2], 9, K.engine).rod([s * 58, -14, 112], [s * 58, -14, 114], 11, 14, 10, true); k.mat(IRON).bar([s * 40, -8, 60], [s * 58, -14, 60], 12, 9); k.mat(STEEL).truss([s * 40, 20, -10], [s * 112, 54, -92], 10, 1.7); k.mat(YELLOW, K.hull, 0.7); box(k, s * 114, 56, -96, 13, 22, 13, 2); k.glow(VIOLET, 9); k.ball(s * 114, 56, -106, 6, 10); }
  k.mat(CREAM, K.windows, 0.3); box(k, 0, 56, 74, 34, 24, 30, 2); k.mat(SOOT, K.glass); box(k, 0, 61, 58, 30, 9, 2, 0.5); k.mat(IRON).rod([10, 66, 84], [10, 98, 88], 3.4, 10, 3); k.glow([1, 0.2, 0.1], 12); k.ball(-9, 72, 80, 2.4, 8);
  for (let i = 0; i < 30; i++) { k.mat(r.next() < 0.5 ? IRON : r.next() < 0.5 ? STEEL : CREAM, K.metal, 0.4); const a = r.range(0.3, 2.84); box(k, Math.cos(a) * 45, Math.sin(a) * 41, r.range(12, 92), r.range(4, 13), r.range(3, 9), r.range(4, 14), 0.5); } return k;
};
/** What it all belongs to: a tube a mile long with a mouth one could fly a dragon into, and four magnets round the lip. */
export const MAGNETS = [[-560, 330, -620], [560, 330, -620], [-560, -330, -620], [560, -330, -620]] as const;
export const bossKit = (half: 0 | 1) => {
  const k = new Kit(), r = new Rng(71 + half); k.fine = 0.5; const R = 400, tube = (z0: number, z1: number) => { for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU, c = Math.cos(a), s = Math.sin(a), n = Math.round((z1 - z0) / 190); for (let j = 0; j < n; j++) { const z = z0 + ((j + 0.5) / n) * (z1 - z0), far = 330 + (r.next() < 0.3 ? 26 : 0); k.mat(r.next() < 0.5 ? GREEN : r.next() < 0.5 ? CREAM : IRON, r.next() < 0.4 ? K.windows : K.hull, 0.2 + r.next() * 0.5); k.at(c * far, s * far, z, () => box(k, 0, 0, 0, 46 + r.next() * 30, 90, (z1 - z0) / n - 8, 5), 0, 0, a); } } };
  if (half === 0) {
    lying(k, -760, () => k.mat(YELLOW, K.hull, 0.3).lathe([[R * 0.8, -240], [R * 1.05, -40], [R * 1.16, 0], [R * 1.12, 44], [R * 0.98, 20], [R * 0.74, -240]] as Prof[], 48)); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(i % 2 ? SOOT : YELLOW, K.hull, 0.6); k.bar([c * R * 1.1, s * R * 1.1, -812], [c * R * 0.86, s * R * 0.86, -640], 54, 22); if (i % 2) { k.glow(VIOLET, 8); k.ball(c * R * 1.13, s * R * 1.13, -812, 13, 8); } }
    tube(-560, 0); for (const [x, y, z] of MAGNETS) { const l = Math.hypot(x, y); k.mat(STEEL).truss([(x / l) * 330, (y / l) * 330, z + 160], [x * 0.93, y * 0.93, z + 20], 52, 8); k.mat(IRON).bar([(x / l) * 330, (y / l) * 330, z], [x * 0.9, y * 0.9, z], 40, 24); }
  } else {
    tube(0, 760); k.mat(CREAM, K.windows, 0.4); box(k, 0, 430, 420, 260, 150, 320, 8); box(k, 0, 540, 460, 180, 90, 190, 6); k.mat(SOOT, K.glass); box(k, 0, 560, 362, 170, 34, 6, 2); k.mat(IRON).rod([60, 580, 500], [60, 760, 520], 9, 10, 6); k.glow([1, 0.2, 0.1], 16); k.ball(60, 764, 520, 11, 8);
    // Bins of it, heaped.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { k.mat(YELLOW, K.hull, 0.5); box(k, s * 440, 10, 90 + i * 130, 150, 130, 112, 6); k.glow(GOLD, 2.4); for (let j = 0; j < 5; j++) k.ball(s * (400 + r.range(0, 84)), 78 + r.range(0, 10), 56 + i * 130 + r.range(0, 70), 24, 8); }
    for (const [x, y] of [[-250, -250], [250, -250], [-250, 250], [250, 250]] as const) { k.mat(IRON).rod([x, y, 700], [x, y, 860], 96, 22, 84); k.glow([1, 0.45, 0.16], 9, K.engine).rod([x, y, 846], [x, y, 852], 74, 18, 70, true); }
  }
  for (let i = 0; i < 40; i++) { const a = r.range(0, TAU), z = half ? r.range(20, 740) : r.range(-540, -20); k.mat(r.next() < 0.5 ? STEEL : IRON); k.at(Math.cos(a) * 382, Math.sin(a) * 382, z, () => box(k, 0, 0, 0, r.range(10, 46), r.range(16, 60), r.range(16, 90), 2), 0, 0, a); if (i % 3 === 0) { k.glow(LAMP, 8); k.ball(Math.cos(a) * 404, Math.sin(a) * 404, z, 5, 6); } } return k;
};
const magnetKit = () => { const k = new Kit(); k.mat(IRON).rod([0, 0, 46], [0, 0, 70], 92, 24, 78, true); for (let i = 0; i < 4; i++) { k.mat([0.5, 0.2, 0.07]).rod([0, 0, -52 + i * 25], [0, 0, -34 + i * 25], 84, 24, 84, true); k.mat(SOOT).rod([0, 0, -34 + i * 25], [0, 0, -27 + i * 25], 70, 18, 70); } k.glow(VIOLET, 6).rod([0, 0, -62], [0, 0, -56], 58, 20, 66, true); k.mat(YELLOW); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.bar([Math.cos(a) * 88, Math.sin(a) * 88, -56], [Math.cos(a) * 88, Math.sin(a) * 88, 56], 9); } return k; };

/** Their ships, drawn: one coat of paint for all of it, built a little at a time before it is wanted. */
export class Breakers {
  private geo = new Map<string, THREE.BufferGeometry>(); private mat: THREE.Material; private u; private todo: (readonly [string, () => Kit])[] = [['harvester', harvesterKit], ['magnet', magnetKit], ['bow', () => bossKit(0)], ['stern', () => bossKit(1)]];
  constructor(private world: World) { this.u = hullUniforms(world.tex.detail, { ...livery(null), light: LAMP, trim: YELLOW, patch: 0.8 }, null); this.mat = hullMaterial(world.lit, this.u, 'station'); }
  work() { if (!this.todo.length) return true; return spend(3, () => { const q = this.todo.shift(); if (q) this.geo.set(q[0], q[1]().build()); return !this.todo.length; }); }
  tick(t: number) { this.u.uTime!.value = t; }
  put(what: string, at: V3): Floating { const f = new Floating(this.world, at), m = this.mesh(what); f.add(m); this.world.scene.add(f); return f; }
  mesh(what: string) { const m = new THREE.Mesh(this.geo.get(what)!, this.mat); m.frustumCulled = false; return m; }
  dispose() { for (const g of this.geo.values()) g.dispose(); this.geo.clear(); this.mat.dispose(); }
}
