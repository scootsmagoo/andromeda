import type { StarRef, SystemDef } from '../universe/types';
import { generateSystem } from '../universe/system';
import { FACTIONS } from '../universe/civ';
import { hash32 } from '../core/rng';
import { Siege, type Side } from '../universe/siege';
import { RANKS, annex, atWar, battleAt, battlePay, callBattle, heldAt, decide, fleetWon, rankFor, rankNow, siegeOf, tellNews, type SiegeAt, type WarSave } from '../universe/war';
import { outward } from './starbook';
import { Terrain } from '../universe/terrain';
import { distLy } from '../universe/galaxy';
import type { Vec3 } from '../core/math';
import { cr, type Dealings } from './dealings';
import { spend } from '../core/spare';

/** "the Lantern Compact", as in the middle of a sentence. */
export const theirs = (id: number) => FACTIONS[id]!.name.replace(/^The /, 'the ');
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), many = (id: number) => id === 4;
/** What each thing done in a battle is worth. */
export const MERIT = { down: 6, officer: 22, crossing: 40, lift: 9, support: 0, won: [0, 60, 90, 130], lost: 25 } as const;

/** One battle the player is near enough to matter to. It goes on wherever they are in the system, and is over when they leave. */
export interface Battle {
  at: SiegeAt; star: StarRef; siege: Siege;
  /** Whose side the player is on, if they have said. */
  side: Side | null; merit: number;
  /** Seconds left before each sort of help can be asked for again. */ wait: Record<string, number>;
  /** How it ended, seconds ago. */ over: number;
}

/** A battle for a town somewhere, and the key of the town among the places of its system. */
export interface Clash { at: SiegeAt; star: StarRef; ly: number; key: string }
/** The nearest space two powers both want. The point itself, if they want it there. */
function* contested(p: Vec3): Generator<null, Vec3 | null> {
  if (heldAt(p).rival) return p;
  for (let r = 200, n = 0; r < 120_000; r += Math.max(200, r * 0.04)) for (let i = 0, k = Math.min(160, Math.max(20, Math.ceil(r / 60))); i < k; i++) {
    const a = (i / k) * Math.PI * 2, q: Vec3 = [p[0] + Math.cos(a) * r, 0, p[2] + Math.sin(a) * r]; if (heldAt(q).rival) return q; if (!(++n % 60)) yield null;
  }
  return null;
}

/** The war as the player meets it: whose system this is, the battle there is here, and what it does for a career. Rules in universe/war.ts. */
export class War {
  live: Battle | null = null;
  /** The field itself, while the player is anywhere near it: towns/battlefield.ts. */ near: { active: boolean; call(): void } | null = null;
  private seen = ''; private ask = 0;
  constructor(private deals: Dealings, private on: {
    star(): StarRef; sys(): SystemDef; say(title: string, sub?: string, bad?: boolean): void; announce(title: string, sub?: string, secs?: number): void;
    /** The system has a new owner, and everything with a name on it wants repainting. */ changed(): void; store(): void; cheer(won: boolean): void;
  }) {}
  get w(): WarSave { return atWar()!; }
  /** Rank with whoever the player serves, or -1. */
  get rank() { return rankNow(this.w); }
  /** What each side of a battle is called. */
  name(s: Side, B = this.live!) { return FACTIONS[s ? B.at.comes : B.at.holds]!; }

  /** The battle for a town in this system, if there is one: the one being fought, or the one there would be. */
  here(): SiegeAt | null { return this.live && this.live.star.seed === this.on.star().seed ? this.live.at : siegeOf(battleAt(this.on.star(), this.on.sys().civ), this.on.sys()); }
  /** Somebody has come near enough to see it. Half of it is over already. */
  meet(): Battle | null {
    if (this.live) return this.live;
    const at = this.here(); if (!at) return null;
    const { front } = at, ships = fleetWon(front), head = ships === null ? 0 : ships === at.comes ? 1 : -1;
    const siege = new Siege([3, 3, 4, 5][front.size]!, hash32(front.seed, 0x51e6e), head), mine = this.w.side;
    return (this.live = { at, star: this.on.star(), siege, side: mine === at.holds ? 0 : mine === at.comes ? 1 : null, merit: 0, wait: {}, over: 0 });
  }
  /** The player has taken a side in this one. */
  join(s: Side) {
    const B = this.live; if (!B || B.siege.over !== null || B.side === s) return;
    const was = B.side; B.side = s; if (was !== null) B.merit = 0;
    const f = s ? B.at.comes : B.at.holds; this.on.say(`You are fighting for ${theirs(f)}`, s ? `Take ${B.at.city.name}, one crossing after another.` : `Hold ${B.at.city.name}, one crossing after another.`);
  }
  earn(n: number) { const B = this.live; if (B && B.side !== null && B.siege.over === null) B.merit += n; }

