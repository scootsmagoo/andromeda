import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Shot } from '../../../render/ordnance';
import { DOOR, HOUSE, ROAD } from '../../../render/wilds/swarm-figures';
import { calmMood } from '../../../render/wilds/swarm-rig';
import { Murmur, type ShapeId, type Shown } from '../../../render/wilds/swarm-murmur';
import { Ribbons, Spark, Sparks } from '../../../render/wilds/whales-road';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Trail, Watch } from './lead';
import { Raid, WARD } from './raid';
import { Voice } from './voice';
import { BOSS, GIRL, LINES } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), d0 = V(), UP = V(0, 1, 0), O = V(), Z = V(0, 0, 1), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), HALF = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
/** meet: fly in. hand: touch it. bird: fly beside it. echo: show it something. tag: catch the horse. city: find who is hiding. raid: the harvesters. leave: who went away. map: draw the road. dragon: the big ship. face, door: the last picture. after: friends. */
type Stage = 'meet' | 'hand' | 'bird' | 'echo' | 'tag' | 'city' | 'raid' | 'leave' | 'map' | 'dragon' | 'face' | 'door' | 'after';
const ORDER: readonly Stage[] = ['meet', 'hand', 'bird', 'echo', 'tag', 'city', 'raid', 'leave', 'map', 'dragon', 'face', 'door', 'after'];
interface Film { t: number; len: number; see(t: number, pos: V3, look: V3): number; skip?: () => void }
const GOLD = '#ffd76a', PALM = [0, 3.5, 0.75] as const, ASKED: readonly { id: ShapeId; name: string }[] = [{ id: 'ship', name: 'your ship' }, { id: 'horse', name: 'the horse' }, { id: 'map', name: 'the map' }, { id: 'city', name: 'the town' }, { id: 'dragon', name: 'a dragon' }, { id: 'bird', name: 'the bird' }, { id: 'face', name: 'her face' }, { id: 'door', name: 'the house' }, { id: 'hand', name: 'her hand' }];
/** Where the small light hides, on the town's own ground. The last is the house. */
const HIDES = [[-2.9, 1.5, 3.1], [2.7, 0.8, -2.9], [HOUSE[0], 0.55, HOUSE[2] + 0.75]] as const;

