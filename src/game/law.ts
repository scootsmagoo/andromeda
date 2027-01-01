import { sky } from './shelter';
import type { Vector3 } from 'three';
import type { Manner } from './towns/policing';
import type { Walker } from './walker';

/** What a town takes seriously, least first. */
export type Crime = /** Of a ruler who minds: only on Venar Prime, and only officers do. */ 'insult' | 'fare' | 'trespass' | 'reckless' | 'weapon' | 'theft' | 'vehicle' | 'assault' | 'wreckage' | 'murder' | 'officer';
export interface Report { crime: Crime; /** Planet axes. */ at: Vector3; time: number; /** How many of them, or how much of it. */ n: number }
/**
 * `calm`: nobody minds. `looking`: they have been told, and are on the way to where it happened. `chase`: somebody is looking
 * at the player this moment. `search`: they were, and are going over the ground round `seen`. `arrest`: it is over.
 */
export type LawState = 'calm' | 'looking' | 'chase' | 'search' | 'arrest';
/** What a town has on file about somebody it did not catch. */
export interface Warrant { /** The town, in words. */ name: string; /** As `score`, below. */ owed: number; fine: number; what: Partial<Record<Crime, number>>; /** Seconds of play when last added to. */ at: number; /** In other clothes since: nobody will know the face. */ alias?: boolean }
/** Saved with the purse. */
export interface LawSave { warrants: Record<string, Warrant>; /** Weapons in an evidence locker, and whose. */ held: { town: string; name: string; arms: string[] } | null; /** Times inside. */ served: number; /** Credits in a purse somebody dropped, on its way to the counter. */ purse?: number }
export const freshLaw = (): LawSave => ({ warrants: {}, held: null, served: 0 });
/** Somebody who saw it: `who` can still be talked out of it, or stopped, for so many seconds. An officer or a camera needs none. */
export interface Witness { who: object | null; secs: number }
export interface TownLaw { key: string; name: string; /** PURPOSES[...].order. */ order: number; /** How this sort of town goes about it: towns/policing.ts. */ ways?: Pick<Manner, 'minds' | 'patience'> & Partial<Manner> }
/** Somebody of theirs, as the map knows them. Planet axes; `f` is the way they look. */
export interface Unit { x: number; y: number; z: number; fx: number; fy: number; fz: number; kind: 'foot' | 'car' | 'air'; sees: boolean }
interface Pending extends Report { by: Witness[] }

/** How much one of each is worth, before a town's own opinion, and what it costs in credits. */
export const WEIGHT: Record<Crime, number> = { insult: 0.75, fare: 0.3, trespass: 0.5, reckless: 0.45, weapon: 0.8, theft: 0.8, vehicle: 0.9, assault: 1, wreckage: 1.6, murder: 2.4, officer: 1.2 };
export const FINE: Record<Crime, number> = { insult: 55, fare: 20, trespass: 40, reckless: 45, weapon: 90, theft: 70, vehicle: 110, assault: 120, wreckage: 240, murder: 480, officer: 260 };
export const CHARGE: Record<Crime, string> = { insult: 'disrespect to the Paramount', fare: 'travelling without paying', trespass: 'trespass', reckless: 'dangerous behaviour', weapon: 'carrying a drawn weapon', theft: 'theft', vehicle: 'taking somebody’s car', assault: 'assault', wreckage: 'destruction', murder: 'killing', officer: 'attacking officers' };
/** However often somebody does it, nobody sends for more than this on account of it alone. Lamp posts are not worth a gunship. */
export const MOST: Record<Crime, number> = { insult: 2, fare: 1, trespass: 1, reckless: 2, weapon: 2, theft: 2, vehicle: 3, assault: 3, wreckage: 4, murder: 5, officer: 5 };
/** Said when a level is reached: what they are going to do about it, and what can be done about that. */
export const LEVELS: readonly (readonly [string, string])[] = [['', ''], ['Officers want a word with you', 'Stand still and pay the fine, or get out of sight.'], ['Officers are coming to arrest you', 'They use stunners. Give yourself up, or run and hide.'], ['Officers are now allowed to shoot', 'Get behind something, or get away in a car.'], ['They are sending everything they have', 'Officers with shields and a gunship. Get out of the area.'], ['Every officer in town is after you', 'They will not stop shooting. Lose them, or leave.']];
/** "theft, assault and dangerous behaviour". */
export function words(what: Partial<Record<Crime, number>>): string { const l = (Object.keys(what) as Crime[]).sort((x, y) => FINE[y] * what[y]! - FINE[x] * what[x]!).slice(0, 3).map((k) => CHARGE[k]); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? 'nothing much'; }
const MINE = ['That is my car! Somebody! That android has my car!', 'I have only just paid for that! Officer! Officer!', 'You cannot simply take it! I am calling somebody!', 'My shopping is in there! Stop! Thief!'];
/** Score at which each level starts. */
export const STEPS = [0, 0.7, 1.8, 4, 8, 14];
/** Seconds unseen before they go home, and how wide they look, by level. */
export const PATIENCE = [0, 16, 26, 40, 55, 75], CIRCLE = [0, 40, 65, 95, 135, 180];
/** How a town of a given strictness weighs things. */
export const opinion = (order: number) => 0.4 + order;
export const levelOf = (score: number) => { let l = 0; while (l < 5 && score >= STEPS[l + 1]! - 1e-9) l++; return l; };
export const fineOf = (what: Partial<Record<Crime, number>>, order: number) => Math.round(((Object.keys(what) as Crime[]).reduce((n, k) => n + FINE[k] * what[k]!, 0) * (0.6 + 0.7 * order)) / 5) * 5;
/** After this many seconds of play a warrant is worth half as much, and under so much nobody bothers. */
const HALF = 1500, STALE = 0.5;

