import * as THREE from 'three';
import { saturate, type Rgb } from '../core/math';
import type { Life } from '../render/life';
import type { Gore } from '../render/gore';
import { Tracers } from '../render/tracers';
import type { World } from '../render/world';
import type { Elbows } from './elbows';
import { FATAL, GROWN, type Folk } from './falls';
import { GroundArena } from './firefight';
import type { Footing } from './footing';
import { PARTS, Wreck, type Limb } from './gore';
import type { Blow, Quarry, Target } from './munitions';
import type { People } from './people';
import type { Car } from './pileup';
import type { Patch } from './kerbside';
import type { Falls } from './falls';
import { Haul } from './haul';
import { RAG } from './ragdoll';
import type { Walker } from './walker';

/**
 * Everybody and everything that did not come for a fight: wildlife, people in the street or on a deck, parked cars.
 * Weapons see them as `Quarry`. It also keeps whatever they leave on the ground, since a car can do that to somebody too.
 */
export interface Outdoors { life: Life | null; people: People | null; pile: Pile; /** Soldiers by the thousand, footing axes. */ ranks?: Quarry | null }
/** Whatever keeps the fallen, and the cars where there are any: a street, or a deck. */
export interface Pile { readonly elbows?: Elbows; readonly patch: Patch; readonly falls: Falls; readonly cars: readonly Car[]; aim(from: THREE.Vector3, dir: THREE.Vector3, max: number): { d: number; c: Car } | null; shot(c: Car, at: THREE.Vector3, dv: THREE.Vector3, damage: number): void }
interface Hooks {
  /** What is about just now. */
  around(): Outdoors;
  /** Something of the player's went home. */
  onHit(down: boolean, head: boolean): void;
  /** A person was hurt, and whether that has put them out of it. */
  onPerson(down: boolean): void;
  /** Part of somebody is somewhere else now, so far off. */
  onSever(what: Limb | 'all', far: number): void;
  /** Something wet landed. */
  onFlop(far: number, speed: number): void;
  /** It has got on the player, `k` 0 to 1. */
  onSplash(k: number, rgb: Rgb): void;
  /** Something has died, or had the sense to pretend. */
  onGame(name: string, size: number): void;
  onThump(at: THREE.Vector3, speed: number): void;
  /** A creature has reached the player: planet axes. */
  onMaul(damage: number, dir: THREE.Vector3, shove: number): void;
}
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), UP = V().set(0, 1, 0);
const a = V(), b = V(), c = V(), d = V(), e = V(), seg = V();
const RIME: Rgb = [0.62, 0.8, 0.92], SOOT: Rgb = [0.018, 0.015, 0.013];
interface Mark extends Target { cold: number; burn: number; seen: number }

export class Bystanders implements Quarry {
  /** Where the fight is, if there is one. Its axes are the ones weapons talk in. */
  arena: GroundArena | null = null;
  /** Whatever else is out there to be hit: rocks, nests, machines. Same axes. */
  more: Quarry | null = null;
  private marks = new WeakMap<object, Mark>();
  private hot = new Set<{ f: Folk; m: Mark }>();
  /** What has been spilt, and axes to keep it in. */
  private mess: { on: Footing; axes: GroundArena; T: Tracers } | null = null;
  private time = 0;
  /** What everybody is standing on. */
  private on: Footing | null = null;
  private upAt(p: V3, out: V3) { return this.on ? this.on.up(p, out) : out.copy(p).normalize(); }
  /** For whoever hits something of their own that bleeds: `f` gets the mess, and the way into its axes. */
  spill(f: (T: Tracers, into: (p: V3) => V3) => void) { const M = this.mess; if (M) f(M.T, (p) => M.axes.inTo(p, V())); }
  private told = -9;
  private gore: { of: People; T: Tracers; g: Gore } | null = null;
  /** Where the player is, planet axes; and where their last footprint was, in the mess's. */
  private me = V(); private step = V(); private left = false;
  constructor(private world: World, private h: Hooks) {}

