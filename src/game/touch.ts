import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { itemGeo, thingMat } from '../render/things';
import { Floating } from '../render/stationkit';
import type { PlanetBody } from '../render/planet';
import { RoomDeck } from '../render/roomdeck';
import type { Deck } from '../render/flagship';
import { RingView } from '../ui/lockring';
import { SMALL_ARM } from '../universe/smallarms';
import type { Loot } from '../universe/items';
import type { CityLayout } from '../universe/citylayout';
import type { Town } from './streetwise';
import type { Act, Ctx } from './field';
import type { Footing } from './footing';
import { Ring } from './lockring';
import { Loose, throwSpeed, type LooseThing } from './loose';
import type { Target } from './munitions';
import type { Touched } from './touched';
import type { Walker } from './walker';

/**
 * Claude's hands, when there is no gun in them: X picks things up, the left button throws them, E works a lock. It also owns
 * everything loose (`loose`), what comes flying out of boxes (`pop`), charges stuck to things (`charge`) and what to do on a
 * station or on board, where there is no `Field` to ask. `c.touch` from anywhere.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), U = V(), QI = new THREE.Quaternion();
export interface Hooks {
  walker(): Walker | null; force(t: number | null, label: string): void;
  /** The streets the player is in, if any. */ layout(): CityLayout | null; pay(n: number): void;
  /** Somebody within reach of a point, system space, and what they would say. */ person(at: V3, reach: number): { line(said: string): void } | null;
}
interface LockJob { name: string; seed: number; hard: number; pos: V3; won(): void; /** Without it, a charge is not something to try here. */ blown?(): void; lost?(): void }
interface Flying { mesh: THREE.Mesh; v: V3; age: number; wait: number }
interface Fuse { mesh: THREE.Mesh; at: V3; t: number; then(): void; beep: number }
/** What is fitted to a deck and can be used: made when the player comes in. */
export interface Fittings { update(dt: number, w: Walker): void; acts(feet: V3): Act[]; dispose(): void }
const OUCH = ['Do you mind', 'That was a person. I am a person', 'Put it down. Slowly. No, not there', 'I will remember that, and I have a very good memory for shoes', 'In my day we handed things to people'];

export class Touch {
  readonly loose: Loose;
  /** What E would do, where Field does not reach. */
  act: Act | null = null;
  /** Set by the game: what is fitted on a deck. */
  fit: (deck: Deck, parent: THREE.Object3D) => Fittings | null = () => null;
  private fittings: Fittings | null = null; private float: Floating | null = null;
  private ring: Ring | null = null; private lock: LockJob | null = null; private view: RingView | null = null; private still = 0;
  private flying: Flying[] = []; private fuses: Fuse[] = [];
  private wind = -1; private stage: object | null = null; private said = 0;
  private lit = 0; private lampE: PlanetBody['lamps'][number] | null = null; private lampOn: PlanetBody | null = null;
  /** Where the player is sitting, and how they stood before. */
  seat: { pos: V3; face: V3; low: number } | null = null;
  constructor(private c: Ctx, readonly touched: Touched, private h: Hooks) {
    this.loose = new Loose(c.world, {
      rap: (k, near, hard) => c.audio.rap(k, near, hard), taken: (id) => touched.taken(id), take: (id) => touched.take(id),
      bang: (at) => this.bang(at),
      around: (at, r) => this.around(at, r),
      spill: (t) => { if (!t.o.table) return; const l = c.loot({ seed: t.o.seed ?? 1, tier: t.o.tier ?? 1 }, t.o.table, 31, `Out of the ${t.make.name.toLowerCase()}`); this.pop(l, t.b.pos.clone(), h.walker()?.on.up(t.b.pos, V()) ?? V(0, 1, 0)); },
    });
  }
  private get w() { return this.h.walker(); }
  get busy() { return !!this.ring; }

  // ---- Where the player is

