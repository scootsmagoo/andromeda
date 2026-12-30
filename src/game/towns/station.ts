import * as THREE from 'three';
import { CELLS, COVER, NODES, PASS, PrecinctDeck, SPOT } from '../../render/precinct-deck';
import { LIVERY, dressed } from '../../render/uniforms';
import { hash32, Rng } from '../../core/rng';
import type { HullStyle } from '../../universe/civ';
import { properName } from '../../universe/names';
import type { PeopleId } from '../../universe/peoples';
import type { ArmId } from '../../universe/smallarms';
import type { TalkOption } from '../../ui/talk';
import type { Act, Ctx, Room, Sight } from '../field';
import type { Guard } from '../firefight';
import { Skirmish } from '../skirmish';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();

export interface StationOptions {
  style: HullStyle; town: string; seed: number; order: number; peoples: readonly PeopleId[]; /** What this town makes of the uniform. */ dye?: Parameters<typeof dressed>[4];
  /** Brought in, rather than walked in. */ jailed: boolean;
  /** What it says on the sheet, what it costs, and how long it would take instead. */ what(): string; fine(): number;
  /** Weapons of the player's that are in this building. */ held(): string[]; reclaim(): void;
  /** Settled, one way or another: out of the front door with everything. */ release(how: 'paid' | 'served' | 'work'): void;
  /** Out of the front door the other way. */ fled(): void;
  /** What else can be done at the counter. */ counter(): TalkOption[];
  /** Somebody has started shooting in here. */ riot(): void;
  /** Hands on them again. */ caught(): void;
}

/** Inside a precinct: `PrecinctDeck` and whoever is on duty. Visitors stay their side of the counter. */
export class Station implements Room {
  readonly deck: PrecinctDeck;
  readonly quarry = undefined;
  private crew: Skirmish; private placed = false; private wired = false; private out: boolean; private free = false; private loud = 0; private t = 0;
  private wits = new WeakMap<Guard, { i: number; t: number; know: number }>(); private called = 0; private said = 0; private gone = false;
  constructor(private c: Ctx, readonly o: StationOptions) {
    this.deck = new PrecinctDeck(c.world, o.style, 'precinct', `${o.town} precinct`, o.seed);
    this.out = !o.jailed;
    const L = LIVERY[o.style], kind = (arm: ArmId, hull: number) => ({ name: '', hull, shield: 0, arm, aim: 0.2, nerve: 0 }), who = (i: number, title: string) => ({ name: `${title} ${properName(new Rng(hash32(o.seed, i)))}`, seed: hash32(o.seed, i) });
    this.crew = new Skirmish(c, {
      room: this.deck, seed: o.seed, truce: true, friends: false, nodes: NODES, cover: COVER, dress: (g) => dressed(o.style, 'desk', g.seed, g.id ? o.peoples : [], o.dye),
      guards: [{ pos: SPOT.clerk.clone(), face: V(0, 0, 1), room: 0, rank: 'hand', as: { kind: kind('sidearm', 45), ...who(1, 'Sergeant') } }, { pos: SPOT.beat[1]!.clone(), face: V(0, 0, 1), room: 0, rank: 'hand', beat: 12, as: { kind: kind('sidearm', 40), ...who(2, L.one) } }, { pos: SPOT.beat[2]!.clone(), face: V(1, 0, 0), room: 0, rank: 'hand', beat: 12, as: { kind: kind('sidearm', 40), ...who(3, L.one) } }].slice(0, o.order > 0.35 ? 3 : 2) as never,
      onAlarm: () => { if (!this.free) this.rouse(); },
    });
  }
  /** The door of the player's own cell is shut. */
  get locked() { return this.o.jailed && this.deck.want[0]! < 0.5; }
  private get sergeant() { return this.crew.fight?.guards[0] ?? null; }

  update(dt: number, c: Ctx) {
    const w = c.walker; this.t += dt; this.said -= dt;
    if (w && w.on.station === this.deck && !this.placed) { this.placed = true; if (this.o.jailed) { w.pos.copy(SPOT.cell); w.vel.set(0, 0, 0); c.armed.draw(false, w); } }
    this.deck.update(dt, c.time, c.cam);
    if (!this.placed) return;
    this.crew.update();
    const f = this.crew.fight;
    if (f && !this.wired) {
      this.wired = true; f.stern = true; f.together = 1;
      f.lines = { alarm: ['They are out of the cell!', 'Shut the front door!'], fight: ['Mind the filing!', 'Stay down!'], cover: ['Behind the counter!'], flank: ['Going round the desks!'], hit: ['I am hit!'], shield: ['Shield is gone!'], hunt: ['They cannot have gone far.', 'Check the cells.'], friend: ['Officer down!'], reload: ['Reloading!'], win: ['Right. Back in you go.'], off: ['As you were.'], retreat: ['Back!'] };
      f.lead = (g, d) => this.lead(g, d);
      for (const g of f.guards) g.arm = 'sidearm';
    }
    if (f && c.feet && !this.out && Math.abs(c.feet.x) < PASS + 0.2) this.out = true;
    // Leaving with the door still officially shut is a crime of its own.
    if (this.o.jailed && this.out && !this.gone && c.feet && c.feet.z > 5 && !this.free) this.rouse();
  }
  private rouse() { this.free = true; this.crew.sour(); if (!this.o.jailed) this.o.riot(); }

