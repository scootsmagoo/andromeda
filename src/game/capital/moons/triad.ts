import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Moon } from '../../../render/capital/moons';
import { MoonLife } from '../../../render/capital/moonlife';
import { Beams } from '../../../render/breakerfx';
import type { PlanetBody } from '../../../render/planet';
import { GONE, HIS, MOONS, OUT, SLANT, UNDER, YOURS, type MoonDef, type MoonId } from '../../../universe/capital/moons/plan';
import { WARD_IDS } from '../../../universe/capital';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { Shot } from '../../../render/ordnance';
import type { WildCtx, Wonder } from '../../wilds/kit';
import { crash, ping, puff, roar, thud } from '../../strange/office/sound';
import { hangOf, type Hang } from './spots';
import { PASS, type Ask } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), e = V(), q0 = new THREE.Quaternion();
export const pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;
/** Seconds the big gun takes to fill, how long before it goes off it stops following, and metres from the line within which it hurts. */
export const FILL = 9, LOCK = 1.5, WIDE = 900;

/** What a moon is doing: the player is flying at it, in it, or has it on the line. */
export abstract class MoonThing implements Wonder {
  readonly look: Moon; readonly def: MoonDef; protected c: WildCtx; protected time = 0; protected now = 0; private state = -1; private due: { at: number; run: () => void }[] = [];
  constructor(readonly triad: Triad, readonly id: MoonId, c: WildCtx) { this.c = c; this.def = MOONS[id]; this.look = new Moon(c.world, id); this.place(); this.dress(true); }
  get ready() { return true; }
  get state_() { return this.triad.R.moon(this.id); }
  get R() { return this.triad.R; }
  /** The player is in the thick of something here. */ get busy() { return false; }
  get calm() { return true; } get engaged() { return this.busy || this.triad.aiming; }
  get sub(): string | undefined { const s = this.state_; return s === YOURS ? 'Yours' : s === GONE ? 'Broken' : s === OUT ? 'Out of action' : 'The Paramount’s'; }
  protected place() { this.look.centre.copy(this.c.at); this.triad.hang.lie(this.look.quat); if (this.look.lean) this.look.quat.multiply(q0.setFromAxisAngle(a.set(0.5, 0, 0.87), this.look.lean)); }
  /** As it ought to look for whoever's it is now. */
  protected dress(at = false) {
    const s = this.state_; if (s === this.state) return; this.state = s; const L = this.look; L.power = s === HIS || s === YOURS ? 1 : 0.03; L.flag = s === HIS ? 1 : s === OUT ? 0.25 : 0; if (s === YOURS) L.paint('#8dffd2', '#8dffd2', this.id === 0 ? '#1fae86' : '#2fd6a4'); if (s !== GONE && at) L.broken = 0; if (at && s === GONE) { L.broken = 1; L.tilt = SLANT.wide; } if (at && s === OUT && this.id === 1) L.lean = 0.16;
  }
  say(line: string, who = this.def.commander) { this.c.shout(who, line); const d = this.c.audio.desk; ping(d, 900, 0.05, 0.06, 'square'); puff(d, 1800, 0.06, 0.25, 0.03); }
  protected after(secs: number, run: () => void) { this.due.push({ at: this.now + secs, run }); }
  protected hushDue() { this.due = []; }
  /** Seen to, for good: the state, the deed, and sixteen wards that feel a little lighter. */
  settleAs(to: 1 | 2 | 3, deed: string, why: string) { const R = this.R; if (R.moon(this.id)) return; R.moon(this.id, to); R.do(deed); for (const w of WARD_IDS) R.sway(w, -4, why, true); this.c.say('The whole city has seen it', why); const left = [0, 1, 2].filter((i) => !R.moon(i as MoonId)).length; this.c.announce(this.def.name, to === YOURS ? 'It is yours now. Its guns look after you over Venar Prime.' : to === GONE ? 'Broken for good. They can see it from the street.' : left ? 'Out of action. The city has noticed.' : 'All three are out of action.', 8); }
  update(dt: number, c: WildCtx) { this.c = c; this.now += dt; this.time = c.time; this.triad.frame(c, dt); this.place(); this.dress(); if (this.due.length) { const go = this.due.filter((x) => x.at <= this.now); if (go.length) { this.due = this.due.filter((x) => x.at > this.now); for (const g of go) g.run(); } } this.step(dt, c); { const B = this.triad.hang.body; this.look.pale = 1.1 * smoothstep(2.5e5, 5e4, c.cam.distanceTo(B.pos) - B.def.radius); } this.look.update(dt, c.time, c.cam); }
  away(dt: number, c: WildCtx) { this.c = c; this.now += dt; this.place(); this.indoors(dt, c); this.look.update(dt, c.time, c.cam); }
  protected abstract step(dt: number, c: WildCtx): void; protected indoors(_dt: number, _c: WildCtx) {}
  gap(p: V3) { return this.look.gap(p); }
  limit(p: V3) { return Math.max(300, this.gap(p) * 0.35); }
  wall(from: V3, dir: V3, range: number) {
    // March along it: these are big and plain, and most shots are nowhere near.
    const to = a.copy(this.look.centre).sub(from), along = to.dot(dir), R = this.def.r * 2.45; if (to.lengthSq() - along * along > R * R || along < -R || along - R > range) return Infinity; let t = 0; for (let i = 0; i < 24 && t < range; i++) { const g = this.look.gap(b.copy(from).addScaledVector(dir, t)); if (g < 4) return t; t += Math.max(g, 6); } return Infinity;
  }
  debut(): { pos: V3; look: V3; speed?: number } | null {
    // Beside it, with its two sisters and the city behind it if they can be had.
    const me = this.look.centre, P = this.triad.hang.body.pos, out = V().copy(me).sub(P).normalize(), row = V().copy(this.triad.moonAt(2)).sub(this.triad.moonAt(0)).normalize(), side = this.id === 0 ? 1 : -1, sun = V().copy(me).negate().normalize(); const d = out.multiplyScalar(0.72).addScaledVector(row, -side * 0.75).addScaledVector(sun, 0.35).normalize();
    return { pos: me.clone().addScaledVector(d, this.def.r * 3.3), look: me.clone().addScaledVector(row, side * this.def.r * 0.5), speed: 0 };
  }
  abstract hail(): void;
  prompts(): [string, string][] { const t = this.triad; if (t.call?.thing === this) return [['G', `Answer ${this.def.commander.split(' ').slice(-1)[0]}`]]; return this.c.within && !this.busy && this.state_ !== GONE && !this.c.talk.isOpen ? [['G', this.state_ === HIS || this.state_ === YOURS ? `Hail ${this.def.name}` : 'Hail it']] : []; }
  goal(): { title: string; step: string } | null { return null; }
  sights(): { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] { const s = this.triad.signs(this); return s ? [s] : []; }
  foes(): readonly Foe[] { return []; }
  struck(_id: string, _n: number, _at: V3, _s: Shot, _mine: boolean) {}
  steer(_dt: number, _i: FlightInput, _f: Flight) { return false; }
  /** A conversation: a page at a time. */
  talk(line: string, options: Ask[], who = this.def.commander, title = this.def.rank, css = this.def.css) { const T = this.c.talk; T.open({ name: who, title, css, radio: true, line, options: options.map(([label, pickIt, note, off]) => ({ label, note, off, pick: () => { if (!pickIt) { T.close(); return; } pickIt(); } })) }); }
  protected bye() { this.c.talk.close(); }
  dispose() { this.look.dispose(); this.triad.left(this); }
}

