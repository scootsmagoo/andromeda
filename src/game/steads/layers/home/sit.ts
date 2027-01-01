import * as THREE from 'three';
import { clamp, damp } from '../../../../core/math';
import type { AndroidPose } from '../../../../render/android';
import type { PlanetBody } from '../../../../render/planet';
import { lookQuat } from '../../../flight';
import type { Footing } from '../../../footing';
import type { Mount, Reins } from '../../../ride';
import { sleepOn } from '../../economy';
import type { Ctx } from '../../kit';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f = V(), u = V(), r = V(), a = V(), far = V(), q = new THREE.Quaternion();
export interface SitOptions {
  /** Under the seat and which way it faces, planet axes, and where the feet go after. */ at: V3; face: V3; off: V3;
  name: string; parting?: string; /** Eyes over the floor: a chair by default. */ eye?: number; stand?: boolean; /** How far up they look to begin with. */ pitch?: number; /** Up as far as this. */ top?: number; rock?: boolean;
  /** From outside to begin with. */ out?: boolean; /** Never from outside. */ eyes?: boolean; /** May hold Space for the hours to go by. */ lapse?: boolean;
  prompts?: () => [string, string][]; each?: (dt: number, k: Reins, c: Ctx, look: V3) => void; gone?: () => void; fov?: () => number;
}
/** How many seconds of the world go by in one of sitting there and letting them. */
const LAPSE = 45;

/** Sitting down, which is most of what a house is for. The head turns, V looks at it from a step away, and Space lets the evening go by. */
export class Sit implements Mount {
  readonly carried = true;
  readonly id = 'seat'; readonly speed = 0; readonly armed = true; readonly pos = V(); yaw = 0; pitch: number; private out: boolean; private t = 0; private fast = 0; on = false;
  constructor(_body: PlanetBody, readonly o: SitOptions) { this.pos.copy(o.at); this.pitch = o.pitch ?? 0.02; this.out = !!o.out; }
  get name() { return this.o.name; } get parting() { return this.o.parting ?? 'Get up'; }
  private frame() { u.copy(this.o.at).normalize(); f.copy(this.o.face).addScaledVector(u, -this.o.face.dot(u)).normalize(); }
  /** Which way they look, planet axes. */
  way(o: V3) { this.frame(); o.copy(f).applyAxisAngle(u, this.yaw); r.copy(o).cross(u).normalize(); return o.applyAxisAngle(r, this.pitch); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    this.t += dt; const far = this.o.stand || this.out ? 9 : 2.3; this.yaw = clamp(this.yaw - k.yaw, -far, far); this.pitch = clamp(this.pitch + k.pitch, -1, this.o.top ?? 1.3);
    const want = this.o.lapse && k.lift > 0 && this.t > 0.6 ? 1 : 0; this.fast += (want - this.fast) * damp(want ? 1.2 : 4, dt); if (this.fast > 0.02 && dt > 0) sleepOn(c, dt * LAPSE * this.fast, true);
    this.o.each?.(dt, k, c, this.way(a));
  }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const sway = this.o.rock ? Math.sin(this.t * 1.5) * 0.045 : 0; this.way(a); const look = a.clone(); pos.copy(this.o.at).addScaledVector(u, (this.o.eye ?? 1.2) + Math.abs(sway) * 0.2).addScaledVector(f, sway + 0.06);
    if (this.out) { let d = 3.2; pos.addScaledVector(u, 0.25); for (; d > 0.7; d -= 0.3) if (!on.blocked(far.copy(pos).addScaledVector(look, -d)) && on.height(far) > on.floor(far) + 0.15 && on.height(far) < on.ceiling(far) - 0.1) break; pos.addScaledVector(look, -d); }
    lookQuat(look, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  fov() { return this.o.fov?.() ?? 62; }
  view(out?: boolean) { this.out = !this.o.eyes && (out ?? !this.out); return this.out; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    this.frame(); pos.copy(this.o.at).applyQuaternion(on.quat).add(on.pos); lookQuat(f, u, q); quat.copy(on.quat).multiply(q); pose.sit = this.o.stand ? 0 : 1; pose.speed = 0; pose.strafe = 0; pose.swim = false; pose.grounded = true; pose.armed = false; pose.lookYaw = clamp(this.yaw, -1, 1); pose.lookPitch = clamp(this.pitch, -0.6, 0.7); return this.out;
  }
  off() { return this.o.off.clone(); }
  taken(by: boolean) { this.on = by; if (!by) { this.o.gone?.(); if (this.fast > 0) this.fast = 0; } }
  prompts(): [string, string][] { return [...(this.o.prompts?.() ?? []), ...(this.o.lapse ? [['Space', 'Hold to let time go by'] as [string, string]] : []), ['V', this.out ? 'Look from the seat' : 'Look from outside']]; }
}