  /** Starts listening to somewhere's cars and animals. */
  listen(o: Outdoors) {
    const { falls, patch } = o.pile;
    falls.joints = (f, out) => {
      if (!this.h.around().people?.joints(f, out)) return false;
      for (let i = 0; i < RAG; i++) patch.to(a.fromArray(out, i * 3), a).toArray(out, i * 3);
      return true;
    };
    falls.onMess = (f, at, what, size) => {
      const T = this.mess?.T, p = this.h.around().people;
      if (!T || !p) return;
      this.mess!.axes.inTo(patch.out(at, a), a);
      if (what === 'thump') { T.dust(a, UP, Math.min(1, size / 9)); this.h.onThump(patch.out(at, b), size); if (f.hit && f.hit.leak > 0 && size > 3) T.stain(a, UP, 0.12 + 0.03 * Math.min(size, 9), p.blood(f), 1); }
      else if (what === 'drip') T.stain(a, UP, size, p.blood(f), 1);
      else T.stain(a, UP, size, p.blood(f), 0.12, 7);
    };
    falls.onHeal = (f) => { this.gore?.g.close(f); this.h.around().people?.heal(f); };
    if (o.life) {
      o.life.onMaul = (damage, dir, shove) => this.h.onMaul(damage, dir, shove);
      o.life.onDust = (p, size) => { if (this.mess) this.mess.T.dust(this.mess.axes.inTo(p, a), UP, size); };
      o.life.onSplat = (p, size) => { if (this.mess) this.mess.T.stain(this.mess.axes.inTo(p, a), UP, size, o.life!.blood, 0.4, 4); };
    }
  }

  /** What the player is pointing a gun at, system space, or null for a gun that is put away. Nobody aboard their own ship minds the captain's. */
  point(p: V3 | null, dir: V3) {
    const o = this.h.around(), P = o.people;
    if (!P) return;
    const S = P.street;
    // Running people fall over things.
    if (S) S.nerves.onTrip = (f, w) => { const { falls, patch } = o.pile; patch.dir(b.copy(w).multiplyScalar(5.2), b); falls.topple(f, b.x, b.z); };
    if (!p || !this.on || o.ranks) { P.menace = null; return; }
    this.on.toLocal(p, this.aimed.p); this.on.toLocal(a.copy(p).add(dir), this.aimed.d).sub(this.aimed.p).normalize(); P.menace = this.aimed;
  }
  /** Somebody being dragged about by the player. */
  readonly haul = new Haul();
  /** Who could be, from here. */
  heavy(w: Walker) { return this.haul.reach(w, this.h.around().pile); }
  seize(w: Walker) { const g = this.heavy(w); if (g) this.haul.grab(g, this.h.around().pile); return !!g; }
  /** False if they have just slipped out of the player's hands. */
  lug(dt: number, w: Walker | null) { const P = this.h.around().pile, ok = this.haul.update(dt, w, P); if (P.elbows) P.elbows.hauled = this.haul.who; return ok; }
  private aimed = { p: V(), d: V() };
  /** Once a frame, on foot and after the camera has settled. `feet` and `cam` in system space. */
  update(dt: number, time: number, on: Footing | null, feet: V3, cam: V3) {
    this.time = time;
    this.on = on;
    if (!on) { this.clear(); const P = this.h.around().people; if (P) P.menace = null; return; }
    let M = this.mess;
    if (M && (M.on !== on || (on.body && M.axes.pos.distanceToSquared(feet) > 700 * 700))) { this.clear(); M = null; }
    if (!M) {
      const T = new Tracers(this.world, on.body?.lit ?? this.world.self), axes = new GroundArena(on, feet);
      T.rich = 3;
      T.floor = (x, y, z) => axes.floor(x, y, z); T.wall = (p, dir, max) => axes.ray(p, dir, max);
      M = this.mess = { on, axes, T };
    }
    M.axes.stay();
    for (const g of [M.T.fx, M.T.solid]) { g.position.copy(M.axes.pos).sub(cam); g.quaternion.copy(M.axes.quat); g.updateMatrixWorld(); }
    const people = this.h.around().people;
    for (const x of this.hot) {
      const { f, m } = x;
      m.burn -= dt; m.cold = Math.max(0, m.cold - dt * 0.09);
      if (f.here <= 0 || (m.burn <= 0 && m.cold <= 0)) { this.hot.delete(x); people?.tint(f, SOOT, m.burn > -900 ? 0.35 : 0); continue; }
      if (m.burn > 0) { for (let i = 0; i < 2; i++) { this.part(f, Math.random(), a); M.T.flames(M.axes.inTo(a, a), dt, 1); } people?.tint(f, SOOT, 0.35); } else people?.tint(f, RIME, m.cold);
    }
    on.toLocal(feet, this.me);
    if (this.gore && (this.gore.of !== people || this.gore.T !== M.T)) this.gore = null;
    if (this.gore) {
      this.gore.g.update(dt);
      const at = M.axes.inTo(this.me, a), gone = Math.hypot(at.x - this.step.x, at.z - this.step.z);
      if (gone > 0.68) { if (gone < 3) this.gore.g.tread(this, at.clone(), b.copy(at).sub(this.step).setY(0).normalize().clone(), (this.left = !this.left)); this.step.copy(at); }
    }
    M.T.update(dt, time);
  }
  private butcher(people: People): Gore {
    const M = this.mess!;
    if (this.gore?.of !== people || this.gore.T !== M.T) {
      const g = people.spill(M.T, (p) => M.axes.inTo(p, p), (d) => M.axes.inDir(d, d));
      g.onFlop = (at, speed) => this.h.onFlop(M.axes.outTo(at, d).distanceTo(this.me), speed);
      this.gore = { of: people, T: M.T, g };
    }
    return this.gore.g;
  }
  clear() { this.gore = null; this.mess?.T.dispose(); this.mess = null; this.hot.clear(); }

