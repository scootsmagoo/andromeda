import * as THREE from 'three';
import { clamp } from '../../core/math';
import type { AndroidPose } from '../../render/android';
import type { Coach } from '../../render/transit';
import { MODE_WORD } from '../../universe/transit';
import type { Spot } from '../../universe/transitworks';
import { lookQuat } from '../flight';
import type { Footing } from '../footing';
import type { Mount, Reins } from '../ride';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), f = V(), u = V();

/** A seat by the window, eyes on the street at your own side. The carriage does the moving; the head turns, and V looks at it all from over the roofs. */
export class Seat implements Mount {
  readonly carried = true;
  readonly id = 'transit'; readonly parting = 'Stand up'; readonly pos = V();
  private yaw: number; private pitch = -0.05; private out = false; private far = V();
  constructor(readonly car: Coach, readonly spot: Spot, readonly i: number, private gone: () => void) { this.yaw = Math.sign(spot.dx) * 0.95; this.follow(); }
  get name() { return MODE_WORD[this.car.line.mode]; }
  get speed() { return this.car.v; }
  /** Call when the carriage has moved. */
  follow() { this.at(this.spot.x, 0, this.spot.z, this.pos); }
  private at(x: number, y: number, z: number, out: V3) { return out.copy(this.car.pos).addScaledVector(this.car.side, x).addScaledVector(this.car.up, y).addScaledVector(this.car.fwd, -z); }
  drive(_dt: number, k: Reins) { this.yaw -= k.yaw; this.pitch = clamp(this.pitch + k.pitch, -1.2, 1.1); }
  private way(out: V3) { const c = Math.cos(this.pitch); return out.set(0, 0, 0).addScaledVector(this.car.side, -Math.sin(this.yaw) * c).addScaledVector(this.car.fwd, Math.cos(this.yaw) * c).addScaledVector(this.car.up, Math.sin(this.pitch)); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    this.way(f); u.copy(this.car.up);
    if (!this.out) this.at(this.spot.x * 0.82, 1.24, this.spot.z, pos);
    else { this.at(0, 2.2, 0, a); let r = 17; for (; r > 4; r -= 1.5) if (!on.blocked(this.far.copy(a).addScaledVector(f, -r).addScaledVector(u, r * 0.2))) break; pos.copy(a).addScaledVector(f, -r).addScaledVector(u, r * 0.2); f.copy(a).sub(pos).normalize(); }
    lookQuat(f, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  view(out?: boolean) { if (out === undefined) this.out = !this.out; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    this.at(this.spot.x, 0, this.spot.z, pos).applyQuaternion(on.quat).add(on.pos); lookQuat(f.copy(this.car.side).multiplyScalar(this.spot.dx), this.car.up, quat); quat.premultiply(on.quat);
    pose.sit = 1; pose.speed = 0; pose.grounded = true; pose.strafe = 0; pose.armed = false; pose.lookYaw = 0; pose.lookPitch = 0; return this.out;
  }
  off() { return this.at(this.spot.x + this.spot.dx * 0.75, 0.02, this.spot.z, V()); }
  taken(by: boolean) { if (!by) this.gone(); }
  prompts(): [string, string][] { return [['V', this.out ? 'Look from the seat' : 'Look from outside']]; }
}

/** A line of text while one is on a train or waiting for one: which line, what is next and when. */
export class Board {
  private root = document.createElement('div'); private a = document.createElement('b'); private b = document.createElement('span'); private c = document.createElement('small'); private was = '';
  constructor() { this.root.className = 'hud-line'; this.root.append(this.a, this.b, this.c); }
  show(css: string, a: string, b: string, c = '', bad = false) {
    const k = `${css}|${a}|${b}|${c}`; if (k === this.was) return; this.was = k;
    if (!this.root.parentElement) document.querySelector('.hud')?.append(this.root);
    this.root.style.setProperty('--line', css); this.a.textContent = a; this.b.textContent = b; this.c.textContent = c; this.c.classList.toggle('bad', bad); this.root.classList.add('on');
  }
  hide() { if (this.was) { this.was = ''; this.root.classList.remove('on'); } }
  dispose() { this.root.remove(); }
}
