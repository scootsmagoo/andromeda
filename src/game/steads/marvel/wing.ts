import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import type { PlanetBody } from '../../../render/planet';
import type { Gauges } from '../../../ui/hud';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), d = V(), e = V(), q = new THREE.Quaternion();
/** How hard the air holds a wing back, and the pitch it will fly at by itself. With these it goes about 24 m/s left alone, and near 60 straight down. */
const DRAG = 0.0024, FALL = 9.5, TRIM = -0.14;
/** One second of gliding. Pure: given how fast and at what pitch, how fast after. */
export const glide = (v: number, pitch: number, dt: number) => Math.max(5, v + (-Math.sin(pitch) * FALL - DRAG * v * v) * dt);

/** Something to hang from and steer with: a leaf, a kite, a sail of skin. Goes where the nose points, as long as there is speed to go there with. Takes the player anywhere the height will pay for. */
export class Wing implements Mount {
  readonly id = 'wing'; readonly parting = 'Let go'; readonly pos = V(); readonly m: THREE.Mesh; on = false; speed = 0; /** Whether they have landed or hit something, and the time has come to get off. */ done = false; private head = V(); private pitch = TRIM; private bank = 0; private look = { yaw: 0, tip: 0 }; private idle = 9; private high = 0; private start = V(); private wind = 0; best = 0;
  constructor(readonly name: string, private body: PlanetBody, private c: Ctx, geo: THREE.BufferGeometry, mat: THREE.Material, private lift: (p: V3) => number, private down: (far: number, high: number) => void) { this.m = new THREE.Mesh(geo, mat); this.m.castShadow = true; this.m.visible = false; body.group.add(this.m); }
  /** Off an edge at `p`, planet axes, looking along `dir`. */
  launch(p: V3, dir: V3): boolean {
    this.pos.copy(p).addScaledVector(a.copy(p).normalize(), 1.2); this.head.copy(dir).addScaledVector(a, -dir.dot(a)).normalize(); this.speed = 15; this.pitch = TRIM; this.bank = 0; this.done = false; this.start.copy(p); this.high = this.best = 0; this.look.yaw = this.look.tip = 0; this.show(); return this.c.ride(this);
  }
  taken(by: boolean) { this.on = by; this.m.visible = by; if (by) this.c.audio.whoosh(1); else { const w = this.c.walker; if (w && !this.done) { const up = a.copy(this.pos).normalize(); w.vel.copy(this.head).multiplyScalar(Math.min(9, this.speed * 0.4)); w.grounded = false; void up; } } }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    if (this.done) { c.dismount(); return; } const up = a.copy(this.pos).normalize(), turn = k.turn;
    this.idle = Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4 ? 0 : this.idle + dt; this.look.yaw = clamp(this.look.yaw - k.yaw, -0.5, 0.5); this.look.tip = clamp(this.look.tip - k.pitch, -0.9, 0.7);
    // The nose goes after the eye, and the keys do the same for whoever has no mouse.
    const want = clamp(TRIM + this.look.tip * 1.15 - k.go * 0.45 * (k.go > 0 ? 1 : 0.9), -1.15, this.speed < 11 ? -0.1 : 0.75), stall = this.speed < 10 ? -0.5 : want; this.pitch += (Math.min(want, stall === want ? want : Math.max(stall, want - 0.4)) - this.pitch) * damp(2.6, dt);
    const roll = clamp(this.look.yaw * 1.5 + turn * 0.85, -1.1, 1.1); this.bank += (roll - this.bank) * damp(3.2, dt); const r = (this.bank * 9.5) / Math.max(11, this.speed) * 1.25; this.head.applyAxisAngle(up, r * dt); this.look.yaw *= Math.exp(-dt * 1.6); this.head.addScaledVector(up, -this.head.dot(up)).normalize();
    this.speed = glide(this.speed, this.pitch, dt); const air = this.lift(this.pos), n = Math.max(1, Math.ceil((this.speed * dt) / 0.5)); d.copy(this.head).multiplyScalar(Math.cos(this.pitch) * this.speed).addScaledVector(up, Math.sin(this.pitch) * this.speed - 0.7 + air);
    for (let i = 0; i < n; i++) {
      this.pos.addScaledVector(d, dt / n); b.copy(this.pos); on.collide(b, 0.9); const bump = b.distanceTo(this.pos);
      if (bump > 0.05) { e.copy(b).sub(this.pos).divideScalar(bump); this.pos.copy(b); const into = d.dot(e); if (into < -7) { c.audio.rap('soft', 1, 1); c.shake(0.4); c.say('You flew into it', 'The wing has folded.', true); return this.land(false); } this.head.addScaledVector(e, 0.25).addScaledVector(up, -this.head.dot(up)).normalize(); this.speed *= 0.97; }
      const g = on.floor(this.pos), h = on.height(this.pos); if (h < Math.max(g, on.sea > -Infinity ? on.sea + 0.6 : -Infinity) + 1.1) return this.land(true);
    }
    const g2 = on.height(this.pos); this.high = Math.max(this.high, g2); this.best = Math.max(this.best, this.pos.distanceTo(this.start)); if ((this.wind -= dt) < 0) { this.wind = 0.5; c.audio.whoosh(clamp(this.speed / 90, 0.05, 0.7)); } this.show();
  }
  private land(well: boolean) { this.done = true; const w = this.c.walker; if (w) { w.vel.copy(this.head).multiplyScalar(well ? 5 : 1); } if (well) this.c.audio.whoosh(0.4); this.down(this.pos.distanceTo(this.start), this.high); this.c.dismount(); }
  private pose(out: THREE.Quaternion) { const up = a.copy(this.pos).normalize(), r = b.copy(this.head).cross(up).normalize(), f = e.copy(this.head).multiplyScalar(Math.cos(this.pitch)).addScaledVector(up, Math.sin(this.pitch)), u = d.copy(r).cross(f).normalize(); out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r.clone().negate(), u.clone(), f.clone())); out.multiply(q.setFromAxisAngle(a.set(0, 0, 1), -this.bank * 0.8)); return out; }
  private show() { this.pose(this.m.quaternion); this.m.position.copy(a.copy(this.pos).normalize()).multiplyScalar(2.35).add(this.pos); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const up = V().copy(this.pos).normalize(), f = V().copy(this.head).applyAxisAngle(up, this.look.yaw * 0.5), t = clamp(this.pitch * 0.75, -0.9, 0.5), mid = V().copy(this.pos).addScaledVector(up, 2.2), back = V().copy(f).multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t) - 0.16); let l = 9.5; for (; l > 2.5; l -= 1.2) { pos.copy(mid).addScaledVector(back, -l); if (!on.blocked(pos)) break; }
    pos.copy(mid).addScaledVector(back, -l); lookQuat(a.copy(mid).addScaledVector(f, 14).addScaledVector(up, Math.sin(t) * 14).sub(pos), b.copy(up).addScaledVector(V().copy(f).cross(up), this.bank * 0.22).normalize(), quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  fov() { return 66 + clamp((this.speed - 20) * 0.5, 0, 16); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); const up = V().copy(this.pos).normalize(); lookQuat(V().copy(this.head).addScaledVector(up, -0.1), up, quat); quat.premultiply(on.quat); pose.sit = 0; pose.carry = 1; pose.grounded = false; pose.jet = false; pose.swim = false; pose.vy = -2; pose.speed = 0; pose.lookYaw = 0; pose.lookPitch = clamp(this.pitch * 0.5, -0.5, 0.3); return true; }
  off(on: Footing) { const p = V().copy(this.pos), h = on.height(p), f = Math.max(on.floor(p), this.body.heightAt(V().copy(p).normalize())); if (h - f < 2.5) on.setHeight(p, f + 0.05); return p; }
  gauges(): Gauges | null { const k = this.c.armed.kit; return { shield: k.shield / Math.max(1, k.plates), hull: k.hull / 100, energy: clamp(this.speed / 60, 0, 1), missiles: null, power: 'Speed', hot: this.speed < 11, note: this.speed < 11 ? 'Too slow. Nose down' : '' }; }
  prompts(): [string, string][] { return [['Mouse', 'Steer'], ['W S', 'Dive, climb'], ['A D', 'Turn']]; }
  dispose() { if (this.on) this.c.dismount(); this.m.removeFromParent(); this.m.geometry.dispose(); }
}
/** What hangs over the head: a sheet with a rib down the middle, and a bar. `shape` says how wide it is at each place along it, nose 0 to tail 1. */
export function wingGeo(tint: Rgb, rib: Rgb, shape: (v: number) => number, span: number, long: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], m: number[] = [], idx: number[] = [], enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255), nu = 12, nv = 10;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1, v = j / nv, w = shape(v) * span, r = Math.abs(u) < 0.06 || i % 3 === 0 ? rib : tint; pos.push(u * w, 0.45 - Math.abs(u) * 0.5 - 0.35 * (1 - Math.sin(Math.min(1, v + 0.25) * Math.PI)) + 0.3 * u * u, long * (0.5 - v)); nor.push(u * 0.3, 1, 0); col.push(enc(r[0]), enc(r[1]), enc(r[2]), 0); m.push(4 * 30, 255, 0, 255); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; idx.push(o, o + nu + 2, o + 1, o, o + nu + 1, o + nu + 2); }
  // The bar, and two lines to it.
  const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number) => { const o = pos.length / 3; for (const [x, y, z] of [[x0, y0, z0], [x1, y1, z1]] as const) for (const [p, s] of [[-t, 0], [t, 0], [0, t], [0, -t]] as const) { pos.push(x + (Math.abs(x1 - x0) > 1 ? 0 : p), y + s, z + (Math.abs(x1 - x0) > 1 ? p : 0)); nor.push(0, 1, 0); col.push(enc(rib[0]), enc(rib[1]), enc(rib[2]), 0); m.push(30, 255, 0, 255); } for (const [i, j] of [[0, 2], [2, 1], [1, 3], [3, 0]] as const) idx.push(o + i, o + j, o + 4 + j, o + i, o + 4 + j, o + 4 + i); };
  bar(-0.75, -0.72, 0.2, 0.75, -0.72, 0.2, 0.025); for (const s of [-1, 1]) bar(s * 0.7, -0.72, 0.2, s * 0.75, 0.2, 0.25, 0.02);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(col), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(m), 4, true)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
