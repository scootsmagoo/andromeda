import * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../../../core/math';
import { Marble } from '../../../render/wilds/maw-marble';
import { GiftSound } from '../../strange/gifts-sound';
import type { Gear, GearCtx, GearWork } from '../kit';

/** Seconds in the air, seconds it is open and seconds it takes to go; how far it reaches, metres; how hard it pulls. */
const FLY = 0.55, OPEN = 5.2, SHUT = 0.32, REACH = 2600, PULL = 1050, R = 36;
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), STILL = new THREE.Vector3();

/** The heavy marble: a black hole for five seconds, a little way in front, and then not. */
class Throw implements GearWork {
  private t = 0; private m: Marble; private vel = new THREE.Vector3(); private hum = 0; private ate = 0; private bite = 0; private s: GiftSound;
  constructor(c: GearCtx) {
    this.m = new Marble(c.world); this.s = new GiftSound(c.audio); const f = c.foe && c.foe.pos.distanceTo(c.here) < 4200 ? c.foe : null, dir = d.set(0, 0, -1).applyQuaternion(c.flight.quat);
    // At whoever is in the sights, a little short of them, or else a good way off and in front.
    this.m.at.copy(c.here).addScaledVector(dir, c.me.radius + 12); if (f) b.copy(f.pos).addScaledVector(f.vel, FLY).addScaledVector(a.copy(c.here).sub(f.pos).normalize(), 160); else b.copy(c.here).addScaledVector(dir, 1300).addScaledVector(c.flight.vel, FLY); this.vel.copy(b).sub(this.m.at).divideScalar(FLY);
    this.s.tone(620, 90, 0.5, 0.22, { type: 'triangle' }); c.shake(0.25);
  }
  left() { return 1 - saturate(this.t / (FLY + OPEN)); }
  step(dt: number, c: GearCtx) {
    this.t += dt; const m = this.m, t = this.t - FLY; m.time += dt; if (t < 0) { m.at.addScaledVector(this.vel, dt); m.r = 1.2; m.flash = 0.6; return true; }
    if (t - dt < 0) { c.shake(0.5); this.s.tone(140, 30, 1.6, 0.5, { type: 'sine' }); m.flash = 5; }
    m.flash *= Math.exp(-dt * 5); m.r = R * (t < OPEN ? 1 - Math.exp(-t * 5) + 0.05 * Math.sin(t * 9) : Math.max(0.02, 1 - (t - OPEN) / SHUT));
    if (t > OPEN + SHUT) { this.pop(c); return false; }
    const k = smoothstep(0, 0.6, t), take = (o: { pos: THREE.Vector3; vel: THREE.Vector3; radius: number }) => {
      a.copy(m.at).sub(o.pos); const l = a.length(); if (l > REACH + o.radius || l < 1) return Infinity; a.divideScalar(l); const light = Math.min(1, 30 / Math.max(o.radius, 1)), near = 1 - l / (REACH + o.radius);
      // Round and in: a little sideways, and what it was doing before worn away.
      o.vel.multiplyScalar(Math.exp(-dt * 1.7 * near * k * light)).addScaledVector(a, PULL * (0.3 + near) * k * light * dt * Math.min(1, l / 90)).addScaledVector(b.set(a.z, 0.2 * a.y, -a.x), PULL * 0.35 * near * k * light * dt); return l - o.radius;
    };
    this.bite -= dt; const bite = this.bite <= 0; if (bite) this.bite = 0.25;
    for (const f of c.foes) { if (!f.hostile || f.hull <= 0) continue; const g = take(f); if (bite && g < 620) { c.harm(f, 5 + 14 * (1 - Math.max(0, g) / 620)); this.ate += 0.4; } }
    const eaten = c.ord.drawIn(m.at, REACH, 1500, R * 1.6, dt, c.me.id); this.ate += eaten; if (eaten) this.s.tone(210, 60, 0.12, 0.1, { type: 'triangle' });
    m.fed += (clamp(0.25 + this.ate * 0.07, 0, 1) - m.fed) * (1 - Math.exp(-dt * 2)); if ((this.hum -= dt) <= 0) { this.hum = 0.42; this.s.tone(52, 40, 0.6, 0.22 * smoothstep(9000, 800, m.at.distanceTo(c.here)), { type: 'sine' }); }
    return true;
  }
  private pop(c: GearCtx) {
    const p = this.m.at; c.ord.blast(p, STILL, 60 + 60 * this.m.fed, 1); c.shake(0.6 * smoothstep(5000, 400, p.distanceTo(c.here)));
    for (const f of c.foes) { if (!f.hostile || f.hull <= 0) continue; const l = f.pos.distanceTo(p) - f.radius; if (l < 700) { c.harm(f, 40 + 70 * (1 - Math.max(0, l) / 700)); f.vel.addScaledVector(a.copy(f.pos).sub(p).normalize(), 220 * Math.min(1, 30 / Math.max(f.radius, 1))); } }
  }
  end() { this.m.dispose(); this.s.dispose(); }
}
const gear: Gear = { start: (c) => (c.flight.mode !== 'fly' ? 'Come out of pulse first' : new Throw(c)) };
export default gear;
