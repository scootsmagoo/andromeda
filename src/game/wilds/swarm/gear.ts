import * as THREE from 'three';
import { clamp } from '../../../core/math';
import type { Shot } from '../../../render/ordnance';
import { Escort, shieldSize } from '../../../render/wilds/swarm-escort';
import { BONES } from '../../../render/wilds/swarm-rig';
import { Spark, Sparks } from '../../../render/wilds/whales-road';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { order, reached } from './lead';
import { Voice } from './voice';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
/** Seconds they stay, how far the spear will go for somebody, how many it goes through, and how fast. */
const STAY = 24, REACH = 5000, MOST = 5, SPEED = 1900, GONE = 1.6;

/** Some thousands of them, along for the ride: round the ship as a shield that eats shots, and then out through whoever fired them. */
class Along implements GearWork {
  private e: Escort; private v: Voice; private s: Sparks; private t = 0; private R: number; private strength = 1; private path: THREE.Vector3[] = []; private way: number[] = []; private marks: { f: Foe; i: number; hit: boolean }[] = []; private head = -1; private gone = 0; private want = false;
  constructor(private c: GearCtx) { this.R = shieldSize(c.me.radius); this.e = new Escort(c.world, this.R); this.v = new Voice(c.audio); this.s = new Sparks(c.world, 420); this.v.gather(); this.v.tune(0, 4, 0.8, 0.28); c.say('The flock is with you', 'It eats shots. Use it again to throw it at your enemies.'); }
  step(dt: number, c: GearCtx): boolean {
    this.c = c; this.t += dt; this.s.begin(dt, c.cam); const f = c.flight;
    if (this.head < 0 && !this.gone && (this.want || this.t > STAY || this.strength <= 0)) { const all = this.pickOut(); if (all.length) this.fling(all); else if (this.want && this.t <= STAY) { c.say('Nobody to throw it at', 'No enemy within 5 km. It is staying with you.'); } else { this.gone = 1e-3; this.v.tune(4, 4, 0.6, 0.3); } this.want = false; }
    if (this.head >= 0) this.fly(dt, c); if (this.gone) this.gone += dt / GONE;
    this.e.step(dt, c.time, c.here, c.cam, f.vel, f.quat, c.world.nearest.sunDir, Math.min(1, this.gone)); this.s.flush(); return this.gone < 1;
  }
  /** Everybody it will go through, the one in the sights first. */
  private pickOut(): Foe[] { const c = this.c; return order(c.here, a.set(0, 0, -1).applyQuaternion(c.flight.quat), c.foes, c.foe, REACH, MOST); }
  private fling(all: Foe[]) { const c = this.c; this.head = 0; this.marks = all.map((f, i) => ({ f, i: i + 1, hit: false })); this.path = Array.from({ length: all.length + 2 }, () => V()); this.e.fling(); this.v.spear(1.2); c.shake(0.35); }
  private fly(dt: number, c: GearCtx) {
    const P = this.path, n = P.length; this.head += dt * (this.head < this.R * 3 ? 700 : SPEED);
    // Through each of them in turn, wherever they have got to by now, and on out at the far side.
    P[0]!.set(0, 0, 0); for (const m of this.marks) if (m.f.hull > 0 || !m.hit) P[m.i]!.copy(m.f.pos).sub(c.here); a.copy(P[n - 2]!).sub(P[n - 3]!).normalize(); P[n - 1]!.copy(P[n - 2]!).addScaledVector(a, 1500);
    this.way.length = 0; let l = 0; this.way.push(0); for (let i = 1; i < n; i++) this.way.push((l += P[i]!.distanceTo(P[i - 1]!))); const long = clamp(l * 0.3, this.R * 6, 900);
    for (let i = 0; i < BONES; i++) { const k = i / (BONES - 1), d = Math.max(0, this.head - (1 - k) * Math.min(long, this.head * 0.8 + this.R)); reached(P, this.way, d, this.e.pts[i]!); const w = (1 - k) * this.R * 0.5; this.e.pts[i]!.add(b.set(Math.sin(k * 11 + this.t * 15) * w, Math.cos(k * 11 + this.t * 15) * w, Math.sin(k * 7 - this.t * 9) * w * 0.5)); }
    for (const m of this.marks) { if (m.hit || this.head < this.way[m.i]!) continue; m.hit = true; const at = m.f.pos.clone(); if (m.f.hull > 0) c.harm(m.f, 360 * 0.86 ** (m.i - 1), at); this.v.strike(0.9); c.shake(0.25); for (let i = 0; i < 2; i++) this.s.fly(Spark.Ring, at, m.f.vel, 0.7 + i * 0.3, 10, m.f.radius * 5 + 120, 1.6, 1, 0.35, b.randomDirection()); for (let i = 0; i < 34; i++) this.s.fly(Spark.Glow, at, a.randomDirection().multiplyScalar(60 + 260 * Math.random()).add(m.f.vel), 0.8 + Math.random(), 6, 2, 1.9, 1.15, 0.35, undefined, 0.9); }
    if (this.head > l + long * 0.6) { this.head = -1; this.gone = 1e-3; this.v.burst(0.5); }
  }
  /** Whatever comes at the ship from outside stops in them. */
  wall(from: THREE.Vector3, dir: THREE.Vector3, range: number) { if (this.head >= 0 || this.gone || this.strength <= 0 || this.e.form < 0.35) return Infinity; const R = this.R * 1.1; a.copy(this.c.here).sub(from); const l2 = a.lengthSq(); if (l2 < R * R * 1.05) return Infinity; const t = a.dot(dir), h = l2 - t * t; if (t < 0 || h > R * R || t - R > range) return Infinity; return Math.max(0, t - Math.sqrt(R * R - h)); }
  chipped(at: THREE.Vector3, _d: THREE.Vector3, shot: Shot) { if (shot.by === 'player') return; this.strength -= Math.min(0.12, shot.damage * 0.0035); this.e.hit(a.copy(at).sub(this.c.here)); this.v.eat(); for (let i = 0; i < 7; i++) this.s.fly(Spark.Glow, at, b.randomDirection().multiplyScalar(30 + 60 * Math.random()).add(this.c.flight.vel), 0.5, 2.6, 1, 1.8, 1.1, 0.35); }
  /** What gets round them all the same is half of it. */
  ward() { return this.head < 0 && !this.gone && this.e.form > 0.35 ? 0.5 : 1; }
  again() { if (this.head < 0 && !this.gone && this.t > 1) this.want = true; }
  left() { return this.head >= 0 || this.gone ? 0.02 : clamp(Math.min(1 - this.t / STAY, this.strength), 0.02, 1); }
  end() { this.e.dispose(); this.s.dispose(); const v = this.v; setTimeout(() => v.dispose(), 3500); }
}
export default { start: (c) => new Along(c) } satisfies Gear;
