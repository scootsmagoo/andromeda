import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { Ship } from '../../../render/traffic';
import { Rime } from '../../../render/wilds/comet-rime';
import { Spark } from '../../../render/wilds/whales-road';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { IceSound } from './sound';

/** The ice tail. While it lasts the ship leaves the tail of a comet behind it, and whoever comes through that stops being in a hurry. */
type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
/** Seconds it is laid for, seconds it stays, how near is through it, how long somebody keeps, and what is too big to fall to bits. */
const LAY = 16, STAY = 10, NEAR = 130, KEEP = 11, BIG = 150;
interface Cold { f: Foe; s: Ship; t: number; life: number; i: number; spin: V3; pale: number }

class IceTail implements GearWork {
  private t = 0; private rime: Rime; private sound: IceSound; private cold: Cold[] = []; private last = V(); private held = new Map<string, number>(); private bed = 0;
  constructor(private c: GearCtx) { this.rime = new Rime(c.world, STAY); this.sound = new IceSound(c.audio); this.last.copy(c.flight.pos); this.sound.launch(0.8); this.sound.halo(4); }
  step(dt: number, c: GearCtx): boolean {
    this.t += dt; const f = c.flight, R = this.rime, laying = this.t < LAY && c.flying; if (f.pos.distanceTo(this.last) > 9000) { R.clear(); this.last.copy(f.pos); } R.begin(dt, c.time, c.cam);
    if (laying) { const back = a.set(0, 0, 1).applyQuaternion(f.quat), r = clamp(f.perf.radius, 7, 60), tail = V().copy(f.pos).addScaledVector(back, r * 1.1); let n = 0; while (this.last.distanceTo(tail) > 34 && n++ < 60) { this.last.add(b.copy(tail).sub(this.last).setLength(34)); R.lay(this.last); } for (let i = 0; i < 2; i++) R.sparks.fly(Spark.Glow, tail, b.randomDirection().multiplyScalar(26).addScaledVector(f.vel, 0.15), 1.6, 2.4, 0.4, 0.5, 0.95, 1.2); if ((this.bed -= dt) < 0) { this.bed = 1.4; this.sound.hum(0.35); } }
    // Whoever is after the player, and has come too close to where the player has been.
    const all = (c.traffic?.contacts ?? []) as unknown as Ship[]; for (const s of all) { if (!s.hostile || s.hull <= 0 || s.adrift || s.hove || s.held || this.cold.length >= 8) continue; if ((this.held.get(s.id) ?? 0) > this.t) continue; const d = s.pos.distanceTo(f.pos); if (d > 12e3) continue; if (R.near(s.pos, NEAR + Math.min(s.radius, 260))) this.freeze(s); }
    for (let k = this.cold.length; k--;) { const o = this.cold[k]!, s = o.s, life = s.hull + s.shield; o.t += dt; const gone = s.dead || s.hull <= 0 || !all.includes(s);
      if (!gone && life < o.life - 0.5) { const small = s.radius < BIG; this.smash(o, s.radius); this.cold.splice(k, 1); this.held.set(s.id, this.t + 99); s.hove = false; if (small) { c.harm(s, life + 1e4, s.pos.clone()); c.combat.say('Shattered', '', 'good', 1.6); } else { c.harm(s, s.hullMax * 0.3, s.pos.clone()); c.combat.say('Cracked', '', 'good', 1.6); } continue; }
      if (gone) { if (o.t > 0.1) this.smash(o, s.radius); this.cold.splice(k, 1); continue; } if (o.t > KEEP) { s.hove = false; this.held.set(s.id, this.t + 3); this.smash(o, s.radius * 0.5); this.cold.splice(k, 1); continue; }
      o.life = Math.min(life, o.life); s.hove = true; s.v.multiplyScalar(Math.exp(-dt * 0.9)); s.own.multiply(q0.set(o.spin.x * dt, o.spin.y * dt, o.spin.z * dt, 1).normalize()); const ice = smoothstep(0, 0.35, o.t); R.shell(s.pos, s.quat, s.half, ice, o.t > KEEP - 2.5 ? 0.5 + 0.5 * Math.sin(o.t * 22) : 0); if (Math.random() < dt * 14) R.sparks.fly(Spark.Puff, s.pos, b.randomDirection().multiplyScalar(20).add(s.vel), 1.6, s.radius * 0.5, s.radius * 1.6, 0.25, 0.4, 0.5); }
    R.flush(c.cam, f.pos, laying); this.sound.bed(laying ? 0.25 : 0, 900, 0.1, 0.6); return this.t < LAY + STAY || this.cold.length > 0;
  }
  private freeze(s: Ship) { this.cold.push({ f: s, s, t: 0, life: s.hull + s.shield, i: 0, spin: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(s.radius < BIG ? 0.9 : 0.08), pale: 0 }); s.hove = true; this.sound.crack(0.8); this.sound.halo(6); const c = this.c; c.combat.say('Frozen', s.radius < BIG ? 'One shot will shatter it' : 'One shot will crack it', 'good', 2.4); for (let i = 0; i < 34; i++) this.rime.sparks.fly(i % 2 ? Spark.Glow : Spark.Puff, s.pos, a.randomDirection().multiplyScalar(40 + 70 * Math.random()).add(s.vel), 1.1, i % 2 ? 3 : s.radius * 0.5, i % 2 ? 0.5 : s.radius * 1.8, 0.5, 0.9, 1.1, undefined, 0.5); this.rime.sparks.fly(Spark.Ring, s.pos, s.vel, 0.7, s.radius * 0.5, s.radius * 5, 0.4, 0.9, 1.2, b.copy(c.cam).sub(s.pos).normalize()); }
  private smash(o: Cold, r: number) { this.rime.burst(o.s.pos, o.s.vel, Math.min(r, 130)); this.sound.crack(1); void damp; }
  left() { return clamp(1 - this.t / LAY, 0.01, 1); }
  end() { for (const o of this.cold) if (!o.s.dead) o.s.hove = false; this.cold.length = 0; this.rime.dispose(); this.sound.dispose(); }
}
const q0 = new THREE.Quaternion();
const gear: Gear = { start: (c) => new IceTail(c) };
export default gear;
