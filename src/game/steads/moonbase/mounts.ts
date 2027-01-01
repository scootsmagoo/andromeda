import * as THREE from 'three';
import { clamp, damp, lerp } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import { GANTRY, hopperKit } from '../../../render/steads/moonbase-marks';
import type { Glints } from '../../../render/stationkit';
import type { Gauges } from '../../../ui/hud';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';
import type { MoonBase } from './base';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
/** One seat and a jet to sit over. It leans the way it is asked to, and goes where it leans. */
export class Hopper implements Mount {
  readonly id = 'hopper'; readonly name = 'Hopper'; readonly pos = V(); readonly m: THREE.Mesh; on = false; /** Patch metres. */ readonly at = V(); private v = V(); private yaw = 0; private tip = 0.14; private burn = 0; private lean = new THREE.Vector2(); private down = true; private fwd = V();
  constructor(private p: MoonBase, home: { x: number; y: number; z: number }) { this.m = p.shift(hopperKit([0.75, 0.3, 0.05])); this.at.set(home.x + 3, home.y + 0.05, home.z); this.show(); }
  get speed() { return this.v.length(); }
  taken(by: boolean) { this.on = by; this.v.set(0, 0, 0); if (by) this.down = true; else this.p.c.audio.jet(false); }
  private low(x: number, z: number) { return Math.max(this.p.ground(x, z), this.p.S.floor(x, this.at.y + 0.6, z)) + 0.04; }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    this.yaw -= k.yaw; this.tip = clamp(this.tip - k.pitch, -0.7, 1); const g = this.p.body.def.gravity, s = Math.sin(this.yaw), e = Math.cos(this.yaw), fx = k.go * s + k.turn * e, fz = k.go * e - k.turn * s, A = k.rush ? 13 : 8.5, drag = 0.55;
    const low = this.low(this.at.x, this.at.z), h = this.at.y - low; this.burn += ((k.lift > 0 ? 1 : k.lift < 0 ? 0.1 : 0.55) - this.burn) * damp(9, dt); const on = !this.down || k.lift > 0;
    if (on) { this.v.x += (fx * A - this.v.x * drag) * dt; this.v.z += (fz * A - this.v.z * drag) * dt; this.v.y += ((k.lift > 0 ? 9 : k.lift < 0 ? -Math.max(5, g) : -0.5 - this.v.y * 1.4) - this.v.y * 0.35) * dt; if (h > 60) this.v.y = Math.min(this.v.y, 0); }
    this.at.addScaledVector(this.v, dt); const f = this.low(this.at.x, this.at.z); if (this.at.y < f) { const hard = -this.v.y; this.at.y = f; if (hard > 3.5) { this.v.y = hard * 0.45; c.audio.crash(Math.min(5, hard * 0.5), 0.7); c.shake(0.2); this.p.puff(5, 14, this.at.x, f + 0.1, this.at.z, 0, 1, 0, 4, 1.4); } else { if (!this.down) c.audio.rap('metal', 0.8, 0.7); this.v.y = 0; } const q = Math.exp(-4 * dt); this.v.x *= q; this.v.z *= q; this.down = k.lift <= 0 && this.v.y === 0; } else if (this.at.y > f + 0.15) this.down = false;
    const to = this.p.S.shove(this.at.x, this.at.y + 0.4, this.at.z, 1.1); if (to) { const nx = to[0] - this.at.x, nz = to[1] - this.at.z, l = Math.hypot(nx, nz) || 1, o = (this.v.x * nx + this.v.z * nz) / l; if (o < 0) { this.v.x -= (1.5 * o * nx) / l; this.v.z -= (1.5 * o * nz) / l; if (o < -2) c.audio.rap('metal', 1, 1); } this.at.x = to[0]; this.at.z = to[1]; }
    const away = Math.hypot(this.at.x, this.at.z); if (away > 420) { this.v.x -= (this.at.x / away) * 30 * dt; this.v.z -= (this.at.z / away) * 30 * dt; } c.audio.jet(on && this.burn > 0.3); const w = damp(5, dt); this.lean.x += (clamp((fx * 0.4 + this.v.x * 0.012) * (on ? 1 : 0), -0.5, 0.5) - this.lean.x) * w; this.lean.y += (clamp((fz * 0.4 + this.v.z * 0.012) * (on ? 1 : 0), -0.5, 0.5) - this.lean.y) * w; if (on && h < 9 && Math.random() < dt * 30) { const u = Math.random() * 6.28, n = 7 - h * 0.6; this.p.puff(5, 1, this.at.x, f + 0.2, this.at.z, Math.sin(u) * n, 0.7, Math.cos(u) * n, 0.6, 1.6); } this.show();
  }
  private show() { this.m.position.copy(this.at); this.m.quaternion.setFromEuler(new THREE.Euler(this.lean.y, 0, -this.lean.x)).multiply(q1.setFromAxisAngle(a.set(0, 1, 0), this.yaw)); this.p.seat.global(this.at.x, this.at.y, this.at.z, this.pos); }
  rest(_dt: number) { if (this.on) return; const f = this.low(this.at.x, this.at.z); if (this.at.y > f) { this.at.y = Math.max(f, this.at.y - 6 * _dt); this.lean.set(0, 0); this.show(); } }
  glow(g: Glints, k: number) { if (this.on && !this.down) g.add(this.at.x, this.at.y + 0.2, this.at.z, 0.9, 2 * k * this.burn, 3.4 * k * this.burn, 4.5 * k * this.burn, 0, 0, -1, 0, 1.5 + 3 * this.burn); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const cp = Math.cos(this.tip), f = a.set(Math.sin(this.yaw) * cp, -Math.sin(this.tip), Math.cos(this.yaw) * cp), S = this.p.seat; let d = 7.5; const eye = b; for (; d > 1.4; d -= 0.5) { eye.copy(this.at).addScaledVector(f, -d); eye.y += 2.1; if (!this.p.S.inside(eye.x, eye.y, eye.z)) break; } eye.y = Math.max(eye.y, this.p.ground(eye.x, eye.z) + 0.5); const look = V().copy(this.at).addScaledVector(f, 20).sub(eye); S.global(eye.x, eye.y, eye.z, pos); S.dirGlobal(look, this.fwd); lookQuat(this.fwd, V().copy(pos).normalize(), quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  fov() { return 68 + Math.min(12, this.speed * 0.5); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { a.set(0, 0.62, -0.14).applyQuaternion(this.m.quaternion).add(this.at); this.p.seat.global(a.x, a.y, a.z, pos); pos.applyQuaternion(on.quat).add(on.pos); quat.copy(on.quat).multiply(this.p.seat.quat).multiply(this.m.quaternion); pose.sit = 1; return true; }
  off(on: Footing) { const x = this.at.x + Math.cos(this.yaw) * 1.9, z = this.at.z - Math.sin(this.yaw) * 1.9, p = this.p.seat.global(x, this.at.y + 0.3, z, V()); on.setHeight(p, Math.max(on.floor(p), this.p.body.heightAt(V().copy(p).normalize())) + 0.05); return p; }
  stuck() { return this.at.y > this.low(this.at.x, this.at.z) + 2.2 ? 'Not from up here' : null; }
  prompts(): [string, string][] { return [['Space', 'Up'], ['C', 'Down'], ['W A S D', 'Lean']]; }
  gauges(): Gauges | null { return null; }
}
/** The cab of the big crane. */
export class Cab implements Mount {
  readonly id = 'crane'; readonly name = 'Crane'; readonly parting = 'Leave the crane'; readonly pos = V(); on = false; click = false; can = false; load: THREE.Object3D | null = null; private yaw = 0; private tip = 0.5; private was = false; private v = V(); private hum = 0;
  constructor(private p: MoonBase) {}
  /** Under the hook, patch metres. */ get hook() { const c = this.p.crane, m = this.p.plan.mark, g = this.p.ground(m.x, m.z) + 0.1; return a.set(m.x + c.x, g + lerp(GANTRY.high - 2.4, 1.2, c.drop), m.z + c.z); }
  get speed() { return this.v.length(); }
  taken(by: boolean) { this.on = by; this.p.crane.busy = by; this.v.set(0, 0, 0); if (by) { this.p.crane.drop = 0.1; this.p.c.audio.machine('wake', 1, 1); this.p.c.say('W A S D move the hook', 'Space and C lift and lower. Click takes hold and lets go.'); } this.rest(); }
  rest() { const q = this.p.plan.mark, c = this.p.crane; this.p.seat.global(q.x + c.x + 1.8, this.p.ground(q.x, q.z) + GANTRY.high - 1.9, q.z + GANTRY.half - 2.4, this.pos); if (this.load) { const h = this.hook; this.load.position.set(h.x, h.y, h.z); } }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    this.yaw = clamp(this.yaw - k.yaw, -1.3, 1.3); this.tip = clamp(this.tip - k.pitch, -0.1, 1.2); const C = this.p.crane, w = damp(2.2, dt); this.v.x += (-k.turn * 9 - this.v.x) * w; this.v.z += (-k.go * 6 - this.v.z) * w; this.v.y += (-k.lift * 0.35 - this.v.y) * w; C.x = clamp(C.x + this.v.x * dt * -1, -44, 44); C.z = clamp(C.z + this.v.z * dt, -11, 11); C.drop = clamp(C.drop + this.v.y * dt, 0, 1); this.click = k.fire && !this.was; this.was = k.fire; if ((this.hum -= dt) < 0 && this.v.length() > 0.5) { this.hum = 0.9; c.audio.machine('wind', 0.4, 1); }
  }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) { const S = this.p.seat, h = this.hook.clone(), m = this.p.plan.mark, c = this.p.crane, e = V().set(m.x + c.x, this.p.ground(m.x, m.z) + GANTRY.high - 0.6, m.z + GANTRY.half + 1), d = h.sub(e).normalize(); d.applyAxisAngle(a.set(0, 1, 0), this.yaw); d.y -= (this.tip - 0.5) * 0.8; d.normalize(); S.global(e.x, e.y, e.z, pos); S.dirGlobal(d, b); lookQuat(b, V().copy(pos).normalize(), quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); void m4; }
  fov() { return 62; }
  seat(pos: V3, _q: THREE.Quaternion, pose: AndroidPose, on: Footing) { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); pose.sit = 1; return false; }
  off(on: Footing) { const q = this.p.spot('sorted')!, p = this.p.seat.global(q.x, q.y + 0.1, q.z, V()); on.setHeight(p, this.p.body.heightAt(V().copy(p).normalize()) + 0.05); return p; }
  prompts(): [string, string][] { return [['W A S D', 'Move the hook'], ['Space', 'Lift'], ['C', 'Lower'], ...(this.can ? [['Click', this.load ? 'Let go' : 'Take hold'] as [string, string]] : [])]; }
  gauges(): Gauges | null { return null; }
}