  open(b: PlanetBody, ground: Footing) { this.loose.open(b, b.group, b.lit, ground); }
  far() { this.stop(); this.dark(); for (const f of this.flying) f.mesh.removeFromParent(); this.flying = []; for (const f of this.fuses) f.mesh.removeFromParent(); this.fuses = []; this.loose.far(); }
  /** Keeps up with which deck the player is on. */
  private place(w: Walker | null) {
    const d = w?.on.station ?? null;
    if (d !== this.stage) {
      this.stage = d; this.stop(); this.seat = null;
      this.fittings?.dispose(); this.fittings = null; this.loose.close(); this.float?.removeFromParent(); this.float = null; this.act = null;
      if (d) {
        let parent: THREE.Object3D;
        if (d instanceof RoomDeck) parent = d.group; else { this.float = new Floating(this.c.world, d.pos); this.c.world.scene.add(this.float); parent = this.float; }
        this.loose.enter(d, parent);
        this.fittings = this.fit(d, parent);
      }
    }
    if (d) this.float?.quaternion.copy(d.quat);
  }

  // ---- Fights, such as there are

  private fight(w: Walker) { const A = this.c.armed; return w.on.body ? A.open(w) : A.fight; }
  private around(at: V3, r: number): { list: Target[]; dir(d: V3): V3; at(p: V3): V3 } | null {
    const w = this.w;
    if (!w) return null;
    const on = w.on, sys = (p: V3) => p.clone().applyQuaternion(on.quat).add(on.pos), f = this.fight(w);
    if (f) return { list: f.near(f.toLocal(sys(at), V()), r), dir: (d) => f.dirToLocal(d.clone().applyQuaternion(on.quat), V()), at: (p) => f.toLocal(sys(p), V()) };
    const who = this.h.person(sys(at).addScaledVector(U.copy(on.up(at, U)).applyQuaternion(on.quat), -0.9), 0.75);
    if (!who) return null;
    return { list: [{ key: who, mid: at, r: 0.5, dead: false, blow: () => { who.line(OUCH[this.said++ % OUCH.length]!); } }], dir: (d) => d, at: (p) => p };
  }
  private bang(at: V3) {
    const w = this.w;
    if (!w) return;
    const f = this.fight(w), on = w.on, L = SMALL_ARM.lobber;
    if (!f) { this.c.audio.boom(18, 1); this.c.shake(0.8); return; }
    const p = f.toLocal(at.clone().applyQuaternion(on.quat).add(on.pos), V()), up = f.dirToLocal(on.up(at, V()).applyQuaternion(on.quat), V());
    f.munitions.burst(L, p.addScaledVector(up, 0.5), up, 5.2, 95, 11, 1.5);
  }
  /** Sticks a blasting charge to something. */
  charge(at: V3, then: () => void) {
    const c = this.c;
    if (!c.pack.take('bomb')) { c.say('You have no blasting charges', 'Look for them in crates.', true); then(); return; }
    this.fuses.push({ mesh: this.item('bomb', at), at: at.clone(), t: 3.4, then, beep: 0 });
    c.audio.click(0.5); c.say('Charge set: 3 seconds', 'Get away from it.');
  }

  // ---- Things in the air

