import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import type { P3 } from '../../../render/life-mesh';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import { V, type V3 } from '../../places/open';
import type { Mount, Reins } from '../../ride';
import type { Giant } from './giant';

const a = V(), b = V(), q = new THREE.Quaternion(), up = V(), look = V();
const LIFTS = [0, 0.18, 0.36, 0.6, 0.9];
/** What it is like up there, for each of those that let themselves be ridden. */
export interface Seat { /** Where one sits: a bone, and a point of the resting body. */ bone: number; at: P3; /** Metres the camera stands back. */ far: number; keys: [string, string][]; /** One moment of it. `to` is where the rider looks, as a heading. */ steer(dt: number, k: Reins, to: number): void; /** Where one gets off, patch metres, if it is not down the side of it. */ off?: () => V3; /** Why not now. */ stuck?: () => string | null }
/** A giant with the player on it. */
export class Back implements Mount {
  private over = 0; readonly id = 'giant'; readonly pos = V(); on = false; private look = 0; private pitch = -0.12; private idle = 9; private outside = true; readonly parting = 'Climb down';
  constructor(readonly G: Giant, readonly o: Seat) {}
  get name() { return this.G.P.stead.name; } get speed() { return Math.hypot(this.G.v, this.G.rise); }
  /** On it, and not in it: fur and folds stand higher than one would think. */
  private high = NaN; private sit(out: V3) { const B = this.G.body, [x, y, z] = this.o.at; if (Number.isNaN(this.high)) { const t = B.top(x, z, 0.9 / B.size + 0.04, y + 3 / B.size); this.high = t > -1e8 ? clamp(t - y, -0.4 / B.size, 3 / B.size) : 0; } return B.where(this.o.bone, [x, y + this.high, z], out); }
  put() { this.sit(a); this.G.P.seat.global(a.x, a.y, a.z, this.pos); }
  taken(by: boolean) { this.on = by; this.high = NaN; this.look = 0; this.G.rider = by ? this : null; this.put(); if (by) this.G.voice(0.8); else { const w = this.G.c.walker; if (w) w.pose.sit = 0; this.G.let?.(); } }
  drive(dt: number, k: Reins, _on: Footing, _c: Ctx) { if (Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4) this.idle = 0; else this.idle += dt; this.look -= k.yaw; this.pitch = clamp(this.pitch - k.pitch, -1.1, 0.8); if (this.idle > 1.6 && this.speed > 2) this.look += -this.look * damp(1, dt); this.look = Math.atan2(Math.sin(this.look), Math.cos(this.look)); this.o.steer(dt, k, this.look); this.put(); }
  get tilt() { return this.pitch; }
  view(out = !this.outside) { this.outside = out; return out; }
  fov() { return 66 + Math.min(14, this.speed * 0.4); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) {
    const P = this.G.P, h = this.G.yaw - this.look, c = Math.cos(this.pitch); this.sit(a); P.seat.dirGlobal(look.set(Math.sin(h) * c, Math.sin(this.pitch), Math.cos(h) * c), look); P.seat.dirGlobal(up.set(0, 1, 0), up); P.seat.global(a.x, a.y + (this.outside ? 2.4 : 1.35), a.z, b); pos.copy(b);
    if (this.outside) {
      // Some of them have a good deal of themselves behind the saddle: up over it, rather than through it.
      const G = this.G, free = (k: number, t: number) => { pos.copy(b).addScaledVector(look, -k).addScaledVector(up, k * t); P.seat.local(pos, a); G.ghost = false; const body = G.blocked(a); G.ghost = true; return !body && a.y > P.land(a.x, a.z) + 0.8 && !on.blocked(pos); }, F = this.o.far; let best = 2.4, want = 0;
      for (let d = F; d > 5; d *= 0.8) { let got = false; for (const t of LIFTS) if (free(d, t) && free(d * 0.6, t)) { best = d; want = t; got = true; break; } if (got) break; }
      this.over += (want - this.over) * 0.07; if (!free(best, this.over)) { this.over = want; } pos.copy(b).addScaledVector(look, -best).addScaledVector(up, best * this.over); G.ghost = false; look.multiplyScalar(F * 0.25).add(b).sub(pos).normalize();
    }
    lookQuat(look, up, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    const P = this.G.P, h = this.G.yaw; this.sit(a); P.seat.global(a.x, a.y, a.z, pos); P.seat.dirGlobal(look.set(Math.sin(h), 0, Math.cos(h)), look); P.seat.dirGlobal(up.set(0, 1, 0), up); lookQuat(look, up, q); pos.applyQuaternion(on.quat).add(on.pos); quat.copy(on.quat).multiply(q);
    pose.sit = 1; pose.speed = 0; pose.grounded = true; pose.swim = false; pose.armed = false; pose.lookYaw = clamp(this.look, -0.9, 0.9); pose.lookPitch = 0; return this.outside;
  }
  off(): V3 { const G = this.G, P = G.P; if (this.o.off) { const p = this.o.off(); return P.seat.global(p.x, p.y, p.z, V()); } this.sit(a); for (const r of [6, 12, 20, 30]) for (const t of [1.57, -1.57, 2.4, -2.4]) { b.set(G.x + Math.sin(G.yaw + t) * r, 0, G.z + Math.cos(G.yaw + t) * r); b.y = P.land(b.x, b.z) + 0.1; if (!G.blocked(look.copy(b).setY(b.y + 1))) return P.seat.global(b.x, b.y, b.z, V()); } return P.seat.global(a.x, P.land(a.x, a.z) + 0.1, a.z, V()); }
  stuck() { if (this.o.stuck) return this.o.stuck(); return this.G.aloft > 9 ? 'Too high to climb down. Land first' : null; }
  prompts() { return this.o.keys; }
}
