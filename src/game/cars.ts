import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import type { City } from '../render/city';
import type { Ride } from '../render/citytraffic';
import type { World } from '../render/world';
import type { Footing } from './footing';
import { lookQuat } from './flight';
import { feelOf, hullOf, vanName } from '../universe/vans';
import { Pileup, type Car } from './pileup';

const V = () => new THREE.Vector3();
/** Metres a second along the street and up in the air, before anybody leans on Shift. */
export const ROAD = 36, SKY = 85, RUSH = 1.7;
/** How high one of these goes above whatever is under it. They were built for errands. */
export const CEILING = 700;
/** Cars left standing about that are remembered. */
const LEFT = 6;
const MODELS = ['Sandpiper', 'Dray Nine', 'Little Comet', 'Murmur', 'Second Cousin', 'Tuesday', 'Gentle Reminder', 'Plover', 'Brass Monkey', 'Errand'];
export const modelName = (seed: number) => vanName(seed) ?? (seed >= 1 ? 'police car' : MODELS[Math.floor(seed * 977) % MODELS.length]!);
/** What whoever was in it says. City cars belong to everybody, which is not the same as being pleased. */
const OUT = ['It is all yours. I was only going to work.', 'Mind the second gear. There is no second gear.', 'Oh good, I was hoping somebody would do that.', 'Leave it anywhere. Everybody does.', 'The seat is warm. You are welcome.', 'I will walk. My doctor will be thrilled.', 'If it hums in C, that is normal. If it hums in D, get out.'];

export interface Wheel { /** Mouse, radians. */ yaw: number; pitch: number; turn: number; go: number; lift: number; rush: boolean }

/** The car the player is in, and the ones they have left about. Everything is kept in planet axes, so nothing slides. */
export class Cars {
  at: Car | null = null;
  readonly left: Car[] = [];
  speed = 0;
  /** From behind, or out through the windscreen. */
  inside = false;
  /** What they are among: the traffic, the street and everybody on it. */
  readonly pile: Pileup;
  private aim = V();
  private tilt = 0;
  private far = 7;
  private vy = 0;
  /** Seconds of not being in charge of it, after a knock. */
  private stun = 0;
  private slide = 0;

  constructor(world: World) {
    this.pile = new Pileup(world);
    this.pile.onJolt = (dv) => { this.stun = Math.min(1.1, this.stun + Math.max(0, dv - 2) * 0.05); this.onJolt(dv); };
  }
  onJolt: (dv: number) => void = () => {};
  /** How it is holding up, 0 to 1, and whether it is about to go off. */
  get health() { return this.at ? saturate(this.at.hp / 100) : 1; }
  get doomed() { return !!this.at && (this.at.fuse > 0 || this.at.blown); }

