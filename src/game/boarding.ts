import * as THREE from 'three';
import { Rng } from '../core/rng';
import { FightScene } from '../render/guards';
import { PrizeDeck, type Crate } from '../render/prize';
import type { Contact, Traffic } from '../render/traffic';
import type { World } from '../render/world';
import { prizeId, resale, type PrizeClass, type PrizeId } from '../universe/arms';
import { SMALL_ARM, SMALL_ARMS, slotHint, type ArmId } from '../universe/smallarms';
import { GOOD } from '../universe/trade';
import { PIRATE_SIDE } from '../universe/trouble';
import type { Armed } from './armed';
import type { Audio } from './audio';
import { cr, type Dealings } from './dealings';
import { Firefight, type Ally } from './firefight';
import type { Flight } from './flight';
import type { Locals } from './locals';

type Say = (title: string, sub?: string, bad?: boolean) => void;
/** Metres of clear space between hulls at which the lock can take over. */
const REACH = 1400;
/** What a safe is worth, by ship. */
const PURSE: Record<string, number> = { shuttle: 250, interceptor: 400, courier: 900, gunship: 1100, freighter: 1000, hauler: 1600, barge: 700, capital: 6000 };

const FOUND = ['And a very worn pair of slippers. You leave the slippers.', 'And a letter to somebody called Mum. You post it later.', 'Under a jumper with a duck on it.', 'And half a sandwich. The good half is gone.', 'In a sock. The other sock is just a sock.', 'And a poster of a tractor.', 'Behind a photograph of somebody’s dog. A very good dog.', 'And a book called Boarding Actions for Beginners.'];
const seedless = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0);

/** Going through somebody else's front door, with or without knocking. */
export class Boarding {
  deck: PrizeDeck | null = null;
  ship: Contact | null = null;
  /** Asked in, rather than coming in. */
  guest = false;
  /** Came in through a lock that nobody opened. */
  forced = false;
  fight: Firefight | null = null;
  /** Nobody left who objects. */
  won = false;
  inside = false;
  onLine: (name: string, text: string) => void = () => {};
  onFall: () => void = () => {};
  /** Something was opened, or the whole ship was won. */
  onFind: (ship: Contact) => void = () => {};
  /** Whoever came along and is prepared to be shot at. */
  party: () => Ally[] = () => [];
  /** Ships that have stopped for the player: whether as hosts, and since when. */
  private waiting = new Map<string, { guest: boolean; t: number }>();
  private goods: { good: string; n: number }[] = [];
  private share: { good: string; n: number }[][] = [];
  private rng = new Rng(1);
  private tag = '';
  /** One new weapon a ship, and no two lockers alike. */
  private armoury = false;
  private pockets = 0;
  private scene: FightScene | null = null;

  constructor(private world: World, private deals: Dealings, private locals: Locals, private armed: Armed, private audio: Audio, private say: Say) {}

  private get traffic(): Traffic | null { return this.locals.traffic; }

  expect(c: Contact, guest: boolean) { this.waiting.set(c.id, { guest, t: 0 }); }
  release(c: Contact) {
    this.waiting.delete(c.id);
    this.traffic?.heave(c.id, false);
  }
  willing(c: Contact) { return c.boardable && !c.snug && (c.adrift || c.hove); }

  /** The ship that could be docked with from here. */
  near(from: THREE.Vector3): Contact | null {
    let best: Contact | null = null, bd = REACH;
    for (const c of this.traffic?.contacts ?? []) {
      const d = c.pos.distanceTo(from) - c.radius;
      if (d < bd && this.willing(c)) { bd = d; best = c; }
    }
    return best;
  }

