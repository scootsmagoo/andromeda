import * as THREE from 'three';
import type { Contact, Skirmish, Traffic } from '../render/traffic';
import type { ShipClass } from '../render/hulls';
import { LINES } from '../render/traffic-war';
import type { World } from '../render/world';
import { modelOf } from '../universe/arms';
import { DOMINION, FACTIONS } from '../universe/civ';
import { encodeAddress } from '../universe/galaxy';
import { battleAt, decide, fleetOver, siegeOf, tellNews } from '../universe/war';
import { PIRATE_SIDE, lonelySpot, sideName, type Bounty, type Front } from '../universe/trouble';
import { cr, type Dealings } from './dealings';
import type { Mark } from './flight';

type Say = (title: string, sub?: string, bad?: boolean) => void;
const the = (id: number) => (id === PIRATE_SIDE ? 'the pirates' : FACTIONS[id]?.name.replace(/^The /, 'the ') ?? 'nobody in particular');
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const DEMANDS = ['Evening. This is a robbery. Nothing personal.', 'Nice hold you have there. Shame if it were ours.', 'Cut your engines and we will only take the good stuff.', 'You look like somebody with insurance.'];

/** Everyone with a reason to shoot: wanted ships, battles, pirates on the lanes, and people the player has upset. */
export class Trouble {
  marks: Mark[] = [];
  front: Front | null = null;
  battle: { s: Skirmish; score: [number, number]; joined: number | null; begun: number } | null = null;
  frontMark: Mark | null = null;
  private hunts: { b: Bounty; mark: Mark; ids: string[]; lead: string }[] = [];
  private calm = 200;
  private epoch = '';
  private sore = 0;
  private preyed = 0;
  /** Somebody being robbed not far off, who would like that to stop. */
  private mayday: { mark: Mark; victim: string; name: string; foes: string[]; t: number; met: boolean; hard: number } | null = null;
  /** Seconds until the next one. The first comes early: a pilot should know what the buttons are for. */
  private cry = 70;
  /** A ship of theirs has been beaten by the player, and there will be things floating about. */
  spill: (v: Contact) => void = () => {};
  /** Said over the radio, by name. */
  shout: (who: string, line: string) => void = () => {};
  /** Points the ship at a place worth going to, or back where it was pointed before. */
  point: (m: Mark | null) => void = () => {};

  /** Winning in space has given a system a new owner; and the player has been of use to somebody. */
  onTaken: (by: number) => void = () => {}; onServed: (to: number, size: number) => void = () => {};
  constructor(private world: World, private deals: Dealings, private say: Say) {}

  private get traffic(): Traffic | null { return this.t; }
  private t: Traffic | null = null;

  settle(t: Traffic) {
    this.t = t;
    this.marks = [];
    this.hunts = [];
    this.front = this.battle = this.frontMark = this.mayday = null;
    this.cry = Math.max(this.cry, 40);
    t.war.onSay = (s, line) => this.shout(s.title || s.name, line);
    this.calm = Math.max(this.calm, 100);
    this.epoch = '';
    t.onKill = (v, by) => this.killed(v, by);
    t.onProvoke = (v) => this.provoked(v);
    t.onAdrift = (v) => { if (!this.hushed) this.say(`${v.name} is disabled`, v.boardable ? 'Fly close and press L to board it, or keep shooting to destroy it.' : 'Its engines are out.'); };
    this.sync();
  }

  private spot(key: string, name: string, kind: string, seed: number, room: number): Mark {
    const w = this.world, at = lonelySpot(w.sys.planets, w.sys.civ.stations, w.sys.starRadius, seed);
    return { key, name, kind, pos: new THREE.Vector3(...at.pos), radius: 0, body: w.planets[at.planet]!, spot: room };
  }
  /** Brings the list of trouble up to date with the contracts and the clock. */
  sync() {
    const here = encodeAddress(this.world.sys.star), p = this.deals.p;
    for (const b of p.bounties) if (b.star === here && !this.hunts.some((h) => h.b.id === b.id)) this.hunts.push({ b, mark: this.spot(`b${b.id}`, b.who, `Wanted, ${cr(b.pay)}`, b.seed, 9000), ids: [], lead: '' });
    this.hunts = this.hunts.filter((h) => p.bounties.some((b) => b.id === h.b.id));
    if (!this.battle) {
      const all = battleAt(this.world.sys.star, this.world.sys.civ, p.clock), f = all && fleetOver(all) ? null : all, town = siegeOf(f, this.world.sys);
      if (f?.id !== this.epoch) {
        this.epoch = f?.id ?? '';
        this.front = f;
        this.frontMark = f ? this.spot('front', `Battle: ${sideName(f.a)} and ${sideName(f.b)}`, ['', 'Skirmish', 'Fleet action', 'Major battle'][f.size]!, f.seed, 13e3) : null;
        if (f && p.clock > 20) this.say(f.b === PIRATE_SIDE ? `Pirates are attacking in ${this.world.sys.star.name}` : town ? `${cap(the(f.b))} ${f.b === 4 ? 'are' : 'is'} attacking ${town.city.name}` : `${cap(the(f.a))} and ${the(f.b)} are fighting here`, town ? 'There is a battle in the streets and another in space. Press N to find them.' : 'Both sides pay for help. Press N to find the battle.');
      }
    }
    this.marks = [...this.hunts.map((h) => h.mark), ...(this.frontMark ? [this.frontMark] : []), ...(this.mayday ? [this.mayday.mark] : [])];
  }

