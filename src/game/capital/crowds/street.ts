import { HUSH } from '../../hush';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { HOUR_EVERY, HOUR_LONG, happening, possible, type HapId, type Kind } from '../../../universe/capital/crowds/plan';
import type { Act, Ctx, Sight } from '../../field';
import { sky } from '../../shelter';
import { fools } from '../disguise';
import { TASK } from '../guide/ways';
import { reignOf } from '../reign';
import type { Actor, Flow, Greet } from './flow';
import { MAKE } from './happen';
import { AT_WORK, Glass, Hirer, Lamps, Parcel, Queueing, wallAt, type Job, type JobId } from './jobs';
import { Hap, Kit, NOBODY, Spot, V, type V3 } from './kit';
import type { Pave } from './paving';
import { AFTER, BY, DISLIKED, KNOWN, LOOSE, MUTTER, SERVANT, STRAIGHT, TIGHT, WHISPER, WORD } from './words';

/** What goes on in the crowd: who happens to be round the next corner, the hour when everybody stands up straight, the curfew and getting home after it, and what people do when they see who is coming. */
interface Bag { /** Curfews got home through, and hours stood. */ home: number; /** What has been met with lately: block and part of the day. */ met: number[]; /** What the curfew and the hour have been explained. */ told: number }
const fresh = (): Bag => ({ home: 0, met: [], told: 0 }), a = V(), b = V(), u = V();
/** Mended where it lies. */
export function mendCrowds(x: Bag): Bag { const n = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, v)) : 0); x.home = n(x.home, 1e6); x.told = n(x.told, 7) | 0; x.met = Array.isArray(x.met) ? x.met.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).slice(-24) : []; return x; }
/** Needs a wall behind it. */
const WALL: readonly HapId[] = ['lift', 'painter', 'raid', 'guard', 'corners'];
const part = (clock: number) => Math.floor(clock / 420);

export class Street {
  readonly K: Kit; readonly haps: Hap[] = []; private job: Job | null = null; private hirers = new Map<number, Hirer>(); private wait = 1; private hour = -1; private moved = 0; private hushed = 0; private run: { door: V3; who: Actor | null; watch: { A: Actor; way: number; P: Pave; s: number; eye: number }[]; t: number; over: boolean; near: number } | null = null; private was = false; private seenSlack = 0; /** For scripts. */ want: HapId | null = null;
  constructor(body: PlanetBody, private c: Ctx, private flow: Flow) { this.K = new Kit(c, flow, reignOf(c), body); flow.greet = (k, s) => this.greet(k, s); flow.meet = (i, g, p) => this.meet(i, g, p); flow.words = (i, k, s, n) => this.words(i, k, s, n); this.body = body; }
  private body: PlanetBody;
  private get bag() { const x = this.c.bag<Bag>('prime-crowds', fresh); return this.sound === x ? x : (this.sound = mendCrowds(x)); } private sound: Bag | null = null;

  // ---- Where and what

