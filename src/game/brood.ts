import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { PLAN, partSize, type BeastKind, type BroodView, type Coat } from '../render/brood-body';
import { Tracers } from '../render/tracers';
import { route } from '../universe/cave';
import { Rig, type Lair } from './brood-rig';
import type { Comrade, Guard } from './firefight';
import type { Blow, Quarry, Target } from './munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), a = V(), b = V(), c = V(), d = V(), n0 = V(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4();
const GRAVITY = 9.2, ACID: Coat = { tint: [1, 1, 1], glow: [0.5, 1, 0.08], bright: 1, state: [0, 0, 0, 1] };

/** Somebody worth biting. The first of them is always the player. */
export interface Foe { pos: V3; vel: V3; ally: Comrade | null }
/** What the rest of the game does for them. Everything is in the lair's own metres. */
export interface Host {
  foes(): readonly Foe[];
  /** Whether the player has a lamp on. */ lamp(): boolean;
  hurt(who: Foe, damage: number, from: V3, throwBy: V3 | null): void;
  /** The player's shot told, or did not. */ told(killed: boolean, soft: boolean, hard: boolean): void;
  voice(what: 'chitter' | 'hiss' | 'roar' | 'spit' | 'creak' | 'shriek' | 'die' | 'skitter', at: V3, size: number): void;
  boom(at: V3, size: number): void; shake(at: V3, k: number): void; crunch(at: V3, k: number): void;
  died(b: Beast): void;
}
interface Stats { hp: number; mass: number; run: number; sight: number; r: number; /** Metres to a wall it needs. */ wide: number; climbs: boolean; tint: Rgb; name: string }
export const STATS: Record<BeastKind, Stats> = {
  skitter: { hp: 16, mass: 1, run: 5.6, sight: 17, r: 0.3, wide: 0.25, climbs: true, tint: [1, 1, 1], name: 'Skitter' },
  hanger: { hp: 78, mass: 2.6, run: 3.6, sight: 14, r: 0.62, wide: 0.6, climbs: false, tint: [1, 1, 1], name: 'Dripstone' },
  spitter: { hp: 58, mass: 2, run: 3.9, sight: 26, r: 0.6, wide: 0.55, climbs: false, tint: [1.2, 1.15, 0.8], name: 'Spitter' },
  ram: { hp: 190, mass: 7, run: 2.5, sight: 22, r: 0.95, wide: 0.95, climbs: false, tint: [1.25, 0.95, 0.8], name: 'Ram' },
  wing: { hp: 26, mass: 1, run: 6, sight: 20, r: 0.4, wide: 0.6, climbs: true, tint: [1, 1, 1], name: 'Lampwing' },
  mother: { hp: 1150, mass: 40, run: 3.1, sight: 34, r: 2, wide: 1.7, climbs: false, tint: [1.15, 0.85, 0.8], name: 'Brood mother' },
};
type State = 'lurk' | 'idle' | 'hunt' | 'wind' | 'act' | 'rest' | 'stun' | 'tumble' | 'frozen' | 'dead';
export interface Beast {
  id: string; kind: BeastKind; rig: Rig; hp: number; max: number; state: State; /** Seconds in it. */ t: number; /** Which of its tricks. */ trick: string;
  home: V3; den: number; aware: number; foe: Foe | null; seen: V3; seenAt: number; look: number; repath: number; path: number[]; cool: number; next: number; done: boolean;
  chill: number; burn: number; char: number; flash: number; float: number; stagger: number; spin: V3; goal: V3; side: number; wait: number; phase: number; leak: number; alt: number; /** Looked over by the player. */ picked: boolean; age: number; stuck: number; was: V3;
  mark: Target; proxy: Guard;
}
interface Gib { id: string; at: V3; v: V3; q: THREE.Quaternion; w: V3; scale: V3; off: V3; r: number; t: number; coat: Coat; blood: Rgb }
interface Glob { p: V3; v: V3; t: number; size: number; hurt: number; egg: boolean; from: Beast }
interface Pool { p: V3; n: V3; r: number; t: number }
export interface Den { id: string; kind: BeastKind; at: V3; /** Which hall, or which hole. */ den: number; size?: number; up?: V3 }

/** Everything alive in one lair: what it knows, what it wants, and what becomes of it. */
export class Brood {
  readonly all: Beast[] = [];
  private gibs: Gib[] = []; private globs: Glob[] = []; private pools: Pool[] = [];
  private rng: Rng; private time = 0; private sting = 0;
  /** Colour of whatever shines on them. */ constructor(readonly lair: Lair, private host: Host, private o: { seed: number; tier: 1 | 2 | 3; hue: Rgb; hue2: Rgb; /** On the open ground, with no roof to hang from. */ open?: boolean }, readonly view: BroodView | null, readonly T: Tracers | null) { this.rng = new Rng(hash32(o.seed, 0xb200d)); }

  add(s: Den, awake = false): Beast {
    const r = new Rng(hash32(this.o.seed, s.id.length * 77 + [...s.id].reduce((n, x) => n * 31 + x.charCodeAt(0), 7))), K = STATS[s.kind], size = (s.size ?? 1) * r.range(0.88, 1.14), k = r.range(0.8, 1.2), warm = r.range(-0.1, 0.1);
    const glow = s.kind === 'spitter' ? ([0.55, 1, 0.1] as Rgb) : s.kind === 'ram' ? ([1, 0.34, 0.06] as Rgb) : s.kind === 'mother' ? ([1, 0.4, 0.1] as Rgb) : r.chance(0.7) ? this.o.hue : this.o.hue2;
    const rig = new Rig(s.kind, size, [K.tint[0] * k * (1 + warm), K.tint[1] * k, K.tint[2] * k * (1 - warm)], glow, r.next() * 99), hp = K.hp * size * (1 + 0.22 * (this.o.tier - 1));
    const x: Beast = { id: s.id, kind: s.kind, rig, hp, max: hp, state: s.kind === 'hanger' && !awake ? 'lurk' : 'idle', t: r.next() * 3, trick: '', home: s.at.clone(), den: s.den, aware: 0, foe: null, seen: s.at.clone(), seenAt: -99, look: r.next() * 0.3, repath: 0, path: [], cool: r.range(0, 1), next: 0, done: false, chill: 0, burn: 0, char: 0, flash: 0, float: 0, stagger: 0, spin: V(), goal: s.at.clone(), side: r.chance(0.5) ? 1 : -1, wait: r.range(0, 3), phase: 0, leak: 0, alt: r.range(1.9, 3.1), picked: false, age: 0, stuck: 0, was: s.at.clone(), mark: null!, proxy: null! };
    x.mark = { key: x, mid: V(), r: K.r * size, dead: false, get foe() { return x.state !== 'lurk'; }, blow: (w) => this.blow(x, w) };
    x.proxy = { id: 9000 + this.all.length, state: 'fight', pos: V(), vel: rig.vel, face: V(0, 0, 1), look: { crouch: 0 } } as unknown as Guard;
    const up = s.up?.clone() ?? this.lair.normal(s.at.x, s.at.y, s.at.z, V()); if (!K.climbs && s.kind !== 'hanger') up.set(0, 1, 0);
    const g = this.lair.dist(s.at.x, s.at.y, s.at.z), w = r.next() * TAU, fwd = V(Math.cos(w), 0, Math.sin(w)); if (Math.abs(fwd.dot(up)) > 0.8) fwd.set(up.y, up.z, up.x);
    rig.place(V().copy(s.at).addScaledVector(up, rig.ride * (x.state === 'lurk' ? 0.55 : 1) - g), up, fwd);
    if (x.state === 'lurk') { rig.want.fold = rig.now.fold = 1; rig.want.bright = rig.now.bright = 0; }
    rig.pose(1e-3, this.lair); this.all.push(x);
    if (awake) this.rouse(x, 0.1);
    return x;
  }
  get living() { return this.all.filter((x) => x.state !== 'dead'); }
  get hunting() { return this.all.some((x) => x.state !== 'dead' && x.aware >= 1); }

  // ---- What they can tell