  dock(c: Contact, f: Flight, forced = false) {
    const t = this.traffic;
    if (!t || !t.hold(c.id, true)) return false;
    this.end();
    t.hold(c.id, true);
    this.ship = c;
    this.forced = forced;
    this.guest = !forced && !c.adrift && !!this.waiting.get(c.id)?.guest;
    this.won = this.armoury = false;
    this.pockets = seedless(c.id);
    let seed = 7;
    for (let i = 0; i < c.id.length; i++) seed = (seed * 31 + c.id.charCodeAt(i)) >>> 0;
    seed = (seed ^ Math.round(c.hullMax * 13)) >>> 0;
    this.rng = new Rng(seed);
    this.tag = `${seed.toString(36)}-${Math.floor(this.deals.p.clock).toString(36)}`;
    this.goods = t.manifest(c).map((g) => ({ ...g }));
    this.deck = new PrizeDeck(this.world, { id: c.id, name: c.name, cls: c.cls === 'interceptor' ? 'shuttle' : c.cls, faction: c.faction, seed, hullRadius: c.radius, hullHalf: c.half, guestRadius: f.perf.radius, guestClearance: 0 });
    this.deck.pos.copy(c.pos);
    this.deck.quat.copy(c.quat);
    this.deck.power = c.adrift ? 0.45 : 1;
    // What the ship carries is spread over whatever crates there are to carry it in.
    const boxes = this.deck.crates.filter((q) => q.kind === 'cargo').length || 1;
    this.share = Array.from({ length: boxes }, () => []);
    this.goods.forEach((g) => { for (let i = 0, left = g.n; left > 0; i++) { const n = Math.min(left, Math.max(1, Math.ceil(g.n / boxes))); this.share[i % boxes]!.push({ good: g.good, n }); left -= n; } });
    this.locals.prize = { deck: this.deck, contact: c, crew: this.guest ? Math.max(2, Math.min(16, t.crewOf(c))) : 0 };
    f.comeAlongside(this.deck, this.deck.docks[0]!);
    return true;
  }

  /** Through the lock. */
  enter() {
    const d = this.deck!, c = this.ship!, first = !this.fight;
    this.inside = d.inside = true;
    this.traffic?.hide(c.id, true);
    if (!this.fight) {
      if (this.guest) this.fight = new Firefight(d, { kit: this.armed.kit, frame: d, guards: [], view: (this.scene = this.stage()) });
      else {
        this.muster();
      }
    } else if (this.scene) this.scene.group.visible = true;
    this.join();
    if (this.guest) return;
    this.armed.draw(true, this.walker());
    if (!first) return;
    if (c.side !== PIRATE_SIDE) this.traffic?.trespass(c.id);
    // They were frightened enough to stop. They are not going to start being brave in the corridor.
    if (this.forced) this.fight!.alarm(this.walker()?.pos);
    else if (!c.adrift) this.fight!.yieldAll();
  }
  /** Set by the game: who is walking. */
  walker: () => Parameters<Armed['draw']>[1] = () => null;

  private stage() { return new FightScene(this.world, { faction: this.ship!.faction, max: Math.max(14, this.deck!.spawns.length + 2) }); }
  private muster() {
    const d = this.deck!, allies = this.party();
    // More of us, so they try harder.
    this.fight = new Firefight(d, { kit: this.armed.kit, frame: d, seed: d.def.seed, difficulty: 1.15 + 0.1 * allies.length, allies, view: (this.scene = this.stage()) });
  }
  private join() {
    const f = this.fight!, d = this.deck!;
    this.armed.join(f);
    f.onAlarm = () => { d.alarm = true; this.audio.alarm(); };
    f.onLine = (g, text) => this.onLine(g.name, text);
    f.onClear = () => this.clear();
    f.onAllyLine = (a, text) => this.onLine(a.name, text);
    f.onAllyDown = (a) => this.onLine(a.name, 'I am sitting this one out.');
    f.onFall = () => this.onFall();
    this.armed.onFire = () => { if (this.guest) this.turn(); };
  }
  private clear() {
    if (this.won || this.guest) return;
    this.won = true;
    this.deck!.alarm = false;
    this.audio.discover();
    this.say(`The ${this.ship!.name} is yours to take`, 'Find the pilot’s chair. The crates are yours too.');
  }
  /** Manners have been abandoned. */
  turn() {
    if (!this.guest) return;
    this.guest = false;
    const c = this.ship!, at = this.walker()?.pos;
    this.locals.prize!.crew = 0;
    this.locals.part();
    this.fight?.dispose();
    this.muster();
    this.join();
    this.armed.draw(true, this.walker());
    this.fight!.alarm(at);
    this.traffic?.trespass(c.id);
    this.say('You have outstayed your welcome', 'The crew has gone to fetch something heavier than biscuits.', true);
  }

  leave() {
    if (!this.inside) return;
    this.inside = false;
    if (this.deck) this.deck.inside = false;
    if (this.ship) this.traffic?.hide(this.ship.id, false);
    this.armed.join(null);
    if (!this.scene) return;
    this.scene.group.visible = this.scene.tracers.fx.visible = this.scene.tracers.solid.visible = false;
  }

  /** Lets go of the ship altogether. */
  end() {
    this.leave();
    const c = this.ship;
    this.fight?.dispose();
    this.fight = this.scene = null;
    if (c) {
      this.traffic?.hold(c.id, false);
      if (c.hove) this.release(c);
    }
    if (this.locals.prize?.deck === this.deck) this.locals.prize = null;
    this.deck?.dispose();
    this.deck = this.ship = null;
    this.guest = this.won = this.forced = false;
  }

