import * as THREE from 'three';
import { TAU, clamp, damp, saturate } from '../core/math';
import { Rng } from '../core/rng';
import type { Rays } from '../render/ruinfx';
import { COLD, type StoneSkin } from '../render/ruinstone';
import { SentinelBody, legAngle, type SentinelPose } from '../render/sentinel';
import type { Masonry } from '../universe/masonry';
import type { Ctx } from './field';
import type { Blow, Quarry, Target } from './munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HOT = [1, 0.42, 0.14] as const, a = V(), b = V();
const turnTo = (from: number, to: number) => { const d = (((to - from) % TAU) + TAU * 1.5) % TAU - Math.PI; return d; };

/** Where one walks about. Everything a sentinel knows is in level metres; `to` and `from` turn those into the axes weapons talk in. */
export interface Yard {
  readonly stone: Masonry; readonly rays: Rays; readonly skin: StoneSkin;
  /** Highest thing to stand on. */ floor(x: number, y: number, z: number): number;
  /** The colour dust has here. */ haze(): readonly [number, number, number];
  to(p: V3, out: V3): V3; from(p: V3, out: V3): V3; dirTo(d: V3, out: V3): V3; dirFrom(d: V3, out: V3): V3;
}
/** The player, as it sees them. */
export interface Prey { x: number; y: number; z: number }
export type SentinelState = 'sleep' | 'wake' | 'stalk' | 'tell' | 'act' | 'rest' | 'stun' | 'dying' | 'dead';
type Attack = 'sweep' | 'slam' | 'lob';

/** By tier: how much it takes, what it deals, how big it is, how fast it goes, and how long it warns. */
export const BUILDS = [{ hull: 450, hit: 20, scale: 0.8, pace: 1.7, tell: 1.25, rest: 1.9 }, { hull: 1000, hit: 29, scale: 1, pace: 2.0, tell: 1.1, rest: 1.6 }, { hull: 1700, hit: 38, scale: 1.24, pace: 2.3, tell: 0.95, rest: 1.35 }] as const;
const SWEEP = 1.75, SLAM = 4.4, LOB = 2.1;

/** How hard something lands, by what it was and where. The plate in front stops shots and blades, and nothing that pushes, bursts or burns. */
export function toll(how: Blow['how'], damage: number, o: { plate: boolean; eye: boolean; core: boolean; open: boolean; frozen: boolean }): number {
  let k = o.core ? 2 : o.eye ? (o.open ? 1.7 : 1.15) : 0.8;
  if (o.plate && (how === 'shot' || how === 'blade')) k = 0.1;
  if (how === 'fire') k = 1.1; else if (how === 'cold') k = 1; else if (how === 'blast') k = Math.max(k, 1); else if (how === 'shove') k = Math.max(k, 1.6); else if (how === 'lift') k = 5;
  return damage * k * (o.frozen ? 1.7 : 1);
}

/**
 * An old machine that minds something. It says what it is about to do, does it, and has to get its breath back: the eye while it
 * winds itself up, and the core on its back at any time, are where to aim.
 */
