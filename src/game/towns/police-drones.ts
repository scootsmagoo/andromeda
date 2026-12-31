import * as THREE from 'three';
import { clamp, damp, saturate, type Rgb } from '../../core/math';
import { CrashFx, Puff } from '../../render/crashfx';
import type { PlanetBody } from '../../render/planet';
import { PoliceFleet } from '../../render/police';
import type { World } from '../../render/world';
import { faceOf } from '../../universe/citymap';
import { castCity } from '../../universe/hullhit';
import { Body } from '../crash';
import type { Blow, Quarry, Target } from '../munitions';
import { Patch } from '../kerbside';
import type { Hunt } from './pursuit-drive';
import { cornerDir, follow, layWay, type Lead, type Way } from './pursuit-path';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
const DRONES = [0, 0, 1, 2, 3, 3] as const;
/** Colour of the lamp under them: looking, and looking at you. */
const PALE: Rgb = [0.8, 0.9, 1], SEEN: Rgb = [1, 0.66, 0.52], HOT: Rgb = [1, 0.32, 0.1];
const WIDE = 0.17;
const lead: Lead = { x: 0, z: 0, leg: 0, off: 0, left: 0, all: 0, turn: 0, tight: 7, fx: 0, fz: 1 };

/** Something the police fly. Planet axes. It keeps to the streets, and goes over nothing it could go round. */
class Flyer implements Target {
  readonly key: object = this; readonly r: number; dead = false; readonly foe = true;
  readonly mid = V(); readonly vel = V(); readonly face = V(); readonly up = V();
  hp: number; readonly full: number;
  /** Where its lamp points, and whether that is at somebody. */
  readonly beam = V(); sees = false; look = Math.random() * 0.2;
  way: Way | null = null; leg = 0; asked = 0; readonly goal = V(); age = 0; lost = 0;
  /** Turns to its falling. */
  spin = 0; tilt = V(); quat = new THREE.Quaternion(); down = false; rest = 0; body: Body | null = null;
  // The gunship's.
  state: 'wait' | 'aim' | 'fire' = 'wait'; t = 3; shot = 0; readonly aim = V(); readonly hit = V(); hitT = 0; flash = 0;
  readonly seed = Math.random(); angle = Math.random() * 6.28;
  constructor(readonly big: boolean, at: V3, private on: Flyers) { this.mid.copy(at); this.r = big ? 3.2 : 0.95; this.hp = this.full = big ? 420 : 30; }
  blow(b: Blow) {
    if (this.down) return;
    this.hp -= b.damage; this.vel.addScaledVector(b.dir, (this.big ? 0.02 : 0.35) * b.punch); this.on.hurt(this, b.at, b.damage);
  }
}

/** Drones from level 2, each with a searchlight that has to find the player before it counts; from level 4 a gunship that says when it is about to fire. */
export class Flyers implements Quarry {
  readonly all: Flyer[] = [];
  private wait = 4; private heavy = 10;
  private fx: CrashFx; private patch = new Patch(); private live = 0; private hum = 0;
  constructor(private h: Hunt, private body: PlanetBody, world: World) { this.fx = new CrashFx(world, body); }
  dispose() { for (const f of this.all) if (f.body) this.h.pile.sim.remove(f.body); this.all.length = 0; this.fx.dispose(); }

  // ---- What weapons know

  line(from: V3, dir: V3, max: number) {
    let best: { d: number; head: boolean; t: Target } | null = null;
    for (const f of this.all) {
      if (f.down) continue;
      a.copy(f.mid).sub(from); const t = a.dot(dir), r = f.big ? 2.3 : f.r; if (t < 0 || t - r > (best?.d ?? max)) continue;
      // A long thing is three round ones.
      for (let i = f.big ? -1 : 0; i <= (f.big ? 1 : 0); i++) { b.copy(f.mid).addScaledVector(f.face, i * 2.3).sub(from); const q = b.dot(dir), off = b.lengthSq() - q * q, d = q - Math.sqrt(Math.max(0, r * r - off)); if (off < r * r && d > 0 && d < (best?.d ?? max)) best = { d, head: false, t: f }; }
    }
    return best;
  }
  near(at: V3, r: number, out: Target[]) { for (const f of this.all) if (!f.down && f.mid.distanceTo(at) < r + f.r) out.push(f); }

