import * as THREE from 'three';
import type { Contact, Skirmish, Traffic } from '../render/traffic';
import type { ShipClass } from '../render/hulls';
import type { World } from '../render/world';
import { modelOf } from '../universe/arms';
import { FACTIONS } from '../universe/civ';
import { encodeAddress } from '../universe/galaxy';
import { PIRATE_SIDE, frontAt, lonelySpot, sideName, type Bounty, type Front } from '../universe/trouble';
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

  constructor(private world: World, private deals: Dealings, private say: Say) {}

  private get traffic(): Traffic | null { return this.t; }
  private t: Traffic | null = null;

  settle(t: Traffic) {
    this.t = t;
    this.marks = [];
    this.hunts = [];
    this.front = this.battle = this.frontMark = null;
    this.calm = Math.max(this.calm, 100);
    this.epoch = '';
    t.onKill = (v, by) => this.killed(v, by);
    t.onProvoke = (v) => this.provoked(v);
    t.onAdrift = (v) => this.say(`${v.name} is adrift`, v.boardable ? 'Fly close and press L to board her. Or keep shooting, if you are in a mood.' : 'Engines out, nobody steering.');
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
      const f = frontAt(this.world.sys.star, this.world.sys.civ, p.clock);
      if (f?.id !== this.epoch) {
        this.epoch = f?.id ?? '';
        this.front = f;
        this.frontMark = f ? this.spot('front', `Battle: ${sideName(f.a)} and ${sideName(f.b)}`, ['', 'Skirmish', 'Fleet action', 'Major battle'][f.size]!, f.seed, 13e3) : null;
        if (f && p.clock > 20) this.say(f.b === PIRATE_SIDE ? `Pirates are attacking in ${this.world.sys.star.name}` : `${cap(the(f.a))} and ${the(f.b)} are fighting here`, `Both sides pay for help. It is on the places list: N.`);
      }
    }
    this.marks = [...this.hunts.map((h) => h.mark), ...(this.frontMark ? [this.frontMark] : [])];
  }

  /** What each kill in a battle is worth. */
  private killed(v: Contact, by: string) {
    if (by !== 'player') return;
    this.deals.p.score.kills++;
    this.beaten(v);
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
        this.say(`You are with ${the(helped)} now`, 'They have noticed. So have the others.');
      }
      if (helped === B.joined) this.deals.earn(pay);
      if (v.side < 5) this.deals.regard(v.side, -1.5);
    } else if (v.side === PIRATE_SIDE) {
      const home = this.world.sys.civ.faction, pay = { interceptor: 220, gunship: 1100, capital: 12_000 }[v.cls as 'interceptor'] ?? 200;
      if (home) {
        this.deals.regard(home.id, 1.2);
        this.say(whole ? `${v.name} is out of business` : `${v.name} destroyed`, `${home.short} pays ${cr(pay)} for pirates.`);
        this.deals.earn(pay);
      } else if (!whole) this.loot(v);
    } else if (!whole) {
      this.deals.regard(v.side, v.role === 'capital' ? -30 : -9);
      this.loot(v);
    }
  }
  private loot(v: Contact) {
    const got = this.deals.salvage(v.role === 'freight' ? 3 : 1);
    this.say(`${v.name} destroyed`, got ? `Out of the wreck: ${got}.` : 'Nothing worth keeping.');
  }
  private provoked(v: Contact) {
    if (v.side === PIRATE_SIDE || this.battle?.s.ids.includes(v.id)) return;
    this.deals.regard(v.side, -4);
    if (this.deals.p.clock - this.sore < 20) return;
    this.sore = this.deals.p.clock;
    this.say(`${v.name} takes that personally`, v.side >= 0 ? `So will ${the(v.side)}.` : '', true);
  }

  /** How rough the company should be, 1 to 5, from what the player flies. */
  private get weight() {
    const m = modelOf(this.deals.p.ship), s = this.deals.stats;
    return Math.min(5, 1 + Math.log2(((m.hull + m.shield) / 220) * (s.hull / m.hull)) * 0.9 + s.guns * 0.12);
  }

  update(dt: number, s: { pos: THREE.Vector3; loose: boolean; pulsing: boolean; settled: number; snare(): void }) {
    const t = this.traffic, p = this.deals.p;
    if (!t) return;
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
        this.say(`${sideName(F.a)} against ${sideName(F.b)}`, 'Shoot at one side and you are on the other.');
      }
    }
    if (this.battle && F) this.settleBattle(F, this.battle, s.pos);
    this.ambush(dt, t, s);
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
      this.say(mine ? `Victory. ${cap(the(won))} will not forget it` : `${cap(the(won))} ${won === 2 || won === PIRATE_SIDE ? 'have' : 'has'} won`, mine ? `${cr(F.pay)} for your part in it.` : B.joined !== null ? 'You backed the other side. It happens.' : 'They managed without you.');
      if (mine) this.t?.calm();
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
    const w = this.weight, at = s.pos.clone().addScaledVector(new THREE.Vector3().randomDirection(), 5200);
    const classes: ShipClass[] = w < 1.8 ? ['interceptor', 'interceptor'].slice(0, Math.random() < 0.5 ? 1 : 2) as ShipClass[] : w < 3 ? ['interceptor', 'interceptor', 'interceptor'] : w < 4.2 ? ['gunship', 'interceptor', 'interceptor', 'interceptor'] : ['gunship', 'gunship', 'interceptor', 'interceptor', 'interceptor'];
    const them = t.raise({ faction: grudge ? s.settled : PIRATE_SIDE, classes, at, from: 'warp', against: 'player' });
    if (!them.length) return;
    this.say(grudge ? `${sideName(s.settled)} hunters` : 'Pirates', grudge ? 'They have your picture, and it is not a flattering one.' : `${them[0]!.name}: ${DEMANDS[Math.floor(Math.random() * DEMANDS.length)]}`, true);
  }
  /** Nobody jumps a ship that has only just come back to life. */
  rest() { this.calm = 300; }
}
