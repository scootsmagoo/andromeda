import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { spend } from '../../../core/spare';
import { Road, place, stand } from '../../../render/wilds/prix-track';
import { Scenery } from '../../../render/wilds/prix-set';
import { Show } from '../../../render/wilds/prix-crowd';
import { Floating, K, Kit, hullUniforms, livery } from '../../../render/stationkit';
import { prixSkin } from '../../../render/wilds/prix-cars';
import type { World } from '../../../render/world';
import { LOOK, THEMES, Track, type Theme } from './plan';
import { lapped, type Trim } from './sim';

type V3 = THREE.Vector3;
/** One circuit, with everything that stands on it. */
export class Stage {
  readonly solid: Floating; readonly glow: Floating; readonly near = new THREE.Group(); track!: Track; road!: Road; set!: Scenery; show: Show | null = null; done = false; /** What somebody very good does it in. */ par = 0;
  private work: Generator<void>; private cup: { m: THREE.InstancedMesh; g: THREE.BufferGeometry; mat: THREE.Material; u: { value: number } } | null = null;
  constructor(private world: World, at: V3, readonly key: Theme | 'final', readonly theme: Theme, readonly seed: number, private trim: Trim) { this.solid = new Floating(world, at); this.glow = new Floating(world, at); this.solid.visible = this.glow.visible = this.near.visible = false; world.scene.add(this.solid); world.fx.add(this.glow, this.near); this.work = this.build(); }
  private *build(): Generator<void> {
    this.track = new Track(this.key, this.theme, this.seed); yield; this.road = new Road(this.world, this.track); this.solid.add(this.road.solid); this.glow.add(this.road.glow); while (!this.road.grow(3)) yield;
    this.set = new Scenery(this.world, this.track); this.solid.add(this.set.solid); this.glow.add(this.set.glow); while (!this.set.grow(3)) yield; this.par = yield* lapped(this.track, this.trim); yield;
    const up = (s: number, x: number) => { const m = stand(this.track, s, x, 60, new THREE.Matrix4()).elements; return { p: new THREE.Vector3(m[12], m[13], m[14]), up: new THREE.Vector3(m[4], m[5], m[6]) }; }, L = LOOK[this.theme], M = LOOK[THEMES[this.track.look[this.track.i(this.set.middle)]!]!], T: { p: V3; up: V3; c: Rgb }[] = [];
    for (const [s, x, c] of [[60, -300, L.a], [-900, 320, L.b], [500, 330, L.a], [this.set.middle, -330, M.a], [this.set.middle, 330, M.b], [-500, -330, L.b], [300, -330, L.a]] as const) T.push({ ...up(s, x), c }); this.show = new Show(this.world, T); this.glow.add(this.show.glow); this.near.add(this.show.near); yield; this.show.fill(this.set.seats, [L.a, L.b]);
  }
  grow(ms: number) { if (!this.done && spend(ms, () => !!this.work.next().done)) this.done = true; return this.done; }
  see(on: boolean) { this.solid.visible = this.glow.visible = this.near.visible = on; }
  /** The cup itself goes up on the tower once it has been won off her. */
  crown(on: boolean) {
    if (!on || this.cup || !this.done) return; const u = hullUniforms(this.world.tex.detail, livery(null), null), mat = prixSkin(this.world.lit, u), k = new Kit(), G: Rgb = [0.75, 0.48, 0.1]; const S: Rgb = [0.62, 0.6, 0.56], D: Rgb = [0.16, 0.055, 0.03], W: Rgb = [0.3, 0.14, 0.05];
    // A plinth with the winners on it, a knotted stem, a bowl with petals round the foot of it, a silver band, a rolled lip and a lid with a ship on top.
    k.mat(W, K.hull, 1).lathe([[46, -34], [48, -30], [48, -8], [42, -4], [40, 0]], 48); k.mat(S, K.metal, 2).lathe([[48.6, -25], [48.6, -13]], 48); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28319; k.at(Math.cos(a) * 48.8, -19, Math.sin(a) * 48.8, () => k.mat(G, K.metal, i).box(0, 0, 0, 3, 8, 13, 1), -a); }
    k.mat(G, K.metal, 2).lathe([[38, 0], [40, 4], [34, 9], [22, 13], [12, 22], [8, 32], [8, 38], [15, 42], [17, 46], [15, 50], [8, 54], [8, 58], [18, 64]], 48); k.mat(S, K.metal, 3).lathe([[16.6, 44], [18, 46], [16.6, 48]], 48);
    k.mat(G, K.metal, 4).lathe([[18, 64], [34, 72], [47, 86], [55, 104], [58, 124], [57, 142], [60, 150], [63, 154], [61, 158], [56, 157], [53, 150]], 64); k.mat(S, K.metal, 5).lathe([[57.5, 112], [59.6, 114], [60, 130], [58.6, 132]], 64);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28319, c = Math.cos(a), z = Math.sin(a); for (const [r0, y0, r1, y1, w] of [[20, 65, 36, 73, 2.6], [36, 73, 48.5, 87, 3.4], [48.5, 87, 55.5, 104, 2.4]] as const) k.rod([c * r0, y0, z * r0], [c * r1, y1, z * r1], w, 6); k.mat(i % 2 ? D : G, K.metal, i).rod([c * 59.4, 122, z * 59.4], [c * 62, 122, z * 62], 3.2, 8); k.mat(G, K.metal, 4); }
    k.mat(G, K.metal, 6).lathe([[54, 158], [50, 166], [36, 174], [18, 179], [7, 181], [5, 188], [9, 192], [5, 196], [0, 197]], 48); k.mat(S, K.metal, 7).at(0, 205, 0, () => { k.rod([0, 0, 17], [0, 2, -19], 4, 8); k.quad([-22, 0, 14], [22, 0, 14], [0, 2, -12], [0, 2, -12]); k.quad([22, 0, 14], [-22, 0, 14], [0, 2, -12], [0, 2, -12]); k.rod([0, -9, 2], [0, 0, 2], 1.6, 6); });
    // Handles that curl.
    k.mat(G, K.metal, 2); for (const s of [1, -1]) { let was: [number, number, number] | null = null; for (let i = 0; i <= 26; i++) { const u = i / 26, a = -1.9 + u * 4.5, r = 30 - 15 * u * u, p: [number, number, number] = [s * (58 + Math.cos(a) * r + 6 * u), 112 + Math.sin(a) * (r + 10), 0]; if (was) k.rod(was, p, 5.2 - 2 * u, 8); was = p; } } void D;
    k.bake((_x, y, _z, _a, ny, nz, o) => { const e = 0.5 + 0.4 * Math.max(0, ny) + 0.3 * Math.max(0, nz) + y * 0.002; o[0] = e; o[1] = e * 0.8; o[2] = e * 0.4; }); const g = k.build(); g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0]), 4)); const m = new THREE.InstancedMesh(g, mat, 1); m.frustumCulled = false; this.solid.add(m); this.cup = { m, g, mat, u: { value: 0 } };
  }
  update(time: number) { if (this.cup) { const m = stand(this.track, 60, -(this.track.w[0]! + 74), 560, M4).multiply(M5.makeRotationY(time * 0.5)); this.cup.m.setMatrixAt(0, m); this.cup.m.instanceMatrix.needsUpdate = true; } }
  spot(s: number, x: number, y: number, out: V3) { return place(this.track, s, x, y, out); }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); this.near.removeFromParent(); this.road?.dispose(); this.set?.dispose(); this.show?.dispose(); if (this.cup) { this.cup.m.dispose(); this.cup.g.dispose(); this.cup.mat.dispose(); } }
}
const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4();