  /** Room for something along a pavement about here: so many metres of it, a wall behind it if it wants one. */
  private spot(P: Pave, r: Rng, room: number, wide: number, wall: boolean, lo: number, hi: number): Spot | null {
    for (let k = 0; k < 14; k++) { const S = r.pick(P.sides), side = P.sides.indexOf(S); if (S.w < wide || S.hi - S.lo < room + 4) continue; const h = Math.min(room / 2 + 2, (S.hi - S.lo) / 2), p = r.range(S.lo + h, S.hi - h), at = new Spot(P, S, p, this.body), d = this.K.d(at.at); if (d < lo || d > hi) continue; if (this.haps.some((q) => q.at.distanceTo(at.at) < room / 2 + 32) || [...this.hirers.values()].some((q) => q.at.distanceTo(at.at) < room / 2 + 6)) continue; if (wall && wallAt(this.c, at, 0, 3) === null) continue;
      // Somebody with a counter or a doorstep of their own would be asked first, every time.
      if (this.c.people?.folk.some((f) => f.here && !('slot' in f) && f.p.distanceToSquared(at.at) < (room / 4 + 4) ** 2)) continue;
      // Not through the middle of somebody's café.
      let n = 0, all = 0; for (let x = -Math.min(9, room * 0.4); x <= Math.min(9, room * 0.4); x += 0.9) for (const q of [0.8, S.w * 0.5, S.w - 0.8]) { all++; if (P.full(side, p + x, q)) n++; } if (n > all * (k < 9 ? 0.06 : 0.16)) continue; return at; } return null;
  }
  private begin(make: () => Hap): Hap | null { try { const H = make(); return H; } catch (e) { if (e !== NOBODY) throw e; return null; } }
  start(id: HapId, P: Pave, seed: number, lo = 34, hi = 135): Hap | null {
    const r = new Rng(seed), def = possible(P.where, 12, 50, null, 9).concat(possible(P.where, 23, 50, null, 9), possible(P.where, 12, 10, null, 9), possible(P.where, 12, 90, null, 9)).find((x) => x.id === id), room = def?.room ?? 30, S = this.spot(P, r, room, def?.wide ?? 0, WALL.includes(id), lo, hi) ?? (WALL.includes(id) ? null : this.spot(P, r, room * 0.6, 0, false, lo, hi)); if (!S) return null;
    const had = this.flow.T ? new Set<Actor>() : null; if (!had) return null; const H = this.begin(() => new MAKE[id](this.K, S, id, seed)); if (H) this.haps.push(H); return H;
  }
  private look() {
    const F = this.flow, c = this.c, clock = c.deals.p.clock, day = Math.floor(clock / 3360), now = part(clock) % 8, B = this.bag, most = c.world.least ? 1 : c.world.quality === 'low' ? 2 : 3;
    for (const P of [...F.near].sort((p, q) => p.d - q.d)) {
      if (P.d > 120 || P.shut) continue; const g = F.gripAt(P), key = (P.key % 1e9) * 1000 + (part(clock) % 1000);
      if (this.haps.length < most && !B.met.includes(key)) { const h = happening(P.key, day, now); if (h.on || this.want) { const l = possible(P.where, F.hour, g, this.K.R.end, 9); let t = l.reduce((n, x) => n + x.w, 0) * h.pick, id = this.want; if (!id) for (const x of l) if ((t -= x.w) <= 0) { id = x.id; break; } if (id && !this.haps.some((q) => q.id === id) && this.start(id, P, h.seed)) { this.want = null; B.met.push(key); if (B.met.length > 24) B.met.shift(); return; } } }
      if (!F.curfew && !this.hirers.has(P.key) && !this.job && this.hirers.size < 2 && hash32(P.key & 0x7fffffff, 0x30b) % 2 === 0) { const r = new Rng(hash32(P.key & 0x7fffffff, day, 0x90b5)), S = this.spot(P, r, 4, 0, false, 20, 110); if (!S) continue; const all: JobId[] = F.hour > 16.5 || F.hour < 5 ? ['lamps', 'parcel', 'queue'] : ['glass', 'parcel', 'queue']; const H = this.begin(() => new Hirer(this.K, S, r.seed(), all, (j, h) => this.hire(j, h))) as Hirer | null; if (H) { this.hirers.set(P.key, H); return; } }
    }
  }
  /** Something to do for somebody: null if there is nowhere to do it. */
  hire(j: JobId, h: Hirer | null): Job | null {
    const F = this.flow, r = new Rng(hash32(Math.floor(this.c.deals.p.clock), 0x10b)), K = this.K, near = [...F.near].filter((P) => !P.shut).sort((p, q) => p.d - q.d); let J: Job | null = null;
    for (const P of near) { if (J) break; const seed = r.seed(); J = this.begin(() => { if (j === 'parcel') { const S = this.spot(P, r, 6, 0, false, 95, 230); if (S) return new Parcel(K, S, seed); } else if (j === 'queue') { const S = this.spot(P, r, 24, 0, false, 12, 90); if (S) return new Queueing(K, S, seed); } else if (j === 'lamps') { const S = this.spot(P, r, 62, 0, false, 8, 120); if (S) return new Lamps(K, S, seed); } else for (let k = 0; k < 8; k++) { const S = this.spot(P, r, 16, 0, true, 10, 120), w = S && wallAt(this.c, S, 0); if (S && w !== null && w !== undefined) return new Glass(K, S, seed, w); } throw NOBODY; }) as Job | null; }
    if (J) { this.job = J; if (h) h.job = J; } return J;
  }