  /** What each kill in a battle is worth. */
  /** Anybody at all has gone. */
  fell: (v: Contact) => void = () => {};
  /** A great many ships are about to go adrift at once, and there is no need to go on about it. */
  hushed = false;
  private killed(v: Contact, by: string) {
    this.fell(v);
    // Somebody else finished it off. What falls out is still lying about.
    if (by !== 'player') { if (v.hostile && v.shield < v.shieldMax) this.spill(v); return; }
    this.deals.p.score.kills++;
    this.beaten(v);
    this.spill(v);
  }
  /** A ship taken whole counts for as much as one in pieces. Returns whether anybody respectable will mind. */
  taken(v: Contact) {
    if (v.side !== PIRATE_SIDE && v.side >= 0 && !this.battle?.s.ids.includes(v.id)) this.deals.regard(v.side, v.cls === 'capital' ? -30 : -12);
    else this.beaten(v, true);
  }
  private beaten(v: Contact, whole = false) {
    const hunt = this.hunts.find((h) => h.lead === v.id), B = this.battle;
    if (hunt) {
      this.deals.claim(hunt.b);
      this.sync();
    } else if (B?.s.ids.includes(v.id) && this.front) {
      const lost = v.side === this.front.a ? 0 : 1, helped = lost ? this.front.a : this.front.b, pay = { interceptor: 350, gunship: 1500, capital: 9000 }[v.cls as 'interceptor'] ?? 300;
      B.score[lost ? 0 : 1]++;
      if (B.joined === null) {
        B.joined = helped;
        this.say(`You have joined ${the(helped)}`, 'They pay for each enemy you destroy. The other side will attack you.');
      }
      if (helped === B.joined) this.deals.earn(pay);
      if (v.side < FACTIONS.length) this.deals.regard(v.side, -1.5);
      // Nobody minds that sort of thing being done to the Dominion.
      if (v.side === DOMINION) for (const f of FACTIONS) if (f.id !== DOMINION) this.deals.regard(f.id, 0.4);
    } else if (v.side === PIRATE_SIDE) {
      const home = this.world.sys.civ.faction, pay = { interceptor: 220, gunship: 1100, capital: 12_000 }[v.cls as 'interceptor'] ?? 200;
      if (home) {
        this.deals.regard(home.id, 1.2);
        this.say(whole ? `${v.name} captured` : `${v.name} destroyed`, `${cr(pay)} bounty from ${the(home.id)}.`);
        this.deals.earn(pay);
      } else if (!whole) this.say(`${v.name} destroyed`, 'No bounty here. Fly close to the wreck to collect its cargo.');
    } else if (!whole) {
      this.deals.regard(v.side, v.role === 'capital' ? -30 : -9);
      this.say(`${v.name} destroyed`, `${v.side >= 0 ? `Your standing with ${the(v.side)} has dropped. ` : ''}Fly close to the wreck to collect its cargo.`);
    }
  }
  private provoked(v: Contact) {
    if (v.side === PIRATE_SIDE || this.battle?.s.ids.includes(v.id)) return;
    this.deals.regard(v.side, -4);
    if (this.deals.p.clock - this.sore < 20) return;
    this.sore = this.deals.p.clock;
    this.say(`${v.name} is now hostile`, v.side >= 0 ? `Your standing with ${the(v.side)} has dropped.` : '', true);
  }

  /** How rough the company should be, 1 to 5, from what the player flies. */
  private get weight() {
    const m = modelOf(this.deals.p.ship), s = this.deals.stats;
    return Math.min(5, 1 + Math.log2(((m.hull + m.shield) / 220) * (s.hull / m.hull)) * 0.9 + s.guns * 0.12);
  }

