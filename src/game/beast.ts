import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import type { AndroidPose } from '../render/android';
import type { PlanetBody } from '../render/planet';
import { hurry, steedOf, type Ride } from '../render/odd-steed';
import { FRAME } from '../universe/smallarms';
import { Bucking, TEMPER, pacesOf, startles, type BeastSave, type Build, type Paces, type Temper } from '../universe/beasts';
import type { Gauges } from '../ui/hud';
import type { Ctx } from './field';
import { lookQuat } from './flight';
import type { Footing } from './footing';
import type { Mount, Reins } from './ride';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const up = V(), side = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), m4 = new THREE.Matrix4(), q1 = Q(), q2 = Q(), ABOUT = new THREE.Quaternion(0, 1, 0, 0);

/** What it is up to when nobody is on it. */
export type Mind = 'wait' | 'follow' | 'come' | 'dig' | 'guard' | 'flee' | 'home';
/** What it tells whoever keeps it. */
export interface PetHooks {
  /** A foot down, or all of them: how hard, 0 to 1. */ step(p: Pet, hard: number): void;
  /** The rider has come off: which way, how hard, and why. */ threw(p: Pet, v: V3, hard: number, why: 'buck' | 'balk' | 'land' | 'fright'): void;
  /** It has given in. */ won(p: Pet): void;
}
const FLYER: Paces = { walk: 1.7, trot: 3.6, gallop: 6, turn: 2.6, wide: 1.4, climb: 1.1, drop: 1e9, leap: 1, wind: 15, swims: true };

/**
 * One of the player's own, or one that is about to be: where it is, how it moves with somebody on it and without, and what it looks
 * like doing so. Everything is in the planet's axes.
 */
export class Pet implements Mount {
  readonly id: string;
  readonly steed: Ride;
  readonly paces: Paces;
  readonly pos = V();
  /** The way it faces, level. */ readonly face = V().set(0, 0, 1);
  /** Along the way it faces, and up. */ v = 0; vy = 0;
  aloft = false; swimming = false;
  /** Flying, and which way: null on its feet. */ wing: V3 | null = null;
  mind: Mind = 'wait'; /** Where it is going, if `mind` has a place in it. */ readonly goal = V(); idle = 0;
  ridden = false;
  /** Breath left, 0 to 1. */ wind = 1; private blown = false;
  /** While it is still making up its mind about being sat on. */ buck: Bucking | null = null;
  /** Seconds of running wherever it likes. */ fright = 0;
  /** Asleep, 0 to 1. */ sleep = 0;
  graze = 0; rear = 0;
  private spin = 0; private climbing = 0; private lean = 0; private nod = 0; private squat = 0; private held = 0; private stall = 0; private falls = 0; private flap = 0; private beats = 0; private hop = 0; private bank = 0; private still = 0; private whoop = 0; private sure = 0; private hull = -1; private ask = 0;
  /** Which way the rider looks. */ private look = V().set(0, 0, 1); private tilt = -0.14; private third = true; private boom = 5; private eye = V(); private roll = 0;
  private n = 0;
  /** The last height under it, over the datum. */ ground = 0;
  readonly temper: Temper;

  constructor(readonly body: PlanetBody, world: Parameters<typeof steedOf>[0], time: { value: number }, readonly build: Build, readonly size: number, ph: number, shade: number, readonly seed: number, /** Null until it is somebody's. */ public rec: BeastSave | null, private hooks: PetHooks, temper: Temper, fresh: THREE.BufferGeometry | null = null) {
    this.id = `beast${rec?.id ?? 'wild'}`; this.temper = rec?.temper ?? temper;
    this.steed = steedOf(world, body.lit, time, build, size, ph, shade, fresh);
    this.paces = build.kind === 'ground' ? pacesOf(build.spec.g, size, seed) : FLYER; const k = hurry(build); if (k !== 1) this.paces = { ...this.paces, walk: this.paces.walk * Math.min(1, k * 1.2), trot: this.paces.trot * k, gallop: this.paces.gallop * k };
    body.group.add(this.steed.group);
    if (rec) this.steed.dress(rec.tack);
  }
  get name() { return this.rec?.name ?? 'It'; }
  get trust() { return this.rec?.trust ?? 0; }
  get flies() { return this.build.kind === 'air'; }
  get R() { return this.body.def.radius; }
  get speed() { return this.wing ? this.wing.length() : Math.abs(this.v); }
  /** Metres off the ground. */ get high() { return this.pos.length() - this.R - this.ground; }
  /** Metres from its middle to where one stands to be beside it. */ get girth() { return this.steed.half + 0.75; }
  put(p: V3, face: V3) { this.pos.copy(p); up.copy(p).normalize(); this.face.copy(face).addScaledVector(up, -face.dot(up)); if (this.face.lengthSq() < 1e-6) this.face.set(up.y, up.z, -up.x).cross(up); this.face.normalize(); this.look.copy(this.face); this.ground = this.under(p); if (!this.wing) this.pos.setLength(this.R + Math.max(this.ground, this.afloat)); this.v = this.vy = 0; }
  private get afloat() { return this.body.def.ocean ? -this.steed.back * (this.flies ? 0.12 : 0.84) : -Infinity; }
  private under(p: V3) { return this.body.heightAt(t4.copy(p).normalize()); }
  /** Beside its head, and beside where one gets on. */
  muzzle(out: V3) { return out.copy(this.pos).addScaledVector(this.face, this.steed.nose + 0.35); }

