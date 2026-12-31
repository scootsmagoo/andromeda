import * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import { Puffs } from '../../../render/strange/house-air';
import { LOOKS } from '../../../render/strange/house-hall';
import { dress, houseMat, patterns, shine } from '../../../render/strange/house-kit';
import { BIG, C, HIGH, PORCH, sixth, SMOKES } from '../../../render/strange/house-out';
import { Floating } from '../../../render/stationkit';
import type { Outside, Strange, StrangeCtx } from '../kit';
import { UP } from './ground';
import { House, TURN } from './realm';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, 0.62, 0.2)), p0 = V(), p1 = V();
const box = (p: V3, x: number, y: number, z: number, w: number, h: number, l: number) => { const a = Math.abs(p.x - x) - w / 2, b = Math.abs(p.y - y - h / 2) - h / 2, c = Math.abs(p.z - z) - l / 2; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(0, Math.max(a, b, c)); };

/** A great house, built outwards from the middle in every direction there is. All six front doors are open. */
class Mansion implements Outside {
  private group: Floating; private fx: Floating; private bin: { dispose(): void }[] = []; private jobs: Generator<void, void>; ready = false; readonly enter = 'Go in at the front door';
  readonly door: { pos: V3; reach: number }; private puffs: Puffs; private doors: V3[]; private inv = TILT.clone().invert(); private tile = { value: null as THREE.Texture | null };
  constructor(private c: StrangeCtx, private at: V3) {
    this.group = new Floating(c.world, at); this.fx = new Floating(c.world, at); this.group.quaternion.copy(TILT); this.fx.quaternion.copy(TILT); c.world.scene.add(this.group); c.world.fx.add(this.fx);
    this.puffs = new Puffs(c.world, 264); this.bin.push(this.puffs); this.fx.add(this.puffs.mesh); this.doors = TURN.map((m) => V(PORCH[0], PORCH[1], PORCH[2] + 14).applyMatrix4(m).multiplyScalar(BIG).applyQuaternion(TILT).add(at)); this.door = { pos: this.doors[0]!.clone(), reach: 900 }; this.jobs = this.make();
  }
  private *make(): Generator<void, void> {
    const w = this.c.world, t = yield* patterns(); this.bin.push(t); this.tile.value = t; const g = yield* sixth(); this.bin.push(g);
    TURN.forEach((m, k) => { const s = shine(); dress(s, LOOKS[k]!); s.uBaked.value = 0; s.uFill.value.setRGB(0.27, 0.25, 0.35); const mat = houseMat(w.lit, this.tile, s, 'real'), q = new THREE.Mesh(g, mat); this.bin.push(mat); q.matrixAutoUpdate = false; q.matrix.copy(m).scale(V(BIG, BIG, BIG)); q.castShadow = q.receiveShadow = false; this.group.add(q); }); this.ready = true;
  }
  update(_dt: number, c: StrangeCtx) {
    const until = performance.now() + (this.ready ? 0 : 16); while (!this.ready && performance.now() < until) this.jobs.next(); const near = this.doors.reduce((a, b) => (b.distanceTo(c.craft.pos) < a.distanceTo(c.craft.pos) ? b : a)); this.door.pos.copy(near); if (!this.ready) return;
    // Smoke goes up, which is to say in every direction.
    const P = this.puffs, t = c.time; P.clear(); for (let k = 0; k < 6; k++) SMOKES.forEach(([x, y, z], j) => { for (let i = 0; i < 11; i++) { const a = (t * 0.035 + i / 11 + j * 0.27 + k * 0.13) % 1, s = 2 + a * 17, q = p0.set(x + Math.sin(a * 5 + j + k) * 5 * a + a * a * 14, y + a * 62, z + Math.cos(a * 4 + j * 2) * 5 * a).applyMatrix4(TURN[k]!).multiplyScalar(BIG); P.add(q.x, q.y, q.z, s * BIG, [0.42, 0.36, 0.4], 0.26 * smoothstep(0, 0.08, a) * (1 - a) ** 1.4); } }); P.done();
  }
  gap(p: V3) {
    const q = p1.copy(p).sub(this.at).applyQuaternion(this.inv).divideScalar(BIG); if (q.length() > 260) return (q.length() - 190) * BIG; let d = box(q, 0, -C, 0, 2 * C, 2 * C, 2 * C);
    TURN.forEach((_, k) => { if (q.dot(UP[k]!) < 20) return; const o = p0.copy(q).applyMatrix4(INV[k]!); d = Math.min(d, box(o, 0, C, 0, 90, 38, 52), box(o, 0, C + 38, 0, 58, 16, 46), box(o, 0, C, 0, 20, 122, 20)); if (o.x > 0 && o.y > 0) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(o.z) - 3), Math.hypot(o.x, o.y) - HIGH) - 2.5); }); return d * BIG;
  }
  dispose() { this.c.world.scene.remove(this.group); this.c.world.fx.remove(this.fx); for (const b of this.bin) b.dispose(); }
}
const INV = TURN.map((m) => m.clone().invert());
const place: Strange = { outside: (c, at) => new Mansion(c, at), realm: (c) => new House(c) };
export default place;