class Swarm implements Wonder {
  ready = false; readonly m: Murmur; readonly voice: Voice; readonly sparks: Sparks; private ribbon: Ribbons; readonly raid: Raid; stage: Stage; private t = 0; private step = 0; private film: Film | null = null; private due: { at: number; run(): void }[] = []; private act0: { label: string; do(): void } | null = null;
  private trail = new Trail(170, 60); private watch: Watch | null = null; /** How far in among them the ship is, and how well it is going along with them. */ private deep = 0; private rush = 0; private warm = 0; private heading = V(0, 0, -1); private flapT = 0;
  // Something that runs about: the bird and the horse.
  private runAt = V(); private runDir = V(1, 0, 0); private runV = 0; private beat = 0; private ring = V(); private ringT = 0; private dodge = 0; private got = 0; private clock = 0; private goT = 0; private besides = 0;
  // The town, the map.
  private light = V(); private peepT = 0; private hid = 0; private heat = 0; private road = 0; private racing = false; private raceT = 0;
  // Fighting.
  shield = 1; private cool = 0; private spear: { t: number; to: V3; foe: { pos: V3; hull: number; id: string } | null; from: V3 } | null = null; private wave = 0; private waveT = 0; private falls = 0; private bite = 0; private gape = 0; private told = new Set<string>(); private through = false;
  /** Seconds after the end in which nobody rings up. */ private hushed = 0;
  private greeted = false; private pick = 0; private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; private marked = { key: 'swarm-1', pos: V(), label: '', sub: '', css: GOLD, edge: true };
  constructor(readonly c: WildCtx) {
    this.m = new Murmur(c.world, c.at, c.spot.seed, () => c.group); this.voice = new Voice(c.audio); this.sparks = new Sparks(c.world, c.world.tier === 'least' ? 360 : 640); this.ribbon = new Ribbons(c.world, 1, 150); this.raid = new Raid(c, this.m, this.sparks, this.voice);
    let s: Stage = 'meet'; for (const o of ORDER) if (c.has(o)) s = ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(o) + 1)]!; if (c.has('over')) s = 'after'; this.stage = s; this.warm = ORDER.indexOf(s) / 12;
    const all: ShapeId[] = ['hand', 'bird', 'line', 'horse', 'city', 'wings', 'people', 'map', 'dragon', 'face', 'door', 'ship'], first = { meet: 0, hand: 0, bird: 1, echo: 2, tag: 3, city: 4, raid: 5, leave: 6, map: 7, dragon: 8, face: 9, door: 10, after: 11 }[s]; this.m.study([...all.slice(first), ...(s === 'after' ? all.slice(0, first) : [])]);
    this.raid.onKill = (w, left) => this.killed(w, left); this.raid.onPulse = () => { c.shake(0.7); this.voice.hurt(0.8); if (this.fighting) { this.shield = Math.max(0, this.shield - 0.3); if (this.shield <= 0) c.hurt(9, this.raid.nearest?.pos ?? this.raid.pos); } }; this.trail.lay(c.here, V(0, 0, -1).applyQuaternion(c.flight.quat));
  }
  private get fighting() { return this.stage === 'raid' || this.stage === 'dragon'; }
  private go(s: Stage) { if (this.stage !== 'after' && s !== 'after') this.c.done(this.stage); this.stage = s; this.t = 0; this.step = 0; this.got = 0; this.warm = Math.max(this.warm, ORDER.indexOf(s) / 12); }
  private later(at: number, run: () => void) { this.due.push({ at, run }); }
  private shoot(len: number, see: Film['see'], skip?: () => void) { this.film = { t: 0, len, see, skip }; }
  private once(k: string) { if (this.told.has(k)) return false; this.told.add(k); return true; }

  // ------------------------------------------------------------ every frame

  update(dt: number, c: WildCtx) {
    const m = this.m, f = c.flight; this.ready = true; this.t += dt; this.act0 = null; for (let i = this.due.length - 1; i >= 0; i--) { const q = this.due[i]!; if ((q.at -= dt) <= 0) { this.due.splice(i, 1); q.run(); } }
    if (dt > 0) { a.set(0, 0, -1).applyQuaternion(f.quat); this.heading.lerp(a, damp(3, dt)); } this.trail.feed(c.here); this.sparks.begin(dt, c.cam); this.raid.update(dt);
    // The cloud goes round its own place, and comes a little way to meet people it likes.
    a.set(Math.sin(c.time * 0.031) * 3200, Math.sin(c.time * 0.047) * 1500, Math.cos(c.time * 0.027) * 3200).add(c.at); if (c.within && this.warm > 0.1 && !m.shape) a.lerp(c.here, 0.35); if (m.shape && !this.fighting) a.copy(m.at).addScaledVector(b.copy(m.at).sub(c.here).normalize(), 4200); // The first time, it comes out to look: a wave twenty kilometres wide, pouring out beside the world it hangs over, where the sky is dark, towards whoever has just turned up.
    if (this.stage === 'meet' && this.step === 0 && c.far > 12e3 && c.far < 75e3) { b.copy(c.here).sub(c.at); const l = b.length(); a.copy(c.at).addScaledVector(b, Math.max(0, l - 20e3) / l); c0.crossVectors(b, d0.copy(c.world.nearest.pos).sub(c.here)); if (c0.lengthSq() < 1) c0.set(1, 0, 0); a.addScaledVector(c0.normalize(), 1900).addScaledVector(d0.set(0, 1, 0).applyQuaternion(c.flight.quat), 2300); if (this.t < 0.4) { m.mid.copy(a); m.flock.fresh(); } else m.mid.lerp(a, damp(0.5, dt)); m.body.setScalar(7000); m.plump = 1 + 1.7 * smoothstep(6e3, 15e3, c.here.distanceTo(m.mid)); } else { m.plump += (1 - m.plump) * damp(1, dt); m.mid.lerp(a, damp(0.35, dt)); m.body.setScalar(lerp(m.body.x, 11000, damp(0.3, dt))); }
    // Nothing begins until they are here to see it.
    const idle = !c.within && this.step === 0 && this.stage !== 'meet' && this.stage !== 'after'; if (!idle) switch (this.stage) { case 'meet': this.meet(); break; case 'hand': this.hand(dt); break; case 'bird': this.bird(dt); break; case 'echo': this.echo(dt); break; case 'tag': this.tag(dt, 3); break; case 'city': this.city(dt); break; case 'raid': this.fight(dt); break; case 'leave': this.leave(); break; case 'map': this.map(dt); break; case 'dragon': this.dragon(dt); break; case 'face': this.face(dt); break; case 'door': this.door(dt); break; default: this.after(dt); }
    if (this.fighting) this.arms(dt); else if (m.shape && m.shape !== 'line' && !this.film && c.flying) this.upright(dt);
    // Among them.
    const near = Math.exp(-((Math.max(0, c.here.distanceTo(m.shape ? m.at : m.mid) - 5000) / 7000) ** 2)), v = f.vel.length(); this.deep += (near - this.deep) * damp(1, dt); this.rush += (near * smoothstep(200, 1600, v) - this.rush) * damp(1.4, dt); m.heed(c.here, f.vel, clamp((0.25 + 0.6 * this.warm) * smoothstep(60, 400, v) * (this.stage === 'dragon' ? 0 : 1), 0, 0.9), this.fighting || this.film ? 0 : this.deep * smoothstep(0, 1, this.t + this.warm * 9)); this.voice.bedding(this.deep, this.rush, this.warm);
    if (this.film) { this.film.t += dt; const i = c.input, over = this.film.t > this.film.len, cut = this.film.t > 0.7 && i.pressed('Escape', 'Enter', 'Mouse0', 'Space'); if (over || cut) { const s = this.film.skip; this.film = null; s?.(); } }
    m.flock.u.uGlee.value *= Math.exp(-dt * 0.4); m.update(dt, c.time, c.world.nearest.sunDir); this.sparks.flush(); if ((this.stage !== 'map' && !this.racing) || this.film) this.ribbon.clear(0); this.ribbon.flush(c.cam, (_l, p, o) => o.set(2.2 * (1 - p), 1.4 * (1 - p), 0.5 * (1 - p), 34 * (1 - p * 0.6)));
  }
  away() { /* It waits. */ }
  /** Puts what it is about to be out in front of the ship, looking back at it. Units: `dist` metres off, and so many metres up. */
  private pose(id: ShapeId, how: Shown, dist: number, high = 0) {
    const c = this.c, m = this.m; if (!m.be(id, how)) return false; m.mood = calmMood(); a.copy(this.heading).setY(this.heading.y * 0.7); if (a.lengthSq() < 0.01) a.set(0, 0, -1); a.normalize(); b.copy(c.at).sub(c.here); const far = b.length(); if (far > 14e3) { b.normalize(); a.lerp(b, smoothstep(14e3, 26e3, far)).normalize(); } if (far > 40e3) dist = far - 9000;
    m.at.copy(c.here).addScaledVector(a, dist).addScaledVector(UP, high); this.turnTo(c.here, 1); this.voice.gather(1); return true;
  }
  /** Pictures have a right way up: the ship is rolled level to them, so gently that it may be fought. */
  private upright(dt: number) { const q = this.c.flight.quat; a.set(0, 0, -1).applyQuaternion(q); if (Math.abs(a.y) > 0.9) return; b.copy(UP).addScaledVector(a, -a.y).normalize(); c0.set(0, 1, 0).applyQuaternion(q); const an = Math.atan2(d0.crossVectors(c0, b).dot(a), c0.dot(b)); q.premultiply(q0.setFromAxisAngle(a, clamp(an * 1.6, -0.7, 0.7) * dt)).normalize(); }
  private turnTo(p: V3, k: number) { const m = this.m; a.copy(p).sub(m.at).setY(0); if (a.lengthSq() < 1) return; q0.setFromUnitVectors(Z, a.normalize()); m.quat.slerp(q0, k); }
  /** Along a way of flying, forward and up. */
  private along(dir: V3, up: V3, out: THREE.Quaternion) { m4.lookAt(dir, O, up); return out.setFromRotationMatrix(m4); }
  /** Rings of light on a spot worth flying at. */
  private beacon(p: V3, size: number, k = 1) { const S = this.sparks, c = this.c, w = 1 + 0.12 * Math.sin(c.time * 3); S.lamp(p, c.cam, size * w, 1.0 * k, 0.72 * k, 0.28 * k, Spark.Ring, a.copy(c.cam).sub(p).normalize()); S.lamp(p, c.cam, size * 0.3, 0.7 * k, 0.45 * k, 0.14 * k); }
  private pop(p: V3, n = 40, size = 1) { const S = this.sparks; for (let i = 0; i < 2; i++) S.fly(Spark.Ring, p, O, 1.3 + i * 0.4, 60 * size, 900 * size * (1 + i * 0.5), 1.3, 0.85, 0.3, a.copy(this.c.here).sub(p).normalize().clone().add(b.randomDirection().multiplyScalar(0.2))); for (let i = 0; i < n; i++) S.fly(Spark.Glow, p, b.randomDirection().multiplyScalar(300 * size * (0.4 + Math.random())), 1.4 + Math.random(), 16 * size, 5, 1.5, 0.95, 0.35, undefined, 0.8); this.m.flock.u.uGlee.value = 1; }

  // ------------------------------------------------------------ hello

  private meet() {
    const c = this.c, d = c.here.distanceTo(this.m.mid); if (this.step === 0 && d < 9000) { this.step = 1; this.t = 0; this.voice.tune(0, 5, 0.8, 0.36); c.say('It has noticed you', 'Fly about in it. It makes room.'); this.m.flock.u.uGlee.value = 1; }
    if (this.step === 1 && this.t > 7 && this.m.knows('hand')) this.go('hand');
  }
  private hand(dt: number) {
    const c = this.c, m = this.m, M = m.mood; if (this.step === 0) { if (this.pose('hand', { unit: 1000, secs: 4 }, 13500, -4200)) { this.step = 1; this.t = 0; } return; }
    if (this.step === 1) { M.wave = smoothstep(2, 3.5, this.t) * (1 - smoothstep(7.5, 9, this.t)); M.curl += ((this.t > 9 ? 0.16 : 0.03) - M.curl) * damp(2, dt); this.turnTo(c.here, damp(0.7, dt)); m.place(PALM, this.light, 'wrist'); if (m.form > 0.7) this.beacon(this.light, 900); if (c.here.distanceTo(this.light) < 1350 && m.form > 0.6) this.touch(); return; }
    // Held, and let go of.
    const k = this.t; M.wave = 0; M.curl += ((k < 5.6 ? 0.46 : 0.02) - M.curl) * damp(k < 5.6 ? 1.1 : 2, dt); if (k > 7.4) { if (this.stage === 'hand') this.go('bird'); }
  }
  private touch() {
    const c = this.c, m = this.m; this.step = 2; this.t = 0; this.voice.yes(0); this.later(0.7, () => this.voice.tune(0, 8, 1, 0.5)); this.pop(c.here, 50); c.shake(0.3); const hold = m.place([0, 4.2, 1.9], V(), 'wrist'); this.aim0.copy(hold); this.ease = 5.8;
    const s = V(1, 0, 0).applyQuaternion(m.quat), f = Z.clone().applyQuaternion(m.quat), at = m.at.clone(); this.shoot(6.6, (t, pos, look) => { const k = smoothstep(0, 6.6, t); pos.copy(at).addScaledVector(f, 9800 - 2600 * k).addScaledVector(s, 5600 - 7000 * k).addScaledVector(UP, 9800 - 1500 * k); look.copy(at).addScaledVector(UP, 4300); return 56; }); c.say('Hello', 'It has you in its hand, and it is being very careful.');
  }
  /** Where something else is flying the ship to, and for how many seconds more. */ private aim0 = V(); private ease = 0;

  // ------------------------------------------------------------ the bird, and what it is shown

  /** Moves whatever is running about round a wide ring ahead of the player, never far off. */
  private roam(dt: number, R: number, v: number, flat: boolean) {
    const m = this.m, d = m.at.distanceTo(this.c.here); this.ringT += (dt * this.runV) / R; const t = this.ringT; a.set(Math.cos(t) * R, flat ? 0 : 1500 * Math.sin(t * 2), Math.sin(t) * R).add(this.ring); b.set(Math.cos(t + 0.06) * R, flat ? 0 : 1500 * Math.sin(t * 2 + 0.12), Math.sin(t + 0.06) * R).add(this.ring).sub(a).normalize();
    const want = d > 13000 ? v * 0.35 : v; this.runV += (want - this.runV) * damp(0.8, dt); this.runDir.lerp(b, damp(1.6, dt)).normalize(); m.at.copy(a); this.runAt.copy(a);
  }
  /** Begins one where it was made. */
  private start(R: number) { const m = this.m; a.copy(m.at).sub(this.c.here).setY(0).normalize(); b.crossVectors(UP, a).normalize(); this.ring.copy(m.at).addScaledVector(a, R); this.ringT = Math.atan2(m.at.z - this.ring.z, m.at.x - this.ring.x); this.runV = 0; this.runDir.set(-Math.sin(this.ringT), 0, Math.cos(this.ringT)); this.along(this.runDir, UP, m.quat); }
  private bird(dt: number) {
    const c = this.c, m = this.m; if (this.step === 0) { if (this.pose('bird', { unit: 620, secs: 3.2, stiff: 5, top: 7000 }, 8500, 600)) { this.start(9000); this.step = 1; this.t = 0; this.besides = 0; } return; }
    this.roam(dt, 9000, 620, false); const bank = -0.3; this.along(this.runDir, a.set(0, 1, 0).addScaledVector(b.crossVectors(UP, this.runDir), bank).normalize(), q0); m.quat.slerp(q0, damp(2, dt)); this.beat += dt * 0.52; m.mood.beat = this.beat; m.mood.glide += ((Math.sin(c.time * 0.5) > 0.55 ? 0.9 : 0) - m.mood.glide) * damp(1.5, dt); this.wing(dt);
    const d = m.at.distanceTo(c.here); m.mood.gx = 0.7; if (this.stage !== 'bird') return; if (d < 3900) this.besides += dt / 13; if (this.besides > 0.45 && this.once('fly')) this.voice.tune(8, 5, 0.9, 0.4); if (this.besides >= 1) { this.voice.yes(1); this.pop(m.at, 30, 1.5); this.go('echo'); }
  }
  private wing(dt: number) { if ((this.flapT -= dt) < 0) { this.flapT = 1 / 0.52; this.voice.flap(smoothstep(9000, 800, this.m.at.distanceTo(this.c.here)) * (1 - this.m.mood.glide)); } }
  private echo(dt: number) {
    const c = this.c, m = this.m; if (this.step === 0) { m.rest(2.4); this.watch = new Watch(); this.step = 1; this.t = 0; c.say('Your turn', 'Fly a loop, or any pattern you like. It is watching.'); }
    if (this.step === 1) { const w = this.watch!; w.see(c.here); if (Math.random() < dt * 40) this.sparks.fly(Spark.Glow, a.copy(c.here).addScaledVector(this.heading, -60), O, 6, 13, 4, 1.2, 0.8, 0.25); if ((w.enough || (this.t > 26 && w.long > 4000)) && m.knows('line') && !m.shape) { this.step = 2; this.t = 0; this.copy(); } return; }
    // What it saw, ten kilometres wide, turning so that all of it can be seen; then once more, with feeling.
    const k = this.t; this.spin += dt * 0.35; for (let i = 0; i < m.line.length; i++) m.line[i]!.copy(this.seen[i]!).applyAxisAngle(UP, Math.sin(this.spin) * 0.5).multiplyScalar(1 + 0.03 * Math.sin(c.time * 2 + i * 0.4)).add(m.at); if (k > 9.5) this.go('tag');
  }
  private seen = Array.from({ length: 24 }, () => V()); private spin = 0;
  private copy() { const c = this.c, m = this.m; this.watch!.fit(24, 9000, this.seen); this.watch = null; this.spin = 0; this.seen.forEach((p, i) => m.line[i]!.copy(p).add(c.here)); this.pose('line', { unit: 1000, secs: 5, stiff: 3 }, 13000, 500); m.quat.identity(); const at = m.at.clone(), f = at.clone().sub(c.here).normalize(), sd = b.crossVectors(f, UP).normalize().clone(); this.aim0.copy(c.here).addScaledVector(f, 2500); this.ease = 9; this.rate = 300; this.shoot(8.8, (t, pos, look) => { const k = smoothstep(0, 8.8, t); pos.copy(at).addScaledVector(f, -12800 + 1200 * k).addScaledVector(sd, lerp(-3200, 2800, k)).addScaledVector(UP, lerp(2200, 3600, k)); look.copy(at); return 56; }); this.voice.yes(2); this.later(1.2, () => this.voice.laugh()); this.later(1.4, () => c.say('That was you', 'It has drawn just what you did, ten kilometres wide.')); }

  // ------------------------------------------------------------ tag

  private tag(dt: number, need: number) {
    const c = this.c, m = this.m; if (this.step === 0) { if (this.pose('horse', { unit: 640, secs: this.got ? 1.9 : 3, stiff: 6, top: 7000, share: 0.92 }, this.got ? 7600 : 9500, -2600)) { this.start(8000); this.step = 1; this.goT = 0; } return; }
    this.goT += dt; const from = m.place([0, 5, 0.3], this.light), d = from.distanceTo(c.here); if (this.step === 1) {
      const scare = smoothstep(4200, 1800, d); this.roam(dt, 8000, 560 + 260 * scare + 40 * this.got, true); if (this.dodge > 0) this.dodge -= dt; this.along(this.runDir, UP, q0); m.quat.slerp(q0, damp(3, dt)); const was = Math.floor(this.beat * 2); this.beat += dt * (0.25 + this.runV / 560); m.mood.beat = this.beat; m.mood.rear *= Math.exp(-dt * 3); if (Math.floor(this.beat * 2) !== was) { const k = smoothstep(9000, 900, d); this.voice.hoof(k); if (k > 0.1) { a.copy(m.at).addScaledVector(this.runDir, was % 2 ? 1100 : -1300); this.sparks.fly(Spark.Ring, a, O, 1.2, 100, 1300, 0.7 * k + 0.1, 0.5 * k, 0.15, UP); } }
      if (this.clock >= 0 && m.form > 0.6) this.clock += dt; if (m.form > 0.7) this.beacon(from, 1150, 0.6); if (d < 1650 && m.form > 0.6) this.caught(need); return; }
    // Caught: up on its back legs, whoever is riding it waves, and it is all over the sky.
    m.mood.rear += ((this.goT < 2.3 ? 1 : 0) - m.mood.rear) * damp(4, dt); m.mood.wave = smoothstep(0.3, 0.8, this.goT); if (this.goT > (this.got >= need ? 3.6 : 2.3)) { if (this.got >= need) this.tagged(); else { this.step = 0; this.m.shape = null; this.voice.burst(0.7); } }
  }
  private caught(need: number) { const c = this.c; this.got++; this.step = 2; this.goT = 0; this.voice.yes(this.got); this.voice.laugh(); this.pop(this.light, 50, 1.4); c.shake(0.25); if (this.got < need) c.say('Caught', `${need - this.got === 1 ? 'Once more' : `${need - this.got} more times`}. It is getting quicker.`); }
  private tagged() {
    const c = this.c; if (this.stage === 'tag') { c.pay(200, 'For playing'); this.go('city'); return; }
    const t = this.clock, was = c.best('tag'), best = was === null || t < was; this.racing = false; if (best) c.setBest('tag', t); c.say(best ? 'Fastest game of tag yet' : 'Caught them all', `${secs(t)}${was !== null ? `, best ${secs(Math.min(t, was))}` : ''}`); if (best) c.pay(was === null ? 400 : 200, 'Tag'); this.m.rest(); this.t = 0;
  }

  // ------------------------------------------------------------ hide and seek

  private city(dt: number) {
    const c = this.c, m = this.m, M = m.mood; if (this.step === 0) { if (this.pose('city', { unit: 1150, secs: 3.4, stiff: 4, loose: 0.02 }, 15500, -3600)) { this.step = 1; this.t = 0; this.hid = 0; this.goT = 0; M.stand = 0.02; m.flock.u.uLamp.value = 1; } return; }
    M.stand = Math.min(1, M.stand + dt / 7); if (this.step === 1) {
      const h = HIDES[this.hid]!; m.place(h, this.light); this.light.y += 90 * Math.sin(c.time * 1.7); const d = this.light.distanceTo(c.here); this.goT += dt; this.heat = clamp(1 - (d - 900) / 11000, 0, 1); if (M.stand < 0.7) { this.goT = 0; return; }
      const S = this.sparks, tw = 0.7 + 0.3 * Math.sin(c.time * 9); S.lamp(this.light, c.cam, 420 * tw, 2.4, 2.1, 1.5); S.lamp(this.light, c.cam, 110, 5, 5, 5); if ((this.peepT -= dt) < 0) { this.peepT = lerp(2.6, 0.45, this.heat ** 2); this.voice.peep(this.heat); S.fly(Spark.Ring, this.light, O, 1.5, 80, 1300, 1.1, 1, 0.8, a.copy(c.here).sub(this.light).normalize().clone()); }
      if (d < 950) { this.hid++; this.goT = 0; this.voice.yes(this.hid); this.voice.laugh(); this.pop(this.light, 40); if (this.hid >= HIDES.length) { if (this.stage === 'after') { c.say('Found all three', ''); this.voice.tune(0, 8, 0.8, 0.4); this.step = 5; this.t = 0; return; } this.step = 2; this.t = 0; this.home(); } else c.say('Found', this.hid === 2 ? 'It has one more place to hide' : 'It is off again'); } return; }
    if (this.step !== 2) return; // The lights of the town, going out, from the edges in, until there is one.
    m.flock.u.uLamp.value = 1 - smoothstep(4.5, 11, this.t); if (this.t > 4.5 && this.once('dark')) this.voice.tune(20, 9, 0.7, 0.62); if (this.t > 13.6) this.robbed();
  }
  private home() { const c = this.c, m = this.m, h = m.place([HOUSE[0], 0.5, HOUSE[2]], V()), f = Z.clone().applyQuaternion(m.quat), s = V(1, 0, 0).applyQuaternion(m.quat); c.say('It lived here', 'This was its house.'); this.shoot(13, (t, pos, look) => { const k = smoothstep(0, 13, t); pos.copy(h).addScaledVector(f, lerp(2300, 7600, k)).addScaledVector(s, lerp(-500, -2600, k)).addScaledVector(UP, lerp(520, 3300, k)); look.copy(h).addScaledVector(f, lerp(0, -3500, k)).addScaledVector(UP, lerp(250, 900, k)); return 58; }, () => { if (this.stage === 'city' && this.t < 12) this.robbed(); }); }
  private robbed() { if (this.stage !== 'city') return; this.due.length = 0; this.film = null; this.go('raid'); }

  // ------------------------------------------------------------ fighting: wings, a shield, and a spear

  private fight(dt: number) {
    const c = this.c, R = this.raid, m = this.m; if (this.step === 0) { if (!m.knows('wings') || !R.yard.work()) return; this.step = 1; this.t = 0; this.wave = 0; m.rest(0.8); m.flock.u.uLamp.value = 1; this.voice.hurt(); c.audio.alarm(); c.shake(0.8); c.announce('Harvesters', 'They have come to scrap the flock for its gold', 5); c.shout(BOSS, LINES.come); this.shield = 1; this.raid.add(0.4, 0); this.raid.add(2.6, 1); this.later(6.5, () => c.shout(GIRL, LINES.young)); return; }
    if (this.step === 1) { if (this.t > 1.4) { m.be('wings', { unit: 300, share: 0.42, secs: 2, stiff: 9, top: 6000, loose: 0.03 }); m.mood = calmMood(); this.voice.gather(0.8); this.later(1.2, () => c.say('The flock is with you', 'It takes the shots. Press L to throw it at whoever you aim at.')); this.step = 2; this.wave = 1; this.t = 0; } return; }
    if (R.left) { this.waveT = 4; return; } if ((this.waveT -= dt) > 0) return;
    if (this.wave === 1) { this.wave = 2; c.shout(BOSS, LINES.second); c.audio.alarm(); for (let i = 0; i < 3; i++) R.add(1 + i * 2.1, i); R.escorts(2); c.say('Three more', 'Every one that goes gives back what it has eaten.'); this.waveT = 4; return; }
    c.pay(700, 'Five harvesters, for the salvage'); c.shout(BOSS, LINES.gone); m.rest(1.5); R.clear(); this.m.flock.u.uGlee.value = 1; this.voice.burst(); this.go('leave');
  }
  /** The wings, and what they are good for. */
  private arms(dt: number) {
    const c = this.c, m = this.m, f = c.flight, dragon = this.stage === 'dragon'; this.cool = Math.max(0, this.cool - dt); this.shield = Math.min(1, this.shield + dt * (this.spear ? 0 : 0.045)); if (this.spear) { this.fling(dt); return; } if (m.shape === 'wings') { m.at.copy(c.here).addScaledVector(f.vel, dt).addScaledVector(b.set(0, -30, -20).applyQuaternion(f.quat), 1); m.quat.copy(f.quat).multiply(HALF); this.beat += dt * lerp(0.35, 0.7, f.boost); m.mood.beat = this.beat; m.mood.glide = 0.35; this.wing(dt); }
    if (!dragon && m.shape !== 'wings') return; if (!this.aimed() || this.cool > 0) { if (!dragon) this.act0 = { label: this.cool > 0 ? 'The flock is gathering' : 'Aim at somebody to throw the flock', do: () => c.audio.deny() }; return; } if (this.cool <= 0 && (dragon ? this.step >= 2 && !this.through : m.form > 0.7)) this.act0 = { label: dragon ? 'Breathe fire' : 'Throw the flock', do: () => this.hurl() };
  }
  /** Whoever is nearest to straight ahead, and near enough. */
  private aimed() { const c = this.c; a.set(0, 0, -1).applyQuaternion(c.flight.quat); let best: (typeof this.raid.list)[number] | null = null, k = 0.72; for (const l of [this.raid.list, c.foes]) for (const o of l) { if (o.hull <= 0) continue; b.copy(o.pos).sub(c.here); const d = b.length(); if (d > 9000 || d < 1) continue; const q = b.dot(a) / d - d / 60000; if (q > k) { k = q; best = o; } } return best; }
  private hurl() {
    const o = this.aimed(), c = this.c, m = this.m; if (!o || this.cool > 0) return; const dragon = this.stage === 'dragon'; this.cool = dragon ? 3.2 : 5.5; this.voice.spear(); if (dragon) { this.voice.roar(0.7); this.jaw = 1.3; const from = c.here.clone().addScaledVector(this.heading, 900), d = from.distanceTo(o.pos), secs = d / 5200; for (let i = 0; i < 130; i++) { const t = Math.random() * 0.9; this.later(t, () => { a.copy(c.here).addScaledVector(this.heading, 1000); b.copy(o.pos).sub(a).normalize().multiplyScalar(5200).add(d0.randomDirection().multiplyScalar(330)); this.sparks.fly(i % 9 ? Spark.Glow : Spark.Puff, a, b, secs * 1.05, 110, 420, 2.4, 1.0, 0.2); }); } this.later(secs + 0.25, () => this.land(o.id, o.pos, 330)); return; }
    this.spear = { t: 0, to: o.pos.clone(), foe: o, from: c.here.clone() }; m.be('line', { unit: 230, share: 0.42, secs: 0.45, stiff: 14, top: 16000, loose: 0.01 }); m.quat.identity(); if (this.once('hurl')) this.later(1.6, () => c.shout(GIRL, LINES.thrown));
  }
  private jaw = 0;
  private land(id: string, at: V3, dmg: number) { const c = this.c, f = c.foes.find((q) => q.id === id) ?? this.raid.list.find((q) => q.id === id); this.voice.strike(); this.pop(at, 60, 0.8); c.ord.blast(at.clone(), O, 60, 0.9); c.shake(0.3); if (f && f.hull > 0) c.ord.onHit(f, dmg, at.clone(), { by: 'player', side: c.me.side, kind: 'missile', pos: at.clone(), vel: V(), dir: V(0, 0, -1), damage: dmg, range: 1, speed: 1 } as Shot); }
  private fling(dt: number) {
    const s = this.spear!, m = this.m, c = this.c, was = s.t; s.t += dt; if (s.foe && s.foe.hull > 0) s.to.copy(s.foe.pos); const go = 0.75, k = s.t < 0.35 ? 0 : clamp((s.t - 0.35) / go, 0, 1.25); a.copy(s.to).sub(c.here); const l = a.length(); a.normalize(); m.at.copy(c.here); const long = Math.min(0.55, 3200 / Math.max(l, 1)), side = b.crossVectors(a, UP).normalize();
    m.line.forEach((p, i) => { const f = i / 23, q = k - (1 - f) * long; p.copy(c.here).addScaledVector(a, clamp(q, -0.02, 1.2) * l + 180 + (k === 0 ? f * 420 : 0)).addScaledVector(side, Math.sin(f * 9 + s.t * 16) * 60 * (1 - f)).addScaledVector(UP, 60 * Math.sin(Math.max(0, q) * 3.14) + Math.cos(f * 9 + s.t * 16) * 60 * (1 - f)); }); if (was < 0.35 + go && s.t >= 0.35 + go) this.land(s.foe?.id ?? '', s.to, 430);
    if (s.t > 1.55) { this.spear = null; if (this.stage === 'raid') { m.be('wings', { unit: 300, share: 0.42, secs: 1.5, stiff: 9, top: 7000, loose: 0.03 }); m.mood = calmMood(); } }
  }
  private killed(w: 'harvester' | 'magnet', left: number) { const c = this.c; this.voice.yes(left); this.m.flock.u.uGlee.value = 1; if (w === 'harvester') c.pay(100, 'A harvester, for the salvage'); else { c.shout(BOSS, LINES.magnet[3 - left] ?? LINES.magnet[3]); if (!left) { this.through = true; this.gape = 0; this.voice.roar(); c.say('Its magnets are gone', 'Fly the dragon in at its mouth and out at the other end.'); } } }

  // ------------------------------------------------------------ who went away

  private leave() {
    const c = this.c, m = this.m, M = m.mood; if (this.step === 0) { if (this.t > 2.4 && this.pose('people', { unit: 1000, secs: 3.6, stiff: 5, loose: 0.015, fat: 1.2, soft: 0.2 }, 15000, -3000)) { this.step = 1; this.t = 0; c.say('It has something to show you', 'Watch.'); } return; }
    if (this.step === 1) { if (this.t < 3.6) return; this.step = 2; this.t = 0; const at = m.at.clone(), f = Z.clone().applyQuaternion(m.quat), s = V(1, 0, 0).applyQuaternion(m.quat); this.shoot(18.5, (t, pos, look) => { const k = smoothstep(0, 9, t), u = smoothstep(10.5, 17, t); pos.copy(at).addScaledVector(f, lerp(8600, 13800, k)).addScaledVector(s, lerp(-2600, 2600, smoothstep(0, 16, t))).addScaledVector(UP, lerp(3300, 2300, k)); look.copy(at).addScaledVector(s, lerp(-500, 1700, k)).addScaledVector(UP, lerp(3500, 6200, u)); return 56; }, () => { this.t = Math.max(this.t, 18.5); }); this.later(0.5, () => this.voice.tune(0, 16, 0.9, 0.56)); return; }
    // In each other's arms; and then one of them has to go.
    const t = this.t; M.hug = smoothstep(0, 3.2, t) * (1 - smoothstep(5.2, 7.4, t)); M.gone = clamp((t - 7) / 2.9, 0, 1); M.lift = Math.max(0, t - 10) ** 2 * 0.24; M.wave = smoothstep(9.4, 10.6, t); M.gy = 0.9 * smoothstep(10, 14, t); if (t > 10 && this.once('lift')) { this.voice.burst(0.5); c.shake(0.2); } if (t > 18.4) { this.voice.tune(24, 3, 0.6, 0.7); this.go('map'); }
  }
  private map(dt: number) {
    const c = this.c, m = this.m, M = m.mood, race = this.stage === 'after'; if (this.step === 0) { if (this.pose('map', { unit: 1150, secs: 3.6, stiff: 5, loose: 0.02 }, 15000, 400)) { this.step = 1; this.t = 0; this.road = -1; this.raceT = 0; if (!race) c.say('A road is missing from this map', 'Fly from star to star and draw it, from the little ship to the house.'); } return; }
    if (this.step === 1) {
      const next = this.road + 1, p = ROAD[next]!; m.place(p, this.light, 'sky'); if (race && this.road >= 0) this.raceT += dt; this.beacon(this.light, 850); for (let i = next + 1; i < ROAD.length; i++) { m.place(ROAD[i]!, a, 'sky'); this.sparks.lamp(a, c.cam, 420, 0.45, 0.3, 0.12, Spark.Ring, b.copy(c.cam).sub(a).normalize().clone()); } this.ribbon.feed(0, c.here, 60);
      if (this.road >= 0) { m.place(ROAD[this.road]!, a, 'sky'); m.place(p, b, 'sky'); c0.copy(b).sub(a); M.road = this.road + clamp(d0.copy(c.here).sub(a).dot(c0) / Math.max(1, c0.lengthSq()), M.road - this.road, 0.98); } if (this.light.distanceTo(c.here) < 1250 && m.form > 0.7) { this.road = next; M.road = next; this.voice.tune(8 + next * 2, 2, 1.1, 0.3); this.voice.bell(next * 2 + 12, 0.8); this.pop(this.light, 36); if (next === ROAD.length - 1) { M.road = 6; this.step = 2; this.t = 0; this.whole(race); } } return; }
    M.road = 6; if (!race && this.t > 9) this.go('dragon');
  }
  private whole(race: boolean) {
    const c = this.c, m = this.m; this.voice.tune(16, 13, 1, 0.42); m.flock.u.uGlee.value = 1; if (race) { const t = this.raceT, was = c.best('road'), best = was === null || t < was; this.racing = false; if (best) c.setBest('road', t); c.say(best ? 'Quickest way home yet' : 'Home', `${secs(t)}${was !== null ? `, best ${secs(Math.min(t, was))}` : ''}`); if (best) c.pay(was === null ? 400 : 200, 'The road home'); this.t = 0; return; }
    c.say('That is the way home', 'Nobody had ever drawn the last of it.'); c.pay(250, 'For the road'); const at = m.at.clone(), f = Z.clone().applyQuaternion(m.quat), s = V(1, 0, 0).applyQuaternion(m.quat); this.shoot(6.5, (t, pos, look) => { const k = smoothstep(0, 6, t); pos.copy(at).addScaledVector(f, lerp(6500, 16500, k)).addScaledVector(s, lerp(-5200, 700, k)).addScaledVector(UP, lerp(-1600, 300, k)); look.copy(at).addScaledVector(s, lerp(-4600, 0, k)).addScaledVector(UP, lerp(-2300, 0, k)); return 58; });
  }

  // ------------------------------------------------------------ the dragon

  private dragon(dt: number) {
    const c = this.c, R = this.raid, m = this.m; if (this.step === 0) {
      if (!m.knows('dragon') || !R.yard.work()) return; this.step = 1; this.t = 0; this.shield = 1; this.through = false; m.rest(1); a.copy(this.heading).setY(0.05).normalize(); const at = c.here.clone().addScaledVector(a, 9000).addScaledVector(UP, 700); if (at.distanceTo(c.at) > 30e3) at.copy(c.here).addScaledVector(b.copy(c.at).sub(c.here).normalize(), 9000); R.come(at, c.here); this.voice.hurt(); c.audio.alarm(); c.shake(1); c.announce('The Fair Price', 'It has come for all of it', 5); c.shout(BOSS, LINES.big); const f = a.copy(at).sub(c.here).normalize().clone(), s = V(0, 1, 0).cross(f).normalize(); this.shoot(5.5, (t, pos, look) => { pos.copy(at).addScaledVector(f, -3300 + 190 * t).addScaledVector(s, 1500 - 160 * t).addScaledVector(UP, -500 + 60 * t); look.copy(at); return 58; }); return; }
    if (this.step === 1) { if (this.t > 5.6) this.wake(); return; }
    // One flies as the head of it.
    m.at.copy(c.here).addScaledVector(c.flight.vel, dt); this.beat += dt * lerp(0.42, 0.8, c.flight.boost); m.mood.beat = this.beat; this.jaw = Math.max(0, this.jaw - dt); m.mood.jaw += ((this.jaw > 0 ? 1 : 0) - m.mood.jaw) * damp(9, dt); this.wing(dt); this.bite = Math.max(0, this.bite - dt);
    if (this.stage !== 'dragon') return; if (this.step === 2) { for (const g of [...R.magnets]) if (g.pos.distanceTo(c.here) < 520 && this.bite <= 0) { this.bite = 1.3; this.jaw = 0.5; this.voice.roar(0.6); this.land(g.id, g.pos, 460); c.shake(0.8); } if (this.through && this.film === null) { const mouth = R.mouth.clone(); this.beacon(mouth, 520, 1.4); this.gape += dt; if (this.gape > 2.5 && mouth.distanceTo(c.here) < 1100 && a.copy(c.here).sub(mouth).dot(R.axis(b)) < 250) this.plunge(); } return; }
    if (this.step === 4 && this.t > 13) { m.rest(3); this.voice.burst(0.6); R.clear(); this.go('face'); }
  }
  private wake() {
    const c = this.c, m = this.m; this.step = 2; this.t = 0; this.trail.lay(c.here, this.heading); m.trail = (d, o) => this.trail.back(m.at, d, o); m.be('dragon', { unit: 430, share: 0.93, secs: 2.4, stiff: 9, top: 9000, loose: 0.03 }); m.mood = calmMood(); this.voice.gather(); this.later(1.6, () => { this.voice.roar(1.2); c.shake(0.7); this.jaw = 1.4; }); this.later(2.4, () => c.say('You are the head of the dragon', 'Bite the magnets off that ship, or press L to breathe fire.')); this.later(6, () => c.shout(GIRL, LINES.dragon));
  }
  private plunge() {
    const c = this.c, R = this.raid; this.step = 3; const ax = R.axis(V()), at = R.pos.clone(), s = V(0, 1, 0).cross(ax).normalize(); this.aim0.copy(at).addScaledVector(ax, 5200); this.ease = 4.4; this.rate = 1500; this.dive = { at: at.clone(), ax: ax.clone() }; this.jaw = 3; this.voice.roar(1.3);
    this.later(0.75, () => { R.split(); this.voice.burst(1.2); c.shout(BOSS, LINES.end); }); this.shoot(8.5, (t, pos, look) => { const k = smoothstep(0, 8, t); pos.copy(at).addScaledVector(s, 3900 + 700 * k).addScaledVector(ax, 2600 + 900 * k).addScaledVector(UP, 900 + 500 * k); look.copy(at).addScaledVector(ax, lerp(-300, 1500, smoothstep(0.3, 3, t))); return 60; });
    this.later(3.5, () => { this.step = 4; this.t = 0; c.pay(1500, 'The Fair Price, for the salvage'); }); this.later(10, () => c.shout(GIRL, LINES.after));
  }
  private dive: { at: V3; ax: V3 } | null = null; private rate = 600;

  // ------------------------------------------------------------ the last picture

  private face(dt: number) {
    const m = this.m, M = m.mood; if (this.step === 0) { if (this.t > 2.6 && this.pose('face', { unit: 1000, secs: 3.6, stiff: 3.5, loose: 0.015, fat: 1.35, soft: 0.34 }, 16500, -5200)) { this.step = 1; this.t = 0; M.eyes = 0; } return; } const t = this.t; if (this.step === 1) { M.eyes = 0; if (t < 4.6) return; this.step = 2; this.t = 0; const at = m.at.clone(), f = Z.clone().applyQuaternion(m.quat), s = V(1, 0, 0).applyQuaternion(m.quat); this.shoot(13.5, (q, pos, look) => { const k = smoothstep(0, 13, q); pos.copy(at).addScaledVector(f, lerp(16000, 11800, k)).addScaledVector(s, lerp(2600, -700, k)).addScaledVector(UP, lerp(4200, 5600, k)); look.copy(at).addScaledVector(UP, 5200); return 52; }, () => { this.t = Math.max(this.t, 13.4); }); this.later(1, () => this.voice.tune(0, 8, 0.8, 0.62)); return; }
    // She wakes, looks for somebody, one side and the other; and sees who it is that has come.
    M.eyes = 1.0 * smoothstep(0.8, 2.6, t); M.gx = -0.8 * smoothstep(2.6, 3.6, t) + 1.6 * smoothstep(4.6, 6, t) - 0.8 * smoothstep(7.2, 8.2, t); M.gy = 0.25 * smoothstep(2.6, 4, t) - 0.25 * smoothstep(7, 8, t); M.smile = 0.95 * smoothstep(9, 11.5, t); M.eyes += 0.2 * smoothstep(8, 8.6, t) * (1 - smoothstep(9.5, 11, t)); if (t > 8.4 && t < 12.6 && Math.random() < dt * 30) { m.place([-1.6, 5.3, 2.75], a, 'head'); this.sparks.fly(Spark.Glow, a, b.set(0, -420, 0), 4, 70, 40, 1.8, 1.7, 1.4); }
    if (t > 8.3 && this.once('sees')) this.voice.yes(3); if (t > 13.4) this.go('door');
  }
  private door(dt: number) {
    const c = this.c, m = this.m, M = m.mood; if (this.step === 0) { if (this.pose('door', { unit: 1000, secs: 4, stiff: 4, loose: 0.02, fat: 1.25, soft: 0.16 }, 15000, -3600)) { this.step = 1; this.t = 0; this.through = false; } return; }
    if (this.step === 1) {
      const p = m.place([0, DOOR.h * 0.5, 0], this.light), d = p.distanceTo(c.here); if (this.t > 3.5 && (d < 11500 || this.t > 14)) { if (this.once('ajar')) { this.voice.tune(8, 8, 0.9, 0.5); this.later(0.4, () => c.say('Somebody has left a light on', 'Go in.')); } M.open = Math.min(1, M.open + dt / 3.4); M.arms = smoothstep(0.75, 1, M.open) * smoothstep(9500, 5000, d); } if (M.open > 0.5) this.beacon(p, 1500, 0.35); m.inside(c.here, a); if (M.open > 0.6 && ((Math.abs(a.x) < DOOR.w + 0.5 && a.y > -1 && a.y < DOOR.h + 0.8 && Math.abs(a.z) < 1.1) || d < 1300)) this.enter(); return; }
    // Seen from the garden: it is only two people and a hug, and it has taken nine hundred years.
    const t = this.t; if (this.step === 2) { m.flock.u.uPale.value = 0.5 * Math.exp(-t * 0.6); if (m.shape !== 'people') { if (t > 0.5) { m.be('people', { unit: 1250, secs: 2.6, stiff: 4, loose: 0.015, fat: 1.2, soft: 0.2 }); m.mood = calmMood(); m.mood.lift = 0; } return; } m.mood.hug = smoothstep(2.2, 6.6, t); m.mood.gy = -0.2; if (t > 6 && this.once('home')) { this.pop(m.place([-0.4, 3.4, 0], a), 90, 2); } if (t > 13.5 && this.once('given')) c.finish(); if (t > 17.5) this.done(); }
  }
  private enter() {
    const c = this.c, m = this.m; this.step = 2; this.t = 0; this.voice.burst(0.8); this.voice.whole(1); this.pop(c.here, 90, 1.4); c.shake(0.4); const at = m.at.clone(), f = Z.clone().applyQuaternion(m.quat), s = V(1, 0, 0).applyQuaternion(m.quat); this.aim0.copy(at).addScaledVector(f, 7600).addScaledVector(s, 3500).addScaledVector(UP, 3000); this.ease = 18; this.rate = 420;
    this.shoot(18.5, (t, pos, look) => { const k = smoothstep(0, 16, t); pos.copy(at).addScaledVector(f, lerp(7000, 11800, k)).addScaledVector(s, lerp(-2600, 1500, k)).addScaledVector(UP, lerp(3300, 4600, k)); look.copy(at).addScaledVector(UP, lerp(3600, 3300, k)).addScaledVector(s, -300); return 54; }, () => { if (this.step === 2 && this.stage === 'door') { c.finish(); this.done(); } });
  }
  private done() { const c = this.c; if (this.stage !== 'door') return; this.film = null; this.ease = 0; c.done('door'); this.m.flock.u.uPale.value = 0; this.voice.burst(); this.m.rest(2.4); this.m.flock.u.uGlee.value = 1.6; c.pay(2500, 'For bringing somebody home'); this.m.study(ASKED.map((q) => q.id)); this.stage = 'after'; this.hushed = 75; this.step = 0; this.t = 0; this.greeted = false; this.pick = 0; }

  // ------------------------------------------------------------ friends

  private after(dt: number) {
    const c = this.c, m = this.m; this.hushed = Math.max(0, this.hushed - dt); if (!this.greeted) { if (this.t > 6 && c.here.distanceTo(c.at) < 70e3) { m.study(['ship']); if (this.ask(0)) { this.greeted = true; c.say('It knows you', 'That is your ship. Press L to ask for something else.'); this.voice.tune(0, 5, 0.9, 0.36); } } return; }
    const s = m.shape; if (s === 'ship') { if (this.t > 0) { this.spin += dt * 0.22; q0.setFromAxisAngle(UP, this.spin); m.quat.slerp(q0, damp(2, dt)); } } else if (s === 'horse' || (this.racing && this.pick === 1)) { if (this.racing) this.tag(dt, 5); } else if (s === 'map') this.map(dt); else if (s === 'city') this.city(dt); else if (s === 'bird') this.bird(dt); else if (s === 'dragon') this.show(dt); else if (s === 'hand') { this.hand(dt); if (this.step === 2 && this.t > 7.4) { this.step = 1; this.t = 9; } } else if (s === 'face') { m.mood.eyes = 1; m.mood.smile = 0.8; m.inside(c.here, a); m.mood.gx = clamp(a.x / 8, -1, 1); m.mood.gy = clamp((a.y - 5) / 8, -1, 1); this.turnTo(c.here, damp(0.25, dt)); } else if (s === 'door') { m.mood.open = Math.min(1, m.mood.open + dt / 3); m.mood.arms = m.mood.open; }
    if (c.far < 60e3 && !this.film) { const n = ASKED[(this.pick + 1) % ASKED.length]!; this.act0 = { label: `Ask for ${n.name}`, do: () => { this.ask((this.pick + 1) % ASKED.length); } }; }
  }
  private ask(i: number): boolean {
    const id = ASKED[i]!.id, m = this.m; if (!m.knows(id)) { m.study([id]); if (this.greeted) this.c.say('It is thinking', 'Ask again in a moment.'); return false; } this.pick = i; this.t = 0; this.step = 0; this.got = 0; this.racing = false; this.clock = 0; m.flock.u.uLamp.value = 1; this.told.delete('fly');
    if (id === 'horse') { this.racing = true; this.tag(0, 5); } else if (id === 'map') { this.racing = true; this.map(0); } else if (id === 'city') this.city(0); else if (id === 'bird') this.bird(0); else if (id === 'hand') this.hand(0); else if (id === 'dragon') { this.pose('dragon', { unit: 520, secs: 3, stiff: 6, top: 5200 }, 9500, 900); this.start(7000); this.wild.lay(m.at, this.runDir); m.trail = (d, o) => this.wild.back(m.at, d, o); this.voice.roar(0.7); } else this.pose(id, { unit: id === 'ship' ? 950 : 1000, secs: 3.6, stiff: 4, fat: 1.25, soft: id === 'face' ? 0.34 : 0.12 }, 14000, id === 'ship' ? 0 : -3800); return true;
  }
  /** A dragon by itself, showing off. */
  private wild = new Trail(170, 70);
  private show(dt: number) { this.roam(dt, 6500, 900, false); this.m.at.y += 900 * Math.sin(this.ringT * 3.1); this.wild.feed(this.m.at); this.beat += dt * 0.5; this.m.mood.beat = this.beat; this.m.mood.jaw = smoothstep(0.7, 1, Math.sin(this.c.time * 0.5)); this.wing(dt); }

  // ------------------------------------------------------------ what the game asks

  camera(pos: V3, quat: THREE.Quaternion, dt: number) {
    const f = this.film, c = this.c; if (f) { c0.copy(c.here); const fov = f.see(f.t, pos, c0); a.copy(c0).sub(pos); if (a.lengthSq() < 1) return null; quat.setFromRotationMatrix(m4.lookAt(O, a, UP)); return fov; }
    // Further back, to see what one has become.
    const want = this.stage === 'dragon' && this.step >= 2 && this.m.shape === 'dragon' ? 1 : 0; this.far += (want - this.far) * damp(1.6, dt); if (this.far < 0.01) return null; a.set(0, 820, 2900).applyQuaternion(quat).multiplyScalar(this.far); pos.add(a); return lerp(60, 66, this.far);
  }
  private far = 0;
  steer(dt: number, _i: FlightInput, f: Flight) {
    if (!this.film) { this.ease = 0; this.dive = null; return false; } if (this.ease <= 0) { f.vel.multiplyScalar(Math.exp(-dt * 1.2)); f.pos.addScaledVector(f.vel, dt); return true; } this.ease -= dt; if (this.dive) { const D = this.dive; f.vel.lerp(a.copy(D.ax).multiplyScalar(this.rate), damp(6, dt)); f.pos.addScaledVector(f.vel, dt); a.copy(f.pos).sub(D.at); b.copy(D.ax).multiplyScalar(a.dot(D.ax)).sub(a); f.pos.addScaledVector(b, damp(3.5, dt)); this.along(b.copy(D.ax).negate(), UP, q0); f.quat.slerp(q0, damp(5, dt)); return true; }
    a.copy(this.aim0).sub(f.pos); const l = a.length(); f.vel.lerp(a.multiplyScalar(Math.min(0.9, this.rate / Math.max(l, 1))), damp(1.8, dt)); f.pos.addScaledVector(f.vel, dt); return true;
  }
  gap(p: V3) { return this.raid.list.length || this.raid.boss ? this.raid.gap(p, this.through || this.step >= 3) : 1e9; }
  limit(p: V3) { const m = this.m, out = Math.max(0, p.distanceTo(this.c.at) - 45e3) * 0.2, d = p.distanceTo(m.shape ? this.fighting ? (this.raid.nearest?.pos ?? (this.raid.boss ? this.raid.pos : m.mid)) : m.at : m.mid); let l = 950 + Math.max(0, d - 9000) * 0.12; if (this.stage === 'raid') l = 700 + Math.max(0, d - 4000) * 0.12; else if (this.stage === 'dragon') l = 760; else if (m.shape === 'city' || m.shape === 'door') l = 620 + Math.max(0, d - 8000) * 0.15; return Math.max(Math.min(l, 3200), out); }
  /** Whatever is fired at the ship stops in the flock, while there is enough of it. */
  wall(from: V3, dir: V3, range: number) { if (!this.fighting || this.spear || this.shield <= 0.02 || !this.m.shape) return Infinity; a.copy(this.c.here).sub(from); const l2 = a.lengthSq(); if (l2 < WARD * WARD * 1.05) return Infinity; const t = a.dot(dir); if (t < 0 || t - WARD > range) return Infinity; const h = l2 - t * t; if (h > WARD * WARD) return Infinity; return Math.max(0, t - Math.sqrt(WARD * WARD - h)); }
  chipped(at: V3, _d: V3, shot: Shot) { if (shot.by === 'player') return; this.shield = Math.max(0, this.shield - Math.min(0.16, shot.damage * 0.006)); this.voice.eat(); for (let i = 0; i < 9; i++) this.sparks.fly(Spark.Glow, at, b.randomDirection().multiplyScalar(90 + 120 * Math.random()).add(this.c.flight.vel), 0.6, 5, 2, 1.8, 1.1, 0.35); if (this.shield <= 0 && this.once('bare')) this.c.say('The flock is worn out', 'It will be back in a moment. Keep out of the way.'); if (this.shield > 0.5) this.told.delete('bare'); }
  foes() { return this.raid.list; }
  struck(id: string, damage: number) { this.raid.struck(id, damage); }
  spare() {
    if (!this.fighting || (this.stage === 'dragon' && this.step > 2)) return false; const c = this.c; c.deals.fitout.hull = 1; c.combat.shield = c.deals.stats.shield; this.shield = 1; this.spear = null; c.ord.still(c.here, 9e3, 'player'); const at = this.stage === 'dragon' ? this.raid.pos : this.raid.nearest?.pos ?? this.m.mid; a.copy(c.here).sub(at); if (a.lengthSq() < 1) a.set(0, 0, 1); c.put(b.copy(at).addScaledVector(a.normalize(), 6500).clone(), at.clone(), 200, true); this.trail.lay(c.here, a.copy(at).sub(c.here).normalize()); c.combat.rest(); c.shout(BOSS, LINES.down[this.falls++ % 3]!); c.say('The flock caught you', 'Your ship is patched up. What you have broken stays broken.'); return true;
  }
  act() { return this.film ? null : this.act0; }
  prompts(): [string, string][] { return this.film && this.film.t < 3.5 ? [['Space', 'Skip']] : []; }
  goal() { return { title: this.c.spot.name, step: this.todo() }; }
  private todo(): string {
    const s = this.stage, m = this.m; if (this.film) return s === 'hand' ? 'It has you in its hand' : 'Watch'; switch (s) {
      case 'meet': return this.step ? 'Fly about among them' : 'Fly into the flock';
      case 'hand': return this.step < 1 ? 'It is making something' : 'It is holding out a hand. Fly up and touch the palm';
      case 'bird': return this.step < 1 ? 'It is making something' : `Fly beside the bird. Together: ${Math.round(Math.min(1, this.besides) * 100)}%`;
      case 'echo': return this.step < 2 ? `Your turn: fly a loop, and it will copy you. ${Math.round((this.watch?.far ?? 0) * 100)}%` : 'Look what it has drawn';
      case 'tag': return `Tag. Catch the horse: ${Math.min(3, this.got)} of 3`;
      case 'city': return this.step < 1 || m.mood.stand < 0.7 ? 'It is building a town' : `Hide and seek. Find the small light in the town: ${this.hid} of 3. ${this.warmth}`;
      case 'raid': return this.step < 2 ? 'Something is wrong' : this.raid.left ? `Shoot down the harvesters: ${this.raid.left} left. Press L to throw the flock. Shield ${Math.round(this.shield * 100)}%` : 'More of them are coming';
      case 'leave': return 'It is showing you something. Watch';
      case 'map': return this.step < 1 ? 'It is making something' : this.step > 1 ? 'The road is whole' : this.road < 0 ? 'Draw the missing road. Begin at the little ship' : this.road === 5 ? 'Last one: fly to the house' : `Draw the missing road. Fly to the next star: ${this.road + 1} of 7`;
      case 'dragon': return this.step < 2 ? 'A ship is coming for the flock' : this.step > 2 ? 'Its gold is going home' : this.through ? 'Fly the dragon in at the ship’s mouth' : `Bite off the magnets, or press L to breathe fire: ${this.raid.magnets.length} left. Shield ${Math.round(this.shield * 100)}%`;
      case 'face': return 'It has one more thing to show you'; case 'door': return this.step < 1 ? 'It is making something' : m.mood.open > 0.5 ? 'Fly in through the door' : 'Fly up to the house';
      default: { const c = this.c, t = c.best('tag'), r = c.best('road'); if (m.shape === 'horse' && this.racing) return `Tag: ${this.got} of 5, ${secs(this.clock)}${t !== null ? `. Best: ${secs(t)}` : ''}`; if (m.shape === 'map' && this.racing) return this.road < 0 ? `Race the road home. Begin at the little ship${r !== null ? `. Best: ${secs(r)}` : ''}` : `Star ${this.road + 1} of 7, ${secs(this.raceT)}`; if (m.shape === 'city' && this.step === 1 && m.mood.stand > 0.7) return `Find the small light: ${this.hid} of 3. ${this.warmth}`; return this.greeted ? 'Fly with them, or press L to ask for a shape' : 'Fly to the flock'; }
    }
  }
  private get warmth() { return this.heat > 0.82 ? 'Hot' : this.heat > 0.55 ? 'Warm' : 'Cold'; }
  sights() {
    const L = this.marks, m = this.m, c = this.c; L.length = 0; if (this.film) return L; const put = (p: V3, label: string, sub = '', css = GOLD) => { const k = this.marked; k.pos.copy(p); k.label = label; k.sub = sub; k.css = css; L.push(k); }, s = this.stage, sh = m.shape;
    if (s === 'meet') { if (!this.step) put(m.mid, 'The flock'); } else if (this.fighting) { const o = this.raid.nearest; if (o && s === 'raid') put(o.pos, 'Harvester', '', '#b48cff'); else if (s === 'dragon' && this.step === 2) { if (this.through) put(a.copy(this.raid.mouth), 'Its mouth'); else { let g = null as V3 | null, d = 1e12; for (const q of this.raid.magnets) { const l = q.pos.distanceToSquared(c.here); if (l < d) { d = l; g = q.pos; } } if (g) put(g, 'Magnet', '', '#b48cff'); } } }
    else if (sh === 'hand' && this.step === 1) put(this.light, 'Touch the palm'); else if (sh === 'bird') put(m.at, 'The bird'); else if (sh === 'horse' && this.step === 1) put(this.light, 'Catch it'); else if (sh === 'map' && this.step === 1) put(this.light, this.road < 0 ? 'The little ship' : this.road === 5 ? 'The house' : 'Next star'); else if (sh === 'city' && this.step === 1 && m.mood.stand > 0.7) { if (this.goT > 28) put(this.light, 'It is here'); else if (c.here.distanceTo(m.at) > 9000) put(m.at, 'The town'); } else if (sh === 'door' && this.step === 1) put(this.light, 'The door'); else if (s === 'after' && c.here.distanceTo(m.shape ? m.at : m.mid) > 16000) put(m.shape ? m.at : m.mid, 'The flock');
    return L;
  }
  /** Nothing on the glass while it is showing one something. */
  get bare() { return !!this.film; }
  get calm() { return this.stage !== 'after'; }
  get engaged() { return !!this.film || this.c.far < 90e3 && (this.stage === 'after' ? this.hushed > 0 || (!!this.m.shape && this.m.shape !== 'ship') : this.stage !== 'meet'); }
  held() { return this.film ? 'Not just now. Press Space to skip' : null; }
  get sub() { return this.fighting && this.m.shape === 'dragon' ? 'You are the dragon' : this.rush > 0.6 ? 'Flying with the flock' : undefined; }
  dispose() { this.due.length = 0; this.film = null; this.raid.dispose(); this.m.dispose(); this.sparks.dispose(); this.ribbon.dispose(); this.voice.dispose(); }
}
const secs = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const make: WonderMaker = (c) => new Swarm(c);
export default make;