  // ---- Who is where, planet axes

  private folk(): readonly Folk[] { return this.h.around().people?.folk ?? []; }
  /** Somewhere on a person, 0 at the hips to 1 at the head. */
  private part(f: Folk, k: number, out: V3): V3 {
    const h = f.hit, P = this.h.around().pile;
    if (h?.rag && P.falls.down.has(f)) { h.rag.at(0, out).lerp(h.rag.at(2, seg), k); return P.patch.out(out, out); }
    const at = h ? h.pos : f.p;
    return out.copy(at).addScaledVector(this.upAt(at, seg), (0.85 + 0.75 * k) * f.scale);
  }
  private mark(key: object, blow: (b: Blow) => void): Mark {
    let m = this.marks.get(key);
    if (!m) this.marks.set(key, (m = { key, mid: V(), r: 0.4, dead: false, cold: 0, burn: -999, seen: 0, blow }));
    m.seen = this.time;
    return m;
  }
  private person(f: Folk): Mark {
    const m = this.mark(f, (x) => this.hurt(f, m, x));
    this.arena!.inTo(this.part(f, 0.4, a), m.mid);
    m.dead = !!f.hit && f.hit.harm >= 60; m.soul = true;
    return m;
  }
  private car(k: Car): Mark {
    const P = this.h.around().pile, m = this.mark(k, (x) => {
      const p = P.patch.to(this.arena!.outTo(x.at, a), a).clone(), v = P.patch.dir(this.arena!.outDir(x.dir, b), b).multiplyScalar(x.punch).clone();
      if (x.how === 'cold') return;
      // Hovering things fall up very readily.
      if (x.how === 'lift') { v.set(0, 60, 0); p.set(k.body.x + 0.2, k.body.y, k.body.z + 0.3); }
      else if (x.how === 'pull') v.multiplyScalar(5);
      else if (x.how === 'blast' || x.how === 'shove') v.multiplyScalar(4.2);
      P.shot(k, x.how === 'pull' ? c.set(k.body.x, k.body.y + 0.1, k.body.z) : p, v, x.how === 'pull' ? 0 : x.damage);
      if (x.damage > 1) this.h.onHit(k.hp <= 0 && !k.blown, false);
    });
    this.arena!.inTo(P.patch.out(a.set(k.body.x, k.body.y, k.body.z), a), m.mid);
    m.r = 1.6; m.dead = k.blown || k.hp <= 0;
    return m;
  }
  private beast(who: object, p: V3, r: number, hurt: (damage: number, dir: V3, at: V3) => { name: string; size: number; down: boolean } | null): Mark {
    const m = this.mark(who, () => {}), life = this.h.around().life!;
    m.blow = (x) => {
      const dir = this.arena!.outDir(x.dir, V()), at = this.arena!.outTo(x.at, V());
      const w = hurt(x.damage + (x.how === 'shove' || x.how === 'blast' ? x.punch * 1.4 : 0), dir, at);
      if (!w) return;
      if (x.how !== 'pull') this.h.onHit(w.down && !m.dead, false);
      if (x.damage > 1.5 && x.how !== 'cold' && this.mess) {
        const M = this.mess, bad = saturate(x.damage / 60) * (x.how === 'fire' ? 0.15 : 1);
        M.T.bleed(M.axes.inTo(at, a), M.axes.inDir(dir, b), saturate(bad * (0.7 + Math.min(w.size, 4) * 0.15)), life.blood);
        if (x.how === 'fire') M.T.flames(M.axes.inTo(at, a), 0.1, 1.2);
      }
      if (w.down && !m.dead && this.mess && x.how !== 'cold' && x.how !== 'fire') { const M = this.mess, s = Math.min(w.size, 4); M.T.chunks(M.axes.inTo(at, a).clone(), M.axes.inDir(dir, b).clone(), Math.round(6 + 7 * s), 0.8 + 0.2 * s, life.blood, 0.9 + 0.35 * s); }
      if (w.down && !m.dead) { m.dead = true; this.h.onGame(w.name, w.size); }
    };
    m.foe = life.hunters.some((q) => q.w === who); m.soul = true;
    this.arena!.inTo(p, m.mid); m.r = r;
    return m;
  }

