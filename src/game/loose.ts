import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import { patchLit, type LitUniforms } from '../render/lit';
import { propGeo, thingMat, tintMat } from '../render/things';
import type { World } from '../render/world';
import type { Table } from '../universe/items';
import { SMALL_ARM } from '../universe/smallarms';
import { Tracers } from '../render/tracers';
import type { Blow, Quarry, Target } from './munitions';
import { body, knock, tumble, under, wake, type Body, type Ground, type Shape } from './tumble';
import type { Walker } from './walker';

/**
 * Things that are not fixed to anything. They can be kicked by walking into them, picked up with X, carried, thrown, shot, blown
 * about, dropped off cliffs. To put some down anywhere:
 *
 *     c.touch.loose.set('crate', p, { owner: this });          // p: on the ground, in the axes the player walks in
 *     c.touch.loose.clear(this);                               // when the place goes away
 *
 * Out of doors those are planet axes, in a room the room's. `id` (any number that is always the same for the same thing) makes
 * a crate that has been broken stay broken. Everything set in a room goes when the player leaves it.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type LooseKind = 'crate' | 'barrel' | 'keg' | 'rock' | 'bone' | 'gourd' | 'ball' | 'tin' | 'cup' | 'limb';
export type Rap = 'wood' | 'metal' | 'drum' | 'stone' | 'soft' | 'china';
interface Make { name: string; shape: Shape; rap: Rap; /** Damage it can take, and the knock in m/s that finishes it. */ hp?: number; frail?: number; colour: Rgb }
const S = (form: Shape['form'], r: number, h: number, mass: number, bounce: number, grip: number): Shape => ({ form, r, h, mass, bounce, grip });
export const LOOSE: Record<LooseKind, Make> = {
  crate: { name: 'Crate', shape: S('box', 0.34, 0.34, 24, 0.18, 0.2), rap: 'metal', hp: 45, frail: 9.5, colour: [0.3, 0.27, 0.2] },
  barrel: { name: 'Barrel', shape: S('drum', 0.3, 0.45, 28, 0.3, 0.05), rap: 'drum', colour: [0.2, 0.2, 0.2] },
  keg: { name: 'Fuel keg', shape: S('drum', 0.28, 0.42, 26, 0.25, 0.05), rap: 'drum', hp: 16, frail: 10.5, colour: [0.42, 0.05, 0.03] },
  rock: { name: 'Rock', shape: S('ball', 0.22, 0.22, 9, 0.38, 0.16), rap: 'stone', colour: [0.3, 0.28, 0.26] },
  bone: { name: 'Bone', shape: S('drum', 0.07, 0.3, 2, 0.35, 0.2), rap: 'wood', colour: [0.56, 0.5, 0.38] },
  gourd: { name: 'Gourd', shape: S('ball', 0.16, 0.16, 3, 0.45, 0.12), rap: 'soft', hp: 10, frail: 13, colour: [0.6, 0.25, 0.04] },
  ball: { name: 'Ball', shape: S('ball', 0.16, 0.16, 0.6, 0.74, 0.045), rap: 'soft', colour: [0.6, 0.55, 0.5] },
  tin: { name: 'Tin', shape: S('drum', 0.05, 0.07, 0.5, 0.4, 0.06), rap: 'metal', colour: [0.4, 0.4, 0.4] },
  cup: { name: 'Cup', shape: S('drum', 0.045, 0.055, 0.25, 0.2, 0.1), rap: 'china', hp: 3, frail: 5, colour: [0.55, 0.52, 0.46] },
  limb: { name: 'Somebody’s arm', shape: S('drum', 0.06, 0.3, 3.5, 0.15, 0.6), rap: 'soft', colour: [0.3, 0.05, 0.04] },
};
/** The bone and the limb are drawn lying along x, and everything else standing up. */
const ALONG = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -Math.PI / 2), UP = V(0, 1, 0);
/** How fast a full throw sends it: an android can throw a crate, but not like a stone. */
export const throwSpeed = (mass: number, charge: number) => (3.5 + 14.5 * clamp(charge, 0, 1)) * Math.min(1, Math.sqrt(11 / (mass + 5)));
/** What being hit by it costs. */
export const throwHurt = (mass: number, speed: number) => (speed < 3 ? 0 : Math.min(75, Math.sqrt(0.5 * mass * speed * speed) * 1.1));