  /** Whatever could be got into from here: one left behind, or one of the city's. */
  near(p: THREE.Vector3, city: City | null): { car: Car | null; ride: Ride | null; name: string; moving: boolean } | null {
    let mine: Car | null = null, best = 4;
    for (const c of this.pile.cars) {
      // Upside down, on fire or in the air it is not much of a lift.
      if (c.is === 'mine' || (c.is === 'law' && Math.hypot(c.body.vx, c.body.vz) > 3) || c.hp <= 0 || c.body.m[4]! < 0.7) continue;
      const d = c.pos.distanceTo(p) - (c.is === 'live' ? 1.5 : 0);
      if (d < best) { best = d; mine = c; }
    }
    if (mine) return { car: mine, ride: null, name: mine.label ?? modelName(mine.seed), moving: mine.is === 'live' };
    const r = city?.traffic?.ride(p, 6.5) ?? null;
    return r && (r.moving || r.pos.distanceTo(p) < 4) ? { car: null, ride: r, name: modelName(r.seed), moving: r.moving } : null;
  }
  /** Gets in. Returns what the last driver says, if there was one. */
  enter(it: NonNullable<ReturnType<Cars['near']>>, on: Footing, city: City | null): string | null {
    let c = it.car, line: string | null = null;
    const body = on.body!;
    if (c) { const i = this.left.indexOf(c); if (i >= 0) this.left.splice(i, 1); this.pile.begin(on, city, c.pos); }
    else {
      const r = it.ride!;
      r.take();
      this.pile.begin(on, city, r.pos);
      this.pile.add((c = this.pile.make(body, r.pos, r.fwd, r.seed, r.size, 'mine')));
    }
    if (it.moving) line = OUT[Math.floor(c.seed * 1009) % OUT.length]!;
    c.is = 'mine'; c.lane = null; c.on = 1; c.age = 0;
    const b = c.body, d = c.fwd;
    // Whatever way it was lying, it is on its feet again once somebody is in it.
    this.pile.patch.dir(d, d0); b.face(d0.x, d0.z); b.kin = false; b.upright = true; b.wake(); b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.bounce = 0.3; b.grip = 0.35;
    this.at = c;
    this.speed = this.vy = this.stun = this.slide = this.roll = 0;
    this.aim.copy(c.fwd);
    this.tilt = -0.08;
    return line;
  }
  /** Leaves one standing somewhere, for whoever asked for it: any car, or one in particular. */
  bring(on: Footing, city: City, pos: THREE.Vector3, fwd: THREE.Vector3, seed = Math.random()): Car {
    this.pile.begin(on, city, pos); const c = this.pile.make(on.body!, pos, fwd, seed, 1, 'left');
    this.park(c, true); return c;
  }
  /** And takes it away again. */
  send(c: Car) { const i = this.left.indexOf(c); if (i >= 0) this.left.splice(i, 1); this.pile.drop(c); }
  private park(c: Car, fresh: boolean) {
    if (fresh) this.pile.add(c);
    c.is = 'left'; c.on = 0; c.body.wake();
    this.left.push(c);
    // Somebody's own is the last to be forgotten.
    if (this.left.length > LEFT) { const i = Math.max(0, this.left.findIndex((q) => !q.label)); this.pile.drop(this.left.splice(i, 1)[0]!); }
  }
  /** Gets out beside it, in planet axes. It looks after itself from there. */
  leave(): THREE.Vector3 {
    const c = this.at!, up = c.pos.clone().normalize(), side = up.clone().cross(c.fwd).normalize();
    this.at = null;
    if (c.fuse > 0 || c.blown) c.is = 'loose'; else this.park(c, false);
    return c.pos.clone().addScaledVector(side, 1.04 + hullOf(c.seed).x).addScaledVector(up, 0.3);
  }
  /** Forgets every car. Call when leaving the world they are on. */
  clear() { this.at = null; this.left.length = 0; this.pile.clear(); }

  /** `feet` is where the player stands when there is no wheel to hold. */
  update(dt: number, time: number, w: Wheel | null, on: Footing, city: City | null, feet: THREE.Vector3) {
    const c = this.at, at = c ? c.pos : feet;
    if (!on.body) return;
    this.pile.begin(on, city, at);
    if (c) this.pile.seat(c);
    this.pile.update(dt, time, at, c && w ? () => this.drive(c, dt, w, on) : null);
    for (let i = this.left.length - 1; i >= 0; i--) if (this.left[i]!.is !== 'left') this.left.splice(i, 1);
    if (this.at && this.at === c && w) this.settle(c!, dt, on);
  }

