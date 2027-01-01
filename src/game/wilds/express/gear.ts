import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Rolling } from '../../../render/wilds/express-cars';
import { Beam, Puff, Rails, Steam } from '../../../render/wilds/express-rails';
import { Floating, Glints } from '../../../render/stationkit';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { HALF, TAIL, TRAIN, VAN, type Spot } from './plan';
import { TrainSound } from './sound';
import { WHO } from './words';


const V = () => new THREE.Vector3(), a = V(), b = V(), d = V(), rel = V(), ZERO = V();
/** How far off it starts, how fast it comes, and how long the rails take to get here before it. */
const FROM = 9800, FAST = 3300, LAY = 1.9, SECS = LAY + (FROM + TAIL) / FAST + 2.6;
const SAID = ['Passing through! So sorry! Passing through!', 'This is not a scheduled stop. Nothing personal.', 'Was that one of yours, or one of theirs? Theirs. Good.', 'Mind the gap, please. Mind the train, rather.', 'We are forty seconds early now. I hope you are pleased with yourself.', 'The dining car asks whether you could whistle a little more gently. They are on the soup.', 'Good evening! Good evening! We cannot stop!', 'Something has hit us. No. We have hit something. That is quite different.', 'First class wishes to know if that was included in the fare.', 'Mina says well whistled.'] as const;
let nth = Math.floor(Math.random() * SAID.length);

