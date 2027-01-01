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
    for (const [s, x, c] of [[60, -300, L.a], [-900, 320, L.b], [500, 330, L.a], [this.set.middle, -330, M.a], [this.set.middle, 330, M.b], [-500, -330, L.b], [300, -330, L.a]] as const) T.push({ ...up(s, x), c }); this.show = new Show(this.world, T); this.glow.add(this.show.glow); this.near.add(this.show.near); yield; this.show.fill(this.set.seats);
  }
  grow(ms: number) { if (!this.done && spend(ms, () => !!this.work.next().done)) this.done = true; return this.done; }
  see(on: boolean) { this.solid.visible = this.glow.visible = this.near.visible = on; }
  /** The cup itself goes up on the tower once it has been won off her. */
  crown(on: boolean) {
    if (!on || this.cup || !this.done) return; const u = hullUniforms(this.world.tex.detail, livery(null), null), mat = prixSkin(this.world.lit, u), k = new Kit(), G: Rgb = [0.75, 0.48, 0.1]; k.mat(G, K.metal, 2).lathe([[34, 0], [36, 6], [20, 14], [8, 30], [7, 52], [16, 62], [44, 86], [58, 124], [60, 150], [56, 150], [40, 96], [0, 74]], 40); for (const s of [1, -1]) for (let i = 0; i < 12; i++) { const a = -1.2 + i * 0.22, b = a + 0.23; k.rod([s * (56 + Math.cos(a) * 26), 112 + Math.sin(a) * 26, 0], [s * (56 + Math.cos(b) * 26), 112 + Math.sin(b) * 26, 0], 4.5, 8); } k.glow([1, 0.75, 0.3], 5).lathe([[61, 136], [61, 140]], 40);
    k.bake((_x, y, _z, _a, ny, nz, o) => { const e = 0.5 + 0.4 * Math.max(0, ny) + 0.3 * Math.max(0, nz) + y * 0.002; o[0] = e; o[1] = e * 0.8; o[2] = e * 0.4; }); const g = k.build(); g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0]), 4)); const m = new THREE.InstancedMesh(g, mat, 1); m.frustumCulled = false; this.solid.add(m); this.cup = { m, g, mat, u: { value: 0 } };
  }
  update(time: number) { if (this.cup) { const m = stand(this.track, 60, -(this.track.w[0]! + 74), 560, M4).multiply(M5.makeRotationY(time * 0.5)); this.cup.m.setMatrixAt(0, m); this.cup.m.instanceMatrix.needsUpdate = true; } }
  spot(s: number, x: number, y: number, out: V3) { return place(this.track, s, x, y, out); }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); this.near.removeFromParent(); this.road?.dispose(); this.set?.dispose(); this.show?.dispose(); if (this.cup) { this.cup.m.dispose(); this.cup.g.dispose(); this.cup.mat.dispose(); } }
}
const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4();