  private bent = 0; private roll = 0;
  private high = 0;
  private lift = 0;
  /** How far over the middle of the planet something would like to have the car, metres, or null: a race that follows a line in the air. It is carried towards it, gently, unless the driver says otherwise. */
  carry: number | null = null;
  /** What the driver asks for, before anything has been run into. The view leads and the car follows it round. */
  private drive(c: Car, dt: number, w: Wheel, on: Footing) {
    const R = c.planet.def.radius, up = d2.copy(c.pos).normalize(), b = c.body, level = (v: THREE.Vector3) => v.addScaledVector(up, -v.dot(up)).normalize();
    level(this.aim).applyAxisAngle(up, -w.yaw + w.turn * 1.5 * dt);
    this.tilt = clamp(this.tilt + w.pitch, -0.9, 0.75);
    this.stun = Math.max(0, this.stun - dt);
    if (!b.upright) { this.bent = 0; return; }
    level(c.fwd);
    const sea = c.planet.def.ocean ? 0 : -Infinity, ground = Math.max(on.floor(c.pos), sea) + 0.08, high = (this.high = c.pos.length() - R - ground), air = smoothstep(0.8, 25, high), hold = 1 - 0.85 * saturate(this.stun / 0.5), hurt = 0.55 + 0.45 * saturate(c.hp / 45);
    const E = feelOf(c.seed), U = c.tune, quick = E.go * (U ? 0.6 + 0.4 * U.speed : 1);
    const f = this.pile.patch.dir(c.fwd, d0), side = d1.set(f.z, 0, -f.x), was = b.vx * f.x + b.vz * f.z, off = Math.atan2(V().crossVectors(c.fwd, this.aim).dot(up), c.fwd.dot(this.aim)), flat = c.flat ?? 0, top = lerp(ROAD * E.road, SKY * E.sky, air) * (U?.speed ?? 1) * (w.rush ? RUSH : 1) * hurt * (1 - 0.45 * flat), pace = saturate(Math.abs(was) / 9);
    // A bent one pulls to the side it was hit on.
    const pull = ((c.dents.left - c.dents.right) * 0.16 + flat * 0.13 * Math.sin(c.pos.x * 0.11 + c.pos.z * 0.09)) * pace, yaw = (off + pull) * lerp(2.6, 1.9, air) * E.turn * (0.25 + 0.75 * Math.max(pace, w.go ? 0.35 : 0));
    b.wy += (yaw - b.wy) * damp(16 * hold * hold * Math.min(1.2, E.turn), dt);
    // Sharp corners cost speed, on the ground more than off it.
    const want = w.go > 0 ? top * (1 - Math.min(0.55, Math.abs(off) * 0.35)) : w.go < 0 ? (was > 2 ? 0 : -9) : 0;
    let v = was + (want - was) * damp((w.go < 0 && was > 2 ? 2.6 * E.stop : w.go ? 0.9 * quick : 0.55) * hold, dt);
    if (!w.go && Math.abs(v) < 0.3 && !this.stun) v = 0;
    // It holds the road, but not like a train does. Speed that was going sideways is mostly turned to go forward again.
    const lat = b.vx * side.x + b.vz * side.z, keep = Math.exp(-dt * lerp(8.5, 3.2, air) * E.grip * (U?.grip ?? 1) * hold * (1 - 0.72 * flat)), lost = Math.hypot(was, lat) - Math.hypot(was, lat * keep);
    if (was > 4 && w.go >= 0) v += lost * 0.92;
    this.slide = Math.abs(lat);
    b.vx = f.x * v + side.x * lat * keep; b.vz = f.z * v + side.z * lat * keep;
    if (high < 1.2 && (this.slide > 5 || (w.go < 0 && was > 12))) this.pile.screech(saturate(Math.max((this.slide - 4) / 10, w.go < 0 ? (was - 10) / 30 : 0)));
    // Off the ground it goes where you look. On it, only Space gets it into the air.
    const rise = (flat > 0.5 ? Math.min(0, w.lift) - 0.25 * high : w.lift) * lerp(9, 20, air) * E.lift * (U?.lift ?? 1) + (high > 1.2 ? Math.sin(this.tilt + 0.08) * Math.max(0, v) * 0.8 : 0) - Math.max(0, high - CEILING) * 0.5 + (this.carry !== null && !w.lift && flat <= 0.5 ? clamp((this.carry - c.pos.length()) * 1.6, -7, 9) : 0);
    this.vy = b.vy + (rise - b.vy) * damp(3 * hold, dt);
    b.vy = this.vy; b.wx = b.wz = 0;
    this.lift = w.lift || (this.carry !== null && this.carry > c.pos.length() + 0.5 ? 0.1 : 0); this.bent = off;
  }
  /** Afterwards: the road under it, and how it leans. */
  private settle(c: Car, dt: number, on: Footing) {
    const b = c.body, P = this.pile.patch, R = c.planet.def.radius, m = b.m;
    P.way(d0.set(m[2]!, m[5]!, m[8]!), c.fwd);
    this.speed = b.vx * m[2]! + b.vy * m[5]! * (b.upright ? 0 : 1) + b.vz * m[8]!;
    const k = hullOf(c.seed).mid * c.size;
    P.out(d0.set(b.x - m[1]! * k, b.y - m[4]! * k, b.z - m[7]! * k), c.pos);
    if (!b.upright) return;
    // Something with no house round it, a stall or a hut of the player's own: those know only how to push.
    for (const e of [1.7, 0, -1.7]) {
      const p = d1.copy(c.pos).addScaledVector(c.fwd, e), up = d2.copy(p).normalize(), was = d3.copy(p.addScaledVector(up, 0.3));
      on.yard?.(p, 1.05);
      p.sub(was);
      const d = p.length();
      if (d < 1e-4) continue;
      c.pos.add(p); P.dir(p.divideScalar(d), p);
      const vn = b.vx * p.x + b.vz * p.z;
      if (vn < 0) { b.vx -= 1.25 * vn * p.x; b.vz -= 1.25 * vn * p.z; b.wy += vn * e * 0.02; this.pile.strike(c, -vn * 1.25, p); }
    }
    // Kerbs are felt. Steps of a storey are not climbed.
    const sea = c.planet.def.ocean ? 0 : -Infinity, f = Math.max(on.floor(c.pos), sea) + 0.08, high = this.high, air = smoothstep(0.8, 25, high), pace = saturate(Math.abs(this.speed) / 9);
    let h = c.pos.length() - R;
    const h0 = h - b.vy * dt;
    if (h <= f) { h = Math.min(f, h0 + Math.max(0.02, (f - h0) * damp(14, dt) + dt * 2)); if (h < f - 0.5) h = f - 0.5; if (b.vy < -6) this.pile.strike(c, -b.vy * 0.5, d1.set(0, 1, 0)); b.vy = Math.max(b.vy, 0); }
    else if (high < 1 && this.lift <= 0) { h = Math.max(f, h - (h - f) * damp(7, dt)); if (h - f < 0.03) h = f; }
    c.pos.setLength(R + h);
    this.pile.seat(c);
    // The big ones lean late, lean far and come back past the middle; a bike lies down in a bend.
    const lean = feelOf(c.seed).lean, hard = clamp(-this.bent * 0.9 * pace, -0.55, 0.55) * lerp(0.35, 1, air) * (lean > 1.95 && hullOf(c.seed).mass < 600 ? 2.1 : lean); this.roll += ((hard - c.bank) * 22 - this.roll * (lean > 1.25 ? 4.2 : 9.5)) * dt; c.bank = clamp(c.bank + this.roll * dt, -0.95, 0.95);
    const slope = high < 2 ? Math.atan2(on.floor(d1.copy(c.pos).addScaledVector(c.fwd, 1.8)) - on.floor(d2.copy(c.pos).addScaledVector(c.fwd, -1.8)), 3.6) : 0;
    c.nose += (clamp(slope, -0.35, 0.35) + Math.atan2(b.vy, 30 + Math.abs(this.speed)) * 0.7 * air - c.nose) * damp(6, dt);
  }

