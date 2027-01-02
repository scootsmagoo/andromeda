import * as THREE from 'three';
import { clamp, saturate } from '../core/math';
import { hash32 } from '../core/rng';
import { SlowWork } from '../render/life-mesh';
import { Paddock } from '../render/paddock';
import type { PlanetBody } from '../render/planet';
import { Scuff } from '../render/scuff';
import { BARE, Bucking, HUNGRY, MEND, MOST, TEMPER, buckingFor, cannotStand, foodName, suggestName, tastesOf, temperOf, trustAfter, trustWord, type BeastSave, type Food, type Stable } from '../universe/beasts';
import { SMALL_ARM } from '../universe/smallarms';
import { BalanceView } from '../ui/balance';
import { Pet, type PetHooks } from './beast';
import type { Act, Ctx, Layer, Sight } from './field';
import type { Quarry, Target } from './munitions';
import { RIG } from './beast-knock';
import { Taming } from './taming';
import type { Wild } from './wild';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), up = V(), side = V(), t1 = V();
/** How near one has to be to come aboard by itself when the ship goes, how far a whistle carries, and how far off one is still drawn. */
const ABOARD = 3000, EARSHOT = 140, SEEN = 700;
const HERE = new Set<Ranch>();
/** Whoever keeps the beasts of the world the player is on, for the page about them. */
/** Anybody else who comes when whistled for. True if they heard, so that nobody is told that nobody did. */
export const EARS = new Set<() => boolean>();
/** A house of the player's own that beasts may live beside, where there is no colony: whoever keeps the house says where it stands. */
export const HEARTHS = new Map<PlanetBody, () => V3 | null>();
export const ranchHere = (): Ranch | null => [...HERE][0] ?? null;

/** Every animal the player has on this world: getting them, riding them, and everything they get up to in between. */
export class Ranch implements Layer {
  readonly pets = new Map<number, Pet>();
  private about: Pet[] = [];
  private work = new SlowWork(); private scuff: Scuff; private time = { value: 0 }; private balance = new BalanceView();
  readonly taming: Taming; private trial: { w: Wild; pet: Pet; bond: number } | null = null; private leaving: Pet | null = null;
  private wasParked = false; private c: Ctx; private lamp = { pos: V(), rgb: [1, 0.62, 0.28] as const, reach: 16 }; private slow = 0; private salt = 0; private called = 0; private warned = 0; private far = 0; private hints = 0; private last: Pet | null = null;
  private yard: Paddock | null = null; private yardAt: V3 | null = null; private yardFor: V3 | null = null;
  constructor(readonly body: PlanetBody, c: Ctx) {
    this.c = c; this.scuff = new Scuff(c.world);
    this.taming = new Taming(body, body.def.type, () => this.stable, { mount: (w, bond) => this.mount(w, bond), ready: (w) => this.tryOut(w), full: () => this.stable.list.length >= MOST });
    HERE.add(this);
  }
  get stable(): Stable { return this.c.deals.p.beasts; }
  private get list() { return this.stable.list; }
  private isHere(b: BeastSave) { return b.at.in === 'world' && b.at.planet === this.body.def.id && b.at.star === this.c.star; }
  /** Why this one cannot come out here, or null. */
  unfit(b: BeastSave) { return cannotStand(b.from, this.body.def); }

