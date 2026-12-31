import { spellOn } from '../game/strange/spell';
import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { ShotKind } from '../universe/arms';
import { FACTIONS } from '../universe/civ';
import { PIRATES, type ShipClass } from './hulls';
import type { Body, Ordnance } from './ordnance';
import type { Ship, Traffic } from './traffic';
import { CRIPPLED, GRACE, Prizes } from './traffic-prize';

/**
 * How other people fight. A ship in a fight is flown from here instead of by its job in traffic.ts:
 * in, a run with the guns, out again, round for another. Big ships stand off and trade broadsides.
 */

/** Hull and shield by class. The player starts with 120 and 100, and does about 70 a second at best. */
export const TOUGH: Record<ShipClass, readonly [hull: number, shield: number]> = {
  shuttle: [70, 40], courier: [120, 80], interceptor: [105, 75], gunship: [520, 420], freighter: [480, 240], hauler: [700, 280], barge: [820, 180], capital: [12_000, 8_000],
};
/** Pirates are built for being shot at by somebody whose guns go where they are pointed. */
const STOUT = 1.4;
/** Quiet seconds before a shield starts to come back, and the share of it that returns each second. */
export const QUIET = 7, REGAIN = 0.05;

export interface Guns { kind: ShotKind; damage: number; speed: number; range: number; /** Shots a second in a burst. */ rate: number }
/** What other people carry. Gentler than the shop's stock against the player; FAIR makes up for it between themselves. */
export const ARMS = {
  fighter: { kind: 'pulse', damage: 4, speed: 900, range: 1500, rate: 4 },
  heavy: { kind: 'cannon', damage: 13, speed: 1300, range: 2300, rate: 0.9 },
  turret: { kind: 'pulse', damage: 3.5, speed: 900, range: 1900, rate: 1.5 },
  flak: { kind: 'flak', damage: 7, speed: 700, range: 1800, rate: 0.7 },
  missile: { kind: 'missile', damage: 34, speed: 430, range: 5200, rate: 0.06 },
  /** The whole burn. Only ever pointed at something its own size. */
  lance: { kind: 'lance', damage: 800, speed: 0, range: 7000, rate: 0.1 },
} as const satisfies Record<string, Guns>;
const FAIR = 2.4;
/** Small ships throw each other about too much to hit often, so what does land has to count. */
const SMALL = 7;
/** At most this many fly at the player at once; the rest wait their turn. */
const TURNS = 2;
/** Most ships that may be fighting at one time. */
export const FIGHTERS = 46;
/** Damage the player may do to a bystander before anybody takes it personally. */
const SLIP = 18;

/** How good somebody is at this, 0 to 3, and what that changes. */
export type Skill = 0 | 1 | 2 | 3;
export const SKILL: readonly { word: string; /** Error of aim. */ off: number; turn: number; pace: number; /** Hull and shield, for pirates: the green ones fly what they could afford. */ tough: number; jink: number; /** Chance of thinking better of it once hurt. */ nerve: number; flares: number; missiles: number; /** Seconds to notice a missile. */ wits: number }[] = [
  { word: 'Green', off: 2, turn: 0.8, pace: 0.9, tough: 0.75, jink: 0.5, nerve: 0.6, flares: 0, missiles: 0, wits: 9 },
  { word: '', off: 1.25, turn: 1, pace: 1, tough: 1, jink: 1, nerve: 0.42, flares: 1, missiles: 0, wits: 1.6 },
  { word: 'Veteran', off: 0.8, turn: 1.1, pace: 1.08, tough: 1.15, jink: 1.3, nerve: 0.3, flares: 2, missiles: 2, wits: 0.9 },
  { word: 'Ace', off: 0.5, turn: 1.25, pace: 1.15, tough: 1.4, jink: 1.6, nerve: 0.15, flares: 3, missiles: 3, wits: 0.45 },
];
/** How a fighter likes to go about it: a pass and away, sitting on somebody's tail, or missiles from the edge of things. */
export type Temper = 'slash' | 'tail' | 'stand';
/** What everybody has said over an open channel at some point. */
export const LINES = {
  hurt: ['That is quite enough of that.', 'I have just remembered an appointment.', 'My ship is on fire. I am taking it personally, elsewhere.', 'Not paid for this. Not paid at all, in fact.'],
  back: ['Right. Where were we.', 'I have had a sit down and I am still angry.', 'Shields are back. So am I.'],
  help: ['I could use a hand here. Any hand.', 'Friends? Now would be good.', 'Everybody who owes me money, come here at once.'],
  lone: ['Oh. It is just me, then.', 'I would like it noted that I was against this.'],
  mind: ['You have a missile lock on us. Is that on purpose?', 'Excuse me. We are the wrong ship. We are always the wrong ship.', 'Something in here is beeping and we think it is you.', 'We are pointing at our own transponder. Please read it.'],
  thanks: ['You came. Nobody ever comes. Take what you like of theirs.', 'We are in one piece, which is a personal best.', 'We owe you one. It is in the canister. Do not shake it.'],
} as const;

/** Shields first, then hull. Returns whether the shield took all of it. */
export function absorb(s: { hull: number; shield: number }, damage: number): boolean {
  const took = Math.min(s.shield, damage);
  s.shield -= took;
  s.hull = Math.max(0, s.hull - (damage - took));
  return took >= damage && damage > 0;
}
/** One step of a shield coming back. */
export function regain(s: { shield: number; shieldMax: number }, quiet: number, dt: number) {
  // The bigger the shield, the longer it takes to fill.
  if (quiet > QUIET && s.shield < s.shieldMax) s.shield = Math.min(s.shieldMax, s.shield + s.shieldMax * REGAIN * Math.min(1, Math.sqrt(200 / s.shieldMax)) * dt);
}

type P3 = { x: number; y: number; z: number };
/** Seconds until a shot at `speed`, thrown from a moving ship, meets a moving mark. Infinity if it never can. */
export function meet(from: P3, fromVel: P3, to: P3, toVel: P3, speed: number): number {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, u = toVel.x - fromVel.x, v = toVel.y - fromVel.y, w = toVel.z - fromVel.z;
  const A = u * u + v * v + w * w - speed * speed, B = x * u + y * v + z * w, C = x * x + y * y + z * z;
  if (Math.abs(A) < 1e-6) return B < 0 ? -C / (2 * B) : C < 1e-9 ? 0 : Infinity;
  const disc = B * B - A * C;
  if (disc < 0) return Infinity;
  const r = Math.sqrt(disc), t0 = (-B - r) / A, t1 = (-B + r) / A, lo = Math.min(t0, t1), hi = Math.max(t0, t1);
  return lo >= 0 ? lo : hi >= 0 ? hi : Infinity;
}
/** Where to point so that the two arrive together. Good for a sight on the player's display too. */
export function leadPoint(from: THREE.Vector3, fromVel: THREE.Vector3, to: THREE.Vector3, toVel: THREE.Vector3, speed: number, out: THREE.Vector3): THREE.Vector3 {
  const t = Math.min(meet(from, fromVel, to, toVel, speed), 6);
  return out.set(to.x + (toVel.x - fromVel.x) * t, to.y + (toVel.y - fromVel.y) * t, to.z + (toVel.z - fromVel.z) * t);
}

