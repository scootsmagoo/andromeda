import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Breakers, MAGNETS } from '../../../render/wilds/swarm-scrap';
import type { Murmur } from '../../../render/wilds/swarm-murmur';
import type { Shot } from '../../../render/ordnance';
import type { Contact } from '../../../render/traffic';
import type { Floating } from '../../../render/stationkit';
import { Spark, type Sparks } from '../../../render/wilds/whales-road';
import { PIRATE_SIDE } from '../../../universe/trouble';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';
import { off } from './lead';
import type { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), e = V(), UP = V(0, 1, 0), O = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
interface Harvester extends Foe { quat: THREE.Quaternion; body: Floating | null; ang: number; high: number; t: number; pulse: number; gun: number; slot: number }
interface Magnet extends Foe { l: V3; mesh: THREE.Mesh; gun: number; slot: number }
/** Metres round the ship within which the flock takes shots for it. */
export const WARD = 150;

/** The scrap merchants: harvesters that swallow the flock and pulses that stun it, and the ship they belong to. */
export class Raid {
  readonly yard: Breakers; readonly list: Foe[] = []; private boats: Harvester[] = []; private raised: Contact[] = []; private n = 0; private blows: { at: V3; r: number; most: number; slot: number }[] = []; private half = V(104, 74, 124);
  onKill: (what: 'harvester' | 'magnet', left: number) => void = () => {}; /** A pulse has gone through the ship. */ onPulse: () => void = () => {};
  // The big one.
  boss = false; readonly pos = V(); readonly quat = new THREE.Quaternion(); private vel = V(); magnets: Magnet[] = []; private hull: Floating[] = []; /** Seconds since it came apart, or -1. */ broken = -1; age = 0; private boom = 0; private pulseT = 9; private to = V();
  constructor(private c: WildCtx, private m: Murmur, private sparks: Sparks, private voice: Voice) { this.yard = new Breakers(c.world); }
  get left() { return this.boats.length; }
  get nearest(): Harvester | null { let o: Harvester | null = null, d = 1e12; for (const q of this.boats) { const l = q.pos.distanceToSquared(this.c.here); if (l < d) { d = l; o = q; } } return o; }
  add(ang: number, slot: number) {
    const mid = this.m.mid, pos = V(Math.cos(ang) * 9000, 1500, Math.sin(ang) * 9000).add(mid), quat = new THREE.Quaternion();
    const o: Harvester = { id: `wild:swarm${++this.n}`, name: 'Harvester', kind: 'Pennyweight and Daughter', cls: 'gunship', pos, vel: V(), quat, at: quat, half: this.half, radius: 125, side: PIRATE_SIDE, hull: 820, hullMax: 820, shield: 0, shieldMax: 0, hostile: true, body: this.yard.put('harvester', pos), ang, high: (slot % 3 - 1) * 1100, t: 0, pulse: 7 + slot * 2.5, gun: 2 + slot * 0.4, slot, gap: (p: V3) => { a.set(0, 0, -100).applyQuaternion(quat).add(pos); e.set(0, 0, 112).applyQuaternion(quat).add(pos); return offSafe(p, a, e) - 62; } };
    this.face(quat, a.copy(mid).sub(pos), 1); this.boats.push(o); this.list.push(o); this.flash(pos, 380);
  }
  escorts(n: number) { const t = this.c.traffic; if (!t) return; this.raised.push(...t.raise({ faction: PIRATE_SIDE, classes: Array(n).fill('interceptor'), at: a.copy(this.c.here).add(b.set(0, 900, 0)).addScaledVector(e.set(0, 0, -1).applyQuaternion(this.c.flight.quat), 3200).clone(), from: 'warp', against: 'player', skill: [0, 0] })); }
  flash(at: V3, size: number) { for (let i = 0; i < 3; i++) this.sparks.fly(Spark.Ring, at, O, 0.9 + i * 0.3, size * 0.1, size * (1.7 - i * 0.3), 0.8, 0.5, 1.6, b.randomDirection()); this.sparks.fly(Spark.Glow, at, O, 0.7, size * 1.6, size * 0.2, 1.4, 1, 3); }
  private face(q: THREE.Quaternion, to: V3, k: number) { if (to.lengthSq() < 1) return; m4.lookAt(O, to, UP); q.slerp(q0.setFromRotationMatrix(m4), k); }
  private fire(o: Foe, from: V3, dmg: number) { const c = this.c, v = c.flight.vel; a.copy(c.here).sub(from); const l = a.length(); if (l > 2600 || l < 60) return; a.addScaledVector(v, l / 700).normalize(); a.x += (Math.random() - 0.5) * 0.03; a.y += (Math.random() - 0.5) * 0.03; a.z += (Math.random() - 0.5) * 0.03; a.normalize(); c.ord.fire({ by: o.id, side: PIRATE_SIDE, kind: 'cannon', pos: b.copy(from).addScaledVector(a, 60).clone(), vel: V(), dir: a.clone(), damage: dmg, range: 3000, speed: 700, css: '#b48cff' }); }
  private blow(at: V3, most: number) { const busy = this.blows.map((q) => q.slot), slot = busy.includes(5) ? busy.includes(6) ? 7 : 6 : 5; if (busy.includes(slot)) return; this.blows.push({ at: at.clone(), r: 60, most, slot }); this.voice.pulse(0.25 + 0.75 * smoothstep(9000, 500, at.distanceTo(this.c.here))); for (let i = 0; i < 2; i++) this.sparks.fly(Spark.Ring, at, O, most / 1500, 80, most * 1.05, 0.55, 0.3, 1.5, a.copy(this.c.here).sub(at).normalize().add(b.randomDirection().multiplyScalar(0.3 + i * 0.5)).normalize()); }
  update(dt: number) {
    if (!this.yard.work()) return; const c = this.c, E = this.m.flock.events; this.yard.tick(c.time); for (let i = 0; i < 5; i++) E[i]!.kind = 0;
    for (const o of this.boats) {
      o.t += dt; o.ang += dt * 0.022 * (o.slot % 2 ? -1 : 1); const R = 3900 + 700 * Math.sin(o.t * 0.13 + o.slot); a.set(Math.cos(o.ang) * R, o.high + 500 * Math.sin(o.t * 0.21), Math.sin(o.ang) * R).add(this.m.mid).sub(o.pos); const l = a.length(); a.multiplyScalar(Math.min(0.3, (o.t < 6 ? 1500 : 190) / Math.max(l, 1))); o.vel.lerp(a, damp(0.8, dt)); o.pos.addScaledVector(o.vel, dt); this.face(o.quat, b.copy(this.m.mid).sub(o.pos).normalize().multiplyScalar(2).add(e.copy(c.here).sub(o.pos).normalize()), damp(0.5, dt)); o.body!.quaternion.copy(o.quat);
      const g = E[o.slot]!; g.kind = 1; g.at.set(0, 0, -150).applyQuaternion(o.quat).add(o.pos); g.reach = 3600; g.push = 1500; g.x = 0.4; g.y = 120; const near = smoothstep(9000, 1500, o.pos.distanceTo(c.here)); if (near > 0 && Math.random() < dt * 14 * near) this.sparks.fly(Spark.Glow, a.copy(g.at).add(b.randomDirection().multiplyScalar(420)).addScaledVector(e.set(0, 0, -1).applyQuaternion(o.quat), 380), O, 0.8, 9, 3, 1.4, 0.75, 0.2, undefined, 0, g.at);
      if ((o.pulse -= dt) < 1.1 && o.pulse > 0) c.ord.lamp(g.at, o.vel, '#9a6bff', 40 + 130 * (1.1 - o.pulse), 1.6); if (o.pulse < 0) { o.pulse = 9 + 3 * Math.random(); this.blow(g.at, 2600); }
      if ((o.gun -= dt) < 0) { o.gun = 1.1 + 0.8 * Math.random(); this.fire(o, a.set(o.slot % 2 ? 100 : -100, 50, -90).applyQuaternion(o.quat).add(o.pos).clone(), 9); }
      if (o.hull < o.hullMax * 0.5 && Math.random() < dt * 9) c.ord.puff(a.copy(o.pos).add(b.randomDirection().multiplyScalar(60)), o.vel, b.randomDirection().multiplyScalar(6), 0.7, 9, 48, 1.6, 0.7);
    }
    for (let i = this.blows.length - 1; i >= 0; i--) { const w = this.blows[i]!, was = w.r, g = E[w.slot]!, d = w.at.distanceTo(c.here); w.r += dt * 1500; g.kind = 2; g.at.copy(w.at); g.reach = w.most * 1.1; g.push = 5200 * (1 - w.r / w.most); g.x = w.r; g.y = 260; if (was < d && w.r >= d && w.r < w.most) this.onPulse(); if (w.r > w.most) { this.blows.splice(i, 1); g.kind = 0; } }
    if (this.boss) this.big(dt);
  }
  // ------------------------------------------------------------ the Fair Price
  come(at: V3, to: V3) {
    this.boss = true; this.broken = -1; this.age = 0; this.pos.copy(at); this.to.copy(to); m4.lookAt(at, to, UP); this.quat.setFromRotationMatrix(m4); this.hull = [this.yard.put('bow', this.pos), this.yard.put('stern', this.pos)]; this.flash(at, 2600);
    MAGNETS.forEach((l, i) => { const mesh = this.yard.mesh('magnet'); mesh.position.set(l[0], l[1], l[2]); this.hull[0]!.add(mesh); const o: Magnet = { id: `wild:swarm-m${i}`, name: 'Magnet', kind: 'The Fair Price', cls: 'station', pos: V(), vel: this.vel, radius: 105, side: PIRATE_SIDE, hull: 800, hullMax: 800, shield: 0, shieldMax: 0, hostile: true, l: V(l[0], l[1], l[2]), mesh, gun: 2 + i * 0.6, slot: i }; this.magnets.push(o); this.list.push(o); }); this.set();
  }
  private set() { for (const o of this.hull) o.quaternion.copy(this.quat); for (const g of this.magnets) g.pos.copy(g.l).applyQuaternion(this.quat).add(this.pos); }
  get mouth() { return a.set(0, 0, -820).applyQuaternion(this.quat).add(this.pos); }
  axis(out: V3) { return out.set(0, 0, 1).applyQuaternion(this.quat); }
  private big(dt: number) {
    const c = this.c, E = this.m.flock.events; this.age += dt;
    if (this.broken < 0) {
      this.face(this.quat, a.copy(c.here).sub(this.pos), damp(this.magnets.length ? 0.1 : 0.02, dt)); a.set(0, 0, -1).applyQuaternion(this.quat).multiplyScalar(smoothstep(3500, 7000, this.pos.distanceTo(c.here)) * 160); this.vel.lerp(a, damp(0.4, dt)); this.pos.addScaledVector(this.vel, dt); this.set();
      for (const g of this.magnets) { const w = E[g.slot]!; w.kind = 1; w.at.copy(g.pos); w.reach = 3000; w.push = 700; w.x = 0.12; w.y = 0; g.mesh.rotation.z += dt * 1.4; if (this.age > 7 && (g.gun -= dt) < 0) { g.gun = 1.9 + Math.random(); this.fire(g, g.pos.clone(), 7); } if (Math.random() < dt * 5) c.ord.lamp(b.randomDirection().multiplyScalar(100).add(g.pos), O, '#a37bff', 60, 2.5); }
      if (this.magnets.length && (this.pulseT -= dt) < 0) { this.pulseT = 11; this.blow(this.mouth.clone(), 5200); }
      return;
    }
    this.broken += dt; const t = this.broken; this.hull.forEach((o, i) => { const s = i ? 1 : -1; o.quaternion.copy(this.quat).multiply(q0.setFromAxisAngle(a.set(1, 0.3, 0).normalize(), s * (0.02 * t + 0.002 * t * t))); for (const k of o.children) { k.userData.home ??= k.position.clone(); k.position.copy(k.userData.home as V3).add(b.set(0, -6 * t, s * (20 * t + 3 * t * t))); } });
    if ((this.boom -= dt) < 0 && t < 13) { this.boom = t < 4 ? 0.12 : 0.4; const s = Math.random() < 0.5 ? -1 : 1; a.set((Math.random() - 0.5) * 760, (Math.random() - 0.5) * 760, s * (20 * t + 700 * Math.random())).applyQuaternion(this.quat).add(this.pos); c.ord.blast(a, O, 40 + 80 * Math.random(), 0.7); for (let i = 0; i < 6; i++) this.sparks.fly(Spark.Glow, a, b.randomDirection().multiplyScalar(300 + 500 * Math.random()), 2.5, 16, 5, 1.6, 0.9, 0.25, undefined, 0.6); }
    if (t > 15) { for (const s of [-1, 1]) c.ord.reactor(a.set(0, 0, s * 900).applyQuaternion(this.quat).add(this.pos).clone(), O, 300); this.clearBoss(); }
  }
  split() { this.broken = 0; const c = this.c; c.ord.reactor(this.pos, O, 240); c.shake(1.4); c.audio.boom(400, 1); for (let i = 0; i < 90; i++) this.sparks.fly(Spark.Glow, a.copy(this.pos).add(b.randomDirection().multiplyScalar(300)), b.randomDirection().multiplyScalar(500 + 1500 * Math.random()), 3 + 2 * Math.random(), 26, 8, 1.8, 1, 0.3, undefined, 0.5); }
  struck(id: string, dmg: number) {
    const i = this.list.findIndex((q) => q.id === id), o = this.list[i]; if (!o || o.hull <= 0) return; o.hull -= dmg; if (o.hull > 0) return; o.hull = 0; this.list.splice(i, 1); const c = this.c; c.ord.explode(o.pos, o.vel, o.radius * 0.8); c.shake(0.4); for (let k = 0; k < 60; k++) this.sparks.fly(Spark.Glow, a.copy(o.pos).add(b.randomDirection().multiplyScalar(60)), b.randomDirection().multiplyScalar(200 + 700 * Math.random()), 2 + 2 * Math.random(), 14, 4, 1.7, 0.95, 0.28, undefined, 0.7);
    const h = this.boats.indexOf(o as Harvester); if (h >= 0) { this.boats.splice(h, 1); (o as Harvester).body?.removeFromParent(); this.onKill('harvester', this.boats.length); } else { const g = this.magnets.indexOf(o as Magnet); if (g >= 0) { this.magnets.splice(g, 1); (o as Magnet).mesh.visible = false; this.onKill('magnet', this.magnets.length); } }
  }
  gap(p: V3, open: boolean) { let g = 1e9; for (const o of this.boats) { const f = p.distanceTo(o.pos) - 170; g = Math.min(g, f > 200 ? f : o.gap!(p)); } if (this.boss && this.broken < 0 && !open) { const f = p.distanceTo(this.pos) - 1300; if (f > 200) g = Math.min(g, f); else { a.set(0, 0, -800).applyQuaternion(this.quat).add(this.pos); e.set(0, 0, 780).applyQuaternion(this.quat).add(this.pos); g = Math.min(g, offSafe(p, a, e) - 470); } } return g; }
  private clearBoss() { for (const o of this.hull) o.removeFromParent(); this.hull = []; this.boss = false; }
  /** Everybody goes home. */
  clear() { for (const o of this.boats) o.body?.removeFromParent(); this.boats.length = 0; this.magnets.length = 0; this.list.length = 0; this.blows.length = 0; this.clearBoss(); for (const g of this.m.flock.events) g.kind = 0; for (const r of this.raised) this.c.traffic?.remove(r.id); this.raised.length = 0; }
  dispose() { this.clear(); this.yard.dispose(); void clamp; }
}
const p0 = V(), p1 = V();
const offSafe = (p: V3, x: V3, y: V3) => off(p, p0.copy(x), p1.copy(y));
export type { Shot };