  private rouse(x: Beast, after = 0) { if (x.aware >= 1 || x.state === 'dead') return; x.aware = 1; x.seenAt = this.time; const f = this.nearest(x.rig.pos); if (f) { x.foe = f; x.seen.copy(f.pos); } x.cool = Math.max(x.cool, after + 0.3 + this.rng.next() * 0.5); if (x.state === 'idle') { x.state = 'hunt'; x.t = -after; } }
  private nearest(p: V3) { let best: Foe | null = null, bd = 1e9; for (const f of this.host.foes()) { const w = f.pos.distanceTo(p) + (f.ally ? 2.5 : 0); if (w < bd && f.ally?.state !== 'down') { bd = w; best = f; } } return best; }
  private sees(x: Beast, p: V3) { b.copy(p).setY(p.y + 1.1).sub(x.rig.pos); const l = b.length(); return l < 0.6 || !this.lair.ray(x.rig.pos, b.divideScalar(l), l - 0.5); }
  /** Something went bang. Metres to where it can be heard. */
  noise(at: V3, loud: number) { for (const x of this.all) { if (x.state === 'dead' || x.aware >= 1) continue; const l = x.rig.pos.distanceTo(at); if (x.state === 'lurk' ? false : l < loud * 0.45) { x.aware += l < loud * 0.25 ? 1 : 0.6; x.seen.copy(at); if (x.aware >= 1) { x.aware = 0.99; this.rouse(x, l * 0.03); } } } }
  private sense(x: Beast, dt: number) {
    if ((x.look -= dt) > 0) return; x.look = 0.17 + this.rng.next() * 0.1;
    const K = STATS[x.kind], lamp = this.host.lamp(); let best: Foe | null = null, score = 1e9;
    for (const f of this.host.foes()) {
      if (f.ally?.state === 'down') continue;
      const l = f.pos.distanceTo(x.rig.pos); if (l > K.sight * (x.aware >= 1 ? 2 : lamp ? 1.15 : 0.7)) continue;
      const heard = l < 3.5 + f.vel.length() * 1.3; if (!this.sees(x, f.pos) && !(heard && l < 6)) continue;
      if (x.aware < 1) { x.aware += 0.17 * (1.6 - l / K.sight) * (heard ? 2.4 : 1.3); x.seen.copy(f.pos); if (x.aware >= 1) { x.aware = 0.99; this.rouse(x); this.alert(x); } }
      const w = l + (f.ally ? 2.5 : 0) - (x.foe === f ? 2 : 0); if (w < score) { score = w; best = f; }
    }
    if (best) { x.foe = best; x.seen.copy(best.pos); x.seenAt = this.time; }
    else if (x.aware < 1) x.aware = Math.max(0, x.aware - 0.02);
    // It was probably the wind.
    if (x.aware >= 1 && this.time - x.seenAt > 14 && x.kind !== 'mother') { x.aware = 0.4; x.state = 'idle'; x.goal.copy(x.home); }
    if (x.foe?.ally?.state === 'down') x.foe = this.nearest(x.rig.pos);
  }
  /** One of them has noticed, and says so. */
  private alert(x: Beast) { this.voice(x, x.kind === 'ram' || x.kind === 'mother' ? 'roar' : x.kind === 'wing' ? 'shriek' : 'hiss'); for (const y of this.all) if (y !== x && y.aware < 1 && y.state === 'idle' && y.rig.pos.distanceTo(x.rig.pos) < 13) this.rouse(y, 0.25 + this.rng.next() * 0.7); }
  private voice(x: Beast, what: Parameters<Host['voice']>[0]) { this.host.voice(what, x.rig.pos, { skitter: 0.35, hanger: 0.9, spitter: 0.8, ram: 1.5, wing: 0.5, mother: 2.3 }[x.kind] * x.rig.size); }

  // ---- Getting about

  private node(p: V3) { let k = -1, bd = 1e9; const N = this.lair.nodes; for (let i = 0; i < N.length; i++) { if (!N[i]!.to.length) continue; const q = N[i]!.pos, w = (q[0] - p.x) ** 2 + (q[2] - p.z) ** 2 + 2.5 * (q[1] - p.y) ** 2; if (w < bd) { bd = w; k = i; } } return k; }
  /** Which way to go now, to be at `to` in the end. False if there is no way. */
  private way(x: Beast, to: V3, dt: number, out: V3): boolean {
    const p = x.rig.pos; x.repath -= dt;
    if (x.repath <= 0) {
      x.repath = 0.45 + this.rng.next() * 0.3; x.path.length = 0;
      if (this.lair.nodes.length && !this.clear(x, to)) { x.path = route(this.lair.nodes, this.node(p), this.node(to), STATS[x.kind].climbs); if (!x.path.length) return false; }
    }
    while (x.path.length > 1) { const q = this.lair.nodes[x.path[1]!]!.pos; if (p.distanceTo(a.set(q[0], q[1] + x.rig.ride, q[2])) < 1.7 || this.clear(x, a)) x.path.shift(); else break; }
    if (x.path.length) { const q = this.lair.nodes[x.path[Math.min(1, x.path.length - 1)]!]!.pos; if (x.path.length === 1 && p.distanceTo(a.set(...q)) < 2) out.copy(to); else out.set(q[0], q[1] + x.rig.ride, q[2]); if (x.path.length > 1 && !this.clear(x, out)) { const q1 = this.lair.nodes[x.path[0]!]!.pos; if (p.distanceTo(a.set(q1[0], q1[1] + x.rig.ride, q1[2])) > 1.2) out.copy(a); else x.path.shift(); } } else out.copy(to);
    return true;
  }
  /** Room to go straight there. */
  private clear(x: Beast, to: V3) { b.copy(to).setY(to.y + 0.7).sub(x.rig.pos); const l = b.length(); if (l < 1.2) return true; if (l > 24) return false; b.divideScalar(l); if (!STATS[x.kind].climbs && Math.abs(b.y) > 0.45) return false; c.copy(x.rig.pos); if (STATS[x.kind].climbs) c.addScaledVector(x.rig.up, 0.25); return !this.lair.ray(c, b, l - 0.8); }
  /** Puts it where its feet are, on whatever it is walking on. */
  private stand(x: Beast, dt: number) {
    const R = x.rig, L = this.lair, K = STATS[x.kind], p = R.pos;
    if (K.climbs) { const g = L.dist(p.x, p.y, p.z); L.normal(p.x, p.y, p.z, n0); p.addScaledVector(n0, (R.ride - g) * Math.min(1, dt * 14)); if (g < 0.05) p.addScaledVector(n0, 0.1 - g); R.up.lerp(n0, damp(9, dt)).normalize(); if (g > 1.5) { x.state = 'tumble'; x.t = 0; } return; }
    d.copy(p).setY(p.y - R.ride); L.push(d, K.wide * Math.min(1.1, R.size)); p.x = d.x; p.z = d.z;
    const f = L.floor(p.x, p.y - R.ride + 0.2, p.z); if (f === null) return;
    const h = f + R.ride; if (p.y > h + 1.3) { x.state = 'tumble'; x.t = 0; return; }
    p.y += (h - p.y) * Math.min(1, dt * 12); L.normal(p.x, f + 0.15, p.z, n0); n0.lerp(UP, n0.y < 0.55 ? 1 : 0.45).normalize(); R.up.lerp(n0, damp(6, dt)).normalize();
  }
  /** Walks towards a point (or away, for a negative pace), keeping off the others. */
  private go(x: Beast, to: V3 | null, pace: number, dt: number, turn = 8, face: V3 | null = null) {
    const R = x.rig, slow = 1 - 0.75 * x.chill; pace *= slow;
    if (to) a.copy(to).sub(R.pos); else a.set(0, 0, 0);
    a.addScaledVector(R.up, -a.dot(R.up)); const l = a.length(); if (l > 1e-3) a.multiplyScalar(1 / l); if (l < 0.35 && pace > 0) pace *= l / 0.35;
    a.multiplyScalar(pace);
    for (const y of this.all) if (y !== x && y.state !== 'dead') { b.copy(R.pos).sub(y.rig.pos); const q = b.length(), w = (x.mark.r + y.mark.r) * 1.15 + 0.15; if (q < w && q > 1e-3) a.addScaledVector(b.addScaledVector(R.up, -b.dot(R.up)), ((w - q) / q) * 5); }
    R.vel.lerp(a, damp(x.kind === 'mother' || x.kind === 'ram' ? 3.5 : 8, dt)); R.vel.addScaledVector(R.up, -R.vel.dot(R.up)); R.pos.addScaledVector(R.vel, dt);
    const dir = face ? c.copy(face).sub(R.pos) : c.copy(R.vel); dir.addScaledVector(R.up, -dir.dot(R.up)); if (dir.lengthSq() > (face ? 1e-4 : 0.09)) this.turn(R, dir.normalize(), turn * slow, dt);
    this.stand(x, dt);
  }
  private turn(R: Rig, dir: V3, rate: number, dt: number) { d.copy(R.fwd).addScaledVector(R.up, -R.fwd.dot(R.up)).normalize(); let w = Math.acos(clamp(d.dot(dir), -1, 1)); const step = Math.min(w, rate * dt * (0.35 + Math.min(1, w))); if (w > 1e-3) { const s = Math.sign(b.copy(d).cross(dir).dot(R.up)) || 1; w = step * s; d.applyAxisAngle(R.up, w); } R.fwd.copy(d); R.now.roll += clamp(w * 0.4, -0.05, 0.05); }
  /** In the air, or on its back. True once it has come to rest. */
  private tumble(x: Beast, dt: number): boolean {
    const R = x.rig, L = this.lair, p = R.pos, r = Math.max(0.12, R.ride * 0.62); R.grip = false;
    if (x.float > 0) { x.float -= dt; R.vel.multiplyScalar(Math.exp(-dt * 1.6)); R.vel.y += (0.55 - R.vel.y) * damp(2, dt); } else R.vel.y -= GRAVITY * dt;
    const n = Math.max(1, Math.ceil((R.vel.length() * dt) / (r * 0.7))); let hit = false;
    for (let i = 0; i < n; i++) { p.addScaledVector(R.vel, dt / n); const g = L.dist(p.x, p.y, p.z); if (g >= r) continue; L.normal(p.x, p.y, p.z, n0); p.addScaledVector(n0, r - g); const v = R.vel.dot(n0); if (v < 0) { if (v < -4) this.host.crunch(p, saturate(-v / 14)); R.vel.addScaledVector(n0, -v * (x.state === 'dead' ? 1.22 : 1.3)); } R.vel.addScaledVector(b.copy(R.vel).addScaledVector(n0, -R.vel.dot(n0)), -Math.min(1, dt * 5)); x.spin.multiplyScalar(Math.exp(-dt * 7)); hit = true; }
    const w = x.spin.length(); if (w > 1e-3) { q0.setFromAxisAngle(b.copy(x.spin).divideScalar(w), w * dt); R.up.applyQuaternion(q0).normalize(); R.fwd.applyQuaternion(q0).normalize(); }
    return hit && R.vel.length() < 0.9 && x.float <= 0;
  }