/** What the three have in common: where they hang, who goes between them, whom they stop, and whom they shoot at. */
export class Triad {
  readonly hang: Hang; private life: MoonLife; things: (MoonThing | null)[] = [null, null, null]; R!: WildCtx['reign']; private seen = -1; private fx: Beams; private time = { value: 0 }; private glow = { value: new THREE.Color(1, 0.15, 0.08) }; private fxg = new THREE.Group();
  /** Somebody up there wants a word. */ call: { thing: MoonThing; t: number } | null = null; private quiet = 20; private out = false; private was = V(); private jumped = 20; /** They are after the player: seconds of it left. */ anger = 0;
  private gun: { thing: MoonThing; t: number; at: V3; to: V3; locked: boolean; dud: boolean; fired: number; foe?: Foe } | null = null; private rest = 30; private docks: V3[]; private feet: V3[]; private mids: V3[]; private on = [1, 1, 1];
  private static all = new WeakMap<PlanetBody, Triad>();
  static maker: (t: Triad, id: MoonId, c: WildCtx) => MoonThing;
  static of(c: WildCtx): Triad { const body = c.world.planets.find((p) => p.def.prime)!; let t = Triad.all.get(body); if (!t) Triad.all.set(body, (t = new Triad(c, body))); return t; }
  constructor(private c: WildCtx, body: PlanetBody) {
    this.hang = hangOf(body); this.R = c.reign; this.life = new MoonLife(c.world, c.world.thrifty ? 12 : 22); this.fx = new Beams(4, c.world.pipe.depthUniforms, this.time, this.glow); this.fx.mesh.renderOrder = 3; this.fxg.add(this.fx.mesh); c.world.fx.add(this.fxg);
    const u = V(...UNDER).normalize(), R = body.def.radius; this.mids = this.hang.at.map((p) => p.clone()); this.docks = this.hang.at.map((p, i) => p.clone().addScaledVector(V().copy(u).multiplyScalar(R).sub(p).normalize(), MOONS[i]!.r * 1.1)); this.feet = this.hang.at.map((p, i) => u.clone().addScaledVector(p.clone().normalize(), 0.06 + i * 0.03).normalize().multiplyScalar(R + 6000));
  }
  thing(id: MoonId, c: WildCtx): MoonThing { const t = Triad.maker(this, id, c); this.things[id] = t; return t; }
  left(t: MoonThing) { this.things[t.id] = null; if (this.things.every((x) => !x)) { this.life.dispose(); this.c.world.fx.remove(this.fxg); this.fx.mesh.geometry.dispose(); this.fx.mesh.material.dispose(); Triad.all.delete(this.hang.body); } }
  moonAt(i: number) { return this.hang.marks[i]!.pos; }
  get busy() { return this.things.some((t) => t?.busy); }
  /** Once a frame, whichever of them asks first. */
  frame(c: WildCtx, dt: number) {
    if (c.time === this.seen) return; this.seen = c.time; this.c = c; const P = this.hang.body, here = c.here; this.time.value = c.time % 3600; this.hang.step(here, dt);
    this.jumped = this.was.distanceTo(here) > 15e4 + dt * 4e5 ? 0 : this.jumped + dt; this.was.copy(here); const nearest = Math.min(...this.hang.marks.map((m) => m.pos.distanceTo(c.cam))); for (let i = 0; i < 3; i++) this.on[i] = this.R.moon(i as MoonId) === HIS || this.R.moon(i as MoonId) === YOURS ? 1 : 0;
    { const inv = q0.copy(this.hang.quat).invert(), cam = e.copy(c.cam).sub(P.pos).applyQuaternion(inv); this.lifeTurn(cam, c.time, nearest); }
    this.anger = Math.max(0, this.anger - dt); this.quiet -= dt; this.customs(c, dt); this.guns(c, dt);
  }
  private zero = V(); private lifeTurn(cam: V3, time: number, near: number) { this.life.update(time, this.zero, cam, this.docks, this.feet, this.mids, this.on, near); this.life.turn(this.hang.quat); }

