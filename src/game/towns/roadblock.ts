import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { PoliceFleet } from '../../render/police';
import { faceOf } from '../../universe/citymap';
import { overhead } from '../../universe/transit';
import { roadHalf } from '../../universe/citylayout';
import { Body } from '../crash';
import { Cruisers } from './pursuit-cars';
import type { Cop, Hunt } from './pursuit-drive';
import { cornerDir } from './pursuit-path';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** What stands where, by how wide half the street is: metres right of the middle, metres nearer whoever is coming, and which way a car's nose points. There is always a gap, and there is always something in it. */
const PLAN: Record<7 | 13 | 19, { cars: readonly (readonly [number, number, number])[]; bars: readonly (readonly [number, number])[]; spikes: number }> = {
  7: { cars: [[-1.8, 0, 1], [1.9, -13, -1]], bars: [[3.4, -7]], spikes: 2.6 },
  13: { cars: [[-7.6, 0, 1], [7.7, 0, -1], [-1.9, -3.8, 1]], bars: [[-5.4, 5], [8.6, 5]], spikes: 3.2 },
  19: { cars: [[-13.4, 0, 1], [13.5, 0, -1], [-7.7, -3.4, 1]], bars: [[-3.6, 0], [-1.1, 1], [1.5, 0], [10, 5]], spikes: 6.2 },
};
const at = { x: 0, y: 0 };

/** From level 3 they get in front as well. Cars across the road, trestles, and a strip of spikes where the gap is; it is seen from a long way off, and there is time to turn round. */
export class Roadblock {
  readonly cops: Cop[] = [];
  private bars: Body[] = [];
  private spikes: { pos: V3; q: THREE.Quaternion; right: V3; fwd: V3; was: number; hit: boolean } | null = null;
  private mid = V(); private fwd = V();
  private wait = 9; private t = 0; private out = false;
  constructor(private h: Hunt) {}
  get up() { return !!this.spikes; }

  clear() { const P = this.h.pile; for (const k of this.cops.splice(0)) if (k.car.is === 'law' || k.car.is === 'left') P.drop(k.car); for (const b of this.bars.splice(0)) P.sim.remove(b); this.spikes = null; }