  /** Whatever keeps the fallen just now: a street, a deck. */
  get pile(): Pile { return this.h.around().pile; }

  // ---- For wheels

  /** Something heavy is going through at `at`, `hw` by `hl` metres each way from there, planet axes. People jump, or are thrown, and children always jump. Returns the weight of what it met, by its own reckoning. */
  way(at: V3, fwd: V3, vel: V3, hw: number, hl: number, met: (what: 'person' | 'beast', v: number, size: number, p: V3) => void) {
    const o = this.h.around(), P = o.pile, up = a.copy(at).normalize().clone(), v = vel.length(), go = v > 0.3 ? b.copy(vel).divideScalar(v).clone() : fwd.clone(), side = V().crossVectors(go, up).normalize(), F = V().crossVectors(up, V().crossVectors(fwd, up)).normalize(), R = V().crossVectors(F, up);
    for (const f of this.folk()) {
      if (f.here < 0.5 || f.hit?.gone) continue;
      const rel = c.copy(f.hit?.pos ?? f.p).sub(at), y = rel.dot(up); if (rel.lengthSq() > (8 + v * 1.4) ** 2 || Math.abs(y) > 2.4) continue;
      const x = rel.dot(R), z = rel.dot(F), r = 0.3 * f.scale, free = P.falls.free(f), dx = hw + r - Math.abs(x), dz = hl + r - Math.abs(z), child = f.scale < GROWN;
      if (dx > 0 && dz > 0) {
        if (!free && f.hit!.stage !== 'leap') {
          // Under the wheels: whatever is lying there goes along with them.
          const at2 = P.patch.to(at, V()), u = P.patch.dir(R, V()), w = P.patch.dir(F, V()), g = P.patch.dir(vel, V());
          P.elbows?.shunt(f, g.x, g.z, (px, pz, pr, out) => { const ex = (px - at2.x) * u.x + (pz - at2.z) * u.z, ez = (px - at2.x) * w.x + (pz - at2.z) * w.z, gx = hw + pr - Math.abs(ex), gz = hl + pr - Math.abs(ez); if (gx <= 0 || gz <= 0) return false; const s = gx < gz ? Math.sign(ex) : Math.sign(ez), k = gx < gz ? u : w; out.nx = k.x * s; out.nz = k.z * s; out.d = Math.min(gx, gz); return true; }, at2.y - 0.6, at2.y + 1);
          continue;
        }
        if (v > 3.2 && !child) { const k = Math.min(v, 14), w = P.patch.dir(d.copy(go).multiplyScalar(k * 0.75).addScaledVector(R, Math.sign(x) * 2).addScaledVector(up, 2.2 + k * 0.16), d); P.falls.throw(f, w.x, w.y, w.z, 3 + k * 0.15); met('person', v, 1, f.p); }
        else if (free) { const w = P.patch.dir(dx < dz ? d.copy(R).multiplyScalar(Math.sign(x) * dx) : d.copy(F).multiplyScalar(Math.sign(z) * dz), d); if (child && v > 1) P.falls.leap(f, w.x, w.z, 3.2); else P.falls.nudge(f, w.x, w.z); }
      } else if (free && v > 2.5) {
        const lat = rel.dot(side), soon = (rel.dot(go) - hl) / v;
        if (soon > -0.05 && soon < (child ? 1.5 : 0.95) && Math.abs(lat) < hw + (child ? 1.5 : 0.8)) { const w = P.patch.dir(d.copy(side).multiplyScalar(Math.sign(lat) || 1), d); P.falls.leap(f, w.x, w.z, child ? 3.4 : 2.7); }
      }
    }
    o.life?.within(at, hl + 2.5, (p, _gap, hurt, who, size) => {
      if ('mass' in who) return; // Anything on legs is solid, and has been seen to: beast-knock.ts.
      const rel = c.copy(p).sub(at), x = rel.dot(R), z = rel.dot(F), r = 0.25 + Math.min(size, 3) * 0.2; if (Math.abs(x) > hw + r || Math.abs(z) > hl + r || Math.abs(rel.dot(up)) > 2.6) return;
      const m = this.mark(who, () => {}); if (v < 3 || m.dead || this.time - m.burn < 0.7) return; m.burn = this.time;
      const w = hurt(v * 2.6, go.clone(), p.clone()); if (!w) return;
      if (w.down) { m.dead = true; this.h.onGame(w.name, w.size); }
      if (this.mess && v > 6) this.mess.T.bleed(this.mess.axes.inTo(p, a), this.mess.axes.inDir(go, b), saturate(v / 40), o.life!.blood);
      met('beast', v, w.size, p);
    });
  }
  /** Something loud: whatever lives here gives it room. */
  scare(at: V3, r: number) { this.h.around().life?.startle(at, r, 'horn'); }
  /** Whether something with a mark on it is one of these, and so already seen to by `way`. */
  knows(key: object) { return this.marks.has(key); }