  // ---- Who goes there

  private customs(c: WildCtx, dt: number) {
    const P = this.hang.body, d = c.here.distanceTo(P.pos);
    if (this.call) { this.call.t -= dt; const th = this.call.thing; if (!c.flying && !c.talk.isOpen) this.call = null; else if (c.flying && c.input.pressed('KeyG')) { c.input.eat('KeyG'); this.call = null; this.quiet = 900; this.ask(th); } else if (this.call.t <= 0) { this.call = null; this.quiet = 900; if (this.wanted) { th.say('No answer. Very well. We have a way of ringing that is harder to ignore.'); this.rest = 4; } else th.say(pick(PASS.shrug)); } return; }
    if (c.flying && !this.busy && c.input.pressed('KeyG')) { const t = this.things.find((x) => x && c.here.distanceTo(x.look.centre) < x.def.r * 2.6 && x.state_ !== GONE); if (t) { c.input.eat('KeyG'); t.hail(); return; } }
    // Only somebody who is flying in by hand, and has been for a little while: whoever came by the Places list has been let through already.
    if (d > 1.75e6) this.out = true; if (!c.flying || this.jumped < 12 || this.busy || !this.R.his) return;
    if (this.out && d < 1.6e6 && d > 9e5 && this.quiet <= 0) { this.out = false; const th = this.things.filter((t): t is MoonThing => !!t && t.state_ === HIS).sort((p, q) => p.look.centre.distanceTo(c.here) - q.look.centre.distanceTo(c.here))[0]; if (!th) return; this.call = { thing: th, t: 26 }; th.say(th.def.hail); c.say(`${th.def.name} is calling you`, 'Press G to answer. Nobody has to.'); }
  }
  /** The big gun is filling, and it is for the player. Nobody else gets to ring. */ get aiming() { return !!this.gun && !this.gun.foe; }
  get wanted() { return this.anger > 0 || (this.R.his && this.R.side === 'rising' && this.R.s.step >= 3); }
  private ask(th: MoonThing) {
    const c = this.c, T = c.talk, P = PASS.by[th.id], pass = (line: string) => { this.R.do('moons.passed'); this.page(th, line, [['Thank you', null]]); }, fee = 120 + th.id * 40, regime = this.R.side === 'regime';
    const no = () => { this.page(th, P.refuse, [['Fly on', () => { T.close(); this.anger = Math.max(this.anger, this.R.side === 'rising' ? 120 : 0); if (this.R.side !== 'rising') th.say(P.letgo); }, this.R.side === 'rising' ? 'They will shoot' : 'They will sulk'], ['All right, all right', () => this.ask(th)]]); };
    this.page(th, P.open, [
      ...(regime ? [['I am on the Paramount’s business', () => pass(P.salute)] as Ask] : []),
      [P.charm[0], () => pass(P.charm[1])], [P.wrong[0], () => this.page(th, P.wrong[1], [['Look all you like', () => this.inspect(th)], [`Pay the fine, ${fee} cr`, () => { c.pay(-fee, 'Fine'); pass(P.paid); }, undefined, c.deals.p.credits < fee ? 'You cannot afford it' : undefined]])],
      ['Come and look, then', () => this.inspect(th), 'An inspection'], ...(c.member() ? [['I subscribe to the Paramount’s page', () => pass(P.fan)] as Ask] : []), [`Pay the visiting fee, ${fee} cr`, () => { c.pay(-fee, 'Visiting fee'); pass(P.paid); }, undefined, c.deals.p.credits < fee ? 'You cannot afford it' : undefined], ['None of your business', no],
    ]);
  }
  /** They look the ship over, and something round has been found. Three ways out of it, and no way to lose. */
  private inspect(th: MoonThing) {
    const P = PASS.by[th.id], thing = pick(PASS.round), yes = (l: string) => () => { this.R.do('moons.passed'); this.page(th, l, [['Good day', null]]); }; thud(this.c.audio.desk, 0.4); ping(this.c.audio.desk, 660, 0.1, 0.5);
    this.page(th, P.found.replace('%', thing), [[`It is not round. It is a square that has been through a lot`, yes('A veteran. I see. My apologies to it. Carry on.')], ['I was bringing it here to have it straightened', yes('Were you. That is the most correct thing anybody has said to me this week.')], ['Throw it out of the airlock', yes(`Thank you. It is going round the planet now. It is doing it in a circle. I wish you had not done that.`)]]);
  }
  private page(th: MoonThing, line: string, options: Ask[]) { th.talk(line, options); }