/**
 * What a town knows about the player, and how much it minds. Anything that does something against the law calls `report`;
 * whoever is out looking for them reads `level`, `state` and `seen`, and calls `spot` for as long as they can see the player.
 * One of these for the game, handed round as `c.law`. Who turns up is towns/watch.ts; this only keeps the book.
 */
export class Law {
  /** 0 nobody is looking, to 5 everybody is. */
  level = 0;
  state: LawState = 'calm';
  /** How near the next change is, 0 to 1: the next level while they are after somebody; giving up, while they search. */
  heat = 0;
  /** The town that minds, or minded last. Null outside, once it has all blown over. */
  town: string | null = null;
  /** That town's name, and how strict it is, 0 to 1. */
  name = ''; order = 0.5; ways: TownLaw['ways'];
  /** Seconds they go on looking at this level, here. */
  private get long() { return PATIENCE[this.level]! * (this.ways?.patience ?? 1); }
  /** The player is outside the ground they are going over, or was when last asked. */
  away = false;
  /** What has been put down so far, newest last. Only what somebody saw. */
  readonly book: Report[] = [];
  /** Where they last saw the player, planet axes, or where they were told to look. */
  seen: { at: Vector3; time: number } | null = null;
  /** The player is out of town, whoever is still following. */
  out = true;
  /** Seconds since an officer last had the player in sight. */
  unseen = 1e9;
  /** Seconds of play, for how old a warrant is. */
  private clock = 0;
  private time = 0;
  score = 0;
  /** Everybody who is after the player, for the map: the first `count` of these. Told again every frame. */
  readonly units: Unit[] = []; count = 0;
  unit(kind: Unit['kind'], p: Vector3, f: Vector3, sees: boolean) {
    const u = (this.units[this.count++] ??= { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, kind, sees });
    u.x = p.x; u.y = p.y; u.z = p.z; u.fx = f.x; u.fy = f.y; u.fz = f.z; u.kind = kind; u.sees = sees;
  }
  /** What they last saw the player in, if anything; and whether that is something else by now, in which case they have to come a good deal closer to be sure. */
  ride: object | null = null; other = false;
  /** Whether it is anybody's business where the officers are. */
  get hot() { return this.level > 0 && this.state !== 'arrest'; }
  /** Whoever has seen something and not told anybody yet. */
  private pending: Pending[] = [];
  private said = 0; /** The town has worse to worry about: nothing is reported, and nobody comes. */ martial = false;
  /** Whoever knows who is about, or minds a camera, adds one of these: who saw that. Return nothing for a thing nobody saw. */
  readonly eyes: ((r: Report) => Witness[])[] = [];
  /** All of them together. With nobody to ask, everything is seen by an officer. */
  witnesses: (r: Report) => Witness[] = (r) => (this.eyes.length ? this.eyes.flatMap((e) => e(r)) : [{ who: null, secs: 0 }]);
  /** Told of every change worth putting in words. */
  onWord: (title: string, sub: string) => void = () => {};
  /** Something has gone in the book. */
  onBook: (r: Report) => void = () => {};
  store: () => LawSave = ((s) => () => s)(freshLaw());
  /** How dark it has gone, 0 to 1, while somebody is taken in or let out. */
  dark = 0;
  /** Set by towns/custody.ts: the player is out cold. True if that is a matter for the precinct. */
  taken: () => boolean = () => false;
  /** Set by the game: out of whatever they are in and on their feet; and those feet. */
  seize: () => void = () => {}; feet: () => Walker | null = () => null;

