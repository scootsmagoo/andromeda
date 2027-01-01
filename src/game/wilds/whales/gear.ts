import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Pod, Whale, makeForms } from '../../../render/wilds/whales-body';
import { Spark, Sparks } from '../../../render/wilds/whales-road';
import type { Shot } from '../../../render/ordnance';
import type { Flight, FlightInput } from '../../flight';
import type { Gear, GearCtx, GearWork } from '../kit';
import { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), d0 = V(), UP = V(0, 1, 0);
/** Seconds it stays, and when it comes level. */
const STAY = 26, RISE = 1.9, SWIM = 700;

/** A friend from the herd, wherever the player happens to be. It comes up out of the dark, gets between them and the trouble, and pulls. */
class Called implements GearWork {
  private t = 0; private pod: Pod | null = null; private sparks: Sparks | null = null; private w: Whale | null = null; private voice: Voice; private side = 1; private was = V(); private going = V(); private up = false; private leaving = false; private hum = 4; private slip = 0;
  constructor(private c: GearCtx) { this.voice = new Voice(c.audio); this.was.copy(c.here); this.going.copy(c.flight.vel).clampLength(0, SWIM); this.voice.mine('L'); this.voice.mine('H'); }
  private begin() {
    const c = this.c, w = (this.w = new Whale(540, 0.78, 1.25)); this.pod = new Pod(c.world, 1, 1); this.sparks = new Sparks(c.world, c.world.tier === 'least' ? 220 : 420); w.mood.gold = 0.6; w.mood.hue = 0.12; w.mood.garden = 1; w.mood.glow = 1; w.mood.fade = 0; w.quick = 5; w.agile = 0.45; this.pod.add(w); if (c.world.tier !== 'least') this.pod.school(60);
    // Between the ship and whoever is after it, if anybody is.
    const foe = c.foe ?? near(c); a.set(1, 0, 0).applyQuaternion(c.flight.quat); this.side = foe && b.copy(foe.pos).sub(c.here).dot(a) < 0 ? -1 : 1; this.goal(d0, 0); w.put(a.copy(d0).addScaledVector(this.going, RISE).addScaledVector(UP, -1000).addScaledVector(c0.set(0, 0, -1).applyQuaternion(c.flight.quat), -380), c0.set(0, 0, -1).applyQuaternion(c.flight.quat).multiplyScalar(0.4).add(UP)); w.speed = w.pace = 500 + this.going.length(); w.look = c.here; w.sing(); this.voice.deep(0.9);
  }
  /** Where its nose ought to be: a little ahead, off to one side, so that the ship swims under its fin. */
  private goal(out: V3, ahead: number) { const q = this.c.flight.quat; return out.copy(this.c.here).addScaledVector(a.set(1, 0, 0).applyQuaternion(q), this.side * 225).addScaledVector(b.set(0, 1, 0).applyQuaternion(q), 8).addScaledVector(b.set(0, 0, -1).applyQuaternion(q), 500 + ahead); }
  step(dt: number, c: GearCtx) {
    if (!this.w) { if (!makeForms()) return true; this.begin(); } const w = this.w!, S = this.sparks!; this.t += dt; a.copy(c.here).sub(this.was); this.was.copy(c.here); const gone = a.length(), most = SWIM * dt;
    // However fast the ship is, the whale only swims so fast: the rest is lent to it.
    if (gone < 4e5 * dt + 6000) { if (gone > most) { w.shift(b.copy(a).multiplyScalar(1 - most / gone)); a.multiplyScalar(most / gone); } if (dt > 0) this.going.lerp(a.divideScalar(dt), damp(9, dt)); } S.begin(dt, c.cam); const t = this.t, m = w.mood; m.fade = this.leaving ? Math.max(0, m.fade - dt * 0.45) : Math.min(1, m.fade + dt * 1.4);
    const nose = c0.set(0, 0, -1).applyQuaternion(c.flight.quat);
    if (!this.leaving) {
      this.goal(d0, 0); b.copy(d0).sub(w.pos); const lag = b.length(); if (t < RISE) { w.toward(d0.addScaledVector(this.going, RISE - t)); w.pace = 700 + this.going.length(); m.jaw = 0.4 * smoothstep(0, 0.8, t); }
      else {
        // Alongside: it goes the way the ship goes, and makes up what it has lost.
        const close = damp(1.3, dt), v = Math.max(60, this.going.length()); w.want.copy(nose).multiplyScalar(v + 160).addScaledVector(b, 0.7).normalize(); w.pace = clamp(v + b.dot(nose) * 0.8, 30, 1800); w.quick = 20; w.agile = 0.35; if (lag > 1) w.pos.addScaledVector(b, close * smoothstep(3000, 200, lag) * 0.9); if (lag > 6000) w.put(this.goal(d0, 0), nose); m.jaw *= Math.exp(-dt * 2);
      }
      if (!this.up && t > RISE * 0.72) { this.up = true; this.voice.burst(); c.shake(0.8); this.splash(a.copy(w.pos), w.dir); w.touch(c.here); }
      this.slip += (smoothstep(700, 200, w.gap(c.here)) - this.slip) * damp(1.5, dt); if (t > STAY) { this.leaving = true; w.sing(); this.voice.moan(98, 1, 2); w.agile = 0.6; w.spin = 0.9 * this.side; }
    } else { w.want.copy(nose).multiplyScalar(0.7).addScaledVector(UP, 0.5).addScaledVector(a.set(1, 0, 0).applyQuaternion(c.flight.quat), this.side * 0.6).normalize(); w.pace = this.going.length() + 240; this.slip *= Math.exp(-dt * 1.5); }
    m.glow += (0.95 + 0.3 * Math.sin(t * 1.3) - m.glow) * damp(2, dt); m.wide = 0.6; w.step(dt, c.time); if ((this.hum -= dt) < 0) { this.hum = 6; w.sing(); this.voice.moan(98, 0.7, Math.floor(t)); }
    if (this.slip > 0.2 && Math.random() < dt * 90) S.fly(Spark.Glow, a.copy(c.here).add(b.randomDirection().multiplyScalar(26)).addScaledVector(nose, 40), b.randomDirection().multiplyScalar(20).addScaledVector(this.going, 0.7), 1.2, 2.4, 0.7, 0.2, 0.9, 1);
    // The ship moves on before the picture is drawn. At these speeds that is a long way.
    const f = c.flight.vel, late = f.length() > 1200 ? dt : 0; if (late) w.shift(a.copy(f).multiplyScalar(late)); this.pod!.flush(c.cam, c.time); if (late) w.shift(a.copy(f).multiplyScalar(-late)); S.flush(); return !(this.leaving && m.fade <= 0);
  }
  private splash(at: V3, up: V3) { const S = this.sparks!, o = at.clone(); for (let i = 0; i < 3; i++) S.fly(Spark.Ring, o, b.copy(this.going).addScaledVector(up, 40 * i), 1.5 + 0.3 * i, 60, 640 - 130 * i, 0.2, 1, 1.2, up); for (let i = 0; i < 110; i++) S.fly(i % 6 ? Spark.Glow : Spark.Puff, o, b.randomDirection().multiplyScalar(90 + 280 * Math.random()).add(this.going), 1.2 + 1.4 * Math.random(), i % 6 ? 9 : 60, i % 6 ? 3 : 200, 0.2, 0.9, 1.1, undefined, 0.6); }
  /** Its wake pulls the ship along: faster than the engines go, without touching the throttle. */
  steer(dt: number, _i: FlightInput, f: Flight) { if (this.slip > 0.05 && f.throttle > 0.05) f.pos.addScaledVector(a.set(0, 0, -1).applyQuaternion(f.quat), dt * this.slip * Math.min(420, 120 + this.going.length() * 0.6) * Math.min(1, f.throttle * 1.5)); return false; }
  wall(from: V3, dir: V3, range: number) { const w = this.w; if (!w || w.mood.fade < 0.3) return Infinity; a.copy(w.at[18]!).sub(from); const r = w.long * 0.6, along = a.dot(dir); if (along < -r || along > range + r || a.lengthSq() - along * along > r * r) return Infinity; let t = Math.max(0, along - r); for (let i = 0; i < 16 && t < range; i++) { const g = w.gap(b.copy(from).addScaledVector(dir, t)); if (g < 3) return t; t += Math.max(3, g * 0.9); } return Infinity; }
  chipped(at: V3, _d: V3, _s: Shot) { const w = this.w; if (!w) return; w.touch(at); for (let i = 0; i < 10; i++) this.sparks!.fly(Spark.Glow, at, b.randomDirection().multiplyScalar(60).add(w.vel), 0.7, 3.5, 1, 0.3, 1, 1.1); }
  /** What does come round the side of it hardly gets through the light it swims in. */
  ward() { return this.w && !this.leaving && this.t > RISE * 0.7 ? 0.12 : 1; }
  left() { return this.w ? clamp(1 - this.t / STAY, 0, 1) : 1; }
  end() { this.pod?.dispose(); this.sparks?.dispose(); this.voice.dispose(); this.pod = null; this.sparks = null; this.w = null; }
}
const near = (c: GearCtx) => { let best = null, d = 6000; for (const f of c.foes) { const l = f.pos.distanceTo(c.here); if (l < d) { d = l; best = f; } } return best; };
const gear: Gear = { start: (c) => new Called(c) };
export default gear;