  // ---- On its feet

  /** One step: `want` metres a second towards `aim`. Returns how much of a wall it met, 0 to 1. */
  private walk(dt: number, want: number, aim: V3 | null, jump: boolean, floor: (p: V3) => number, collide: ((p: V3, r: number) => void) | null) {
    const P = this.paces, g = this.body.def.gravity, m = this.size, b = this.steed.bear;
    up.copy(this.pos).normalize();
    this.face.addScaledVector(up, -this.face.dot(up)).normalize();
    side.crossVectors(up, this.face);
    const flat = Math.abs(this.v) / P.gallop, rate = lerp(P.turn, P.wide, Math.min(1, flat * 1.2)) * (this.aloft ? 0.25 : 1);
    let turn = 0;
    if (aim) { const a = Math.atan2(aim.dot(side), aim.dot(this.face)); turn = clamp(a * 3.4, -rate, rate); if (Math.abs(a) > 1.1 && want > P.walk) want = Math.max(P.walk, want * 0.5); }
    this.spin += (turn - this.spin) * damp(7, dt);
    this.face.applyAxisAngle(up, this.spin * dt);
    side.crossVectors(up, this.face);
    // What is under it, and in front.
    const r = Math.max(0.35, m * 0.42), h = floor(this.pos), y0 = this.pos.length() - this.R;
    const hf = floor(t1.copy(this.pos).addScaledVector(this.face, r)), hb = floor(t1.copy(this.pos).addScaledVector(this.face, -r)), hl = floor(t1.copy(this.pos).addScaledVector(side, r * 0.8)), hr = floor(t1.copy(this.pos).addScaledVector(side, -r * 0.8));
    const ahead = clamp((hf - hb) / (2 * r), -1.6, 1.6), left = clamp((hl - hr) / (1.6 * r), -0.8, 0.8);
    this.ground = h;
    let wall = 0;
    const far = 0.9 + m * 0.5 + Math.max(0, this.v) * 0.32, hp = floor(t1.copy(this.pos).addScaledVector(this.face, far * (this.v < -0.1 ? -1 : 1))), rise = (hp - h) / far, sea = this.body.def.ocean ? 0 : -Infinity, brave = this.temper === 'brave' ? 1.5 : 1;
    if (!this.aloft) {
      if (rise > P.climb) wall = 1;
      else if (h - hp > P.drop * brave && rise < -1.1 && hp > sea - 0.5) wall = 1;
      else if (!P.swims && hp < sea - this.steed.back * 0.5 && h > hp) wall = 1;
      if (wall && !jump) want = Math.min(want, 0);
      else want *= 1 - 0.5 * saturate(ahead / P.climb) * (want > 0 ? 1 : 0);
    }
    this.swimming = h < this.afloat;
    if (this.swimming) want = clamp(want, -1, 1.9 + 0.5 * m);
    if (!this.aloft) this.v += clamp(want - this.v, -(wall ? 26 : 11) * dt, (this.v < P.walk ? 7 : 4.2) * (0.7 + 0.5 * this.trust) * dt);
    // Going.
    t2.copy(this.pos);
    this.pos.addScaledVector(this.face, this.v * dt);
    if (collide) { t3.copy(this.pos); collide(this.pos, Math.max(0.45, this.steed.half + 0.12)); const s = t3.sub(this.pos).length(); if (s > 0.002 && dt > 0) { this.v *= Math.max(0, 1 - (s / Math.max(0.01, Math.abs(this.v) * dt)) * 0.6); } }
    const y1 = Math.max(floor(this.pos), this.afloat);
    if (this.aloft) {
      this.vy -= g * dt;
      let y = y0 + this.vy * dt;
      if (y <= y1 && this.vy <= this.climbing + 0.1) {
        y = y1; this.aloft = false;
        const hit = -this.vy; this.squat = Math.min(0.55, hit * 0.045); this.hooks.step(this, saturate(hit / 12));
        if (this.ridden && !this.buck && hit > 11 + this.trust * 7 + m) this.throwOff(0.7, 'land');
        this.vy = 0; this.climbing = 0;
      }
      this.pos.setLength(this.R + y);
    } else {
      const was = this.climbing, rate1 = dt > 0 ? (y1 - y0) / dt : 0;
      if (jump && !this.swimming) { this.vy = Math.sqrt(2 * g * P.leap) + Math.max(0, was * 0.5); this.aloft = true; this.v = Math.max(this.v, Math.min(P.trot, this.v * 1.1 + 1.5)); this.pos.setLength(this.R + y0 + this.vy * dt); this.hooks.step(this, 0.4); }
      // Over the brow of a hill at a gallop, all of the feet leave.
      else if (y0 - y1 > 0.22 + Math.abs(this.v) * dt * 0.55 || (this.v > P.trot * 1.3 && was > 1.4 && rate1 < was - 4.5)) { this.aloft = true; this.vy = clamp(was, -8, 6.5); this.pos.setLength(this.R + y0 + this.vy * dt); }
      else { this.pos.setLength(this.R + y0 + (y1 - y0) * (y1 > y0 ? damp(20, dt) : damp(26, dt))); this.climbing += (rate1 - this.climbing) * damp(9, dt); }
    }
    b.ahead += (((this.aloft ? this.vy * 0.045 : this.swimming ? 0.12 : ahead) ) - b.ahead) * damp(this.aloft ? 5 : 10, dt);
    b.left += ((this.aloft || this.swimming ? 0 : left) - b.left) * damp(9, dt);
    this.lean += (clamp(-this.spin * this.v * 0.022, -0.3, 0.3) - this.lean) * damp(6, dt);
    if (this.swimming && this.v > 0.4 && Math.random() < dt * 3) this.hooks.step(this, 0.1);
    return wall;
  }