  // ---- What people make of the player

  private get n() { return this.K.regard(this.flow.here).n; }
  private greet(kind: Kind, seed: number): Greet {
    const R = this.K.R, n = this.n, k = (seed % 1000) / 1000, sour = R.did('crowds.raid.told') + R.did('crowds.painter.told') + R.did('crowds.slack.told') * 0.5, his = R.side === 'regime' && R.s.rank > 0; if (kind === 'child' || kind === 'warden') return 'none';
    if (his && this.flow.grip >= 25 && k < 0.3) return 'straight'; if (sour > n / 12 + 0.5 && k < 0.3) return 'aside'; if (n < 8) return 'none'; if (n > 25 && k < 0.035) return 'word'; return k < 0.06 + n / 260 ? 'nod' : k < 0.1 + n / 130 ? 'whisper' : 'none';
  }
  private meet(i: number, g: Greet, p: V3) { const F = this.flow, line = (l: readonly string[]) => { if (this.hushed > 0 || this.c.talk.isOpen) return; this.hushed = 16; this.c.shout(g === 'word' ? 'Somebody, quietly' : 'Somebody going by', l[Math.floor(Math.random() * l.length)]!); }; if (g === 'nod') F.wait(i, 0.9); else if (g === 'word') { F.wait(i, 5); line(WORD); } else if (g === 'whisper') { F.stare(a.copy(this.c.near), 7, 1.1, 0.35); line(WHISPER); } else if (g === 'aside') line(MUTTER); else if (g === 'straight') { F.wait(i, 1.5); line(STRAIGHT); } void p; }
  private words(i: number, kind: Kind, seed: number, times: number) {
    const F = this.flow, R = this.K.R, r = new Rng(hash32(seed, 9)), n = this.n, loose = R.end === 'free' || R.end === 'usurped', pool: string[] = [...(BY[kind] ?? BY.plain!)]; if (kind !== 'warden' && kind !== 'child') { if (loose) pool.unshift(...AFTER); else if (F.grip < 25) pool.unshift(...LOOSE); else if (F.grip >= 85) pool.unshift(...TIGHT); if (R.side === 'regime' && R.s.rank > 0) pool.unshift(...SERVANT); else if (n >= 25) pool.unshift(...KNOWN); else if (R.did('crowds.raid.told') + R.did('crowds.painter.told') > 1) pool.unshift(...DISLIKED); } void i;
    return { name: kind === 'warden' ? 'Warden of the Straight' : this.K.name(seed), line: pool[(r.int(0, 99) + times * 3) % pool.length]! };
  }

  // ---- The hour