  /** How far round `seen` they are looking, metres, or 0. */
  get circle() { return this.state === 'search' || this.state === 'looking' ? CIRCLE[this.level]! * (0.55 + 0.45 * Math.min(1, (1 - this.heat) * 2.5)) : 0; }
  /** How far anybody on the lookout sees, against usual: not far into a car they do not know, and less where nobody has told them to look. */
  get keen() { return (1 - 0.6 * sky.hide) * (this.other ? 0.3 : 1) * (this.away && this.state === 'search' ? 0.55 : 1); }
  /** What this town has on file about the player, if it would know them. */
  get warrant(): Warrant | null { return (this.town && this.store().warrants[this.town]) || null; }
  /** Somebody is about to call it in. */
  get calls() { return this.pending.length; }

  /** Something nobody minds just now, such as bad driving in a street race. */
  deaf: Crime | null = null;
  /** Called with every crime, whether or not anybody saw it. */
  report(crime: Crime, at: Vector3, n = 1) {
    if (crime === this.deaf || this.martial || this.state === 'arrest' || !this.town || (this.out && !this.level)) return;
    // The same scuffle is one scuffle, however many blows.
    const now = this.time, same = (r: Report) => r.crime === crime && crime !== 'murder' && now - r.time < 1.5 && r.at.distanceToSquared(at) < 64;
    if (n <= 1 && (this.book.slice(-4).some(same) || this.pending.some(same))) return;
    // Driving badly is one piece of bad driving, all the way down the street; and a house that is falling down is one house.
    const long = crime === 'reckless' ? 3 : crime === 'wreckage' ? 4 : crime === 'weapon' ? 8 : 0, like = (r: Report) => r.crime === crime && now - r.time < long;
    if (long) { for (const q of this.book) if (like(q)) n -= q.n; for (const q of this.pending) if (like(q)) n -= q.n; if (n <= 0.05) return; }
    const r: Pending = { crime, at: at.clone(), time: now, n, by: [] };
    r.by = this.witnesses(r);
    if (this.mum) r.by = r.by.filter((w) => w.secs <= 0);
    if (!r.by.length) return;
    if (r.by.some((w) => w.secs <= 0)) this.enter(r); else if (this.pending.length < 24) this.pending.push(r);
  }
  /** Whether somebody has something to tell and has not told it. */
  telling(who: object) { return this.pending.some((p) => p.by.some((w) => w.who === who)); }
  /** Somebody will not be telling anybody after all. */
  hush(who: object) {
    for (const p of this.pending) p.by = p.by.filter((w) => w.who !== who);
    this.pending = this.pending.filter((p) => p.by.length);
  }
  private enter(r: Pending) {
    const { crime, at, time, n } = r, was = this.level;
    this.book.push({ crime, at, time, n }); if (this.book.length > 60) this.book.shift();
    const top = MOST[crime] >= 5 ? 20 : STEPS[MOST[crime] + 1]! - 0.05; this.score = Math.max(this.score, Math.min(top, this.score + WEIGHT[crime] * n * opinion(this.order) * (this.ways?.minds[crime] ?? 1)));
    // Nobody asks for a word with somebody who has just shot at them.
    if (crime === 'officer') this.score = Math.max(this.score, STEPS[2]!);
    const w = this.warrant; if (w) w.alias = false;
    this.level = Math.max(this.level, levelOf(this.score));
    this.onBook(r);
    if (!this.level) return;
    if (this.state === 'calm') { this.state = 'looking'; this.unseen = 1e9; this.wait = 0; }
    if (this.state !== 'chase') { this.mark(at); this.wait = 0; }
    if (was !== this.level) { this.said = 0; const [t, s] = LEVELS[this.level]!; this.word(t, `For ${words({ [crime]: 1 })}. ${s}`); }
  }
  private word(t: string, s: string) { if (this.time - this.said < 1.2 && this.said) return; this.said = this.time; this.onWord(t, s); }
  private mark(at: Vector3) { if (this.seen) { this.seen.at.copy(at); this.seen.time = this.time; } else this.seen = { at: at.clone(), time: this.time }; }
  /** Unseen for so long, by a clock that runs faster outside the circle and out of town. */
  private wait = 0;