  // ---- On its wings

  private get strength() { return clamp(this.size / 3, 0.75, 1.4); }
  /** Off the ground: a crouch, a leap, and a great deal of noise. */
  rise() { if (this.wing) return; up.copy(this.pos).normalize(); this.wing = V().copy(this.face).multiplyScalar(Math.max(6.5, this.v)).addScaledVector(up, 6.5); this.flap = 1; this.v = 0; this.aloft = false; this.hop = 1.6; this.pos.addScaledVector(up, 0.25); this.hooks.step(this, 0.7); }
  /** `aim` is where it is asked to go, one long. `beat` is how hard it is working, `fold` how far it has shut its wings, and `brake` spreads them. */
  private soar(dt: number, aim: V3, beat: number, fold: number, brake: number, floor: (p: V3) => number) {
    const w = this.wing!, G = Math.min(9.5, this.body.def.gravity) * 0.62 + 1.6, b = this.steed.bear;
    up.copy(this.pos).normalize();
    let s = Math.max(0.5, w.length()); const dir = t1.copy(w).divideScalar(s);
    this.ground = floor(this.pos); const base = Math.max(this.ground, this.body.def.ocean ? 0 : -Infinity), high = this.pos.length() - this.R - base - this.steed.stand;
    this.hop = Math.max(0, this.hop - dt); if (this.hop > 0) beat = 1;
    // Turning costs the same wherever one is going; less when it is big.
    const w0 = (1.75 / Math.sqrt(this.size / 2.4)) * (0.7 + 0.5 * smoothstep(5, 14, s)) * (1 + brake * 0.5), ang = Math.acos(clamp(dir.dot(aim), -1, 1));
    side.crossVectors(dir, aim);
    if (side.lengthSq() > 1e-8) dir.applyAxisAngle(side.normalize(), Math.min(ang, Math.min(w0, ang * 2.6) * dt));
    // Which way that turns, seen from above, is how far it leans.
    const cross = t2.copy(w).cross(aim).dot(up) / Math.max(1, s), lean = clamp(cross * 1.35, -1.15, 1.15) * smoothstep(3, 10, s);
    this.bank += (lean - this.bank) * damp(3.2, dt);
    // Height for speed, and back again.
    const rise = dir.dot(up), thin = smoothstep(900, 600, high), push = beat * 7.4 * this.strength * thin, drag = (0.0032 * (1 - 0.55 * fold) + brake * 0.02) * s * s + 0.12;
    s += (-G * rise * (rise > 0 ? 0.82 : 1 + 0.6 * fold) + push - drag) * dt;
    // Too slow to hold itself up: the nose goes down whether anybody asked or not.
    const slow = smoothstep(8.5, 4, s) * (1 - Math.min(1, beat * 1.4));
    if (slow > 0) { dir.addScaledVector(up, -slow * 1.5 * dt).normalize(); }
    s = clamp(s, 2.5, 62);
    w.copy(dir).multiplyScalar(s);
    // Beating straight down holds it up as well as pushing it on, and a spread wing near the ground rides on what is under it.
    const lift = beat * 1.9 * thin + (high < this.size * 1.6 && dir.dot(up) < 0.02 && !fold ? 1.3 : 0) - slow * 2.2;
    this.pos.addScaledVector(w, dt).addScaledVector(up, lift * dt);
    let y = this.pos.length() - this.R; const least = base + this.steed.stand * 0.2, sink = -w.dot(up);
    if (y < least + 0.35 && this.hop < 1.1) {
      if (sink > 13 || (s > 34 && sink > 6)) { this.touch(s * 0.25); this.hooks.step(this, 1); this.squat = 0.6; if (this.ridden) this.throwOff(0.9, 'land'); y = least; }
      else if (s < 15 || brake > 0.2) { this.touch(s * 0.55); this.squat = 0.25; this.hooks.step(this, 0.4); y = least; }
      else { // Too fast to land: skims, and is asked to go up a bit.
        y = least + 0.35; const k = w.dot(up); if (k < 0) w.addScaledVector(up, -k * 1.1);
      }
      this.pos.setLength(this.R + Math.max(y, least));
    }
    if (!this.wing) return;
    this.face.copy(dir).addScaledVector(up, -dir.dot(up)); if (this.face.lengthSq() > 1e-5) this.face.normalize();
    this.nod += (Math.asin(clamp(dir.dot(up), -1, 1)) + brake * 0.4 - this.nod) * damp(5, dt);
    this.flap += (Math.max(beat, brake * 0.75, slow) - this.flap) * damp(4.5, dt);
    b.shut += (fold * 0.52 - b.shut) * damp(5, dt);
    b.amp += (lerp(0.07, 1, this.flap) - b.amp) * damp(6, dt);
    b.beat += dt * lerp(0.25, 1.75, this.flap) / Math.pow(this.size / 2.4, 0.45);
    const n = Math.floor(b.beat + 0.75); if (n !== this.beats) { this.beats = n; if (this.flap > 0.25) this.hooks.step(this, -this.flap); }
  }
  private touch(v: number) { this.wing = null; this.v = Math.min(this.paces.gallop, v); this.vy = 0; this.aloft = false; this.stall = 0.5; }
  private throwOff(hard: number, why: 'buck' | 'balk' | 'land' | 'fright') {
    up.copy(this.pos).normalize(); side.crossVectors(up, this.face);
    const on = this.wing ? t1.copy(this.wing).multiplyScalar(0.6) : t1.copy(this.face).multiplyScalar(why === 'balk' ? Math.max(5, this.v * 0.7) : this.v * 0.4);
    this.hooks.threw(this, on.addScaledVector(up, 3.4 + 2 * hard).addScaledVector(side, -(this.buck?.lean ?? (Math.random() - 0.5)) * 3.4).clone(), hard, why);
  }

