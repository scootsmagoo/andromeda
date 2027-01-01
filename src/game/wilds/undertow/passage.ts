import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { spend } from '../../../core/spare';
import { HollowView } from '../../../render/wilds/undertow-hollow';
import { Mouth, Skin } from '../../../render/wilds/undertow-mouth';
import { Sea, Things, type Model } from '../../../render/wilds/undertow-things';
import { Tube, rgb } from '../../../render/wilds/undertow-tube';
import { starDescription } from '../../../universe/system';
import { generateSystem } from '../../../universe/system';
import type { StarRef, SystemDef } from '../../../universe/types';
import type { World } from '../../../render/world';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import { findHome } from '../../game';
import type { WildCtx } from '../kit';
import { GATE, HUES, LONG, STEP, arm, exits, mouths, starId, take, type Arm, type Thing } from './course';
import { Meeting, type Door } from './hollow';
import { Ride, spinOf } from './ride';
import { RiverSound } from './sound';
import { Voice, type Cue } from './story';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
/** The mouth among the stars, metres across the middle; and how far off its middle the river begins. */
export const MOUTH = 2200; const SILL = Math.sqrt(MOUTH * MOUTH - GATE * GATE);
/** Credits for each thing that shines, and for each arm ridden without touching the sides. */
const SHINE = 9, CLEAN = 150;
export type Where = 'out' | 'in' | 'hollow' | 'over' | 'between' | 'back';
const arms = new Map<number, Arm>(), systems = new Map<number, SystemDef>();
export const armOf = (s: StarRef) => { let a = arms.get(s.seed); if (!a) { if (arms.size > 14) arms.delete(arms.keys().next().value!); arms.set(s.seed, a = arm(s.seed)); } return a; };
export const systemOf = (s: StarRef) => { let a = systems.get(s.seed); if (!a) { if (systems.size > 14) systems.delete(systems.keys().next().value!); systems.set(s.seed, a = generateSystem(s)); } return a; };
export const glowOf = (s: StarRef): Rgb => { const g = armOf(s).main.glow; return [g[0]!, g[1]!, g[2]!]; };
let homeStar: StarRef | null = null; const home = () => (homeStar ??= findHome());
/** Which star each mouth was last come to from: that door is the one that stays open. */
const came = new Map<string, string>();
const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * All of the river there is at one time: one arm of it and the hollow, hung in space at the mouth the ship went in by. It outlives the star it began at,
 * because it is what the player is inside while the one is put away and the other got out.
 */
