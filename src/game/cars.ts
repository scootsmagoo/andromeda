import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import type { City } from '../render/city';
import type { PlanetBody } from '../render/planet';
import type { Ride } from '../render/citytraffic';
import type { Footing } from './footing';
import { lookQuat } from './flight';

const V = () => new THREE.Vector3();
/** Metres a second along the street and up in the air, before anybody leans on Shift. */
export const ROAD = 36, SKY = 85, RUSH = 1.7;
/** How high one of these goes above whatever is under it. They were built for errands. */
export const CEILING = 700;
/** Cars left standing about that are remembered. */
const LEFT = 6;
const MODELS = ['Sandpiper', 'Dray Nine', 'Little Comet', 'Murmur', 'Second Cousin', 'Tuesday', 'Gentle Reminder', 'Plover', 'Brass Monkey', 'Errand'];
export const modelName = (seed: number) => MODELS[Math.floor(seed * 977) % MODELS.length]!;
/** What whoever was in it says. City cars belong to everybody, which is not the same as being pleased. */
const OUT = ['It is all yours. I was only going to work.', 'Mind the second gear. There is no second gear.', 'Oh good, I was hoping somebody would do that.', 'Leave it anywhere. Everybody does.', 'The seat is warm. You are welcome.', 'I will walk. My doctor will be thrilled.', 'If it hums in C, that is normal. If it hums in D, get out.'];

export interface Wheel { /** Mouse, radians. */ yaw: number; pitch: number; turn: number; go: number; lift: number; rush: boolean }
interface Car { mesh: THREE.Mesh; body: PlanetBody; /** Planet axes, from here down. The bottom of the car, over the ground. */ pos: THREE.Vector3; fwd: THREE.Vector3; vy: number; seed: number; bank: number; nose: number }

/** The car the player is in, and the ones they have left about. Everything is kept in planet axes, so nothing slides. */
export class Cars {
  at: Car | null = null;
  readonly left: Car[] = [];
  speed = 0;
  /** From behind, or out through the windscreen. */
  inside = false;
  onBump: (hard: number) => void = () => {};
  private aim = V();
  private tilt = 0;
  private slip = V();
  private hop = 0;
  private far = 7;

