import * as THREE from 'three';
import { TAU } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import { makeAir, officeMat, sees, type Works } from '../../../render/strange/office-kit';
import type { Outside, StrangeCtx } from '../kit';
import { Ground as Solids } from '../office/ground';
import { Stage } from '../office/stage';
import { BEAMS, beams, COHORTS, fallenHead, GILT, ground, INK, RED, STONE, TIERS } from './build';
import { STATUE, SOUTH, TALL, WALL } from './plan';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Bigger from out here than from in there: he had it measured until it was. */
const K = 5;
/** A piece of ground with nothing under it but a point, and lights going up from the edge for ever. */
export class Ground implements Outside {
  readonly enter = 'Land and go in at the gate'; readonly door: { pos: V3; reach: number }; private root: Floating; private fx: Floating; private bin: { dispose(): void }[] = []; private air = makeAir(); private job: Generator<void> | null; private quat = new THREE.Quaternion(); private k = { value: 1.5 }; private v = V();
  constructor(private c: StrangeCtx, private at: V3) {
    sees(c.world.pipe.depthUniforms); const W = c.world, body = W.planets.reduce((a, b) => (a.pos.distanceTo(at) < b.pos.distanceTo(at) ? a : b)), up = V(0, 1, 0), z = body.pos.clone().sub(at).negate().setY(0).normalize(); this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, z), up, z));
    this.root = new Floating(W, at); this.fx = new Floating(W, at); for (const g of [this.root, this.fx]) { g.quaternion.copy(this.quat); g.scale.setScalar(K); } W.scene.add(this.root); W.fx.add(this.fx); this.air.uThick.value = 0; this.door = { pos: V(0, 30, SOUTH + 60).multiplyScalar(K).applyQuaternion(this.quat).add(at), reach: 1400 }; this.job = this.build();
  }
  get ready() { return !this.job; }
  private keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  private *build(): Generator<void> {
    const over = ['laughed', 'beaten', 'killed'].some((w) => this.c.has(w)), s = new Stage(new Solids()), W = this.c.world; yield* ground(s, over);
    if (!over) { s.ink('brass', [0.02, 0.021, 0.026]); for (const c of COHORTS) for (let i = 0; i < 14; i++) s.box(c.x, 0, c.z + (i - 6.5) * 1.7, 20, 1.85, 0.55, 9); s.ink('cloth', RED); for (const q of [-1, 1]) for (let i = 0; i < TIERS.n; i++) s.box(q * (TIERS.x + (i + 0.5) * TIERS.back), (i + 1) * TIERS.up, (TIERS.z0 + TIERS.z1) / 2, 0.6, 1.5, TIERS.z1 - TIERS.z0 - 3, 9); s.at(STATUE.x, STATUE.y, STATUE.z, () => {}); yield; s.at(STATUE.x, STATUE.y + 1.9 * (TALL / 2.5), STATUE.z, () => fallenHead(s, TALL / 2.5)); }
    under(s); yield; const m = new THREE.Mesh(this.keep(s.make(s.lamps)), this.keep(officeMat(W.lit, W.tex.detail, this.air, { key: 'po' }))); m.frustumCulled = false; this.root.add(m); yield;
    if (!over) { const b = beams(BEAMS.map((q) => ({ ...q, w: 2.4 })), 700, this.k, { value: 0 }, this.air.uT); this.keep(b.geometry); this.keep(b.material as THREE.Material); this.fx.add(b); }
  }
  update(_dt: number, c: StrangeCtx) { this.air.uT.value = c.time % 3600; if (this.job) { const t = performance.now(); while (this.job && performance.now() - t < 6) if (this.job.next().done) this.job = null; } }
  gap(p: V3) { const q = this.v.copy(p).sub(this.at).applyQuaternion(this.quat.clone().invert()).divideScalar(K), box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => { const dx = Math.max(x0 - q.x, q.x - x1), dy = Math.max(y0 - q.y, q.y - y1), dz = Math.max(z0 - q.z, q.z - z1), m = Math.max(dx, dy, dz); return m <= 0 ? m : Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)); }; return K * Math.min(box(-126, 126, -70, 6, -190, 160), box(-80, 80, 0, 70, WALL.z - 3, WALL.z + 4), box(-24, 24, 0, STATUE.y + TALL * 0.86, STATUE.z - 16, STATUE.z + 16)); }
  dispose() { this.job = null; const W = this.c.world; W.scene.remove(this.root); W.fx.remove(this.fx); for (const b of this.bin) b.dispose(); }
}
/** What holds it up, which is nothing, in steps. */
function under(s: Works) {
  let y = 0; const zm = (SOUTH + WALL.z) / 2 - 18, l = SOUTH - WALL.z + 72; for (let i = 0; i < 6; i++) { const k = 1 - i * 0.16, h = i ? 9 : 5; y -= h; s.ink('plaster', i % 2 ? INK : STONE).box(0, y, zm, 250 * k, h, l * k, 14); s.ink('lamp', [0.5, 0.05, 0.03]); for (const q of [-1, 1]) { s.box(q * 125 * k, y + h * 0.5, zm, 0.8, 0.7, l * k * 0.96, 30); s.box(0, y + h * 0.5, zm + q * l * k * 0.5, 250 * k * 0.96, 0.7, 0.8, 30); } }
  s.ink('brass', GILT).at(0, y - 46, zm, () => s.lathe([[0.01, 0], [14, 40], [20, 46]], 8)); s.ink('lamp', [2, 0.3, 0.15]).ball(0, y - 46, zm, 1.6, 10);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; s.ink('plaster', STONE).box(Math.cos(a) * 128, -20, zm + Math.sin(a) * 178, 7, 34, 7, 8); }
}