export class Passage {
  c!: WildCtx; world: World; where: Where = 'out'; star!: StarRef; /** Where the ship will come out. */ to: StarRef | null = null; ready = false;
  readonly tube: Tube; readonly things: Things; readonly sea: Sea; readonly view: HollowView; readonly skin: Skin; readonly sound: RiverSound; readonly voice = new Voice(); readonly ride: Ride; readonly meet: Meeting; private work: Generator<void, void>;
  private doors: Door[] = []; private homeDoor: Door | null = null; private mouths: Mouth[] = []; private plan: Generator<void, void> | null = null; private said = new Set<string>(); private last = V(); private glow = new THREE.Color(); private seal = new THREE.Color(); private far0: Thing[] = []; private secs = 0; private slowT = 0; private armT = 0; private hushT = 0;
  constructor(c: WildCtx) {
    this.world = c.world; this.sound = new RiverSound(c.audio); this.tube = new Tube(c.world); this.things = new Things(c.world); this.sea = new Sea(c.world, 620); this.view = new HollowView(c.world); this.skin = new Skin(c.world);
    this.ride = new Ride({
      bump: (kind, t, hard) => { const f = this.c.flight; f.shake = Math.min(1, f.shake + (kind === 'wall' ? 0.45 : kind === 'small' ? 0.6 : 0.9)); this.sound.bump(clamp(hard / 420, 0.4, 1)); if (this.c.combat.shield > 25) this.c.hurt(kind === 'small' ? 5 : 8, d1.copy(f.pos).add(d2.copy(this.ride.fwd).multiplyScalar(40))); if (t && t.r < 100) this.c.ord.blast(this.ride.place(t.alt, this.ride.where(t), t.x, t.y, d1), this.ride.vel, Math.min(60, t.r)); else this.c.ord.hullHit(d1.copy(f.pos).addScaledVector(this.ride.fwd, 20), this.ride.vel, 5); if (kind === 'big') this.voice.one('big', 25); else if (kind === 'wall') this.voice.one('wall', 40); },
      glint: (_n, chain) => { this.sound.glint(chain); },
      passed: (t, near) => { if (near < 420 && t.kind !== 'wheel') this.sound.whoosh(clamp(1 - near / 420, 0.15, 1), t.r > 100); },
      wheel: (t) => this.turned(t), caught: () => { this.sound.surge(); },
    });
    this.meet = new Meeting(this.view, this.things, this.sound, this.voice); this.work = this.build(); this.bind(c);
  }
  /** Somebody new to ask for things: the ship is at another star now, or this has only just been made. */
  bind(c: WildCtx) { this.c = c; this.star = c.world.sys.star; }
  private *build(): Generator<void, void> {
    this.tube.load(armOf(this.star)); this.tube.rest(); this.view.rest(); yield; while (!this.things.step()) yield; this.sea.visible = true; this.sea.update(0, this.glow.setRGB(0.1, 0.4, 0.7)); this.sea.pos.set(1e9, 0, 0); yield;
    home(); yield; const at = V(); for (let i = 0; i < 6; i++) { const m = new Mouth(this.world, at.clone(), 1, 77 + i, [0.2, 0.5, 0.9], false); m.group.visible = false; this.mouths.push(m); } yield; yield* this.survey();
    for (let i = 0; i < 30; i++) yield; this.ready = true; if (this.where === 'out') this.rest();
  }
  /** Finds out where the river goes from here, a little at a time. */
  private *survey(): Generator<void, void> {
    const all = mouths(this.star, home()); yield; const me = starId(this.star), back = came.get(me) ?? all.map((q) => starId(q.star)).find((id) => this.c.has(`pair:${pairOf(me, id)}`)); const L = exits(all, back); this.doors = [];
    for (const [i, q] of L.entries()) { const sys = systemOf(q.star); yield; const glow = glowOf(q.star), m = this.mouths[i]!; m.show(q.star, sys, glow); this.doors.push({ star: q.star, ly: q.ly, glow, m, at: V(), dir: V(), lit: 0, want: false, home: false }); yield; }
    const m = this.mouths[5]!, glow = glowOf(this.star); m.show(this.star, systemOf(this.star), glow); this.homeDoor = { star: this.star, ly: 0, glow, m, at: V(), dir: V(), lit: 0, want: false, home: true }; this.plan = null;
  }
  /** The star the lit door goes to, once that is known. */
  get first() { return this.doors[0]?.star ?? null; }
  get inside() { return this.where !== 'out'; }
  get wheels() { return (this.c.has('wheel1') ? 1 : 0) + (this.c.has('wheel2') ? 1 : 0); }
  get open() { return this.c.has('open') || this.c.has('over'); }
  /** Whether the sluice in this arm still wants turning. */
  private get stiff() { return !this.open && this.wheels < 2 && !this.c.has(`w:${starId(this.star)}`); }
  private once(k: string, cue: Cue, all = false) { if (this.said.has(k)) return; this.said.add(k); if (all) this.voice.all(cue); else this.voice.one(cue); }

  // ---- In at one end
  /** Hangs the arm at the mouth so that its throat faces the way `T` goes in. */
  private hang(T: THREE.Vector3, up: THREE.Vector3) { const r = this.ride; lookQuat(T, up, r.quat); r.origin.copy(this.c.at).addScaledVector(T, -SILL); this.tube.origin.copy(r.origin); this.tube.quat.copy(r.quat); }
  /** The ship has touched the water. */
  enter(f: Flight) {
    const c = this.c, to = d1.copy(c.at).sub(f.pos).normalize(), way = d2.copy(f.vel).lengthSq() > 900 ? d2.normalize() : d2.set(0, 0, -1).applyQuaternion(f.quat), an = to.angleTo(way), T = an > 1e-3 ? to.applyAxisAngle(d3.copy(to).cross(way).normalize(), Math.min(an, 0.36)) : to, A = armOf(this.star);
    this.hang(T, d3.set(0, 1, 0).applyQuaternion(f.quat)); this.tube.load(A); this.ride.time = this.ride.taken = this.ride.chain = this.ride.bumps = 0; this.ride.begin(A, 1, f.pos, f.quat, Math.max(f.vel.length(), 500)); this.where = 'in'; this.begun();
    this.skin.burst(this.glow.setRGB(...rgb(A.main.glow, 10)), 0.9); this.sound.splash(); c.shake(0.5); f.auto = false; f.tail = null; c.point(null); f.throttle = Math.max(f.throttle, 0.6); f.boost = 0;
    if (!c.has('met')) { c.done('met'); this.once('hi', 'first', true); } else this.once('hi', this.open || this.c.has('pair') ? 'again' : 'first2'); if (!this.plan && !this.doors.length) this.plan = this.survey();
  }
  private begun() { this.said.clear(); this.tube.visible = true; this.view.visible = false; this.sea.visible = false; this.armT = 0; this.last.copy(this.ride.pos); this.far0 = this.ride.arm.things; }