  private strike() { const F = this.flow, c = this.c, R = this.K.R; if (!R.his || F.grip < 12 || F.curfew || HUSH.on()) return; F.straight = HOUR_LONG; this.moved = 0; this.seenSlack = 20; const B = this.bag; if (!(B.told & 1)) { B.told |= 1; c.keep(); c.say('The loudspeakers are speaking', 'Everybody stands up straight until they stop. Nobody can make you'); } }
  private stood(dt: number) {
    const F = this.flow, c = this.c, was = F.straight; if (was <= 0) return; const v = c.walker?.vel.length() ?? 0, feet = !!c.feet; if (feet && was < HOUR_LONG - 2.5) { if (v > 0.5) this.moved += dt; }
    if (was - dt <= 0 && feet && F.round(c.near, 30) > 8) { const P = F.here; if (this.moved < 0.3) { if (this.K.R.side === 'regime') this.K.R.do('crowds.straight'); if (P?.ward && this.K.R.side === 'regime') this.K.R.sway(P.ward, 0.3, 'Even the visitors are standing up straight.'); } else if (this.moved > 5) { const n = this.K.R.do('crowds.crooked'); this.K.regard(P).add(1 / (1 + 0.2 * n)); if (P?.ward) this.K.R.sway(P.ward, -0.6 / (1 + 0.2 * n), 'Somebody walked about while he was speaking.'); F.stare(c.near, 14, 2.5, 0.7); let w = false; for (const f of F.folk) if (f.p.distanceTo(c.near) < 16 && this.kindOf(f) === 'warden') w = true; if (w && !fools(c, 1)) { c.shout('Warden', 'You there. He was speaking. Your feet were answering.'); c.law.report('insult', c.near); } else if (this.hushed <= 0) { this.hushed = 12; if (n < 6 || n % 5 === 0) c.shout('Somebody going by', ['You walked. All the way through it. I did not know one could.', 'I saw that. I moved a toe. It was marvellous.', 'He said stand, and you went for a stroll. My mother would like you.', 'I nearly scratched my nose. Next time I will.', 'You have a very loud way of walking when nobody else is.'][(n - 1) % 5]!); } } }
  }
  private kindOf(f: object): Kind { return this.flow.kind[(f as { i: number }).i] ?? 'plain'; }

  // ---- After hours