/** One ship's part in a fight. */
export interface Fight {
  /** Here for the place, not the player: with nobody to chase it goes back to circling. */
  camp?: boolean;
  mode: 'hold' | 'close' | 'run' | 'break' | 'evade' | 'stand' | 'flee' | 'idle';
  /** Seconds left in this mode. */
  t: number;
  foe: Body | null;
  look: number;
  /** Which way to break or jink; for big ships, which side to circle. */
  dir: THREE.Vector3;
  /** Steady error of aim, radians each way; worked down as a run goes on. */
  off: THREE.Vector2;
  gun: number; burst: number; turret: number; missile: number; lance: number;
  jink: number;
  /** Sides it has come to fight: 'player', or a faction. */
  prey: 'player' | number | null;
  at: THREE.Vector3;
  battle: Battle | null;
  /** Seconds with nobody left to fight, or nobody near. */
  bored: number;
  /** Seconds the player has been out of reach. */
  lost: number;
  /** What it was doing before. */
  was: Ship['job'];
  raised: boolean;
  skill: Skill; temper: Temper;
  flares: number;
  /** Missiles left, and seconds one has been following it. */
  rack: number; chased: number;
  /** Has broken off once already, and means to be back. */
  cowed: boolean; back: boolean;
  /** Cannot warp out: it is what the distress call was about. */
  stuck?: boolean;
}
export interface Battle { sides: [number, number]; at: THREE.Vector3; ships: [Ship[], Ship[]]; full: [number, number]; won: number | null }

const V = () => new THREE.Vector3();
const to = V(), nose = V(), up = V(), aim = V(), want = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), rel = V();
const qa = new THREE.Quaternion(), m4 = new THREE.Matrix4();
const big = (s: { cls: ShipClass }) => s.cls === 'capital';
const armed = (c: ShipClass) => c === 'interceptor' || c === 'gunship' || c === 'capital';
/** Metres a second in a fight, and radians a second round a corner. */
const PACE: Record<ShipClass, readonly [number, number]> = { interceptor: [215, 1.25], gunship: [120, 0.6], capital: [42, 0.07], shuttle: [230, 1], courier: [250, 0.8], freighter: [150, 0.25], hauler: [130, 0.2], barge: [110, 0.18] };

export class War {
  battles: Battle[] = [];
  /** Sides the player has made an enemy of. */
  readonly foes = new Set<number>();
  private tick = 0;
  /** Seconds the player has been under attack by pirates, and whether help has been sent. */
  private plea = 0;
  private helped = false;
  private calls: { wait: number; side: number; at: THREE.Vector3; against: 'player' | number; by?: Ship }[] = [];
  /** How rough the company may get, 1 to 5. Set by the game from what the player flies. */
  rough = 1;
  /** Seconds until any pirate may shout for help again. */
  private hush = 0;
  private spoke = 0;
  /** Something said over an open channel. */
  onSay: (s: Ship, line: string) => void = () => {};
  private onRun = 0;
  private stationHits = 0;
  constructor(private tr: Traffic) {}
  say(s: Ship, about: keyof typeof LINES, force = false) {
    if ((this.spoke > 0 && !force) || s.pos.distanceTo(this.tr.player.pos) > 12e3) return;
    this.spoke = 5;
    const l = LINES[about];
    this.onSay(s, l[Math.floor(Math.random() * l.length)]!);
  }

  get ord(): Ordnance | null { return this.tr.ordnance; }

  // ------------------------------------------------------------ who fights whom

  /** Crippled or surrendered: nothing to do with any fight. */
  out(s: Ship) { return s.adrift || s.hove || s.held; }
  enemy(s: Ship, o: Ship): boolean {
    if (s === o || s.side === o.side || o.dead || o.going || this.out(o)) return false;
    const f = s.fight, g = o.fight;
    // The player's escort bothers only whoever is bothering the player.
    if (s.ward) return o.hostile && !!g;
    if (f?.battle) return g?.battle === f.battle || (g?.prey === s.side);
    if (o.side === PIRATES && s.side !== PIRATES) return !!g && (g.prey !== null || g.foe !== null || s.role === 'patrol');
    return (f && f.prey === o.side) || (!!g && g.prey === s.side) || (s.side === PIRATES && !!g && g.foe === (s as Body));
  }

  enlist(s: Ship, prey: Fight['prey'], raised = false): Fight {
    if (s.fight) { if (s.fight.prey === null || prey === 'player') s.fight.prey = prey; return s.fight; }
    const was = s.job, green = this.rough < 1.8, roll = Math.random();
    // Soldiers know their trade. Pirates are whoever turned up, and the ones a small ship meets are mostly learning.
    const skill: Skill = s.side !== PIRATES ? (roll < 0.25 ? 2 : 1) : green ? (roll < 0.62 ? 0 : 1) : roll < 0.3 / this.rough ? 0 : roll < 1 - this.rough * 0.13 ? 1 : roll < 1 - this.rough * 0.035 ? 2 : 3;
    this.tr.detach(s);
    s.job = 'fight';
    s.fight = {
      mode: armed(s.cls) ? (big(s) ? 'stand' : 'close') : 'flee', t: armed(s.cls) ? 0 : 26, foe: null, look: 0, dir: V().randomDirection(), off: new THREE.Vector2(), gun: Math.random(), burst: 0, turret: Math.random(), missile: 6 + Math.random() * 12, lance: 3 + Math.random() * 7,
      jink: 0, skill, temper: 'slash', flares: 0, rack: 0, chased: 0, cowed: false, back: false, prey, at: s.pos.clone(), battle: null, bored: 0, lost: 0, was, raised,
    };
    if (armed(s.cls)) this.train(s, skill);
    return s.fight;
  }
  /** Makes somebody as good as this at it, with a ship and habits to match. */
  train(s: Ship, skill: Skill) {
    const f = s.fight, K = SKILL[skill], r = Math.random();
    if (!f) return;
    f.skill = s.skill = skill;
    f.temper = skill < 1 ? 'slash' : r < 0.4 ? 'slash' : r < 0.75 || !K.missiles ? 'tail' : 'stand';
    f.flares = big(s) ? 4 : s.cls === 'gunship' ? Math.max(1, K.flares) : K.flares;
    f.rack = s.cls === 'gunship' ? 99 : big(s) ? 0 : K.missiles;
    f.missile = 5 + Math.random() * 9;
    if (s.side !== PIRATES || big(s) || s.quiet < 90) return;
    s.hull = s.hullMax = Math.round(TOUGH[s.cls][0] * K.tough * STOUT); s.shield = s.shieldMax = Math.round(TOUGH[s.cls][1] * K.tough * STOUT);
  }

