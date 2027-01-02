import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import type { Rgb } from '../../../core/math';
import { K, type Kit } from '../../../render/stationkit';
import type { Seat } from '../../../render/seat';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f = V(), u = V(), q = new THREE.Quaternion(), l = V();
/** A cargo loader: a seat, a fork, and no opinion about corners. Foot of it at 0, looking along +z. */
export function loader(k: Kit, tint: Rgb) {
  k.mat(tint, K.paint).box(0, 0.5, -0.5, 1.9, 0.75, 2.5, 0.12); k.mat([0.05, 0.05, 0.055]).box(0, 0.42, -0.2, 2.05, 0.28, 3.1, 0.05); k.mat(tint, K.paint).box(0, 1.2, -1.35, 1.7, 0.5, 0.8, 0.1); k.mat([0.05, 0.05, 0.055], K.leaf); k.box(0, 1.2, -0.45, 0.7, 0.16, 0.62, 0.05); k.box(0, 1.3, -0.8, 0.7, 0.62, 0.14, 0.05); for (const s of [-1, 1]) { k.mat([0.24, 0.25, 0.27]); k.bar([s * 0.86, 1.2, -1.5], [s * 0.86, 2.7, -1.3], 0.08); k.bar([s * 0.86, 1.2, 0.6], [s * 0.86, 2.7, 0.3], 0.08); k.bar([s * 0.5, 0.2, 1.45], [s * 0.5, 3, 1.35], 0.13); k.mat([0.5, 0.3, 0.05], K.hazard).box(s * 0.5, 0.16, 2.2, 0.16, 0.08, 1.5, 0.01); for (const z of [-1.25, 0.9]) k.at(s * 0.95, 0.42, z, () => { k.mat([0.022, 0.022, 0.025]).lathe([[0, -0.16], [0.42, -0.16], [0.42, 0.16], [0, 0.16]], 16); k.mat([0.4, 0.4, 0.42]).lathe([[0, 0.17], [0.2, 0.17]], 10); }, 0, 0, Math.PI / 2); k.glow([1, 0.86, 0.6], 5).ball(s * 0.7, 1.05, 0.78, 0.1, 8); } k.mat([0.24, 0.25, 0.27]).box(0, 2.7, -0.5, 1.9, 0.08, 2, 0.02); k.mat([0.05, 0.05, 0.055]).rod([0, 1.2, 0.5], [0, 1.65, 0.28], 0.04, 6); k.glow([1, 0.4, 0.08], 5).ball(0, 2.86, -0.5, 0.12, 8);
}
/** Driven by whoever is in it. It slides, a little, and is stopped by what it meets. */
export class Loader implements Mount {
  readonly id = 'loader'; readonly name = 'The cargo loader'; readonly pos = V(); speed = 0; /** Patch metres and heading. */ readonly at = V(); turn = 0; private side = 0; private yaw = 0; private pitch = -0.1; private out = true; private idle = 0; held = true; on = false;
  constructor(private seat3: Seat, readonly obj: THREE.Object3D, private home: readonly [number, number, number], private gone: () => void) { this.reset(); }
  reset() { this.at.set(this.home[0], 0, this.home[1]); this.turn = this.home[2]; this.speed = this.side = 0; this.put(this.seat3.ground(this.at.x, this.at.z)); }
  private put(y: number) { this.at.y = y; this.seat3.global(this.at.x, y, this.at.z, this.pos); this.obj.position.copy(this.at); this.obj.rotation.set(0, this.turn, clamp(this.side * 0.02, -0.09, 0.09)); }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    this.idle = Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4 ? 1.5 : Math.max(0, this.idle - dt); this.yaw -= k.yaw; this.pitch = clamp(this.pitch + k.pitch, -0.7, 0.5); if (!this.idle) { this.yaw *= 1 - damp(3, dt); this.pitch += (-0.1 - this.pitch) * damp(3, dt); }
    const go = this.held ? 0 : k.go, top = k.rush ? 17.5 : 15; this.speed += go * (this.speed * go < 0 ? 19 : 8.5 * (1 - Math.abs(this.speed) / top)) * dt; if (!go) this.speed *= 1 - damp(0.8, dt); this.speed = Math.max(-5, this.speed); const w = k.turn * clamp(this.speed / 5, -1, 1) * (1.75 - Math.abs(this.speed) * 0.035); this.turn += w * dt; this.side += (w * this.speed * 0.42 - this.side * 3.6) * dt; const s = Math.sin(this.turn), co = Math.cos(this.turn), vx = s * this.speed + co * this.side * -0.55, vz = co * this.speed + s * this.side * 0.55; this.at.x = clamp(this.at.x + vx * dt, -82, 82); this.at.z = clamp(this.at.z + vz * dt, -82, 82);
    const g = this.seat3.ground(this.at.x, this.at.z); this.seat3.global(this.at.x, g, this.at.z, this.pos); f.copy(this.pos); on.collide(this.pos, 1.35); const hit = f.distanceTo(this.pos); if (hit > 0.02) { this.seat3.local(this.pos, l); this.at.x = l.x; this.at.z = l.z; if (Math.abs(this.speed) > 4 && hit > 0.06) { c.audio.crash(Math.min(1, Math.abs(this.speed) / 16), 1); c.shake(0.2); } this.speed *= 1 - Math.min(0.9, hit * 2.6); } this.put(g);
  }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) { u.copy(this.pos).normalize(); this.seat3.dirGlobal(f.set(Math.sin(this.turn), 0, Math.cos(this.turn)), f).addScaledVector(u, -f.dot(u)).normalize().applyAxisAngle(u, this.yaw); l.crossVectors(f, u).normalize(); f.applyAxisAngle(l, this.pitch); pos.copy(this.pos); if (this.out) pos.addScaledVector(u, 3.1).addScaledVector(f, -7.2); else pos.addScaledVector(u, 2.25); const lo = on.floor(pos) + 0.5; if (on.height(pos) < lo) on.setHeight(pos, lo); lookQuat(f, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 62 + Math.abs(this.speed) * 0.7; }
  view(out?: boolean) { return (this.out = out ?? !this.out); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { u.copy(this.pos).normalize(); this.seat3.dirGlobal(f.set(Math.sin(this.turn), 0, Math.cos(this.turn)), f); pos.copy(this.pos).addScaledVector(u, 0.86).addScaledVector(f, -0.5).applyQuaternion(on.quat).add(on.pos); lookQuat(f, u, q); quat.copy(on.quat).multiply(q); pose.sit = 1; pose.speed = 0; pose.strafe = 0; pose.grounded = true; pose.armed = false; return this.out; }
  off(on: Footing) { const p = this.seat3.global(this.at.x + Math.cos(this.turn) * 2, this.at.y, this.at.z - Math.sin(this.turn) * 2, V()); on.collide(p, 0.4); on.setHeight(p, on.floor(p) + 0.05); return p; }
  taken(by: boolean) { this.on = by; if (!by) this.gone(); }
  prompts(): [string, string][] { return [['W S', 'Forward and back'], ['A D', 'Steer'], ['Shift', 'Faster'], ['V', 'Look from elsewhere']]; }
}