  /** Every frame, wherever the player is. */
  update(dt: number) {
    const B = this.live;
    if (B) {
      for (const k in B.wait) B.wait[k] = Math.max(0, B.wait[k]! - dt);
      if (B.siege.over !== null) { if (!B.over) this.settleUp(B); B.over += dt; }
    }
    if ((this.ask -= dt) > 0) return; this.ask = 2;
    // Not joined and out of time: it goes on without anybody having seen how it ends.
    if (B && B.over > 90) this.live = null; else if (B && B.side === null && B.siege.over === null && battleAt(B.star, this.on.sys().civ)?.id !== B.at.front.id) this.live = null;
    const at = this.here(), id = at?.front.id ?? '';
    if (id !== this.seen) { this.seen = id; this.fresh(at); }
  }
  /** Told of every battle for a town that begins where the player is, or that there is none any more. */
  fresh: (at: SiegeAt | null) => void = () => {};

  /** The player has come to a system. Whatever they left behind is settled without them. */
  leave() { const B = this.live; if (B && B.side !== null && B.siege.over === null) { B.siege.finish(); this.settleUp(B, true); } this.live = null; this.seen = ''; this.ask = 0; }
  // ---- Where else it is being fought

  /** The nearest battles for towns, the one here first. */ private found: Clash[] = []; private seek: Generator<null, void> | null = null; private from = NaN;
  onFound: () => void = () => {};
  get looking() { return !!this.seek; }
  get clashes(): Clash[] {
    const here = this.here(), star = this.on.star(), live = (c: Clash) => battleAt(c.star, generateSystem(c.star).civ)?.id === c.at.front.id;
    return [...(here && !(this.live && this.live.siege.over !== null) ? [this.clash(here, star)] : []), ...this.found.filter((c) => c.star.seed !== star.seed && live(c))];
  }
  private clash(at: SiegeAt, star: StarRef): Clash { const c = new Terrain(at.planet).cities.find((q) => q.seed === at.city.seed); return { at, star, ly: distLy(star.pos, this.on.star().pos), key: `c${at.planet.id}-${c?.index ?? 0}` }; }
  /** Starts looking, if nobody has looked from here lately. */
  look() { const s = this.on.star(); if (this.seek || (this.from === s.seed && this.clashes.length > 1)) return; this.from = s.seed; this.found = []; this.seek = this.search(s); }
  work(ms: number) { if (this.seek && spend(ms, () => !!this.seek!.next().done)) { this.seek = null; this.onFound(); } }
  private *search(home: StarRef): Generator<null, void> {
    const got = new Map<number, Clash>(), look = (s: StarRef) => { const sys = generateSystem(s), at = siegeOf(battleAt(s, sys.civ), sys); if (at) got.set(s.seed, this.clash(at, s)); return sys; };
    let n = 0; for (const s of outward(home.pos, 60)) { yield null; if (!s) continue; if (s.seed !== home.seed) look(s); if (++n > 60 || got.size >= 6) break; }
    if (got.size < 4) {
      // Peaceful here. The border is always somewhere, and somebody is always at it.
      const p = yield* contested(home.pos); let spare: SystemDef | null = null; n = 0; const most = got.size + 4;
      if (p) for (const s of outward(p, 120)) { yield null; if (!s) continue; if (s.seed === home.seed || got.has(s.seed)) continue; const sys = look(s); if (!spare && !got.has(s.seed) && sys.civ.rival && sys.planets.some((q) => q.cities.length) && !sys.civ.capital && !sys.planets.some((q) => q.type === 'city')) spare = sys; if (++n > 400 || got.size >= most) break; }
      if (!got.size && spare) { const at = siegeOf(callBattle(spare.star, spare.civ), spare); if (at) got.set(spare.star.seed, this.clash(at, spare.star)); }
    }
    this.found = [...got.values()].map((c) => ({ ...c, ly: distLy(c.star.pos, home.pos) })).sort((a, b) => a.ly - b.ly);
  }
  /** What has changed hands round here since the last time somebody looked. A crumb at a time. */
  *rounds(): Generator<null, void> {
    const w = this.w, here = this.on.star(), first = !Object.keys(w.known).length, told: { name: string; now: number; was: number }[] = []; let n = 0;
    for (const s of outward(here.pos, 60)) {
      if (!s) { yield null; continue; }
      if (++n > 60) break; yield null;
      const now = generateSystem(s).civ.faction?.id; if (now === undefined) continue;
      const was = w.known[s.seed]; w.known[s.seed] = now;
      if (was !== undefined && was !== now) told.push({ name: s.name, now, was });
    }
    const keep = Object.keys(w.known); if (keep.length > 500) for (const k of keep.slice(0, keep.length - 500)) delete w.known[k];
    for (const t of told) tellNews(`${cap(theirs(t.now))} ${many(t.now) ? 'have' : 'has'} taken ${t.name} from ${theirs(t.was)}`, t.now);
    if (told.length && !first) this.on.say(told.length === 1 ? `${told[0]!.name} has changed hands` : `${told.length} systems near here have changed hands`, told.length === 1 ? `It belongs to ${theirs(told[0]!.now)} now.` : 'Press B and choose War to see which.');
  }