  /** The nearest thing worth shooting at, with a preference for one's own size. */
  private pick(s: Ship): Body | null {
    const f = s.fight!, me = this.tr.player;
    let best: Body | null = null, score = Infinity;
    if (s.hostile && me.alive) { score = s.pos.distanceTo(me.pos) * (big(s) ? 1.6 : f.prey === 'player' ? 0.35 : 0.7); best = me; if (score > 45e3) { best = null; score = Infinity; } }
    for (const o of this.tr.ships) {
      if (!this.enemy(s, o)) continue;
      const d = s.pos.distanceTo(o.pos);
      if (d > (f.battle ? 60e3 : s.ward ? 48e3 : 14e3)) continue;
      // Fighters split between fighters and bigger game; warships look for warships. A little chance keeps them from all choosing the same.
      const k = d * (big(s) ? (big(o) ? 0.3 : o.cls === 'gunship' ? 1.5 : 6) : big(o) ? 2 : 1) * (o.fight?.foe === s ? 0.7 : 1) * (0.75 + 0.5 * Math.random()) * (f.foe === o ? 0.7 : 1);
      if (k < score) { score = k; best = o; }
    }
    return best;
  }

  // ------------------------------------------------------------ being hurt

  /** `kind` matters once: guns stop a ship before they finish it, and a missile does not know how to stop. */
  hurt(id: string, damage: number, by: string, point?: THREE.Vector3, kind?: ShotKind) {
    const tr = this.tr, s = tr.ships.find((q) => q.id === id), mine = by === 'player';
    if (!s) {
      // Stations shrug it off, but they do notice.
      const st = tr.halls.find((q) => q.id === id);
      if (st && point) this.ord?.hullHit(point, st.vel, 1.6);
      if (st && mine && (this.stationHits += damage) > 90 && st.faction >= 0) { this.stationHits = -400; this.anger(st.faction, st.pos, null); }
      return;
    }
    if (s.dead || s.here < 0.5) return;
    if (s.held || (mine && s.adrift && s.out < GRACE)) { if (point) this.ord?.hullHit(point, s.vel, 0.8); return; }
    const from = mine ? null : tr.ships.find((q) => q.id === by), at = point ?? s.pos;
    // Tied up at a dock with only passers-by shooting, or caught by a stray round in somebody else's quarrel: sparks and nothing more.
    const safe = (!mine && s.snug) || (from && !this.enemy(from, s) && !this.enemy(s, from));
    if (safe) { if (s.shield > 0) this.ord?.shieldHit(s, at, 0.4, this.tint(s)); return; }
    s.quiet = 0;
    // Fleets trade blows for minutes, so there is time to get there and matter. The player's shots count in full.
    if (from && s.fight?.battle && from.fight?.battle) damage *= 0.36;
    const held = absorb(s, damage);
    if (mine) s.mine += damage;
    const k = Math.pow(damage / 8, 0.45);
    if (held) this.ord?.shieldHit(s, at, clamp(0.5 * k, 0.35, 1.5), this.tint(s)); else this.ord?.hullHit(at, s.vel, clamp(0.8 * k * Math.pow(s.radius / 15, 0.3), 0.7, 7));
    // The player's guns stop a ship before they finish it. After that it takes meaning it.
    if (mine && kind !== 'missile' && Prizes.spared(s) && s.hull < s.hullMax * CRIPPLED(s.cls)) {
      s.hull = Math.max(s.hull, s.hullMax * CRIPPLED(s.cls) * 0.6);
      if (!s.hostile) this.provoke(s);
      this.tr.cripple(s.id);
      return;
    }
    if (s.hull <= 0) { this.kill(s, by, kind); return; }
    if (s.adrift) return;
    if (mine) {
      s.grudge += damage;
      if (!s.hostile && (s.grudge > SLIP || s.side === PIRATES)) this.provoke(s);
    } else if (from && !s.fight) this.enlist(s, from.side);
    const f = s.fight;
    if (!f) return;
    if (f.mode === 'hold') { f.mode = armed(s.cls) ? 'close' : 'flee'; f.t = Math.max(f.t, 30); }
    if (mine && !held) this.waver(s);
    if ((f.mode as string) === 'flee') return;
    if ((f.mode === 'close' || f.mode === 'run') && !big(s) && f.jink <= 0 && Math.random() < (s.cls === 'gunship' ? 0.06 : 0.28) * SKILL[f.skill].jink) { f.mode = 'evade'; f.t = 1.2 + Math.random() * 1.3; f.dir.randomDirection(); f.jink = 5 + Math.random() * 4; }
  }
  /** Bare hull showing: whether to shout for friends, and whether to stay. */
  private waver(s: Ship) {
    const f = s.fight!, left = s.hull / s.hullMax, K = SKILL[f.skill];
    if (s.side !== PIRATES || f.battle || big(s) || f.mode === 'flee') return;
    // A starting ship is left to finish the fight it is in.
    if (this.rough >= 1.7 && this.hush <= 0 && !s.wanted && Math.random() < 0.12) {
      this.hush = 150;
      this.calls.push({ wait: 13, side: PIRATES, at: s.pos.clone(), against: 'player', by: s });
      this.say(s, 'help', true);
    }
    if (f.cowed || left > 0.42 || s.wanted || s.cls === 'gunship') return;
    f.cowed = true;
    if (Math.random() > K.nerve) return;
    f.mode = 'flee'; f.back = f.skill > 0; f.t = f.back ? 8 : 13; f.dir.copy(s.vel).normalize();
    this.say(s, 'hurt');
  }
  tint(s: Ship) { return s.side === PIRATES ? '#ff7048' : FACTIONS[s.side]?.css ?? '#7cc4ff'; }