export class Sentinel implements Quarry, Target {
  readonly key = this;
  state: SentinelState = 'sleep';
  hull: number; readonly most: number;
  readonly body: SentinelBody;
  readonly pose: SentinelPose;
  readonly mid = V(); r = 1;
  private t = 0; private attack: Attack = 'sweep'; private last: Attack = 'slam'; private step = [1, 1, 1]; private from = [V(), V(), V()]; private to = [V(), V(), V()];
  private vel = V(); private rng: Rng; private cold = 0; private frozen = 0; private burn = 0; private sum = 0; private downPlate = 0; private steady = 0; private hurtAt = 0;
  private beam = { a: 0, b: 0, now: 0, struck: 0 }; private marks: { x: number; y: number; z: number; t: number }[] = [];
  private readonly B; private home: { x: number; y: number; z: number; yaw: number };
  onDeath: () => void = () => {};
  onWake: () => void = () => {};
  constructor(readonly tier: 1 | 2 | 3, seed: number, private yard: Yard, at: { x: number; y: number; z: number; yaw: number }, readonly eye: number, readonly core: number) {
    this.B = BUILDS[tier - 1]!; this.rng = new Rng(seed); this.home = at;
    this.hull = this.most = this.B.hull;
    this.body = new SentinelBody(yard.skin, seed, this.B.scale, eye, core, tier > 1);
    const s = this.B.scale;
    this.pose = { x: at.x, y: at.y + 0.62 * s, z: at.z, yaw: at.yaw, look: 0, nod: 0.5, lean: 0, roll: 0, plate: 0, feet: [0, 1, 2].map((i) => this.rest(i, at.x, at.y, at.z, at.yaw, 1.15)) };
    this.r = 1.5 * s; this.place();
    this.body.pose(this.pose);
  }
  get dead() { return this.state === 'dead'; }
  get awake() { return this.state !== 'sleep' && this.state !== 'dead' && this.state !== 'dying'; }
  get foe() { return this.awake; }
  /** Winding up or worn out: the moment for the eye. */
  get open() { return this.state === 'tell' || this.state === 'rest' || this.state === 'stun'; }
  private get scale() { return this.B.scale; }
  private rest(i: number, x: number, y: number, z: number, yaw: number, wide = 1.3) { const l = yaw + legAngle(i), R = wide * this.B.scale, px = x + Math.sin(l) * R, pz = z + Math.cos(l) * R, f = this.yard.floor(px, y + 0.5, pz); return V(px, f > y - 2.5 ? f : y, pz); }
  private place() { a.set(this.pose.x, this.pose.y + 0.25 * this.scale, this.pose.z); this.yard.to(a, this.mid); }
  wake() { if (this.state !== 'sleep') return; this.state = 'wake'; this.t = 0; this.onWake(); }
  /** Broken up some other day: only what is left of it is lying here. */
  bury() { this.state = 'dead'; this.hull = 0; this.body.burst(0); for (let i = 0; i < 60; i++) this.body.fly(0.05, (x, y, z) => this.yard.floor(x, y, z)); this.yard.skin.glow[this.eye] = this.yard.skin.glow[this.core] = 0; }

  // ---- Being hit

  private ball(from: V3, dir: V3, c: V3, r: number, max: number): number | null { b.copy(c).sub(from); const t = b.dot(dir), d2 = b.lengthSq() - t * t; if (t < 0 || d2 > r * r) return null; const d = t - Math.sqrt(r * r - d2); return d > 0 && d < max ? d : null; }
  line(from: V3, dir: V3, max: number) {
    if (this.body.apart) return null;
    const p = this.yard.from(from, V()), d = this.yard.dirFrom(dir, V()), s = this.scale;
    let best = max, part = '';
    for (const [what, r] of [['core', 0.34], ['head', 0.56], ['body', 0.72]] as const) { const h = this.ball(p, d, this.body.spot(this.pose, what, a).clone(), r * s, best); if (h !== null) { best = h; part = what; } }
    for (const f of this.pose.feet) { a.copy(f).lerp(V(this.pose.x, this.pose.y, this.pose.z), 0.5); const h = this.ball(p, d, a.clone(), 0.3 * s, best); if (h !== null) { best = h; part = 'leg'; } }
    return part ? { d: best, head: part === 'core' || part === 'head', t: this as Target } : null;
  }
  near(at: V3, r: number, out: Target[]) { if (!this.body.apart && this.mid.distanceTo(at) < r + this.r) out.push(this); }
  noise() { /* It has been asleep through worse. */ }
  blow(h: Blow) {
    if (this.dead || this.state === 'dying') return;
    const c = this.c, p = this.pose, s = this.scale, at = this.yard.from(h.at, V()), d = this.yard.dirFrom(h.dir, V()), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    if (this.state === 'sleep') this.wake();
    const front = -(d.x * fx + d.z * fz) > 0.35, wide = h.how === 'blast' || h.how === 'fire' || h.how === 'cold' || h.how === 'pull' || h.how === 'lift';
    const core = !wide && at.distanceTo(this.body.spot(p, 'core', a)) < 0.5 * s, plate = this.tier > 1 && p.plate > 0.6 && front && at.y < p.y + 0.72 * s, eye = !wide && !core && at.distanceTo(this.body.spot(p, 'eye', a)) < 0.62 * s;
    const n = toll(h.how, h.damage, { plate, eye, core, open: this.open, frozen: this.frozen > 0 });
    this.hull -= n; this.sum += n; this.hurtAt = 0.12;
    if (c) {
      const hurt = n > h.damage * 0.3; c.armed.hit = 1; c.armed.hitKind = core || (eye && this.open) ? 'head' : 'body';
      if (hurt) c.audio.strike(this.hull <= 0);
      if (!wide) { this.yard.rays.sparks(plate ? 7 : core ? 12 : 4, at.x, at.y, at.z, 3.4, core ? COLD : [1, 0.7, 0.35], 1.6); if (plate) c.audio.tink(h.arm.id, 0.8, 0.8); }
    }
    if (h.how === 'cold') { this.cold = Math.min(1.2, this.cold + h.damage * 0.016); if (this.cold >= 1 && this.frozen <= 0) { this.frozen = 2.6; this.cold = 0; c?.audio.glass(0.5); } }
    if (h.how === 'fire') this.burn = Math.min(4, this.burn + 0.35);
    // The plate takes a push badly, and so do three legs.
    if (h.how === 'shove' || h.how === 'blast' || h.how === 'lift' || h.how === 'pull') { this.downPlate = 4.5; this.vel.x += d.x * h.punch * 0.12; this.vel.z += d.z * h.punch * 0.12; if ((h.how === 'shove' || h.how === 'lift') && this.steady <= 5) { this.stun(h.how === 'lift' ? 2.4 : 1.3); this.steady = 8; } }
    if (h.arm.id === 'arc') this.downPlate = Math.max(this.downPlate, 1.6);
    if (this.sum > this.most * 0.3 && this.steady <= 0) { this.stun(1.8); this.steady = 8; }
    if (this.hull <= 0) { this.state = 'dying'; this.t = 0; c?.audio.machine('stop', 1); }
  }
  private stun(secs: number) { this.sum = 0; if (this.state === 'sleep' || this.state === 'wake' || this.state === 'dying') return; this.state = 'stun'; this.t = -secs; this.marks = []; }
  private c: Ctx | null = null;