  steer(dt: number, inp: FlightInput, f: Flight): boolean {
    const c = this.c; if (this.where === 'out') { if (!this.ready || f.pos.distanceTo(c.at) > MOUTH * 0.99) return false; this.enter(f); }
    // Put somewhere else by somebody: a station, a list of places, a new body.
    if (f.pos.distanceToSquared(this.last) > 9e6 && this.where !== 'between') { this.release(); return false; }
    if (inp.throttleUp) f.throttle = Math.min(1, f.throttle + dt * 0.6); if (inp.throttleDown) f.throttle = Math.max(0, f.throttle - dt * 0.8); f.shake *= Math.exp(-dt * 3.4); f.pulse = 0;
    if (this.where === 'in' || this.where === 'back') {
      const r = this.ride; r.step(dt, inp, f.throttle); f.pos.copy(r.pos); f.quat.copy(r.ship); f.vel.copy(r.vel); f.boost = r.boost; this.last.copy(f.pos);
      if (this.where === 'in' && r.s > LONG + 60) this.arrive(f); else if (this.where === 'back' && r.s < -640) { this.leave(f); return true; } return true;
    }
    if (this.where === 'hollow') { this.last.copy(f.pos); if (this.meet.hauled(dt, f.pos, f.vel)) { this.last.copy(f.pos); return true; } if (this.meet.busy) { f.vel.multiplyScalar(Math.exp(-dt * 0.8)); d1.copy(f.pos).sub(this.meet.at); f.vel.addScaledVector(d1.normalize(), (2500 - f.pos.distanceTo(this.meet.at)) * 1.6 * dt); f.vel.clampLength(0, 900); f.pos.addScaledVector(f.vel, dt); this.last.copy(f.pos); return true; } return false; }
    if (this.where === 'over') { f.pos.addScaledVector(f.vel, dt); this.last.copy(f.pos); return true; }
    return this.where === 'between';
  }
  /** Out of the arm and into the hollow. */
  private arrive(f: Flight) {
    const r = this.ride, c = this.c; if (this.plan) while (!this.plan.next().done); this.where = 'hollow'; r.place(false, LONG, 0, 0, d1); d2.set(r.f.tx, r.f.ty, r.f.tz).applyQuaternion(r.quat); d3.set(r.f.ux, r.f.uy, r.f.uz).applyQuaternion(r.quat); const list = [...this.doors, this.homeDoor!]; this.meet.enter(d1, d2, d3, 1500, list, this.open, this.wheels); for (const m of this.mouths) m.group.visible = false; for (const d of list) d.m.group.visible = true;
    this.view.visible = true; const A = this.doors[0]?.glow ?? [0.1, 0.4, 0.8], B = this.doors[1]?.glow ?? [0.6, 0.2, 0.7]; (this.view.u.uA!.value as THREE.Color).setRGB(...rgb(r.arm.main.glow, Math.floor(LONG / STEP) - 2)); (this.view.u.uB!.value as THREE.Color).setRGB((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2);
    f.vel.copy(d2).multiplyScalar(1000); f.throttle = 0.7; f.free = true; this.sound.air(1800, 200, 1.6, 0.3); if (this.homeDoor) this.homeDoor.want = false;
    const w = this.wheels; if (this.open) this.once('hol', 'openAgain'); else if (w >= 2) this.once('hol', 'climax', true); else if (!c.has('hollow')) { c.done('hollow'); this.once('hol', 'hollow', true); this.voice.all('dobbin'); } else { this.once('hol', 'hollowAgain'); if (w === 1) this.voice.all('need1'); }
  }
  /** Through a door. */
  private cross(d: Door) { this.where = 'over'; this.to = d.star; this.secs = 0; this.skin.close(this.glow.setRGB(...d.glow), 1, 0.35); this.sound.gulp(); }
  /** With nothing to be seen but the water: one star is put away and the other got out. */
  private swap() {
    const to = this.to!, c = this.c; if (to.seed === this.star.seed) { this.goBack(); return; }
    const me = starId(this.star), you = starId(to); came.set(you, me); came.set(me, you); if (!this.open && !c.has('pair')) { c.done('pair'); c.done(`pair:${pairOf(me, you)}`); }
    armOf(to); this.where = 'between'; crossing.is = this; this.secs = 0; this.view.visible = false; for (const m of this.mouths) m.group.visible = false; this.sea.visible = false; c.jump(to, 'undertow', true);
  }
  /** The other side has been made. */
  adopt(c: WildCtx) { crossing.is = null; const was = this.star; this.bind(c); this.goBack(); this.plan = this.survey(); void was; }
  /** The second half: out along the arm of the star the ship is at now. */
  private goBack() {
    const c = this.c, A = armOf(this.star), body = c.world.planets.find((b) => b.def.id === c.spot.planet) ?? c.world.planets[0]!, out = d1.copy(body.pos).sub(c.at).normalize(), sun = d2.copy(c.at).negate().normalize(); d3.copy(out).cross(sun); if (d3.lengthSq() < 1e-4) d3.set(0, 1, 0); d3.normalize();
    // A little to one side of the nearest world, so that it hangs beside the way out.
    out.applyAxisAngle(d3, -0.24); this.hang(d4.copy(out).negate(), d3); this.tube.load(A); this.ride.begin(A, -1, null, null, 1700); const f = c.flight; f.pos.copy(this.ride.pos); f.quat.copy(this.ride.ship); f.vel.copy(this.ride.vel); f.mode = 'fly'; f.target = null; f.free = true; f.throttle = Math.max(f.throttle, 0.6); this.where = 'back'; this.begun(); for (const m of this.mouths) m.group.visible = false; this.skin.held = false; this.sound.splash(0.6); this.last.copy(f.pos); this.to = null; this.once('hi', c.has('back') ? 'out' : 'first2'); c.done('back');
  }
  /** Out into the sky again. */
  private leave(f: Flight) {
    const c = this.c, r = this.ride, dir = d1.copy(r.fwd); this.skin.burst(this.glow.setRGB(...rgb(r.arm.main.glow, 4)), 0.8); this.sound.splash(); f.vel.copy(dir).multiplyScalar(900); f.throttle = 0.5; f.boost = 0; const n = r.taken, clean = r.bumps === 0; let pay = n * SHINE; if (clean) pay += CLEAN;
    const key = `t${r.arm.seed.toString(36)}`, old = c.best(key), t = this.armT, fast = old === null || t < old; if (fast) c.setBest(key, t);
    if (pay) c.pay(pay, n ? `${n} ${n === 1 ? 'light' : 'lights'} from the river${clean ? ', and never touched the sides' : ''}` : 'Never touched the sides'); c.say(`Out in ${t.toFixed(1)} seconds`, old === null ? 'First time through this arm' : fast ? `Your best here. It was ${old.toFixed(1)}` : `Your best here is ${old.toFixed(1)}`); this.voice.one(fast && old !== null ? 'best' : 'leave', 0, true); c.announce(c.world.sys.star.name, starDescription(c.world.sys.star.kind), 5); this.release(true);
  }
  /** Lets go of everything, wherever the ship is. `well`: it came out as it should. */
  release(well = false) {
    if (this.where === 'out') return; this.where = 'out'; const w = this.world; w.sealed = null; w.self.uLampN.value = 0; this.c.audio.aside = 0; this.meet.dob.grab = 0; this.ride.yaw = this.ride.pitch = 0; this.skin.held = false; if (!well) { this.skin.burst(this.glow.setRGB(0.1, 0.4, 0.7), 0.4); this.voice.hush(); } this.sound.hush(); this.rest();
  }
  private rest() { this.tube.visible = false; this.view.visible = false; this.sea.visible = false; for (const m of this.mouths) m.group.visible = false; }
  /** The pulse drive will take a ship out of anything: it is left by the mouth it went in at. */
  private hopOut() { const c = this.c, f = c.flight; f.mode = 'fly'; this.release(); const out = d1.copy(c.at).negate().normalize(); c.put(d2.copy(c.at).addScaledVector(out, MOUTH * 2.2), d3.copy(c.at).addScaledVector(out, 1e6), 400, true); this.voice.one('gaveUp', 0, true); }
  private turned(t: Thing) {
    const c = this.c, id = `w:${starId(this.star)}`; this.said.add('turned'); this.ride.surge = 1; this.wheelT = 0; if (this.open || c.has(id) || this.wheels >= 2) { this.sound.wheel(); return; }
    c.done(id); const first = !c.has('wheel1'); c.done(first ? 'wheel1' : 'wheel2'); this.sound.wheel(); c.shake(0.4); c.say('Sluice wheel turned', first ? 'One of two. The other is down another arm' : 'Both of them. Now for the dam'); this.voice.all(first ? 'wheel1' : 'wheel2', true); void t;
  }
  private wheelT = 99; private hush = 0;

  // ---- Every frame
  update(dt: number) {
    const c = this.c, f = c.flight, r = this.ride; this.secs += dt; this.wheelT += dt; if ((this.hush -= dt) < 0) { this.hush = 1; c.traffic?.calm(); /* Whoever was after them out there has lost them. */ } if (!this.ready) { spend(5, () => !!this.work.next().done); if (!this.ready) return; } if (this.plan) spend(2, () => !!this.plan?.next().done);
    this.voice.update(dt, c); this.skin.update(dt, c.time); if (!this.inside) return;
    if (this.where !== 'between' && f.mode !== 'fly') { if (f.mode === 'pulse') this.hopOut(); else this.release(); return; }
    if (this.where !== 'between' && c.flying && f.pos.distanceToSquared(this.last) > 9e6) { this.release(); return; }
    c.audio.aside = 0.35;
    if (this.where === 'over' && this.skin.cover >= 1) { this.swap(); return; } if (this.where === 'between') { if (this.secs > 4) this.dispose(); return; }
    if (c.flying) this.armT += this.where === 'in' || this.where === 'back' ? dt : 0;
    if (this.where === 'hollow' || this.where === 'over') {
      const M = this.meet; if (c.input.pressed('Space', 'Enter', 'Escape')) M.skip = true; if (this.where === 'hollow') { M.update(dt, c, f.pos); const d = M.through(f.pos); if (d && c.flying) this.cross(d); } this.tube.visible = this.meet.t < 6 && !M.busy && !(this.homeDoor!.lit > 0.7); this.colour(LONG, 1); this.sound.bedAt(1, 700 + f.vel.length() * 0.4, 0, 1); this.world.sealed = this.seal; this.tubes(dt, 1);
      this.things.begin(M.at); M.draw(c.time, f.pos); this.things.light(d1.copy(M.at).sub(f.pos).normalize().multiplyScalar(-0.7).add(M.above).normalize(), k1.copy(this.glow).multiplyScalar(1.6).add(LAMPLIGHT), k2.copy(this.glow).multiplyScalar(0.5).addScalar(0.10)); this.things.end(c.time); this.lamps(0.9); return;
    }
    // ---- On the river.
    const A = r.arm, S = r.section.kind, s = r.s; this.colour(s, r.dir); const calm = smoothstep(0, 5500, s); this.world.sealed = s > 5800 ? this.seal : null; this.sound.bedAt(smoothstep(-900, 300, s), r.v, take(r.track.rough, s), take(r.track.hall, s)); this.tubes(dt, 1); this.lamps(calm); this.tell(S);
    if (r.dir > 0 && s > LONG - 16_000 && this.plan) spend(4, () => !!this.plan?.next().done);
    this.drawRiver(c.time); void A; void lerp;
  }
  /** The light things stand in, from the water about them. */
  private colour(s: number, dir: number) { const T = this.ride.track, i = clamp(Math.round((s + dir * 1200) / STEP), 0, T.glow.length / 3 - 1) * 3; this.glow.setRGB(T.glow[i]!, T.glow[i + 1]!, T.glow[i + 2]!); this.seal.copy(this.glow).multiplyScalar(0.45).addScalar(0.12); }
  private lamps(k: number) { const L = this.world.self; L.uLampN.value = 2; L.uLamp.value[0]!.set(26, 40, -60, 400); L.uLampC.value[0]!.set(this.glow.r + 0.3, this.glow.g + 0.3, this.glow.b + 0.3).multiplyScalar(420 * k); L.uLamp.value[1]!.set(-40, -20, 10, 300); L.uLampC.value[1]!.set(this.glow.g + 0.2, this.glow.b + 0.2, this.glow.r + 0.2).multiplyScalar(130 * k); }
  private tubes(dt: number, dim: number) { const r = this.ride; if (r.fresh) { r.fresh = false; this.tube.setGlints(r.glints, r.arm.glints.length); } this.tube.update(dt, { s: r.s, dir: r.dir, alt: r.alt, time: this.c.time, speed: r.v, lit: smoothstep(0.1, 0.9, r.surge), dim }); }
  private drawRiver(time: number) {
    const T = this.things, r = this.ride, G = r.pos; let sea = false; T.begin(G);
    for (const t of this.far0) {
      const z = r.ahead(t); if (z > 9000 || z < -2600 || r.gone.has(t.id)) continue; const s = r.where(t); if (s < 250 || s > LONG - 250) continue; const grow = smoothstep(9000, 7600, z), inF = t.alt && (s < r.arm.fork.a || s > r.arm.fork.b); if (inF && t.kind !== 'wheel') { /* Its branch has closed behind it: it goes on in the main water. */ } r.place(t.alt && !inF, s, t.x, t.y, d1, FR); r.facing(q1, FR);
      const rock = t.kind === 'rock' || t.kind === 'beam' || t.kind === 'crate'; if (rock) { spinOf(t.seed, time * t.spin, 1, q2); T.put(t.kind as Model, d1, q2, t.size * grow); continue; }
      // Whole places bob and lean, and turn round slowly enough to be read.
      const w = t.seed % 100; q1.multiply(q2.setFromEuler(e.set(0.18 * Math.sin(time * 0.31 + w), (t.kind === 'traveller' ? (r.dir > 0 ? Math.PI : 0) : w + time * 0.05 * (t.spin >= 0 ? 1 : -1)), 0.2 * Math.sin(time * 0.23 + w * 2), 'YXZ')));
      if (t.kind === 'sea') { sea = true; this.sea.pos.copy(d1); this.sea.group.quaternion.copy(q1); this.sea.group.scale.setScalar(Math.max(grow, 0.01)); this.sea.update(time, this.glow); }
      else if (t.kind === 'wheel') { r.facing(q1, FR); q1.multiply(q2.setFromAxisAngle(Z, this.c.has(`w:${starId(this.star)}`) || this.open || this.wheelT < 90 ? time * 0.9 : 0.1 * Math.sin(time * 1.4))); T.put('wheel', d1, q1, t.size * grow); }
      else if (t.kind === 'hulk') T.put('hulk', d1, q1.multiply(q2.setFromAxisAngle(Z, time * 0.09)), (t.size / T.radius('hulk')) * grow);
      else if (t.kind === 'traveller') { const m = (['traveller', 'courier', 'shuttle'] as const)[t.seed % 3]!; T.put(m, d1, q1, (t.size / T.radius(m)) * 1.15 * grow); }
      else {
        T.put(t.kind as Model, d1, q1, grow);
        if (t.kind === 'lighthouse') { d2.set(0, 127, 0).applyQuaternion(q1).add(d1); for (const k of [0, Math.PI]) T.beam(d2, q2.copy(q1).multiply(q3.setFromEuler(e.set(-0.06, time * 0.8 + k, 0, 'YXZ'))), 1500 * grow, 170 * grow); }
        if (t.kind === 'clock') for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, h = time * 0.35; q3.setFromAxisAngle(up, a); d3.set(0, 32, 32.6).applyQuaternion(q3); for (const [l, sp] of [[20, 1], [13, 1 / 12]] as const) { d2.copy(d3).applyQuaternion(q1).add(d1); q2.copy(q1).multiply(q3).multiply(q4.setFromAxisAngle(Z, -h * sp - (l < 15 ? 1 : 0))); T.put('hand', d2, q2, l * grow); } }
      }
    }
    this.sea.visible = sea; T.light(d1.copy(r.fwd).multiplyScalar(-0.55).add(d2.set(r.f.ux + r.f.rx * 0.6, r.f.uy + r.f.ry * 0.6, r.f.uz + r.f.rz * 0.6).applyQuaternion(r.quat)).normalize(), k1.copy(this.glow).multiplyScalar(2.2).addScalar(2.6), k2.copy(this.glow).multiplyScalar(0.7).addScalar(0.22)); T.end(time);
  }
  /** What Tamsin has to say about it, as it goes by. */
  private tell(S: string) {
    const r = this.ride, F = r.arm.fork, before = r.dir > 0 ? r.s > F.a - 5200 && r.s < F.a : r.s < F.b + 5200 && r.s > F.b, after = r.dir > 0 ? r.s > F.b : r.s < F.a;
    if (before) { if (!this.said.has('fork')) { this.said.add('fork'); if (this.stiff) this.voice.all('fork', true); else this.voice.one(this.open ? 'forkAgain' : 'forkDone'); } } else if (after && this.stiff && this.said.has('fork')) this.once('missed', 'missed');
    // Somewhere quiet, one more piece of what happened. Not to anybody who is still finding out what the place is.
    if (this.armT > 9 && this.c.has('hollow') && !this.voice.busy && !this.said.has('tale') && S !== 'hall' && (r.dir > 0 ? r.s < F.a - 12e3 || r.s > F.b : r.s > F.b + 12e3 || r.s < F.a)) { this.said.add('tale'); let n = 1; while (n < 9 && this.c.has(`tale${n}`)) n++; if (n > 8) this.voice.one('tales'); else if (n < 4 || this.open) { this.c.done(`tale${n}`); this.voice.all(`tale${n}` as Cue); } }
    if (S === 'hall') { const big = this.far0.find((t) => t.kind === 'sea' || t.kind === 'hulk'); if (this.armT > 4) this.once('hall', big && !this.c.has(`saw-${big.kind}`) ? (this.c.done(`saw-${big.kind}`), big.kind as Cue) : 'hall'); }
    if ((this.hushT -= 1) > 0) return; this.hushT = 12; for (const t of this.far0) { const z = r.ahead(t); if (z < 1800 && z > 300 && t.kind in TELL && !this.said.has(t.kind)) { this.said.add(t.kind); this.voice.one(t.kind as Cue, 200); } }
  }