  // ---- For weapons

  line(from: V3, dir: V3, max: number): { d: number; head: boolean; t: Target } | null {
    const A = this.arena;
    if (!A) return null;
    const o = this.h.around(), p = A.outTo(from, V()), v = A.outDir(dir, V());
    let best = max, got: (() => Target) | null = null, head = false;
    const l = o.life?.ray(p, v, best);
    if (l) { best = l.d; got = () => this.beast(l.who, l.p, l.r, l.hurt); }
    for (const f of this.folk()) {
      if (f.scale < GROWN || f.here < 0.5 || f.hit?.gone) continue;
      const near = d.copy(f.hit && o.pile.falls.down.has(f) ? f.hit.pos : f.p).sub(p), t = near.dot(v);
      if (t < -2 || t > best + 2 || near.addScaledVector(v, -t).lengthSq() > 9) continue;
      let hit: number | null = null, top = false;
      if (f.hit?.rag && o.pile.falls.down.has(f)) { hit = f.hit.rag.ray(o.pile.patch.to(p, a), o.pile.patch.dir(v, b), best); top = hit !== null && f.hit.rag.struck === 2; }
      else {
        // Body, then head.
        const feet = f.hit ? f.hit.pos : f.p, up = this.upAt(feet, c);
        hit = pill(p, v, a.copy(feet).addScaledVector(up, 0.25 * f.scale), up, 1.15 * f.scale * (f.tall ?? 1), 0.27 * f.scale, best);
        const h = pill(p, v, a.copy(feet).addScaledVector(up, 1.58 * f.scale * (f.tall ?? 1)), up, 0.08, 0.15 * f.scale, best);
        if (h !== null && (hit === null || h <= hit + 0.12)) { hit = h; top = true; }
      }
      if (hit !== null && hit < best) { best = hit; head = top; got = () => this.person(f); }
    }
    const k = o.pile.aim(o.pile.patch.to(p, a).clone(), o.pile.patch.dir(v, b).clone(), best);
    if (k) { best = k.d; head = false; got = () => this.car(k.c); }
    const s = o.ranks?.line(p, v, best);
    if (s && s.d < best) { best = s.d; head = s.head; got = () => this.soldier(s.t); }
    const m = this.more?.line(from, dir, best);
    if (m && m.d < best) return m;
    return got ? { d: best, head, t: got() } : null;
  }