  private hooks: PetHooks = {
    step: (p, hard) => this.footfall(p, hard),
    threw: (p, v, hard, why) => this.thrown(p, v, hard, why),
    won: (p) => this.won(p),
  };

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.c = c; this.time.value = c.time % 4000; this.scuff.update(dt);
    if (!this.work.idle) this.work.run(2.2);
    const me = c.feet && !c.room ? c.feet : null, parked = c.parked, ridden = c.riding instanceof Pet ? c.riding : null;
    if (this.leaving) { if (ridden === this.leaving) c.dismount(); this.leaving = null; }
    // The ship has gone up: whoever was near it is in it.
    if (this.wasParked && !parked && !c.feet) this.aboard();
    this.wasParked = !!parked;
    if ((this.slow -= dt) < 0) { this.slow = 0.5; this.keep(c); this.about = [...this.pets.values()]; }
    this.taming.update(dt, c); RIG.pets = this.about;
    const enemy = this.enemies(c);
    for (const p of this.pets.values()) if (p !== ridden) { this.mood(dt, p, me, c, enemy); p.live(dt, me, c, { yard: this.home(p) && this.yardAt ? { at: this.yardAt, r: Paddock.R - 3 } : null, enemy: enemy(p.pos, 60)?.at ?? null }); }
    if (this.trial && !this.trial.pet.ridden) this.trial.pet.steed.group.visible = false;
    if (ridden) this.aback(dt, ridden, c);
    // Got off inside the fence: that is that, then.
    else if (this.last?.rec && this.pets.has(this.last.rec.id) && this.yardAt && this.last.pos.distanceTo(this.yardAt) < Paddock.R && !this.home(this.last)) { this.place(this.last.rec, this.last.pos, true); this.last.mind = 'wait'; c.say(`${this.last.name} lives in this paddock now`, 'To take it out, ride it through the gate or use its page in the pack.'); }
    this.last = ridden;
    this.balance.show(!!ridden?.buck); if (ridden?.buck) this.balance.draw(ridden.buck, dt, 'Stay on');
    if (me && c.free && c.input.pressed('KeyY') && !c.war.near) this.whistle(c, me);
    this.lamps(ridden);
    for (const b of this.list) { const mend = b.at.in === 'ship' ? 1.6 : 1; b.hp = Math.min(1, b.hp + dt * MEND * mend * (0.4 + b.full)); b.full = Math.max(0, b.full - dt * HUNGRY * (b.at.in === 'ship' ? 0.3 : 1)); b.sleek = Math.max(0, b.sleek - dt / 2400); }
  }
  /** Who should be standing about here and is not, and the other way round. */
  private keep(c: Ctx) {
    for (const b of this.list) {
      const have = this.pets.get(b.id);
      if (!this.isHere(b)) { if (have) this.forget(have); continue; }
      const at = D.set(...(b.at as { dir: [number, number, number] }).dir).multiplyScalar(c.near.length()), d = at.distanceTo(c.near);
      if (have) { if (have.pos.distanceTo(c.near) > SEEN * 1.4 && !have.ridden) { this.note(have); this.forget(have); } else this.note(have); continue; }
      if (d < SEEN) { const p = this.make(b); p.put(D.set(...(b.at as { dir: [number, number, number] }).dir).multiplyScalar(this.body.def.radius), V(up.y, up.z, up.x)); }
    }
    for (const [id, p] of this.pets) if (!this.list.includes(p.rec!)) { p.dispose(); this.pets.delete(id); }
    const house = c.home ? null : HEARTHS.get(this.body)?.() ?? null, home = c.home ?? house;
    if (this.yard && home && this.yardFor && home.distanceTo(this.yardFor) > 60) { this.yard.dispose(); this.yard = null; this.yardAt = null; }
    if (home && !this.yard && this.list.length && home.distanceTo(c.near) < 900) { this.yardFor = home.clone(); this.yard = new Paddock(c.world, this.body, home, house ? 42 : 196); this.yardAt = this.yard.at; }
    else if (this.yard && (!home || home.distanceTo(c.near) > 1300)) { this.yard.dispose(); this.yard = null; this.yardAt = null; }
  }
  private make(b: BeastSave, fresh: THREE.BufferGeometry | null = null) { const p = new Pet(this.body, this.c.world, this.time, b.build, b.size, b.ph, b.shade, b.seed, b, this.hooks, b.temper, fresh); this.work.add(p.steed.grow()); this.pets.set(b.id, p); return p; }
  private forget(p: Pet) { if (p.rec) this.pets.delete(p.rec.id); p.dispose(); }
  /** Writes down where it is. */
  private note(p: Pet) { const b = p.rec; if (!b || b.at.in !== 'world') return; D.copy(p.pos).normalize(); b.at.dir = [D.x, D.y, D.z]; }
  private home(p: Pet) { return p.rec?.at.in === 'world' && !!p.rec.at.home; }
  private place(b: BeastSave, at: V3, home = false) { D.copy(at).normalize(); b.at = { in: 'world', star: this.c.star, planet: this.body.def.id, dir: [D.x, D.y, D.z], ...(home ? { home: true } : {}) }; }

  // ---- What they think of

  private mood(dt: number, p: Pet, me: V3 | null, c: Ctx, enemy: (at: V3, r: number) => { at: V3; t: Target } | null) {
    const b = p.rec; if (!b) return;
    // Too hurt to be any use: goes and lies down in the hold, which is where the biscuits are.
    if (b.hp < 0.2 && p.mind !== 'home' && c.parked) { p.mind = 'home'; p.goal.copy(c.parked); c.say(`${b.name} is badly hurt`, 'It is walking back to the ship to heal.', true); }
    if (p.mind === 'home') { if (!c.parked || p.pos.distanceTo(c.parked) < 9 || p.idle > 4) { b.at = { in: 'ship' }; this.forget(p); } return; }
    if (this.home(p)) { if (p.mind !== 'come') p.mind = 'wait'; return; }
    const foe = enemy(p.pos, 34);
    if (foe && me) {
      const fights = b.temper === 'brave' || (p.build.kind === 'ground' && p.build.spec.hunts > 0);
      if (p.mind !== 'guard' && p.mind !== 'flee') c.audio.steed(fights ? 'grumble' : 'call', 1, p.size, p.seed);
      p.mind = fights && b.hp > 0.35 ? 'guard' : 'flee';
      if (p.mind === 'guard' && p.pos.distanceTo(foe.at) < 1.6 + p.steed.nose && p.rear < 0.15) {
        p.rear = 0.8; c.audio.steed('stamp', 1, p.size, p.seed); p.wound(0.045);
        foe.t.blow({ damage: 8 + p.size * 5, dir: V(0, 0.4, 0).add(this.inArena(c, t1.copy(p.face))).normalize(), at: foe.t.mid.clone(), punch: 6 + p.size * 2, how: 'shove', arm: SMALL_ARM.scatter });
      }
      return;
    }
    if (p.mind === 'guard' || p.mind === 'flee') p.mind = b.follow ? 'follow' : 'wait';
    if (!me) return;
    const d = p.pos.distanceTo(me);
    if ((p.mind === 'follow' || p.mind === 'come') && d > 190 && !p.wing) this.bring(p, me);
    if (p.mind === 'wait' && b.follow && d > 9 && p.sleep < 0.4) p.mind = 'follow';
    if (p.mind === 'dig') {
      if (p.pos.distanceTo(p.goal) < p.steed.nose + 1.2) { this.far += dt; if (Math.random() < dt * 5) this.footfall(p, 0.35); if (this.far > 3.4) this.dug(p, c); } else if (d > 60) p.mind = 'follow';
      return;
    }
    // Something has caught its nose.
    const clock = c.deals.p.clock;
    if (b.follow && p.mind === 'follow' && clock > b.dig && p.idle > 1.5 && d < 25 && !p.wing && c.free) {
      const first = !b.dig; b.dig = clock + (b.temper === 'greedy' ? 170 : 330) * (1.3 - 0.5 * b.trust); if (first) return;
      up.copy(p.pos).normalize(); const a = Math.random() * 6.28; p.goal.copy(p.face).applyAxisAngle(up, a).multiplyScalar(6 + Math.random() * 7).add(p.pos); p.goal.setLength(this.body.def.radius + this.body.heightAt(D.copy(p.goal).normalize()));
      if (this.body.def.ocean && p.goal.length() < this.body.def.radius + 0.5) return;
      p.mind = 'dig'; this.far = 0; c.audio.steed('ask', saturate(1.3 - d / 30), p.size, p.seed);
    }
    if (b.temper !== 'dreamy' && clock > this.warned && c.life?.hunters.length) for (const h of c.life.hunters) if (h.w.p.distanceTo(me) < (b.temper === 'nosy' ? 110 : 60)) { this.warned = clock + 60; c.audio.steed('call', saturate(1.4 - d / 40), p.size, p.seed); c.say(`${b.name} hears a predator`, 'It is close by.'); break; }
  }
  private dug(p: Pet, c: Ctx) {
    const b = p.rec!; p.mind = 'follow'; this.far = 0;
    c.loot({ seed: hash32(b.seed, Math.floor(b.dig)), tier: b.tack.bags ? 2 : 1 }, Math.random() < 0.25 ? 'relic' : Math.random() < 0.4 ? 'nest' : 'crate', this.salt++, `${b.name} has dug something up`);
    c.audio.steed(b.temper === 'greedy' ? 'grumble' : 'happy', 1, p.size, p.seed);
  }
  /** The nearest person on this world who is shooting at the player, in planet axes. */
  private enemies(c: Ctx) {
    const f = c.armed.fight, q = this.body.quat, o = this.body.pos, wild = c.life?.foes;
    if (wild?.length) return (at: V3, r: number) => { let best: { at: V3; t: Target } | null = null, bd = r; for (const { h, w } of wild) { const d = w.p.distanceTo(at); if (d < bd && !w.fall) { bd = d; best = { at: w.p, t: { key: w, mid: V(), r: w.s, dead: false, blow: (x) => { h.owner.ram(h, w, x.dir.clone().multiplyScalar(x.punch * 0.25), x.damage, false); } } }; } } return best; };
    if (!f || !c.feet || c.room || !f.guards.length || !this.pets.size) return () => null;
    const turn = new THREE.Matrix4().makeBasis(f.dirToLocal(V(1, 0, 0).applyQuaternion(q), V()), f.dirToLocal(V(0, 1, 0).applyQuaternion(q), V()), f.dirToLocal(V(0, 0, 1).applyQuaternion(q), V())).transpose(), zero = f.toLocal(V().copy(c.feet).applyQuaternion(q).add(o), V()), feet = c.feet;
    const live = f.guards.filter((g) => g.state !== 'down' && g.state !== 'surrender' && g.state !== 'calm').map((g) => ({ g, at: V().copy(g.pos).sub(zero).applyMatrix4(turn).add(feet) }));
    return (at: V3, r: number) => {
      let best: { at: V3; t: Target } | null = null, bd = r;
      for (const { g, at: p } of live) { const d = p.distanceTo(at); if (d >= bd) continue; const t = f.near(g.pos, 1.2).find((x) => !x.dead && !x.meek); if (t) { bd = d; best = { at: p, t }; } }
      return best;
    };
  }
  private inArena(c: Ctx, dir: V3) { const f = c.armed.fight; return f && !c.life?.foes.length ? f.dirToLocal(dir.applyQuaternion(this.body.quat), V()) : dir; }

  // ---- Calling them

  whistle(c: Ctx, me: V3) {
    const near = [...this.pets.values()].filter((p) => p.pos.distanceTo(me) < 12 + p.size && !this.home(p)).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0];
    if (near?.rec && near.mind !== 'come') {
      const b = near.rec; b.follow = !b.follow; near.mind = b.follow ? 'follow' : 'wait'; near.idle = 0; near.sleep = 0;
      c.audio.steed(b.follow ? 'happy' : 'ask', 1, near.size, near.seed); c.say(b.follow ? `${b.name} is following you` : `${b.name} will wait here`, b.follow ? '' : 'Press Y to call it.');
      return;
    }
    c.audio.whistle();
    const out = [...this.pets.values()].filter((p) => p.rec && !this.home(p) && p.mind !== 'home');
    // Dreamy ones hear it a little later.
    for (const p of out) { p.sleep = 0; p.mind = 'come'; if (p.pos.distanceTo(me) > EARSHOT) this.bring(p, me); }
    if (out.length) { c.say(out.length === 1 ? `${out[0]!.name} is coming` : `${out.length} beasts are coming`); return; }
    const away = this.list.filter((b) => this.isHere(b) && !this.pets.has(b.id) && b.at.in === 'world' && !b.at.home)[0], hold = this.list.filter((b) => b.at.in === 'ship');
    if (away) { const p = this.make(away); this.bring(p, me); p.mind = 'come'; c.say(`${away.name} is coming`, 'It was far away.'); return; }
    if (hold.length) { const ok = hold.filter((b) => !this.unfit(b) && b.hp > 0.25), b = ok[this.called++ % Math.max(1, ok.length)]; if (b) this.letOut(b); else c.say(`${hold[0]!.name} cannot come out of the hold`, hold[0]!.hp <= 0.25 ? 'It is still healing.' : `${this.unfit(hold[0]!)}.`, true); return; }
    if ([...EARS].some((f) => f())) return;
    c.say(this.list.length ? 'None of your beasts can hear you' : 'You have no beasts to call', this.list.length ? 'Go closer to one, or to your ship.' : 'Tame one first.');
  }
  whyNotOut(b: BeastSave): string | null { const c = this.c; return this.unfit(b) ?? (!c.feet || c.room ? 'You have to be outside' : !c.parked || c.parked.distanceTo(c.feet) > 260 ? 'Your ship is too far away' : null); }
  /** Down the ramp, if the ship is about, or out of thin air behind the nearest hill if it is not. */
  letOut(b: BeastSave): string | null {
    const c = this.c, why = this.whyNotOut(b); if (why || !c.feet || !c.parked) return why;
    up.copy(c.parked).normalize(); side.copy(c.feet).sub(c.parked).addScaledVector(up, -side.dot(up)); if (side.lengthSq() < 4) side.set(up.y, up.z, -up.x).cross(up);
    const at = V().copy(c.parked).addScaledVector(side.normalize(), 11); this.place(b, at); const p = this.make(b); p.put(at, side); p.mind = 'come';
    c.say(`${b.name} is out of the ship`, ''); return null;
  }
  /** Too far to run it all: it turns up out of sight and runs the rest. */
  private bring(p: Pet, me: V3) {
    up.copy(me).normalize(); const back = t1.copy(this.c.look).applyQuaternion(this.body.quat.clone().invert()).negate(); back.addScaledVector(up, -back.dot(up)).normalize();
    for (let i = 0; i < 9; i++) {
      const at = V().copy(back).applyAxisAngle(up, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35).multiplyScalar(62 + i * 3).add(me), h = this.body.heightAt(D.copy(at).normalize());
      if (this.body.def.ocean && h < 0.4 && !p.flies && i < 8) continue;
      p.wing = null; p.put(at, back.clone().negate()); return;
    }
  }
  /** Everybody near the ship, when it goes. */
  private aboard() {
    const at = this.c.near, came: string[] = [];
    for (const p of [...this.pets.values()]) { const b = p.rec; if (!b || this.home(p) || p.pos.distanceTo(at) > ABOARD) continue; b.at = { in: 'ship' }; came.push(b.name); this.forget(p); }
    for (const b of this.list) if (this.isHere(b) && b.at.in === 'world' && !b.at.home && !this.pets.has(b.id) && D.set(...b.at.dir).multiplyScalar(at.length()).distanceTo(at) < ABOARD) { b.at = { in: 'ship' }; came.push(b.name); }
    if (!came.length) return;
    const first = !this.stable.told.includes('hold'); if (first) this.stable.told.push('hold');
    this.c.say(came.length === 1 ? `${came[0]} is aboard` : `${came.length} beasts aboard`, ''); this.save();
  }
  private save() { this.c.deals.earn(0); }

  // ---- On top of them

  /** Gets the real thing ready while the player is still making friends, so that climbing on is not a wait. */
  private tryOut(w: Wild): boolean {
    if (this.trial?.w.key !== w.key) { this.trial?.pet.dispose(); const p = new Pet(this.body, this.c.world, this.time, w.build, w.size, w.ph, w.shade, w.seed, null, this.hooks, temperOf(w.seed), w.flesh); this.trial = { w, pet: p, bond: 0 }; this.work.add(p.steed.grow()); }
    return this.trial!.pet.steed.ready;
  }
  private mount(w: Wild, bond: number) {
    if (!this.tryOut(w) || !this.trial) return;
    const p = this.trial.pet, c = this.c; this.trial.bond = bond;
    p.put(w.at(V()), w.facing(V())); p.steed.bear.phase = 0;
    p.buck = new Bucking(hash32(w.seed, Math.floor(c.time * 10)), ...Object.values(buckingFor({ fierce: w.fierce, size: w.size, bond, temper: p.temper, again: false })) as [number, number]);
    if (!c.ride(p)) { p.buck = null; return; }
    w.take(); c.audio.steed('call', 1, p.size, p.seed);
  }
  private thrown(p: Pet, v: V3, hard: number, why: 'buck' | 'balk' | 'land' | 'fright') {
    const c = this.c, W = c.walker; if (c.riding !== p) return;
    c.dismount(); W?.shove(v, hard); c.audio.land(0.6); c.shake(0.3);
    if (why === 'buck' && this.trial?.pet === p) { const w = this.trial.w; w.give(p.pos, p.face); this.taming.parted(w); this.trial = null; p.dispose(); c.say('It threw you off', 'Lean the opposite way when it lurches.'); return; }
    if (p.rec) p.rec.trust = trustAfter(p.rec.trust, 'scared', p.temper, 1);
    p.mind = 'follow'; c.say(why === 'balk' ? `${p.name} threw you off` : why === 'fright' ? `${p.name} was scared and threw you off` : 'You fell off', why === 'balk' ? 'It stopped at a drop.' : '');
  }
  private won(p: Pet) {
    const t = this.trial, c = this.c; if (!t || t.pet !== p) return;
    this.trial = null; const w = t.w, S = this.stable, seed = w.seed, clock = c.deals.p.clock;
    const b: BeastSave = { id: S.next++, name: suggestName(seed, S.list.map((x) => x.name)), species: w.name, note: w.note, build: JSON.parse(JSON.stringify(w.build)) as BeastSave['build'], size: w.size, ph: w.ph, shade: w.shade, seed, temper: p.temper, tastes: this.taming.meeting(w).tastes ?? tastesOf(seed), trust: clamp(0.14 + t.bond * 0.16, 0, 0.35), hp: Math.max(0.5, w.hp), full: 0.7, sleek: 0.3,
      from: { world: this.body.def.name, type: this.body.def.type, tempK: this.body.def.tempK, star: c.star }, at: { in: 'ship' }, follow: true, tack: { ...BARE }, far: 0, since: clock, dig: clock + 150 };
    this.place(b, p.pos); S.list.push(b); p.rec = b; p.steed.dress(b.tack); this.pets.set(b.id, p);
    c.audio.discover(); c.audio.steed('happy', 1, p.size, p.seed);
    c.announce(b.name, `${TEMPER[b.temper].name} ${b.species}. It is yours now.`, 6);
    if (S.list.length === 1) c.say('Press Y to call it', 'Beside it, Y makes it wait or follow. Its page is in the pack.');
    this.save();
  }
  private aback(dt: number, p: Pet, c: Ctx) {
    const b = p.rec; if (!b) return;
    const km = Math.floor(b.far / 250); if (km > this.hints) { if (this.hints) b.trust = trustAfter(b.trust, 'ridden', b.temper, 1); this.hints = km; } else if (km < this.hints) this.hints = km;
    if (this.yardAt && !p.wing && p.pos.distanceTo(this.yardAt) < Paddock.R && this.home(p)) return;
    if (b.at.in === 'world' && b.at.home) delete b.at.home;
    if (b.hp < 0.12) { this.leaving = p; c.say(`${b.name} is too hurt to carry you`, 'Let it rest, or use a repair patch.', true); }
    void dt;
  }
  private footfall(p: Pet, hard: number) {
    const c = this.c, near = p.ridden ? 1 : saturate(1.15 - p.pos.distanceTo(c.near) / 45); if (near <= 0) return;
    if (hard < 0) return c.audio.steed('wing', near * saturate(-hard + 0.2), p.size, p.seed);
    const wet = p.swimming || (!!this.body.def.ocean && p.ground < 0), T = this.body.def.type, ground = T === 'ice' ? 'snow' : T === 'desert' || T === 'barren' ? 'sand' : 'soft';
    if (hard > 0.3) { this.scuff.land(this.body, p.pos, saturate(hard), ground as never, wet); c.audio.steed('stamp', near * (0.4 + 0.6 * hard), p.size, p.seed); if (p.ridden && hard > 0.5) c.shake(0.1 * hard); return; }
    const v = V().copy(p.face).multiplyScalar(p.v * 0.8); this.scuff.step(this.body, t1.copy(p.pos).addScaledVector(side.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), p.size * 0.6).setLength(p.pos.length()), v, ground as never, wet);
    if (!wet) c.audio.steed('hoof', near * (0.35 + hard * 4), Math.max(0.8, p.size), p.seed);
  }
  private lamps(ridden: Pet | null) {
    const L = this.body.lamps, i = L.indexOf(this.lamp as never), p = ridden?.rec?.tack.lamp ? ridden : [...this.pets.values()].find((q) => q.rec?.tack.lamp);
    const at = p?.steed.ready ? p.steed.lamp(this.lamp.pos) : null;
    if (at && p) { at.applyQuaternion(p.steed.group.quaternion).add(p.steed.group.position); if (i < 0) L.push(this.lamp as never); } else if (i >= 0) L.splice(i, 1);
  }

  // ---- For E

  acts(feet: V3): Act[] {
    const c = this.c, out: Act[] = [];
    let near: Pet | null = null, nd = 9;
    for (const p of this.pets.values()) { const d = p.pos.distanceTo(feet); if (d < nd + p.size && !p.ridden && !p.wing && p.steed.ready && p.rec) { nd = d; near = p; } }
    if (near) {
      const p = near, b = p.rec!; up.copy(p.pos).normalize(); side.crossVectors(up, p.face);
      const flank = V().copy(p.pos).addScaledVector(side, (side.dot(t1.copy(feet).sub(p.pos)) > 0 ? 1 : -1) * p.steed.half), head = p.muzzle(V()).addScaledVector(p.face, -0.4), reach = 1.9 + p.size * 0.35;
      out.push({ key: `on${b.id}`, pos: flank, reach, label: `Get on ${b.name}`, off: b.hp < 0.3 ? 'too hurt to carry anybody' : null, do: () => { p.sleep = 0; if (p.stuck() === null && c.ride(p)) c.audio.steed(b.trust > 0.4 ? 'happy' : 'ask', 1, p.size, p.seed); } });
      const f = this.meal(b);
      if (b.hp < 0.8 && c.pack.count('patch') > 0) out.push({ key: `mend${b.id}`, pos: head, reach, label: `Patch up ${b.name}`, hold: 1.4, do: () => { c.pack.take('patch'); b.hp = Math.min(1, b.hp + 0.5); b.trust = trustAfter(b.trust, 'mended', b.temper); c.audio.confirm(); c.say(`${b.name} is healed`, ''); } });
      else if (b.full < 0.75 && f) out.push({ key: `feed${b.id}`, pos: head, reach, label: `Give ${b.name} ${foodName(f)}`, hold: 0.7, do: () => this.feed(p, f) });
      else out.push({ key: `brush${b.id}`, pos: head, reach, label: `Brush ${b.name}`, hold: 2, do: () => { const k = b.sleek < 0.75; b.sleek = 1; if (k) b.trust = trustAfter(b.trust, 'brushed', b.temper); c.audio.steed('happy', 1, p.size, p.seed); c.say(k ? `${b.name} liked that` : `${b.name} is already clean`, k ? trustWord(b.trust) : ''); } });
    }
    return [...out, ...this.taming.acts(c, feet)];
  }
  private meal(b: BeastSave): Food | null { const c = this.c, L = (Object.keys(b.tastes) as Food[]).filter((f) => b.tastes[f] >= 0 && (f === 'gourd' ? c.touch.loose.held?.kind === 'gourd' : c.pack.count(f) > 0)).sort((x, y) => b.tastes[y] - b.tastes[x]); return L[0] ?? null; }
  private feed(p: Pet, f: Food) {
    const b = p.rec!, v = b.tastes[f], c = this.c; Taming.spend(c, f); this.taming.learn(b.species, f, v);
    b.full = Math.min(1, b.full + 0.25 + 0.12 * v); b.hp = Math.min(1, b.hp + 0.05); b.trust = trustAfter(b.trust, v === 2 ? 'loved' : 'fed', b.temper); p.graze = 0.8; c.audio.munch();
    c.say(v === 2 ? `${b.name} loves ${foodName(f)}` : `${b.name} eats ${foodName(f)}`, trustWord(b.trust));
  }
  sights(feet: V3): Sight[] {
    const out = this.taming.sights();
    for (const p of this.pets.values()) {
      const b = p.rec; if (!b || p.ridden) continue;
      const d = p.pos.distanceTo(feet); if (d > 420 || (d > 7 && d < 26)) continue;
      out.push({ key: `pet${b.id}`, pos: V().copy(p.pos).addScaledVector(up.copy(p.pos).normalize(), p.steed.back + p.size * 0.75 + 0.4), label: b.name, sub: d < 7 ? (p.sleep > 0.5 ? 'Asleep' : p.mind === 'dig' ? 'Digging' : b.hp < 0.5 ? 'Hurt' : b.full < 0.3 ? 'Hungry' : trustWord(b.trust)) : `${Math.round(d / 10) * 10} m` });
    }
    return out;
  }
  scan(): string | null { return this.taming.scan(); }
  /** Nothing here can be shot, on purpose. They can hear it, though. */
  readonly quarry: Quarry = { line: () => null, near: () => {}, noise: (at, loud) => { for (const p of this.pets.values()) { const d = p.pos.distanceTo(at), r = 25 + 50 * Math.min(1.5, loud); if (d < r) p.bang(saturate(1.3 - d / r), this.c); } } };
  collide(p: V3, r: number) { this.yard?.collide(p, r); }

  // ---- For the page

  riding(b: BeastSave) { return !!this.pets.get(b.id)?.ridden; }
  get yarded() { return !!this.yardAt; }
  /** Through the gate, one way or the other. */
  stable1(b: BeastSave, on: boolean) {
    if (!this.yardAt || this.riding(b)) return;
    const at = on ? this.yardAt : this.yard!.gateAt(4), p = this.pets.get(b.id) ?? this.make(b);
    this.place(b, at, on); p.wing = null; p.put(at, p.face); p.mind = on ? 'wait' : 'come';
  }
  redress(b: BeastSave) { this.pets.get(b.id)?.steed.dress(b.tack); }
  part(b: BeastSave) { const p = this.pets.get(b.id); if (p?.ridden) this.c.dismount(); if (p) this.forget(p); }
  dispose() {
    for (const p of this.pets.values()) { this.note(p); p.dispose(); }
    this.pets.clear(); this.trial?.pet.dispose(); this.trial = null; this.taming.dispose(); this.balance.dispose(); this.yard?.dispose(); this.work.clear(); HERE.delete(this);
    const i = this.body.lamps.indexOf(this.lamp as never); if (i >= 0) this.body.lamps.splice(i, 1);
    this.scuff.update(1e3);
  }
}
