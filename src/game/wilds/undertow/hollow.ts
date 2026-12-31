import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { HOLLOW, type HollowView } from '../../../render/wilds/undertow-hollow';
import type { Mouth } from '../../../render/wilds/undertow-mouth';
import type { Model, Things } from '../../../render/wilds/undertow-things';
import type { StarRef } from '../../../universe/types';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';
import { spinOf } from './ride';
import type { RiverSound } from './sound';
import type { Voice } from './story';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
/** How big the dam is; how far out the doors stand and how wide they are; how near one has to be to go through; and what a pin takes. */
export const DAM = 1050, DOOR = HOLLOW * 0.86, WIDE = 640, PIN = 340;
export interface Door { star: StarRef; ly: number; glow: Rgb; m: Mouth; at: THREE.Vector3; dir: THREE.Vector3; lit: number; want: boolean; home: boolean }
interface Chunk { id: Model; dir: THREE.Vector3; r: number; size: number; seed: number; q: THREE.Quaternion | null; v: number; side: THREE.Vector3; front: number }
type State = 'shut' | 'strain' | 'crack' | 'bang' | 'open';

/** Where the arms meet: the dam in the middle of it, the one who built it, and the doors. */
export class Meeting {
  readonly at = V(); /** Into it, and up, as one came in. */ private T = V(); private U = V(); private R = V(); doors: Door[] = []; state: State = 'shut'; t = 0; private stateT = 0; private bang = 0; private flow = 0.15;
  readonly pins: (Foe & { dir: THREE.Vector3; hot: number })[] = []; readonly dob: Foe & { quat: THREE.Quaternion; mood: number; grab: number; cool: number; job: number; reach: number; ang: number }; private list: Foe[] = []; private none: Foe[] = [];
  private chunks: Chunk[] = []; readonly house = V(); private houseQ = Q(); private tea = false; private view0 = V(); private saw = 0; skip = false; private lamp = 0;
  constructor(private view: HollowView, private things: Things, private sound: RiverSound, private voice: Voice) {
    const foe = (id: string, name: string, kind: string, radius: number, hull: number): Foe => ({ id, name, kind, pos: V(), vel: V(), radius, side: -1, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true });
    for (let i = 0; i < 4; i++) this.pins.push({ ...foe(`wild:undertow-pin${i}`, 'Hot pin', 'Holds the dam up', 95, PIN), dir: V(), hot: 0 });
    this.dob = { ...foe('wild:undertow-dobbin', 'Dobbin', 'Dredger. Shoo him off', 92, 1000), quat: Q(), mood: 0, grab: 0, cool: 6, job: -1, reach: 0, ang: 0 };
    const g = new Rng(0xda33), N = 150; for (let i = 0; i < N; i++) { const z = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - z * z), an = i * 2.39996, dir = V().set(Math.cos(an) * r, z, Math.sin(an) * r), id = g.weighted([['rock', 6], ['crate', 2], ['beam', 3]] as const), side = V().set(g.range(-1, 1), g.range(-1, 1), g.range(-1, 1)).cross(dir).normalize(); this.chunks.push({ id, dir, r: g.range(0.80, 0.95) * (id === 'rock' ? 0.95 : 1), size: id === 'rock' ? g.range(130, 270) : g.range(110, 230), seed: g.seed(), q: null, v: g.range(0.6, 1.5), side, front: 0 }); }
    // Things people would know, stuck in it at all angles.
    for (const [id, x, y, z, size] of [['street', 0.55, 0.5, 0.75, 1.5], ['lighthouse', -0.7, 0.45, 0.62, 1.7], ['clock', 0.1, -0.62, 0.85, 1.5], ['carriage', -0.45, -0.25, 0.95, 1.6], ['hulk', 0.95, -0.1, 0.25, 0], ['orchard', -0.2, 0.93, 0.3, 1.5], ['carriage', 0.6, 0.2, -0.85, 1.6], ['hulk', -0.8, -0.3, -0.5, 0]] as [Model, number, number, number, number][]) { const dir = V().set(x, y, z).normalize(), q = Q().setFromUnitVectors(V().set(0, 1, 0), dir).multiply(Q().setFromEuler(new THREE.Euler(g.range(-0.5, 0.5), g.range(0, TAU), g.range(-0.5, 0.5)))); this.chunks.push({ id, dir, r: 0.98, size, seed: g.seed(), q, v: g.range(0.5, 0.8), side: V().set(-z, 0, x).normalize(), front: 0 }); }
  }
  /** The ship has come out of an arm at `p`, going `T`. */
  enter(p: THREE.Vector3, T: THREE.Vector3, up: THREE.Vector3, mouthR: number, doors: Door[], open: boolean, wheels: number) {
    this.T.copy(T).normalize(); this.U.copy(up).addScaledVector(this.T, -up.dot(this.T)).normalize(); this.R.copy(this.T).cross(this.U); this.at.copy(p).addScaledVector(this.T, Math.sqrt(HOLLOW * HOLLOW - mouthR * mouthR)); this.view.pos.copy(this.at); this.view.hole(d1.copy(this.T).negate(), mouthR); this.doors = doors; this.t = this.stateT = 0; this.bang = 0; this.tea = false; this.skip = false;
    const dirs = [[0.60, 0.78, 0.18], [0.42, -0.86, 0.26], [0.30, 0.12, -0.94], [0.12, 0.35, 0.93], [-0.05, 0.95, -0.30], [-1, 0, 0]] as const; doors.forEach((d, i) => { const q = dirs[d.home ? 5 : Math.min(i, 4)]!; this.axis(q[0], q[1], q[2], d.dir); d.at.copy(this.at).addScaledVector(d.dir, d.home ? HOLLOW * 0.95 : DOOR); d.m.pos.copy(d.at); d.lit = 0; d.want = open || i === 0; d.m.radius = d.home ? 1 : WIDE; });
    this.pins.forEach((q, i) => { const an = i * (TAU / 4) + 0.6; this.axis(-0.62, Math.cos(an) * 0.78, Math.sin(an) * 0.78, q.dir); q.pos.copy(this.at).addScaledVector(q.dir, DAM + 70); q.hull = PIN; q.vel.set(0, 0, 0); q.hot = 0; });
    for (const k of this.chunks) k.front = this.axis(-k.dir.z, k.dir.x, k.dir.y, d1).dot(this.T) * -1;
    this.go(open ? 'open' : wheels >= 2 ? 'strain' : 'shut'); this.flow = open ? 1 : 0.15; this.dob.pos.copy(this.at).addScaledVector(this.axis(-0.2, 0.9, 0.4, d1), 1900); this.dob.quat.setFromRotationMatrix(m4.lookAt(this.dob.pos, p, this.U)); this.dob.mood = 0; this.dob.grab = 0; this.dob.cool = 8; this.dob.job = -1; this.dob.ang = 0;
  }
  private go(s: State) { this.state = s; this.stateT = 0; }
  private axis(t: number, r: number, u: number, o: THREE.Vector3) { return o.set(0, 0, 0).addScaledVector(this.T, t).addScaledVector(this.R, r).addScaledVector(this.U, u).normalize(); }
  get above() { return d5.copy(this.U).addScaledVector(this.R, 0.45); }
  get busy() { return this.state === 'bang'; }
  get left() { return this.pins.reduce((n, p) => n + (p.hull > 0 ? 1 : 0), 0); }

  gap(p: THREE.Vector3) { const l = p.distanceTo(this.at); let g = HOLLOW + 260 - l; if (this.state === 'shut' || this.state === 'strain') g = Math.min(g, l - DAM); if (this.state !== 'bang') g = Math.min(g, p.distanceTo(this.dob.pos) - 78); if (this.state === 'open') g = Math.min(g, p.distanceTo(this.house) - 48); return g; }
  limit(p: THREE.Vector3) { const l = p.distanceTo(this.at), solid = this.state === 'shut' || this.state === 'strain' ? l - DAM : 1e4; return clamp(260 + solid * 0.5, 260, 820); }
  wall(from: THREE.Vector3, dir: THREE.Vector3, range: number) { let w = Infinity; const hit = (c: THREE.Vector3, r: number) => { const x = c.x - from.x, y = c.y - from.y, z = c.z - from.z, t = x * dir.x + y * dir.y + z * dir.z, h = r * r - (x * x + y * y + z * z - t * t); if (h > 0) { const d = t - Math.sqrt(h); if (d > 0 && d < range) w = Math.min(w, d); } }; if (this.state === 'shut' || this.state === 'strain') hit(this.at, DAM - 90); return w; }
  /** Round and round, gently, and in towards the lit doors when near them. */
  push(p: THREE.Vector3, out: THREE.Vector3) { d1.copy(p).sub(this.at); const l = d1.length() || 1; out.copy(this.U).cross(d1).multiplyScalar((this.state === 'open' ? 9 : 5) / l); for (const d of this.doors) if (d.lit > 0.5) { const r = p.distanceTo(d.at); if (r < WIDE * 3) out.addScaledVector(d2.copy(d.at).sub(p).normalize(), 60 * (1 - r / (WIDE * 3))); } return out; }
  foes(): readonly Foe[] { return this.state === 'strain' ? this.list : this.none; }
  struck(id: string, damage: number, c: WildCtx) {
    if (id === this.dob.id) { if (this.dob.mood <= 0) { this.dob.hull -= damage; if (this.dob.hull < 860) this.sulk(); } return; }
    const i = this.pins.findIndex((p) => p.id === id), p = this.pins[i]; if (!p || p.hull <= 0) return; p.hull -= damage; p.hot = 1; if (p.hull > 0) return;
    const n = 3 - this.left; c.ord.blast(p.pos, still, 190); c.shake(0.5); this.sound.pop(); if (this.left) { this.voice.one('pin', 0, true); } else { this.go('crack'); this.voice.all('open', true); this.sound.roar(); c.shake(0.7); } void n;
  }
  private sulk() { const D = this.dob; D.mood = 11; D.hull = 1000; D.grab = 0; D.job = -1; this.sound.toot(true); this.voice.one('sulk', 14); }

  /** Which door the ship has gone in at, if it has. */
  through(p: THREE.Vector3) { if (this.busy) return null; for (const d of this.doors) if (d.lit > 0.6 && p.distanceTo(d.at) < d.m.radius * 0.92) return d; return null; }
  update(dt: number, c: WildCtx, ship: THREE.Vector3) {
    this.t += dt; this.stateT += dt; const inward = ship.distanceTo(this.doors.find((d) => d.home)!.at);
    for (const [i, d] of this.doors.entries()) { if (d.home) d.want = d.want || inward > 2700 || this.state === 'crack'; const was = d.lit; d.lit = clamp(d.lit + (d.want ? dt / 1.4 : -dt), 0, 1); if (was < 0.02 && d.lit >= 0.02 && this.t > 0.5 && !d.home) this.sound.door(i); d.m.open = d.home ? 1 : d.lit; if (d.home) { d.m.radius = Math.max(1, 1600 * smoothstep(0, 1, d.lit) * (1 - 0.6 * smoothstep(3000, 4200, inward))); this.view.hole(d1.copy(this.T).negate(), d.lit > 0.7 || this.busy ? 0 : 1500); d.m.group.visible = !this.busy; } d.m.update(this.t); this.view.door(Math.min(i, 5), d.dir, d.home ? d.lit * 0.5 : 0.12 + 0.88 * d.lit, d.glow); }
    this.list.length = 0; if (this.state === 'strain') { for (const p of this.pins) if (p.hull > 0) this.list.push(p); if (this.dob.mood <= 0 && this.left < 4) this.list.push(this.dob); }
    for (const p of this.pins) p.hot *= Math.exp(-dt * 3);
    if (this.state === 'crack' && ship.distanceTo(this.at) < DAM * 1.02) this.blow(c, ship);
    if (this.state === 'bang') { this.bang = clamp(this.stateT / 5, 0, 1); this.doors.forEach((d, i) => { if (!d.home && this.stateT > 1.8 + i * 0.55) d.want = true; }); if (this.stateT > 5.4 || (this.skip && this.stateT > 0.8)) { for (const d of this.doors) d.want = d.want || !d.home; this.go('open'); c.done('open'); c.finish(); this.voice.all('after'); } }
    const F = this.state === 'open' || this.state === 'bang' ? 1 : this.state === 'crack' ? 0.6 : this.state === 'strain' ? 0.35 : 0.15; this.flow += (F - this.flow) * damp(1.2, dt);
    this.keeper(dt, c, ship);
    // The house, going gently round what used to be the dam.
    this.lamp += dt; const an = this.lamp * 0.035 + 0.5; this.axis(-0.86 * Math.cos(an) - 0.1, Math.sin(an) * 0.9, 0.12, d1); this.house.copy(this.at).addScaledVector(d1, 1500); this.houseQ.setFromRotationMatrix(m4.lookAt(d2.copy(this.house), this.at, this.U)).multiply(q1.setFromEuler(e.set(0.05 * Math.sin(this.lamp * 0.5), 0.9, 0.06 * Math.sin(this.lamp * 0.37))));
    if (this.state === 'open' && this.stateT > 3 && !this.tea && ship.distanceTo(this.house) < 520) { this.tea = true; this.voice.one('tea', 0, true); c.pay(180, 'Tea with Tamsin'); this.sound.toot(); }
  }
  private blow(c: WildCtx, ship: THREE.Vector3) { this.go('bang'); this.skip = false; this.view0.copy(ship); this.sound.roar(); this.voice.all('bang', true); c.shake(1.2); for (let i = 0; i < 9; i++) c.ord.blast(d1.copy(this.at).addScaledVector(this.chunks[i * 15 + 4]!.dir, DAM * 0.7), still, 150); }
  /** Dobbin. He mends, he tidies, he sulks. He would never hurt anybody. */
  private keeper(dt: number, c: WildCtx, ship: THREE.Vector3) {
    const D = this.dob, was = d3.copy(D.pos); D.mood = Math.max(0, D.mood - dt); D.cool -= dt; D.ang += dt; let goal = d1, look: THREE.Vector3 = this.at, speed = 260;
    if (this.state === 'open' || this.state === 'bang') { goal.copy(this.house).addScaledVector(d2.copy(this.house).sub(this.at).normalize(), 175); look = this.house; speed = this.state === 'bang' ? 900 : 400; }
    else if (D.mood > 0) { this.axis(0.3, 0.2, 0.95, goal).multiplyScalar(3300).add(this.at); look = d5.copy(goal).addScaledVector(this.U, 900); speed = 620; }
    else {
      /* He leaves the first one be: nobody should have to learn two things at once. */ if (this.state === 'strain' && this.left < 4) { let worst = -1; this.pins.forEach((p, i) => { if (p.hull > 0 && p.hull < PIN * 0.97 && (worst < 0 || p.hull < this.pins[worst]!.hull)) worst = i; }); D.job = worst; }
      const p = D.job >= 0 && this.state === 'strain' ? this.pins[D.job]! : null;
      if (p) { goal.copy(p.dir).multiplyScalar(DAM + 420).add(this.at); look = p.pos; speed = 480; if (D.pos.distanceTo(goal) < 130) { p.hull = Math.min(PIN, p.hull + 34 * dt); D.reach += (1 - D.reach) * damp(3, dt); this.voice.one('mend', 22); if (Math.random() < dt * 3) { c.ord.hullHit(p.pos, still, 3); if (Math.random() < 0.3) this.sound.clank(); } } else D.reach *= Math.exp(-dt * 3); }
      else { const an = D.ang * 0.11; this.axis(Math.cos(an) * 0.8, Math.sin(an) * 0.85, 0.5, goal).multiplyScalar(DAM + 780).add(this.at); D.reach *= Math.exp(-dt * 2); }
    }
    const to = d2.copy(goal).sub(D.pos), l = to.length(); D.pos.addScaledVector(to, Math.min(1, (Math.min(speed, l * 1.2) * dt) / Math.max(l, 1e-3))); D.vel.copy(D.pos).sub(was).divideScalar(Math.max(dt, 1e-3)); if (D.pos.distanceToSquared(look) > 1) { m4.lookAt(D.pos, look, this.U); D.quat.slerp(q1.setFromRotationMatrix(m4), damp(1.6, dt)); }
    if (this.state === 'strain' && D.mood <= 0 && D.grab <= 0 && D.cool <= 0 && c.flying && ship.distanceTo(D.pos) < 330) { D.grab = 3; D.cool = 26; this.sound.toot(); this.sound.clank(); this.voice.one('tidy', 5, true); }
  }
  /** Dobbin has the ship: where to, this frame. False when he has not. */
  hauled(dt: number, pos: THREE.Vector3, vel: THREE.Vector3) { const D = this.dob; if (D.grab <= 0) return false; D.grab -= dt; const k = 1 - D.grab / 3; this.axis(-1, 0.25, 0.3, d1).multiplyScalar(3300).add(this.at); d2.copy(d1).sub(pos); vel.copy(d2).multiplyScalar(1.1 * smoothstep(0, 0.3, k) + 0.1); vel.clampLength(0, 1500); pos.addScaledVector(vel, dt); if (D.grab <= 0) vel.multiplyScalar(0.15); return true; }
  /** Where the eye goes while the dam does: round behind the ship and well back. */
  watch(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number) {
    if (this.state !== 'bang') { this.saw = Math.max(0, this.saw - dt / 0.8); if (this.saw <= 0) return null; } else this.saw = Math.min(1, this.saw + dt / 0.35);
    const k = smoothstep(0, 1, this.saw), an = -0.35 + this.stateT * 0.05; this.axis(-0.86 * Math.cos(an), 0.8 * Math.sin(an), 0.34, d1).multiplyScalar(3700 + this.stateT * 60).add(this.at); q1.setFromRotationMatrix(m4.lookAt(d1, this.at, this.U)); if (this.state === 'bang') { pos.copy(d1); quat.copy(q1); } else { quat.slerp(q1, k * 0.4); } return 64;
  }
  draw(time: number, ship: THREE.Vector3) {
    const T = this.things, S = this.state, B = this.bang, b = S === 'bang' ? this.stateT : 0; this.view.update(time, this.flow, S === 'open' ? 1 : S === 'bang' ? smoothstep(0, 1.5, b) : S === 'crack' ? 0.75 + 0.2 * Math.sin(time * 7) : 0, B);
    if (S !== 'open') {
      const shiver = S === 'strain' ? 3 : S === 'crack' ? 9 : 0, fly = 1 - Math.exp(-b * 0.75);
      for (const [i, k] of this.chunks.entries()) {
        // Where the pins were it has come open, on the side one comes in by.
        if ((S === 'crack' || S === 'bang') && k.front > 0.80 && !b) continue;
        const r = k.r * DAM + fly * k.v * 3300 + shiver * Math.sin(time * 31 + i * 1.7), D = this.axis(-k.dir.z, k.dir.x, k.dir.y, d1); d2.copy(D).multiplyScalar(r).addScaledVector(d4.copy(k.side).multiplyScalar(fly * 1500), 1).add(this.at); const small = 1 - smoothstep(2.6, 5.2, b); if (small <= 0) continue;
        const flat = this.frameQ(); if (k.q) q1.copy(flat).multiply(k.q); else spinOf(k.seed, b * 1.6, 1, q1).premultiply(flat); if (k.q && b) q1.multiply(q2.setFromAxisAngle(k.side, b * 0.7)); T.put(k.id, d2, q1, (k.size || 320 / T.radius('hulk')) * small);
      }
      if (S !== 'bang' && S !== 'crack') T.put('rock', this.at, this.frameQ(), 860);
      if (S !== 'bang') for (const p of this.pins) if (p.hull > 0) { q1.setFromUnitVectors(up, p.dir); d1.copy(this.at).addScaledVector(p.dir, DAM - 20 + (S === 'strain' ? 4 * Math.sin(time * 40) * p.hot : 0)); T.put('pin', d1, q1, 1.25); }
    }
    if (S === 'open' || (S === 'bang' && b > 2.2)) T.put('house', this.house, this.houseQ, 1.5);
    // Dobbin, and his arms.
    const D = this.dob; T.put('dobbin', D.pos, D.quat, 1); const hold = S === 'open' || S === 'bang', out = hold ? 1 : D.grab > 0 ? 1 : D.reach; for (const s of [-1, 1]) {
      d1.set(s * 48, 14, -52).applyQuaternion(D.quat).add(D.pos); const tip = d2.set(s * (52 - 22 * out), -8 + 10 * out + 6 * Math.sin(D.ang * 0.9 + s), -110 - 70 * out).applyQuaternion(D.quat).add(D.pos); if (D.grab > 0 && s > 0) tip.copy(ship).addScaledVector(d4.copy(D.pos).sub(ship).normalize(), 30);
      const el = d3.copy(d1).add(tip).multiplyScalar(0.5).addScaledVector(d4.set(s * 0.6, 0.8, 0).applyQuaternion(D.quat), 26 + d1.distanceTo(tip) * 0.12); this.bone(d1, el); this.bone(el, tip); q2.setFromRotationMatrix(m4.lookAt(el, tip, this.U)); T.put('grab', tip, q2, 0.62);
    }
    for (const s of [-1, 1]) { d1.set(s * 17, 12, -101).applyQuaternion(D.quat).add(D.pos); T.beam(d1, D.quat, 620, 95); }
  }
  private bone(a: THREE.Vector3, b: THREE.Vector3) { const l = a.distanceTo(b); q2.setFromRotationMatrix(m4.lookAt(a, b, this.U)); this.things.put('arm', a, q2, sz.set(Math.min(l, 120), Math.min(l, 120), l)); }
  private frame0 = Q(); private frameT = V();
  private frameQ() { if (this.frameT.distanceToSquared(this.T) > 1e-9) { this.frameT.copy(this.T); this.frame0.setFromRotationMatrix(m4.makeBasis(this.R, this.U, d4.copy(this.T).negate())); } return this.frame0; }
}
const d1 = V(), d2 = V(), d3 = V(), d4 = V(), d5 = V(), sz = V(), still = V(), up = V().set(0, 1, 0), q1 = Q(), q2 = Q(), m4 = new THREE.Matrix4(), e = new THREE.Euler();
