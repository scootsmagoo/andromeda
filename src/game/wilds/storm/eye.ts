import * as THREE from 'three';
import { clamp, lerp } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import type { Bolt } from '../../../render/wilds/storm-bolts';
import type { P3 } from '../../../render/wilds/storm-field';
import { ARM, COIL, HEART, Lot, coil, works, type Gloom, type Ray } from '../../../render/wilds/storm-things';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';
import type { Weather } from './weather';
import { along } from './weather';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const HOT = [1, 0.32, 0.2] as const, OPEN = 9, BIG = 1.7, COIL_HULL = 420, HEART_HULL = 1000, SHIELD = 900;
export type EyeState = 'asleep' | 'coils' | 'heart' | 'pull' | 'throw' | 'dead';
export interface EyeHooks { hurt(n: number, from: V3): void; say(k: 'eye' | 'open' | 'shield' | 'saved' | 'pull'): void; won(): void; ray: Ray; /** Somewhere outside from which each buoy throws. */ rods: V3[]; push: V3 }
type Part = Foe & { open: number; i: number };
/** The engine in the middle of it all, and the taking apart of it. */
export class Eye {
  state: EyeState = 'asleep'; readonly at: V3; readonly foes: Part[] = []; private body: Floating; private hull: Lot; private coils: Lot; private spin = 0; private t = 0; private next = 3; private balls: Part[] = []; private ballAt = 6; private beams: Bolt[] = []; private sweep = 0; private hot = 0; private hot2 = 0; private lay = 0;
  private q = new THREE.Quaternion(); private q1 = new THREE.Quaternion(); private p = V(); private o = V(); private l = V(); private n = 0; private rayT = -1; private rayFrom = V(); private tilt = 0; private pullT = 0; private crowd = 0; private cut = -1; shots = 0;
  constructor(private c: WildCtx, private w: Weather, g: Gloom, private on: EyeHooks) {
    this.at = w.out({ x: 0, y: 1.6, z: 0 }); this.body = new Floating(c.world, this.at); c.world.scene.add(this.body);
    this.hull = new Lot(g, works(), 1); this.coils = new Lot(g, coil(), 4); this.body.add(this.hull.mesh, this.coils.mesh); this.hull.look(0, 0, 1, 0.3, 0.45);
    for (let i = 0; i < 4; i++) { this.foes.push({ id: `wild:storm-coil-${i}`, pos: V(), vel: V(), radius: 190 * BIG, side: 99, name: 'Coil', kind: 'part of the engine', hull: COIL_HULL, hullMax: COIL_HULL, shield: SHIELD, shieldMax: SHIELD, hostile: true, open: 0, i }); this.coils.look(i, 0, 1, 0.1 + i * 0.2, 0.4); }
    this.foes.push({ id: 'wild:storm-heart', pos: this.at.clone(), vel: V(), radius: HEART * BIG * 1.05, side: 99, name: 'Heart of the storm', kind: 'part of the engine', hull: 0, hullMax: HEART_HULL, shield: SHIELD, shieldMax: SHIELD, hostile: true, open: 0, i: 4 });
    for (let i = 0; i < 3; i++) { const b: Part = { id: `wild:storm-ball-${i}`, pos: V(), vel: V(), radius: 46, side: 99, name: 'Ball lightning', kind: 'chases your ship', hull: 0, hullMax: 45, shield: 0, shieldMax: 1, hostile: true, open: 0, i: 5 + i }; this.balls.push(b); this.foes.push(b); }
    this.pose(0);
  }
  get heart() { return this.foes[4]!; }
  get coilsLeft() { let n = 0; for (let i = 0; i < 4; i++) if (this.foes[i]!.hull > 0) n++; return n; }
  get far() { return this.c.here.distanceTo(this.at); }
  get busy() { return this.state === 'throw'; }
  /** The nearest thing here that lightning is any use against. */
  get aim(): Part | null { if (this.state === 'heart') return this.far < 5200 ? this.heart : null; if (this.state !== 'coils') return null; let o: Part | null = null, d = 4600, f = this.p.set(0, 0, -1).applyQuaternion(this.c.flight.quat); for (let i = 0; i < 4; i++) { const c = this.foes[i]!; if (c.hull <= 0) continue; const to = this.o.copy(c.pos).sub(this.c.here), L = to.length(), s = L * (1.5 - 0.5 * to.dot(f) / Math.max(L, 1)); if (s < d) { d = s; o = c; } } return o; }
  begin() { if (this.state !== 'asleep') return; this.state = 'coils'; this.t = 0; this.next = 4; this.on.say('eye'); this.w.sounds.moan(0.5); }
  /** Taken up again from part of the way through. */
  resume() { this.t = 0; this.next = 4; this.ballAt = 9; for (const b of this.balls) b.hull = 0; if (this.state === 'heart') this.stopBeams(); this.sweep = 0; }
  end() { this.state = 'dead'; for (const f of this.foes) f.hull = 0; this.stopBeams(); this.hull.look(0, 0, 0, 0.3, 0.95); this.pose(0); }
  private tip(i: number, o = V()) { const a = this.spin + (i * Math.PI) / 2; return o.set(Math.cos(a) * ARM * BIG, (COIL - 20) * BIG, -Math.sin(a) * ARM * BIG).applyQuaternion(this.q1).add(this.at); }
  private pose(dt: number) {
    const live = this.state !== 'dead'; this.spin += dt * (live ? 0.035 + 0.02 * (4 - this.coilsLeft) : 0.006); if (!live) this.tilt = Math.min(0.42, this.tilt + dt * 0.012); this.q1.setFromAxisAngle(this.l.set(0.8, 0, 0.6), this.tilt);
    this.q.setFromAxisAngle(UP, this.spin).premultiply(this.q1); this.hull.put(0, this.l.set(0, 0, 0), this.q, BIG);
    for (let i = 0; i < 4; i++) { const f = this.foes[i]!, a = this.spin + (i * Math.PI) / 2; this.q.setFromAxisAngle(UP, a).premultiply(this.q1); this.coils.put(i, this.l.set(0, 0, 0), this.q, f.hull > 0 ? BIG : 1e-3); f.pos.set(Math.cos(a) * ARM * BIG, 130 * BIG, -Math.sin(a) * ARM * BIG).applyQuaternion(this.q1).add(this.at); }
  }
  /** Lightning from the ship into one of them. */
  zap(f: Part, big = 1) {
    const c = this.c; f.shield = 0; const was = f.open > 0; f.open = OPEN; if (was || big > 1) this.hit(f, 190 * big); c.ord.shieldHit(f, f.pos, 1.6, '#ffffff'); if (this.shots++ < 1) this.on.say('open');
    // It runs on into any balls about.
    for (const b of this.balls) if (b.hull > 0 && b.pos.distanceTo(f.pos) < 2600) { this.w.hit(f.pos, b.pos, { width: 9, quiet: true }); this.pop(b); }
  }
  struck(id: string, n: number, mine: boolean) { const f = this.foes.find((q) => q.id === id); if (!f || !mine) return; if (f.i > 4) { f.hull -= n; if (f.hull <= 0) this.pop(f); return; } if (f.open > 0) this.hit(f, n); else { f.shield = Math.max(SHIELD * 0.25, f.shield - n); if ((this.n = (this.n + 1) % 26) === 1) this.c.say('Its shield holds against guns', 'Throw lightning at it first, then shoot', true); } }
  private hit(f: Part, n: number) {
    if (f.hull <= 0 || (f.i === 4 && this.state !== 'heart')) return; const c = this.c; f.hull -= n;
    if (f.i < 4) { if (f.hull > 0) return; f.hull = 0; c.ord.reactor(f.pos.clone(), V(), 190); c.shake(0.9); this.w.flash(f.pos, f.pos, 9, 4, HOT); this.w.boom(f.pos.distanceTo(c.here), 1.3); this.w.sounds.wake(); const left = this.coilsLeft; if (left) c.say(`Coil destroyed`, left > 1 ? `${left} left` : 'One left'); else this.bare(); this.next = 3.5; return; }
    if (f.hull < HEART_HULL * 0.5 && this.rayT < 0) { f.hull = Math.max(f.hull, HEART_HULL * 0.42); f.open = 0; f.shield = SHIELD; this.big(); }
    if (f.hull <= 0) { f.hull = 1; this.last(); }
  }
  private bare() { const c = this.c; this.state = 'heart'; this.t = 0; this.next = 5; const h = this.heart; h.hull = HEART_HULL; h.shield = SHIELD; c.announce('The heart is open', 'Throw lightning into it, then shoot. Keep clear of the sweeping arcs.', 6); c.ord.blast(this.at.clone(), V(), 500, 2); c.shake(1); this.w.sounds.moan(1); this.shove(700); }
  /** One meant to finish it. Somebody has other ideas. */
  private big() { this.rayT = 0; this.stopBeams(); this.sweep = -7; this.next = 12; const h = this.c.here; this.rayFrom.copy(h).sub(this.at).setLength(6500).applyAxisAngle(UP, 0.9).add(this.at); this.rayFrom.y += 5200; this.on.say('shield'); this.w.warn(this.at, h.clone().addScaledVector(this.o.copy(h).sub(this.at).normalize(), 2500), 4.2, 'show', { rgb: HOT, width: 46 }); }
  private last() { this.state = 'pull'; this.pullT = 0; this.stopBeams(); for (const b of this.balls) b.hull = 0; this.w.clear(); this.heart.open = 0; this.heart.shield = SHIELD; this.heart.hostile = false; this.on.say('pull'); this.w.sounds.moan(1); }
  private stopBeams() { for (const b of this.beams) this.w.bolts.stop(b); this.beams.length = 0; }
  private shove(k: number) { const d = this.o.copy(this.c.here).sub(this.at); if (d.lengthSq() < 1) d.set(1, 0, 0); this.on.push.addScaledVector(d.normalize(), k); }
  private pop(b: Part) { b.hull = 0; this.c.ord.blast(b.pos.clone(), V(), 26, 1); this.w.flash(b.pos, b.pos, 3, 0.8); for (let i = 0; i < 4; i++) { const c = this.foes[i]!; if (c.hull > 0 && c.pos.distanceTo(b.pos) < 900) { this.w.hit(b.pos, c.pos, { width: 8, quiet: true }); this.zap(c); } } }
  /** Everything it has been given, all at once. */
  loose() {
    const c = this.c, f = c.flight; if (this.state !== 'pull' || this.pullT < 5) return; this.state = 'throw'; this.cut = 0; this.w.held = 0; f.vel.set(0, 0, 0); f.throttle = 0; this.w.sounds.loosed(1.6); c.shake(1.2);
    for (let i = 0; i < 3; i++) this.w.hit(f.pos.clone().addScaledVector(this.o.set(i - 1, 0.3 * i, 0), 12), this.at.clone().add(V((i - 1) * 160, 120 - i * 120, 40)), { width: 24 - i * 6, power: 7, arms: 1.3, life: 2.2, quiet: i > 0, size: 1.6 });
  }
  /** Where to look from while it goes. */
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    if (this.state !== 'throw' || this.cut < 0) return null; const me = this.c.flight.pos, d = this.o.copy(this.at).sub(me), L = Math.max(d.length(), 1); d.divideScalar(L); const s = this.l.crossVectors(d, UP); if (s.lengthSq() < 1e-3) s.set(1, 0, 0); s.normalize(); const k = clamp(this.cut / 6, 0, 1);
    pos.copy(me).addScaledVector(d, -260 - 700 * k).addScaledVector(s, 170 + 500 * k).addScaledVector(UP, 70 + 260 * k); quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, this.p.copy(this.at).lerp(me, 0.15), UP)); return 62;
  }
  private won() { if (this.cut < 0) return; this.cut = -1; this.end(); this.hot = 0; this.on.won(); }
  update(dt: number) {
    const c = this.c, w = this.w, here = c.here; this.t += dt; this.pose(dt); this.hot2 += dt; if (this.state === 'dead') return; const inside = this.far < 11.5e3;
    for (const f of this.foes) if (f.i < 5 && f.open > 0) { f.open -= dt; f.shield = 0; if (f.open <= 0) f.shield = f.shieldMax; else if (Math.random() < dt * 9) { const a = this.p.copy(f.pos).add(this.o.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(f.radius * 2.6)); c.ord.hullHit(a, UP, 5); } } else if (f.i < 5) f.shield = Math.min(f.shieldMax, f.shield + dt * 160);
    if (this.state === 'throw') {
      this.cut += dt; if (this.cut > 0.7 && this.cut - dt <= 0.7) { c.ord.reactor(this.at.clone(), V(), 900); for (let i = 0; i < 5; i++) c.ord.later(0.25 + i * 0.4, this.at.clone().add(V((Math.random() - 0.5) * 1600, (Math.random() - 0.5) * 2600, (Math.random() - 0.5) * 1600)), V(), (p, v) => c.ord.blast(p, v, 260, 1.4)); w.flash(this.at, this.at, 30, 9, [1, 0.95, 0.9], [0, 0.5, 1.0, 1.5]); }
      if (this.cut > 6.2 || (this.cut > 1.2 && (c.input.pressed('Space') || c.input.pressed('Escape') || c.input.pressed('Enter')))) this.won(); return;
    }
    if (this.state === 'asleep') { this.glow(); return; }
    if (this.state === 'pull') { this.pullT += dt; if (this.pullT > 1 && this.pullT - dt <= 1) for (const r of this.on.rods) w.warn(r, here, 3.6, 'show', { width: 11 }); for (const s of w.strikes) if (s.kind === 'show') { s.b.copy(here); if ((this.lay -= dt) < 0) { this.lay = 0.1; for (const q of w.strikes) w.bolts.move(q.thread, q.a.clone().sub(c.at), here.clone().sub(c.at)); } } if (this.pullT > 5 && this.pullT - dt <= 5) { w.held = 3; w.sounds.caught(4); c.combat.shield = c.deals.stats.shield; } this.glow(); return; }
    if (!inside) { this.glow(); return; }
    // The big one, and who gets in front of it.
    if (this.rayT >= 0 && this.rayT < 13) this.guard(dt);
    if ((this.next -= dt) < 0 && c.flying) this.throwOne();
    const want = this.state === 'heart' ? 3 : 4 - this.coilsLeft; if (want > 0 && (this.ballAt -= dt) < 0) { const b = this.balls.find((q, i) => q.hull <= 0 && i < want); this.ballAt = 5; if (b) { const i = Math.floor(Math.random() * 4), f = this.foes[i]!; b.pos.copy(f.hull > 0 ? f.pos : this.at).add(this.o.set(0, 700, 0)); if (f.hull <= 0) b.pos.addScaledVector(this.o.copy(here).sub(this.at).normalize(), 900); b.vel.set(0, 60, 0); b.hull = b.hullMax; } }
    for (const b of this.balls) if (b.hull > 0) {
      const to = this.o.copy(here).sub(b.pos), d = Math.max(to.length(), 1); b.vel.addScaledVector(to, (dt * 520) / d); b.vel.x += Math.sin(c.time * 1.7 + b.i) * dt * 120; b.vel.y += Math.cos(c.time * 1.3 + b.i * 2) * dt * 120; b.vel.clampLength(0, 430); b.pos.addScaledVector(b.vel, dt);
      if (d < 75) { this.pop(b); this.on.hurt(18, b.pos); c.shake(0.5); }
    }
    if (this.state === 'heart') { this.arcs(dt); this.crowd = this.far < 1700 ? this.crowd + dt : 0; if (this.crowd > 5) { this.crowd = 0; this.shove(900); w.hit(this.at, here, { width: 14, rgb: HOT, power: 5 }); this.on.hurt(14, this.at); } } this.glow();
  }
  private guard(dt: number) {
    const c = this.c, r = this.on.ray, t0 = this.rayT; this.rayT += dt; const t = this.rayT, stand = this.p.copy(c.here).sub(this.at); const L = Math.max(stand.length(), 1); stand.multiplyScalar(Math.max(0.3, 1 - 900 / L)).add(this.at); r.seen = true;
    if (t < 4.6) { const k = clamp(t / 3.9, 0, 1), s = k * k * (3 - 2 * k); r.pos.copy(this.rayFrom).lerp(stand, s); } else { r.pos.y += dt * 160 * (t - 4.6); r.pos.addScaledVector(this.o.copy(c.here).sub(this.at).normalize().applyAxisAngle(UP, 1.4), dt * 330); }
    const face = t < 4.6 ? this.o.copy(this.at).sub(r.pos) : this.o.copy(c.here).sub(this.at).applyAxisAngle(UP, 1.4); face.y *= 0.2; if (face.lengthSq() < 1) face.set(0, 0, 1); this.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.l.set(0, 0, 0), face.normalize(), UP)); if (t0 === 0) r.quat.copy(this.q); r.quat.slerp(this.q, Math.min(1, dt * 1.6));
    if (t > 4.15 && t0 <= 4.15) { this.w.hit(this.at, r.pos, { rgb: HOT, width: 50, power: 8, life: 1.3, size: 1.5 }); c.shake(1); this.w.sounds.moan(1); }
    if (t > 5.6 && t0 <= 5.6) this.on.say('saved'); r.update(c.time * 1.1, t > 4.1 ? 1.5 : 0.5, t > 4.15 ? (t - 4.15) * 0.7 : -1);
  }
  private throwOne() {
    const c = this.c, w = this.w, left = this.coilsLeft, from = V(); if (this.state === 'heart') from.copy(this.at).add(this.o.set(0, this.n++ % 2 ? 1900 * BIG : -1900 * BIG, 0)); else { let i = Math.floor(Math.random() * 4); for (let k = 0; k < 4 && this.foes[i]!.hull <= 0; k++) i = (i + 1) % 4; this.tip(i, from); }
    // Where the ship will be, near enough: getting on the line is a nudge, and so is getting off it.
    const wait = this.state === 'heart' ? 2.7 : 3.4 - 0.2 * (4 - left), to = c.here.clone().addScaledVector(c.flight.vel, wait * 0.85).add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(500)), d = to.clone().sub(from), L = Math.max(d.length(), 1); d.divideScalar(L);
    w.warn(from, to.addScaledVector(d, 3000), wait, 'aimed', { hurt: 24, rgb: this.state === 'heart' ? HOT : w.bolt, width: 26 }); this.next = (this.state === 'heart' ? 4.6 : 5.2 - 0.45 * (4 - left)) + Math.random();
  }
  private arcs(dt: number) {
    const c = this.c; if (this.rayT >= 0 && this.rayT < 7) return; this.sweep += dt; if (this.sweep < 4) return; const live = this.sweep > 6.5; this.hot -= dt; this.lay -= dt; const a = this.sweep * 0.13, R = 8600;
    const end = (i: number, o: V3) => { const b = a + i * Math.PI; return o.set(Math.cos(b) * R, Math.sin(this.sweep * 0.11 + i) * 1500, Math.sin(b) * R).add(this.at); };
    if (!this.beams.length) { for (let i = 0; i < 2; i++) this.beams.push(this.w.bolts.add({ a: this.at.clone().sub(c.at), b: end(i, V()).sub(c.at), width: 8, rgb: HOT, thread: true, power: 2 })); this.lay = 0.2; }
    if (this.lay < 0) { this.lay = 0.09; for (let i = 0; i < 2; i++) { const b = this.beams[i]!; if (live && b.spec.thread) { this.w.bolts.stop(b); this.beams[i] = this.w.bolts.add({ a: this.at.clone().sub(c.at), b: end(i, V()).sub(c.at), width: 26, rgb: HOT, hold: true, arms: 0.5, jag: 0.55, power: 4.5 }); if (!i) this.w.sounds.loosed(0.8); } else this.w.bolts.move(b, this.o.copy(this.at).sub(c.at), end(i, this.p).sub(c.at)); } }
    if (live && this.hot <= 0) for (let i = 0; i < 2; i++) { along(this.at, end(i, this.p), c.here, this.o); const d = this.o.distanceTo(c.here); if (d < 170) { this.hot = 1.6; this.on.hurt(26, this.o.clone()); c.shake(0.8); this.w.sounds.loosed(0.7); this.on.push.add(this.l.copy(c.here).sub(this.o).setLength(500)); } }
  }
  /** Coils, balls, and the light at the middle of it. */
  private glow() {
    const L = this.w.lamps, B = this.w.bolt, t = this.c.time; if (this.far > 30e3) return; const h = this.state === 'heart' || this.state === 'pull', beat = 0.8 + 0.2 * Math.sin(t * (h ? 9 : 4)), k = (h ? 1.5 : 0.8) * beat; L.add(this.at, HEART * BIG * 2.6, (h ? 1.5 : B[0]) * k, (h ? 0.7 : B[1]) * k, (h ? 0.6 : B[2]) * k, 0.31);
    for (let i = 0; i < 4; i++) { const f = this.foes[i]!; if (f.hull <= 0) continue; const o = f.open > 0; L.add(this.tip(i, this.p), o ? 260 : 420, o ? 0.7 : B[0] * 2 * beat, o ? 0.3 : B[1] * 2 * beat, o ? 0.1 : B[2] * 2 * beat, 0.1 + i * 0.17); }
    for (const b of this.balls) if (b.hull > 0) L.add(b.pos, 210, B[0] * 1.7, B[1] * 1.7, B[2] * 1.7, 0.5 + b.i * 0.07);
  }
  /** How bright the eye is, and how white the world. */
  get blaze() { return this.state === 'dead' ? 0 : this.state === 'throw' ? 1.6 : this.state === 'heart' || this.state === 'pull' ? 1.2 : 0.8; }
  /** Metres to anything solid. */
  gap(p: V3): number {
    const q = this.l.copy(p).sub(this.at), far = q.length(); if (far > 5500) return far - 4000; if (this.tilt) q.applyQuaternion(this.q.copy(this.q1).invert()); const r = Math.hypot(q.x, q.z) / BIG, y = Math.abs(q.y) / BIG, cyl = (R: number, a: number, b: number) => { const dr = r - R, dy = Math.max(a - y, y - b); return Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) + Math.min(Math.max(dr, dy), 0); };
    let g = Math.min(cyl(470, 0, 330), cyl(570, 330, 640), cyl(225, 640, 1240), cyl(90, 1240, 1720), cyl(26, 1720, 2150), Math.hypot(r - 820, y) - 80);
    if (r > 700 && r < 2200) for (let i = 0; i < 4; i++) { if (this.foes[i]!.hull <= 0) continue; const a = this.spin + (i * Math.PI) / 2, c = Math.cos(a), s = -Math.sin(a), x = (q.x * c + q.z * s) / BIG, z = (-q.x * s + q.z * c) / BIG, yy = q.y / BIG; g = Math.min(g, Math.hypot(Math.max(Math.hypot(x - ARM, z) - 118, 0), Math.max(-210 - yy, yy - COIL, 0)), Math.hypot(Math.max(860 - x, x - ARM, 0), yy, z) - 60); }
    return g * BIG;
  }
  wall(from: V3, dir: V3, range: number): number { if (this.p.copy(from).sub(this.at).length() - range > 4200) return Infinity; let t = 0; const q = this.o; for (let i = 0; i < 22; i++) { const g = this.gap(q.copy(from).addScaledVector(dir, t)); if (g < 3) return t; t += g; if (t > range) return Infinity; } return Infinity; }
  /** Words for the corner of the eye: how it stands. */
  get tally(): string { if (this.state === 'coils') return `Coils left: ${this.coilsLeft}`; if (this.state === 'heart') return `Heart: ${Math.ceil((this.heart.hull / HEART_HULL) * 100)}%`; return ''; }
  dispose() { this.stopBeams(); this.body.removeFromParent(); this.hull.dispose(); this.coils.dispose(); }
}
export const eyeStand = (p: P3, k: number): P3 => ({ x: p.x * k, y: lerp(p.y, 1.6, 0.4), z: p.z * k });
