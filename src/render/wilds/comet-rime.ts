import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { crystal, heartU, iceMaterial, lump } from './comet-head';
import { Ribbons, Spark, Sparks } from './whales-road';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const MOST = 420, SHELLS = 24, BITS = 120;
/** It spreads as it gets older: metres to the side after so many seconds. */
export const spread = (age: number) => 300 * smoothstep(0, 4, age);
interface Bit { p: V3; v: V3; q: THREE.Quaternion; w: V3; s: number; t: number }
/** A tail of ice behind a ship, and ice round whoever flew into it. System space, metres. */
export class Rime {
  readonly sparks: Sparks; private ribbons: Ribbons; private at: V3[] = []; private born: number[] = []; private rnd: number[] = []; private top = 0; private now = 0; private root: Floating; private ref = V(); private spikes: THREE.InstancedMesh; private shells: THREE.InstancedMesh; private bits: THREE.InstancedMesh; private bin: { dispose(): void }[] = []; private u = heartU(); private n = 0; private chips: Bit[] = []; private m = new THREE.Matrix4(); private p = V(); private s = V(); private q = new THREE.Quaternion(); private d = V(); private dt = 0;
  constructor(world: World, readonly stay: number) {
    this.sparks = new Sparks(world, 700); this.ribbons = new Ribbons(world, 3, 60); this.root = new Floating(world, this.ref); const m = iceMaterial(world.lit, world, this.u), g = crystal([0.12, 0.75, 1]), h = lump(41, [0.10, 0.42, 0.56], 0.5, 3), k = lump(43, [0.10, 0.5, 0.66], 0.5, 1); this.spikes = new THREE.InstancedMesh(g, m, MOST); this.shells = new THREE.InstancedMesh(h, m, SHELLS); this.bits = new THREE.InstancedMesh(k, m, BITS); for (const q of [this.spikes, this.shells, this.bits]) { q.frustumCulled = false; q.count = 0; this.root.add(q); } this.bin.push(m, g, h, k, this.spikes, this.shells, this.bits); world.scene.add(this.root);
  }
  clear() { this.at.length = 0; this.born.length = 0; this.rnd.length = 0; this.top = 0; for (let i = 0; i < 3; i++) this.ribbons.clear(i); }
  begin(dt: number, time: number, cam: V3) { this.dt = dt; this.now += dt; this.u.uT.value = time % 3600; this.ref.copy(cam); this.n = 0; this.sparks.begin(dt, cam); }
  lay(p: V3) { const i = this.top; this.top = (this.top + 1) % MOST; (this.at[i] ??= V()).copy(p).add(this.p.randomDirection().multiplyScalar(9)); this.born[i] = this.now; this.rnd[i] = Math.random(); if (Math.random() < 0.35) this.sparks.fly(Spark.Glow, this.at[i]!, this.p.randomDirection().multiplyScalar(9), 3 + 3 * Math.random(), 1.6, 0.3, 0.5, 0.95, 1.2); }
  /** Whether that is in it. What has only just been laid does not count: it is still the ship’s. */
  near(p: V3, r: number) { for (let i = 0; i < this.at.length; i++) { const age = this.now - this.born[i]!; if (age > 0.25 && age < this.stay && this.at[i]!.distanceToSquared(p) < (r + spread(age)) ** 2) return true; } return false; }
  /** Somebody in a block of ice, this frame. `melt`: about to come out of it. */
  shell(p: V3, q: THREE.Quaternion, half: V3, k: number, melt: number) { const wob = 1 + 0.05 * melt; for (let i = 0; i < 3; i++) { if (this.n >= SHELLS) return; const z = (i - 1) * 0.52; this.p.set(0, 0, half.z * z).applyQuaternion(q).add(p).sub(this.ref); this.q.copy(q).multiply(this.q2.setFromAxisAngle(this.d.set(0.3, 1, 0.2).normalize(), i * 2.3)); const r = Math.max(half.x * (i === 1 ? 0.72 : 0.46), half.y * 0.95, half.z * 0.40) * k * wob; this.s.set(r, r * 0.8, r * 1.05); this.shells.setMatrixAt(this.n++, this.m.compose(this.p, this.q, this.s)); } }
  private q2 = new THREE.Quaternion();
  burst(p: V3, v: V3, r: number) { for (let i = 0; i < 26; i++) { const d = V().randomDirection(); if (this.chips.length >= BITS) this.chips.shift(); this.chips.push({ p: p.clone().addScaledVector(d, r * 0.4), v: d.multiplyScalar(30 + 130 * Math.random()).add(v), q: new THREE.Quaternion().random(), w: V().randomDirection().multiplyScalar(3), s: r * (0.07 + 0.2 * Math.random() ** 2), t: 0 }); } for (let i = 0; i < 60; i++) this.sparks.fly(i % 3 ? Spark.Glow : Spark.Puff, p, this.p.randomDirection().multiplyScalar(60 + 240 * Math.random()).add(v), 0.9 + Math.random(), i % 3 ? 3.5 : r * 0.5, i % 3 ? 0.4 : r * 2, 0.6, 0.95, 1.2, undefined, 0.6); this.sparks.fly(Spark.Ring, p, v, 0.8, r, r * 7, 0.6, 1, 1.2, this.p.set(0.2, 1, 0.3).normalize()); }
  flush(cam: V3, ship: V3, laying: boolean) {
    let n = 0; for (let i = 0; i < this.at.length; i++) { const age = this.now - this.born[i]!; if (age > this.stay) continue; const w = this.rnd[i]!, k = smoothstep(0, 0.5, age) * smoothstep(this.stay, this.stay - 2.5, age), l = (7 + 26 * w * w) * k; if (l < 0.1) continue; this.d.set(Math.sin(w * 90), Math.cos(w * 51), Math.sin(w * 33 + 2)).normalize(); this.p.copy(this.at[i]!).addScaledVector(this.d, spread(age) * ((w * 7.3) % 1)).sub(cam); this.q.setFromUnitVectors(UP, this.d); this.spikes.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s.set(l * 0.26, l, l * 0.26))); if (w > 0.72 && Math.sin(this.now * (2 + 5 * w) + w * 80) > 0.9) this.sparks.lamp(this.s.copy(this.p).add(cam), cam, 7, 0.9, 1.4, 1.7); } this.spikes.count = n; this.spikes.instanceMatrix.needsUpdate = true; this.shells.count = this.n; this.shells.instanceMatrix.needsUpdate = true;
    n = 0; for (let i = this.chips.length; i--;) { const o = this.chips[i]!; o.t += this.dt; if (o.t > 5) { this.chips.splice(i, 1); continue; } o.p.addScaledVector(o.v, this.dt); o.q.multiply(this.q.set(o.w.x * this.dt * 0.5, o.w.y * this.dt * 0.5, o.w.z * this.dt * 0.5, 1).normalize()); this.bits.setMatrixAt(n++, this.m.compose(this.p.copy(o.p).sub(cam), o.q, this.s.setScalar(o.s * clamp(5 - o.t, 0, 1)))); } this.bits.count = n; this.bits.instanceMatrix.needsUpdate = true;
    if (laying) for (let i = 0; i < 3; i++) { this.p.set(0, 0, 0); const an = this.now * 2.2 + i * 2.09; this.p.set(Math.cos(an) * 11, Math.sin(an) * 11, Math.sin(an * 0.7) * 6).add(ship); this.ribbons.feed(i, this.p, 30); } this.ribbons.flush(cam, (l, f, o) => { const k = (1 - f) ** 1.3 * clamp(this.fade, 0, 1); o.set((l === 1 ? 0.5 : 0.25) * k, 0.8 * k, 1.1 * k, 3 + 9 * f); }); this.fade += ((laying ? 1 : 0) - this.fade) * Math.min(1, this.dt * 0.8); this.sparks.flush();
  }
  private fade = 0.3;
  dispose() { this.root.removeFromParent(); for (const b of this.bin) b.dispose(); this.sparks.dispose(); this.ribbons.dispose(); }
}