  /** An officer sees the player at `at`. Call it as often as you like while it is so. */
  spot(at: Vector3, time = this.time) {
    this.time = Math.max(this.time, time);
    if (!this.level || this.state === 'arrest') return;
    this.mark(at); this.unseen = 0; this.wait = 0;
    if (this.state === 'chase') return;
    const again = this.state === 'search';
    this.state = 'chase';
    this.word(again ? 'They have seen you again' : 'An officer has seen you', this.level < 2 ? 'Stand still to pay the fine.' : this.level < 3 ? 'Stand still to give yourself up.' : 'Put your weapon away and stand still to give yourself up.');
  }
  /** Would not stop when asked, for long enough. */
  resist() { if (this.level !== 1 || this.state === 'arrest') return; this.score = Math.max(this.score, STEPS[2]!); this.level = 2; this.said = 0; this.word('Officers are coming to arrest you', 'You did not stop when you were told to.'); }
  /** An officer knows the face from the file. */
  recognise(at: Vector3) {
    const w = this.warrant; if (this.level || !w || w.alias) return;
    this.score = Math.max(this.score, Math.min(w.owed, STEPS[4]! - 0.1)); this.level = Math.max(1, levelOf(this.score)); this.state = 'looking'; this.said = 0;
    this.mark(at); this.word('An officer has recognised you', `There is a warrant for you in ${this.name}.`); this.state = 'chase'; this.unseen = this.wait = 0;
  }

  /** Which town the player is in, or null. */
  visit(t: TownLaw | null) {
    this.out = !t;
    if (!t || t.key === this.town) return;
    if (this.level && this.state !== 'arrest') this.file();
    this.town = t.key; this.name = t.name; this.order = t.order; this.ways = t.ways; this.score = 0; this.book.length = 0; this.pending.length = 0; this.fade();
  }
  private fade() {
    const all = this.store().warrants;
    for (const k in all) { const w = all[k]!, old = this.clock - w.at; if (old < 0) w.at = this.clock; else if (w.owed * 0.5 ** (old / HALF) < STALE) delete all[k]; }
  }