  update(dt: number, s: { pos: THREE.Vector3; look: THREE.Vector3; loose: boolean; pulsing: boolean; settled: number; snare(): void }) {
    const t = this.traffic, p = this.deals.p;
    if (!t) return;
    t.war.rough = this.weight;
    if (Math.floor(p.clock) % 5 === 0) this.sync();
    for (const h of this.hunts) {
      if (h.ids.length || h.mark.pos.distanceTo(s.pos) > 60e3) continue;
      const out = t.raise({ faction: PIRATE_SIDE, classes: h.b.classes, at: h.mark.pos, from: 'here', against: 'player', wanted: h.b.pay, title: h.b.who, name: h.b.ship, hold: true });
      h.ids = out.map((c) => c.id);
      h.lead = h.ids[0] ?? '';
    }
    for (const h of this.hunts) {
      // The mark follows the ship it is for. If they slip away, they will be back at the same spot.
      const c = t.contacts.find((q) => q.id === h.lead);
      if (c) h.mark.pos.copy(c.pos);
      else if (h.lead && h.mark.pos.distanceTo(s.pos) > 80e3) { h.ids = []; h.lead = ''; }
    }
    const F = this.front, M = this.frontMark;
    if (F && M && !this.battle) {
      const d = M.pos.distanceTo(s.pos);
      if (d < 200e3) for (const side of [F.a, F.b]) if (this.preyed !== F.seed) t.prepare(side, ['interceptor', 'gunship', ...(F.size > 1 ? ['capital' as ShipClass] : [])]);
      if (d < 200e3) this.preyed = F.seed;
      if (d < 70e3) {
        this.battle = { s: t.skirmish(F.a, F.b, M.pos, F.size), score: [0, 0], joined: null, begun: p.clock };
        this.say(`${sideName(F.a)} against ${sideName(F.b)}`, 'Shoot at one side to join the other.');
      }
    }
    if (this.battle && F) this.settleBattle(F, this.battle, s.pos);
    if (this.mayday) this.rescue(dt, t, s.pos); else this.distress(dt, t, s);
    this.ambush(dt, t, s);
  }

  /** Close to somebody who needs help, which is no time for a chat. */
  get near() { return !!this.mayday?.met; }
  /** Whoever is calling for help at the moment. */
  get calling() { return this.mayday && !this.mayday.met ? this.mayday.name : null; }

  /** Who turns up to rob somebody, by how much ship there is to stop them. */
  private crowd(): ShipClass[] {
    const w = this.weight, k = Math.random() < 0.5;
    return w < 1.8 ? (k || !this.deals.p.score.kills ? ['interceptor'] : ['interceptor', 'interceptor']) : w < 3 ? ['interceptor', 'interceptor', 'interceptor'] : w < 4.2 ? ['gunship', 'interceptor', 'interceptor', 'interceptor'] : ['gunship', 'gunship', 'interceptor', 'interceptor', 'interceptor'];
  }
  /** A call for help, close enough to answer. */
  private distress(dt: number, t: Traffic, s: { pos: THREE.Vector3; look: THREE.Vector3; loose: boolean; pulsing: boolean; settled: number }) {
    if (!s.loose || s.pulsing || this.battle || this.mayday || t.contacts.some((c) => c.hostile) || (this.cry -= dt) > 0) return;
    this.cry = 12;
    const w = this.world, at = new THREE.Vector3(), first = !this.deals.p.score.kills;
    let ok = false;
    for (let i = 0; i < 14 && !ok; i++) {
      at.randomDirection().multiplyScalar(0.9).add(s.look).normalize().multiplyScalar(38e3 + Math.random() * 34e3).add(s.pos);
      ok = w.planets.every((b) => b.pos.distanceTo(at) - b.def.radius > Math.max(14e3, b.atmoTop * 1.1)) && w.sys.civ.stations.every((q) => Math.hypot(q.pos[0] - at.x, q.pos[1] - at.y, q.pos[2] - at.z) > 22e3) && at.length() > w.sys.starRadius * 3;
    }
    if (!ok) return;
    const side = s.settled >= 0 ? s.settled : -1, [v] = t.raise({ faction: side, classes: [Math.random() < 0.7 ? 'freighter' : 'hauler'], at, from: 'here', against: null, hold: true });
    if (!v) return;
    t.strand(v.id, true);
    const out = new THREE.Vector3().randomDirection().multiplyScalar(900).add(at), them = t.raise({ faction: PIRATE_SIDE, classes: this.crowd(), at: out, from: 'here', against: side, skill: first ? [0, 0] : undefined });
    t.sour(them.map((c) => c.id));
    this.mayday = { mark: { key: 'mayday', name: `The ${v.name}`, kind: 'Distress call', pos: v.pos.clone(), radius: 0, body: w.nearest, spot: 2600 }, victim: v.id, name: v.name, foes: them.map((c) => c.id), t: 0, met: false, hard: them.length + (them.some((c) => c.cls === 'gunship') ? 3 : 0) };
    this.sync();
    this.point(this.mayday.mark);
    this.say(`Distress call from the ${v.name}`, `${them.length === 1 ? 'One raider' : `${them.length} raiders`} attacking it, ${Math.round(at.distanceTo(s.pos) / 1000)} km away. Press J to fly there.`, true);
  }
  private rescue(dt: number, t: Traffic, pos: THREE.Vector3) {
    const M = this.mayday!, v = t.contacts.find((c) => c.id === M.victim), left = M.foes.filter((id) => t.contacts.some((c) => c.id === id && !c.adrift)), near = M.mark.pos.distanceTo(pos) < 16e3;
    M.t += dt;
    if (v) M.mark.pos.copy(v.pos);
    if (near) M.met = true;
    const done = (title: string, sub: string, bad = false) => { this.mayday = null; this.point(null); this.cry = 210 + Math.random() * 170; this.sync(); this.say(title, sub, bad); };
    if (!v) return done(`The ${M.name} was destroyed`, M.met ? 'The raiders got it.' : 'You did not get there in time.', true);
    if (!left.length) {
      t.strand(v.id, false);
      const pay = 250 + 220 * M.hard;
      this.deals.earn(pay);
      if (v.side >= 0) this.deals.regard(v.side, 3);
      this.shout(v.name, LINES.thanks[Math.floor(Math.random() * LINES.thanks.length)]!);
      this.spill(v);
      return done(`The ${M.name} is safe`, `${cr(pay)} reward from the crew.`);
    }
    // Nobody came. It is over by the time anybody asks.
    if (!M.met && M.t > 240) {
      for (const id of [M.victim, ...left]) t.remove(id);
      done(`The ${M.name} was destroyed`, 'You did not get there in time.', true);
    }
  }