  // ---- For whoever asks
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number): number | null {
    if (this.where === 'hollow') return this.meet.watch(pos, quat, dt); if (this.where !== 'in' && this.where !== 'back') return null;
    const r = this.ride, k = smoothstep(500, 5600, r.v); this.slowT += (k - this.slowT) * damp(3, dt || 0.016);
    // The eye looks a little further down the river than the ship does. Not from the seat: there it is the ship that turns the head.
    if (pos.distanceToSquared(r.pos) > 200 && r.s > 300) { r.gaze(1000, d1); d2.copy(d1).sub(pos).normalize(); d3.set(0, 1, 0).applyQuaternion(quat); lookQuat(d2, d3, q1); quat.slerp(q1, 0.8 * smoothstep(300, 2500, r.s + (r.dir > 0 ? 0 : 1500))); } return 64 + 26 * this.slowT;
  }
  /** Whether the dam is in the way of it. */
  private behind(p: THREE.Vector3) { const f = this.c.flight.pos, l = d1.copy(p).sub(f).length(); return this.meet.wall(f, d1.divideScalar(l || 1), l - 60) < l - 60; }
  goal() {
    const r = this.ride; if (this.where === 'in' || this.where === 'back') {
      const F = r.arm.fork, near = r.dir > 0 ? r.s < F.b : r.s > F.a; return { title: this.where === 'in' ? 'The Undertow' : `On the way to ${this.star.name}`, step: this.stiff && near ? 'Take the slow side of the fork and fly through the sluice wheel' : 'Stay in the bright water to go faster. Pick up the lights' };
    }
    if (this.where !== 'hollow') return null; const M = this.meet; if (M.state === 'strain') return { title: 'Break the dam', step: `Shoot the hot pins. ${M.left} left${M.pins.some((p) => p.hull > 0 && !this.behind(p.pos)) ? '' : ', round the other side of the dam'}` }; if (M.state === 'crack' || M.state === 'bang') return { title: 'Break the dam', step: 'Fly into the crack at full speed' };
    return M.state === 'open' ? { title: 'The Meeting', step: 'Every door is open. Fly into the one you want' } : { title: 'The Meeting', step: this.wheels ? 'One sluice wheel turned. Fly through the lit door and find another' : 'Fly through the lit door. Turn two sluice wheels to weaken the dam' };
  }
  sights(): { key: string; pos: THREE.Vector3; label: string; sub?: string; css?: string; edge?: boolean }[] {
    const r = this.ride, out: ReturnType<Passage['sights']> = []; if (this.where === 'hollow') {
      const M = this.meet; if (M.busy) return out; for (const [i, d] of M.doors.entries()) if (d.lit > 0.5) out.push({ key: `wu-door${i}`, pos: d.at, label: d.home ? `Back to ${d.star.name}` : d.star.name, sub: d.home ? 'The way you came in' : `${d.ly.toFixed(1)} light years. ${starDescription(d.star.kind)}`, css: d.home ? '#9fb4c8' : '#7fe0ff', edge: true }); else if (!d.home && this.c.flight.pos.distanceTo(d.at) < 2600) out.push({ key: `wu-door${i}`, pos: d.at, label: `Door to ${d.star.name}`, sub: 'Shut until the dam is gone', css: '#8a93a0' });
      if (M.state === 'strain') M.pins.forEach((p, i) => { if (p.hull > 0) { const b = this.behind(p.pos); out.push({ key: `wu-pin${i}`, pos: p.pos, label: 'Hot pin', sub: b ? 'Behind the dam. Fly round to it' : 'Shoot it', css: b ? '#c98a5a' : '#ffb347', edge: true }); } });
      if (M.state === 'open') out.push({ key: 'wu-house', pos: M.house, label: 'Tamsin’s house', sub: 'Dobbin is holding it still', css: '#ffd08a', edge: true }); if (M.state === 'crack') out.push({ key: 'wu-crack', pos: M.at, label: 'The crack', sub: 'Fly in, flat out', css: '#ffb347', edge: true }); return out;
    }
    if (this.where !== 'in' && this.where !== 'back') return out; const F = r.arm.fork, d = r.dir, s = d > 0 ? r.s - F.a : F.b - r.s; if (s > -4500 && s < 2600) for (const alt of [false, true]) { const quick = alt === F.quick; r.place(alt, d > 0 ? F.a + 4300 : F.b - 4300, 0, 0, alt ? s2 : s1); out.push({ key: `wu-way${alt ? 1 : 0}`, pos: alt ? s2 : s1, label: quick ? 'Quick water' : 'Slow water', sub: quick ? 'Narrow and rough' : this.stiff ? 'The sluice wheel is this way' : 'Wide and calm', css: quick ? '#ff9f6a' : '#8fe3ff', edge: true }); }
    if (this.stiff && s >= 2600) { const w = this.far0.find((t) => t.kind === 'wheel'); if (w && r.ahead(w) > 0 && r.alt === w.alt) { r.place(w.alt, r.where(w), w.x, w.y, s1); out.push({ key: 'wu-wheel', pos: s1, label: 'Sluice wheel', sub: 'Fly through the middle', css: '#ffd76a', edge: true }); } }
    return out;
  }
  dispose() { this.release(); if (crossing.is === this) crossing.is = null; this.sound.dispose(); this.tube.dispose(); this.things.dispose(); this.sea.dispose(); this.view.dispose(); this.skin.dispose(); for (const m of this.mouths) m.dispose(); this.mouths = []; }
}
/** The one with somebody in it, between two stars. */
export const crossing: { is: Passage | null } = { is: null };
const TELL = { lighthouse: 1, street: 1, clock: 1, orchard: 1, carriage: 1, traveller: 1 };
const d1 = V(), d2 = V(), d3 = V(), d4 = V(), s1 = V(), s2 = V(), up = V().set(0, 1, 0), Z = V().set(0, 0, 1), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), e = new THREE.Euler(), LAMPLIGHT = new THREE.Color(3.0, 2.5, 1.9), k1 = new THREE.Color(), k2 = new THREE.Color(); void TAU; void HUES;
const FR = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1, ux: 0, uy: 1, uz: 0, rx: 1, ry: 0, rz: 0, r: 500 };
