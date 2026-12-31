import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { AndroidPose } from '../render/android';
import type { PlanetBody } from '../render/planet';
import { LAMP, MUZZLE, SCREW, sledPaint, sledParts } from '../render/sled-mesh';
import { SMALL_ARM, type SmallArm } from '../universe/smallarms';
import type { Gauges } from '../ui/hud';
import { afloat } from './afloat';
import { seaFx, type Diver } from './diving';
import type { Act, Ctx, Layer, Sight } from './field';
import { lookQuat } from './flight';
import type { Footing } from './footing';
import type { Target } from './munitions';
import type { Mount, Reins } from './ride';
import { sea, swell } from './swimming';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Z = V(0, 0, 1);
export const SLED = { /** Metres a second, and with Shift. */ pace: 8.5, rush: 16, /** Metres of water it will stand. */ rated: 650, /** How far it keeps its middle off things. */ round: 0.62, /** How far a call carries. */ call: 230, spear: 46, line: 48 };
const SPEAR: SmallArm = { ...SMALL_ARM.rail, name: 'Harpoon', damage: 58, punch: 5 };

/** One moment of a sled under power. `v` in metres a second; `f` is where it points. Out of the water it is only something thrown. */
export function thrust(v: V3, f: V3, up: V3, k: { go: number; lift: number; rush: boolean; wet: number; gravity: number }, dt: number) {
  if (k.wet <= 0) { v.addScaledVector(up, -k.gravity * dt); return; }
  const want = d.copy(f).multiplyScalar((k.rush && k.go > 0 ? SLED.rush : SLED.pace) * (k.go < 0 ? k.go * 0.45 : k.go)).addScaledVector(up, k.lift * 4.2);
  // It would sooner go where it points than sideways.
  const ahead = v.dot(f), side = b.copy(v).addScaledVector(f, -ahead); v.addScaledVector(side, -(1 - Math.exp(-2.6 * dt)));
  v.lerp(want, 1 - Math.exp(-(k.go || k.lift ? 1.5 : 0.9) * k.wet * dt));
}

/** A sled the ship lets down. It waits where it was left, comes back when called from the ship, and is put away when she takes off. */
export class Sled implements Layer, Mount, Diver {
  readonly id = 'sled'; readonly name = 'Sled'; readonly rated = SLED.rated;
  readonly pos = V(); private readonly quat = new THREE.Quaternion(); private readonly v = V(); private readonly fwd = V(0, 0, -1); private pitch = 0; private bank = 0; private turn = 0;
  private out = false; private on = false; private hull = 100; private charge = 1; private wrecked = 0; private spin = 0; private power = 0; private air = 0; private inside = false; private puff = 0; private busy = 0;
  private root: THREE.Group | null = null; private screws: THREE.Mesh[] = []; private bolt: THREE.Mesh | null = null; private line: THREE.Mesh | null = null; private trash: { dispose(): void }[] = []; private lit = { value: 0 };
  private shot: { pos: V3; dir: V3; v: number; age: number; far: number; stuck: Target | null | false } | null = null; private wait = 0;
  private ping = { r: -1, age: 99, at: V(), next: 0 }; private found: { key: object; pos: V3; r: number; d: number; heard: boolean; till: number }[] = [];
  constructor(private body: PlanetBody, private c: Ctx) {}