  // ---- Every frame

  update(dt: number, time: number) {
    this.time = time; dt = Math.min(dt, 0.05); const T = this.T;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const x = this.all[i]!, R = x.rig, far = this.host.foes()[0] ? R.pos.distanceTo(this.host.foes()[0]!.pos) : 99; x.t += dt; x.age += dt; x.flash = Math.max(0, x.flash - dt * 5); x.leak = Math.max(0, x.leak - dt); x.stagger = Math.max(0, x.stagger - dt * 12);
      if (x.state === 'dead') { if (x.t < 12 || R.vel.lengthSq() > 0.05) this.lie(x, dt); if (x.leak > 0 && T) T.spurt(R.pos, UP, x.leak * 0.12, dt, R.plan.blood); if (x.t > (this.all.length > 22 ? 20 : 90) && far > (this.all.length > 22 ? 8 : 30)) this.all.splice(i, 1); R.pose(dt, this.lair); continue; }
      if (x.burn > 0) { x.burn -= dt; x.char = Math.min(1, x.char + dt * 0.22); this.harm(x, 13 * dt, false); if (T) T.flames(R.pos, dt, 0.7 + R.plan.shade); if ((x.state as State) === 'dead') continue; }
      if (x.state === 'frozen') { if (x.kind === 'wing') { this.tumble(x, dt); x.spin.multiplyScalar(0); } else R.vel.set(0, 0, 0); if (x.t > 5) { x.state = 'hunt'; x.chill = 0.5; x.t = 0; } this.skin(x); continue; }
      if (x.chill > 0) x.chill = Math.max(0, x.chill - dt * 0.14);
      // Nobody watches the ones asleep three halls away.
      if (x.aware < 1 && far > 60) continue;
      this.sense(x, dt);
      if (x.state === 'tumble') { if (this.tumble(x, dt) && x.t > 0.55) { x.state = x.aware >= 1 ? 'hunt' : 'idle'; x.t = 0; R.grip = true; this.lair.normal(R.pos.x, R.pos.y, R.pos.z, n0); if (!STATS[x.kind].climbs) n0.copy(UP); R.up.lerp(n0, 0.6).normalize(); } }
      else if (x.state === 'stun') { R.grip = true; this.go(x, null, 0, dt); if (x.t > x.wait) { x.state = 'hunt'; x.t = 0; R.want.nod = 0; } }
      else { R.grip = !(x.kind === 'wing' || (x.state === 'act' && (x.trick === 'leap' || x.trick === 'drop'))); this[x.kind](x, dt); }
      if (x.kind === 'mother' && x.state !== 'tumble') this.lair.push(d.copy(R.pos).setY(R.pos.y - R.ride), 1.5);
      R.pose(dt, this.lair); this.skin(x);
    }
    this.throwing(dt); this.bits(dt);
    if (T) { T.update(dt, time); }
  }
  private skin(x: Beast) { const s = x.rig.coat.state; s[0] = x.flash; s[1] = x.state === 'frozen' ? 1 : x.chill; s[2] = x.char; s[3] = x.state === 'dead' ? Math.max(0, 1 - x.t * 1.4) : 1; }

  private stroll(x: Beast, dt: number, pace: number) {
    const R = x.rig; if ((x.wait -= dt) <= 0) { x.wait = this.rng.range(2, 6); const w = this.rng.next() * TAU, q = this.rng.range(0.5, 3.4); x.goal.copy(x.home).add(a.set(Math.cos(w) * q, 0, Math.sin(w) * q)); if (this.rng.chance(0.3)) this.voice(x, x.kind === 'skitter' ? 'chitter' : 'creak'); }
    this.go(x, x.wait > 1.4 && R.pos.distanceTo(x.goal) > 0.6 ? x.goal : null, pace, dt, 4);
  }
  /** How many of a sort are at it already. */
  private busy(k: BeastKind) { return this.all.reduce((n, y) => n + (y.kind === k && (y.state === 'wind' || y.state === 'act') ? 1 : 0), 0); }
  private aim(x: Beast) { const f = x.foe; return f && f.ally?.state !== 'down' ? f : (x.foe = this.nearest(x.rig.pos)); }
  /** Hurts whoever is within `reach` of a place, once a blow. */
  private bite(x: Beast, at: V3, reach: number, damage: number, push = 0): boolean {
    let got = false; const k = 1 + 0.2 * (this.o.tier - 1);
    for (const f of this.host.foes()) { if (f.ally?.state === 'down') continue; b.copy(f.pos).setY(clamp(at.y, f.pos.y + 0.2, f.pos.y + 1.6)); if (b.distanceTo(at) > reach) continue; got = true; this.host.hurt(f, damage * k, x.rig.pos, push ? a.copy(f.pos).sub(x.rig.pos).setY(0).normalize().multiplyScalar(push).setY(push * 0.35).clone() : null); }
    return got;
  }
  private leap(x: Beast, to: V3, secs: number) { const R = x.rig; R.vel.copy(to).sub(R.pos).divideScalar(secs); R.vel.y += GRAVITY * 0.5 * secs; }

  /** Small, many, and in no doubt about anything. */
  private skitter(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = this.aim(x), S = STATS.skitter;
    if (x.state === 'idle') { w.jaw = 0; this.stroll(x, dt, 1.1); return; }
    if (!f) return void this.go(x, null, 0, dt);
    const far = R.pos.distanceTo(f.pos), near = this.time - x.seenAt < 0.6;
    if (x.state === 'hunt') {
      w.crouch = 0; w.jaw = 0.4 + 0.4 * Math.sin(this.time * 9 + x.side); if (x.t < 0) return void this.go(x, null, 0, dt, 8, f.pos);
      if (R.vel.length() > 2 && (x.next -= dt) < 0) { x.next = this.rng.range(0.12, 0.3); this.voice(x, this.rng.chance(0.2) ? 'chitter' : 'skitter'); }
      x.cool -= dt; const turn = this.busy('skitter') < 2 + this.o.tier;
      if (near && far < 4.6 && far > 1 && x.cool <= 0 && turn) { x.state = 'wind'; x.t = 0; this.voice(x, 'hiss'); return; }
      if (near && far < 5.5 && (x.cool > 0 || !turn)) {
        // Round and round, until it is somebody's turn.
        c.copy(R.pos).sub(f.pos).setY(0).normalize(); d.set(-c.z * x.side, 0, c.x * x.side); x.goal.copy(f.pos).addScaledVector(c, 4.2).addScaledVector(d, 2.6); this.go(x, x.goal, S.run * 0.8, dt, 10); if (this.rng.chance(dt * 0.4)) x.side = -x.side; return;
      }
      if (!this.way(x, x.seen, dt, x.goal)) return void this.stroll(x, dt, 2);
      // Straight over its head there is nowhere to walk to: let go.
      a.copy(x.goal).sub(R.pos); const l = a.length(); if (l > 0.5 && a.dot(R.up) / l > 0.93 && l < 14 && R.up.y < 0.2) { x.state = 'tumble'; x.t = 0; R.vel.copy(R.up).multiplyScalar(1.5); return; }
      this.go(x, x.goal, S.run * (0.85 + 0.15 * Math.sin(x.age * 3)), dt, 10);
    } else if (x.state === 'wind') { w.crouch = 1; w.jaw = 1; this.go(x, null, 0, dt, 12, f.pos); if (x.t > 0.38) { x.state = 'act'; x.trick = 'leap'; x.t = 0; x.done = false; this.voice(x, 'shriek'); R.pos.addScaledVector(R.up, 0.12); this.leap(x, c.copy(f.pos).addScaledVector(f.vel, 0.25).setY(f.pos.y + 1.15), clamp(far / 9, 0.24, 0.5)); } }
    else {
      w.crouch = 0; R.vel.y -= GRAVITY * dt; R.pos.addScaledVector(R.vel, dt); c.copy(R.vel).normalize(); R.fwd.lerp(c, damp(12, dt)); R.up.lerp(UP, damp(6, dt)).normalize();
      if (!x.done && this.bite(x, R.pos, 0.75, 6)) { x.done = true; R.vel.multiplyScalar(-0.35); R.vel.y = 2; this.host.crunch(R.pos, 0.4); }
      if (this.lair.dist(R.pos.x, R.pos.y, R.pos.z) < R.ride * 0.9 && x.t > 0.1) { x.state = 'hunt'; x.t = 0; x.cool = this.rng.range(1.1, 2.4); w.jaw = 0.3; }
    }
  }

  /** Has been a stalactite for as long as anybody can remember. */
  private hanger(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = this.aim(x);
    if (x.state === 'lurk') {
      w.fold = 1; w.bright = 0; w.rear = w.cut = 0; let near = 99; for (const q of this.host.foes()) { const l = Math.hypot(q.pos.x - R.pos.x, q.pos.z - R.pos.z), v = Math.hypot(q.vel.x, q.vel.z); if (q.pos.y < R.pos.y && R.pos.y - q.pos.y < 16) near = Math.min(near, l - v * 0.32); }
      if (x.aware >= 1 && x.flash > 0) near = 0;
      if (near < 1.7) { x.state = 'wind'; x.trick = 'drop'; x.t = 0; this.voice(x, 'creak'); this.T?.dust(c.copy(R.pos).addScaledVector(R.up, 0.5), UP, 0.4); }
      return;
    }
    if (x.state === 'wind' && x.trick === 'drop') {
      w.bright = 1.6; w.jaw = 1; R.now.roll = Math.sin(this.time * 60) * 0.06; if (x.t < 0.42) return;
      x.state = 'act'; x.t = 0; x.done = false; w.fold = 0; x.aware = 1; x.seenAt = this.time; this.voice(x, 'shriek'); const g = this.nearest(R.pos), h = R.pos.y - (g?.pos.y ?? 0) - 0.8, secs = Math.sqrt(Math.max(0.2, 2 * h / (GRAVITY * 1.6))); R.vel.set(0, -1.5, 0); if (g) { a.copy(g.pos).addScaledVector(g.vel, 0.3).sub(R.pos).setY(0).clampLength(0, 3.2).divideScalar(Math.max(0.3, secs)); R.vel.x = a.x; R.vel.z = a.z; } return;
    }
    if (x.state === 'act' && x.trick === 'drop') {
      R.vel.y -= GRAVITY * 1.6 * dt; R.pos.addScaledVector(R.vel, dt); R.up.lerp(UP, damp(7, dt)).normalize(); w.rear = 1; if (!x.done && this.bite(x, R.pos, 1.15, 15, 3)) x.done = true;
      if (this.lair.dist(R.pos.x, R.pos.y - R.ride * 0.4, R.pos.z) < R.ride * 0.6 || x.t > 3) { x.state = 'rest'; x.wait = 0.55; x.t = 0; R.up.copy(UP); R.vel.multiplyScalar(0.1); R.now.crouch = 1; this.host.shake(R.pos, 0.5); this.host.crunch(R.pos, 0.8); this.T?.dust(c.copy(R.pos).setY(R.pos.y - 0.5), UP, 1.4); this.alert(x); } return;
    }
    if (x.state === 'idle') { w.rear = 0; w.fold = 0; w.bright = 0.6; this.stroll(x, dt, 0.8); return; }
    if (!f) return void this.go(x, null, 0, dt);
    const far = R.pos.distanceTo(c.copy(f.pos).setY(f.pos.y + 0.6)); w.fold = 0; w.crouch = 0; w.bright = 1; w.jaw = 0.5 + 0.4 * Math.sin(this.time * 5);
    if (x.state === 'rest') { w.rear = 0; w.cut = 0; this.go(x, null, 0, dt, 5, f.pos); if (x.t > x.wait) { x.state = 'hunt'; x.t = 0; } return; }
    if (x.state === 'wind') { w.rear = 1; w.cut = 0; w.pitch = 0.2; w.bright = 2.2; this.go(x, f.pos, far > 1.9 ? 1.6 : 0, dt, 7, f.pos); if (x.t > 0.5) { x.state = 'act'; x.t = 0; x.done = false; this.voice(x, 'hiss'); } return; }
    if (x.state === 'act') { w.cut = 1; w.pitch = -0.18; this.go(x, f.pos, far > 1.4 ? 3 : 0, dt, 3, f.pos); if (!x.done && x.t > 0.09) { x.done = true; c.copy(R.pos).addScaledVector(R.fwd, 1.15 * R.size); if (this.bite(x, c, 1.35, 13, 2)) this.host.crunch(c, 0.6); } if (x.t > 0.3) { w.rear = w.cut = 0; w.pitch = 0; x.state = this.rng.chance(0.45) ? 'wind' : 'rest'; x.wait = 0.6; x.t = x.state === 'wind' ? 0.18 : 0; } return; }
    if (x.hp < x.max * 0.4 && x.phase === 0 && !this.o.open) { const top = this.lair.ceiling(R.pos.x, R.pos.y, R.pos.z); if (top - R.pos.y < 11 && Number.isFinite(top)) { x.phase = 1; x.state = 'wind'; x.trick = 'up'; } }
    if (far < 2.3) { x.state = 'wind'; x.trick = 'cut'; x.t = 0; return; }
    if (!this.way(x, x.seen, dt, x.goal)) return void this.stroll(x, dt, 1); this.go(x, x.goal, STATS.hanger.run, dt, 7);
  }

  /** Would rather not discuss it up close. */
  private spitter(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = this.aim(x);
    if (x.state === 'idle') { w.puff = 0; w.bright = 0.7; this.stroll(x, dt, 0.9); return; }
    if (!f) return void this.go(x, null, 0, dt);
    const far = R.pos.distanceTo(f.pos), near = this.time - x.seenAt < 0.5; x.cool -= dt; w.nod = clamp(Math.atan2(f.pos.y + 1.2 - R.pos.y - 0.4, Math.max(1, far)), -0.7, 0.7);
    if (x.state === 'wind') {
      w.puff = 1; w.bright = 2.6; w.crouch = 0.6; w.pitch = 0.16; this.go(x, null, 0, dt, 7, f.pos); if (x.t < 0.75) return;
      x.state = 'act'; x.t = 0; x.next = 0; x.phase = 1 + (this.o.tier > 1 ? 1 : 0) + (this.o.tier > 2 ? 1 : 0);
    } else if (x.state === 'act') {
      w.pitch = -0.15; this.go(x, null, 0, dt, 7, f.pos); if ((x.next -= dt) < 0 && x.phase-- > 0) { x.next = 0.24; w.puff = 0; this.voice(x, 'spit'); c.set(0, 0.42, -0.82).multiplyScalar(R.size).add(c.set(0, 0.4, -0.85)).multiplyScalar(0.5).applyMatrix4(R.m); this.spit(x, c, f, far, 1); R.jolt(R.fwd, -0.16); }
      if (x.phase <= 0 && x.t > 0.4) { x.state = 'hunt'; x.t = 0; x.cool = this.rng.range(1.4, 2.6); }
    } else {
      w.puff = 0; w.bright = 1; w.crouch = 0; w.pitch = 0; if (near && x.cool <= 0 && far > 3 && far < 24 && this.busy('spitter') < 2) { x.state = 'wind'; x.t = 0; this.voice(x, 'hiss'); return; }
      if (near && far < 7.5) { c.copy(R.pos).sub(f.pos).setY(0).normalize(); x.goal.copy(R.pos).addScaledVector(c, 4).add(d.set(-c.z * x.side, 0, c.x * x.side).multiplyScalar(2)); this.go(x, x.goal, STATS.spitter.run * 1.15, dt, 7, far < 4.5 ? null : f.pos); if (R.pos.distanceTo(x.was) < 0.02) { x.stuck += dt; if (x.stuck > 0.4) { x.side = -x.side; x.stuck = 0; } } else x.stuck = 0; x.was.copy(R.pos); return; }
      if (near && far < 15) { c.copy(R.pos).sub(f.pos).setY(0).normalize(); x.goal.copy(R.pos).add(d.set(-c.z * x.side, 0, c.x * x.side).multiplyScalar(3)); this.go(x, x.goal, 1.5, dt, 6, f.pos); if (this.rng.chance(dt * 0.5)) x.side = -x.side; return; }
      if (!this.way(x, x.seen, dt, x.goal)) return void this.go(x, null, 0, dt, 5, f.pos); this.go(x, x.goal, STATS.spitter.run, dt);
    }
  }
  private spit(x: Beast, from: V3, f: Foe, far: number, size: number, wide = 0.5, egg = false) {
    const secs = clamp(far / 13, 0.45, 1.5), v = V().copy(f.pos).addScaledVector(f.vel, secs * 0.55).setY(f.pos.y + 0.7).sub(from); v.x += this.rng.range(-wide, wide); v.z += this.rng.range(-wide, wide); v.divideScalar(secs); v.y += GRAVITY * 0.5 * secs;
    this.globs.push({ p: from.clone(), v, t: 0, size, hurt: 9 * size, egg, from: x });
  }

  /** All front. The back is another matter. */
  private ram(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = this.aim(x);
    if (x.state === 'idle') { w.nod = 0; w.bright = 0.5; w.pitch = 0; this.stroll(x, dt, 0.7); return; }
    if (!f) return void this.go(x, null, 0, dt);
    const far = R.pos.distanceTo(f.pos), near = this.time - x.seenAt < 0.5; x.cool -= dt;
    if (x.state === 'wind') {
      w.pitch = -0.16; w.crouch = 0.5; w.nod = -0.3; w.bright = 2.4; this.go(x, null, 0, dt, 5, x.t < 0.85 ? f.pos : null); if ((x.next -= dt) < 0) { x.next = 0.28; R.jolt(R.fwd, -0.12); this.T?.dust(c.set(0.6, -R.plan.ride, -0.6).applyMatrix4(R.m), UP, 0.8); this.host.crunch(R.pos, 0.3); }
      if (x.t > 1.05) { x.state = 'act'; x.trick = 'charge'; x.t = 0; x.done = false; x.goal.copy(f.pos).sub(R.pos).setY(0).normalize(); this.voice(x, 'roar'); }
    } else if (x.state === 'act') {
      if (x.trick === 'swing') { w.nod = x.t < 0.4 ? -0.35 : 0.6; w.pitch = x.t < 0.4 ? -0.1 : 0.15; this.go(x, null, 0, dt, 6, f.pos); if (!x.done && x.t > 0.45) { x.done = true; c.copy(R.pos).addScaledVector(R.fwd, 1.5 * R.size); if (this.bite(x, c, 1.4, 18, 8)) this.host.crunch(c, 1); } if (x.t > 0.8) { x.state = 'hunt'; x.t = 0; x.cool = 1; } return; }
      w.pitch = -0.08; w.crouch = 0.3; w.bright = 1.8; const run = 11.5 * (1 - 0.7 * x.chill); c.copy(f.pos).sub(R.pos).setY(0).normalize(); if (c.dot(x.goal) > 0.2) x.goal.addScaledVector(c, dt * 0.85).setY(0).normalize();
      a.copy(R.pos); d.copy(R.pos).addScaledVector(x.goal, 6); R.vel.lerp(b.copy(x.goal).multiplyScalar(run), damp(5, dt)); this.turn(R, x.goal, 9, dt); const v = R.vel.length(); c.copy(R.vel); R.pos.addScaledVector(R.vel, dt); this.stand(x, dt); if (x.state !== 'act') return; const got = b.copy(R.pos).sub(a).setY(0).length() / Math.max(1e-4, dt);
      if ((x.next -= dt) < 0) { x.next = 0.16; this.host.shake(R.pos, 0.22); this.host.crunch(R.pos, 0.35); this.T?.dust(d.copy(R.pos).setY(R.pos.y - R.ride), UP, 0.9); }
      if (!x.done) { d.copy(R.pos).addScaledVector(R.fwd, 1.25 * R.size); if (this.bite(x, d, 1.15 * R.size, 26, 10)) { x.done = true; this.host.shake(R.pos, 1); this.host.crunch(d, 1); } for (const y of this.all) if (y !== x && y.state !== 'dead' && STATS[y.kind].mass < 3 && y.state !== 'tumble' && y.rig.pos.distanceTo(d) < 1.1) { y.state = 'tumble'; y.t = 0; y.rig.vel.copy(R.vel).multiplyScalar(0.7).setY(4); y.spin.set(this.rng.range(-8, 8), this.rng.range(-8, 8), this.rng.range(-8, 8)); } }
      if (x.t > 0.35 && v > 6 && got < v * 0.45) {
        // The wall was not consulted.
        x.state = 'stun'; x.t = 0; x.wait = 2.6; w.nod = 0.35; w.bright = 3; w.pitch = 0; R.jolt(R.fwd, -0.4); R.vel.set(0, 0, 0); this.host.shake(R.pos, 1.3); this.host.boom(d.copy(R.pos).addScaledVector(R.fwd, 1.4), 0.35); this.T?.dust(d, b.copy(R.fwd).negate(), 2.6); this.T?.crumble(d, b, 1.4, [0.3, 0.27, 0.24]); this.voice(x, 'creak'); x.cool = 1.6; return;
      }
      if (x.t > 2.4 || (x.done && x.t > 0.6) || (x.t > 0.8 && c.copy(f.pos).sub(R.pos).setY(0).normalize().dot(x.goal) < -0.3)) { x.state = 'hunt'; x.t = 0; x.cool = this.rng.range(1.6, 2.8); }
    } else {
      w.pitch = 0; w.nod = 0.05 * Math.sin(this.time * 2); w.crouch = 0; w.bright = 1;
      if (near && far < 3 && x.cool < 0.8) { x.state = 'act'; x.trick = 'swing'; x.t = 0; x.done = false; return; }
      if (near && x.cool <= 0 && far < 22 && this.clear(x, f.pos)) { x.state = 'wind'; x.t = 0; x.next = 0; this.voice(x, 'roar'); return; }
      if (near && far < 10) { c.copy(R.pos).sub(f.pos).setY(0).normalize(); x.goal.copy(f.pos).addScaledVector(c, 8.5).add(d.set(-c.z * x.side, 0, c.x * x.side).multiplyScalar(3)); this.go(x, x.goal, STATS.ram.run, dt, 3, f.pos); return; }
      if (!this.way(x, x.seen, dt, x.goal)) { this.go(x, null, 0, dt, 2, f.pos); return; } this.go(x, x.goal, STATS.ram.run * 1.4, dt, 3.5);
    }
  }

  /** Mostly appetite, held up by a lamp. */
  private wing(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = x.aware >= 1 ? this.aim(x) : null, L = this.lair, p = R.pos, beat = x.state === 'act' ? 4 : 11; x.stuck += dt * beat * (0.8 + 0.5 * saturate(R.vel.y)); R.now.flap = w.flap = x.state === 'act' && x.t > 0.12 ? 0.5 : x.stuck; w.bright = x.state === 'wind' ? 3 : 1; x.cool -= dt;
    const S = STATS.wing.run * (1 - 0.7 * x.chill); let go = S * 0.45;
    if (!f) { const t = this.time * 0.5 + x.side * x.alt; x.goal.copy(x.home).add(a.set(Math.cos(t) * 2.6, x.alt * 0.8 + 0.4 * Math.sin(t * 2.3), Math.sin(t) * 2.6)); }
    else {
      const far = p.distanceTo(f.pos), near = this.time - x.seenAt < 0.5;
      if (x.state === 'wind') { x.goal.copy(p).setY(p.y + 0.6); go = 1.2; this.turn(R, c.copy(f.pos).sub(p).setY(0).normalize(), 12, dt); if (x.t > 0.6) { x.state = 'act'; x.t = 0; x.done = false; x.home.copy(f.pos).addScaledVector(f.vel, 0.35).setY(f.pos.y + 1.3); this.voice(x, 'shriek'); } }
      else if (x.state === 'act') { x.goal.copy(x.home); if (x.t > 0.75 || p.distanceTo(x.home) < 0.7) x.goal.copy(p).add(a.copy(R.vel).setY(0).normalize().multiplyScalar(4)).setY(p.y + 3); go = 12.5; if (!x.done && this.bite(x, p, 0.95, 9)) { x.done = true; this.host.crunch(p, 0.4); } if (x.t > 1.1) { x.state = 'hunt'; x.t = 0; x.cool = this.rng.range(1.6, 3.2); } }
      else { x.state = 'hunt'; if (near && far < 11 && far > 2.4 && x.cool <= 0 && this.busy('wing') < 2) { x.state = 'wind'; x.t = 0; this.voice(x, 'hiss'); } const t = this.time * 0.8 * x.side + x.alt * 3; if (near) x.goal.copy(f.pos).add(a.set(Math.cos(t) * 5.5, 2.2 + x.alt * 0.7, Math.sin(t) * 5.5)); else if (this.way(x, x.seen, dt, x.goal)) x.goal.y += 1.4; go = S; }
    }
    a.copy(x.goal).sub(p); const l = a.length(); a.multiplyScalar(Math.min(go, l * 2.2) / Math.max(l, 1e-3)); const g = L.dist(p.x, p.y, p.z), room = 1.15; if (g < room) { L.normal(p.x, p.y, p.z, n0); a.addScaledVector(n0, (room - g) * 9); }
    for (const y of this.all) if (y !== x && y.kind === 'wing' && y.state !== 'dead') { b.copy(p).sub(y.rig.pos); const q = b.length(); if (q < 1.6 && q > 1e-3) a.addScaledVector(b, ((1.6 - q) / q) * 3); }
    R.vel.lerp(a, damp(x.state === 'act' ? 7 : 2.6, dt)); p.addScaledVector(R.vel, dt); const g1 = L.dist(p.x, p.y, p.z); if (g1 < 0.4) { L.normal(p.x, p.y, p.z, n0); p.addScaledVector(n0, 0.4 - g1); }
    if (x.state !== 'wind' && R.vel.lengthSq() > 0.2) this.turn(R, c.copy(R.vel).setY(0).normalize(), 6, dt); R.up.lerp(b.copy(UP).addScaledVector(R.vel, 0.05).normalize(), damp(4, dt)).normalize(); w.pitch = clamp(R.vel.y * 0.08, -0.6, 0.5); this.wide(x);
  }
  private wide(x: Beast) { x.mark.r = 0.42 * x.rig.size; }

  /** All of this is hers. */
  private mother(x: Beast, dt: number) {
    const R = x.rig, w = R.want, f = this.aim(x), hp = x.hp / x.max, was = x.phase;
    if (x.state === 'idle') { w.crouch = 0.8; w.bright = 0.4; w.puff = 0.3 + 0.3 * Math.sin(this.time * 1.1); this.go(x, null, 0, dt); return; }
    if (!f) return void this.go(x, null, 0, dt);
    x.phase = hp > 0.66 ? 0 : hp > 0.33 ? 1 : 2; const far = R.pos.distanceTo(c.copy(f.pos).setY(R.pos.y)), near = this.time - x.seenAt < 0.7, mad = 1 + 0.22 * x.phase; x.cool -= dt * mad;
    if (x.phase !== was) { x.state = 'wind'; x.trick = 'scream'; x.t = 0; x.done = false; }
    w.yaw = clamp(-R.local(c.copy(f.pos), d).x * 0.12, -0.6, 0.6); w.puff = 0.35 + 0.3 * Math.sin(this.time * 2) + (x.phase === 2 ? 0.4 : 0); w.bright = 1 + 0.5 * x.phase; w.jaw = 0.3;
    if (x.state === 'wind') {
      this.go(x, null, 0, dt, x.trick === 'scream' ? 0 : 3, f.pos);
      if (x.trick === 'scream') { w.pitch = 0.3; w.rear = 1; w.jaw = 1.2; w.bright = 4; if (x.t > 0.4 && !x.done) { x.done = true; this.voice(x, 'roar'); this.host.voice('shriek', R.pos, 2); this.host.shake(R.pos, 1.6); this.lay(x, 2 + this.o.tier + x.phase); if (this.T) this.T.dust(R.pos, UP, 3); } if (x.t > 1.7) { this.rest(x, 0.4); } return; }
      if (x.trick === 'cut') { w.rear = 1; w.cut = 0; w.pitch = 0.16; w.bright = 2.5; if (x.t > 0.72 / mad) { x.state = 'act'; x.t = 0; x.done = false; this.voice(x, 'hiss'); } return; }
      if (x.trick === 'slam') { w.pitch = 0.42; w.rear = 1; w.crouch = -0.5; w.bright = 3; if (x.t > 1.05 / mad) { x.state = 'act'; x.t = 0; x.done = false; } return; }
      w.puff = 1.4; w.pitch = -0.25; w.bright = 3.4; if (x.t > 0.8) { x.state = 'act'; x.t = 0; x.next = 0; x.wait = x.trick === 'eggs' ? 2 + x.phase : 4 + 2 * x.phase; } return;
    }
    if (x.state === 'act') {
      if (x.trick === 'cut') { w.cut = 1; w.pitch = -0.2; this.go(x, f.pos, far > 2.6 ? 5 : 0, dt, 2, f.pos); if (!x.done && x.t > 0.1) { x.done = true; c.copy(R.pos).addScaledVector(R.fwd, 2.7 * R.size).setY(f.pos.y + 0.8); this.host.shake(c, 0.6); this.host.crunch(c, 1); this.T?.dust(d.copy(c).setY(f.pos.y), UP, 1.4); this.bite(x, c, 2.1, 22, 7); } if (x.t > 0.38) { w.rear = w.cut = 0; if (x.phase > 0 && this.rng.chance(0.5) && far < 5) { x.state = 'wind'; x.t = 0.25; } else this.rest(x, 0.9); } return; }
      if (x.trick === 'slam') { w.pitch = -0.12; w.crouch = 1; w.cut = 1; this.go(x, null, 0, dt); if (!x.done && x.t > 0.14) { x.done = true; const y = R.pos.y - R.ride; this.host.shake(R.pos, 2); this.host.boom(c.copy(R.pos).setY(y), 0.7); for (let i = 0; i < 14; i++) { const t = (i / 14) * TAU; this.T?.dust(d.set(R.pos.x + Math.cos(t) * 4.5, y + 0.1, R.pos.z + Math.sin(t) * 4.5), UP, 2); } for (const g of this.host.foes()) { const l = g.pos.distanceTo(c); if (l < 7.5 && g.pos.y < y + 0.7) this.host.hurt(g, lerp(26, 9, l / 7.5), R.pos, a.copy(g.pos).sub(R.pos).setY(0).normalize().multiplyScalar(7).setY(5).clone()); } } if (x.t > 0.7) { w.rear = w.cut = 0; this.rest(x, 1.2); } return; }
      this.go(x, null, 0, dt, 2, f.pos); if ((x.next -= dt) < 0 && x.wait-- > 0) { x.next = x.trick === 'eggs' ? 0.4 : 0.13; c.set(0, 0.9, 1.2).applyMatrix4(R.m); this.voice(x, 'spit'); this.spit(x, c, f, Math.max(6, far), x.trick === 'eggs' ? 1.5 : 1, x.trick === 'eggs' ? 3 : 2.6, x.trick === 'eggs'); } if (x.wait <= 0 && x.t > 0.8) this.rest(x, 1); return;
    }
    w.rear = w.cut = 0; w.pitch = 0; w.crouch = 0; if (x.state === 'rest') { this.go(x, null, 0, dt, 1.6, f.pos); if (x.t > x.wait) { x.state = 'hunt'; x.t = 0; } return; }
    if (x.cool <= 0 && near) {
      const kids = this.all.reduce((n, y) => n + (y.kind === 'skitter' && y.state !== 'dead' ? 1 : 0), 0), pick = this.rng.weighted([['cut', far < 5.2 ? 5 : 0], ['slam', far < 7 ? 1.6 + x.phase : 0], ['eggs', kids < 5 ? 2 : 0], ['rain', far > 5 ? 3 : 0.6]] as const);
      x.trick = pick; x.state = 'wind'; x.t = 0; x.cool = this.rng.range(1.4, 2.6); if (pick === 'slam') this.voice(x, 'roar'); return;
    }
    // She does not leave the hall, and has never needed to.
    if (!this.way(x, x.seen, dt, x.goal)) x.goal.copy(x.home); if (R.pos.distanceTo(x.home) > 13) x.goal.copy(x.home); this.go(x, far > 3.6 ? x.goal : null, STATS.mother.run * mad, dt, 2.2, near ? f.pos : null);
  }
  private rest(x: Beast, s: number) { x.state = 'rest'; x.t = 0; x.wait = s / (1 + 0.2 * x.phase); }
  /** More of them, out of whatever is handy. */
  private lay(x: Beast, n: number) { for (let i = 0; i < n; i++) { if (this.all.filter((y) => y.kind === 'skitter' && y.state !== 'dead').length > 11) return; const t = this.rng.next() * TAU; c.copy(x.rig.pos).add(a.set(Math.cos(t) * 2, 0.4, Math.sin(t) * 2)); this.hatch(c, `h${this.all.length}-${Math.round(this.time * 10)}`, x.den, a.multiplyScalar(2).setY(3)); } }
  hatch(at: V3, id: string, den: number, v?: V3): Beast { const y = this.add({ id, kind: 'skitter', at, den, size: 0.9, up: UP }, true); y.rig.pos.copy(at); y.state = 'tumble'; y.t = 0; if (v) y.rig.vel.copy(v); y.spin.set(this.rng.range(-6, 6), 0, this.rng.range(-6, 6)); return y; }

  // ---- What gets thrown

  private throwing(dt: number) {
    const T = this.T;
    for (let i = this.globs.length - 1; i >= 0; i--) {
      const g = this.globs[i]!; g.t += dt; g.v.y -= GRAVITY * dt; const l = g.v.length() * dt, h = this.lair.ray(g.p, a.copy(g.v).normalize(), l + 0.05); let hit = !!h;
      if (h) g.p.addScaledVector(a, h.d); else g.p.addScaledVector(g.v, dt);
      if (g.t > 0.08) for (const f of this.host.foes()) if (f.ally?.state !== 'down' && b.copy(f.pos).setY(clamp(g.p.y, f.pos.y + 0.2, f.pos.y + 1.6)).distanceTo(g.p) < 0.5 + 0.1 * g.size) hit = true;
      if (!hit && g.t < 5) continue;
      this.globs.splice(i, 1); n0.set(0, 1, 0); if (h) n0.set(h.normal.x, h.normal.y, h.normal.z);
      if (g.egg) { this.hatch(c.copy(g.p).addScaledVector(n0, 0.35), `e${Math.round(this.time * 100)}-${i}`, g.from.den, d.copy(n0).multiplyScalar(2.5)); this.host.crunch(g.p, 0.6); T?.mince(g.p, n0, [0.5, 0.16, 0.03], 0.5); continue; }
      this.bite(g.from, g.p, 1.35, g.hurt); this.host.voice('hiss', g.p, 0.7); T?.stain(g.p, n0, 0.75 * g.size, [0.3, 0.55, 0.02], 1); T?.blast && T.spark(g.p, n0, 'frost'); this.pools.push({ p: g.p.clone().addScaledVector(n0, 0.05), n: n0.clone(), r: 1.1 * g.size, t: 4.5 }); if (this.pools.length > 14) this.pools.shift();
    }
    // Standing in two of them is no worse than standing in one.
    for (let i = this.pools.length - 1; i >= 0; i--) if ((this.pools[i]!.t -= dt) < 0) this.pools.splice(i, 1);
    if ((this.sting -= dt) <= 0) { this.sting = 0.5; for (const f of this.host.foes()) { if (f.ally?.state === 'down') continue; const p = this.pools.find((q) => Math.hypot(f.pos.x - q.p.x, f.pos.z - q.p.z) < q.r * 0.9 && Math.abs(f.pos.y - q.p.y) < 0.6); if (p) this.host.hurt(f, 3, p.p, null); } }
  }

  // ---- Being hit

  private soft(x: Beast, at: V3): 'soft' | 'hard' | '' { let k = -1, bd = 1e9; const B = x.rig.plan.balls; for (let i = 0; i < B.length; i++) { const l = x.rig.ball(i, d).distanceTo(at) - B[i]!.r * x.rig.size; if (l < bd) { bd = l; k = i; } } const q = B[k]!; return q.soft ? 'soft' : q.hard ? 'hard' : ''; }
  private blow(x: Beast, w: Blow) {
    const R = x.rig, K = STATS[x.kind], T = this.T, wet = w.how === 'shot' || w.how === 'blade' || w.how === 'blast', cracked = x.kind === 'mother' && x.phase === 2, where = this.soft(x, w.at); let k = 1;
    if (x.state === 'dead') { this.nudge(x, w, 0.8); if (wet && w.damage > 4) { T?.bleed(w.at, w.dir, saturate(w.damage / 60), R.plan.blood); this.maim(x, w); } return; }
    if (w.how === 'shot' || w.how === 'blade') k = where === 'soft' ? (x.kind === 'ram' ? 3 : 1.7) / (w.head ? 1.5 : 1) : where === 'hard' && !cracked ? (x.kind === 'ram' ? 0.16 : x.kind === 'hanger' ? 0.4 : 0.5) : 1;
    else if (w.how === 'blast' && (x.kind === 'ram' || x.kind === 'mother')) k = 0.75;
    const frozen = x.state === 'frozen'; if (frozen) k = Math.max(1, k) * 3;
    if (w.how === 'cold') { x.chill = Math.min(1, x.chill + 0.075 / Math.sqrt(K.mass)); this.wake(x); if (x.chill >= 1 && !frozen && x.kind !== 'mother') { x.state = 'frozen'; x.t = 0; this.host.crunch(R.pos, 0.5); } }
    if (w.how === 'fire') { x.burn = Math.max(x.burn, 2.6); x.chill = Math.max(0, x.chill - 0.2); }
    if (w.how === 'lift') { if (K.mass < 5) { x.state = 'tumble'; x.t = 0; x.float = 3.4; R.vel.multiplyScalar(0.2).setY(1.6); x.spin.set(this.rng.range(-2, 2), this.rng.range(-2, 2), this.rng.range(-2, 2)); } else { x.state = 'stun'; x.t = 0; x.wait = 0.9; } this.wake(x); }
    if (w.how === 'pull') { this.nudge(x, w, 1); this.wake(x); if (w.damage <= 0) return; }
    const dealt = w.damage * k; x.flash = 1; this.wake(x);
    if (wet && dealt > 0.4) { if (where === 'hard' && k < 0.6) T?.spark(w.at, a.copy(w.dir).negate(), w.arm.id); else { T?.bleed(w.at, w.dir, saturate(dealt / 50), R.plan.blood); x.leak = Math.min(3, x.leak + dealt / 40); } }
    if (w.how !== 'pull' && w.how !== 'cold') R.jolt(w.dir, Math.min(0.3, w.punch * 0.03 / Math.sqrt(K.mass)));
    if (frozen && dealt > 6) { this.host.told(true, false, false); this.kill(x, w, 'ice'); return; }
    const left = x.hp - dealt; this.harm(x, dealt, true, w);
    if (w.how !== 'cold' && w.how !== 'fire' && w.how !== 'pull') this.host.told(left <= 0, where === 'soft', where === 'hard' && k < 0.6);
    if ((x.state as State) === 'dead') return;
    this.nudge(x, w, 0.7);
    // Enough at once, and it has to think again.
    x.stagger += dealt; if (x.stagger > x.max * (x.kind === 'mother' ? 0.13 : 0.3) && x.state !== 'tumble' && x.state !== 'stun' && !(x.kind === 'ram' && x.state === 'act')) { x.stagger = 0; if (x.kind === 'wing' || x.kind === 'skitter') { x.state = 'tumble'; x.t = 0; R.vel.addScaledVector(w.dir, 3); x.spin.set(this.rng.range(-9, 9), this.rng.range(-9, 9), this.rng.range(-9, 9)); } else { x.state = 'stun'; x.t = 0; x.wait = x.kind === 'mother' ? 0.8 : 0.45; R.want.rear = R.want.cut = 0; } this.voice(x, 'creak'); }
  }
  private wake(x: Beast) { if (x.state === 'lurk') { x.aware = 1; return; } if (x.aware < 1) { x.aware = 0.99; this.rouse(x); this.alert(x); } x.seenAt = Math.max(x.seenAt, this.time - 6); const f = this.host.foes()[0]; if (f && this.time - x.seenAt > 1) { x.seen.copy(f.pos); x.seenAt = this.time - 1; } }
  /** Throws it about, if it is the sort of thing that can be. */
  private nudge(x: Beast, w: Blow, k: number) {
    const R = x.rig, m = STATS[x.kind].mass, v = (w.punch * k) / m; if (v < 0.02) return;
    if (x.state === 'dead') { R.vel.addScaledVector(w.dir, v * 1.4); x.t = Math.min(x.t, 6); x.spin.add(a.set(this.rng.range(-1, 1), this.rng.range(-1, 1), this.rng.range(-1, 1)).multiplyScalar(Math.min(8, v * 2))); return; }
    const hard = w.how === 'shove' || w.how === 'blast' || w.how === 'pull';
    if (x.state === 'tumble' || (hard && (w.how === 'pull' ? m < 5 : v > 2.2))) { if (x.state !== 'tumble') { x.state = 'tumble'; x.t = 0; x.spin.set(this.rng.range(-5, 5), this.rng.range(-5, 5), this.rng.range(-5, 5)); } R.vel.addScaledVector(w.dir, v); if (w.how !== 'pull') R.vel.y += Math.min(3, v * 0.4); } else R.vel.addScaledVector(w.dir, Math.min(3, v * 0.6));
  }
  private harm(x: Beast, n: number, mine: boolean, w?: Blow) { if (x.state === 'dead') return; x.hp -= n; if (x.hp <= 0) this.kill(x, w ?? null, mine ? '' : 'burn'); }
  private kill(x: Beast, w: Blow | null, how: '' | 'ice' | 'burn') {
    const R = x.rig, T = this.T; x.hp = 0; x.state = 'dead'; x.t = 0; x.mark.dead = true; x.proxy.state = 'down'; R.grip = false; R.want.rear = R.want.cut = R.want.jaw = R.want.fold = 0; R.want.puff = 0; this.voice(x, 'die');
    if (how === 'ice') { T?.shatter(R.pos, [0.6, 0.8, 0.9]); this.host.crunch(R.pos, 1); this.burst(x, w?.dir ?? UP, 3, true); this.host.died(x); return; }
    if (w) { R.vel.addScaledVector(w.dir, Math.min(9, (w.punch * 1.1) / Math.sqrt(STATS[x.kind].mass)) + 0.6); R.vel.y += 1.2; } x.spin.set(this.rng.range(-3, 3), this.rng.range(-1, 1), this.rng.range(-3, 3)).multiplyScalar(1 / Math.sqrt(STATS[x.kind].mass)); x.leak = 3;
    if (w && (w.how === 'blast' || w.damage > x.max * 0.7 || w.how === 'blade')) this.maim(x, w, true);
    if (x.kind === 'spitter' && w && this.soft(x, w.at) === 'soft' && how === '') {
      // It was under some pressure.
      R.ball(0, c); this.host.boom(c, 0.4); T?.blast(c, UP, 0.5); T?.mince(c, UP, R.plan.blood, 1.4); R.lost.add('sac'); for (const y of this.all) if (y !== x && y.state !== 'dead' && y.rig.pos.distanceTo(c) < 3.4) this.harm(y, 34, true); for (const f of this.host.foes()) if (f.pos.distanceTo(c) < 2.8) this.host.hurt(f, 10, c, null);
    }
    if (x.kind === 'mother') { R.ball(2, c); T?.mince(c, UP, R.plan.blood, 2.6); this.host.shake(R.pos, 2.4); for (const y of this.all) if (y.kind === 'skitter' && y.state !== 'dead') { y.burn = 0; this.harm(y, 999, true); } }
    this.host.died(x);
  }
  /** What that took off. */
  private maim(x: Beast, w: Blow, fatal = false) {
    if (!Tracers.gore || !this.T) return; const R = x.rig, big = w.how === 'blast' ? w.damage / 30 : w.damage / 45, live = R.names.filter((n) => !R.lost.has(n) && n !== 'body' && n !== 'neck');
    if (w.how === 'blast' && w.damage > x.max * 0.9 && x.kind !== 'mother' && x.kind !== 'ram') { this.burst(x, w.dir, 5); return; }
    let n = Math.min(live.length, Math.floor(big * (fatal ? 2.4 : 1.2) + this.rng.next())); live.sort((p, q) => this.where(x, p, a).distanceTo(w.at) - this.where(x, q, b).distanceTo(w.at));
    for (const p of live) { if (n-- <= 0) break; this.sever(x, p, a.copy(w.dir).multiplyScalar(2.5 + Math.min(5, w.punch * 0.4)).add(b.set(this.rng.range(-1, 1), this.rng.range(1, 3), this.rng.range(-1, 1)))); }
  }
  private where(x: Beast, name: string, out: V3) { return name.startsWith('leg') ? out.copy(x.rig.legs[+name.slice(3)]!.knee) : out.set(...x.rig.plan.parts[name]!).applyMatrix4(x.rig.m); }
  private sever(x: Beast, name: string, v: V3) {
    const R = x.rig; if (R.lost.has(name)) return; const k = x.kind, put = (id: string, m: THREE.Matrix4) => { const at = V(), q = new THREE.Quaternion(), s = V(); m.decompose(at, q, s); const long = id.endsWith(':up') || id.endsWith(':lo') || id.endsWith(':blade'), off = long ? V(0, -0.5, 0) : V(); if (long) at.add(a.set(0, 0.5 * s.y, 0).applyQuaternion(q)); this.gibs.push({ id, at, v: V().copy(v).multiplyScalar(this.rng.range(0.7, 1.2)), q, w: V(this.rng.range(-9, 9), this.rng.range(-9, 9), this.rng.range(-9, 9)), scale: s, off, r: long ? 0.05 + 0.03 * R.plan.ride : partSize(id) * R.size * 0.42, t: 0, coat: { ...R.coat, bright: 0.3, state: [0, R.coat.state[1], R.coat.state[2], 0.4] }, blood: R.plan.blood }); if (this.gibs.length > 60) this.gibs.shift(); };
    const vv = v.clone(); v = vv; if (name.startsWith('leg')) { const i = +name.slice(3); put(`${k}:up`, R.leg(i, false, m0).clone()); put(`${k}:${R.plan.legs[i]!.part ?? 'lo'}`, R.leg(i, true, m0).clone()); } else put(`${k}:${name}`, R.part(name, m0).clone());
    R.lost.add(name); this.where(x, name, c); this.T?.chunks(c, UP, 3, 2, R.plan.blood, 0.6 * R.size); this.host.crunch(c, 0.5);
  }
  /** All of it, everywhere. */
  private burst(x: Beast, dir: V3, force: number, clean = false) { const R = x.rig; for (const n of R.names) if (!R.lost.has(n) && n !== 'neck') this.sever(x, n, a.set(this.rng.range(-1, 1), this.rng.range(0.4, 1.4), this.rng.range(-1, 1)).addScaledVector(dir, 0.6).multiplyScalar(force)); R.lost.add('neck'); if (!clean) this.T?.mince(R.pos, dir, R.plan.blood, 0.6 + R.size * 0.5); x.leak = 0; }
  private lie(x: Beast, dt: number) {
    const R = x.rig; R.curl = Math.min(1, R.curl + dt * 0.9); const still = this.tumble(x, dt); this.skin(x); if (!still && x.t < 5) return;
    // Over onto its back, as is customary; the heavy ones simply stop.
    this.lair.normal(R.pos.x, R.pos.y, R.pos.z, n0); const flip = STATS[x.kind].mass < 5 && x.side > 0; R.up.lerp(b.copy(n0).multiplyScalar(flip ? -1 : 1).add(a.set(0.2, 0, 0.1)), damp(2.4, dt)).normalize(); x.spin.multiplyScalar(Math.exp(-dt * 5));
  }
  private bits(dt: number) {
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const g = this.gibs[i]!; g.t += dt; if (g.t > 40) { this.gibs.splice(i, 1); continue; } if (g.t > 1 && g.v.lengthSq() < 0.02) continue;
      g.v.y -= GRAVITY * dt; g.at.addScaledVector(g.v, dt); const l = this.lair.dist(g.at.x, g.at.y, g.at.z); if (l < g.r) { this.lair.normal(g.at.x, g.at.y, g.at.z, n0); g.at.addScaledVector(n0, g.r - l); const v = g.v.dot(n0); if (v < 0) { if (v < -2.5) this.T?.stain(g.at, n0, 0.1 + g.r * 0.4, g.blood, 1); g.v.addScaledVector(n0, -v * 1.35); } g.v.multiplyScalar(Math.exp(-dt * 6)); g.w.multiplyScalar(Math.exp(-dt * 8)); if (g.v.lengthSq() < 0.06) g.v.set(0, 0, 0); }
      const w = g.w.length(); if (w > 0.01) g.q.premultiply(q0.setFromAxisAngle(a.copy(g.w).divideScalar(w), w * dt));
    }
  }
  /** Where everything is. After `update`, once a frame. */
  draw(eye: V3) {
    const w = this.view; if (!w) return; w.begin(this.time);
    for (const x of this.all) if (x.rig.pos.distanceToSquared(eye) < (this.o.open ? 90 * 90 : x.aware >= 1 || x.kind === 'mother' ? 60 * 60 : 38 * 38)) x.rig.draw(w, this.lair);
    for (const g of this.gibs) { a.copy(g.off).multiply(g.scale).applyQuaternion(g.q).add(g.at); w.put(g.id, m0.compose(a, g.q, g.scale), g.coat); }
    for (const g of this.globs) { a.copy(g.v).normalize(); w.put(g.egg ? 'any:egg' : 'any:glob', m0.compose(g.p, q0.setFromUnitVectors(UP, a), b.setScalar(0.15 * g.size).setY(0.2 * g.size)), ACID); }
    for (const p of this.pools) w.put('any:puddle', m0.compose(p.p, q0.setFromUnitVectors(UP, p.n), b.set(p.r, 0.028, p.r).multiplyScalar(Math.min(1, p.t * 0.7) * Math.min(1, (4.6 - p.t) * 6 + 0.3))), ACID);
    w.end();
  }

  // ---- For weapons and friends

  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      let best = max, got: Beast | null = null, soft = false;
      for (const x of this.all) {
        const R = x.rig, l = R.kind === 'mother' ? 4.6 : 2.6 * R.size; if (x.state === 'dead' && R.lost.size > 4) continue; c.copy(R.pos).sub(from); const t = c.dot(dir); if (t < -l || t > best + l || c.lengthSq() - t * t > l * l) continue;
        for (let i = 0; i < R.plan.balls.length; i++) { const B = R.plan.balls[i]!; R.ball(i, c).sub(from); const s = c.dot(dir), r = B.r * R.size, h = r * r - (c.lengthSq() - s * s); if (h < 0) continue; const q = s - Math.sqrt(h); if (q < best && q > -r) { best = Math.max(0, q); got = x; soft = !!B.soft && x.kind !== 'skitter' && x.state !== 'dead'; } }
      }
      return got ? { d: best, head: soft && got.kind !== 'mother', t: this.target(got) } : null;
    },
    near: (at, r, out) => { for (const x of this.all) if (x.rig.pos.distanceTo(at) < r + x.mark.r + (x.kind === 'mother' ? 1 : 0) && !(x.state === 'dead' && x.rig.lost.size > 4)) out.push(this.target(x)); },
    noise: (at, loud) => this.noise(at, loud),
  };
  private target(x: Beast): Target { x.rig.ball(0, x.mark.mid); return x.mark; }
  /** The ones who are up and about, as friends see them: `pos` is where their feet would be, if they had two. */
  proxies(out: Guard[], to: (p: V3) => V3) { out.length = 0; for (const x of this.all) if (x.aware >= 1 && x.state !== 'dead') { x.proxy.pos.copy(to(x.rig.pos)); x.proxy.pos.y -= 1.05; out.push(x.proxy); } }
  dispose() { this.view?.dispose(); this.T?.dispose(); }
}
export { PLAN };