  private grip = 0; /** Three pairs of hands are no quicker than one. */ private held = -1; private after = new Map<Guard, V3>();
  /** Somebody loose without a gun is not shot at: they are walked back. Whoever has one gets the other thing. */
  private round(g: Guard, dt: number): boolean {
    const f = this.crew.fight!, c = this.c, me = f.standsAt as V3, d = g.pos.distanceTo(me);
    if (c.armed.drawn || this.shot > 0) { this.shot -= dt; if (c.armed.drawn) this.shot = 5; return false; }
    g.look.drawn *= Math.exp(-dt * 5); g.look.aim *= Math.exp(-dt * 5);
    if (d < 1.5 && f.sees(g)) { f.halt(g); f.face(g, me, dt, 9); if ((c.walker?.vel.length() ?? 0) < 2.5 && this.held !== c.time) { this.held = c.time; this.grip += dt; } if (this.grip > 1.6) { this.grip = 0; c.shout(g.name, 'Right. Back in you go.'); this.o.caught(); } return true; }
    this.grip = Math.max(0, this.grip - dt * 0.12);
    // Only when they have moved: a new way round starts at the nearest corner, which may be the one just passed.
    const last = this.after.get(g); if (!f.going(g) || !last || last.distanceTo(me) > 0.8) { this.after.set(g, me.clone()); f.send(g, me.clone(), g.id ? 4.3 : 3.2); }
    return true;
  }
  private shot = 0;
  /** What each of them does until something happens. */
  private lead(g: Guard, dt: number): boolean {
    const f = this.crew.fight!, c = this.c; if (this.free) return this.round(g, dt);
    let m = this.wits.get(g); if (!m) this.wits.set(g, (m = { i: g.id * 2, t: 2, know: 0 }));
    const me = f.standsAt as V3, d = g.pos.distanceTo(me); g.look.drawn *= Math.exp(-dt * 5); g.look.aim *= Math.exp(-dt * 5); m.t -= dt;
    if (this.o.jailed && this.out) {
      // Walking about in here without leave. It takes them a moment to believe it.
      const sees = d < 15 && (a.copy(me).sub(g.pos).setY(0).normalize().dot(g.face) > 0.35 || d < 1.6) && f.sees(g);
      m.know = sees ? m.know + dt * (d < 6 ? 2.4 : 1.2) : Math.max(0, m.know - dt * 0.5);
      if (m.know > 0.25) { f.halt(g); f.face(g, me, dt, 6); if (this.said <= 0) { this.said = 4; c.shout(g.name, 'Hold on. Who let you out?'); } if (m.know > 1) this.rouse(); return true; }
    }
    if (this.loud > 0 && g.id !== 0) { this.loud -= dt; if (!f.going(g) && g.pos.distanceTo(SPOT.bars) > 2.6) f.send(g, V(0, 0, -8.8), 2.6); if (this.loud < 5 && g.pos.distanceTo(SPOT.bars) < 3.2) { f.face(g, me, dt, 5); if (this.said <= 0) { this.said = 6; c.shout(g.name, 'Leave that door alone, please.'); } } return true; }
    if (g.id === 0) {
      const to = this.called > 0 ? a.set(-0.6, 0, -10.1) : a.copy(SPOT.clerk); this.called -= dt;
      if (g.pos.distanceTo(to) > 0.5) { if (!f.going(g)) f.send(g, to.clone(), 1.9); } else f.face(g, d < 9 ? me : V(0, 0, 20), dt, 3);
      return true;
    }
    if (f.going(g)) return true;
    if (m.t > 0) { f.face(g, a.copy(g.pos).add(V(Math.sin(m.i * 2.1 + this.t * 0.4) * 4, 0, Math.cos(m.i * 2.1) * 4)), dt, 1.6); return true; }
    m.i++; m.t = 4 + (hash32(this.o.seed, m.i, g.id) % 60) / 10; const B = SPOT.beat; f.send(g, B[hash32(m.i, g.id, this.o.seed) % B.length]!.clone(), 1.25);
    return true;
  }

  // ---- The counter, the bars and the lock