/** Rails lay themselves through whoever it is, and then all eight and a half kilometres of the Night Express go along them. */
class Whistle implements GearWork {
  private t = 0; private run = -1; private o = V(); private vel = V(); private way = V(); private up = V(); private right = V(); private hang: Floating; private fx: Floating; private anchor = V(); private rolling: Rolling; private rails: Rails; private steam: Steam; private beam: Beam; private glints: Glints; private clock = { value: 0 }; private snd: TrainSound; private foe: Foe | null; private bit = new Map<string, number>(); private struck = false; private puff = 0; private said = false; private head = -FROM; private near = 0;
  constructor(c: GearCtx) {
    const w = c.world, f = c.flight; this.foe = c.foe && c.foe.hull > 0 ? c.foe : null; const nose = a.set(0, 0, -1).applyQuaternion(f.quat); if (this.foe) { this.o.copy(this.foe.pos); this.vel.copy(this.foe.vel); } else { this.o.copy(f.pos).addScaledVector(nose, 1500); this.vel.copy(f.vel); }
    // Across in front of whoever whistled, close enough to part their hair, and never through them.
    d.copy(this.o).sub(f.pos); const far = Math.max(1, d.length()); d.divideScalar(far); this.up.set(0, 1, 0).applyQuaternion(f.quat); this.up.addScaledVector(d, -this.up.dot(d)); if (this.up.lengthSq() < 0.01) this.up.set(1, 0, 0).addScaledVector(d, -d.x); this.up.normalize(); const turn = Math.asin(clamp(250 / far, 0.2, 0.96)) * (Math.random() < 0.5 ? 1 : -1); this.way.copy(d).applyAxisAngle(this.up, turn); this.right.crossVectors(this.way, this.up).normalize();
    this.hang = new Floating(w, this.anchor); this.fx = new Floating(w, this.anchor); this.rolling = new Rolling(w, TRAIN.slice(0, VAN + 1)); this.rails = new Rails(w, 200); this.steam = new Steam(w, w.quality === 'low' ? 200 : 420); this.beam = new Beam(w); this.glints = new Glints(260, w.pipe.depthUniforms, this.clock); this.hang.add(this.rolling.group); this.fx.add(this.rails.group, this.beam.mesh, this.glints.mesh); w.scene.add(this.hang); w.fx.add(this.fx); this.steam.hang(w); this.hang.visible = false; this.beam.mesh.visible = false; this.rails.back = 1500; this.rails.front = 10;
    this.snd = new TrainSound(c.audio); this.snd.whistle(1.5, 1.1); this.snd.whistle(0.5, 1, 1.75);
  }
  private at = (s: number, q: Spot) => { const t = this.way, r = this.right, u = this.up; q.px = t.x * s; q.py = t.y * s; q.pz = t.z * s; q.tx = t.x; q.ty = t.y; q.tz = t.z; q.rx = r.x; q.ry = r.y; q.rz = r.z; q.ux = u.x; q.uy = u.y; q.uz = u.z; return q; };
  step(dt: number, c: GearCtx) {
    const ready = this.rolling.grow(9); this.t += dt; if (this.run < 0 && this.t > LAY && ready) this.run = 0; if (this.run >= 0) this.run += dt; if (this.t > SECS + 6) return false; const on = this.run >= 0, F = this.foe;
    // The line keeps up with whoever it is for, until it is too late for them.
    if (F && F.hull > 0 && !this.struck) { this.vel.lerp(F.vel, damp(8, dt)); this.o.addScaledVector(F.vel, dt).lerp(F.pos, damp(on ? 12 : 30, dt)); } else this.o.addScaledVector(this.vel, dt);
    this.head = -FROM + Math.max(0, this.run) * FAST; const out = SECS - LAY - Math.max(0, this.run), fade = smoothstep(0, 1.6, out), cam = c.cam; this.anchor.copy(cam); this.clock.value = c.time % 3600; const ox = this.o.x - cam.x, oy = this.o.y - cam.y, oz = this.o.z - cam.z, eye = -(ox * this.way.x + oy * this.way.y + oz * this.way.z), R = this.rolling;
    this.rails.front = on ? FROM * 2 : FROM * 2 * smoothstep(0, LAY, this.t) + 10; this.rails.power = Math.min(1, this.t * 3) * fade * 1.25; this.rails.set(this.head, on ? TAIL : 1, this.at, ox, oy, oz, clamp(eye, this.head - TAIL, this.head + this.rails.front), c.time);
    if (on) { this.hang.visible = true; R.set(this.head, this.at, ox, oy, oz, ZERO); R.update(dt, c.time, FAST); this.beam.set(R.rides[0]!.m, fade, c.time); this.glints.reset(); for (const r of R.rides) { r.heat = 1; r.light = 1; const E = r.m.elements; for (const l of R.lampsOf(r.car.kind)) if (this.glints.n < 250) this.glints.add(E[0]! * l.x + E[4]! * l.y + E[8]! * l.z + E[12]!, E[1]! * l.x + E[5]! * l.y + E[9]! * l.z + E[13]!, E[2]! * l.x + E[6]! * l.y + E[10]! * l.z + E[14]!, l.size, l.c[0], l.c[1], l.c[2], 0); } this.glints.flush(); this.breathe(dt); this.hit(dt, c); }
    this.steam.update(dt, cam); const z = this.head - eye, side = Math.hypot(ox + this.way.x * eye, oy + this.way.y * eye, oz + this.way.z * eye); this.near = on ? smoothstep(2600, 200, Math.hypot(side, Math.max(0, -z, z - TAIL))) : 0; this.snd.update(dt, on ? smoothstep(6000, 300, Math.hypot(side, z)) : 0, this.near, on ? FAST * 0.6 : 0, 1400, 0); if (this.near > 0.02) c.flight.shake = Math.max(c.flight.shake, 0.75 * this.near);
    if (on && !this.said && this.head > 1500) { this.said = true; c.shout(WHO.guard.name, SAID[nth++ % SAID.length]!); } if (on) this.keepOff(dt, c); return !on || out > 0;
  }
  private breathe(dt: number) { this.puff -= dt; const S = this.steam, go = b.copy(this.vel).addScaledVector(this.way, FAST); for (let n = 0; this.puff < 0 && n < 6; n++) { this.puff += 0.022; a.copy(this.o).addScaledVector(this.way, this.head - 66 - Math.random() * FAST * 0.022).addScaledVector(this.up, 132); S.add(Puff.steam, a, d.copy(this.vel).addScaledVector(go, 0.1).addScaledVector(this.up, 60 + 60 * Math.random()), 18, 210, 2.4, 1.5); a.copy(this.o).addScaledVector(this.way, this.head - Math.random() * TAIL).addScaledVector(this.right, Math.random() < 0.5 ? -15 : 15); S.add(Puff.spark, a, rel.randomDirection().multiplyScalar(60).addScaledVector(this.way, FAST * 0.5).add(this.vel).addScaledVector(this.up, 60), 0.7, 0.5, 0.7, 3); } }
  /** Whoever is standing on the line. */
  private hit(dt: number, c: GearCtx) {
    for (const e of c.foes) { if (e.hull <= 0) continue; rel.copy(e.pos).sub(this.o); const s = rel.dot(this.way), x = Math.abs(rel.dot(this.right)), y = rel.dot(this.up), wide = HALF + 34 + e.radius; if (s > this.head + 40 + e.radius || s < this.head - TAIL || Math.hypot(x, y - 40) > 260 + e.radius) continue; const on = x < wide && y > -60 - e.radius && y < 130 + e.radius; /* Beside the line there is only the draught, and sparks the size of dustbins. */ if (!on) { const g = this.bit.get(`${e.id}~`) ?? 0; if (g > 0) this.bit.set(`${e.id}~`, g - dt); else { this.bit.set(`${e.id}~`, 0.2); c.harm(e, 18, a.copy(e.pos).clone()); } continue; } const w = this.bit.get(e.id); if (w !== undefined && w > 0) { this.bit.set(e.id, w - dt); continue; } this.bit.set(e.id, 0.16); a.copy(e.pos); if (w === undefined) { if (e === this.foe) this.struck = true; c.ord.blast(a.clone(), e.vel, 30 + e.radius, 1); c.shake(0.8); this.snd.crash(0.9); for (let i = 0; i < 30; i++) this.steam.add(Puff.spark, a, d.randomDirection().multiplyScalar(420).addScaledVector(this.way, 900 * Math.random()).add(e.vel), 1.1, 0.8, 1.2, 3); } else this.snd.clank(150 + 120 * Math.random(), 0.35); c.harm(e, w === undefined ? 260 : 55, a.clone()); }
  }
  /** The player is not to be run over by their own train. It has a bow wave. */
  private keepOff(dt: number, c: GearCtx) { const f = c.flight; rel.copy(f.pos).sub(this.o); const s = rel.dot(this.way); if (s > this.head + 1500 || s < this.head - TAIL || f.mode !== 'fly') return; const x = rel.dot(this.right), y = rel.dot(this.up) - 45, r = Math.hypot(x, y), most = 120; if (r < most) { const k = (most - r) * damp(7, dt) / Math.max(1, r); f.pos.addScaledVector(this.right, (x || 1) * k).addScaledVector(this.up, y * k); } }
  left() { return clamp(1 - this.t / SECS, 0, 1); }
  end() { this.snd.dispose(); this.rolling.dispose(); this.rails.dispose(); this.steam.dispose(); this.beam.dispose(); this.glints.dispose(); this.hang.removeFromParent(); this.fx.removeFromParent(); }
}
const gear: Gear = { start(c) { return c.flight.mode !== 'fly' ? 'Come out of pulse first. The train needs somewhere to lay its rails' : new Whistle(c); } };
export default gear;