  hurt(f: Flyer, at: V3, damage: number) {
    this.lay(f.mid); const p = this.patch.to(at, a);
    this.fx.burst(Puff.Spark, Math.min(12, 3 + Math.round(damage / 6)), p.x, p.y, p.z, 0, 1.5, 0, 4); this.live = 3;
    if (f.dead || f.hp > 0) return;
    f.dead = true; f.spin = (f.big ? 1.9 : 6) * (Math.random() < 0.5 ? -1 : 1); f.tilt.randomDirection(); this.h.c.audio.boom(f.big ? 30 : 6, saturate(1 - f.mid.distanceTo(this.h.cam) / 240));
    this.fx.burst(Puff.Fire, f.big ? 24 : 7, p.x, p.y, p.z, 0, 2, 0, f.big ? 7 : 3, f.big ? 1.5 : 0.7); this.fx.burst(Puff.Smoke, f.big ? 10 : 3, p.x, p.y, p.z, 0, 2, 0, 3, f.big ? 1.4 : 0.6);
    this.h.c.law.report('wreckage', f.mid.clone(), f.big ? 3 : 1);
    if (f.big) this.heavy = 45; else this.wait = Math.max(this.wait, 10);
  }
  /** The specks are kept on a patch of their own, laid wherever something last happened. */
  private lay(at: V3) { if (this.patch.o.distanceToSquared(at) < 220 * 220) return; this.patch.lay(at); this.fx.lay(this.patch.o, this.patch.inv); }

  // ---- Every frame