  kill(s: Ship, by: string, kind?: ShotKind) {
    // Whoever did the most of it may have the credit, so nobody loses a bounty to a helpful patrol.
    if (by !== 'player' && s.mine > (s.hullMax + s.shieldMax) * 0.35) by = 'player';
    s.dead = true;
    // Shot to pieces, a small ship goes round and round first. A missile leaves nothing to go round.
    s.spun = s.radius < 20 && kind !== 'missile' && kind !== 'mortar' && kind !== 'nova' && Math.random() < 0.65 ? 0.9 + Math.random() * 1.3 : 0;
    this.tr.onKill(s, by);
    const f = s.fight;
    // Those who fly alongside it take it badly, or take the hint.
    if (f && !f.battle && s.side === PIRATES) {
      const left = this.tr.ships.filter((q) => q.side === PIRATES && !q.dead && q.fight?.raised && q.pos.distanceTo(s.pos) < 9e3);
      const last = left.length === 1 && !this.out(left[0]!) ? left[0]! : null;
      if (last && last.wanted === 0) { if (last.hull < last.hullMax * 0.5) this.leave(last); this.say(last, 'lone'); }
      // Nobody comes for somebody who is no longer there.
      this.calls = this.calls.filter((q) => q.by !== s);
    }
    this.tr.wreck(s, s.spun);
  }

  /** The player has gone too far with this one. Its friends think so too. */
  provoke(s: Ship) {
    if (s.hostile || s.dead || s.adrift) return;
    if (s.hove) this.tr.heave(s.id, false);
    if (s.fight?.battle) { this.anger(s.side, s.pos, s.fight.battle); return; }
    s.hostile = true;
    // It has to get out of the dock before it can run away.
    if (s.snug) this.tr.launch(s);
    else { const f = this.enlist(s, 'player'); if (!armed(s.cls)) { f.mode = 'flee'; f.t = 26; } }
    if (s.side !== PIRATES) this.outcry(s); else if (s.side === PIRATES) for (const o of this.tr.ships) if (o.side === PIRATES && o.fight && !this.out(o) && o.pos.distanceTo(s.pos) < 8e3) { o.hostile = true; o.fight.prey = 'player'; if (o.fight.mode === 'hold') o.fight.mode = 'close'; }
    this.tr.onProvoke(s);
  }
  /** Its own people, and for somebody with none, whatever patrol is in sight. */
  private outcry(s: Ship) {
    const home = this.tr.homeId;
    if (s.side >= 0) this.anger(s.side, s.pos, null);
    else if (s.side === -1 && home >= 0 && this.tr.ships.some((o) => o.side === home && o.role === 'patrol' && !this.out(o) && o.pos.distanceTo(s.pos) < 8e3)) this.anger(home, s.pos, null);
  }
  /** Boarded by force. The same quarrel as shooting at it, but for the ship itself, which is past quarrelling. */
  trespass(s: Ship) {
    if (s.side === PIRATES || s.side < -1) return;
    this.outcry(s);
    this.tr.onProvoke(s);
  }
  private anger(side: number, at: THREE.Vector3, battle: Battle | null) {
    const first = !this.foes.has(side);
    this.foes.add(side);
    for (const o of this.tr.ships) {
      if (o.side !== side || o.dead || o.hostile || this.out(o) || !armed(o.cls)) continue;
      if (battle ? o.fight?.battle !== battle : o.pos.distanceTo(at) > 14e3 || (o.cls === 'capital' && o.variant === 0) || o.job === 'tail') continue;
      o.hostile = true;
      if (!battle) this.enlist(o, 'player');
      if (battle && first) this.tr.onProvoke(o);
    }
    // And somebody is always listening.
    if (!battle && first && side === this.tr.homeId) this.calls.push({ wait: 9, side, at: at.clone(), against: 'player' });
  }

  /** The player has started on something nobody can look away from. Whoever is armed goes for them, whatever they were doing; the rest run. */
  uproar(reach: number): number {
    const at = this.tr.player.pos;
    let n = 0;
    for (const s of this.tr.ships) {
      if (s.ward || s.side === -2 || s.dead || s.going || s.hostile || this.out(s) || s.pos.distanceTo(at) > reach) continue;
      if (s.side >= 0) this.foes.add(s.side);
      if (s.snug) this.tr.launch(s);
      const f = this.enlist(s, 'player');
      f.battle = null; s.hostile = true;
      if (armed(s.cls)) { n++; if (f.mode === 'hold') f.mode = 'close'; } else { f.mode = 'flee'; f.t = 26; s.hostile = false; }
    }
    return n;
  }
  /** Everybody forgets about the player. */
  calm() {
    this.foes.clear();
    this.calls.length = 0;
    this.plea = 0; this.helped = false; this.stationHits = 0;
    for (const s of this.tr.ships) {
      s.hostile = false; s.grudge = 0;
      const f = s.fight;
      if (!f || f.battle) continue;
      if (f.prey === 'player') f.prey = null;
      if (f.foe === this.tr.player) f.foe = null;
      if (f.mode === 'hold') f.mode = 'idle';
      f.bored = 6;
    }
  }

  private leave(s: Ship) {
    s.hostile = false;
    const f = s.fight!;
    f.prey = null; f.foe = null; f.battle = null; f.mode = 'flee'; f.t = 3 + Math.random() * 3; f.dir.copy(s.vel).normalize();
  }
  /** Back to whatever it was before all this. */
  private stand(s: Ship) {
    const f = s.fight!;
    s.fight = null; s.hostile = false;
    if (s.ward) { this.tr.rejoin(s); return; }
    if (f.was === 'patrol' && s.station) { s.job = 'patrol'; s.age = 0; s.next = 160; return; }
    s.job = 'leave'; s.age = 0; s.goal.copy(s.v).normalize();
    if (s.goal.lengthSq() < 0.5) s.goal.set(0, 0, -1).applyQuaternion(s.own);
  }

  // ------------------------------------------------------------ every frame