export interface LooseOpts { owner?: object; id?: number; turn?: number; tint?: Rgb; /** Which of a few versions. */ look?: number; scale?: number; /** What falls out when it breaks. */ table?: Table; tier?: 1 | 2 | 3; seed?: number; /** Not to be kicked: something it would be a pity to knock off its shelf. */ held?: boolean; onGrab?(t: LooseThing): void }
export interface LooseThing { kind: LooseKind; make: Make; b: Body; mesh: THREE.Mesh; o: LooseOpts; hp: number; fuse: number; gone: boolean; /** Seconds since it left the player's hand, or a boot. */ flown: number; struck: Set<object>; quiet: number; t: Target }

/** Somewhere things can be loose: a planet, a room, a deck. Sums are done in the axes of `parent`. */
class Stage {
  readonly list: LooseThing[] = [];
  readonly root = new THREE.Group();
  private bits: Bits;
  constructor(readonly key: object, readonly parent: THREE.Object3D, readonly world: World, readonly lit: LitUniforms, readonly under: Ground | null) { parent.add(this.root); this.bits = new Bits(this.root, lit); }
  break(t: LooseThing, up: V3) { const m = t.make; this.bits.burst(t.b.pos, t.b.vel, up, t.o.tint ?? m.colour, t.kind === 'cup' ? 9 : 22, m.shape.r * (t.kind === 'cup' ? 0.6 : 0.5)); }
  update(dt: number, g: number) { this.bits.update(dt, g); }
  dispose() { this.root.removeFromParent(); this.bits.dispose(); this.list.length = 0; }
}
/** What is left of something for a second or two. */
class Bits {
  private mesh: THREE.InstancedMesh; private all: { p: V3; v: V3; up: V3; q: THREE.Quaternion; w: V3; s: V3; age: number; c: THREE.Color; low: number }[] = [];
  constructor(root: THREE.Group, lit: LitUniforms) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8 }), lit), 60);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false; root.add(this.mesh);
  }
  burst(at: V3, vel: V3, up: V3, c: Rgb, n: number, size: number) {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.all.push({ p: V(r(), r(), r()).multiplyScalar(size * 2.4).add(at), v: V(r(), r(), r()).multiplyScalar(6).addScaledVector(up, 1.6).addScaledVector(vel, 0.4), up: up.clone(), q: new THREE.Quaternion().random(), w: V(r(), r(), r()).normalize(), s: V(0.3 + Math.random(), 0.12 + Math.random() * 0.2, 0.2 + Math.random() * 0.5).multiplyScalar(size), age: -Math.random() * 0.6, c: new THREE.Color(...c).multiplyScalar(0.55 + Math.random() * 0.7), low: -size * 1.6 });
    this.all.splice(0, Math.max(0, this.all.length - 60));
    const o = this.all[0]!; this.mesh.position.copy(o.p);
  }
  update(dt: number, g: number) {
    if (!this.all.length) { this.mesh.visible = false; return; }
    this.all = this.all.filter((b) => (b.age += dt) < 2.2);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), o = V(), at = this.mesh.position;
    this.all.forEach((b, i) => {
      b.v.addScaledVector(b.up, -g * dt); b.p.addScaledVector(b.v, dt); b.q.premultiply(q.setFromAxisAngle(b.w, dt * 9 * Math.max(0, 1 - Math.max(0, b.age))));
      M.compose(o.subVectors(b.p, at), b.q, s.copy(b.s).multiplyScalar(clamp((2.2 - b.age) * 1.6, 0, 1))); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, b.c);
    });
    this.mesh.count = this.all.length; this.mesh.visible = this.all.length > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

export interface LooseHooks {
  rap(kind: Rap, near: number, hard: number): void;
  /** Something blew up here, footing axes. */ bang(at: V3): void;
  /** What can be hit near a point, and the way back into the axes it speaks. */ around(at: V3, r: number): { list: Target[]; dir(d: V3): V3; at(p: V3): V3 } | null;
  /** It broke, and there was something in it. */ spill(t: LooseThing): void;
  taken(id: number): boolean; take(id: number): void;
}
const SIM = 70, SHOW = 170;
const D = V(), U = V(), P = V(), Q = V(), up2 = V(), hit = knock();