  /** `where` is the player in planet axes, or null if they are not on the ground here; `clock` the seconds of play so far. */
  update(dt: number, time: number, where: Vector3 | null, clock = this.clock + dt) {
    this.time = time; this.clock = clock; this.count = 0;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i]!; let told = false;
      for (const w of p.by) if ((w.secs -= dt) <= 0) told = true;
      if (told) { this.pending.splice(i, 1); this.enter(p); }
    }
    if (this.state === 'arrest') return;
    if (!this.level) { this.score = Math.max(0, this.score - dt * 0.012); this.heat = Math.min(1, this.score / STEPS[1]!); if (this.out && !this.pending.length) { this.town = null; this.score = 0; } return; }
    this.unseen += dt;
    if (this.state === 'chase') {
      const l = this.level; this.heat = l >= 5 ? 1 : Math.min(1, Math.max(0, (this.score - STEPS[l]!) / (STEPS[l + 1]! - STEPS[l]!)));
      if (this.unseen > 3) { this.state = 'search'; this.wait = 0; this.word('They have lost sight of you', 'Stay out of sight, or get out of the area.'); }
      return;
    }
    const far = (this.away = !where || !this.seen || where.distanceTo(this.seen.at) > this.circle);
    this.wait += dt * (far ? 1.7 : 1) * (this.out ? 1.5 : 1);
    this.heat = Math.max(0, 1 - this.wait / this.long);
    if (this.wait >= this.long) this.lose();
  }
  /** Nobody who saw anything will say so. Officers do not count as nobody. */ mum = false;
  /** Out of their sight for good, by somebody else’s doing. What is owed stays on file. */
  hide(): boolean { if (!this.level || this.state === 'arrest') return false; this.lose(); return true; }
  /** Given up on, but not forgotten. */
  private lose() {
    const big = this.level > 1; this.file(); this.said = 0;
    this.word('They have stopped looking for you', big ? `There is a warrant for you in ${this.name}. Pay it at the precinct, or buy other clothes.` : '');
  }
  /** What is owed goes on file, and nobody is after the player any more. A word on the pavement leaves none. */
  private file() {
    if (this.town && this.level > 1) {
      const all = this.store().warrants, w = (all[this.town] ??= { name: this.name, owed: 0, fine: 0, what: {}, at: this.clock });
      const f = this.charges(); w.owed = Math.max(w.owed, this.score); w.what = f; w.fine = fineOf(f, this.order); w.at = this.clock; w.name = this.name;
    }
    this.rest();
  }
  private rest() { this.level = 0; this.score = 0; this.heat = 0; this.state = 'calm'; this.book.length = 0; this.pending.length = 0; this.seen = null; this.unseen = 1e9; this.wait = 0; this.ride = null; this.other = false; }

  // ---- What the rest of the game has to tell. True if it is a matter for this town.

  /** Something done with a car or a gun. */
  street(what: 'person' | 'car' | 'thing' | 'shot' | 'kill', at: Vector3): boolean {
    if (!this.town || this.out) return false;
    this.report(what === 'kill' ? 'murder' : what === 'person' || what === 'shot' ? 'assault' : 'reckless', at, what === 'person' ? 1.2 : 1); return true;
  }
  /** Turned somebody out of their car: half of them mind, and say so. One standing empty matters only if an officer is looking. */
  robbed(seed: number, at: Vector3, parked = false): string | null {
    if (!this.town || this.out) return null;
    if (parked ? !this.witnesses({ crime: 'vehicle', at, time: this.time, n: 1 }).some((w) => w.secs < 2) : (Math.floor(seed * 7919) & 1) === 0) return null;
    this.report('vehicle', at); return MINE[Math.floor(seed * 1013) % MINE.length]!;
  }

  // ---- Settling up

  /** Everything the player would be charged with here, file and all. */
  charges(): Partial<Record<Crime, number>> { const out = { ...this.warrant?.what }; for (const r of this.book) out[r.crime] = (out[r.crime] ?? 0) + r.n; return out; }
  /** What it would cost to be done with it, credits. */
  get fine() { return fineOf(this.charges(), this.order); }
  /** Changed clothes. Useless while somebody is looking. */
  dressed(): boolean {
    if (this.state === 'chase' || this.state === 'arrest') return false;
    if (this.level) this.file();
    const w = this.warrant; if (w) w.alias = true;
    return true;
  }
  /** Caught. Nothing more goes in the book until `clear` or `escape`. */
  arrest() { this.state = 'arrest'; this.heat = 1; this.pending.length = 0; if (!this.level) this.level = 1; }
  /** Out of a cell the wrong way. */
  escape(at: Vector3) { this.state = 'chase'; this.score = Math.max(this.score, STEPS[3]!); this.level = Math.max(3, levelOf(this.score)); this.mark(at); this.unseen = 0; this.wait = 0; this.book.push({ crime: 'officer', at: at.clone(), time: this.time, n: 1 }); }
  /** The town is gone from under them, cell and all. What is on file stays there. */
  leave() { this.rest(); }
  /** Forgotten, or paid for. */
  clear() { if (this.town) delete this.store().warrants[this.town]; this.rest(); }
}
