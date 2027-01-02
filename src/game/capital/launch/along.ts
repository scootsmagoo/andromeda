import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import type { Seat } from '../../../render/seat';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f = V(), u = V(), r = V(), g = V();
export interface Way { id: string; name: string; /** Patch metres, in order, from standing to standing. */ path: readonly (readonly [number, number, number])[]; /** Seconds, all of it. */ secs: number; eye: number; /** Something worth turning one’s head for, patch metres, as long as nobody moves the mouse. */ see?: readonly [number, number, number]; /** How far behind, looked at from outside. */ back: number; off: readonly [number, number, number]; each?(k: number, dt: number): void; gone(all: boolean): void }
/** Somebody else’s craft, going somewhere and back along a line in the air while one looks about. `obj`, if there is one, is moved and turned with it; patch axes. */
export class Along implements Mount {
  readonly id: string; readonly name: string; readonly carried = true; readonly pos = V(); speed = 0; private curve: THREE.CatmullRomCurve3; private t = 0; private yaw = 0; private idle = 0; private pitch = -0.05; private out = true; private dir = V(0, 0, 1); private at = V(); over = false;
  constructor(private seat3: Seat, private w: Way, private obj: THREE.Object3D | null) { this.id = w.id; this.name = w.name; this.curve = new THREE.CatmullRomCurve3(w.path.map((p) => V(...p)), false, 'centripetal'); this.curve.arcLengthDivisions = 300; this.set(0, 0); }
  private set(k: number, dt: number) { const e = k * k * (3 - 2 * k); this.curve.getPointAt(e, g); this.speed = dt > 0 ? g.distanceTo(this.at) / dt : 0; this.at.copy(g); this.curve.getTangentAt(Math.min(0.999, Math.max(0.001, e)), g); if (dt <= 0) this.dir.copy(g); else this.dir.lerp(g, damp(2, dt)).normalize(); this.seat3.global(this.at.x, this.at.y, this.at.z, this.pos); if (this.obj) { this.obj.position.copy(this.at); this.obj.rotation.set(clamp(-this.dir.y, -0.35, 0.35), Math.atan2(this.dir.x, this.dir.z), 0, 'YXZ'); } }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) { this.yaw -= k.yaw; this.idle = Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4 ? 3 : this.idle - dt; if (this.w.see && this.idle < 0) { const on = this.t > 3 && this.t < this.w.secs * 0.76, d = on ? Math.atan2(this.w.see[0] - this.at.x, this.w.see[2] - this.at.z) - Math.atan2(this.dir.x, this.dir.z) : 0, e = d - this.yaw; this.yaw += (e - Math.round(e / 6.2832) * 6.2832) * damp(1.4, dt); } this.pitch = clamp(this.pitch + k.pitch, -1.2, 1.2); if (this.over) return; this.t += dt; const q = Math.min(1, this.t / this.w.secs); this.set(q, dt); this.w.each?.(q, dt); if (q >= 1) { this.over = true; this.w.gone(true); c.dismount(); } }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) { if (this.obj) this.obj.visible = this.out; u.copy(this.pos).normalize(); f.set(this.dir.x, 0, this.dir.z).normalize(); this.seat3.dirGlobal(f, f).applyAxisAngle(u, this.yaw); r.crossVectors(f, u).normalize(); f.applyAxisAngle(r, this.pitch); pos.copy(this.pos).addScaledVector(u, this.w.eye); if (this.out) pos.addScaledVector(f, -this.w.back).addScaledVector(u, this.w.back * 0.14); const h = on.height(pos), lo = on.floor(pos) + 1; if (h < lo) on.setHeight(pos, lo); lookQuat(f, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 68; }
  view(out?: boolean) { return (this.out = out ?? !this.out); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); u.copy(this.pos).normalize(); this.seat3.dirGlobal(f.set(this.dir.x, 0, this.dir.z).normalize(), f); lookQuat(f, u, quat); quat.premultiply(on.quat); pose.sit = 1; pose.speed = 0; pose.grounded = true; return false; }
  off(on: Footing) { const p = this.seat3.global(...this.w.off, V()); on.setHeight(p, Math.max(on.floor(p), on.height(p) - 1) + 0.05); return p; }
  taken(by: boolean) { if (!by && this.obj) this.obj.visible = true; if (!by && !this.over) { this.over = true; this.w.gone(false); } }
  stuck() { return this.over ? null : 'It is a long way down. It lands again in a moment'; }
  prompts(): [string, string][] { return [['V', this.out ? 'Look from your seat' : 'Look from outside']]; }
}