  /** It is over: who has the town, what the player is paid, and what everybody thinks of them. */
  private settleUp(B: Battle, away = false) {
    const { at, siege, side } = B, won = siege.over!, winner = won ? at.comes : at.holds, loser = won ? at.holds : at.comes, w = this.w, p = this.deals.p, size = at.front.size;
    B.over = 1e-3;
    const took = decide(at.front, B.star, winner, 'town', true);
    if (took && !away) { annex(this.on.sys(), winner); this.on.changed(); }
    const verb = many(winner) ? 'have' : 'has', what = took ? `${cap(theirs(winner))} ${verb} taken ${at.city.name}` : `${cap(theirs(winner))} ${verb} held ${at.city.name}`;
    tellNews(took ? `${what} and ${B.star.name} from ${theirs(loser)}` : `${what} against ${theirs(loser)}`, winner);
    if (took) w.known[B.star.seed] = winner;
    if (side === null) { if (!away) this.on.announce(what, took ? `The whole system of ${B.star.name} is theirs now.` : '', 7); this.on.store(); return; }
    const mine = side === won, me = side ? at.comes : at.holds, them = side ? at.holds : at.comes, did = away ? Math.min(1, B.merit / 80) : 1, merit = Math.round(B.merit + (mine ? MERIT.won[size]! : MERIT.lost) * did), served = w.side === me, before = rankFor(w.merit[me] ?? 0), pay = Math.round((battlePay(size, merit, mine, served ? before : -1) * did) / 10) * 10; // Nobody is paid for a battle they walked away from without firing a shot.
    B.merit = merit; w.merit[me] = (w.merit[me] ?? 0) + merit; if (mine) w.won++; else w.lost++;
    this.deals.earn(pay); this.deals.regard(me, mine ? 8 + size * 3 : 4); this.deals.regard(them, mine ? -5 - size * 2 : -3); if (mine) p.score.battles++;
    const after = rankFor(w.merit[me]!);
    this.last = { won: mine, title: what, pay, merit, rank: served && after > before ? after : null, for: me };
    if (away) this.on.say(what, pay ? `You left before it was over. You were paid ${cr(pay)}.` : 'You left without taking part, so there is no pay.');
    else { this.on.announce(mine ? 'Victory' : 'Defeat', `${what}. You were paid ${cr(pay)} and earned ${merit} merit.`, 9); this.on.cheer(mine); }
    if (served && after > before) this.on.say(`You have been promoted to ${RANKS[after]!.name}`, `${RANKS[after]!.gives}.`);
    else if (!served && !away) this.on.say(`${cap(theirs(me))} would have you`, 'Press B and choose War to enlist and earn a rank.');
    this.on.store();
  }
  /** Merit for a battle won in space. */
  served(to: number, size: number) { const w = this.w, was = rankFor(w.merit[to] ?? 0); w.merit[to] = (w.merit[to] ?? 0) + MERIT.won[size]!; w.won++; const now = rankFor(w.merit[to]!); if (w.side === to && now > was) this.on.say(`You have been promoted to ${RANKS[now]!.name}`, `${RANKS[now]!.gives}.`); this.on.store(); }
  last: { won: boolean; title: string; pay: number; merit: number; rank: number | null; for: number } | null = null;

  enlist(id: number | null) {
    const w = this.w, was = w.side; if (was === id) return;
    w.side = id;
    if (id !== null) { this.deals.regard(id, 4); const r = RANKS[rankFor(w.merit[id] ?? 0)]!; this.on.say(`You have enlisted with ${theirs(id)}`, `Your rank is ${r.name}.`); const B = this.live; if (B && B.siege.over === null && B.side === null) { if (B.at.holds === id) this.join(0); else if (B.at.comes === id) this.join(1); } }
    else if (was !== null) this.on.say(`You have left the service of ${theirs(was)}`, 'Your merit is kept, in case you come back.');
    this.on.store();
  }
}