  /** One of the ranks, turned from the footing's axes into the fight's. */
  private soldier(t: Target): Target {
    const A = this.arena!;
    return { key: t.key, mid: A.inTo(t.mid, V()), r: t.r, dead: t.dead, foe: t.foe, soul: t.soul, blow: (x) => t.blow({ ...x, at: A.outTo(x.at, V()), dir: A.outDir(x.dir, V()) }) };
  }
  near(at: V3, r: number, out: Target[]) {
    const A = this.arena;
    if (!A) return;
    this.more?.near(at, r, out);
    const o = this.h.around(), p = A.outTo(at, V()), ranks: Target[] = [];
    o.ranks?.near(p, r, ranks);
    for (const t of ranks) out.push(this.soldier(t));
    o.life?.within(p, r, (mid, _d, hurt, who, size) => out.push(this.beast(who, mid, size, hurt)));
    for (const f of this.folk()) {
      if (f.scale < GROWN || f.here < 0.5 || f.hit?.gone || (f.hit?.pos ?? f.p).distanceToSquared(p) > (r + 2.5) ** 2) continue;
      const m = this.person(f);
      if (m.mid.distanceTo(at) < r + m.r) out.push(m);
    }
    for (const k of o.pile.cars) { if (k.is === 'mine') continue; const m = this.car(k); if (m.mid.distanceTo(at) < r + m.r) out.push(m); }
  }

  noise(at: V3, loud: number) {
    this.more?.noise?.(at, loud);
    if (!this.arena || this.time - this.told < 1.6) return;
    this.told = this.time;
    const o = this.h.around(), p = this.arena.outTo(at, V());
    o.life?.startle(p, loud * 2.5); o.people?.scare(p, loud);
  }