  /** Metres over whatever is below. */
  height(on: Footing) { const c = this.at!; return Math.max(0, c.pos.length() - c.planet.def.radius - Math.max(on.floor(c.pos), c.planet.def.ocean ? 0 : -Infinity)); }

  private shaken = 0;
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing, dt: number) {
    const c = this.at!, up = V().copy(c.pos).normalize(), side = V().crossVectors(this.aim, up).normalize(), k = this.pile.kick, hull = hullOf(c.seed);
    this.shaken += dt * 34;
    this.far += (6.6 + clamp(this.speed, -9, 145) * 0.03 - this.far) * damp(3, dt);
    const look = this.aim.clone().applyAxisAngle(side, this.tilt + Math.sin(this.shaken * 1.3) * k * 0.022).applyAxisAngle(up, Math.sin(this.shaken) * k * 0.022), p = V();
    if (this.inside && c.body.upright) p.copy(c.pos).addScaledVector(up, hull.mid + 0.33 + Math.sin(this.shaken * 1.7) * k * 0.05).addScaledVector(c.fwd, hull.z - 2.07);
    else {
      const from = V().copy(c.pos).addScaledVector(up, hull.mid + 1.06 + Math.sin(this.shaken * 1.7) * k * 0.14).addScaledVector(side, Math.sin(this.shaken * 0.9) * k * 0.12);
      let d = this.far + (hull.z - 2.62) * 1.7 + (hull.mid - 0.84) * 1.5;
      // Pulled in rather than put behind a wall.
      for (; d > 1.6; d -= 0.6) { p.copy(from).addScaledVector(look, -d); if (!on.blocked(p)) break; }
      p.copy(from).addScaledVector(look, -d);
      const low = Math.max(on.floor(p), c.planet.def.ocean ? 0 : -Infinity) + 0.5, h = p.length() - c.planet.def.radius;
      if (h < low) p.setLength(c.planet.def.radius + low);
    }
    pos.copy(p).applyQuaternion(c.planet.quat).add(c.planet.pos);
    lookQuat(look.applyQuaternion(c.planet.quat), up.applyQuaternion(c.planet.quat), quat);
  }

  /** Keeps somebody on foot out of cars. `p` in planet axes. */
  collide(p: THREE.Vector3, r: number) { this.pile.collide(p, r); }
}
const d0 = V(), d1 = V(), d2 = V(), d3 = V();