  private item(id: string, at: V3) {
    const w = this.w!, body = w.on.body, m = new THREE.Mesh(itemGeo(id), thingMat(this.c.world, body ? body.lit : this.c.world.self).mat);
    m.position.copy(at); m.quaternion.setFromUnitVectors(V(0, 1, 0), w.on.up(at, V()));
    (body ? body.group : this.float ?? (w.on.station as RoomDeck).group).add(m);
    return m;
  }
  /** What was in it comes out and finds its own way into the pack. It is already counted: this is only for looking at. */
  pop(l: { items: Loot['items'] }, from: V3, way: V3) {
    const w = this.w;
    if (!w) return;
    const ids = l.items.flatMap((i) => Array.from({ length: Math.min(3, i.n) }, () => i.id)).slice(0, 9), g = w.on.gravity;
    ids.forEach((id, i) => {
      const a = (i / Math.max(1, ids.length)) * 6.28 + 0.6, up = w.on.up(from, V()), e = V(0.3, 1, 0.2).cross(up).normalize(), f = up.clone().cross(e), m = this.item(id, from);
      m.visible = false;
      this.flying.push({ mesh: m, v: way.clone().multiplyScalar(2.1 + Math.sqrt(g) * 0.55).addScaledVector(e, Math.cos(a) * 0.9).addScaledVector(f, Math.sin(a) * 0.9), age: -i * 0.09, wait: 0.75 + i * 0.05 });
    });
  }
  /** One thing, straight from the ground. */
  gather(id: string, from: V3) { if (!this.w) return; this.flying.push({ mesh: this.item(id, from), v: this.w.on.up(from, V()).multiplyScalar(2.2), age: 0, wait: 0.16 }); }
  private fly(dt: number, w: Walker | null) {
    for (const f of this.fuses) {
      f.t -= dt; f.beep -= dt;
      if (f.beep <= 0) { f.beep = Math.max(0.09, f.t * 0.2); this.c.audio.click(1); }
      if (f.t <= 0) { f.mesh.removeFromParent(); this.bang(f.at); f.then(); }
    }
    this.fuses = this.fuses.filter((f) => f.t > 0);
    if (!this.flying.length) return;
    const chest = w ? D.copy(w.pos).addScaledVector(w.on.up(w.pos, U), 1.05) : null;
    this.flying = this.flying.filter((f) => {
      f.age += dt; if (f.age < 0) return true;
      f.mesh.visible = true;
      if (!chest || !f.mesh.parent) { f.mesh.removeFromParent(); return false; }
      const d = f.mesh.position.distanceTo(chest);
      if (f.age < f.wait) f.v.addScaledVector(U, -Math.max(3, w!.on.gravity) * dt * 0.6);
      else { const k = (f.age - f.wait) * 26 + 3; f.v.lerp(V().copy(chest).sub(f.mesh.position).normalize().multiplyScalar(k), damp(9, dt)); if (d < 0.35 || f.age > 4) { f.mesh.removeFromParent(); this.c.audio.pocket(); return false; } f.mesh.scale.setScalar(clamp(d / 1.1, 0.25, 1)); }
      f.mesh.position.addScaledVector(f.v, dt); f.mesh.rotateY(dt * 5); f.mesh.rotateX(dt * 2);
      return true;
    });
  }

  // ---- Other people, and their things

  purse() { return this.c.deals.p.credits; }
  pay(n: number) { this.h.pay(Math.min(n, this.purse())); }
  /** Somebody near enough to see what the player is up to. */
  witness(reach: number) { const w = this.w; return w ? this.h.person(w.world(V()), reach) : null; }
  town(): Town | null { const layout = this.w?.on.body ? this.h.layout() : null; return layout && { layout, purse: () => this.purse(), pay: (n) => this.pay(n), witness: (r) => this.witness(r) }; }
  /** Helped themselves, and were seen. Nothing changes hands but money. */
  caught(who: { line(said: string): void }, said: string) {
    if (this.w?.on.body && this.c.law.town) { who.line(said); this.c.audio.deny(); this.c.law.report('theft', this.w.pos); return; }
    const fine = Math.min(this.purse(), 45 + 30 * Math.min(4, this.nicked++)); who.line(said); this.c.audio.deny();
    if (fine > 0) this.pay(fine);
    this.c.say(fine > 0 ? `Fined ${fine} credits` : 'No fine: you have no credits', 'Somebody saw you stealing.', true);
  }
  private nicked = 0;
  /** On the floor, a little way ahead of the player. */
  front(d: number): V3 { const w = this.w; if (!w) return V(); const p = V().copy(w.pos).addScaledVector(w.facing, d), f = w.on.floor(p); if (f === -Infinity) return w.pos.clone(); w.on.setHeight(p, f); return p; }

  // ---- Small pleasures

  /** Eats a lamp berry. They glow until eaten, and for a while afterwards. */
  berry(): boolean {
    const c = this.c, w = this.w;
    if (!w || !c.pack.take('berry')) return false;
    const k = c.armed.kit; k.hull = Math.min(100, k.hull + 12); w.fuel = 1; this.lit = 40;
    c.audio.munch(); c.say('Ate a lamp berry', 'Repaired a little, jetpack refilled. You glow for 40 seconds.');
    return true;
  }
  get glowing() { return this.lit; }
  private dark() { if (this.lampE && this.lampOn) { const l = this.lampOn.lamps, i = l.indexOf(this.lampE); if (i >= 0) l.splice(i, 1); } this.lampE = this.lampOn = null; }
  private glow(dt: number, w: Walker | null) {
    if (this.lit <= 0) { if (this.lampE) this.dark(); return; }
    this.lit -= dt;
    const b = w?.on.body;
    if (!b) return this.dark();
    if (this.lampOn !== b || !b.lamps.includes(this.lampE!)) { this.dark(); this.lampE = { pos: V(), rgb: [0, 0, 0], reach: 14 } as unknown as PlanetBody['lamps'][number]; b.lamps.push(this.lampE); this.lampOn = b; }
    const e = this.lampE!, k = Math.min(1, this.lit / 6) * (0.85 + 0.15 * Math.sin(this.c.time * 3.1));
    e.pos.copy(w.pos).addScaledVector(w.on.up(w.pos, U), 1.5); (e.rgb as unknown as number[]).splice(0, 3, 3.2 * k, 0.75 * k, 1.5 * k);
  }