  update() {
    const h = this.h, { dt } = h, c = h.c;
    if (this.live > 0) { this.live -= dt; const p = this.patch.to(h.pos, a); this.fx.floor = p.y - Math.max(0, h.alt) + 0.05; this.fx.update(dt, clamp(this.body.def.gravity, 3, 14)); }
    if (dt <= 0) return;
    const want = h.as !== 'ship' && h.on && h.age < 45 && h.alt < 260, ways = c.law.ways, drones = want ? (ways?.drones ?? DRONES)[h.level]! : 0, heavy = want && h.level >= (ways?.heavy ?? 4) ? 1 : 0;
    let n = 0, m = 0; for (const f of this.all) if (!f.dead) { if (f.big) m++; else n++; }
    this.wait -= dt; this.heavy -= dt;
    if (n < drones && this.wait < 0) this.wait = this.bring(false) ? 3 : 0.2;
    if (m < heavy && this.heavy < 0) { if (this.bring(true)) { this.heavy = 20; c.say('A police gunship is coming', 'Stay behind walls, or shoot it down. It lights up before it fires.', true); } else this.heavy = 0.2; }
    let k = 0, near = 0;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const f = this.all[i]!; f.age += dt;
      if (f.dead ? !this.fall(f, dt) : !this.fly(f, dt, f.big ? 0 : k++, f.big ? heavy > 0 : n <= drones)) { if (f.body) h.pile.sim.remove(f.body); this.all.splice(i, 1); continue; }
      if (!f.down) near = Math.max(near, (f.big ? 1 : 0.4) * saturate(1 - f.mid.distanceTo(h.cam) / (f.big ? 160 : 60)));
    }
    // Blades. One soft thud after another is all it takes to look up.
    if (near > 0.03 && (this.hum -= dt) < 0) { this.hum = 0.11; c.audio.desk && this.chop(near); }
  }
  private chop(near: number) {
    const d = this.h.c.audio.desk!, t = d.ctx.currentTime + 0.01, o = d.ctx.createOscillator(), g = d.ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * near * near, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0002, t + 0.1); o.connect(g).connect(d.out); o.start(t); o.stop(t + 0.12); o.onended = () => g.disconnect();
  }
  /** From over the middle of a street a few blocks off. */
  private bring(big: boolean): boolean {
    const h = this.h, { L } = h, N = L.N, face = faceOf(N, h.pos.x, h.pos.y, h.pos.z, at), m = (L.R * Math.PI) / 2 / N, r = Math.random, axis = r() < 0.5, far = ((big ? 210 : 120) + r() * 130) / m, x = axis ? at.x + (r() < 0.5 ? -far : far) : Math.round(at.x + r() * 2 - 1), y = axis ? Math.round(at.y + r() * 2 - 1) : at.y + (r() < 0.5 ? -far : far);
    if (x < 0 || y < 0 || x > N || y > N) return false;
    const d = cornerDir(N, face, x, y), p = V().set(d[0], d[1], d[2]); p.multiplyScalar(L.R + h.land(p) + (big ? 34 : 24));
    if (!h.hidden(p, 100)) return false;
    const f = new Flyer(big, p, this); f.face.copy(h.pos).sub(p); f.up.copy(p).normalize(); f.face.addScaledVector(f.up, -f.face.dot(f.up)).normalize(); f.beam.copy(f.up).negate().addScaledVector(f.face, 0.6).normalize(); f.goal.copy(h.known); this.all.push(f);
    return true;
  }

  /** False once it has gone home. */
  private fly(f: Flyer, dt: number, i: number, wanted: boolean): boolean {
    const h = this.h, up = f.up.copy(f.mid).normalize(), R = this.body.def.radius, ground = h.land(up), high = f.mid.length() - R - ground, d = f.mid.distanceTo(h.pos);
    if (!wanted || h.as === 'ship') { f.lost += dt; if ((d > 90 && h.hidden(f.mid)) || d > 330 || f.lost > 25) return false; } else f.lost = 0;
    if (d > 460) return false;
    // Eyes: it has to have its light on them, or be very close, or be told where to point it.
    if ((f.look -= dt) < 0) {
      f.look = 0.22; const reach = f.big ? 150 : 95;
      a.copy(h.pos).addScaledVector(up, 1).sub(f.mid); const far = a.length(), on = a.divideScalar(far || 1).dot(f.beam) > Math.cos(WIDE + 0.07);
      f.sees = wanted && far < reach * h.c.law.keen && (on || far < 14 || h.age < 0.6) && h.clear(f.mid, b.copy(h.pos).addScaledVector(up, 1));
      if (f.sees && h.as !== 'ship') h.spot();
    }
    // Where to be: off to one side and well up, going round slowly; or along the streets toward it.
    f.angle += dt * (f.big ? 0.16 : 0.42) * (i % 2 ? -1 : 1); f.asked -= dt;
    const quarry = h.known, alt = f.big ? 26 + 5 * Math.sin(f.age * 0.3) : 15 + 3 * i, near = f.mid.distanceTo(quarry), away = !wanted, open = !away && (f.sees || (near < 70 && h.age < 3));
    const top = f.big ? 34 : 46;
    let tall = alt + Math.max(0, h.age < 3 ? h.alt * 0.9 : 0);
    if (open) {
      const [e, g] = basis(up), q = f.big ? 46 : 11 + 3 * i, t = f.big && h.speed > 6 ? Math.atan2(h.vel.dot(g), h.vel.dot(e)) + Math.PI : f.angle + i * 2.1;
      f.goal.copy(quarry).addScaledVector(h.vel, f.big ? 0.9 : 0.5).addScaledVector(e, Math.cos(t) * q).addScaledVector(g, Math.sin(t) * q); f.way = null;
      // A place inside a house is no place. Straight over the street will do.
      b.copy(f.goal).setLength(R + ground + tall); if (!h.clear(c0.copy(quarry).addScaledVector(up, 3), b, f.big ? 4 : 1.2)) f.goal.copy(quarry).addScaledVector(h.vel, 0.3).lerp(f.mid, 0.25);
      to.copy(f.goal);
    } else {
      if (f.asked < 0 || !f.way) {
        f.asked = 1.3 + 0.3 * i;
        if (away && f.goal.distanceTo(f.mid) < 40) f.goal.copy(f.mid).addScaledVector(f.face, 500);
        else if (!away) f.goal.copy(quarry).addScaledVector(h.heading, Math.min(3, h.age));
        f.way = layWay(h.streets, h.L, f.mid, f.goal); f.leg = 0;
        // Round and about, once it is where they were.
        if (!away && h.age > 3 && near < 60) { const [e, g] = basis(up); f.goal.copy(quarry).addScaledVector(e, Math.cos(f.angle * 2) * 150).addScaledVector(g, Math.sin(f.angle * 2) * 150); f.way = layWay(h.streets, h.L, f.mid, f.goal); }
      }
      if (f.way) {
        const w = f.way, P = h.pile.patch, n = Math.min(40, w.at.length), r = f.mid.length();
        for (let k = 0; k < n; k++) { const q = w.at[k]!; P.to(a.set(q[0], q[1], q[2]).multiplyScalar(r), a); pts[k * 2] = a.x; pts[k * 2 + 1] = a.z; }
        P.to(f.mid, a); follow(pts, n, w.half, w.rail, a.x, a.z, 16 + f.vel.length() * 0.5, 0.2, f.leg, lead); f.leg = lead.leg; P.out(to.set(lead.x, a.y, lead.z), to);
      } else to.copy(f.goal);
      if (f.big) tall = Math.max(tall, 30);
    }
    // What is in front, as far as it would take to stop.
    const sp = f.vel.length(); if (sp > 6) { a.copy(f.vel).divideScalar(sp); const wall = castCity(h.L, [f.mid.x, f.mid.y, f.mid.z], [a.x, a.y, a.z], 8 + sp * 0.9, f.big ? 3.4 : 0.9); if (wall) { f.vel.addScaledVector(a, -Math.min(sp, (f.big ? 26 : 50) * dt)); if (!open) tall += 6; } }
    a.copy(to).sub(f.mid); a.addScaledVector(up, -a.dot(up)); const flat = a.length(), go = Math.min(top, flat * (open ? 1.1 : 2) + (open ? h.speed * 0.9 * saturate(flat / 14) : 0)); if (flat > 0.01) a.multiplyScalar(go / flat);
    a.addScaledVector(up, clamp((tall - high) * 1.4, -13, 15));
    b.copy(a).sub(f.vel); const pull = (f.big ? 17 : 34) * dt, bl = b.length(); f.vel.addScaledVector(b, bl > pull ? pull / bl : 1);
    c0.copy(f.mid); f.mid.addScaledVector(f.vel, dt);
    // Walls are walls: they are what makes a street a place to hide.
    const rad = f.big ? 4 : 1.1; tmp.x = f.mid.x; tmp.y = f.mid.y; tmp.z = f.mid.z;
    if (h.L.collide(tmp, rad, f.mid.length() - R - 1)) { a.set(tmp.x, tmp.y, tmp.z).sub(f.mid); const l = a.length(); f.mid.set(tmp.x, tmp.y, tmp.z); if (l > 1e-5) { a.divideScalar(l); const into = f.vel.dot(a); if (into < 0) f.vel.addScaledVector(a, -into * 1.15); } f.vel.addScaledVector(up, 5 * dt); if (f.way) f.asked = Math.min(f.asked, 0.4); }
    if (f.mid.distanceToSquared(c0) > (sp * dt + 3) ** 2) f.mid.copy(c0);

    // Nose the way it goes, or at whoever it has found; leaning into it.
    a.copy(f.sees || open ? b.copy(h.known).sub(f.mid) : f.vel); a.addScaledVector(up, -a.dot(up)); if (a.lengthSq() > 1) f.face.lerp(a.normalize(), damp(f.big ? 1.6 : 4, dt)); f.face.addScaledVector(up, -f.face.dot(up)).normalize();
    c0.copy(up).addScaledVector(b.copy(f.vel).addScaledVector(up, -f.vel.dot(up)), f.big ? 0.0085 : 0.014).normalize(); this.stand(f, c0);
    // The lamp. It swings about until it finds something, and it can be outrun.
    if (f.sees) a.copy(h.pos).addScaledVector(up, 0.8).sub(f.mid);
    else { const s = Math.sin(f.age * 1.3 + f.seed * 9) * 0.8, q = Math.cos(f.age * 0.9) * 0.35 + 0.75; a.copy(f.face).applyAxisAngle(up, s).multiplyScalar(q).addScaledVector(up, -1); if (h.age < 6 && near < 80) a.normalize().multiplyScalar(0.5).add(b.copy(h.known).sub(f.mid).normalize()); }
    f.beam.lerp(a.normalize(), damp(f.sees ? 7 : 2.6, dt)).normalize();
    if (f.big) this.guns(f, dt, wanted);
    if (f.hp < f.full * 0.5 && Math.random() < dt * 14) { this.lay(f.mid); const p = this.patch.to(f.mid, a); this.fx.put(Puff.Smoke, p.x, p.y + 0.4, p.z, 0, 1.4, 0, f.big ? 1.3 : 0.5); this.live = 4; }
    return true;
  }
  private stand(f: Flyer, u: V3) { side.copy(u).cross(f.face).normalize(); m4.makeBasis(side, u, fw.copy(side).cross(u)); f.quat.setFromRotationMatrix(m4); }

  /** A light where the gun is, a thin line to where it means to shoot, and then it does. The line is slower than somebody running. */
  private guns(f: Flyer, dt: number, wanted: boolean) {
    const h = this.h, c = h.c, up = f.up, muzzle = this.muzzle(f, gun);
    f.t -= dt; f.hitT -= dt; f.flash = Math.max(0, f.flash - dt * 14);
    if (f.state === 'wait') { f.aim.copy(h.pos).addScaledVector(up, 0.8); if (f.t < 0 && f.sees && wanted && h.c.law.state !== 'arrest' && f.mid.distanceTo(h.pos) < 125) { f.state = 'aim'; f.t = 0.95; c.audio.blip(); } return; }
    a.copy(h.pos).addScaledVector(up, 0.8).sub(f.aim); const l = a.length(), step = (f.state === 'aim' ? 15 : 7.5) * dt + h.speed * 0.72 * dt; f.aim.addScaledVector(a, l > step ? step / l : 1);
    if (f.state === 'aim') { if (f.t < 0) { f.state = 'fire'; f.t = 1.25; f.shot = 0; } return; }
    if (f.t < 0) { f.state = 'wait'; f.t = h.level > 4 ? 2.1 : 3.2; return; }
    if ((f.shot -= dt) > 0) return;
    f.shot = 0.085; f.flash = 1;
    a.copy(f.aim).addScaledVector(up, (Math.random() - 0.5) * 1.1).addScaledVector(side.copy(f.face).cross(up), (Math.random() - 0.5) * 1.6).sub(muzzle).normalize();
    const wall = castCity(h.L, [muzzle.x, muzzle.y, muzzle.z], [a.x, a.y, a.z], 170), ground = (muzzle.length() - h.pos.length() + Math.max(0, h.alt)) / Math.max(0.05, -a.dot(up)), far = Math.min(wall?.far ?? 170, ground);
    b.copy(h.pos).addScaledVector(up, 0.8).sub(muzzle); const t = b.dot(a), miss = Math.sqrt(Math.max(0, b.lengthSq() - t * t)), near = saturate(1 - f.mid.distanceTo(h.cam) / 190);
    const hits = t > 0 && t < far + 1.5 && miss < (h.as === 'car' ? 1.7 : 0.62);
    f.hit.copy(muzzle).addScaledVector(a, hits ? t : far); f.hitT = 0.07; c.audio.shot('gatling', Math.max(0.2, near), false);
    this.lay(f.hit); const p = this.patch.to(f.hit, c0); this.fx.burst(hits ? Puff.Spark : Puff.Dust, 3, p.x, p.y, p.z, 0, 2, 0, 2, hits ? 1 : 0.6); this.fx.burst(Puff.Spark, 2, p.x, p.y, p.z, 0, 3, 0, 3); this.live = 3;
    if (!hits) return;
    if (h.as === 'car' && c.cars.at) c.cars.pile.wound(c.cars.at, 1.7, a); else c.hurt(2.6);
  }
  private muzzle(f: Flyer, out: V3) { return out.set(0, -1.02, 3.35).applyQuaternion(f.quat).add(f.mid); }

  /** On its way down, then lying there. False once nobody would miss it. */
  private fall(f: Flyer, dt: number): boolean {
    const h = this.h, up = f.up.copy(f.mid).normalize(), P = this.patch;
    if (f.down) { f.rest += dt; if (f.big && f.rest < 16 && Math.random() < dt * 20 && f.mid.distanceTo(h.cam) < 260) { this.lay(f.mid); const p = P.to(f.mid, a); this.fx.put(f.rest < 9 && Math.random() < 0.6 ? Puff.Fire : Puff.Smoke, p.x + Math.random() * 3 - 1.5, p.y + 0.3, p.z + Math.random() * 3 - 1.5, 0, 1.8, 0, 1.2); this.live = 4; } return !(f.rest > (f.big ? 50 : 14) && h.hidden(f.mid, 60)) && f.mid.distanceTo(h.pos) < 420; }
    f.vel.addScaledVector(up, -(f.big ? 7.5 : 9.8) * dt).multiplyScalar(Math.exp(-dt * 0.12)); c0.copy(f.mid); f.mid.addScaledVector(f.vel, dt);
    q0.setFromAxisAngle(up, f.spin * dt); f.quat.premultiply(q0); q0.setFromAxisAngle(f.tilt, dt * (f.big ? 0.32 : 3)); f.quat.premultiply(q0);
    this.lay(f.mid); const p = P.to(f.mid, a), big = f.big ? 1 : 0;
    if (Math.random() < dt * 60) this.fx.put(Math.random() < 0.5 ? Puff.Fire : Puff.Smoke, p.x, p.y, p.z, 0, 1, 0, big ? 1.5 : 0.5); this.live = 5;
    let roof = false; const v = f.vel.length(); if (v > 1) { b.copy(f.vel).divideScalar(v); const w = castCity(h.L, [c0.x, c0.y, c0.z], [b.x, b.y, b.z], v * dt + (big ? 3 : 0.5)); if (w) { if (big) { h.pile.onWall(f.mid.clone().addScaledVector(b, 2.5), b.clone(), v * 3); this.fx.burst(Puff.Dust, 14, p.x, p.y, p.z, 0, 1, 0, 6, 1.6); h.c.audio.crash(1, saturate(1 - f.mid.distanceTo(h.cam) / 200)); } roof = b.dot(up) < -0.55; b.addScaledVector(up, -b.dot(up)).normalize(); f.vel.addScaledVector(b, -Math.max(0, f.vel.dot(b)) * 1.3); f.mid.copy(c0); } }
    const floor = this.body.def.radius + h.land(up) + (big ? 0.95 : 0.12);
    if (f.mid.length() > floor && !roof) return true;
    if (!roof) f.mid.setLength(floor); f.down = true; const near = saturate(1.1 - f.mid.distanceTo(h.cam) / 260), q = P.to(f.mid, a);
    h.c.audio.boom(big ? 46 : 9, near); this.fx.burst(Puff.Fire, big ? 34 : 6, q.x, q.y + 0.5, q.z, 0, 6, 0, big ? 17 : 3, big ? 1.35 : 0.7); this.fx.burst(Puff.Smoke, big ? 22 : 4, q.x, q.y + 1, q.z, 0, 4, 0, big ? 6 : 2, big ? 2 : 0.7, 1.4); this.fx.burst(Puff.Spark, big ? 50 : 14, q.x, q.y + 0.3, q.z, 0, 8, 0, big ? 16 : 6); this.fx.burst(Puff.Glass, big ? 26 : 5, q.x, q.y + 0.4, q.z, 0, 5, 0, 8);
    // Flat on the ground, more or less, whichever way up.
    a.copy(up).addScaledVector(f.tilt, 0.2).normalize(); f.face.set(0, 0, 1).applyQuaternion(f.quat); f.face.addScaledVector(up, -f.face.dot(up)).normalize(); this.stand(f, a);
    if (big) { h.c.shake(near); if (h.as !== 'ship') { const L = h.pile; L.shock(f.mid, 12, 11); const k = L.patch.to(f.mid, a), e = L.patch.dir(f.face, b), o = (f.body = new Body(1.3, 0.9, 3.5, 4200)); o.place(k.x, k.y, k.z); o.face(e.x, e.z); o.ref = 'hulk'; o.awake = false; L.sim.add(o); } }
    return true;
  }

  draw(clock: number, night: boolean) {
    const h = this.h, X = h.fx, F = h.fleet;
    for (const f of this.all) {
      const far = f.mid.distanceTo(h.cam);
      BURNT.burnt = f.dead ? 0.95 : 0; BURNT.front = f.dead && f.big ? 0.7 : 0;
      F.put(f.big ? 'ship' : 'drone', f.mid, f.quat, f.seed, f.dead ? 0 : 2, BURNT);
      if (f.dead || far > 700) continue;
      const beat = PoliceFleet.beat(clock, f.seed), s = f.big ? 2.45 : 0.2;
      if (beat) { const col = F.flash[beat - 1]!; X.halo(a.set(beat === 1 ? -s : s, f.big ? -0.14 : 0.16, f.big ? 1.12 : -0.16).applyQuaternion(f.quat).add(f.mid), f.big ? 1.5 : 0.8, col, 1); if (far < 170) X.wash(f.mid, f.big ? 26 : 15, col, night ? 2.8 : 1); }
      const lamp = f.big ? a.set(0, -0.72, 2.9).applyQuaternion(f.quat).add(f.mid) : a.copy(f.mid).addScaledVector(f.up, -0.25), col = f.sees ? SEEN : PALE;
      X.search(lamp, f.beam, f.big ? 170 : 105, f.big ? 60 : 32, WIDE, col, night ? 2.2 : 1.1, night ? 0.017 : 0.01); X.halo(lamp, f.big ? 1.6 : 0.8, col, night ? 1 : 0.6);
      if (!f.big || f.state === 'wait') continue;
      const mz = this.muzzle(f, gun), k = f.state === 'aim' ? 1 - f.t / 0.95 : 1;
      X.halo(mz, 0.5 + 1.6 * k, HOT, 1.2 * k + f.flash * 2);
      if (f.state === 'aim') X.bolt(mz, f.aim, 0.03, HOT, 1.5 * k + 0.2, 0); else if (f.hitT > 0) { X.bolt(mz, f.hit, 0.07, HOT, 9); X.wash(mz, 12, HOT, 4); X.halo(f.hit, 0.8, HOT, 1.5); }
    }
  }
}
const BURNT = { front: 0, rear: 0, left: 0, right: 0, burnt: 0 };
const a = V(), b = V(), c0 = V(), to = V(), side = V(), fw = V(), gun = V(), e0 = V(), e1 = V(), q0 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), at = { x: 0, y: 0 }, tmp = { x: 0, y: 0, z: 0 }, pts = new Float64Array(80);
const pair: [V3, V3] = [e0, e1];
const basis = (u: V3) => { e0.set(Math.abs(u.y) < 0.9 ? 0 : 1, Math.abs(u.y) < 0.9 ? 1 : 0, 0).cross(u).normalize(); e1.copy(u).cross(e0); return pair; };