  /** Whatever could be got into from here: one left behind, or one of the city's. */
  near(p: THREE.Vector3, city: City | null): { car: Car | null; ride: Ride | null; name: string; moving: boolean } | null {
    const mine = this.left.filter((c) => c.pos.distanceTo(p) < 4).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0];
    if (mine) return { car: mine, ride: null, name: modelName(mine.seed), moving: false };
    const r = city?.traffic?.ride(p, 6.5) ?? null;
    return r && (r.moving || r.pos.distanceTo(p) < 4) ? { car: null, ride: r, name: modelName(r.seed), moving: r.moving } : null;
  }
  /** Gets in. Returns what the last driver says, if there was one. */
  enter(it: NonNullable<ReturnType<Cars['near']>>, body: PlanetBody, city: City | null): string | null {
    let c = it.car, line: string | null = null;
    if (c) this.left.splice(this.left.indexOf(c), 1);
    else {
      const r = it.ride!, mesh = city!.traffic!.single(r.seed, r.size);
      r.take();
      if (r.moving) line = OUT[Math.floor(r.seed * 1009) % OUT.length]!;
      body.group.add(mesh);
      c = { mesh, body, pos: r.pos.clone(), fwd: r.fwd.clone(), vy: 0, seed: r.seed, bank: 0, nose: 0 };
    }
    this.at = c;
    this.speed = 0;
    this.slip.set(0, 0, 0);
    this.aim.copy(c.fwd);
    this.tilt = -0.08;
    (c.mesh.userData.lights as (on: boolean) => void)(true);
    return line;
  }
  /** Leaves one standing somewhere, for whoever asked for it. */
  bring(body: PlanetBody, city: City, pos: THREE.Vector3, fwd: THREE.Vector3) {
    const seed = Math.random(), mesh = city.traffic!.single(seed, 1);
    body.group.add(mesh);
    (mesh.userData.lights as (on: boolean) => void)(false);
    this.left.push({ mesh, body, pos: pos.clone(), fwd: fwd.clone(), vy: 0, seed, bank: 0, nose: 0 });
    if (this.left.length > LEFT) this.drop(this.left.shift()!);
  }
  /** Gets out beside it, in planet axes. It looks after itself from there. */
  leave(): THREE.Vector3 {
    const c = this.at!, up = c.pos.clone().normalize(), side = up.clone().cross(c.fwd).normalize();
    this.at = null;
    (c.mesh.userData.lights as (on: boolean) => void)(false);
    this.left.push(c);
    if (this.left.length > LEFT) this.drop(this.left.shift()!);
    return c.pos.clone().addScaledVector(side, 2.1).addScaledVector(up, 0.3);
  }
  private drop(c: Car) {
    c.mesh.removeFromParent();
    c.mesh.geometry.dispose();
  }
  /** Forgets every car. Call when leaving the world they are on. */
  clear() {
    if (this.at) this.drop(this.at);
    this.at = null;
    for (const c of this.left.splice(0)) this.drop(c);
  }

  update(dt: number, w: Wheel | null, on: Footing | null, city: City | null) {
    const c = this.at;
    if (c && on && w) this.drive(c, dt, w, on, city);
    for (const q of this.left) {
      // Left in the air, it comes down by itself.
      const up = q.pos.clone().normalize(), h = q.pos.length() - q.body.def.radius, f = Math.max(floorAt(q, on), q.body.def.ocean ? 0 : -Infinity) + 0.05;
      q.pos.setLength(q.body.def.radius + Math.max(f, h - dt * clamp((h - f) * 0.9, 0.6, 14)));
      q.bank *= Math.exp(-dt * 3); q.nose *= Math.exp(-dt * 3);
      this.pose(q, up);
    }
  }

  private drive(c: Car, dt: number, w: Wheel, on: Footing, city: City | null) {
    const R = c.body.def.radius, up = c.pos.clone().normalize(), level = (v: THREE.Vector3) => v.addScaledVector(up, -v.dot(up)).normalize();
    // The view leads and the car follows it round.
    level(this.aim).applyAxisAngle(up, -w.yaw + w.turn * 1.5 * dt);
    this.tilt = clamp(this.tilt + w.pitch, -0.9, 0.75);
    level(c.fwd);
    // It steps over anybody parked in the way.
    const T = city?.traffic, low = c.pos.length() - R - on.floor(c.pos) < 4, over = low && Math.abs(this.speed) > 0.5 && [0, 3 + Math.abs(this.speed) * 0.3].some((d) => { const q = T?.ride(V().copy(c.pos).addScaledVector(c.fwd, d * Math.sign(this.speed)), 3.6); return q && !q.moving; });
    this.hop += ((over ? 1.75 : 0) - this.hop) * damp(over ? 9 : 4, dt);
    const h0 = c.pos.length() - R, sea = c.body.def.ocean ? 0 : -Infinity, ground = Math.max(on.floor(c.pos), sea) + 0.08 + this.hop, high = h0 - ground, air = smoothstep(0.8, 25, high);
    const off = Math.atan2(V().crossVectors(c.fwd, this.aim).dot(up), c.fwd.dot(this.aim)), top = lerp(ROAD, SKY, air) * (w.rush ? RUSH : 1), pace = saturate(Math.abs(this.speed) / 9);
    const yaw = off * damp(lerp(2.6, 1.9, air) * (0.25 + 0.75 * Math.max(pace, w.go ? 0.35 : 0)), dt);
    c.fwd.applyAxisAngle(up, yaw);
    // Sharp corners cost speed, on the ground more than off it.
    const want = w.go > 0 ? top * (1 - Math.min(0.55, Math.abs(off) * 0.35)) : w.go < 0 ? (this.speed > 2 ? 0 : -9) : 0;
    this.speed += (want - this.speed) * damp(w.go < 0 && this.speed > 2 ? 2.6 : w.go ? 0.9 : 0.55, dt);
    if (!w.go && Math.abs(this.speed) < 0.3) this.speed = 0;
    // Off the ground it goes where you look. On it, only Space gets it into the air.
    const rise = w.lift * lerp(9, 20, air) + (high > 1.2 ? Math.sin(this.tilt + 0.08) * Math.max(0, this.speed) * 0.8 : 0) - Math.max(0, high - CEILING) * 0.5;
    c.vy += (rise - c.vy) * damp(3, dt);
    this.slip.multiplyScalar(Math.exp(-dt * 3));
    const move = c.fwd.clone().multiplyScalar(this.speed * dt).addScaledVector(this.slip, dt), n = Math.max(1, Math.ceil(move.length() / 1.2)), was = V(), p = V();
    move.divideScalar(n);
    for (let i = 0; i < n; i++) {
      c.pos.add(move);
      const h = h0;
      c.pos.setLength(R + h);
      // A circle at each end, so that neither the nose nor the tail goes into a wall.
      let hit = 0;
      for (const e of [1.5, -1.5]) {
        p.copy(c.pos).addScaledVector(c.fwd, e).setLength(R + h + 0.3);
        was.copy(p);
        on.collide(p, 1.15);
        p.sub(was);
        const d = p.length();
        if (d > 1e-4) { c.pos.add(p); hit = Math.max(hit, -p.dot(c.fwd) / d * Math.sign(this.speed || 1)); }
      }
      if (hit > 0.05) {
        if (Math.abs(this.speed) * hit > 7) this.onBump(Math.min(1, (Math.abs(this.speed) * hit) / 45));
        this.speed *= 1 - Math.min(1, hit * 1.2) * 0.75;
        if (hit > 0.6) break;
      }
    }
    // Kerbs are felt. Steps of a storey are not climbed.
    const f = Math.max(on.floor(c.pos), sea) + 0.08 + this.hop;
    let h = c.pos.length() - R + c.vy * dt;
    if (h <= f) { h = Math.min(f, h + Math.max(0.02, (f - h) * damp(14, dt) + dt * 2)); if (h < f - 0.5) h = f - 0.5; c.vy = Math.max(c.vy, 0); }
    else if (high < 1 && w.lift <= 0) { h = Math.max(f, h - (h - f) * damp(7, dt)); if (h - f < 0.03) h = f; }
    c.pos.setLength(R + h);
    c.bank += (clamp(-off * 0.9 * pace, -0.55, 0.55) * lerp(0.35, 1, air) - c.bank) * damp(4, dt);
    const slope = high < 2 ? Math.atan2(on.floor(p.copy(c.pos).addScaledVector(c.fwd, 1.8)) - on.floor(was.copy(c.pos).addScaledVector(c.fwd, -1.8)), 3.6) : 0;
    c.nose += (clamp(slope, -0.35, 0.35) + Math.atan2(c.vy, 30 + Math.abs(this.speed)) * 0.7 * air - c.nose) * damp(6, dt);
    this.pose(c, up.copy(c.pos).normalize());
  }
  private pose(c: Car, up: THREE.Vector3) {
    const side = V().crossVectors(up, c.fwd).normalize(), f = V().crossVectors(side, up);
    c.fwd.copy(f);
    c.mesh.position.copy(c.pos);
    c.mesh.quaternion.setFromRotationMatrix(M.makeBasis(side, up, f)).multiply(Q.setFromEuler(E.set(-c.nose, 0, c.bank, 'YXZ')));
  }

  /** Metres over whatever is below. */
  height(on: Footing) { const c = this.at!; return Math.max(0, c.pos.length() - c.body.def.radius - Math.max(on.floor(c.pos), c.body.def.ocean ? 0 : -Infinity)); }

  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing, dt: number) {
    const c = this.at!, up = V().copy(c.pos).normalize(), side = V().crossVectors(this.aim, up).normalize();
    this.far += (6.6 + this.speed * 0.03 - this.far) * damp(3, dt);
    const look = this.aim.clone().applyAxisAngle(side, this.tilt), p = V();
    if (this.inside) p.copy(c.pos).addScaledVector(up, 1.17).addScaledVector(c.fwd, 0.55);
    else {
      const from = V().copy(c.pos).addScaledVector(up, 1.9);
      let d = this.far;
      // Pulled in rather than put behind a wall.
      for (; d > 1.6; d -= 0.6) { p.copy(from).addScaledVector(look, -d); if (!on.blocked(p)) break; }
      p.copy(from).addScaledVector(look, -d);
      const low = Math.max(on.floor(p), c.body.def.ocean ? 0 : -Infinity) + 0.5, h = p.length() - c.body.def.radius;
      if (h < low) p.setLength(c.body.def.radius + low);
    }
    pos.copy(p).applyQuaternion(c.body.quat).add(c.body.pos);
    lookQuat(look.applyQuaternion(c.body.quat), up.applyQuaternion(c.body.quat), quat);
  }

  /** Keeps somebody on foot out of cars that are standing still. `p` in planet axes. */
  collide(p: THREE.Vector3, r: number, city: City | null) {
    const from = (at: THREE.Vector3, fwd: THREE.Vector3) => {
      const d = V().copy(p).sub(at), up = V().copy(at).normalize(), high = d.dot(up);
      if (high > 1.25 || high < -1.5) return;
      d.addScaledVector(up, -high);
      const along = clamp(d.dot(fwd), -1.6, 1.6), out = d.addScaledVector(fwd, -along), l = out.length(), need = 0.98 + r;
      if (l < need && l > 1e-4) p.addScaledVector(out, (need - l) / l);
    };
    for (const c of this.left) if (c.pos.distanceTo(p) < 5) from(c.pos, c.fwd);
    const q = city?.traffic?.ride(p, 3.4);
    if (q && !q.moving) from(q.pos, q.fwd);
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const floorAt = (c: Car, on: Footing | null) => (on?.body === c.body ? on.floor(c.pos) : c.body.heightAt(V().copy(c.pos).normalize()));