  // ---- Its day

  /** `prey` is null while there is nobody to mind. `leash` metres from home it gives up and goes back. */
  update(dt: number, c: Ctx, prey: Prey | null, time: number, leash = 1e9) {
    this.c = c;
    const p = this.pose, y = this.yard, s = this.scale, B = this.B, G = y.skin.glow, near = prey ? saturate(1 - Math.hypot(prey.x - p.x, prey.z - p.z) / 45) : 0;
    if (this.state === 'dead') { this.body.fly(dt, (X, Y, Z) => y.floor(X, Y, Z)); G[this.eye] = G[this.core] = 0; return; }
    this.t += dt; this.hurtAt -= dt; this.downPlate -= dt; this.steady -= dt; this.cold = Math.max(0, this.cold - dt * 0.12);
    if (this.state === 'dying') return this.die(dt, near);
    if (this.burn > 0) { this.burn -= dt; this.hull -= dt * 14; this.sum += dt * 6; if (Math.random() < dt * 14) y.rays.puff(1, p.x, p.y + 0.4 * s, p.z, 0.5, [0.03, 0.028, 0.026], { up: 1.6, size: 0.5, a: 0.4 }); y.rays.glow(p.x, p.y + 0.3, p.z, 1.4 * s, HOT, 0.5 + 0.2 * Math.sin(time * 23)); if (this.hull <= 0) { this.state = 'dying'; this.t = 0; c.audio.machine('stop', near); return; } }
    if (this.frozen > 0) { this.frozen -= dt; y.rays.glow(p.x, p.y + 0.2, p.z, 1.8 * s, [0.5, 0.8, 1], 0.25); this.t -= dt; if (this.frozen <= 0) y.rays.sparks(16, p.x, p.y, p.z, 4, [0.7, 0.9, 1], 2); this.light(G, time); return; }
    const slow = 1 - this.cold * 0.6, gone = !prey || Math.hypot(prey.x - this.home.x, prey.z - this.home.z) > leash;
    if (this.awake && gone && this.state !== 'wake') { this.state = 'stalk'; const d = Math.hypot(this.home.x - p.x, this.home.z - p.z); if (d < 0.8 && Math.abs(turnTo(p.yaw, this.home.yaw)) < 0.3) { this.state = 'sleep'; this.hull = Math.min(this.most, Math.max(this.hull, this.most * 0.5)); this.t = 0; } else this.go(dt, d < 0.8 ? p.x : this.home.x, d < 0.8 ? p.z : this.home.z, d < 0.8 ? this.home.yaw : null, B.pace, near); this.rise(dt, 1); this.finish(dt, time); return; }
    if (this.state === 'sleep') { this.rise(dt, 0); p.plate += (0 - p.plate) * damp(2, dt); p.nod += (0.5 - p.nod) * damp(2, dt); this.finish(dt, time); return; }
    if (!prey) { this.finish(dt, time); return; }
    const dx = prey.x - p.x, dz = prey.z - p.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), high = prey.y - (p.y - 1.55 * s), up = Math.atan2(p.y + 0.9 * s - (prey.y + 1.1), Math.max(1, dist));
    this.body.spot(p, 'eye', a); const eye = a.clone(), to = b.set(prey.x, prey.y + 1.2, prey.z).sub(eye).clone(), far = to.length(), seen = !y.stone.ray(eye, to.divideScalar(far), far - 0.3);
    if (this.state === 'wake') {
      if (this.t - dt <= 0.05) c.audio.machine('wake', Math.max(0.5, near));
      this.rise(dt, saturate((this.t - 0.5) / 1.4)); p.nod += (up - p.nod) * damp(this.t > 1.2 ? 5 : 0.5, dt); if (this.t > 1.2) p.look += (clamp(turnTo(p.yaw, want), -1.2, 1.2) - p.look) * damp(5, dt);
      if (Math.random() < dt * 20) y.rays.puff(1, p.x, p.y - 0.4 * s, p.z, 0.8 * s, y.haze(), { size: 0.5 });
      if (this.t > 2.4) { this.state = 'stalk'; this.t = 0; }
    } else if (this.state === 'stun') {
      this.rise(dt, 0.55); p.lean += (0.3 - p.lean) * damp(6, dt); p.roll = Math.sin(time * 19) * 0.05; p.nod += (0.5 - p.nod) * damp(5, dt); p.plate += (0 - p.plate) * damp(8, dt);
      if (Math.random() < dt * 16) y.rays.sparks(2, p.x, p.y + 0.5 * s, p.z, 2.6, COLD, 1);
      if (this.t > 0) { this.state = 'stalk'; this.t = 0.5; }
    } else if (this.state === 'stalk') {
      this.rise(dt, 1);
      p.look += (clamp(turnTo(p.yaw, want), -0.9, 0.9) - p.look) * damp(6, dt); p.nod += (clamp(up, -0.7, 0.6) - p.nod) * damp(6, dt);
      const reach = SLAM * s, keep = this.last === 'slam' ? 6 * s : 3 * s;
      if (dist > keep || !seen) this.go(dt, prey.x, prey.z, want, B.pace * slow, near); else this.go(dt, p.x, p.z, want, B.pace * slow, near);
      if (this.t > 0.7) {
        const low = high < 2.4, facing = Math.abs(turnTo(p.yaw, want)) < 0.5;
        let next: Attack | null = null;
        if (low && dist < reach * 0.8 && this.last !== 'slam') next = 'slam';
        else if (low && seen && facing && dist < 17 && this.last !== 'sweep') next = 'sweep';
        else if (dist < reach * 0.8 && low) next = 'slam';
        else if (this.t > 2.2 && (dist < 26 && (!seen || !low || dist > 9))) next = 'lob';
        else if (this.t > 1.7 && low && seen && facing && dist < 17) next = 'sweep';
        if (next) this.warn(next, prey, want, near);
      }
    } else if (this.state === 'tell') {
      const k = saturate(this.t / this.tell), f = y.floor(p.x, p.y, p.z);
      if (this.attack === 'slam') { this.rise(dt, 1 + 0.3 * k); y.rays.ring(p.x, f + 0.06, p.z, SLAM * s, HOT, 0.8 + 1.4 * k, 1); y.rays.ring(p.x, f + 0.07, p.z, SLAM * s * k, HOT, 1.2, 0.4); p.nod += (0.7 - p.nod) * damp(6, dt); }
      else if (this.attack === 'sweep') {
        // Where it will start, and which way it will go: the light on the floor runs ahead of the real thing.
        const w = this.beam; p.yaw += turnTo(p.yaw, (w.a + w.b) / 2) * damp(5, dt); p.look += (clamp(turnTo(p.yaw, w.a), -1.3, 1.3) - p.look) * damp(8, dt); p.nod += (0.12 - p.nod) * damp(8, dt);
        for (let i = 0; i < 9; i++) { const q = w.a + ((w.b - w.a) * i) / 8, on = saturate(k * 1.35 - i / 26); if (on > 0) this.streak(q, 0.14 + 0.4 * on * (0.6 + 0.4 * Math.sin(time * 18 - i)), f); }
      } else { this.rise(dt, 1); p.nod += (-0.75 - p.nod) * damp(5, dt); if (this.t < this.tell * 0.6) for (const m of this.marks) if (m === this.marks[0]) { m.x += (prey.x - m.x) * damp(5, dt); m.z += (prey.z - m.z) * damp(5, dt); m.y = this.ground(prey); } for (const m of this.marks) y.rays.ring(m.x, m.y + 0.07, m.z, LOB, HOT, 0.4 + 1.3 * k, 1); }
      if (k >= 1) this.strikeNow(prey, near);
    } else if (this.state === 'act') {
      if (this.attack === 'sweep') this.sweep(dt, prey, near);
      else if (this.attack === 'lob') this.rain(dt, prey);
      else { this.rise(dt, 0.35, 16); if (this.t > 0.35) this.relax(); }
    } else if (this.state === 'rest') {
      this.rise(dt, 0.8); p.nod += (0.35 - p.nod) * damp(3, dt); p.look += (0 - p.look) * damp(3, dt);
      if (Math.random() < dt * 5) y.rays.puff(1, p.x, p.y + 0.4 * s, p.z, 0.4, [0.12, 0.12, 0.12], { up: 1.2, size: 0.35, a: 0.2 });
      if (this.t > B.rest) { this.state = 'stalk'; this.t = 0; }
    }
    p.plate += ((this.tier > 1 && this.downPlate <= 0 && this.state !== 'rest' && this.state !== 'stun' && this.state !== 'wake' && this.attackUp ? 1 : 0) - p.plate) * damp(6, dt);
    if (this.state !== 'stun') { p.lean += (0 - p.lean) * damp(5, dt); p.roll += (0 - p.roll) * damp(5, dt); }
    this.finish(dt, time);
  }
  private get attackUp() { return !(this.state === 'tell' && this.attack !== 'slam') && this.state !== 'act'; }
  private get tell() { return this.B.tell * (this.attack === 'lob' ? 1.25 : 1); }
  private ground(q: Prey) { const f = this.yard.floor(q.x, q.y + 0.4, q.z); return f > -1e6 ? f : q.y; }
  private warn(what: Attack, prey: Prey, want: number, near: number) {
    this.state = 'tell'; this.attack = this.last = what; this.t = 0;
    this.c!.audio.machine('wind', Math.max(0.35, near), this.tell);
    if (what === 'sweep') { const side = this.rng.chance(0.5) ? 1 : -1, w = 0.95; this.beam = { a: want + side * w, b: want - side * w, now: 0, struck: 0 }; }
    if (what === 'lob') { this.marks = [{ x: prey.x, y: this.ground(prey), z: prey.z, t: 0 }]; for (let i = 1; i < this.tier + 1; i++) { const q = this.rng.range(0, TAU), d = this.rng.range(2.6, 5), x = prey.x + Math.cos(q) * d, z = prey.z + Math.sin(q) * d; this.marks.push({ x, y: this.yard.floor(x, prey.y + 0.5, z), z, t: i * 0.22 }); } }
  }
  private strikeNow(prey: Prey, near: number) {
    const p = this.pose, y = this.yard, s = this.scale, c = this.c!;
    this.state = 'act'; this.t = 0;
    if (this.attack === 'slam') {
      const f = y.floor(p.x, p.y, p.z), d = Math.hypot(prey.x - p.x, prey.z - p.z);
      c.audio.boom(0.35, Math.max(0.4, near)); c.audio.thump(near, 14); c.shake(0.7 * near);
      for (let i = 0; i < 26; i++) { const q = (i / 26) * TAU; y.rays.puff(1, p.x + Math.sin(q) * SLAM * s * 0.75, f + 0.1, p.z + Math.cos(q) * SLAM * s * 0.75, 0.7, y.haze(), { size: 0.9, up: 1.1 }); }
      y.rays.sparks(24, p.x, f + 0.2, p.z, 7, HOT, 2.5);
      if (d < SLAM * s && prey.y < f + 0.75 && prey.y > f - 1.5) this.hit(1.15, V((prey.x - p.x) / Math.max(0.5, d), 0, (prey.z - p.z) / Math.max(0.5, d)), 8);
    } else if (this.attack === 'sweep') c.audio.machine('beam', Math.max(0.4, near), SWEEP);
  }
  private hit(k: number, dir: V3, push: number) {
    const c = this.c!, n = this.B.hit * k, kit = c.armed.kit;
    if (!kit.safe && kit.hull <= 12 && kit.shield < n) c.fall(); else c.hurt(n);
    if (push && c.walker) c.shove(this.yard.dirTo(V(dir.x * push, 3.4, dir.z * push), V()), clamp(push / 18, 0, 0.6));
    c.shake(0.4);
  }
  /** A line along the floor from under it, as far as the first stone. */
  private streak(yaw: number, bright: number, f: number) { const p = this.pose, y = f + 0.45, d = V(Math.sin(yaw), 0, Math.cos(yaw)), h = this.yard.stone.ray(V(p.x, y + 0.4, p.z), d, 19)?.d ?? 19; this.yard.rays.beam(p.x + d.x * 0.9, f + 0.05, p.z + d.z * 0.9, p.x + d.x * h, f + 0.05, p.z + d.z * h, 0.06, HOT, bright); }
  private sweep(dt: number, prey: Prey, near: number) {
    const p = this.pose, w = this.beam, y = this.yard, k = saturate(this.t / SWEEP), was = w.now, e = k * k * (3 - 2 * k), now = w.a + (w.b - w.a) * e; w.now = now;
    p.yaw += turnTo(p.yaw, (w.a + w.b) / 2) * damp(3, dt); p.look = clamp(turnTo(p.yaw, now), -1.5, 1.5); p.nod = 0.14;
    const o = this.body.spot(p, 'eye', V()), low = y.floor(p.x, p.y, p.z) + 0.75, dir = V(Math.sin(now), 0, Math.cos(now)), end = V(o.x, 0, o.z).addScaledVector(dir, 18); end.y = low;
    const ray = end.clone().sub(o), l = ray.length(); ray.divideScalar(l);
    const h = y.stone.ray(o, ray, l), d = h?.d ?? l, q = o.clone().addScaledVector(ray, d);
    y.rays.beam(o.x, o.y, o.z, q.x, q.y, q.z, 0.13, HOT, 4); y.rays.glow(o.x, o.y, o.z, 1.2, HOT, 2); y.rays.glow(q.x, q.y, q.z, 1.1, HOT, 1.6);
    if (h) { y.rays.sparks(1, q.x, q.y, q.z, 3, HOT, 1.5); if (Math.random() < dt * 20) y.rays.puff(1, q.x, q.y, q.z, 0.2, [0.05, 0.045, 0.04], { size: 0.3, a: 0.3 }); }
    if ((w.struck -= dt) < 0 && was !== 0) {
      // Whether it went across them since the last look. Over the top of it is a perfectly good place to be.
      const bx = prey.x - o.x, bz = prey.z - o.z, dist = Math.hypot(bx, bz), at = Math.atan2(bx, bz), t0 = turnTo(was, at), t1 = turnTo(now, at), wide = 0.4 / Math.max(1, dist), high = o.y + ray.y * dist;
      if (dist < 18 && dist < d + 0.4 && Math.abs(t0) < 1 && (t0 * t1 <= 0 || Math.abs(t1) < wide) && prey.y < high + 0.12 && prey.y + 1.8 > high) { w.struck = 1; this.hit(1, V(bx / dist, 0, bz / dist), 3.5); }
    }
    void near;
    if (k >= 1) this.relax();
  }
  private rain(dt: number, prey: Prey) {
    const y = this.yard, FLY = 0.75; let left = false;
    const o = this.body.spot(this.pose, 'eye', V());
    for (const m of this.marks) {
      const t = this.t - m.t; if (t > FLY) { if (m.t > -50) { m.t = -99; const d = Math.hypot(prey.x - m.x, prey.z - m.z); this.c!.audio.boom(0.18, saturate(1 - d / 30)); y.rays.sparks(18, m.x, m.y + 0.2, m.z, 6, HOT, 3); y.rays.puff(6, m.x, m.y + 0.2, m.z, 0.9, y.haze(), { size: 0.8, up: 1.2 }); y.rays.glow(m.x, m.y + 0.4, m.z, 3, HOT, 2); if (d < LOB && Math.abs(prey.y - m.y) < 1.4) this.hit(0.75, V((prey.x - m.x) / Math.max(0.4, d), 0, (prey.z - m.z) / Math.max(0.4, d)), 5); } continue; }
      left = true; y.rays.ring(m.x, m.y + 0.07, m.z, LOB, HOT, 1.8, 1);
      if (t > 0) { const k = t / FLY, h = 4.2 * 4 * k * (1 - k), X = o.x + (m.x - o.x) * k, Y = o.y + (m.y - o.y) * k + Math.min(h, y.stone.ceiling(o.x, o.y, o.z) - o.y - 0.4), Z = o.z + (m.z - o.z) * k; y.rays.glow(X, Y, Z, 0.7, HOT, 3); if (Math.random() < dt * 50) y.rays.mote(X, Y, Z, 0, 0.2, 0, 0.5, 0.25, HOT, 1.5); if (t - dt <= 0) this.c!.audio.chime(45, 0.5, 0.3); }
    }
    if (!left) this.relax();
  }
  private relax() { this.state = 'rest'; this.t = 0; this.marks = []; }

  private high = 0;
  private rise(dt: number, k: number, quick = 4) { this.high += (k - this.high) * damp(quick, dt); }
  private go(dt: number, x: number, z: number, face: number | null, pace: number, near: number) {
    const p = this.pose, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), yaw = face ?? Math.atan2(dx, dz);
    p.yaw += clamp(turnTo(p.yaw, yaw), -1.7 * dt, 1.7 * dt);
    if (d > 0.3) { let ax = dx / d, az = dz / d; if (this.stuck > 0) { this.stuck -= dt; const q = this.side; [ax, az] = [ax * 0.25 - az * q, az * 0.25 + ax * q]; } const g = damp(3, dt); this.vel.x += (ax * pace - this.vel.x) * g; this.vel.z += (az * pace - this.vel.z) * g; }
    void near;
  }
  private stuck = 0; private side = 1;
  /** Legs, floor, walls and light, whatever else it is doing. */
  private finish(dt: number, time: number) {
    const p = this.pose, y = this.yard, s = this.scale, moving = this.state === 'stalk';
    if (!moving) { const k = Math.exp(-dt * 5); this.vel.x *= k; this.vel.z *= k; }
    const wx = p.x, wz = p.z, f0 = y.floor(p.x, p.y - 0.4 * s, p.z);
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    a.set(p.x, f0 + 0.1, p.z);
    y.stone.collide(a, 0.95 * s);
    const f1 = y.floor(a.x, f0 + 0.5, a.z);
    // It does not do cliffs, and it goes round things it cannot go through.
    if (Math.abs(f1 - f0) > 0.75 || !(f1 > -1e6)) { a.x = wx; a.z = wz; }
    const gone = Math.hypot(a.x - wx, a.z - wz), asked = Math.hypot(this.vel.x, this.vel.z) * dt;
    if (moving && asked > 0.004 && gone < asked * 0.35 && this.stuck <= 0) { this.stuck = 1.1; this.side = this.rng.chance(0.5) ? 1 : -1; }
    p.x = a.x; p.z = a.z;
    const floor = y.floor(p.x, f0 + 0.5, p.z), want = floor + (0.62 + 1.0 * this.high) * s + (this.high > 0.5 ? Math.sin(time * 1.9) * 0.03 : 0);
    p.y += (want - p.y) * damp(this.state === 'act' && this.attack === 'slam' ? 30 : 7, dt);
    // One foot at a time.
    const busy = this.step.some((k) => k < 1);
    let worst = 0, who = -1;
    for (let i = 0; i < 3; i++) {
      if (this.step[i]! < 1) { const k = (this.step[i] = Math.min(1, this.step[i]! + dt / 0.26)), F = p.feet[i]!; F.lerpVectors(this.from[i]!, this.to[i]!, k); F.y += Math.sin(k * Math.PI) * 0.42 * s; if (k === 1) { const n = this.c ? saturate(1 - this.yard.from(this.c.feet ?? this.mid, V()).distanceTo(F) / 34) : 0; this.c?.audio.machine('step', n * (0.5 + 0.2 * this.tier)); if (n > 0.55) y.rays.puff(1, F.x, F.y, F.z, 0.2, y.haze(), { size: 0.35, a: 0.2 }); } continue; }
      const to = this.rest(i, p.x + this.vel.x * 0.3, floor, p.z + this.vel.z * 0.3, p.yaw, this.state === 'sleep' ? 1.15 : 1.3), d = to.distanceTo(p.feet[i]!);
      if (d > worst) { worst = d; who = i; this.to[i]!.copy(to); }
    }
    if (!busy && who >= 0 && worst > 0.5 * s) { this.step[who] = 0; this.from[who]!.copy(p.feet[who]!); }
    this.place(); this.body.pose(p); this.light(y.skin.glow, time);
  }
  private light(G: Float32Array, time: number) {
    const on = this.state === 'sleep' ? 0.06 + 0.05 * Math.sin(time * 0.8) : this.state === 'tell' ? 1 + 1.4 * saturate(this.t / this.tell) * (0.7 + 0.3 * Math.sin(time * 30)) : this.state === 'stun' ? 0.3 + 0.3 * Math.random() : this.state === 'rest' ? 0.45 : this.state === 'act' ? 2.2 : 1;
    G[this.eye] = this.hurtAt > 0 ? 2.4 : on; G[this.core] = this.state === 'sleep' ? 0.08 : this.state === 'rest' || this.state === 'stun' ? 1.8 : 0.9 + 0.2 * Math.sin(time * 5);
    const e = this.body.spot(this.pose, 'eye', a), hot = this.state === 'tell' || this.state === 'act'; this.yard.rays.glow(e.x, e.y, e.z, (hot ? 1.1 : 0.7) * this.scale, hot ? HOT : COLD, on * 0.45 * this.yard.skin.gain.value);
    const q = this.body.spot(this.pose, 'core', a); this.yard.rays.glow(q.x, q.y, q.z, 0.6 * this.scale, COLD, G[this.core]! * 0.35 * this.yard.skin.gain.value);
  }
  private die(dt: number, near: number) {
    const p = this.pose, y = this.yard, s = this.scale, c = this.c!, G = y.skin.glow;
    p.lean += (0.5 - p.lean) * damp(1.5, dt); p.roll = Math.sin(this.t * 31) * 0.06 * Math.min(1, this.t); p.plate += (0 - p.plate) * damp(5, dt); this.rise(dt, 0.25, 2);
    p.y += (y.floor(p.x, p.y, p.z) + (0.62 + this.high) * s - p.y) * damp(4, dt);
    G[this.eye] = Math.random() * 1.6 * (1 - this.t / 1.7); G[this.core] = 1 + this.t * 2.6;
    y.rays.glow(p.x, p.y + 0.2, p.z, (1 + this.t) * s, COLD, 0.6 + this.t);
    if (Math.random() < dt * 24) y.rays.sparks(3, p.x, p.y + 0.4 * s, p.z, 4, COLD, 2);
    this.body.pose(p); this.place();
    if (this.t < 1.6) return;
    this.state = 'dead'; this.body.burst(1);
    c.audio.boom(0.5, Math.max(0.35, near)); c.shake(0.8 * near);
    y.rays.sparks(60, p.x, p.y, p.z, 9, HOT, 4, 0.045); y.rays.sparks(30, p.x, p.y, p.z, 7, COLD, 4); y.rays.puff(16, p.x, p.y, p.z, 1.3, [0.06, 0.055, 0.05], { size: 1.4, up: 1.6, life: 3, a: 0.45 }); y.rays.mote(p.x, p.y, p.z, 0, 0, 0, 0.5, 7, HOT, 5);
    this.onDeath();
  }
  /** Keeps a body out of it. Level metres. */
  push(q: V3, r: number): boolean {
    if (this.body.apart) return false;
    const p = this.pose, R = r + 0.78 * this.scale, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d >= R || d < 1e-4 || q.y > p.y + 1.2 * this.scale) return false;
    q.x = p.x + (dx / d) * R; q.z = p.z + (dz / d) * R;
    return true;
  }
  dispose() { this.body.dispose(); }
}
