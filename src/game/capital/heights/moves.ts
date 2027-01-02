import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import type { Seat } from '../../../render/seat';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), u = V(), f = V(), r = V(), q1 = V();

/** A wing one holds on to. W and S tip it down and up, A and D or the mouse turn it, and it comes down somewhere in the end. */
export class Glider implements Mount {
  readonly id = 'glider'; readonly name = 'Glider'; readonly parting = 'Let go'; readonly pos = V(); readonly fwd = V(); v = 13; private bank = 0; private nose = 0; private t = 0; over = false; private cam = V(); private first = true;
  constructor(private seat0: Seat, readonly wing: THREE.Object3D, at: THREE.Vector3, face: THREE.Vector3, private done: (landed: boolean, at: THREE.Vector3) => void) { this.pos.copy(at); this.fwd.copy(face).normalize(); wing.visible = true; this.draw(); }
  get speed() { return this.v; }
  private up(o = u) { return o.copy(this.pos).normalize(); }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    if (this.over || dt <= 0) return; this.t += dt; const turn = clamp(-k.turn - k.yaw * 14, -1, 1), up = this.up(); this.bank += (turn - this.bank) * damp(3, dt); this.nose += (k.go - this.nose) * damp(2.2, dt); this.fwd.applyAxisAngle(up, -this.bank * 0.85 * dt).addScaledVector(up, -this.fwd.dot(up)).normalize();
    const want = 13 + this.nose * 9; this.v += (want - this.v) * damp(0.9, dt); const sink = this.v < 6 ? 5 : 1.5 + Math.max(0, this.nose) * 7 + this.bank * this.bank * 1.6 - Math.max(0, -this.nose) * Math.max(0, this.v - 8) * 0.5;
    const n = Math.max(1, Math.ceil((this.v * dt) / 0.5)); for (let i = 0; i < n; i++) { q1.copy(this.pos).addScaledVector(this.fwd, (this.v * dt) / n).addScaledVector(up, (-sink * dt) / n); if (this.t > 0.7 && on.blocked(q1.addScaledVector(up, 1))) { c.shake(0.4); c.audio.rap('soft', 1, 0.6); this.end(c, false); return; } this.pos.copy(q1.addScaledVector(up, -1)); if (this.t > 0.7 && on.height(this.pos) <= on.floor(this.pos) + 0.1) { this.end(c, true); return; } } this.draw();
  }
  private draw() { const w = this.wing, l = this.seat0.local(q1.copy(this.pos).addScaledVector(this.up(), 2.1), V()), d = this.seat0.dirLocal(this.fwd, V()); w.position.copy(l); w.rotation.set(this.nose * 0.35, Math.atan2(d.x, d.z), this.bank * 0.6, 'YXZ'); }
  private end(c: Ctx, ok: boolean) { this.over = true; this.wing.visible = false; c.dismount(); this.done(ok, this.pos); }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing, dt: number) { const up = this.up(V()); q1.copy(this.pos).addScaledVector(this.fwd, -8.5).addScaledVector(up, 4.2); if (this.first) { this.cam.copy(q1); this.first = false; } this.cam.lerp(q1, damp(6, dt)); const look = V().copy(this.pos).addScaledVector(this.fwd, 9).addScaledVector(up, -0.5).sub(this.cam).normalize(); lookQuat(look, up, quat); pos.copy(this.cam).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 66 + this.v * 0.5; }
  seat(pos: THREE.Vector3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const up = this.up(V()); lookQuat(this.fwd, up, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.speed = 0; pose.grounded = false; pose.vy = -1; return true; }
  off(_on: Footing) { return this.pos.clone().addScaledVector(this.up(), 0.05); }
  taken(by: boolean) { if (!by) { this.wing.visible = false; if (!this.over) { this.over = true; this.done(false, this.pos); } } }
  prompts(): [string, string][] { return [['W S', 'Nose down and up'], ['A D', 'Turn']]; }
  gauges() { return null; }
}

/** Off a board, over and over, and into the water. W is held to turn; what counts is being straight again by the time there is water. */
export class Dive implements Mount {
  readonly carried = true; readonly id = 'dive'; readonly name = 'The high board'; readonly pos = V(); private t = 0; private way = 0; private spin = 0; over = false; private a = V(); private b = V();
  /** Patch metres: where the feet leave and where they arrive; how long it takes. */
  constructor(private s: Seat, a: THREE.Vector3, b: THREE.Vector3, private secs: number, private done: (turns: number, off: number, done: boolean) => void) { this.a.copy(a); this.b.copy(b); this.set(); }
  get speed() { return (this.t / this.secs) * 30; }
  private set() { const t = Math.min(1, this.t / this.secs), x = this.a.x + (this.b.x - this.a.x) * t, z = this.a.z + (this.b.z - this.a.z) * t, h = this.a.y - this.b.y, hop = 2.2; this.s.global(x, this.a.y + hop * 4 * t * (1 - t) - h * t * t, z, this.pos); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) { if (this.over) return; this.t += dt; const want = k.go > 0 ? 6.6 : 0.35; this.spin += (want - this.spin) * damp(want > 1 ? 7 : 9, dt); this.way += this.spin * dt; this.set(); if (this.t >= this.secs) { this.over = true; const turns = Math.round(this.way / (Math.PI * 2)), off = this.way - turns * Math.PI * 2; c.dismount(); this.done(turns, off, true); } }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing) { const up = u.copy(this.pos).normalize(), d = this.s.dirGlobal(f.set(this.b.x - this.a.x, 0, this.b.z - this.a.z).normalize(), V()), side = r.copy(d).cross(up).normalize(), p = V().copy(this.pos).addScaledVector(up, 3.4).addScaledVector(side, 5.2).addScaledVector(d, -4.5), look = V().copy(this.pos).addScaledVector(up, 0.2).sub(p).normalize(); lookQuat(look, up, quat); pos.copy(p).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 74; }
  seat(pos: THREE.Vector3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const up = u.copy(this.pos).normalize(), d = this.s.dirGlobal(f.set(this.b.x - this.a.x, 0, this.b.z - this.a.z).normalize(), V()), side = r.copy(d).cross(up).normalize(); lookQuat(d, up, quat); const q = new THREE.Quaternion().setFromAxisAngle(side, -this.way); quat.premultiply(q); pos.copy(up).multiplyScalar(0.95).sub(V().copy(up).multiplyScalar(0.95).applyQuaternion(q)).add(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.speed = 0; pose.grounded = false; pose.vy = -3; pose.crouch = clamp(this.spin / 7, 0, 1); return true; }
  off() { return this.s.global(this.b.x, this.b.y, this.b.z, V()); }
  stuck() { return this.over ? null : 'You are in the air'; }
  taken(by: boolean) { if (!by && !this.over) { this.over = true; this.done(0, 0, false); } }
  prompts(): [string, string][] { return [['W', 'Hold to turn over. Let go in time to go in straight']]; }
  gauges() { return null; }
}