  private curfew(dt: number) {
    const F = this.flow, c = this.c, on = F.curfew && !HUSH.on(); if (on && !this.was && c.feet && !this.run) { const B = this.bag; if (!(B.told & 2)) { B.told |= 2; c.keep(); } c.say('Curfew', 'Nobody may be out until five. Somebody is holding a back door open: get there without the lanterns seeing you'); this.K.V.hour(0.5, 8); this.open(); } this.was = on;
    const Q = this.run; if (!Q) return; Q.t += dt; if (!on || Q.over || !c.feet || Q.door.distanceTo(c.near) > 420) { if (c.feet || !on || Q.over) this.close(); return; }
    Q.near = 99; for (const w of Q.watch) {
      const A = w.A, S = w.P.sides[w.s]!; if (A.down) continue; if (!A.goal) { w.way = -w.way; A.goal = new Spot(w.P, S, w.way > 0 ? S.hi - 2 : S.lo + 2, this.body).pt(0, S.w * 0.6); A.clip = 'held'; A.pace = 1.35; }
      const d = a.copy(c.near).sub(A.p).length(); Q.near = Math.min(Q.near, d); u.copy(c.near).normalize(); const high = a.dot(u), ahead = a.dot(A.face) / Math.max(1, d), sees = d < 17 && high < 3.2 && (ahead > 0.25 || d < 3) && !c.walker?.on.blocked(b.copy(A.p).lerp(c.near, 0.5).addScaledVector(u, 1.4)); w.eye = Math.max(0, w.eye + (sees ? dt * (d < 8 ? 2 : 1) : -dt * 0.6)); if (w.eye > 0.35 && sees) { A.goal = null; A.clip = 'held'; A.face.copy(a).normalize(); }
      if (w.eye > 1.5) { w.eye = -6; if (fools(c, 1)) { c.shout('Warden', 'Ah. Sorry. Did not see the coat. Carry on.'); continue; } this.stopped(A); return; }
    }
    if (Q.door.distanceTo(c.near) < 2 && !Q.who) Q.over = true;
  }
  private stopped(A: Actor) { const c = this.c, fine = Math.min(c.deals.p.credits, 40); this.K.ask('Warden', 'Curfew', 'It is after hours, and you are outside. Those are both facts. What are you going to do about them?', [[`Pay the fine`, `${fine} credits`, () => { c.deals.p.credits -= fine; c.say('Fined for being out', `${fine} cr. They will look the other way for a minute`); for (const w of this.run?.watch ?? []) w.eye = -25; }], ['My clock is round. It goes at its own pace', 'Sometimes works', () => { if (Math.random() < 0.5) { c.shout('Warden', 'Round. Yes. They do that. Get it seen to, and get in.'); for (const w of this.run?.watch ?? []) w.eye = -12; } else { c.shout('Warden', 'A round clock. After curfew. That is two things.'); c.law.report('trespass', A.p); c.law.report('insult', A.p); } }]], 'Run'); }
  /** Somebody at a back door some way off, and lanterns in between. */
  open() {
    this.close(); const F = this.flow, r = new Rng(hash32(Math.floor(this.c.deals.p.clock), 0xcf)), far = [...F.near].filter((P) => !P.shut); if (!far.length) return; let S: Spot | null = null; for (let k = 0; k < 30 && !S; k++) S = this.spot(r.pick(far), r, 6, 0, k < 20, 90, 200); if (!S) return; const at = S, who = this.K.cast('elder', r.seed(), at.pt(0, 0.6), at.away.clone(), 'wave', { has2: 'lantern', has1: null }); if (who) who.line = () => ({ name: 'Somebody at a back door', line: 'In, in. Mind the step. It is not a regulation step.' });
    const watch: NonNullable<Street['run']>['watch'] = []; for (const P of [...far].sort((p, q) => p.d - q.d).slice(0, 5)) for (const s of [0, 1, 2, 3]) { if (watch.length > 6 || r.chance(0.45)) continue; const Z = P.sides[s]!, w = new Spot(P, Z, r.range(Z.lo + 4, Z.hi - 4), this.body); if (this.K.d(w.at) < 26) continue; const A = this.K.cast('warden', r.seed(), w.pt(0, Z.w * 0.6), w.along.clone(), 'held', { has2: 'lantern' }); if (A) { A.line = () => ({ name: 'Warden of the Straight', line: 'Indoors. Now. In a straight line to wherever it is.' }); watch.push({ A, way: 1, P, s, eye: 0 }); } } this.run = { door: at.pt(0, 1), who, watch, t: 0, over: false, near: 99 };
  }
  private close() { const Q = this.run; if (!Q) return; this.run = null; for (const w of Q.watch) this.flow.drop(w.A); if (Q.who) this.flow.drop(Q.who); }
  private home() { const Q = this.run!, c = this.c, B = this.bag; B.home++; Q.over = true; c.keep(); this.K.done(this.flow.here, 'curfew', { title: 'Home after curfew', sub: 'Through a back door, a kitchen, and somebody’s aunt', like: 4, sway: -1.5, pay: 30, why: 'People are about after curfew, and nobody can say who.' }); }

  // ---- Every frame

