import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { lookQuat } from './flight';

const V = () => new THREE.Vector3();

/** On foot: everything is kept in the planet's own axes, so the ground never slides underneath. */
export class Walker {
  /** Feet position from the planet's centre. */
  readonly pos = V();
  private vel = V();
  private fwd = V();
  private pitch = 0;
  grounded = true;
  swimming = false;
  fuel = 1;
  jetting = false;
  bob = 0;
  private stride = 0;
  private eye = 1.72;
  private height = 0;
  onStep: () => void = () => {};
  onLand: (v: number) => void = () => {};
  onJump: () => void = () => {};

  constructor(readonly body: PlanetBody) {}

  /** Drop in at a world position, looking along a world direction. */
  enter(world: THREE.Vector3, look: THREE.Vector3) {
    this.body.toLocal(world, this.pos);
    const up = this.pos.clone().normalize();
    this.height = this.body.heightAt(up);
    this.pos.copy(up).multiplyScalar(this.body.def.radius + this.height);
    this.fwd.copy(look).applyQuaternion(this.body.quat.clone().invert());
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.vel.set(0, 0, 0);
    this.pitch = 0;
  }

  get speed() {
    return this.vel.length();
  }

  update(dt: number, inp: { lookX: number; lookY: number; x: number; z: number; sprint: boolean; jump: boolean; jet: boolean }) {
    const up = this.pos.clone().normalize();
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.fwd.applyAxisAngle(up, -inp.lookX);
    this.pitch = clamp(this.pitch - inp.lookY, -1.5, 1.5);
    const right = this.fwd.clone().cross(up);
    const g = this.body.def.gravity;

    const wish = V().addScaledVector(this.fwd, inp.z).addScaledVector(right, inp.x);
    if (wish.lengthSq() > 1) wish.normalize();
    const pace = this.swimming ? 2.6 : inp.sprint ? 9.5 : 4.8;
    wish.multiplyScalar(pace);
    const vy = this.vel.dot(up);
    const flat = this.vel.clone().addScaledVector(up, -vy);
    flat.lerp(wish, damp(this.grounded ? 11 : this.jetting ? 2.4 : 1.1, dt));
    let v = vy;

    if (this.grounded && inp.jump) {
      v = Math.min(5.2, Math.sqrt(2 * g * 1.5) + 0.6);
      this.grounded = false;
      this.onJump();
    }
    this.jetting = !this.grounded && inp.jet && this.fuel > 0 && !inp.jump;
    if (this.jetting) {
      v = Math.min(v + (g + 11) * dt, 9);
      this.fuel = Math.max(0, this.fuel - dt / 3.4);
    } else if (this.grounded) this.fuel = Math.min(1, this.fuel + dt / 1.4);
    if (!this.grounded) v -= g * dt;

    this.vel.copy(flat).addScaledVector(up, v);
    this.pos.addScaledVector(this.vel, dt);
    const r = this.pos.length();
    const dir = this.pos.clone().divideScalar(r);
    this.height = this.body.heightAt(dir);
    let alt = r - this.body.def.radius;
    const sea = this.body.def.ocean ? -1.35 : -Infinity;
    const floor = Math.max(this.height, sea);
    this.swimming = this.height < sea;
    if (alt <= floor || (this.grounded && alt - floor < 0.55 && v <= 0.1)) {
      if (!this.grounded) {
        if (v < -2.5) this.onLand(saturate(-v / 16));
        this.eye = Math.max(1.15, 1.72 + v * 0.045);
      }
      alt = floor;
      this.grounded = true;
      this.vel.addScaledVector(dir, -this.vel.dot(dir));
      this.pos.copy(dir).multiplyScalar(this.body.def.radius + alt);
    } else this.grounded = false;

    this.eye += (1.72 - this.eye) * damp(7, dt);
    const s = flat.length();
    if (this.grounded && s > 0.6) {
      this.stride += (s * dt) / (inp.sprint ? 2.5 : 1.55);
      if (this.stride >= 1) {
        this.stride -= 1;
        this.onStep();
      }
      this.bob = Math.sin(this.stride * Math.PI * 2) * 0.035 * Math.min(1, s / 5);
    } else this.bob *= 0.9;
  }

  /** Feet in world space. */
  world(out: THREE.Vector3) {
    return out.copy(this.pos).applyQuaternion(this.body.quat).add(this.body.pos);
  }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion) {
    const up = this.pos.clone().normalize();
    pos.copy(this.pos).addScaledVector(up, this.eye + this.bob).applyQuaternion(this.body.quat).add(this.body.pos);
    const right = this.fwd.clone().cross(up);
    const f = this.fwd.clone().applyAxisAngle(right, this.pitch);
    lookQuat(f, up, quat);
    quat.premultiply(this.body.quat);
  }
}