  update(dt: number) {
    const tr = this.tr, me = tr.player;
    this.onRun = 0; this.hush -= dt; this.spoke -= dt;
    let after = 0, busy = 0;
    for (const s of tr.ships) {
      s.grudge = Math.max(0, s.grudge - dt * 3);
      s.quiet += dt;
      if (!s.adrift) regain(s, s.quiet, dt);
      const f = s.fight;
      if (!f) continue;
      busy++;
      if (f.foe === me) { if (f.mode === 'run') this.onRun++; if (s.side === PIRATES && f.mode !== 'hold' && s.pos.distanceTo(me.pos) < 6e3) after++; }
    }
    this.stationHits = Math.max(this.stationHits, 0) - Math.min(Math.max(this.stationHits, 0), dt * 6);
    if ((this.tick -= dt) < 0) { this.tick = 0.7; this.watch(busy); this.judge(); }
    // Honest people come when a pilot is set upon near their front door.
    if (after && me.alive) this.plea += dt; else if (!after) { this.plea = Math.max(0, this.plea - dt * 0.5); if (!this.plea) this.helped = false; }
    if (this.plea > 16 && !this.helped && tr.homeId >= 0 && !this.foes.has(tr.homeId)) {
      this.helped = true;
      if (tr.heard(me.pos)) this.calls.push({ wait: 0, side: tr.homeId, at: me.pos.clone(), against: PIRATES });
    }
    for (let i = this.calls.length - 1; i >= 0; i--) {
      const q = this.calls[i]!;
      if ((q.wait -= dt) > 0) continue;
      this.calls.splice(i, 1);
      if (q.against === 'player' && q.side !== PIRATES && !this.foes.has(q.side)) continue;
      if (q.by) { tr.raise({ faction: PIRATES, classes: this.rough > 3 ? ['interceptor', 'interceptor'] : ['interceptor'], at: q.at.addScaledVector(t1.randomDirection(), 3000), against: 'player' }); continue; }
      tr.raise({ faction: q.side, classes: ['interceptor', 'interceptor'], at: (q.against === 'player' ? me.pos : q.at).clone().addScaledVector(t1.randomDirection(), 2600), against: q.against });
    }
  }
  /** Patrols keep an eye out for pirates. */
  private watch(busy: number) {
    this.cover();
    const all = this.tr.ships, bad = all.filter((s) => s.side === PIRATES && s.fight && !s.dead && s.fight.mode !== 'hold');
    if (!bad.length) return;
    // Enough of them to matter, and no more: this is not a parade.
    let room = 2 + bad.length - all.reduce((n, s) => n + (s.fight?.prey === PIRATES && !s.fight.battle && s.side !== PIRATES ? 1 : 0), 0);
    for (const s of all) {
      if (room <= 0 || busy >= FIGHTERS || s.fight || s.dead || s.going || s.role !== 'patrol' || this.out(s) || s.side === PIRATES || s.job === 'tail' || s.job === 'form' || s.here < 1) continue;
      if (bad.some((q) => q.pos.distanceTo(s.pos) < 9e3)) { this.enlist(s, PIRATES); busy++; room--; }
    }
  }
  /** The escort goes for whoever has come for what it is escorting, and stays home otherwise. */
  private cover() { this.guard(this.tr.charge, false); this.guard(this.tr.wing, true); }
  private guard(C: Traffic['charge'], mine: boolean) {
    const all = this.tr.ships;
    if (!C) return;
    const reach = (C.ball?.r ?? 0) + 36e3, at = C.ball?.centre ?? C.pos, bad = all.filter((s) => s.hostile && s.fight && !this.out(s) && !s.dead && !s.going && s.pos.distanceTo(at) < reach);
    if (!bad.length) return;
    for (const s of all) {
      if (!s.ward || !!s.wingman !== mine || s.fight || s.here < 1) continue;
      let near = bad[0]!; for (const q of bad) if (q.pos.distanceToSquared(s.pos) < near.pos.distanceToSquared(s.pos)) near = q;
      this.enlist(s, near.side); this.train(s, s.cls === 'capital' ? 2 : 3);
    }
  }
  /** Calls a fleet action once one side is spent; what is left of it runs. */
  private judge() {
    for (const q of this.battles) {
      if (q.won !== null) continue;
      const worth = q.ships.map((l) => l.reduce((n, s) => n + (this.fit(s) ? s.hull + s.shield * 0.3 : 0), 0)), [x, y] = worth.map((w, i) => w / q.full[i]!) as [number, number];
      if (x > 0.16 && y > 0.16) continue;
      const lost = x < y ? 0 : 1;
      q.won = q.sides[1 - lost]!;
      q.ships[lost]!.forEach((s) => { if (this.fit(s)) this.leave(s); });
      for (const s of q.ships[1 - lost]!) if (s.fight) { s.fight.battle = null; s.fight.bored = -14; if (!s.hostile) s.fight.prey = null; }
    }
    this.battles = this.battles.filter((q) => q.won === null);
  }
  fit(s: Ship) { return !s.dead && !s.going && !this.out(s) && this.tr.ships.includes(s); }

  // ------------------------------------------------------------ flying