  update(dt: number) {
    const c = this.c, F = this.flow, K = this.K; this.hushed -= dt; this.seenSlack -= dt; K.update(dt); if (!F.T?.bank.ready || c.room) return; const on = !!F.here && (c.feet || c.near.length() - F.R < 120);
    const h = Math.floor(F.hour / HOUR_EVERY); if (this.hour < 0) this.hour = h; if (h !== this.hour) { this.hour = h; this.strike(); } this.stood(dt); this.curfew(dt); if (on && (this.wait -= dt) <= 0) { this.wait = 1.6; if (F.stats0 > 40 || F.curfew) this.look(); }
    for (let i = this.haps.length - 1; i >= 0; i--) { const H = this.haps[i]!; H.t += dt; if (!H.over) H.step(dt); const d = K.d(H.at); if (H.who.some((A) => A.down) && H.id !== 'painter') { H.over = true; } if (H.over || d > 190 || (H.t > 420 && d > 50) || (sky.rain > 0.85 && d > 60)) { H.end(); this.haps.splice(i, 1); } }
    for (const [k, H] of this.hirers) { if (H.job && H.job !== this.job) H.job = null; if (K.d(H.at) > 200 || F.curfew || H.who.some((A) => A.down)) { H.end(); this.hirers.delete(k); } }
    const J = this.job; AT_WORK.on = !!J; const M = K.mine; if (M && (M.over || K.d(M.at) > 80 || M.t - K.since > 90)) K.mine = null; if (c.feet && (J || K.mine || K.playing || (this.run && !this.run.over) || this.haps.some((H) => H.hint && K.d(H.at) < 12))) TASK.at = c.time; if (J) { J.t += dt; if (!J.over) J.step(dt); if (!J.over && K.d(J.at) > 420) { J.over = true; c.say('You walked away from the work', 'There are other boards', true); } if (J.over) { this.job = null; J.end(); } }
  }
  acts(feet: V3): Act[] {
    if (this.K.playing) return this.K.acts(); const l: Act[] = []; for (const H of this.haps) if (!H.over && H.at.distanceToSquared(feet) < 9000) l.push(...H.acts(feet)); for (const H of this.hirers.values()) if (H.at.distanceToSquared(feet) < 100) l.push(...(H as Hap).acts(feet)); if (this.job && !this.job.over) l.push(...this.job.acts(feet));
    const Q = this.run; if (Q && !Q.over && Q.door.distanceToSquared(feet) < 16) l.push({ key: 'crowds:home', pos: Q.door, reach: 2.6, label: 'Slip in at the back door', first: true, do: () => this.home() });
    // Somebody who did not stand up when they were told to.
    if (this.seenSlack > 0 && this.flow.straight > 0) { const s = this.flow.slacker(feet); if (s && !this.haps.some((H) => H.at.distanceToSquared(feet) < 40) && s.kind !== 'warden' && s.kind !== 'child') l.push({ key: 'crowds:slack', pos: s.pos, reach: 1.9, label: 'Nod to somebody who is not standing straight', last: true, do: () => { this.seenSlack = 0; this.flow.wait(s.i, 3); this.c.shout(this.K.name(s.seed), 'I have a bad back. I have had it since he came in.'); this.K.done(this.flow.here, 'slack', { title: 'They nodded back', like: 1.5 }); } }); }
    return l;
  }
  sights(feet: V3): Sight[] { const l: Sight[] = []; for (const H of this.haps) if (!H.over) { const d = H.at.distanceTo(feet); if (H.hint && d < 42) l.push({ key: `crowds:${H.id}`, pos: a.copy(H.at).multiplyScalar(1 + 2.9 / H.at.length()).clone(), label: H.hint, sub: d > 12 ? `${Math.round(d)} m` : undefined, job: d < 12 }); l.push(...H.sights(feet)); } for (const H of this.hirers.values()) l.push(...H.sights(feet)); if (this.job && !this.job.over) l.push(...this.job.sights(feet)); const Q = this.run; if (Q && !Q.over) { l.push({ key: 'crowds:door', pos: Q.door.clone().multiplyScalar(1 + 2.4 / Q.door.length()), label: 'A back door', sub: `${Math.round(Q.door.distanceTo(feet))} m`, job: true, edge: true }); for (const w of Q.watch) if (w.eye > 0.2) l.push({ key: `crowds:w${w.A.i}`, pos: w.A.p.clone().multiplyScalar(1 + 2.3 / w.A.p.length()), label: 'A lantern has seen something', css: '#ff8a5c' }); } return l; }
  goal(): { title: string; step: string } | null { if (this.job && !this.job.over) return { title: this.job.title, step: this.job.step2 }; const Q = this.run; if (Q && !Q.over) return { title: 'Out after curfew', step: 'Get to the back door without being seen. Roofs count' }; return null; }
  collide(p: V3, r: number) { for (const H of this.haps) for (const s of H.things) if (s.solid && s.at.distanceToSquared(p) < 16) s.collide(p, r); }
  dispose() { AT_WORK.on = false; for (const H of this.haps) H.end(); for (const H of this.hirers.values()) H.end(); if (this.job) { this.job.over = true; this.job.end(); } this.close(); this.haps.length = 0; this.hirers.clear(); this.job = null; this.K.dispose(); }
}