  /** Somebody who was only out for bread. */
  private hurt(f: Folk, m: Mark, x: Blow) {
    const o = this.h.around(), P = o.pile, A = this.arena, people = o.people;
    if (!A || !people) return;
    const at = P.patch.to(A.outTo(x.at, a), V()), dir = P.patch.dir(A.outDir(x.dir, b), V());
    if (x.how === 'pull') { P.falls.tug(f, at, x.punch); return; }
    if (x.how === 'lift') { P.falls.strike(f, 4, at, dir.multiplyScalar(x.punch), 1.2); P.falls.lift(f, 3.4); this.h.onHit(false, false); return; }
    const wet = x.how === 'shot' || x.how === 'blade' || x.how === 'blast', broad = x.how === 'blast' || x.how === 'shove';
    if (x.how === 'cold') {
      m.cold = Math.min(1, m.cold + 0.12); this.warm(f, m);
      if (m.cold < 0.7) return;
    }
    if (x.how === 'fire') { m.burn = 2.8; this.warm(f, m); }
    const v = dir.clone().multiplyScalar(x.punch * (broad ? 1 : 0.85)), had = !!f.hit?.rag;
    // A shot to somebody standing takes them off their feet; the knees give either way.
    const alive = !f.hit?.dead || !P.falls.down.has(f), out = P.falls.strike(f, x.damage * (x.head ? 2 : 1), at, v, broad ? 1.3 : 0.32);
    if (!broad && !had) f.hit?.rag?.push(at, d.copy(dir).multiplyScalar(1.4).setY(-0.6), 1.1);
    if (wet && x.damage > 1 && this.mess) {
      const M = this.mess, bad = saturate(x.damage / 45), rgb = people.blood(f);
      M.T.bleed(M.axes.inTo(A.outTo(x.at, e), e), M.axes.inDir(A.outDir(x.dir, b), b), bad, rgb);
      if (Tracers.gore) people.wound(f, A.outTo(x.at, e), 0.07 + 0.15 * Math.sqrt(bad));
    }
    if (wet && x.damage > 1) this.maim(f, x, at, dir, alive, people);
    this.h.onHit(out, !!x.head); this.h.onPerson(out);
  }
  /** What that took off them. `at` and `dir` on the patch. */
  private maim(f: Folk, x: Blow, at: V3, dir: V3, alive: boolean, people: People) {
    const h = f.hit, P = this.h.around().pile, M = this.mess, A = this.arena!;
    if (!h?.rag || h.gone || !M || !Tracers.gore || f.scale < GROWN) return;
    const far = A.outTo(x.at, e).distanceTo(this.me), rgb = people.blood(f), g = this.butcher(people), out = P.patch.way(dir, V()), up = this.upAt(h.pos, V()), r = () => Math.random() * 2 - 1;
    if (far < 3.4 && x.damage > 12) this.h.onSplash(saturate((h.dead ? 0.75 : 0.3) * (1.25 - far / 4)), rgb);
    const w = (h.wreck ??= new Wreck()), off = w.hurt(h.rag.p, { at, damage: x.damage, how: x.how, head: !!x.head, fatal: h.dead && alive, dead: h.dead });
    const all = w.gone ? (['head', 'armR', 'armL', 'legR', 'legL'] as const).filter((l) => !w.off.has(l) || off.includes(l)) : off;
    for (const l of all) {
      const k = x.how === 'blast' ? 6.5 : x.how === 'blade' ? 2.4 : Math.min(5, 1.6 + x.damage * 0.03), burst = !w.gone && l === 'head' && x.how === 'shot' && x.damage > 24;
      const v = out.clone().addScaledVector(up, 0.6 + 0.25 * r()).add(c.set(r(), r(), r()).multiplyScalar(x.how === 'blast' ? 0.8 : 0.3)).multiplyScalar(k * (0.7 + 0.5 * Math.random()));
      if (!people.sever(g, f, l, v, burst)) { if (!w.gone) w.off.delete(l); continue; }
      h.rag.lose(PARTS[l].lost); h.dead = true; h.harm = Math.max(h.harm, FATAL); h.leak = 9;
      if (!w.gone) this.h.onSever(l, far);
    }
    if (!w.gone) return;
    h.gone = true; g.close(f);
    M.T.mince(M.axes.inTo(P.patch.out(h.rag.at(0, V()), V()), V()).add(c.set(0, 0.3, 0)), M.axes.inDir(out, V()), rgb, f.scale);
    this.h.onSever('all', far);
  }
  private warm(f: Folk, m: Mark) { for (const x of this.hot) if (x.f === f) return; this.hot.add({ f, m }); }
}

/** A line against an upright pill: how far along, or null. */
function pill(from: V3, dir: V3, foot: V3, up: V3, tall: number, r: number, max: number): number | null {
  const k = dir.dot(up), w = d.copy(from).sub(foot), h = w.dot(up), t0 = w.dot(dir), q = 1 - k * k;
  const s = Math.min(tall, Math.max(0, q > 1e-4 ? (h - k * t0) / q : 0)), t = s * k - t0;
  if (t < 0) return null;
  const m = w.addScaledVector(dir, t).addScaledVector(up, -s).lengthSq();
  if (m > r * r) return null;
  const at = Math.max(0, t - Math.sqrt(r * r - m));
  return at < max ? at : null;
}