  /** Everything here is in system axes; the ship's own frame is only touched at the end. */
  fly(s: Ship, dt: number) {
    const f = s.fight!, tr = this.tr, me = tr.player;
    s.age += dt;
    tr.frame(s);
    tr.export(s);
    const K = SKILL[f.skill], [pace, rate] = big(s) ? PACE[s.cls] : [PACE[s.cls][0] * K.pace, PACE[s.cls][1] * K.turn], hurt = s.hull < s.hullMax * 0.4;
    f.t -= dt; f.jink -= dt; f.gun -= dt; f.missile -= dt; f.lance -= dt; f.turret -= dt; f.burst -= dt;
    if (((f.look -= dt) < 0 && f.mode !== 'run') || (f.foe && this.gone(f.foe))) {
      f.look = 1.4 + Math.random() * 1.6;
      if (f.mode !== 'flee') f.foe = this.pick(s);
    }
    const foe = f.foe;
    if (f.flares > 0 && this.ord) this.dodge(s, dt);
    nose.set(0, 0, -1).applyQuaternion(s.at);
    let speed = pace, turn = rate, dist = Infinity;
    rel.set(0, 0, 0);
    if (foe) { to.copy(foe.pos).sub(s.pos); dist = to.length(); }
    if (f.mode === 'hold') {
      // Going round in circles, waiting for company.
      if (s.hostile && me.alive && me.pos.distanceTo(s.pos) < 4000) { f.mode = big(s) ? 'stand' : 'close'; f.foe = me; }
      t1.copy(s.pos).sub(f.at); t2.set(0, 1, 0);
      const r = Math.max(t1.length(), 1), ring = big(s) ? 1200 : 420;
      want.copy(t2).cross(t1).divideScalar(r).addScaledVector(t1, clamp((ring - r) / ring, -1.2, 0.8) / r).normalize();
      speed *= 0.45;
    } else if (f.mode === 'flee') {
      want.copy(f.dir);
      const from = s.hostile || f.prey === 'player' ? me : foe;
      if (from && s.pos.distanceTo(from.pos) < 20e3) want.multiplyScalar(0.35).add(t1.copy(s.pos).sub(from.pos).normalize());
      want.normalize();
      speed *= f.stuck ? 0.55 : 1.35;
      if (f.t <= 0 && f.back && me.alive) { f.back = false; f.mode = 'close'; f.foe = me; s.shield = Math.max(s.shield, s.shieldMax * 0.6); this.say(s, 'back'); }
      else if (f.t <= 0 && !s.going && !f.stuck) tr.warpOut(s);
    } else if (!foe && f.camp) f.mode = 'hold';
    else if (!foe) {
      f.bored += dt;
      want.copy(nose); speed *= 0.6;
      if (f.bored > (s.ward ? 2 : 7)) { if (f.raised) tr.warpOut(s); else { this.stand(s); return; } }
    } else {
      f.bored = Math.min(f.bored, 0);
      // Keep up with somebody who will not stand still, within reason.
      // Not somebody who is doing the same back, or the pair of them would never stop.
      const run = (foe as Ship).fight && (foe as Ship).fight!.mode !== 'flee' ? 0 : foe.vel.length();
      if (run > pace * 0.9) rel.copy(foe.vel).multiplyScalar(Math.min(1, 1500 / run) * (1 - (pace * 0.35) / run));
      else if (!big(s) && f.mode !== 'break' && f.mode !== 'evade') rel.copy(foe.vel).multiplyScalar(0.6);
      f.lost = foe === me && dist > 14e3 ? f.lost + dt : 0;
      if (f.lost > 18 && !f.battle) { if (f.raised) this.leave(s); else { this.stand(s); return; } }
      if (big(s)) this.broadside(foe, dist);
      else if (s.cls === 'gunship') this.orbit(s, foe, dist);
      else speed *= this.dogfight(s, foe, dist, hurt);
    }
    if (big(s) && foe && dist < 2600) speed *= 0.45;
    if (f.mode === 'evade') { turn *= 1.5; speed *= 1.15; }
    if (hurt && !big(s)) { speed *= 0.85; turn *= 0.8; }
    this.clear(s);

    // Nose round at a fixed rate, wings into the turn, and the rest of the ship follows.
    want.normalize();
    const off = nose.angleTo(want), step = Math.min(off, turn * dt);
    up.set(0, 1, 0).applyQuaternion(s.at);
    t1.copy(want).addScaledVector(nose, -want.dot(nose));
    if (s.body) t2.copy(s.pos).sub(s.body.pos).normalize(); else t2.set(0, 1, 0);
    t2.multiplyScalar(big(s) ? 1 : 0.45);
    if (t1.lengthSq() > 1e-6 && !big(s)) t2.addScaledVector(t1.normalize(), saturate(off * 2.2) * 1.3);
    if (off > 1e-4) nose.lerp(want, step / off).normalize();
    up.lerp(t2, damp(big(s) ? 0.3 : 2.6, dt));
    t3.copy(nose).negate(); t1.copy(up).cross(t3);
    if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0).applyQuaternion(s.at);
    t1.normalize();
    s.at.setFromRotationMatrix(m4.makeBasis(t1, t2.copy(t3).cross(t1), t3));
    t1.copy(nose).multiplyScalar(speed).add(rel);
    s.vel.lerp(t1, damp(big(s) ? 0.25 : s.cls === 'gunship' ? 0.9 : 1.7, dt));
    if (s.going) s.vel.addScaledVector(nose, s.flash * 900 * dt);
    s.thrust += (saturate(0.45 + speed / (pace * 2.4)) - s.thrust) * damp(2, dt);
    // Back into its own axes.
    if (s.body) { qa.copy(s.body.quat).invert(); s.v.copy(s.vel).applyQuaternion(qa); s.own.copy(qa).multiply(s.at); } else { s.v.copy(s.vel); s.own.copy(s.at); }
    s.p.addScaledVector(s.v, dt);
    tr.solid(s);
    tr.export(s);
    if (foe && f.mode !== 'hold' && f.mode !== 'flee' && !s.going && s.here >= 1 && this.ord && !spellOn(s)) this.shoot(s, foe, dist);
    if (this.ord && s.hull < s.hullMax * 0.8) this.wounds(s, dt);
  }
  /** Seen a missile coming: throws something hot out of the back and goes the other way. */
  private dodge(s: Ship, dt: number) {
    const f = s.fight!, K = SKILL[f.skill], m = this.ord!.inbound(s.id)[0];
    if (!m) { f.chased = 0; return; }
    f.chased += dt;
    if (f.chased < K.wits || m.far > 1500 || m.far < 60) return;
    f.flares--; f.chased = -1.5;
    this.ord!.flare(s, t1.set(0, 0, 1).applyQuaternion(s.at), big(s) ? 12 : 5);
    if (!big(s) && f.mode !== 'flee') { f.mode = 'evade'; f.t = 1.4; f.dir.randomDirection(); f.jink = 4; }
  }
  /** What a beating looks like from outside: first the air goes, then the fire comes, then the lights. Always from the same few holes. */
  private wounds(s: Ship, dt: number) {
    const ord = this.ord!, left = s.hull / s.hullMax, r = s.radius, large = big(s), far = s.pos.distanceTo(this.tr.player.pos);
    if (far > 9000 + r * 14) return;
    const h = s.half, spot = (i: number) => {
      const z = (((s.seed >>> (i * 3)) % 17) / 17 - 0.4) * 1.1, th = ((s.seed >>> (i * 4 + 2)) % 23) / 23 * 6.283;
      t2.set(Math.cos(th), Math.sin(th), 0);
      // A little inside the shield, which is where the skin is.
      t1.set(t2.x * h.x * 0.42, t2.y * h.y * 0.5, z * h.z).applyQuaternion(s.at).add(s.pos); t2.applyQuaternion(s.at);
    };
    const holes = left < 0.3 ? 3 : left < 0.55 ? 2 : 1, rate = (large ? 10 : 7) * (1.2 - left);
    t4.copy(s.vel).multiplyScalar(large ? 1 : 0.55);
    if (s.shield <= 0 && Math.random() < dt * 20) { spot(holes - 1); ord.vent(t1, s.vel, t2, clamp(r / 14, 0.8, 5)); }
    if (left < 0.6 && Math.random() < dt * rate * 3) { spot(Math.floor(Math.random() * holes)); ord.puff(t1, t4, t3.copy(t2).multiplyScalar(r * 0.1), left < 0.42 ? 1.15 : 0.45, r * 0.06 + 0.5, r * 0.15 + 2, large ? 2.6 : 1.2, 0.75); }
    if (left < 0.42 && Math.random() < dt * 5) { spot(Math.floor(Math.random() * holes)); ord.hullHit(t1, s.vel, clamp(Math.sqrt(r) * 0.2, 0.5, 3)); }
    // The engines cough.
    if (left < 0.35 && Math.random() < dt * 4) s.thrust *= 0.2;
  }
  private gone(b: Body) {
    if (b === this.tr.player) return !this.tr.player.alive;
    const s = b as Ship;
    return s.dead || s.going || this.out(s) || !this.tr.ships.includes(s);
  }

  /** Returns how hard to push. */
  private dogfight(s: Ship, foe: Body, dist: number, hurt: boolean): number {
    const f = s.fight!, me = foe === this.tr.player, room = foe.radius + s.radius;
    leadPoint(s.pos, s.vel, foe.pos, foe.vel, ARMS.fighter.speed, aim);
    switch (f.mode) {
      case 'close': case 'stand': case 'idle':
        f.mode = 'close';
        want.copy(aim).sub(s.pos).normalize();
        // The patient ones come round behind first.
        if (f.temper === 'tail' && foe.at && dist < 2200 && dist > 350) want.copy(aim).addScaledVector(t1.set(0, 0, 1).applyQuaternion(foe.at), Math.min(dist * 0.55, 650)).sub(s.pos).normalize();
        if (me && this.onRun >= (this.tr.charge?.ball ? 9 : TURNS) && dist < 2600) {
          // Somebody else's turn: stay out on the flank and look dangerous.
          t1.copy(to).cross(t2.set(0.2, 1, 0.1)).normalize().multiplyScalar(f.dir.x > 0 ? 1 : -1);
          want.copy(t1).addScaledVector(to, clamp((dist - 1500) / 900, -0.8, 1) / dist).normalize();
          return 0.9;
        }
        if (dist < 1500 + foe.radius && nose.dot(t1.copy(aim).sub(s.pos).normalize()) > 0.75) { f.mode = 'run'; f.t = f.temper === 'tail' ? 9.5 : 6.5; if (me) this.onRun++; f.off.set(Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.08 * SKILL[f.skill].off); }
        return dist > 2600 ? 1.5 : 1.05;
      case 'run': {
        f.off.multiplyScalar(0.994);
        want.copy(aim).sub(s.pos).normalize();
        if (dist < room * 1.4 + (f.temper === 'stand' ? 900 : 170) || f.t < 0 || nose.dot(want) < -0.1) { f.mode = 'break'; f.t = (hurt ? 5 : f.temper === 'tail' ? 1.6 : 3) + Math.random() * 2.2; f.dir.randomDirection(); f.dir.addScaledVector(to, -f.dir.dot(to) / (dist * dist)).normalize(); }
        // On a tail, stay on it.
        return f.temper === 'tail' && dist < 500 ? clamp(foe.vel.length() / 215, 0.45, 1) : 0.85;
      }
      case 'break':
        // Past the shoulder and away, then round.
        want.copy(nose).addScaledVector(f.dir, 0.9).addScaledVector(to, -(room * 2) / Math.max(dist * dist, 1)).normalize();
        if (f.t < 0 && dist > 700) f.mode = 'close'; else if (dist > 1900) f.mode = 'close';
        return 1.3;
      default:
        t1.copy(nose).cross(f.dir).normalize();
        want.copy(nose).addScaledVector(t1, Math.sin(s.age * 4.2) * 0.8 + 0.5).addScaledVector(f.dir, 0.7).normalize();
        if (f.t < 0) f.mode = 'close';
        return 1.2;
    }
  }
  /** A gunship walks round its mark at a distance with the big guns bearing, and sidles off when crowded. */
  private orbit(s: Ship, foe: Body, dist: number) {
    const f = s.fight!, keep = 850 + foe.radius * 1.2;
    leadPoint(s.pos, s.vel, foe.pos, foe.vel, ARMS.heavy.speed, aim);
    if (f.mode === 'close' || f.mode === 'stand' || f.mode === 'idle') { f.mode = 'run'; f.t = 9; f.off.set(Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.05); }
    want.copy(aim).sub(s.pos).normalize();
    if (f.mode === 'evade') { want.addScaledVector(f.dir, 0.9).normalize(); if (f.t < 0) f.mode = 'run'; return; }
    if (f.mode === 'break') {
      want.copy(to).negate().divideScalar(dist).addScaledVector(f.dir, 0.9).normalize();
      if (f.t < 0 || dist > keep * 1.7) { f.mode = 'run'; f.t = 9; }
      return;
    }
    f.off.multiplyScalar(0.996);
    if (dist < keep * 0.5) { f.mode = 'break'; f.t = 7; f.dir.randomDirection(); }
  }
  /** Ships of the line close to three kilometres and turn side on. */
  private broadside(foe: Body, dist: number) {
    const keep = foe.radius > 150 ? 2700 : 1900;
    t1.set(0, 1, 0).cross(to);
    if (t1.lengthSq() < 1) t1.set(1, 0, 0);
    t1.normalize().multiplyScalar(t1.dot(nose) >= 0 ? 1 : -1);
    want.copy(to).multiplyScalar(1 / dist).multiplyScalar(clamp((dist - keep) / 1600, -0.5, 2.4)).add(t1);
    want.y *= 0.35;
  }

  /** Round stations, round big hulls, and never into the ground. */
  private clear(s: Ship) {
    const tr = this.tr;
    want.normalize();
    for (const st of tr.halls) {
      const d = s.pos.distanceTo(st.pos);
      if (d > st.radius * 1.7 + 700) continue;
      const g = st.gap(s.pos) - s.radius;
      if (g < 420) want.addScaledVector(t1.copy(s.pos).sub(st.pos).normalize(), (1 - g / 420) * 2.6);
    }
    for (const o of tr.ships) {
      if (o === s || o.radius < 60 && o.side !== s.side) continue;
      t1.copy(s.pos).sub(o.pos);
      const d = t1.length(), reach = o.radius + s.radius + (o.radius < 60 ? 45 : big(s) ? 500 : 260);
      if (d > reach || d < 1) continue;
      const g = o.radius < 60 ? d - o.radius - s.radius : o.hollow(s.pos) - s.radius, room = o.radius < 60 ? 45 : big(s) ? 500 : 200;
      if (g < room) want.addScaledVector(t1.divideScalar(d), (1 - Math.max(g, 0) / room) * (o.radius < 60 ? 0.7 : 2.2));
    }
    if (s.body) {
      const b = s.body;
      t1.copy(s.pos).sub(b.pos);
      const r = t1.length(), over = r - b.def.radius - s.ground;
      t1.divideScalar(r);
      const floor = 260 + s.radius * 3, dive = want.dot(t1);
      if (over < floor * 3 && dive < 0) want.addScaledVector(t1, -dive * (1 - clamp((over - floor) / (floor * 2), 0, 1)));
      if (over < floor) want.addScaledVector(t1, (1 - over / floor) * 1.6);
    }
  }

  // ------------------------------------------------------------ shooting

  private shoot(s: Ship, foe: Body, dist: number) {
    const f = s.fight!, me = foe === this.tr.player, far = this.tr.player.pos.distanceTo(s.pos), H = s.shape.guns;
    // A battle nobody is there to see can wait for its audience.
    const fair = (me ? 1 : foe.radius < 20 ? SMALL : FAIR) * (!me && far > 25e3 ? 0.12 : 1), css = s.side === PIRATES ? '#ff5a3c' : FACTIONS[s.side]?.css ?? '#7cc4ff';
    if (!big(s) && f.mode === 'run') {
      const G = s.cls === 'gunship' ? ARMS.heavy : ARMS.fighter;
      if (dist < G.range * 0.95 && f.gun <= 0) {
        t1.copy(aim).sub(s.pos).normalize();
        if (nose.dot(t1) > (s.cls === 'gunship' ? 0.94 : 0.985)) {
          // A second or so on, half a second off, like anybody with hot barrels.
          if (f.burst < -0.5 - Math.random() * 0.5) f.burst = 0.7 + Math.random() * 0.7;
          if (f.burst > 0 || s.cls === 'gunship') {
            f.gun = 1 / G.rate;
            s.barrel = (s.barrel + 1) % 2;
            this.loose(s, G, H[s.barrel]!.p, t1, 0.009 * SKILL[f.skill].off, fair, css, foe, f.off);
          }
        }
      }
    }
    if (s.cls === 'gunship' && f.missile <= 0 && dist > 600 && dist < 3200) {
      f.missile = 1 / ARMS.missile.rate + Math.random() * 6;
      t2.copy(nose).addScaledVector(t3.set(0, 1, 0).applyQuaternion(s.at), 0.5).normalize();
      this.loose(s, ARMS.missile, H[2]!.p, t2, 0, fair, css, foe, null);
    }
    if (s.cls === 'interceptor') {
      // Two at a time in the air is a fight. More is an execution.
      if (f.rack > 0 && f.missile <= 0 && dist > 750 && dist < 3000 && (f.mode === 'close' || f.mode === 'run') && nose.dot(t1.copy(to).normalize()) > 0.9) {
        f.missile = 3;
        if (!me || this.ord!.inbound('player').length < (this.rough < 2.5 ? 1 : 2)) { f.missile = 12 + Math.random() * 9; f.rack--; this.loose(s, ARMS.missile, [0, -s.half.y * 0.3, -s.half.z * 0.3], t2.copy(nose), 0, fair * 0.75, css, foe, null); }
      }
      return;
    }
    // Turrets look after themselves: whatever is near, small things first.
    if (f.turret <= 0 && H.length > 2) {
      const n = big(s) ? 9 : 2;
      f.turret = (big(s) && !(H.length > 4) ? 3 : 1) / (ARMS.turret.rate * n);
      const from = 2 + Math.floor(Math.random() * (H.length - 2)), g = big(s) ? H[Math.floor(Math.random() * H.length)]! : H[from]!;
      const mark = big(s) ? this.close(s, g) ?? foe : foe, isMe = mark === this.tr.player;
      t4.set(...g.p).applyQuaternion(s.at).add(s.pos);
      const small = mark.radius < 60, G = small && big(s) && Math.random() < 0.3 ? ARMS.flak : small || !big(s) ? ARMS.turret : ARMS.heavy;
      leadPoint(t4, s.vel, mark.pos, mark.vel, G.speed, t2);
      t2.sub(t4);
      const d = t2.length();
      if (d < G.range + (small ? 0 : 1500)) {
        t2.divideScalar(d);
        t3.set(...g.n).applyQuaternion(s.at);
        if (t2.dot(t3) > -0.12) this.loose(s, G, g.p, t2, small ? 0.02 : 0.03, (isMe ? 1 : mark.radius < 20 ? SMALL * 0.6 : mark.radius < 200 ? FAIR : 1) * (!isMe && far > 25e3 ? 0.12 : 1), css, mark, null, small ? 0 : 1500);
      }
    }
    if (big(s) && f.lance <= 0 && foe.radius > 40 && dist < ARMS.lance.range * 0.8 && s.shape.lances.length) this.lance(s, foe, me ? 0.55 : fair / FAIR, css);
  }
  /** Something small and hostile near this mounting. */
  private close(s: Ship, g: Ship['shape']['guns'][number]): Body | null {
    const n = t1.set(...g.n).applyQuaternion(s.at), me = this.tr.player;
    let best: Body | null = null, bd = 2100;
    const weigh = (o: Body) => { t2.copy(o.pos).sub(s.pos); const d = t2.length(); if (d - s.radius * 0.5 < bd && t2.dot(n) > -d * 0.1) { bd = d; best = o; } };
    if (s.hostile && me.alive) weigh(me);
    for (const o of this.tr.ships) if (o.radius < 60 && this.enemy(s, o)) weigh(o);
    return best;
  }
  private loose(s: Ship, G: Guns, muzzle: readonly [number, number, number], dir: THREE.Vector3, spread: number, k: number, css: string, target: Body, off: THREE.Vector2 | null, more = 0) {
    const pos = t4.set(...muzzle).applyQuaternion(s.at).add(s.pos), d = t3.copy(dir);
    // Error across and up, as a hand on a stick would make it.
    const x = (off?.x ?? 0) + spread * gauss(), y = (off?.y ?? 0) + spread * gauss();
    d.addScaledVector(up.set(1, 0, 0).applyQuaternion(s.at), x).addScaledVector(up.set(0, 1, 0).applyQuaternion(s.at), y).normalize();
    this.ord!.fire({ by: s.id, side: s.side, kind: G.kind, pos, vel: s.vel, dir: d, damage: G.damage * k, range: G.range + more, speed: G.speed, target, css, turn: G.kind === 'missile' ? 1.5 : undefined });
  }
  /** Held on one spot of the other hull, wandering along it a little as it burns. */
  private lance(s: Ship, foe: Body, k: number, css: string) {
    const f = s.fight!, i = Math.floor(Math.random() * s.shape.lances.length), m = V().set(...s.shape.lances[i]!), h = foe.half, z = (Math.random() - 0.5) * 1.1, drift = (Math.random() - 0.5) * 0.35, spot = V();
    f.lance = 1 / ARMS.lance.rate * (0.7 + Math.random() * 0.7);
    let t = 0;
    const point = (pos: THREE.Vector3, dir: THREE.Vector3) => {
      pos.copy(m).applyQuaternion(s.at).add(s.pos);
      spot.set(0, 0, h ? h.z * (z + drift * t) : 0);
      if (foe.at) spot.applyQuaternion(foe.at);
      dir.copy(foe.pos).add(spot).sub(pos).normalize();
    };
    const pos = V(), dir = V();
    point(pos, dir);
    this.ord!.fire({
      by: s.id, side: s.side, kind: 'lance', pos, vel: s.vel, dir, damage: ARMS.lance.damage * k, range: ARMS.lance.range, speed: 0, target: foe, css, gun: i,
      aim: (p, d) => { t += 0.016; point(p, d); return !s.dead && !s.going && !this.gone(foe); },
    });
  }
}
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()); }