export class Loose {
  /** Whoever is on one of these is the player. */
  private out: Stage | null = null; private room: Stage | null = null;
  /** What is in the player's hands, if anything. */
  held: LooseThing | null = null;
  /** The one thing that must not be asked whether it is standing on itself. */
  private me: LooseThing | null = null;
  constructor(private world: World, private h: LooseHooks) {}

  // ---- Stages

  /** Out of doors on a world. */
  open(key: object, parent: THREE.Object3D, lit: LitUniforms, ground: Ground) { this.far(); this.out = new Stage(key, parent, this.world, lit, ground); }
  far() { this.close(); if (this.held) this.held = null; this.out?.dispose(); this.out = null; }
  /** Under a roof: a room, a station, the player's own ship. */
  enter(key: object, parent: THREE.Object3D) { if (this.room?.key === key) return; this.close(); this.held = null; this.room = new Stage(key, parent, this.world, this.world.self, null); }
  close() { if (!this.room) return; if (this.held && this.room.list.includes(this.held)) this.held = null; this.room.dispose(); this.room = null; }
  get roomKey() { return this.room?.key ?? null; }
  private get stage() { return this.room ?? this.out; }
  get list(): readonly LooseThing[] { return this.stage?.list ?? []; }

  // ---- Coming and going

  /** Puts something down on the ground at `p`. Null if it has been broken before. */
  set(kind: LooseKind, p: V3, o: LooseOpts = {}, up = this.up(p)): LooseThing | null {
    const S = this.stage;
    if (!S || (o.id !== undefined && this.h.taken(o.id))) return null;
    const t = this.make(S, kind, p, o), b = t.b;
    b.quat.setFromUnitVectors(UP, up).multiply(new THREE.Quaternion().setFromAxisAngle(UP, o.turn ?? 0));
    if (kind === 'bone' || kind === 'limb') b.quat.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2));
    b.pos.copy(p).addScaledVector(up, under(b, up)); b.still = true;
    this.show(t);
    return t;
  }
  /** Lets go of something in the air, moving. */
  toss(kind: LooseKind, p: V3, v: V3, o: LooseOpts = {}): LooseThing | null {
    const S = this.stage;
    if (!S) return null;
    const t = this.make(S, kind, p, o);
    t.b.vel.copy(v); t.b.quat.random(); t.b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(8);
    return t;
  }
  private up(p: V3) { return this.room ? UP.clone() : p.clone().normalize(); }
  private make(S: Stage, kind: LooseKind, p: V3, o: LooseOpts): LooseThing {
    const make = LOOSE[kind], z = o.scale ?? 1, s = make.shape, shape = z === 1 ? s : { ...s, r: s.r * z, h: s.h * z, mass: s.mass * z ** 3 };
    const mesh = new THREE.Mesh(propGeo(kind, o.look ?? 0), o.tint ? tintMat(this.world, S.lit, o.tint) : thingMat(this.world, S.lit).mat);
    mesh.scale.setScalar(z); mesh.castShadow = mesh.receiveShadow = true; S.root.add(mesh);
    const b = body(shape, p), t: LooseThing = { kind, make, b, mesh, o, hp: make.hp ?? Infinity, fuse: -1, gone: false, flown: 99, struck: new Set(), quiet: 0, t: null as never };
    // The heavy ones count as ground, so a blast has to see the lid: the middle is out of sight inside itself.
    const lid = V(), over = (q: V3) => lid.copy(q).addScaledVector(U.copy(this.up(q)), under(b, U) + 0.2); t.t = { key: t, get mid() { return shape.mass < 16 ? b.pos : over(b.pos); }, r: shape.r * 1.25, get dead() { return t.gone; }, blow: (x) => this.blow(t, x) };
    S.list.push(t);
    return t;
  }
  remove(t: LooseThing) {
    if (this.held === t) this.held = null;
    t.gone = true; t.mesh.removeFromParent();
    for (const S of [this.room, this.out]) { const i = S?.list.indexOf(t) ?? -1; if (i >= 0) S!.list.splice(i, 1); }
  }
  /** Everything somebody put there. What has been carried a long way off stays where it was left. */
  clear(owner: object, keepFrom?: V3, far = 120) { for (const S of [this.room, this.out]) for (const t of [...(S?.list ?? [])]) if (t.o.owner === owner && t !== this.held) { if (keepFrom && t.b.pos.distanceTo(keepFrom) > far) t.o.owner = undefined; else this.remove(t); } }

  // ---- Being hit

  private blow(t: LooseThing, x: Blow) {
    if (t === this.held) return;
    const b = t.b;
    this.nudge(t);
    if (x.how === 'lift') b.vel.addScaledVector(U.copy(this.up(b.pos)), 5);
    else b.vel.addScaledVector(x.dir, clamp((x.punch * 9 + x.damage * 0.5) / (b.shape.mass + 6), 0, 22) * (x.how === 'pull' ? -1 : 1));
    if (x.how === 'blast') b.vel.addScaledVector(this.up(b.pos), Math.min(6, 60 / (b.shape.mass + 6)));
    b.spin.addScaledVector(D.crossVectors(this.up(b.pos), x.dir), clamp(x.punch * 1.4, 0, 14));
    this.h.rap(t.make.rap, 1, 5);
    this.hurt(t, x.how === 'cold' || x.how === 'pull' ? 0 : x.damage + (x.how === 'blast' ? 10 : 0), x.how === 'blast');
  }
  private hurt(t: LooseThing, n: number, soon = false) { if (t.hp === Infinity || t.gone) return; t.hp -= n; if (t.hp > 0) return; if (t.kind === 'keg') { if (t.fuse < 0) t.fuse = soon ? 0.12 + Math.random() * 0.12 : 0; } else this.smash(t); }
  smash(t: LooseThing) {
    if (t.gone) return;
    const S = this.stage;
    S?.break(t, this.up(t.b.pos));
    if (t.o.id !== undefined) this.h.take(t.o.id);
    this.remove(t);
    this.h.rap(t.make.rap, 1, 14);
    this.h.spill(t);
  }
  nudge(t: LooseThing) { wake(t.b); }
  /** A push for everything round a point: a geyser, a door, a bad landing. */
  gust(at: V3, r: number, v: V3) { for (const t of this.list) if (t !== this.held && t.b.pos.distanceTo(at) < r) { wake(t.b); t.b.vel.addScaledVector(v, Math.min(1, 14 / (t.b.shape.mass + 4))); t.b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9); } }

  // ---- Hands

  /** What X would pick up. */
  reach(w: Walker): LooseThing | null {
    let best: LooseThing | null = null, bs = 1.1;
    const up = w.on.up(w.pos, U);
    for (const t of this.list) {
      D.subVectors(t.b.pos, w.pos); const y = D.dot(up); D.addScaledVector(up, -y); const d = D.length() - t.b.shape.r;
      if (d > 1.7 || y < -1 || y > 2.2 || t.fuse >= 0) continue;
      const s = d / 1.7 + (1 - Math.max(D.normalize().dot(w.look), D.dot(w.facing))) * 0.7;
      if (s < bs) { bs = s; best = t; }
    }
    return best;
  }
  grab(t: LooseThing) { this.held = t; t.b.still = false; t.b.vel.set(0, 0, 0); t.b.spin.set(0, 0, 0); t.struck.clear(); t.o.held = false; t.o.onGrab?.(t); }
  /** Lets go, at whatever speed. */
  release(v: V3, spin: V3 | null = null, thrown = false) { const t = this.held; if (!t) return; this.held = null; t.b.vel.copy(v); if (spin) t.b.spin.copy(spin); wake(t.b); t.flown = thrown ? 0 : 99; t.struck.clear(); }

  // ---- Every frame

  /** `w` null while the player is not on foot: then nothing moves, and nobody is there to mind, unless they are riding something, `at`. */
  update(dt: number, w: Walker | null, at: V3 | undefined = w?.pos) {
    const S = this.stage;
    if (!S || dt <= 0) return;
    const g: Ground | null = w?.on ?? S.under;
    if (!g) return;
    S.update(dt, g.gravity);
    for (const t of [...S.list]) {
      const b = t.b, d = at ? b.pos.distanceTo(at) : 999;
      t.mesh.visible = d < SHOW || !b.still;
      if (t.fuse >= 0 && (t.fuse -= dt) < 0 && !t.gone) { const p = b.pos.clone(); if (t.o.id !== undefined) this.h.take(t.o.id); S.break(t, this.up(p)); this.remove(t); this.h.bang(p); continue; }
      if (t === this.held || d > (b.still ? SIM : SIM * 5)) continue; // something thrown is seen to the end of it
      t.flown += dt; t.quiet -= dt;
      if (w && d < 2.6 && !t.o.held) this.boot(t, w, dt);
      if (b.still) continue;
      this.me = t; tumble(b, g, dt, hit); this.me = null;
      if (b.pos.x !== b.pos.x) { this.remove(t); continue; }
      const sp = hit.speed;
      if (sp > 0.7 && t.quiet <= 0) { this.h.rap(t.make.rap, 1 / (1 + d / 12), sp); t.quiet = 0.07; }
      if (t.make.frail && sp > t.make.frail) { this.hurt(t, 99); if (t.gone) continue; }
      if (t.flown < 6 && !b.still) this.strike(t);
      this.meet(t, S);
      this.show(t);
    }
  }
  private show(t: LooseThing) { t.mesh.position.copy(t.b.pos); t.mesh.quaternion.copy(t.b.quat); if (t.kind === 'bone' || t.kind === 'limb') t.mesh.quaternion.multiply(ALONG); }
  /** Where something is in the hands: feet and which way they are turned, footing axes. */
  carry(at: V3, quat: THREE.Quaternion, dt: number) { const t = this.held; if (!t) return; t.b.pos.lerp(at, Math.min(1, dt * 22)); if (t.b.pos.distanceTo(at) > 1.5) t.b.pos.copy(at); t.b.quat.slerp(quat, damp(12, dt)); this.show(t); t.mesh.visible = true; }

  /** Walked into. Light things go flying, and heavy ones go nowhere much. */
  private boot(t: LooseThing, w: Walker, dt: number) {
    const b = t.b, up = w.on.up(w.pos, U), s = b.shape;
    D.subVectors(b.pos, w.pos); const y = D.dot(up); D.addScaledVector(up, -y);
    const reach = 0.3 + s.r, d = D.length(), top = y + under(b, up);
    if (d > reach || y > 1.7 || top < 0.14 && s.mass > 12 || y < -0.4) return;
    if (d > 1e-3) D.divideScalar(d); else D.copy(w.facing);
    P.copy(w.vel).addScaledVector(up, -w.vel.dot(up)); const v = P.length(), into = P.dot(D);
    if (s.mass < 16) {
      if (v < 0.7 || into < 0.2 || (!b.still && b.vel.dot(D) > into * 1.1)) return;
      wake(b); const soft = 1 / (1 + s.mass * 0.05);
      b.vel.copy(P).multiplyScalar(1.25 * soft).addScaledVector(D, 0.6 + v * 0.35 * soft).addScaledVector(up, (0.5 + v * 0.3) * soft);
      t.flown = v > 6 ? 0 : 99; t.struck.clear();
      if (t.quiet <= 0) { this.h.rap(t.make.rap, 0.8, 1.5 + v * 0.5); t.quiet = 0.2; }
    } else if (top > 0.45) {
      const h = w.on.height(w.pos); w.pos.addScaledVector(D, d - reach); w.on.setHeight(w.pos, h);
      if (into > 0) { w.vel.addScaledVector(D, -into); if (into > 2) { wake(b); const k = Math.min(1, 9 / s.mass); b.vel.addScaledVector(D, Math.max(0, into * k - b.vel.dot(D)) * Math.min(1, dt * 14)); } }
    }
  }
  /** Something that was thrown, and what it has hit. */
  private strike(t: LooseThing) {
    const b = t.b, v = b.vel.length();
    if (v < 4) return;
    const A = this.h.around(b.pos, b.shape.r + 0.25);
    if (!A) return;
    for (const q of A.list) {
      if (q.key === t || q.dead || t.struck.has(q.key) || (q.key as { b?: unknown }).b instanceof Object && 'make' in q.key) continue;
      t.struck.add(q.key);
      const dir = Q.copy(b.vel).divideScalar(v).clone();
      q.blow({ damage: throwHurt(b.shape.mass, v), dir: A.dir(dir), at: A.at(b.pos), punch: Math.min(11, 1.5 + Math.sqrt(b.shape.mass) * v * 0.12), how: 'shove', arm: SMALL_ARM.shove });
      this.h.rap(t.make.rap, 1, v);
      b.vel.multiplyScalar(-0.25).addScaledVector(this.up(b.pos), 1.2);
      if (t.make.frail && v > t.make.frail * 0.7) this.hurt(t, 99);
      return;
    }
  }
  /** One loose thing against another. */
  private meet(t: LooseThing, S: Stage) {
    const b = t.b, r = b.shape.r;
    for (const o of S.list) {
      if (o === t || o === this.held) continue;
      const c = o.b, reach = (r + c.shape.r) * 1.02;
      if (Math.abs(b.pos.x - c.pos.x) > reach || Math.abs(b.pos.y - c.pos.y) > reach) continue;
      D.subVectors(b.pos, c.pos); const d = D.length();
      if (d > reach || d < 1e-4) continue;
      D.divideScalar(d);
      const up = up2.copy(this.up(b.pos)); if (Math.abs(D.dot(up)) > 0.8) continue;
      const m = b.shape.mass, n = c.shape.mass, into = -P.subVectors(b.vel, c.vel).dot(D);
      b.pos.addScaledVector(D, (reach - d) * (n / (m + n)));
      if (into <= 0.05) continue;
      const j = (1.35 * into) / (1 / m + 1 / n);
      b.vel.addScaledVector(D, j / m); if (j / n > 0.25) { wake(c); c.vel.addScaledVector(D, -j / n); if (t.flown < 6) o.flown = Math.min(o.flown, t.flown); }
      if (into > 1.2 && t.quiet <= 0) { this.h.rap(o.make.rap, 0.8, into); t.quiet = 0.08; }
      if (o.make.frail && into > o.make.frail) this.hurt(o, 99);
    }
  }

  // ---- For the ground and the weapons

  /** Out of doors, crates are for standing on. Planet axes, and measured from the middle of the planet. */
  floor(p: V3): number {
    const S = this.out;
    if (!S || this.room) return -Infinity;
    let f = -Infinity; const R = p.length();
    for (const t of S.list) {
      const b = t.b, r = b.shape.r;
      if (t === this.me || t === this.held || !b.still || b.shape.mass < 16 || Math.abs(p.x - b.pos.x) > 1.4 || Math.abs(p.y - b.pos.y) > 1.4 || Math.abs(p.z - b.pos.z) > 1.4) continue;
      U.copy(b.pos).normalize(); const y = b.pos.length(), top = y + under(b, U);
      P.copy(p).addScaledVector(U, y - R).sub(b.pos);
      if (P.length() < r * 1.05 && top < R + 0.4) f = Math.max(f, top);
    }
    return f;
  }
  /** In the axes the player walks in. Whoever has a fight on turns them into its own. */
  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      let best: { d: number; head: boolean; t: Target } | null = null;
      for (const t of this.list) {
        if (t === this.held) continue;
        D.subVectors(t.b.pos, from); const k = D.dot(dir), r = Math.max(0.1, t.b.shape.r * 1.1);
        if (k < 0 || k > (best?.d ?? max) + r) continue;
        const off = D.lengthSq() - k * k;
        if (off < r * r) { const d = k - Math.sqrt(r * r - off); if (d > 0 && d < (best?.d ?? max)) best = { d, head: false, t: t.t }; }
      }
      return best;
    },
    near: (at, r, out) => { for (const t of this.list) if (t !== this.held && t.b.pos.distanceTo(at) < r + t.b.shape.r) out.push(t.t); },
  };
}
/** A few things for a site to have standing about. Nobody tidies up after an expedition. */
export function litter(L: Loose, owner: object, seed: number, n: number, place: (i: number) => V3 | null, kinds: readonly LooseKind[], o: LooseOpts = {}) {
  for (let i = 0; i < n; i++) {
    const k = kinds[hash32(seed, i, 7) % kinds.length]!;
    if (k === 'limb' && !Tracers.gore) continue;
    const p = place(i); if (p) L.set(k, p, { owner, id: k === 'crate' || k === 'keg' ? hash32(seed, i, 0x100) : undefined, look: hash32(seed, i, 9), turn: hash32(seed, i, 3) % 7, seed: hash32(seed, i, 5), table: k === 'crate' ? 'crate' : undefined, tier: 1, ...o });
  }
}
