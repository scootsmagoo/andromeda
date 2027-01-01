import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import { HUNG, Silk, type Cloth } from '../../../render/capital/insignia-silk';
import type { PlanetBody } from '../../../render/planet';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';
import type { Voice } from './voice';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), u = V(), r = V(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
/** Up the front of a house on the end of a rope while what was hanging there comes down past, and then away over the street with some of it overhead. */
export class Wing implements Mount {
  readonly id = 'banner'; readonly name = 'Banner'; readonly parting = 'Let go'; readonly pos = V(); speed = 0;
  private up = 0; private rate = 0; private vy = 0; private bank = 0; private yaw = 0; private pitch = -0.16; private idle = 9; private out = true; private fwd: V3; private down = false; private on = false; private cam = V(); private air = 0;
  /** `from` the foot of the rope, `hook` its top, `away` out from the wall. */
  constructor(private body: PlanetBody, private c: Ctx, private silk: Silk, cloth: Omit<Cloth, 'm' | 'hung' | 'drop' | 'slack' | 'top'>, from: V3, private hook: V3, away: V3, private voice: Voice, private ends: (flew: number) => void) { this.pos.copy(from); this.fwd = away.clone().normalize(); this.up = Math.max(4, hook.distanceTo(from) - 3.2); silk.lay([{ ...cloth, w: 2.7, h: 2.5, top: 50, m: m4.clone().identity(), hung: HUNG.wing, drop: 0, slack: 0, wild: 1 }]); silk.group.visible = false; }
  taken(by: boolean) { this.on = by; if (!by) { this.silk.group.visible = false; this.voice.wind(0); const w = this.c.walker; if (w) w.pose.tow = false; this.ends(this.air); } }
  get rising() { return this.up > 0; }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    if (Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4) this.idle = 0; else this.idle += dt; this.yaw -= k.yaw; this.pitch = clamp(this.pitch - k.pitch, -1.2, 0.5); if (this.idle > 1) this.yaw *= 1 - damp(1.6, dt);
    on.up(this.pos, u); this.fwd.addScaledVector(u, -this.fwd.dot(u)).normalize();
    if (this.up > 0) {
      // The cloth weighs a good deal more than one does.
      this.rate = Math.min(21, this.rate + 24 * dt); const s = Math.min(this.up, this.rate * dt); this.up -= s; a.copy(this.hook).sub(this.pos); const l = a.length(); if (l > 0.5) this.pos.addScaledVector(a, Math.min(1, s / l)); this.speed = this.rate; this.pos.addScaledVector(this.fwd, 0.35 * dt);
      if (this.up <= 0) { this.vy = 5.5; this.rate = 9; } return;
    }
    this.air += dt; this.bank += (clamp(k.turn, -1, 1) - this.bank) * damp(3.4, dt); this.fwd.applyAxisAngle(u, this.bank * 1.25 * dt);
    const want = k.go > 0 ? 21 : k.go < 0 ? 5.2 : 11.5, sink = k.go > 0 ? -6.4 : k.go < 0 ? (this.rate > 7 ? 1.1 : -2.5) : -1.45; this.rate += (want - this.rate) * damp(k.go < 0 ? 1.1 : 0.9, dt); this.vy += (sink - this.vy) * damp(1.5, dt); this.speed = this.rate;
    this.pos.addScaledVector(this.fwd, this.rate * dt).addScaledVector(u, this.vy * dt); b.copy(this.pos); on.collide(this.pos, 0.9);
    // Off a wall again, with one's feet.
    b.subVectors(this.pos, b); b.addScaledVector(u, -b.dot(u)); if (b.length() > 0.002) { b.normalize(); const d = this.fwd.dot(b); if (d < 0) { this.fwd.addScaledVector(b, -1.7 * d).normalize(); this.rate *= 0.7; if (d < -0.3) c.audio.rap('stone', 1, 0.5); } }
    const h = on.height(this.pos), f = on.floor(this.pos); if (h < f + 0.06) { on.setHeight(this.pos, f + 0.02); if (this.on && !this.down) { this.down = true; c.dismount(); } return; }
    this.voice.wind(clamp(this.rate / 20, 0.25, 1));
  }
  fov() { return 66 + clamp(this.speed * 0.6, 0, 12); }
  view(out = !this.out) { this.out = out; return out; }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) {
    on.up(this.pos, u); r.copy(this.fwd).applyAxisAngle(u, this.yaw); const c = Math.cos(this.pitch); b.copy(r).multiplyScalar(c).addScaledVector(u, Math.sin(this.pitch)).normalize(); a.copy(this.pos).addScaledVector(u, this.out ? 2.5 : 1.55);
    // On the rope the wall is right behind: from out in the street, then.
    if (this.out) { let d = 7.5; const side = this.up > 0 ? 1 : 0; if (side) { b.copy(this.fwd).negate().addScaledVector(r.crossVectors(this.fwd, u), 0.55).addScaledVector(u, 0.28).normalize(); } for (; d > 1; d *= 0.8) { pos.copy(a).addScaledVector(b, -d); if (!on.blocked(pos) && on.height(pos) > on.floor(pos) + 0.4) break; } pos.copy(a).addScaledVector(b, -d); } else pos.copy(a);
    this.cam.copy(pos); lookQuat(b, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    on.up(this.pos, u); lookQuat(this.fwd, u, q); q.multiply(new THREE.Quaternion().setFromAxisAngle(r.set(0, 0, 1), this.bank * 0.4)); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.copy(on.quat).multiply(q);
    pose.tow = true; pose.sit = 0; pose.speed = 0; pose.grounded = false; pose.swim = false; pose.armed = false; pose.lookYaw = 0; pose.lookPitch = 0;
    const g = this.silk.group; g.visible = this.up <= 0; if (g.parent !== this.body.group) this.body.group.add(g); g.position.copy(this.pos).addScaledVector(u, 1.15).addScaledVector(this.fwd, 0.1); g.quaternion.copy(q); return this.out;
  }
  off() { const p = this.pos.clone(); p.addScaledVector(u.copy(p).normalize(), 0.05); return p; }
  stuck() { return this.up > 0 ? 'You are on the way up. Let go at the top' : null; }
  prompts(): [string, string][] { return this.up > 0 ? [] : [['W', 'Dive'], ['S', 'Slow down'], ['A D', 'Turn'], ['E', 'Let go']]; }
}
