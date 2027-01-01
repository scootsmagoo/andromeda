import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Beam, Puff, Rails, Steam, Trail } from '../../../render/wilds/express-rails';
import { Rolling } from '../../../render/wilds/express-cars';
import { Land } from '../../../render/wilds/express-land';
import { Floating, Glints } from '../../../render/stationkit';
import type { World } from '../../../render/world';
import { Line, TRAIN, VAN, carGap, spot, type Spot } from './plan';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), d = V(), e = V(), o = spot(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
export interface Where { s: number; x: number; y: number; far: number; /** Metres back from the front of the engine, and from there to the rails as they are. */ back: number }
/** A wagon that has come off. */
interface Loose { i: number; p: V3; v: V3; q: THREE.Quaternion; w: V3; t: number; boom: number }

/** The Night Express and its line, without any of the story: where it is, what it looks like, and what there is to hit. */
export class Night {
  readonly line: Line; readonly land: Land; readonly rolling: Rolling; readonly rails: Rails; readonly steam: Steam; private beam: Beam; private glints: Glints; private trail: Trail; private time = { value: 0 }; private anchor = V(); private near: Floating; private nearFx: Floating; private far: Floating; private farFx: Floating;
  head = 0; speed = 720; want = 720; /** How hard it changes its mind, m/s². */ pull = 12; brake = 0; /** How fast it looks to be going, when somebody else is moving it. */ seem: number | null = null; /** How many carriages are still in a row. */ hooked = TRAIN.length; readonly loose: Loose[] = []; readonly vel = V(); ready = false; /** Wagons on fire. */ burning = true; lit = 1; lamp = 1; private puffT = 0; private sparkT = 0; private fireT = 0; private moved = 0; time0 = 0; sparks = 1;
  constructor(private world: World, readonly at: V3, seed: number) {
    this.line = new Line(seed); this.land = new Land(world, this.line); this.rolling = new Rolling(world, TRAIN); this.rails = new Rails(world, world.quality === 'low' ? 220 : 330); this.steam = new Steam(world, world.quality === 'low' ? (world.lean < 1 ? 200 : 340) : 700); this.beam = new Beam(world); this.trail = new Trail(world, this.line.L, (s, q) => this.line.raw(s, q)); this.glints = new Glints(520, world.pipe.depthUniforms, this.time);
    this.near = new Floating(world, this.anchor); this.nearFx = new Floating(world, this.anchor); this.far = new Floating(world, at); this.farFx = new Floating(world, at); world.scene.add(this.near, this.far); world.fx.add(this.nearFx, this.farFx); this.near.add(this.rolling.group); this.nearFx.add(this.rails.group, this.beam.mesh, this.glints.mesh); this.far.add(this.land.solid); this.farFx.add(this.land.glow, this.trail.mesh); this.steam.hang(world); for (const g of [this.near, this.nearFx, this.far, this.farFx]) g.visible = false;
  }
  grow(ms: number) { if (this.ready) return true; const r = this.rolling.grow(ms); if (r) this.land.grow(ms); if (r && this.land.done) { this.ready = true; for (const g of [this.near, this.nearFx, this.far, this.farFx]) g.visible = true; } return this.ready; }
  /** The whole of it, as long as it is just now. */ get long() { const c = TRAIN[this.hooked - 1]!; return c.back + c.len / 2; }
  /** A point beside the rails, in system space. */
  spot(s: number, x: number, y: number, out: V3) { this.line.at(s, o); return out.set(o.px + o.rx * x + o.ux * y, o.py + o.ry * x + o.uy * y, o.pz + o.rz * x + o.uz * y).add(this.at); }
  /** Beside the train, `back` metres from the front of the engine. */ beside(back: number, x: number, y: number, out: V3) { return this.spot(this.head - back, x, y, out); }
  dir(s: number, out: V3) { this.line.at(s, o); return out.set(o.tx, o.ty, o.tz); }
  up(s: number, out: V3) { this.line.at(s, o); return out.set(o.ux, o.uy, o.uz); }
  /** Which way is which on the line at s, nose along it. */
  turn(s: number, out: THREE.Quaternion) { this.line.at(s, o); return out.setFromRotationMatrix(m4.makeBasis(a.set(o.rx, o.ry, o.rz), b.set(o.ux, o.uy, o.uz), d.set(-o.tx, -o.ty, -o.tz))); }
  private n = { s: 0, x: 0, y: 0, far: 0 }; private sd = { x: 0, d: 0 };
  /** Where a point is beside the line; `x` from the rails as they are, not as they were surveyed. */
  where(p: V3, out: Where): Where { const n = this.line.near(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z, this.n); out.s = n.s; out.x = n.x - this.line.aside(n.s, this.sd).x; out.y = n.y; out.far = Math.hypot(out.x, n.y); out.back = -this.line.away(this.head, n.s); return out; }
  private w: Where = { s: 0, x: 0, y: 0, far: 0, back: 0 };
  /** Metres to the train. */
  trainGap(w: Where) { let g = Infinity; for (let i = 0; i < this.hooked; i++) { const c = TRAIN[i]!, z = w.back - c.back; if (Math.abs(z) > c.len / 2 + 900 && g < Infinity) continue; const q = carGap(c.kind, c.len, w.x, w.y, z); if (q < g) g = q; } return g; }
  /** Metres to anything that stands still. */
  landGap(p: V3, w: Where) { const n = this.n; n.s = w.s; n.y = w.y; n.x = w.x + this.line.aside(w.s, this.sd).x; n.far = w.far; return this.line.solid(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z, n, this.land.blocks); }
  gap(p: V3) { const w = this.where(p, this.w); return Math.min(this.trainGap(w), this.landGap(p, w)); }
  /** What stops a shot: the train first, rock and iron when it is near them. */
  wall(from: V3, dir: V3, range: number) {
    const w = this.where(from, this.w); if (w.far > 6000 && this.landGap(from, w) > range) return Infinity; let t = 0; for (let i = 0; i < 22 && t < range; i++) { e.copy(from).addScaledVector(dir, t); const g = this.gap(e); if (g < 2) return t; t += Math.max(4, g * 0.95); } return Infinity;
  }

  /** Time goes by. */
  advance(dt: number) {
    const v = this.speed; this.speed += clamp(this.want - v, -this.pull * dt, this.pull * dt); this.moved = ((v + this.speed) / 2) * dt; this.head = this.line.wrap(this.head + this.moved); this.dir(this.head, this.vel).multiplyScalar(this.speed);
    for (const l of this.loose) { l.t += dt; l.p.addScaledVector(l.v, dt); l.v.multiplyScalar(Math.exp(-dt * 0.1)); q0.setFromAxisAngle(a.copy(l.w).normalize(), l.w.length() * dt); l.q.premultiply(q0); if (l.boom > 0 && l.t > l.boom) { l.boom = 0; this.onBoom?.(l.p); this.burst(l.p, l.v, 1); this.rolling.rides[l.i]!.on = false; } }
    for (let i = this.loose.length - 1; i >= 0; i--) if (this.loose[i]!.t > 9) { this.rolling.rides[this.loose[i]!.i]!.on = false; this.loose.splice(i, 1); }
  }
  /** One of the wagons going up. */ onBoom: ((p: V3) => void) | null = null;
  /** Fire, a great deal of it. */
  burst(p: V3, v: V3, k: number) { for (let i = 0; i < 26; i++) { b.randomDirection(); this.steam.add(Puff.fire, a.copy(p).addScaledVector(b, 40 * k), d.copy(b).multiplyScalar(90 * k * (0.4 + Math.random())).add(v), 30 * k, 150 * k, 1.3 + Math.random() * 1.2, 1.5); } for (let i = 0; i < 40; i++) this.steam.add(Puff.spark, p, d.randomDirection().multiplyScalar(260 * (0.4 + Math.random())).add(v), 0.9, 0.9, 1 + Math.random(), 2); for (let i = 0; i < 8; i++) this.steam.add(Puff.steam, a.copy(p).addScaledVector(b.randomDirection(), 60), d.randomDirection().multiplyScalar(40).add(v), 60 * k, 230 * k, 4, 0.7); }
  /** Everything behind carriage `i` comes off. */
  unhook(i: number) {
    for (let k = i; k < this.hooked; k++) { const r = this.rolling.rides[k]!, c = r.car, s = this.head - c.back, l: Loose = { i: k, p: this.spot(s, 0, 30, V()), v: this.dir(s, V()).multiplyScalar(this.speed * (0.93 - 0.02 * (k - i))), q: this.turn(s, new THREE.Quaternion()), w: V((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.35, (Math.random() - 0.3) * 0.9), t: 0, boom: 2.6 + 0.5 * (k - i) + Math.random() * 0.5 }; this.up(s, a); l.v.addScaledVector(a, -26 - 18 * Math.random()); this.spot(s, 1, 0, b).sub(this.spot(s, 0, 0, d)); l.v.addScaledVector(b, (k % 2 ? 1 : -1) * (30 + 40 * Math.random())); r.loose = new THREE.Matrix4(); this.loose.push(l); } this.hooked = i;
  }
  /** As long as it was, or as it is without the wagons. */
  couple(all: boolean) { this.loose.length = 0; this.hooked = all ? TRAIN.length : VAN + 1; this.rolling.rides.forEach((r, i) => { r.loose = null; r.on = i < this.hooked; r.hurt = 0; }); this.burning = all; }

  private tmp = V(); private vc = V();
  /** Draws it. `eye` is where the camera is. */
  draw(dt: number, eye: V3, time: number) {
    if (!this.ready) return; this.time0 = time; this.time.value = time % 3600; this.anchor.copy(eye); const A = this.at, ox = A.x - eye.x, oy = A.y - eye.y, oz = A.z - eye.z, w = this.where(eye, this.w), R = this.rolling, at = this.railsAt; for (const l of this.loose) { const r = R.rides[l.i]!; if (r.loose) r.loose.compose(a.copy(l.p).sub(A).addScaledVector(b.set(0, -30, 0).applyQuaternion(l.q), 1), l.q, d.set(1, 1, 1)); r.hurt = 0.9; }
    for (const [i, r] of R.rides.entries()) { r.light = this.lit; if (!r.loose) r.on = i < this.hooked; if (i > VAN && this.burning && !r.loose) r.hurt = 0.42 + 0.08 * (i - VAN); r.heat = 1; }
    R.set(this.head, at, ox, oy, oz, ZERO); R.skid = this.brake; R.update(dt, time, this.seem ?? this.speed);
    const back = clamp(w.back, -this.rails.front, this.long + this.rails.back); this.rails.set(this.head, this.long, at, ox, oy, oz, this.head - (w.far < 30e3 ? back : this.long / 2), time); this.beam.set(R.rides[0]!.m, this.lamp, time);
    this.trail.set(this.head, time, clamp((this.seem ?? this.speed) / 400, 0, 1)); this.breathe(dt, eye, w); this.steam.update(dt, eye); this.land.update(dt, this.tmp.copy(eye).sub(A), this.head, this.long);
    // Glare round the lamps of whatever is near enough to have any.
    this.glints.reset(); { const r = R.rides[0]!, E = r.m.elements; if (r.far > 9e3) { const k = smoothstep(9e3, 30e3, r.far) * this.lamp, x = E[12]! + E[4]! * 104 - E[8]! * 290, y = E[13]! + E[5]! * 104 - E[9]! * 290, z = E[14]! + E[6]! * 104 - E[10]! * 290; this.glints.add(x, y, z, r.far * 0.02, 9 * k, 6.5 * k, 3.6 * k, 0); } } for (const r of R.rides) { if (!r.on || r.loose) continue; const E = r.m.elements; if (r.far > 16e3 && r.car.kind !== 'engine' && r.car.kind !== 'van') { this.glints.add(E[12]! + E[4]! * 36, E[13]! + E[5]! * 36, E[14]! + E[6]! * 36, 70, 1.4 * this.lit, 0.86 * this.lit, 0.4 * this.lit, 0); continue; } for (const l of R.lampsOf(r.car.kind)) { if (this.glints.n > 500) break; const k = l.size > 50 ? this.lamp : 1; this.glints.add(E[0]! * l.x + E[4]! * l.y + E[8]! * l.z + E[12]!, E[1]! * l.x + E[5]! * l.y + E[9]! * l.z + E[13]!, E[2]! * l.x + E[6]! * l.y + E[10]! * l.z + E[14]!, l.size, l.c[0] * k, l.c[1] * k, l.c[2] * k, 0); } } this.glints.flush();
  }
  private railsAt = (s: number, q: Spot) => this.line.at(s, q);
  /** Steam out of the funnel, leaks, sparks off the wheels, and fire where there is any. */
  private breathe(dt: number, eye: V3, w: Where) {
    const S = this.steam, v = this.seem ?? this.speed, R = this.rolling.rides, lean = this.world.lean < 1 ? 0.5 : this.world.quality === 'low' ? 0.7 : 1, E = R[0]!.m.elements, on = (x: number, y: number, z: number, out: V3) => out.set(E[0]! * x + E[4]! * y + E[8]! * z + E[12]!, E[1]! * x + E[5]! * y + E[9]! * z + E[13]!, E[2]! * x + E[6]! * y + E[10]! * z + E[14]!).add(eye), U = this.vc.set(E[4]!, E[5]!, E[6]!);
    if (R[0]!.far < 60e3) { this.puffT -= dt * lean; const every = v > 60 ? clamp(64 / v, 0.055, 0.2) : 0.2; while (this.puffT < 0) { this.puffT += every; const k = Math.random(); on(0, 132, -214, a).addScaledVector(this.vel, -k * every); d.copy(this.vel).multiplyScalar(0.34).addScaledVector(U, 60 + 50 * Math.random()).add(b.randomDirection().multiplyScalar(18)); S.add(Puff.steam, a, d, 15, 120 + 90 * Math.random(), 2.6 + 2.6 * Math.random(), 1.25); if (k < 0.5) S.add(Puff.fire, on(0, 128, -214, a), d.copy(this.vel).multiplyScalar(0.8).addScaledVector(U, 50), 10, 32, 0.5, 0.9);
      if (k > 0.45 && R[0]!.far < 7000) { const s = k > 0.72 ? 1 : -1; on(s * 40, 20, -228, a); d.copy(this.vel).multiplyScalar(0.72).addScaledVector(b.set(E[0]!, E[1]!, E[2]!), s * 90); S.add(Puff.steam, a, d, 7, 62, 0.9 + Math.random() * 0.6, 0.8); } if (k < 0.3) S.add(Puff.steam, on((k * 60 - 9), 104, 66, a), d.copy(this.vel).multiplyScalar(0.85).addScaledVector(U, 110), 3, 34, 1, 0.7); } }
    if (v > 40 && w.far < 3000) { this.sparkT -= dt * (26 + 480 * this.brake) * lean * this.sparks; let g = 0; while (this.sparkT < 0 && g++ < 60) { this.sparkT += 1; const near = clamp(w.back + (Math.random() - 0.5) * (this.brake > 0.1 ? 2600 : 900), 30, this.long - 10), sd = Math.random() < 0.5 ? -15 : 15; this.beside(near, sd, 0.6, a); this.dir(this.head - near, b); d.copy(b).multiplyScalar(v * (0.55 + 0.35 * Math.random())).add(b.randomDirection().multiplyScalar(40)); this.up(this.head - near, b); d.addScaledVector(b, 20 + 70 * Math.random()).addScaledVector(this.vel, 0); S.add(Puff.spark, a, d, 0.5 + 0.5 * this.brake, 0.4, 0.4 + Math.random() * (0.5 + this.brake), 1.4 + 2 * this.brake); } this.sparkT = Math.max(this.sparkT, -60); }
    this.fireT -= dt * lean; if (this.fireT < 0) { this.fireT = 0.03; if (this.hooked > VAN + 1 && this.burning) { const i = VAN + 1 + Math.floor(Math.random() * (this.hooked - VAN - 1)), c = TRAIN[i]!, back = c.back + (Math.random() - 0.5) * c.len; if (Math.abs(back - w.back) < 9000 && w.far < 9000) { this.beside(back, (Math.random() - 0.5) * 40, 44 + 16 * Math.random(), a); this.dir(this.head - back, d).multiplyScalar(v * 0.74); this.up(this.head - back, b); d.addScaledVector(b, 46); const sm = Math.random() < 0.34; S.add(sm ? Puff.steam : Puff.fire, a, d, sm ? 24 : 14, sm ? 150 : 58, sm ? 2.6 : 0.9 + 0.5 * Math.random(), sm ? 0.55 : 1.3); } }
      for (const l of this.loose) if (this.rolling.rides[l.i]!.on) S.add(Puff.fire, a.copy(l.p).add(b.randomDirection().multiplyScalar(50)), d.copy(l.v).multiplyScalar(0.9), 24, 90, 1.1, 1.3); }
  }
  /** How fast the carriages are going by something that moves like `vel`. */ slip(vel: V3) { return this.speed > 1 ? vel.dot(this.vel) / this.speed - this.speed : vel.length(); }
  /** What the engine and the carriages sound like from a point: how near each is. */
  ears(p: V3) { const w = this.where(p, this.w); return { engine: smoothstep(5200, 150, Math.hypot(w.far, Math.max(0, Math.abs(w.back - 280) - 280))), cars: smoothstep(1500, 60, Math.hypot(w.far, Math.max(0, w.back - this.long, -w.back))), w }; }
  /** Somebody borrowed the train to look at. */ hangAgain() { this.near.add(this.rolling.group); this.nearFx.add(this.rails.group); }
  dispose() { this.land.dispose(); this.rolling.dispose(); this.rails.dispose(); this.steam.dispose(); this.beam.dispose(); this.trail.dispose(); this.glints.dispose(); for (const g of [this.near, this.nearFx, this.far, this.farFx]) g.removeFromParent(); }
}
const ZERO = V();
