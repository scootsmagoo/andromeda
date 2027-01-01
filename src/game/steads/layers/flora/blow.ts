import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../../../../core/math';
import type { PlanetBody } from '../../../../render/planet';
import type { Lay } from '../../../../universe/plants';
import type { Ctx } from '../../../field';

/** What the wind has hold of: leaves and seeds in the air by day, small lights by night, tumbleweeds, and what a pod throws. Three or four meshes, all told. */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), up = V(), e = V(), n = V(), q = V(), w = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), ONE = V(), Y = new THREE.Vector3(0, 1, 0);
const MOTES = 46, BOX = 15, BALLS = 7, SEEDS = 60;
interface Ball { pos: V3; vel: V3; turn: THREE.Quaternion; r: number; hop: number; up: number }
interface Seed { pos: V3; vel: V3; t: number }
export class Blow {
  private air: { mesh: THREE.InstancedMesh; what: string } | null = null; private at: Float32Array; private balls: Ball[] = []; private weeds: THREE.InstancedMesh | null = null; private seeds: Seed[] = []; private puff: THREE.InstancedMesh | null = null; private last = V(); private geos: THREE.BufferGeometry[] = []; private t = 0;
  constructor(private body: PlanetBody) { this.at = new Float32Array(MOTES * 4); for (let i = 0; i < MOTES * 4; i++) this.at[i] = Math.random() * 2 - 1; }
  private mesh(id: string, count: number) { const G = this.body.growth!, g = G.loose(id, 3), m = new THREE.InstancedMesh(g, G.stuff, count); this.geos.push(g); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.body.group.add(m); return m; }
  private frame(at: V3) { up.copy(at).normalize(); e.set(0, 1, 0).cross(up); if (e.lengthSq() < 1e-4) e.set(1, 0, 0); e.normalize(); n.crossVectors(up, e); }
  update(dt: number, c: Ctx, low: boolean, lay: Lay) {
    this.t += dt; const at = c.feet; if (!low || !at) { for (const m of [this.air?.mesh, this.weeds, this.puff]) if (m) m.count = 0; this.balls.length = 0; return; }
    this.frame(at); this.motes(dt, at, lay, c); if (this.body.def.type === 'desert') this.roll(dt, at, c); this.fly(dt);
  }
  private motes(dt: number, at: V3, lay: Lay, c: Ctx) {
    const d = this.body.def, dark = (this.body.growth!.day.value < 0.3), T = d.type, what = T === 'desert' ? '' : dark ? (T === 'ice' ? '' : lay.wood + lay.glade + lay.damp > 0.55 ? 'spark' : '') : T === 'ice' ? '' : lay.wood > 0.35 ? 'drift' : lay.turf > 0.4 ? 'fluff' : '';
    if (this.air && this.air.what !== what) { const m = this.air.mesh; if (m.count > 0 && (m.userData.fade = (m.userData.fade ?? 1) - dt * 0.7) > 0) { this.place(at, dt, m, this.air.what, m.userData.fade, c); return; } const i = this.geos.indexOf(m.geometry); if (i >= 0) this.geos.splice(i, 1); m.geometry.dispose(); m.removeFromParent(); m.dispose(); this.air = null; }
    if (!what) return; if (!this.air) { this.air = { mesh: this.mesh(what, MOTES), what }; this.air.mesh.userData.fade = 0; this.last.copy(at); } const m = this.air.mesh; m.userData.fade = Math.min(1, m.userData.fade + dt * 0.5); this.place(at, dt, m, what, m.userData.fade, c);
  }
  /** A box of them that goes with the player, each coming in again on the far side when it leaves. */
  private place(at: V3, dt: number, m: THREE.InstancedMesh, what: string, fade: number, _c: Ctx) {
    q.copy(at).sub(this.last); const mx = clamp(q.dot(e) / BOX, -2, 2), mz = clamp(q.dot(n) / BOX, -2, 2), my = clamp(q.dot(up) / 5, -2, 2); this.last.copy(at); const A = this.at, spark = what === 'spark', N = spark ? MOTES : what === 'drift' ? 26 : 34;
    for (let i = 0; i < N; i++) {
      const o = i * 4, k = A[o + 3]!, t = this.t; let x = A[o]! - mx, y = A[o + 1]! - my, z = A[o + 2]! - mz; if (spark) { x += Math.sin(t * 0.7 + i) * 0.03 * dt; z += Math.cos(t * 0.53 + i * 2.1) * 0.03 * dt; y += Math.sin(t * 0.9 + i * 1.3) * 0.05 * dt; } else { x += (0.055 + 0.03 * k) * dt; z += (0.035 + 0.02 * Math.sin(t + i)) * dt; y -= (what === 'drift' ? 0.15 : 0.02 + 0.05 * Math.sin(t * 0.6 + i)) * dt; }
      if (x > 1) x -= 2; else if (x < -1) x += 2; if (y > 1) y -= 2; else if (y < -1) y += 2; if (z > 1) z -= 2; else if (z < -1) z += 2; A[o] = x; A[o + 1] = y; A[o + 2] = z;
      const edge = saturate(4 * (1 - Math.max(Math.abs(x), Math.abs(y), Math.abs(z)))), s = fade * edge * (spark ? 0.35 + 0.65 * saturate(Math.sin(t * (1.4 + 0.5 * k) + i * 4)) : 1); w.copy(at).addScaledVector(e, x * BOX).addScaledVector(n, z * BOX).addScaledVector(up, (spark ? 1.1 : 2.4) + y * (spark ? 1.2 : 2.6));
      Q.setFromAxisAngle(q.set(Math.sin(i * 5), Math.cos(i * 3), Math.sin(i)).normalize(), t * (spark ? 0 : 0.7 + k) + i); M.compose(w, Q, ONE.setScalar(Math.max(1e-4, s))); M.toArray(m.instanceMatrix.array, i * 16);
    } m.count = N; m.instanceMatrix.needsUpdate = true;
  }
  /** Tumbleweeds: always going the same way, and always with somewhere to be. */
  private roll(dt: number, at: V3, c: Ctx) {
    const B = this.body, R = B.def.radius; this.weeds ??= this.mesh('tumbler', BALLS); this.weeds.castShadow = true;
    while (this.balls.length < BALLS) { const k = this.balls.length, far = this.balls.length ? 20 + 70 * Math.random() : 16; this.balls.push({ pos: at.clone().addScaledVector(e, (Math.random() - 0.6) * far * 1.6).addScaledVector(n, (Math.random() - 0.5) * far * 2), vel: V(), turn: new THREE.Quaternion(), r: 0.32 + 0.3 * ((k * 0.37) % 1), hop: 0, up: 0 }); }
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i]!; q.copy(b.pos).sub(at); const dx = q.dot(e), dz = q.dot(n); if (Math.abs(dx) > 100 || Math.abs(dz) > 100) { b.pos.copy(at).addScaledVector(e, -70 - 25 * Math.random()).addScaledVector(n, (Math.random() - 0.5) * 120); b.vel.set(0, 0, 0); b.up = b.hop = 0; continue; }
      const g = 0.55 + 0.45 * Math.sin(this.t * 0.37 + i * 2.2), wind = 1 + 4.2 * g * g; w.copy(e).multiplyScalar(wind).addScaledVector(n, 1.1 * Math.sin(this.t * 0.2 + i)); b.vel.lerp(w, damp(0.5, dt));
      // In somebody's way: a good kick sends it off.
      const l = Math.hypot(dx, dz), r = b.r + (c.riding ? 1.5 : 0.4); if (l < r && Math.abs(q.dot(up)) < 2) { const v = c.riding ? Math.abs(c.riding.speed) : c.walker?.vel.length() ?? 0; b.vel.addScaledVector(q.addScaledVector(up, -q.dot(up)).divideScalar(Math.max(0.1, l)), 1.5 + v * 0.9); if (v > 1 && b.hop < 0.1) { b.up = Math.min(5, 1 + v * 0.45); c.audio.rap('soft', 0.35, 1); } }
      b.pos.addScaledVector(b.vel, dt); if (b.hop <= 0 && b.vel.lengthSq() > 9 && Math.random() < dt * 1.2) b.up = 1.3 + Math.random() * 1.2; b.up -= 7 * dt; b.hop = Math.max(0, b.hop + b.up * dt); if (!b.hop) b.up = Math.max(0, b.up); const h = B.heightAt(w.copy(b.pos).normalize()); b.pos.setLength(R + h + b.r * 0.92 + b.hop);
      const v = b.vel.length(); if (v > 0.02) { q.crossVectors(up, b.vel).normalize(); Q2.setFromAxisAngle(q, (v * dt) / b.r); b.turn.premultiply(Q2).normalize(); } M.compose(b.pos, b.turn, ONE.setScalar((b.r / 0.5) * smoothstep(98, 80, Math.max(Math.abs(dx), Math.abs(dz))))); M.toArray(this.weeds.instanceMatrix.array, i * 16);
    } this.weeds.count = this.balls.length; this.weeds.instanceMatrix.needsUpdate = true;
  }
  burst(at: V3, out: V3) { for (let i = 0; i < 20; i++) { const s = this.seeds.length < SEEDS ? { pos: V(), vel: V(), t: 0 } : this.seeds.shift()!; s.pos.copy(at); s.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(7).addScaledVector(out, 2.5 + 2.5 * Math.random()); s.t = 0; this.seeds.push(s); } }
  private fly(dt: number) {
    if (!this.seeds.length) { if (this.puff) this.puff.count = 0; return; } const m = (this.puff ??= this.mesh('fluff', SEEDS)); let k = 0;
    for (let i = this.seeds.length - 1; i >= 0; i--) if ((this.seeds[i]!.t += dt) > 5) this.seeds.splice(i, 1);
    for (const s of this.seeds) { s.vel.multiplyScalar(Math.exp(-2.6 * dt)).addScaledVector(e, 0.9 * dt).addScaledVector(up, -0.7 * dt); s.pos.addScaledVector(s.vel, dt); Q.setFromUnitVectors(Y, up); M.compose(s.pos, Q, ONE.setScalar(2.1 * Math.max(1e-3, 1 - smoothstep(3.5, 5, s.t)))); M.toArray(m.instanceMatrix.array, k++ * 16); } m.count = k; m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of [this.air?.mesh, this.weeds, this.puff]) if (m) { m.removeFromParent(); m.dispose(); } for (const g of this.geos) g.dispose(); this.geos.length = 0; }
}