  // ---- The big gun

  /** Whether anything large is between two points. */
  private clear(from: V3, to: V3, but: MoonThing) { const d = a.copy(to).sub(from), L = d.length(); d.divideScalar(L); const hit = (p: V3, r: number) => { b.copy(p).sub(from); const t = clamp(b.dot(d), 0, L); return b.addScaledVector(d, -t).length() < r; }; if (hit(this.hang.body.pos, this.hang.body.def.radius + 45e3)) return false; return !this.things.some((t) => t && t !== but && hit(t.look.centre, t.def.r)); }
  private guns(c: WildCtx, dt: number) {
    const B = this.fx, cam = c.cam; B.reset(); this.fxg.position.set(0, 0, 0); const P = this.hang.body, me = c.here, alt = me.distanceTo(P.pos) - P.def.radius; this.rest -= dt; const G = this.gun;
    if (!G) {
      if (this.rest > 0 || !c.flying || this.busy || alt < 90e3 || alt > 2e6) return;
      if (this.wanted) { const list = this.things.filter((t): t is MoonThing => !!t && t.state_ === HIS && me.distanceTo(t.look.centre) > t.def.r * 2.2 && this.clear(t.look.globe(t.look.muzzle(), V()), me, t)); this.rest = 8; if (list.length) this.load(pick(list)); }
      else { const t = this.things.find((x) => x?.state_ === YOURS), f = t && c.foes.find((o) => !o.id.startsWith('wild:') && o.pos.distanceTo(me) < 40e3 && this.clear(t.look.globe(t.look.muzzle(), V()), o.pos, t)); this.rest = 3; if (t && f) { this.load(t, f); t.say(pick(PASS.cover)); } }
      return;
    }
    const L = G.thing.look, from = L.globe(L.muzzle(), V()), long = G.foe ? 4 : FILL; if (G.fired < 0) {
      G.t += dt; L.charge = Math.min(1, G.t / long); L.alarm = 1; const left = long - G.t;
      if (!G.foe && (!c.flying || this.busy || alt < 70e3 || !this.clear(from, me, G.thing))) { L.charge = 0; L.alarm = 0; this.gun = null; this.rest = 22; G.thing.say(pick(PASS.lost)); return; }
      if (G.foe && G.foe.hull <= 0) { L.charge = 0; L.alarm = 0; this.gun = null; this.rest = 15; return; }
      if (!G.locked) { G.at.copy(G.foe ? G.foe.pos : me).addScaledVector(G.foe ? G.foe.vel : c.flight.vel, LOCK + 0.1); if (left < LOCK) { G.locked = true; if (!G.foe) { ping(c.audio.desk, 1320, 0.25, 0.3, 'square'); ping(c.audio.desk, 1320, 0.25, 0.3, 'square', 0.18); } } }
      const beat = Math.floor(G.t * (1 + 3 * L.charge)); if (!G.foe && beat !== this.beat) { this.beat = beat; ping(c.audio.desk, 180 + 420 * L.charge, 0.12, 0.25, 'sawtooth'); }
      this.glow.value.copy(L.glow); const dir = b.copy(G.at).sub(from).normalize(), far = from.distanceTo(G.at); B.add(from.clone().sub(cam), a.copy(from).addScaledVector(dir, far * 1.6).sub(cam), G.locked ? 30 : 12, (G.locked ? 0.5 : 0.1 + 0.15 * L.charge) * (0.7 + 0.3 * Math.sin(G.t * 30)), 1, 0.4);
      if (left <= 0) { if (G.dud) { L.charge = 0; L.alarm = 0; this.gun = null; this.rest = 70; crash(c.audio.desk, 0.3); G.thing.say('… It went click. We will try again on Thursday. Carry on.'); this.R.do('moons.click'); return; } G.fired = 0; G.to.copy(from).addScaledVector(dir, far * 3); roar(c.audio.desk, 1.2); thud(c.audio.desk, 1); const off = b.copy(G.foe ? G.foe.pos : me).sub(from).cross(dir).length(); if (G.foe) { c.traffic?.hurt(G.foe.id, 2000, 'flag', G.foe.pos.clone(), 'lance'); c.ord.blast(G.foe.pos, V(), 90); } else if (off < WIDE) { c.hurt(30, from); c.shake(1.4); c.flight.vel.addScaledVector(dir, 260); } else { c.shake(0.6 * smoothstep(20e3, 0, off)); if (off < 9000) c.say('Missed', `By ${Math.round(off / 10) * 10} metres. It needs time to fill again.`); } }
    } else { G.fired += dt; const k = 1 - smoothstep(0.5, 1.4, G.fired); L.charge = 0; L.shot = { to: G.to, power: k, reach: smoothstep(0, 0.12, G.fired) }; if (G.fired > 1.4) { L.shot = null; L.alarm = 0; this.gun = null; this.rest = G.foe ? 14 : 34 + Math.random() * 20; } }
    B.flush();
  }
  private beat = 0;
  private load(t: MoonThing, foe?: Foe) { this.gun = { thing: t, t: 0, at: V(), to: V(), locked: false, dud: t.id === 2 && !foe, fired: -1, foe }; if (!foe) { t.say(pick(PASS.warn)); this.c.say(`${t.def.name} is filling its big gun`, `${FILL} seconds. Turn hard just before it fires, get behind something, or go down into the air.`); } }
  signs(t: MoonThing) {
    const G = this.gun; if (G?.thing === t && !G.foe && G.fired < 0) return { key: 'moon-gun', pos: t.look.globe(t.look.muzzle(), V()), label: G.locked ? 'Turn now' : `Big gun, ${Math.ceil(FILL - G.t)} s`, sub: G.locked ? 'It has stopped following you' : 'It is following you', css: '#ff6a58', edge: true };
    if (this.call?.thing === t) return { key: 'moon-call', pos: t.look.centre, label: t.def.name, sub: 'Calling you', css: t.def.css, edge: true }; return null;
  }
}