  /** `f` is the player's ship: once it is away, so is all this. `along` are the feet of whoever came along. */
  update(dt: number, f: Flight, feet: THREE.Vector3 | null, along: readonly THREE.Vector3[] = []) {
    for (const [id, w] of this.waiting) {
      const c = this.traffic?.contacts.find((q) => q.id === id);
      w.t += dt;
      if (!c) this.waiting.delete(id);
      else if (c !== this.ship && (w.t > 240 || c.pos.distanceTo(f.pos) > 30e3)) this.release(c);
    }
    const d = this.deck;
    if (!d) return;
    if (f.berth?.station !== d) return this.end();
    if (this.inside && feet) d.movers = [feet, ...along, ...(this.fight?.allies ?? []).map((g) => g.pos), ...(this.fight?.guards ?? []).filter((g) => g.state !== 'down').map((g) => g.pos)];
    if (this.inside && this.scene) this.scene.tracers.fx.visible = this.scene.tracers.solid.visible = true;
  }

  // ---- What there is to do in there. Points are in the deck's own axes.

  atLock(p: THREE.Vector3) { return !!this.deck && p.distanceTo(this.deck.airlock.pos) < 2; }
  atSeat(p: THREE.Vector3) { return !!this.deck && p.distanceTo(this.deck.seat.pos) < 1.7; }
  crateNear(p: THREE.Vector3): number {
    let best = -1, bd = 1.5;
    this.deck?.crates.forEach((c, i) => { const d = c.pos.distanceTo(p); if (!c.open && d < bd) { bd = d; best = i; } });
    return best;
  }
  crateName(i: number) { return { cargo: 'crate', locker: 'locker', safe: 'safe', arms: 'weapons chest' }[this.deck!.crates[i]!.kind]; }

  open(i: number) {
    const d = this.deck!, c = d.crates[i]!;
    if (this.guest) this.turn();
    d.openCrate(i);
    this.audio.gear();
    const [title, sub] = this.loot(c, d.crates.filter((q) => q.kind === 'cargo').indexOf(c));
    this.say(title, sub);
    this.onFind(this.ship!);
  }
  private loot(c: Crate, n: number): [string, string] {
    const D = this.deals, worth = PURSE[this.ship!.cls] ?? 400;
    if (c.kind === 'arms' && !this.armoury) {
      const got = this.weapon();
      this.armoury = true;
      if (got) {
        this.armed.take(got);
        return [`${SMALL_ARM[got].name}, by ${SMALL_ARM[got].maker}`, `${SMALL_ARM[got].note} ${slotHint(this.armed.kit.owned.indexOf(got))}`];
      }
    }
    if (c.kind === 'cargo') {
      const all = this.share[n] ?? [], got = all.map((g) => ({ g, k: D.stow(g.good, g.n) })), kept = got.filter((x) => x.k > 0);
      for (const { g, k } of got) { g.n -= k; const m = this.goods.find((q) => q.good === g.good); if (m) m.n -= k; }
      if (!all.length) return ['Packing straw', 'High quality packing straw.'];
      return kept.length ? [kept.map(({ g, k }) => `${k} ${GOOD[g.good]!.name.toLowerCase()}`).join(', '), 'Moved to your hold.'] : ['Your hold is full', `${all.map((g) => GOOD[g.good]!.name).join(' and ')} would have been nice.`];
    }
    const pay = Math.round(worth * (c.kind === 'locker' ? this.rng.range(0.06, 0.25) : c.kind === 'arms' ? this.rng.range(0.2, 0.5) : this.rng.range(0.8, 1.7)));
    D.earn(pay);
    return [cr(pay), c.kind === 'locker' ? FOUND[this.pockets++ % FOUND.length]! : c.kind === 'arms' ? 'No guns you do not have already, but somebody will buy the scopes.' : 'In small, unmarked credits.'];
  }
  /** Something not owned yet, dearer on bigger ships. */
  private weapon(): ArmId | null {
    const cap = { shuttle: 3500, interceptor: 5000, courier: 7000 }[this.ship!.cls as string] ?? Infinity, left = SMALL_ARMS.filter((a) => !this.armed.kit.has(a.id) && a.cost <= cap);
    return left.length ? this.rng.pick(left).id : null;
  }

  /** What a salvage crew pays to come and fetch it. */
  get worth() { return Math.round(resale(this.id) * 0.4); }
  get id(): PrizeId { const c = this.ship!; return prizeId(c.cls as PrizeClass, c.faction, c.variant, this.tag); }
  get cargo() { return this.goods.filter((g) => g.n > 0); }
}