  update(squad: Cop[], most: number, put: (pos: V3, fwd: V3) => Cop) {
    const h = this.h, { dt } = h, P = h.pile;
    if (dt <= 0) return;
    if (!this.spikes) {
      if (!h.on || h.level < 3 || h.as !== 'car' || h.age > 3) { this.wait = Math.max(this.wait, 5); return; }
      if ((this.wait -= dt) > 0 || h.speed < 12 || h.alt > 5) return;
      this.wait = this.lay(put) ? 26 : 0.35;
      return;
    }
    this.t += dt;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const k = this.cops[i]!;
      if (!P.cars.includes(k.car)) { this.cops.splice(i, 1); continue; }
      if (k.car.is !== 'law') { this.cops.splice(i, 1); continue; }
      if (k.car.hp <= 0 || !k.car.body.upright) { k.car.is = 'loose'; k.car.body.upright = false; this.cops.splice(i, 1); continue; }
      k.set('block'); k.siren = false; k.drive(h, true);
      // Knocked out of its place it stays wherever it was knocked to.
    }
    const d = this.mid.distanceTo(h.pos), past = v0.copy(h.pos).sub(this.mid).dot(this.fwd);
    if (!this.out && d < 90 && this.cops.length) { this.out = true; const k = this.cops[0]!; k.open = true; k.crew -= Cruisers.onOfficers(V().copy(this.mid).addScaledVector(this.fwd, 5), this.fwd.clone().negate(), k.crew); }
    this.bite();
    // Past it, or gone some other way: those that can still drive come after them, as far as there is room for more.
    if (past > 14 && this.t > 1 && this.cops.length && h.on) {
      // Whoever is still at the wheel goes first; the others have to get back in, and see to that as any car does.
      const k = this.cops.find((q) => q.crew > 0) ?? this.cops[0]!, n = squad.filter((q) => q.doing === 'hunt' || q.doing === 'halt').length;
      if (n < most && k.car.body.upright) { this.cops.splice(this.cops.indexOf(k), 1); k.open = k.crew <= 0; k.set(k.crew > 0 ? 'hunt' : 'halt'); squad.push(k); }
    }
    if ((d > 170 && (past > 25 || this.t > 17) && h.hidden(this.mid, 120)) || d > 520 || (!h.on && h.hidden(this.mid))) { this.clear(); this.wait = 22; }
  }

  /** Works out where they are bound for and gets there first. */
  private lay(put: (pos: V3, fwd: V3) => Cop): boolean {
    const h = this.h, { L } = h, N = L.N, face = faceOf(N, h.pos.x, h.pos.y, h.pos.z, at), x = at.x, y = at.y, m = (L.R * Math.PI) / 2 / N;
    v0.copy(h.pos).addScaledVector(h.vel, 1); if (faceOf(N, v0.x, v0.y, v0.z, at) !== face) return false;
    const gx = at.x - x, gy = at.y - y, axis = Math.abs(gx) > Math.abs(gy) ? 1 : 0, go = Math.sign(axis ? gx : gy), u = axis ? x : y, v = axis ? y : x, line = Math.round(v), half = roadHalf(line) as 7 | 13 | 19;
    if (Math.abs(v - line) * m > half || Math.min(Math.abs(gx), Math.abs(gy)) > 0.35 * Math.max(Math.abs(gx), Math.abs(gy))) return false;
    // Halfway along a block, far enough off that a person has time to think.
    let a = Math.floor(u + (go * 235) / m) + 0.5; if ((a - u) * go * m < 190) a += go;
    const far = (a - u) * go * m;
    if (far > 400 || a < 1 || a > N - 1 || !h.streets.road(face, axis, line, Math.floor(a))) return false;
    const g = (d: number) => { const q = cornerDir(N, face, axis ? a + d : line, axis ? line : a + d); return V().set(q[0], q[1], q[2]).multiplyScalar(L.R); };
    const p = g(0), n = p.clone().normalize(), f = g(go * 0.05).sub(p); f.addScaledVector(n, -f.dot(n)).normalize();
    p.setLength(L.R + h.city.body.heightAt(n) + 0.1);
    if (far < 330 && !h.hidden(p, 150)) return false;
    const r = V().copy(f).cross(n).normalize(), plan = PLAN[half], P = h.pile, to = (x: number, z: number) => { const q = p.clone().addScaledVector(r, x).addScaledVector(f, -z); return q.setLength(L.R + h.city.body.heightAt(q.clone().normalize()) + 0.1); }, flip = overhead(L, face, axis, line, Math.floor(a)) ? 0.6 : 0;
    this.mid.copy(p); this.fwd.copy(f); this.t = 0; this.out = false;
    for (const [x, z, s] of plan.cars) { const k = put(to(x - (x < 0 && x > -3 ? flip : 0), z), V().copy(r).multiplyScalar(s).addScaledVector(f, -0.22)); k.doing = 'block'; k.siren = false; this.cops.push(k); }
    for (const [x, z] of plan.bars) {
      const b = new Body(1.1, 0.5, 0.36, 46), q = P.patch.to(to(x, z), v0), e = P.patch.dir(f, v1); b.place(q.x, q.y + 0.42, q.z); b.face(e.x, e.z); b.bounce = 0.2; b.grip = 0.5; b.awake = false; b.ref = 'barrier'; P.sim.add(b); this.bars.push(b);
    }
    const s = to(plan.spikes, 9), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().copy(n).cross(f), n, f));
    this.spikes = { pos: s, q, right: r, fwd: f, was: 1e9, hit: false };
    return true;
  }
  /** Whether the player has just driven over the spikes, however fast. */
  private bite() {
    const s = this.spikes!, h = this.h, car = h.c.cars.at;
    if (!car || h.as !== 'car') { s.was = 1e9; return; }
    v0.copy(car.pos).sub(s.pos); const z = v0.dot(s.fwd), x = v0.dot(s.right), was = s.was;
    s.was = z;
    if (h.alt > 1.1 || Math.abs(x) > 3.7 || !(Math.abs(z) < 2.6 || (was < 90 && was * z < 0)) || (car.flat ?? 0) > 0.5) return;
    car.flat = 1; h.pile.wound(car, 4, s.fwd); h.c.audio.crash(0.35, 1); h.c.shake(0.4);
    h.c.say('Your car hit a spike strip', 'It is slow, it slides and it cannot climb. Take another car.', true);
  }

  draw(clock: number, night: boolean) {
    const s = this.spikes, h = this.h, P = h.pile;
    if (!s) return;
    h.fleet.put('spikes', s.pos, s.q, 0.3, 2);
    // Nobody is meant to miss it by not seeing it.
    if (clock * 1.7 % 1 < 0.5) for (const x of [-3, 3]) h.fx.halo(v0.copy(s.pos).addScaledVector(s.right, x).addScaledVector(v1.copy(s.pos).normalize(), 0.16), 0.75, WARN, night ? 1.2 : 0.9);
    for (const b of this.bars) {
      q0.set(b.qx, b.qy, b.qz, b.qw).premultiply(P.patch.inv);
      P.patch.out(v0.set(b.x - b.m[1]! * 0.5, b.y - b.m[4]! * 0.5, b.z - b.m[7]! * 0.5), v0);
      const seed = (b.id * 0.37) % 1, beat = PoliceFleet.beat(clock, seed); h.fleet.put('barrier', v0, q0, seed, 2);
      if (beat && h.cam.distanceTo(v0) < 500) h.fx.halo(v1.set(beat === 1 ? -0.92 : 0.92, 1.02, 0).applyQuaternion(q0).add(v0), 0.8, h.fleet.flash[beat - 1]!, night ? 1.1 : 0.8);
    }
  }
}
const v0 = V(), v1 = V(), q0 = new THREE.Quaternion(), WARN: Rgb = [1, 0.35, 0.04];