  private settleBattle(F: Front, B: NonNullable<Trouble['battle']>, pos: THREE.Vector3) {
    const won = B.s.over(), far = this.frontMark!.pos.distanceTo(pos) > 250e3;
    if (won === null && !far) return;
    if (won !== null) {
      const lost = won === F.a ? F.b : F.a, mine = B.joined === won;
      this.deals.regard(won, mine ? 6 + F.size * 3 : 0);
      if (mine) {
        this.deals.regard(lost, -3 - F.size);
        this.deals.p.score.battles++;
        this.deals.earn(F.pay);
      }
      this.say(mine ? `Your side won: ${the(won)}` : `${cap(the(won))} ${won === 2 || won === PIRATE_SIDE ? 'have' : 'has'} won`, mine ? `You earned ${cr(F.pay)}.` : B.joined !== null ? 'Your side lost, so you are not paid.' : '');
      if (mine) this.t?.calm();
      // With a town to fight over, winning up here only makes it easier for whoever is down there.
      const sys = this.world.sys, town = siegeOf(F, sys), took = decide(F, sys.star, won, 'fleet', !town && won < FACTIONS.length);
      if (took) this.onTaken(won);
      if (F.b !== PIRATE_SIDE) tellNews(took ? `${cap(the(won))} ${won === 4 ? 'have' : 'has'} taken ${sys.star.name} from ${the(lost)}` : `${cap(the(won))} won the battle in space at ${sys.star.name}`, won);
      if (mine && F.b !== PIRATE_SIDE) this.onServed(won, F.size);
      if (mine && town) this.say(`The streets of ${town.city.name} are still being fought over`, 'Land there to finish it.');
    }
    this.deals.over = F.id;
    this.battle = this.front = this.frontMark = null;
    this.sync();
  }

  /** Pirates like a full hold and a quiet road. */
  private ambush(dt: number, t: Traffic, s: { pos: THREE.Vector3; loose: boolean; pulsing: boolean; settled: number; snare(): void }) {
    if (!s.loose || s.pulsing || this.battle || t.contacts.some((c) => c.hostile)) return;
    const p = this.deals.p, full = Math.min(1, this.deals.used / 30), grudge = s.settled >= 0 && p.standing[s.settled]! <= -40;
    this.calm -= dt * (0.6 + full * 1.1 + (s.settled < 0 ? 0.25 : 0) + (grudge ? 1.2 : 0));
    if (this.calm > 0) return;
    this.calm = 330 + Math.random() * 260;
    // They sow the lane with something that drags a ship back to a walking pace.
    s.snare();
    const at = s.pos.clone().addScaledVector(new THREE.Vector3().randomDirection(), 5200), classes = this.crowd();
    const them = t.raise({ faction: grudge ? s.settled : PIRATE_SIDE, classes, at, from: 'warp', against: 'player' });
    if (!them.length) return;
    this.say(grudge ? `${sideName(s.settled)} hunters are attacking you` : 'Pirates are attacking you', grudge ? 'They hunt you because your standing with them is so low.' : `${them[0]!.name}: ${DEMANDS[Math.floor(Math.random() * DEMANDS.length)]}`, true);
  }
  /** Nobody jumps a ship that has only just come back to life. */
  rest() { this.calm = 300; this.cry = Math.max(this.cry, 120); }
}