  // ---- With somebody on it

  taken(by: boolean) {
    this.ridden = by; this.idle = 0; this.sleep = 0; this.held = 0; this.hull = -1; this.sure = 0;
    if (by) { this.look.copy(this.face); this.tilt = -0.16; this.eye.set(0, 0, 0); this.mind = 'wait'; }
    else { if (this.pose) this.pose.ride = undefined; this.pose = null; if (this.wing) { this.mind = 'follow'; this.idle = 0; } }
  }
  private pose: AndroidPose | null = null;
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    dt = Math.min(dt, 0.1);
    up.copy(this.pos).normalize();
    const floor = (p: V3) => on.floor(p), collide = (p: V3, r: number) => on.collide(p, r);
    this.look.addScaledVector(up, -this.look.dot(up)).normalize().applyAxisAngle(up, -k.yaw + k.turn * dt * (this.buck ? 0 : this.wing ? 1.35 : lerp(1.9, 1.25, Math.min(1, this.v / 12))));
    this.tilt = clamp(this.tilt + k.pitch, this.flies ? -1.35 : -1.1, this.flies ? 1.1 : 0.7);
    // Whatever hits the rider has been through some of the animal first.
    const hull = c.armed.kit.hull + c.armed.kit.shield; if (this.hull > 0 && hull < this.hull - 0.5) this.wound((this.hull - hull) * 0.004); this.hull = hull;
    this.sure = Math.max(0, this.sure - dt); this.kit[0] = c.armed.kit.shield / FRAME.shield; this.kit[1] = c.armed.kit.hull / FRAME.hull;
    if (this.buck) return this.rodeo(dt, k, floor);
    if (this.fright > 0) {
      this.fright -= dt;
      if (this.wing) this.soar(dt, t3.copy(this.goal), 1, 0, 0, floor); else this.walk(dt, this.rear > 0.3 ? 0 : this.paces.gallop, this.goal, false, floor, collide);
      this.look.lerp(this.face, damp(2.5, dt)).normalize();
      return this.settle(dt);
    }
    this.wind = Math.min(1, this.wind + dt * (this.wing ? 0.045 + 0.05 * (1 - this.flap) : this.v < this.paces.trot * 1.15 ? 0.11 : 0.02));
    if (this.wing) {
      const spent = this.wind < 0.02 || this.blown, beat = spent ? 0.12 : Math.max(k.go > 0 ? 0.36 : 0, k.lift > 0 ? 0.85 : 0, k.rush ? 1 : 0), brake = k.go < 0 ? 1 : 0, fold = k.lift < 0 ? 1 : 0;
      this.wind = Math.max(0, this.wind - dt * (beat > 0.8 ? 1 / 15 : beat > 0.2 ? 1 / 70 : 0)); if (this.wind < 0.02) this.blown = true; else if (this.wind > 0.3) this.blown = false;
      const p = clamp(this.tilt + 0.13 + (k.lift > 0 ? 0.5 : 0) - fold * 0.75 - brake * 0.14, -1.3, 0.95);
      this.soar(dt, k.aim ? t3.copy(this.wing).normalize() : t3.copy(this.look).multiplyScalar(Math.cos(p)).addScaledVector(up, Math.sin(p)), beat, fold, brake, floor);
      if (this.rec) this.rec.far += this.speed * dt;
      this.whoop += ((fold && this.speed > 38 ? 1 : 0) - this.whoop) * damp(3, dt);
      return this.settle(dt);
    }
    // On its feet. It walks, then trots, and Shift is for being chased or for the pleasure of it.
    const P = this.paces, rush = k.rush && k.go > 0 && !this.blown && this.wind > 0;
    this.held = k.go > 0 ? this.held + dt : 0;
    const lag = this.temper === 'stubborn' ? 0.55 : this.graze > 0.4 && this.temper === 'greedy' ? 0.45 : 0.08;
    let want = k.go > 0 && this.held > lag * (1.4 - this.trust) ? (rush ? P.gallop : this.held < 0.7 ? P.walk : P.trot) : k.go < 0 ? (this.v > 1 ? 0 : -P.walk * 0.6) : 0;
    if (rush) { this.wind -= dt / P.wind; if (this.wind <= 0) { this.blown = true; this.wind = 0; } } else if (this.wind > 0.35) this.blown = false;
    const wet = this.swimming;
    if (this.flies && k.input.pressed('Space')) { if (this.wind > 0.12) { this.rise(); return this.settle(dt); } }
    // Asked for a moment early, in the air over a brow, it is remembered.
    this.ask = !this.flies && k.lift > 0 && k.input.pressed('Space') ? 0.3 : this.ask - dt;
    const jump = this.ask > 0 && !this.aloft && !wet, was = this.v; if (jump) this.ask = 0;
    // At a standstill the head can look about without the rest having to follow.
    const aim = k.aim ? null : k.go || k.turn || Math.abs(this.v) > 0.6 ? this.look : null;
    const wall = this.walk(dt, want, aim, jump, floor, collide);
    if (wall && was > P.trot * 1.15 && this.stall <= 0) {
      // Says no, with all four feet. How politely depends on how well you know each other.
      this.stall = 2.5; this.squat = 0.3; c.audio.steed('snort', 1, this.size, this.seed);
      if (this.trust < 0.45 && was > P.gallop * 0.7) this.throwOff(0.75, 'balk'); else c.say(`${this.name} will not go there`, 'It is too steep or too far down.');
    }
    if (this.rec) this.rec.far += Math.abs(this.v) * dt;
    this.still = Math.abs(this.v) < 0.2 && !k.go ? this.still + dt : 0;
    this.graze += ((this.still > (this.temper === 'greedy' ? 2.5 : 9) && this.still % 14 < 9 && !wet ? 1 : 0) - this.graze) * damp(1.6, dt);
    this.settle(dt);
  }
  /** It would like it to be known that nobody asked. */
  private rodeo(dt: number, k: Reins, floor: (p: V3) => number) {
    const B = this.buck!, b = this.steed.bear, was = B.throwing;
    B.step(dt, -k.turn);
    if (B.throwing && !was) { this.hooks.step(this, 0.6); if (!this.aloft && !this.wing) { this.vy = Math.sqrt(2 * this.body.def.gravity * (0.35 + 0.3 * B.hard)); this.aloft = true; } }
    side.copy(this.face).applyAxisAngle(up, (B.throwing || Math.sin(B.t * 1.7)) * 1.2);
    this.walk(dt, B.throwing ? 3.2 + this.size : 1.2, t3.copy(side), false, floor, null);
    this.rear += ((B.throwing ? Math.sin(B.t * 9) * 0.55 : B.coming ? 0.35 : 0.08 * Math.sin(B.t * 6)) - this.rear) * damp(9, dt);
    b.fold += ((this.aloft ? 0.6 : 0) - b.fold) * damp(12, dt);
    this.lean += (-B.throwing * 0.22 - this.lean) * damp(6, dt);
    this.look.lerp(this.face, damp(0.8, dt)).normalize();
    if (this.flies) { b.shut += ((B.throwing ? 0.15 : 0.6) - b.shut) * damp(9, dt); b.amp += ((B.throwing ? 0.9 : 0.15) - b.amp) * damp(9, dt); b.beat += dt * 2.6; }
    this.settle(dt, true);
    if (B.thrown) { this.throwOff(0.8, 'buck'); } else if (B.done) { this.buck = null; this.hooks.won(this); }
  }
  /** Something went bang. */
  bang(near: number, c: Ctx) {
    if (this.fright > 0 || this.buck) return;
    this.sleep = 0; this.idle = 0;
    if (Math.random() > startles(this.trust, this.temper) * near) return;
    this.fright = this.ridden ? 1.3 : 2.4; this.rear = 1; c.audio.steed('call', near, this.size, this.seed);
    up.copy(this.pos).normalize(); this.goal.copy(this.face).applyAxisAngle(up, (Math.random() < 0.5 ? 1 : -1) * (1 + Math.random()));
    if (this.ridden && this.trust < 0.25 && Math.random() < 0.4) this.throwOff(0.7, 'fright');
  }
  wound(n: number) { if (this.rec) this.rec.hp = Math.max(0.05, this.rec.hp - n / Math.max(0.8, this.size * 0.7)); }
  hurt(n: number) { this.wound(n * 0.006); return true; }

  // ---- By itself

  /** Goes about its business. `me` is the player's feet, if they are out here. */
  live(dt: number, me: V3 | null, c: Ctx, o: { yard: { at: V3; r: number } | null; enemy: V3 | null }) {
    dt = Math.min(dt, 0.1); this.n++;
    if (this.stall > 0) this.stall -= dt;
    up.copy(this.pos).normalize();
    const floor = (p: V3) => this.under(p), P = this.paces;
    this.wind = Math.min(1, this.wind + dt * 0.12);
    let to: V3 | null = null, stop = 1.4 + this.steed.nose, haste = P.walk, look: V3 | null = null;
    const d = me ? me.distanceTo(this.pos) : 1e9;
    if (this.fright > 0) { this.fright -= dt; this.idle = 0; if (this.wing) this.soar(dt, t3.copy(this.goal).addScaledVector(up, 0.2).normalize(), 0.8, 0, 0, floor); else this.walk(dt, this.rear > 0.3 ? 0 : P.gallop * 0.8, this.goal, false, floor, null); return this.settle(dt); }
    if (this.mind === 'follow' && me) { to = me; stop = 2.6 + this.steed.nose + (this.n % 600 < 300 ? 0.6 : 0) + (this.temper === 'dreamy' ? 2.5 : 0); if (d < stop + 2.2 && Math.abs(this.v) < 0.3) stop = d + 1; haste = d > 34 ? P.gallop : d > 9 ? P.trot : Math.max(P.walk, 3.4); }
    else if (this.mind === 'come' && me) { to = me; stop = 2.1 + this.steed.nose; haste = d > 14 ? P.gallop : P.trot; if (d < stop + 0.4 && !this.wing) { this.mind = this.rec?.follow ? 'follow' : 'wait'; this.idle = 0; c.audio.steed('happy', saturate(1.2 - d / 20), this.size, this.seed); } }
    else if (this.mind === 'dig' || this.mind === 'home') { to = this.goal; stop = this.mind === 'home' ? 7 : this.steed.nose * 0.6; haste = this.mind === 'home' ? P.walk * ((this.rec?.hp ?? 1) < 0.5 ? 0.8 : 1.6) : P.trot; }
    else if (this.mind === 'guard' && o.enemy) { to = o.enemy; stop = 0.6 + this.steed.nose * 0.8; haste = P.gallop * 0.85; }
    else if (this.mind === 'flee' && o.enemy) { t3.copy(this.pos).sub(o.enemy).normalize(); to = V().copy(this.pos).addScaledVector(t3, 30); haste = P.gallop; }
    else if (o.yard) {
      // At home: wanders inside the fence and is not in a hurry about any of it.
      const s = Math.floor(c.deals.p.clock / 17 + this.seed % 17), a = (Math.sin(s * 12.9 + this.seed % 97) * 43758.5) % TAU, r = o.yard.r * (0.2 + 0.5 * Math.abs(Math.sin(s * 3.7 + this.seed % 31)));
      up.copy(o.yard.at).normalize(); side.set(up.y, up.z, -up.x).cross(up).normalize(); to = V().copy(o.yard.at).addScaledVector(side, Math.cos(a) * r).addScaledVector(t3.crossVectors(up, side), Math.sin(a) * r); stop = 1.5; haste = P.walk * 0.7;
      up.copy(this.pos).normalize();
    }
    const gap = to ? t1.copy(to).sub(this.pos).addScaledVector(up, -t1.copy(to).sub(this.pos).dot(up)).length() : 0, go = !!to && gap > stop, near = d < 7 && !!me;
    if (this.wing) {
      // Round, down, and in.
      const g = to ?? me ?? this.pos; t3.copy(g).sub(this.pos); const flat = t2.copy(t3).addScaledVector(up, -t3.dot(up)).length(), high = this.high - this.steed.stand;
      const want = flat > 26 ? 15 : Math.max(0, (flat - 6) * 0.45); t3.copy(t2).normalize().multiplyScalar(Math.max(8, flat)).addScaledVector(up, clamp(want - high, -flat * 0.5 - 6, flat * 0.4 + 4)).normalize();
      this.soar(dt, t3, high < want - 1 || this.speed < 9 ? 0.75 : 0.25, 0, flat < 22 ? 1 : 0, floor);
      if (this.wing && (this.speed > 11 && flat < 24)) this.wing.multiplyScalar(Math.exp(-dt * 1.3));
      if (this.wing && flat < 7 && high < 7) this.wing.addScaledVector(up, -dt * 5);
      return this.settle(dt);
    }
    if (go && this.flies && gap > 24 && this.stall <= 0 && this.mind !== 'home') this.rise();
    if (go) { this.idle = 0; look = t3.copy(to!).sub(this.pos).normalize().clone(); } else this.idle += dt;
    if (near && !go && me) look = Math.abs(t1.copy(me).sub(this.pos).normalize().dot(this.face)) < 0.2 || this.mind === 'come' ? t1.clone() : null;
    let want = go ? lerp(P.walk * 0.6, haste, smoothstep(stop, stop + 5, gap)) : 0;
    const wall = this.walk(dt, want, go ? look : null, false, floor, null);
    if (wall && go) { // Round it, then.
      this.hop += dt; this.goalTurn(dt); } else this.hop = 0;
    const lazy = this.temper === 'dreamy' ? 22 : 45;
    this.sleep += ((this.idle > lazy && !o.enemy ? 1 : 0) - this.sleep) * damp(0.7, dt);
    const eat = this.mind === 'dig' ? (go ? 0 : 1) : !go && this.sleep < 0.2 && this.idle > 3 && (this.idle + (this.seed % 9)) % 16 < (this.temper === 'greedy' ? 12 : 8) && d > 2.4 + this.steed.nose ? 1 : 0;
    this.graze += (eat - this.graze) * damp(1.7, dt);
    // Keeps an eye on whoever it belongs to.
    const b = this.steed.bear; let yaw = 0, high = 0;
    if (me && d < 30 && this.graze < 0.3 && this.sleep < 0.3) { t1.copy(me).sub(this.pos); side.crossVectors(up, this.face); yaw = clamp(Math.atan2(t1.dot(side), t1.dot(this.face)), -1.1, 1.1) * (Math.sin(this.idle * 0.4 + this.seed % 7) > -0.3 ? 1 : 0); high = d < 5 ? 0.1 : 0.35; }
    b.yaw += (yaw - b.yaw) * damp(2.6, dt); b.up += (high - this.sleep * 0.5 - b.up) * damp(2.6, dt);
    this.settle(dt);
  }
  private goalTurn(dt: number) { up.copy(this.pos).normalize(); this.face.applyAxisAngle(up, dt * 2.2 * (this.seed % 2 ? 1 : -1)); this.pos.addScaledVector(this.face, dt * 1.2); }

  // ---- How that looks

  private settle(dt: number, bucking = false) {
    const s = this.steed, b = s.bear, P = this.paces;
    if (this.stall > 0 && this.ridden) this.stall -= dt;
    this.squat *= Math.exp(-dt * 4.5);
    if (!bucking) { this.rear *= Math.exp(-dt * 2.6); b.fold += ((this.aloft ? (this.vy > 0 ? 0.62 : 0.28) : 0) - b.fold) * damp(this.aloft ? 7 : 12, dt); }
    if (!this.wing) {
      s.step(dt, this.swimming ? Math.max(1.2, this.v) : this.v, P.walk, P.gallop, this.spin);
      if (this.flies && !bucking) { const run = saturate(this.v / 5); b.shut += (1 - 0.35 * run * smoothstep(3, 6, this.v) - b.shut) * damp(4, dt); b.amp += ((this.stall > 0 ? 0.5 : 0) - b.amp) * damp(5, dt); b.beat += dt * 1.4 * b.amp; }
      this.nod += ((this.flies ? b.ahead * 0.8 - this.graze * 0.45 : 0) - this.nod) * damp(5, dt); this.bank *= 1 - damp(4, dt);
      const f = s.falls; if (f !== this.falls) { this.falls = f; if (Math.abs(this.v) > 0.8 && !this.aloft && !this.swimming) this.hooks.step(this, 0.02 + 0.12 * saturate(this.v / P.gallop)); }
    }
    if (this.ridden) { b.yaw += (clamp(this.spin * 0.28, -0.5, 0.5) - b.yaw) * damp(5, dt); b.up += ((this.v > P.trot ? -0.25 : 0.1) + this.rear * 0.4 - b.up) * damp(4, dt); }
    b.graze = this.graze * (this.v > 1.5 ? 0 : 1); b.crouch = clamp(this.squat + this.sleep * 0.94, 0, 1);
    this.place();
    s.update();
  }
  private tip = 0;
  /** Turns the drawing to match. */
  private place() {
    const g = this.steed.group;
    up.copy(this.pos).normalize(); side.crossVectors(up, this.face).normalize();
    m4.makeBasis(side, up, t1.crossVectors(side, up)); g.quaternion.setFromRotationMatrix(m4);
    this.tip = this.wing || this.flies ? -this.nod : -this.rear * 0.42 - (this.aloft ? clamp(this.vy * 0.018, -0.2, 0.2) : 0);
    const roll = this.wing ? -this.bank : this.lean;
    // Rearing is done from the hips, not from the navel.
    const back = this.steed.beast ? this.steed.beast.g.T * 0.45 * this.size : 0, tip = this.tip;
    q1.setFromAxisAngle(t2.set(1, 0, 0), tip); q2.setFromAxisAngle(t2.set(0, 0, 1), roll);
    g.position.copy(this.pos).addScaledVector(up, this.steed.stand - (this.flies && !this.wing ? this.sleep * this.steed.stand * 0.55 + this.squat * 0.3 : 0));
    if (tip && back && !this.wing) { t2.set(0, 0, -back); t3.copy(t2).applyQuaternion(q1); t2.sub(t3).applyQuaternion(g.quaternion); if (tip < 0) g.position.add(t2); else { t2.set(0, 0, back); t3.copy(t2).applyQuaternion(q1); g.position.add(t2.sub(t3).applyQuaternion(g.quaternion)); } }
    g.quaternion.multiply(q1).multiply(q2);
  }

  /** Where the rider's saddle is, planet axes, and how it is turned: the nose along +Z. */
  private perch(at: V3, turn: THREE.Quaternion) { const g = this.steed.group; this.steed.seat(at, turn); at.applyQuaternion(g.quaternion).add(g.position); turn.premultiply(g.quaternion); return at; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing): boolean {
    if (!this.steed.ready) return false;
    this.perch(pos, quat); quat.multiply(ABOUT);
    const B = this.buck, lean = B ? B.lean * 0.85 : 0;
    // They sit on what they sit on, whichever way up that is just now, but keep their backs as straight as they can.
    pos.addScaledVector(t1.set(0, 1, 0).applyQuaternion(quat), -0.385);
    pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
    this.pose = pose; this.pose.speed = 0; pose.forward = 1; pose.strafe = 0; pose.grounded = true; pose.vy = 0; pose.jet = pose.swim = false; pose.crouch = 0; pose.sit = 0; pose.carry = 0;
    const fast = saturate((this.v - this.paces.trot) / (this.paces.gallop - this.paces.trot)), fore = this.wing ? 0.25 + clamp(-this.nod, -0.2, 0.5) + 0.3 * saturate((this.speed - 25) / 25) : fast * 0.62 - this.rear * -0.2 + (this.aloft ? 0.25 : 0);
    pose.ride = { k: 1, wide: this.steed.half, broad: this.steed.broad, lean: -lean + (this.wing ? 0 : clamp(this.spin * this.v * 0.012, -0.2, 0.2)), fore: B ? 0.15 - Math.abs(this.rear) * 0.3 : fore, whoop: Math.max(this.whoop, B ? smoothstep(0.35, 0.8, Math.abs(B.lean)) : 0) };
    up.copy(this.pos).normalize(); side.crossVectors(up, this.face);
    pose.lookYaw = clamp(Math.atan2(this.look.dot(side), this.look.dot(this.face)), -1.2, 1.2); pose.lookPitch = clamp(this.tilt + 0.1, -0.6, 0.6);
    return this.third;
  }
  off(): V3 { up.copy(this.pos).normalize(); side.crossVectors(up, this.face); return V().copy(this.pos).addScaledVector(side, this.wing ? 0 : this.girth).addScaledVector(up, this.wing ? this.steed.back - 0.4 : 0); }
  stuck(): string | null {
    if (this.buck) return 'You cannot get off while it is bucking';
    if (!this.wing || this.high < 5 || this.sure > 0) return null;
    this.sure = 2.5; return `You are ${Math.round(this.high)} m up. Press E again to jump off`;
  }
  view(out = !this.third) { return (this.third = out); }
  fov() { return 64 + 13 * smoothstep(0.45, 1, this.wing ? this.speed / 48 : this.v / this.paces.gallop * 0.9); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, dt: number) {
    up.copy(this.pos).normalize(); side.crossVectors(up, this.look).normalize();
    const f = t1.copy(this.look).applyAxisAngle(side, -this.tilt).clone(), tilt = this.wing ? -this.bank * 0.28 : 0;
    this.roll += (tilt - this.roll) * damp(4, dt);
    if (!this.third) {
      const q = q1; this.perch(pos, q); t2.set(0, 1, 0).applyQuaternion(q).lerp(up, 0.6).normalize(); pos.addScaledVector(t2, 0.86).addScaledVector(this.face, 0.06);
      lookQuat(f, up, quat);
    } else {
      // Behind the shoulder of the animal, not of the rider, and it takes its time over bumps.
      t2.copy(this.pos).addScaledVector(up, this.steed.back + (this.flies ? this.size * 0.12 : 0) + 0.95);
      if (this.eye.lengthSq() < 1 || this.eye.distanceTo(t2) > 30) this.eye.copy(t2);
      const slip = t3.copy(t2).sub(this.eye), rise = slip.dot(up); this.eye.copy(t2).addScaledVector(up, -rise * (1 - damp(9, dt)));
      const reach = 3.6 + this.size * (this.flies ? 1.75 : 1.25) + Math.min(this.speed, 50) * (this.wing ? 0.06 : 0.05);
      let free = reach;
      for (let i = 1; i <= 8; i++) { const r = (reach * i) / 8; if (on.blocked(t3.copy(this.eye).addScaledVector(f, -r).addScaledVector(up, 0.05 * r))) { free = Math.max(0.6, (reach * (i - 1)) / 8); break; } }
      this.boom = free < this.boom ? free : this.boom + (free - this.boom) * damp(3, dt);
      pos.copy(this.eye).addScaledVector(f, -this.boom).addScaledVector(up, 0.05 * this.boom);
      lookQuat(f, up, quat);
    }
    if (Math.abs(this.roll) > 1e-3) quat.multiply(q2.setFromAxisAngle(t3.set(0, 0, 1), this.roll));
    pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  prompts(): [string, string][] {
    if (this.buck) return [['A D', 'Lean the other way']];
    if (this.wing) return [['Mouse', 'Steer'], ['Space', 'Climb'], ['Shift', 'Beat harder'], ['C', 'Dive'], ['S', 'Brake, land']];
    return this.flies ? [['Space', 'Take off'], ['W', 'Walk']] : [['Shift', 'Gallop'], ['Space', 'Jump']];
  }
  gauges(): Gauges | null {
    const hp = this.rec?.hp ?? 1, state = this.blown ? 'Out of breath' : hp < 0.95 ? `Hurt, ${Math.round(hp * 100)}%` : TEMPER[this.temper].name;
    return { shield: this.kit[0], hull: this.kit[1], energy: this.wind, missiles: null, power: 'Wind', hot: this.wind < 0.98 || hp < 0.95, note: this.buck ? '' : `${this.name}. ${state}` } as Gauges;
  }
  /** The rider's own shield and hull, for the bars. */ kit: [number, number] = [1, 1];
  dispose() { this.steed.dispose(); }
}