  // ---- Locks

  /** Seconds for which any lock gives up at once: something is ringing. */
  sesame = 0;
  /** The lock being worked on, if there is one, opens. */
  ringOpen(secs: number) { this.sesame = secs; const p = this.lock; if (!p) return false; this.stop(); p.won(); return true; }
  pick(p: LockJob) { if (this.sesame > 0) { this.c.audio.click(1); p.won(); return; } this.lock = p; let s = p.seed; this.ring = new Ring(() => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) >>> 0; return s / 2 ** 32; }, 3, p.hard); this.view ??= new RingView(); this.view.show(true); this.still = 0.12; this.c.audio.click(0.3); }
  private stop() { this.ring = this.lock = null; this.view?.show(false); this.h.force(null, ''); this.wind = -1; }

  // ---- Keys

  /** Before the rest of the keys on foot. True if this frame's are used up. */
  keys(dt: number, w: Walker): boolean {
    const c = this.c, i = c.input, L = this.loose;
    if (this.ring && this.lock) {
      const r = this.ring, p = this.lock;
      r.tick(dt); this.still -= dt;
      if (w.pos.distanceTo(p.pos) > 3 || i.pressed('Escape', 'KeyQ') || w.dazed) { this.stop(); return !i.pressed('KeyQ'); }
      const blow = p.blown && c.pack.count('bomb') > 0;
      if (blow && i.pressed('KeyX')) { this.stop(); p.blown!(); return true; }
      if (i.pressed('KeyE') && this.still <= 0) {
        const good = r.strike(); c.audio.click(good ? 0.8 : 0, !good);
        if (good) c.shake(0.05); else { c.shake(0.35); w.jolt(0.02, 0.01); }
        if (r.done) { this.stop(); p.won(); return true; }
        if (r.jammed) { this.stop(); if (p.lost) p.lost(); else c.say('The lock has jammed', 'Wait a moment, then try again.', true); return true; }
      }
      if (this.ring) this.view!.draw(r, dt, blow ? 'Press E in the gap, or X to use a blasting charge' : 'Press E in the gap');
      return true;
    }
    if (this.seat && (i.held('KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space') || i.pressed('KeyE', 'KeyX', 'KeyQ') || w.dazed)) { const was = i.pressed('KeyE'); this.stand(w); if (was) return true; }
    const t = L.held;
    if (t) {
      const drop = i.pressed('KeyX') || (i.pressed('KeyQ') && !c.armed.drawn);
      if (drop || w.dazed || w.swimming) { L.release(V().copy(w.vel).multiplyScalar(0.6)); this.wind = -1; this.h.force(null, ''); if (i.pressed('KeyX')) return true; }
      else if (i.held('Mouse0')) { if (this.wind < 0 && i.pressed('Mouse0')) this.wind = 0; if (this.wind >= 0) { this.wind = Math.min(1, this.wind + dt / 0.85); this.h.force(this.wind, 'Throw'); } }
      else if (this.wind >= 0) { this.hurl(w, t, this.wind); this.wind = -1; this.h.force(null, ''); }
    } else if (c.armed.others?.haul.who) {
      if (i.pressed('KeyX', 'KeyQ')) { c.armed.others.haul.drop(w); return true; }
    } else if (i.pressed('KeyX')) {
      const g = L.reach(w);
      if (g) { if (c.armed.drawn) c.armed.draw(false, w); L.grab(g); c.audio.rap(g.make.rap, 0.5, 1.2); return true; }
      if (c.armed.others?.seize(w)) { if (c.armed.drawn) c.armed.draw(false, w); return true; }
    }
    return false;
  }
  private hurl(w: Walker, t: LooseThing, k: number) {
    const on = w.on, up = on.up(w.pos, V()), dir = this.c.look.clone().applyQuaternion(QI.copy(on.quat).invert());
    // A little higher than they are looking, as anybody would.
    dir.addScaledVector(up, 0.16 * (1 - Math.abs(dir.dot(up)))).normalize();
    this.loose.release(dir.clone().multiplyScalar(throwSpeed(t.b.shape.mass, k)).addScaledVector(w.vel, 0.7), V().crossVectors(up, dir).multiplyScalar(-(2 + k * 7)).negate(), true);
    this.c.audio.whoosh(k);
  }
  /** Sits down somewhere, footing axes. Any of the walking keys gets up again. */
  sit(pos: V3, face: V3, low = 0.45) { const w = this.w; if (!w) return; if (this.c.armed.drawn) this.c.armed.draw(false, w); this.seat = { pos: pos.clone(), face: face.clone().normalize(), low }; }
  private stand(w: Walker) { const s = this.seat; if (!s) return; this.seat = null; w.pose.sit = 0; w.pos.addScaledVector(s.face, 0.75); }

  // ---- Every frame

  update(dt: number) {
    const w = this.w, L = this.loose;
    this.place(w);
    if (!w && L.held) L.release(V());
    this.sesame -= dt;
    if (!w && (this.ring || this.wind >= 0)) this.stop();
    L.update(dt, w, w?.pos ?? this.c.riding?.pos);
    this.c.armed.others?.lug(dt, w);
    this.fly(dt, w); this.glow(dt, w);
    this.act = null;
    if (!w) return;
    w.pose.carry = (w.pose.carry ?? 0) + ((L.held || this.c.armed.others?.haul.who ? 1 : 0) - (w.pose.carry ?? 0)) * damp(11, dt);
    if (this.seat) { const s = this.seat; w.pos.copy(s.pos); w.vel.set(0, 0, 0); w.grounded = true; w.facing.copy(s.face); w.pose.sit = 1; w.pose.speed = 0; w.pose.crouch = 0; w.pose.grounded = true; } else if (w.pose.sit) w.pose.sit = 0;
    if (L.held) {
      const t = L.held, up = w.on.up(w.pos, U), big = t.b.shape.r, f = w.outside ? w.facing : w.look, low = w.outside ? 1.0 : 1.12 - big * 0.5, fwd = V().copy(f);
      const p = V().copy(w.pos).addScaledVector(up, low + w.bob + this.windUp * 0.35).addScaledVector(fwd, 0.36 + big * (w.outside ? 0.9 : 1.25) - this.windUp * 0.28);
      if (!w.outside) p.addScaledVector(V().crossVectors(fwd, up), 0.26);
      L.carry(p, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, fwd).normalize(), up, fwd)), dt);
    }
    if (this.fittings) {
      this.fittings.update(dt, w);
      let bd = Infinity;
      if (!this.seat && !this.ring) for (const a of this.fittings.acts(w.pos)) { const d = a.pos.distanceTo(w.pos); if (d < a.reach && d < bd) { bd = d; this.act = a; } }
    }
  }
  private get windUp() { return Math.max(0, this.wind); }
  use(): boolean { const a = this.act; if (!a) return false; if (a.off) this.c.say(a.off, '', true); else a.do(); return true; }
  /** For the bottom of the screen. */
  prompts(w: Walker, out: [string, string][]) {
    if (this.ring) { out.splice(0, 9); return; }
    if (this.seat) { out.splice(0, 9, ['W', 'Get up']); return; }
    const t = this.loose.held;
    if (t) { out.splice(0, 9, ['Hold click', 'Throw'], ['X', 'Put it down']); return; }
    const O = this.c.armed.others;
    if (O?.haul.who) { out.splice(0, 9, ['X', 'Let go']); return; }
    const g = !this.c.armed.drawn && out.length < 3 ? this.loose.reach(w) : null;
    if (g) out.push(['X', `Pick up the ${g.make.name.toLowerCase()}`]);
    else if (out.length < 3) { const q = O?.heavy(w); if (q) out.push(['X', q.f.hit!.dead ? 'Drag the body' : 'Drag them']); }
  }
}
