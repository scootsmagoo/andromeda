import * as THREE from 'three';
import type { AndroidPose } from '../../../render/android';
import type { Seat } from '../../../render/seat';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';

/** Being carried somewhere: down a wire, mostly. `step` moves it and says when it is over. */
export interface Trip { id: string; name: string; /** Place metres of whoever is on it, and the way it faces. */ put(at: THREE.Vector3, fwd: THREE.Vector3): void; step(dt: number, c: Ctx): boolean; speed(): number; /** Where one gets off, and how high if not on the ground. */ off(): readonly [number, number, number?]; eye?: number; back?: number; fov?: number; sit?: boolean }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Carry implements Mount {
  readonly carried = true; readonly id: string; readonly name: string; readonly pos = V(); readonly parting = 'Let go'; private at = V(); private fwd = V(0, 0, 1); private look = { yaw: 0, pitch: -0.1 }; over = false; private f = V(); private u = V(); private r = V();
  constructor(private S: Seat, private t: Trip) { this.id = t.id; this.name = t.name; this.set(); }
  private set() { this.t.put(this.at, this.fwd); this.S.global(this.at.x, this.at.y, this.at.z, this.pos); }
  get speed() { return this.t.speed(); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) { this.look.yaw -= k.yaw; this.look.pitch = Math.max(-1.3, Math.min(1.1, this.look.pitch - k.pitch)); if (this.over) return; const end = this.t.step(dt, c); this.set(); if (end) { this.over = true; c.dismount(); } }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing) { const u = this.u.copy(this.pos).normalize(), f = this.S.dirGlobal(this.fwd, this.f).normalize().applyAxisAngle(u, this.look.yaw), r = this.r.crossVectors(f, u).normalize(); f.applyAxisAngle(r, this.look.pitch); pos.copy(this.pos).addScaledVector(u, this.t.eye ?? 1.9).addScaledVector(f, -(this.t.back ?? 4)); pos.applyQuaternion(on.quat).add(on.pos); lookQuat(f.applyQuaternion(on.quat), u.applyQuaternion(on.quat), quat); }
  fov() { return this.t.fov ?? 74; }
  seat(pos: THREE.Vector3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const u = this.u.copy(this.pos).normalize(); lookQuat(this.S.dirGlobal(this.fwd, this.f).normalize(), u, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); if (this.t.sit) pose.sit = 1; else { pose.grounded = false; pose.vy = -1; } return true; }
  off(on: Footing) { const q = this.t.off(), p = this.S.global(q[0], q[2] ?? 0, q[1], V()); on.setHeight(p, Math.max(on.floor(p), 0) + 0.06); return p; }
}