  /** Where it goes over the side: off the stern, clear of the engines. */
  private davit(out = V()) { return out.set(0, 0, afloat.half.z + 2.2).applyQuaternion(afloat.quat).add(afloat.pos).setLength(this.body.def.radius - 0.35); }
  private launch() {
    const c = this.c; this.build(); this.davit(this.pos); this.v.set(0, 0, 0); this.pitch = this.bank = this.turn = 0;
    const up = a.copy(this.pos).normalize(); this.fwd.copy(this.pos).sub(afloat.pos); this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.out = true; this.shot = null; this.root!.visible = true; c.audio.plunge(0.4); seaFx?.bubble(b.copy(this.pos).addScaledVector(up, -0.4), 60, 0.6, 0.03); c.say('The sled is in the water', 'Press E to ride it.');
  }
  private build() {
    if (this.root) return;
    const p = sledParts(), w = this.c.world, m = sledPaint(this.body.lit, w.tex.detail, this.lit), mesh = (g: THREE.BufferGeometry) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; return x; };
    this.root = new THREE.Group(); this.root.add(mesh(p.body)); this.screws = [-1, 1].map((s) => { const x = mesh(p.screw); x.position.set(SCREW.x * s, SCREW.y, 0.22); this.root!.add(x); return x; });
    this.bolt = mesh(p.bolt); const g = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 3).fill(0.45), 3)); g.setAttribute('aWear', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count), 1)); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 4), 4));
    this.line = mesh(g); this.bolt.visible = this.line.visible = false; this.trash.push(p.body, p.screw, p.bolt, g, m); this.body.group.add(this.root, this.bolt, this.line);
  }

  update(dt: number, c: Ctx) {
    if (!this.body.def.ocean) return;
    this.wrecked = Math.max(0, this.wrecked - dt); this.wait -= dt;
    // Put away when she goes, unless somebody is on it.
    if (this.out && !this.on && (!afloat.on && !c.walker || c.near.distanceTo(this.pos) > 1500)) this.stow();
    this.pings(dt, c);
    if (!this.out || !this.root) return;
    if (!this.on) { this.power += -this.power * damp(3, dt); this.float(dt, { yaw: 0, pitch: 0, turn: 0, go: 0, lift: 0, rush: false }, null); this.lit.value += -this.lit.value * damp(4, dt); }
    if (afloat.on && afloat.pos.distanceTo(this.pos) < afloat.half.z + 14) { this.hull = Math.min(100, this.hull + dt * 6); this.charge = Math.min(1, this.charge + dt * 0.12); }
    this.spin += dt * (3 + 46 * this.power) * (this.power > 0.02 ? 1 : 0); this.screws.forEach((s, i) => (s.rotation.z = i ? this.spin : -this.spin));
    this.root.position.copy(this.pos); this.root.quaternion.copy(this.quat); this.harpoon(dt, c);
  }
  private stow() { this.out = false; this.shot = null; if (this.root) this.root.visible = this.bolt!.visible = this.line!.visible = false; this.hull = 100; this.charge = 1; }

  /** Everything about moving that is not somebody's hands. */
  private float(dt: number, k: Omit<Reins, 'fire' | 'aim' | 'input'>, on: Footing | null) {
    const R = this.body.def.radius, p = this.pos, up = a.copy(p).normalize().clone(), top = swell(p, sea.t, this.body.view.wave) - 0.3, h0 = p.length() - R, wet = saturate((top - h0) / 0.25 + 1), was = V().copy(p);
    // Heading turns about whatever up is here; the nose goes up and down on its own.
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    const w = k.yaw / Math.max(dt, 1e-3) * -1 + k.turn * 1.15; this.turn += (clamp(w, -2.4, 2.4) - this.turn) * damp(5, dt); this.fwd.applyAxisAngle(up, this.turn * dt);
    this.pitch = clamp(this.pitch + k.pitch * (wet > 0 ? 1 : 0.2), -1.35, 1.35); if (!this.on) this.pitch *= 1 - damp(0.8, dt); else if (wet <= 0) this.pitch = Math.max(-1.1, this.pitch - dt * 1.1);
    this.bank += (clamp(this.turn * 0.42 * saturate(this.speed / 6), -0.75, 0.75) - this.bank) * damp(4, dt);
    const right = V().copy(this.fwd).cross(up), f = V().copy(this.fwd).applyAxisAngle(right, this.pitch);
    // At the top there is nothing to push against but what one brought along.
    thrust(this.v, f, up, { go: k.go, lift: k.lift, rush: k.rush && this.charge > 0.02, wet, gravity: this.body.def.gravity }, dt);
    if (!this.on && wet > 0) this.v.addScaledVector(up, clamp(top - h0, -0.6, h0 > -2.5 ? 0.6 : 0) * 5 * dt);
    else if (wet > 0 && h0 > top && this.v.dot(up) < 5) this.v.addScaledVector(up, (top - h0) * 7 * dt - this.v.dot(up) * 2 * dt);
    p.addScaledVector(this.v, dt);
    const F = on ?? this.c.walker?.on ?? null;
    if (F?.body) {
      const mid = V().copy(p); this.self = true; F.collide(p, SLED.round); this.self = false; const shoved = d.copy(p).sub(mid), l = shoved.length();
      if (l > 1e-4) { shoved.divideScalar(l); const into = this.v.dot(shoved); if (into < 0) { this.v.addScaledVector(shoved, -into * 1.15); this.knock(-into); } }
      const floor = F.floor(p) + SLED.round * 0.8, lid = F.ceiling(p) - SLED.round, h = p.length() - R;
      if (floor - h > 1 + this.speed * dt * 2 && F.floor(was) - h0 < 0.5) { p.copy(was); this.knock(this.speed); this.v.multiplyScalar(-0.2); }
      else if (h < floor) { const vy = this.v.dot(up); if (vy < 0) { this.v.addScaledVector(up, -vy * 1.1); this.knock(-vy); } p.setLength(R + floor);
        // Run aground it is a lump on two skids, and drags itself about on them.
        if (wet <= 0) { this.v.addScaledVector(up, -this.v.dot(up)); this.v.lerp(d.copy(this.fwd).multiplyScalar(k.go * 1.3), damp(5, dt)); this.pitch *= 1 - damp(4, dt); } if (this.puff <= 0 && this.speed > 2) { this.puff = 0.12; seaFx?.silt(b.copy(p).addScaledVector(up, -0.5), 5, 0.5); } }
      if (h > lid) { p.setLength(R + Math.max(lid, floor)); const vy = this.v.dot(up); if (vy > 0) this.v.addScaledVector(up, -vy); }
    }
    lookQuat(f, up, this.quat); this.quat.multiply(q.setFromAxisAngle(Z, this.bank));
    // In and out of the top of the sea.
    const dry = wet <= 0; if (dry !== this.dry && this.on) { const hard = saturate(Math.abs(this.v.dot(up)) / 9); if (dry) this.c.audio.splash(hard); else { this.c.audio.plunge(hard); seaFx?.bubble(b.copy(p), Math.round(40 + 90 * hard), 0.9, 0.035, V().copy(this.v).multiplyScalar(0.3)); this.c.shake(hard * 0.35); } } this.dry = dry;
  }
  private dry = false; private self = false;
  private knock(v: number) { if (v < 3 || !this.on || this.busy > 0) return; this.busy = 0.5; this.c.audio.rap('metal', saturate(v / 12), 2); this.c.shake(saturate(v / 20)); if (v > 9) this.hurt((v - 8) * 1.6); }

  // ---- With somebody on it
  get speed() { return this.v.length(); }
  taken(by: boolean) { this.on = by; this.c.audio.screw(0); if (by) { this.fwd.copy(this.c.look).applyQuaternion(q.copy(this.body.quat).invert()); this.pitch = clamp(Math.asin(clamp(this.fwd.dot(a.copy(this.pos).normalize()), -1, 1)), -0.5, 0.5); this.c.audio.rap('metal', 0.5, 1); this.back.copy(this.fwd); this.eye.set(1.5, 0, 0); } else if (this.c.walker) this.c.walker.pose.tow = false; }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    this.busy -= dt; this.puff -= dt; const rush = k.rush && k.go > 0 && this.charge > 0.02;
    this.charge = clamp(this.charge + dt * (rush ? -0.055 : 0.03), 0, 1); this.power += ((k.go || k.lift ? (rush ? 1 : 0.55) : 0.06) - this.power) * damp(4, dt); this.float(dt, k, on);
    c.audio.screw(this.dry ? 1.1 : 0.15 + this.power * 0.85); this.lit.value += (((c.world.lamp.intensity > 0 ? 1 : 0)) - this.lit.value) * damp(8, dt);
    this.air += dt * this.power * (c.world.quality === 'low' ? 26 : 60) * (rush ? 1.6 : 0.6) * (this.dry ? 0 : 1); const n = Math.floor(this.air); this.air -= n;
    if (n) for (const s of [-1, 1]) seaFx?.bubble(b.set(SCREW.x * s, SCREW.y, SCREW.z + 0.1).applyQuaternion(this.quat).add(this.pos), Math.max(1, n >> 1), 0.12, 0.02, V(0, 0, 4 * this.power).applyQuaternion(this.quat).add(this.v));
    if (k.input.pressed('Mouse0', 'KeyZ')) this.fire(c); if (k.input.pressed('Mouse2') || k.input.pressed('KeyX')) this.call(c);
    if (this.hull <= 0) this.lose(c);
  }
  private lose(c: Ctx) {
    seaFx?.bubble(b.copy(this.pos), 260, 1.1, 0.05); c.audio.groan(1); c.audio.rap('metal', 1, 3); c.shake(0.7); c.dismount(); this.stow(); this.wrecked = 60;
    c.say('The sled is destroyed', 'Your ship builds a new one in a minute.', true);
  }
  hurt(n: number) { if (!this.on) return false; this.hull -= n; if (n > 0.5 && this.busy <= 0) { this.busy = 0.6; this.c.audio.rap('metal', 0.8, 2); } return true; }
  private sight = V(); private gaze = V(0, 0, -1); private eye = V(); private back = V();
  view(out = this.inside) { this.inside = !out; return out; }
  fov() { return 64 + 9 * saturate((this.speed - SLED.pace) / 8); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, dt: number) {
    const up = a.copy(this.pos).normalize().clone(), f = V(0, 0, -1).applyQuaternion(this.quat);
    if (this.inside) { b.set(0, 0.47, 0.72).applyQuaternion(this.quat).add(this.pos); lookQuat(f, up, quat); quat.multiply(q.setFromAxisAngle(Z, this.bank * 0.5)); }
    else {
      // Hung on a line behind, so that it swings wide in a turn.
      this.back.addScaledVector(up, -this.back.dot(up) * 0); this.back.lerp(f, dt > 0 ? damp(5.5, dt) : 1).normalize(); const reach = 4.7 + 0.9 * saturate(this.speed / SLED.rush), mid = V().copy(this.pos).addScaledVector(up, 0.75), eye = V();
      let r = reach; for (; r > 1.2; r -= 0.45) if (!on.blocked(eye.copy(mid).addScaledVector(this.back, -r))) break;
      this.eye.x += (r - this.eye.x) * (r < this.eye.x ? 1 : dt > 0 ? damp(4, dt) : 1); eye.copy(mid).addScaledVector(this.back, -this.eye.x);
      // The camera is on the side of the surface that the sled is on.
      const R = this.body.def.radius, h = eye.length() - R, down = this.pos.length() - R < -0.9; if (down && h > -0.4) eye.setLength(R - 0.4); else if (!down && h < 0.45) eye.setLength(R + 0.45);
      b.copy(eye); lookQuat(d.copy(mid).addScaledVector(f, 7).sub(eye), up, quat);
    }
    // Kept in the planet's axes: by the next frame the planet has moved on, and the camera has not.
    this.sight.copy(b); this.gaze.set(0, 0, -1).applyQuaternion(quat); pos.copy(b).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    // Stretched out behind, held on by the hands.
    q2.copy(this.quat); pos.set(0, -1.22, 1.62).applyQuaternion(q2).add(this.pos).applyQuaternion(on.quat).add(on.pos); quat.copy(on.quat).multiply(q2);
    pose.swim = true; pose.tow = true; pose.grounded = false; pose.speed = 4; pose.forward = 1; pose.strafe = clamp(-this.turn * 0.5, -1, 1); pose.rush = 1; pose.dive = 1; pose.effort = 0.3; pose.wet = false; pose.armed = false; pose.lookYaw = clamp(this.turn * 0.25, -0.5, 0.5); pose.lookPitch = 0.55; pose.sit = 0;
    return !this.inside;
  }
  off(on: Footing) { const up = a.copy(this.pos).normalize(); return V(-1.25, 0, 0.7).applyQuaternion(this.quat).add(this.pos).addScaledVector(up, -1.05).clone().setLength(Math.max(this.pos.length() - 1.05, on.floor(this.pos) + this.body.def.radius + 0.02)); }
  lamp(at: V3, dir: V3, on: Footing) { at.copy(LAMP).applyQuaternion(this.quat).add(this.pos).applyQuaternion(on.quat).add(on.pos); dir.set(0, -0.04, -1).applyQuaternion(this.quat).applyQuaternion(on.quat); return 2.1; }
  prompts(): [string, string][] { return !this.on ? [] : [['Shift', 'Faster'], ['Click', this.wait > 0 ? 'Winding in' : 'Harpoon'], ['X', 'Sonar'], ...(this.c.world.deep > 10 && this.c.world.lamp.intensity <= 0 ? [['H', 'Lamps'] as [string, string]] : [])]; }
  gauges(): Gauges { const k = this.c.armed.kit; return { shield: k.shield / Math.max(1, k.plates), hull: this.hull / 100, energy: this.charge, missiles: null, power: 'Battery', hot: this.charge < 0.15, note: this.wait > 0 ? 'Winding in' : 'Harpoon ready' }; }

  // ---- What it can do
  /** Everything that can be hit, in planet axes: the weapons have axes of their own. */
  private game(c: Ctx) {
    const w = c.walker, Q = w && c.armed.open(w) ? c.armed.others : null, A = Q?.arena; if (!Q || !A) return null;
    return {
      line: (from: V3, dir: V3, max: number) => Q.line(A.inTo(from, V()), A.inDir(dir, V()), max),
      near: (at: V3, r: number) => { const out: Target[] = []; Q.near(A.inTo(at, V()), r, out); return out.map((t) => ({ t, mid: A.outTo(t.mid, V()) })); },
      blow: (t: Target, dir: V3, at: V3) => t.blow({ damage: SPEAR.damage, dir: A.inDir(dir, V()), at: A.inTo(at, V()), punch: SPEAR.punch, how: 'shot', arm: SPEAR }),
      noise: (at: V3) => Q.noise(A.inTo(at, V()), 14),
    };
  }
  private fire(c: Ctx) {
    if (this.wait > 0 || this.dry) return;
    this.wait = 1.5; const from = V().copy(MUZZLE).applyQuaternion(this.quat).add(this.pos), dir = V(0, 0, -1).applyQuaternion(this.quat);
    // At whatever is in the middle of the picture, not at whatever is in front of the keel.
    const eye = this.sight.clone(), look = this.gaze, G = this.game(c), far = G?.line(eye, look, 60)?.d ?? 32; const aim = eye.addScaledVector(look, Math.max(far, 9)).sub(from).normalize(); if (aim.dot(dir) > 0.55) dir.copy(aim);
    this.shot = { pos: from, dir, v: SLED.spear, age: 0, far: 0, stuck: null }; c.audio.rap('metal', 0.9, 3); c.audio.bubbles(6, 1); c.shake(0.12); seaFx?.bubble(from, 26, 0.12, 0.022, V().copy(dir).multiplyScalar(6)); this.v.addScaledVector(dir, -1.2); G?.noise(from);
  }
  private harpoon(dt: number, c: Ctx) {
    const s = this.shot, B = this.bolt!, L = this.line!; if (!s) { B.visible = L.visible = false; return; }
    const home = b.copy(MUZZLE).applyQuaternion(this.quat).add(this.pos).clone(); s.age += dt;
    if (s.stuck === null) {
      const step = s.v * dt; s.v *= Math.exp(-0.55 * dt); const G = this.game(c), hit = G?.line(s.pos, s.dir, step + 0.3) ?? this.graze(G, s, step);
      if (hit) { s.pos.addScaledVector(s.dir, hit.d); s.stuck = hit.t; G!.blow(hit.t, s.dir, s.pos); c.audio.rap('soft', 1, 3); seaFx?.bubble(s.pos, 20, 0.2, 0.02); }
      else { for (let k = 0; k < step; k += 0.5) { if (c.walker?.on.blocked(d.copy(s.pos).addScaledVector(s.dir, Math.min(step, k + 0.5)))) { s.pos.copy(d); s.stuck = false; c.audio.rap('stone', saturate(1 - s.far / 50), 2); seaFx?.silt(s.pos, 12, 0.3); break; } } if (s.stuck === null) { s.pos.addScaledVector(s.dir, step); s.far += step; if (Math.random() < 0.8) seaFx?.bubble(s.pos, 2, 0.06, 0.014); } }
      if (s.far > SLED.line || s.age > 1.6) s.stuck = false;
    } else {
      if (!s.stuck || s.age > 0.9) { d.copy(home).sub(s.pos); const l = d.length(), v = Math.min(l, (30 + s.age * 26) * dt); if (l < 1) { this.shot = null; c.audio.rap('metal', 0.35, 1); this.wait = Math.min(this.wait, 0.15); return; } s.pos.addScaledVector(d.divideScalar(l), v); }
      this.wait = Math.max(this.wait, 0.1);
    }
    B.visible = L.visible = true; B.position.copy(s.pos); d.copy(s.pos).sub(home); const l = d.length(); B.quaternion.setFromUnitVectors(V(0, 0, -1), l > 0.8 ? d.divideScalar(l) : s.dir);
    L.position.copy(home); L.scale.set(1, 1, Math.max(0.01, l)); L.quaternion.setFromUnitVectors(Z, l > 0.05 ? d.copy(s.pos).sub(home).normalize() : s.dir);
  }
  /** A barb is wider than a line, which is as well, since small things are quick. */
  private graze(G: ReturnType<Sled['game']>, s: { pos: V3; dir: V3 }, step: number) {
    for (const { t, mid } of G?.near(s.pos, step + 1) ?? []) { const x = d.copy(mid).sub(s.pos), l = x.dot(s.dir); if (!t.dead && l > 0 && l < step + 0.2 && x.addScaledVector(s.dir, -l).length() < t.r + 0.3) return { d: l, t }; }
    return null;
  }
  /** A question put to the dark. Whatever is out there answers with its shape. */
  private call(c: Ctx) {
    if (this.ping.next > c.time) return; this.ping.next = c.time + 2.6; this.ping.r = 0; this.ping.age = 0; this.ping.at.copy(this.pos); c.audio.sonar(0);
    this.found = (this.game(c)?.near(this.pos, SLED.call * 0.75) ?? []).filter(({ t, mid }) => !t.dead && t.r > 0.3 && mid.length() < this.body.def.radius + 1).map(({ t, mid }) => ({ key: t.key, pos: mid, r: t.r, d: mid.distanceTo(this.pos), heard: false, till: 0 })).sort((x, y) => y.r / (20 + y.d) - x.r / (20 + x.d)).slice(0, 5);
  }
  private pings(dt: number, c: Ctx) {
    const P = this.ping, u = this.body.view.under.uPing.value; if (P.r < 0) { u.y = 0; return; }
    P.age += dt; P.r += 75 * dt; u.set(P.r, saturate((6.5 - P.age) / 3.5), SLED.call);
    for (const f of this.found) if (!f.heard && f.d < P.r) { f.heard = true; f.till = c.time + 5; c.audio.sonar(clamp(1 - f.d / 180, 0.08, 1)); }
    if (P.age > 6.5) { P.r = -1; this.found = []; }
  }

  collide(p: V3, r: number) { if (!this.out || this.on || this.self) return; const up = a.copy(p).normalize(), m = b.copy(p).addScaledVector(up, 1), v = d.copy(m).sub(this.pos), l = v.length(), w = r + 0.55; if (l < w && l > 1e-3) p.addScaledVector(v, (w - l) / l); }
  acts(feet: V3): Act[] {
    if (this.on || this.c.room) return [];
    const list: Act[] = [];
    if (this.out && feet.distanceTo(this.pos) < 5) list.push({ key: 'sled', pos: this.pos, reach: 2.9, label: 'Ride the sled', do: () => { if (!this.c.ride(this)) this.c.say('You cannot ride the sled right now'); } });
    if (afloat.on === this.body && (!this.out || afloat.pos.distanceTo(this.pos) > 70)) { const at = this.davit(); list.push({ key: 'davit', pos: at, reach: 4, label: this.out ? 'Call the sled back' : 'Lower the sled into the water', off: this.wrecked > 0 ? `Being rebuilt: ${Math.ceil(this.wrecked)} s` : null, do: () => this.launch() }); }
    return list;
  }
  sights(feet: V3): Sight[] {
    const far = (m: number) => `${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m`, out: Sight[] = [];
    if (this.out && !this.on) { const m = this.pos.distanceTo(feet); if (m > 6) out.push({ key: 'sled', pos: V().copy(this.pos).addScaledVector(a.copy(this.pos).normalize(), 0.7), label: 'Sled', sub: far(m), edge: m < 400 }); }
    else if (!this.out && afloat.on === this.body && this.c.walker?.swimming) { const at = this.davit(), m = at.distanceTo(feet); if (m > 4 && m < 60) out.push({ key: 'davit', pos: at.addScaledVector(a.copy(at).normalize(), 0.6), label: 'Sled', sub: 'Under the back of the ship' }); }
    for (const f of this.found) if (f.heard && f.till > this.c.time) out.push({ key: `ping${this.found.indexOf(f)}`, pos: V().copy(f.pos), label: f.r > 4 ? 'Something very large' : f.r > 1.6 ? 'Something large' : 'Something alive', sub: far(f.pos.distanceTo(feet)) });
    return out;
  }
  blocked() { return false; }
  dispose() { if (this.on) this.c.dismount(); this.c.audio.screw(0); this.body.view.under.uPing.value.y = 0; this.root?.removeFromParent(); this.bolt?.removeFromParent(); this.line?.removeFromParent(); for (const t of this.trash) t.dispose(); this.trash = []; this.root = null; this.out = false; }
}