  acts(feet: V3): Act[] {
    const c = this.c, o = this.o, out = this.crew.acts(feet), calm = !this.free;
    if (this.locked) {
      out.push({ key: 'lock', pos: SPOT.lock, reach: 1.7, label: 'Pick the lock', do: () => c.touch.pick({ name: 'The cell door', seed: hash32(o.seed, this.t | 0), hard: 0.35 + o.order * 0.5, pos: SPOT.lock.clone(), won: () => this.spring(false), lost: () => { this.loud = 9; c.say('The lock has jammed', 'Somebody is coming to look.', true); } }) });
      out.push({ key: 'force', pos: V(-2.2, 0, -7.7), reach: 1.4, label: 'Force the door. Everybody will hear', hold: 3.2, do: () => this.spring(true) });
      out.push({ key: 'bars', pos: SPOT.bars, reach: 2.0, label: 'Call the sergeant', do: () => { this.called = 40; this.talk(); } });
      out.push({ key: 'bunk', pos: SPOT.bunk, reach: 1.9, label: 'Lie down and serve your time', hold: 1.2, do: () => o.release('served') });
      return out;
    }
    if (calm && !o.jailed) out.push({ key: 'desk', pos: SPOT.desk, reach: 2.6, label: 'Talk to the sergeant', off: this.sergeant?.state === 'down' ? 'Nobody is on duty' : null, do: () => this.talk() });
    const held = o.held(); if (held.length) out.push({ key: 'locker', pos: SPOT.locker, reach: 1.8, label: 'Take your weapons back', hold: 1.5, do: () => { this.deck.lidOpen = 1; o.reclaim(); this.grip = 0; if (this.free && c.walker && c.armed.kit.current) c.armed.draw(true, c.walker); } });
    CELLS.forEach((q, i) => { if (i && this.free && this.deck.want[i]! < 0.5) out.push({ key: `cell${i}`, pos: V(q.s * PASS, 0, q.z + 1.1), reach: 1.4, label: 'Open the cell', hold: 0.8, do: () => { this.deck.want[i] = 1; c.audio.gear(); } }); });
    return out;
  }
  sights(): Sight[] {
    if (!this.o.jailed) return [];
    if (this.locked) return [];
    return [...(this.o.held().length ? [{ key: 'locker', pos: V(8.2, 2.5, -0.6), label: 'Evidence locker', sub: 'Your weapons', job: true, edge: true }] : []), { key: 'way out', pos: V(0, 2.8, 9.6), label: 'Front door', sub: 'The way out', css: '#8fb8ff', edge: true }];
  }
  /** The cell is open. */
  private spring(loud: boolean) {
    this.deck.want[0] = 1; this.c.audio.gear(); this.c.shake(loud ? 0.5 : 0.1);
    if (loud) { this.c.audio.crash(0.5, 1, false); this.c.say('The door is open', 'Everybody heard it.', true); this.rouse(); } else this.c.say('The door is open', 'Nobody has noticed yet. Stay behind them.');
  }
  /** Leaving by the front: for whoever owns this to call before the room goes. */
  leaving() { if (this.o.jailed && !this.gone) { this.gone = true; this.o.fled(); } }

  private talk() {
    const { c, o } = this, T = c.talk, name = this.sergeant?.name ?? 'Sergeant', title = `${o.town} precinct`, css = '#8fb8ff', have = c.deals.p.credits, close = () => T.close(), fine = o.fine(), what = o.what();
    const say = (line: string, back = true) => T.open({ name, title, css, line, options: [{ label: back ? 'Go on' : 'Goodbye', pick: () => (back ? this.talk() : close()) }] });
    if (o.jailed) {
      T.open({ name, title, css, line: `It says ${what}. You can pay ${fine} credits, you can sit it out, or you can do something useful for the town. I would take the third one. The soup in here is mine and I am not proud of it.`, options: [
        { label: `Pay ${fine} credits`, off: have < fine ? 'You cannot afford it' : undefined, pick: () => { close(); c.deals.earn(-fine); o.release('paid'); } },
        { label: 'Serve the time', note: 'About five minutes pass', pick: () => { close(); o.release('served'); } },
        { label: 'Do some work for the town', note: 'Three small jobs near here, and your weapons back afterwards', pick: () => { close(); o.release('work'); } },
        { label: 'Where are my things?', pick: () => say('In the locker by the front office, with a label on. We do not lose things here. We lost a hat once.') },
        { label: 'Say nothing', pick: close }] });
      return;
    }
    const held = o.held().length, owes = fine > 0;
    T.open({ name, title, css, line: owes ? `Ah. It is you. There is a sheet on you for ${what}, and it stands at ${fine} credits. Paying it here is the quickest way out of my evening.` : held ? 'You are square with us. There are some things of yours in the locker, if you would like them.' : 'Good day. Lost something, found something, or done something?', options: [
      ...(owes ? [{ label: `Pay ${fine} credits`, off: have < fine ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-fine); o.release('paid'); this.talk(); c.audio.confirm(); } }] : []),
      ...(held ? [{ label: 'Collect your weapons', off: owes ? 'Pay the fine first' : undefined, pick: () => { this.deck.lidOpen = 1; o.reclaim(); close(); } }] : []),
      ...o.counter(), { label: 'Goodbye', pick: close }] });
  }
  dispose() { this.crew.dispose(); this.deck.dispose(); }
}
