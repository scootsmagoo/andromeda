import { clamp, lerp, smoothstep } from '../../../core/math';
import { hash32, Rng } from '../../../core/rng';
import { coatOf } from '../../../universe/capital/motor/garage';
import { COURSE, PENNANT_AFTER, clock, lay, place, turnsOf, type CourseId, type Rival } from '../../../universe/capital/motor/course';
import { vanSeed } from '../../../universe/vans';
import type { Sight } from '../../field';
import type { Car } from '../../pileup';
import { Driver, Track, V, mark, metres, type Mile, type Run, type V3 } from './mile';

/** As somebody is just now: the captain of the Display is another man once there is no Display. */
export const asNow = (r: Rival, his: boolean): Rival => (r.id === 'pennant' && !his ? { ...r, ...PENNANT_AFTER, name: 'Lorne Pennant' } : r);
interface Entry { r: Rival; d: Driver; time: number; said: number; ahead: boolean; out: boolean; hurt: number }
export interface Result { /** In the order they came in; null is the player. */ order: (Rival | null)[]; place: number; time: number; quit: string | null }
const LANES = [-3.4, 3.4, -1.2, 1.8, -4.6], a = V(), b = V();

/** A race round real streets: drive to the line, wait for the lights, and go through every hoop. Or, if the player only watches, the same without them. */
export class Race implements Run {
  readonly name: string; over = false; private T: Track; private field: Entry[] = []; private stage: 'lay' | 'line' | 'lights' | 'go' | 'done' = 'lay'; private t = 0; private clockAt = 0; private lap = 0; private next = 0; private i = 0; private s = 0; private away = 0; private lights = 4; private rng: Rng; private luck = 0; private laps: number; private end = 0; private fwd = V(); private told = -9; /** What it had left a moment ago: in a race it is the paint that suffers. */ private hp = 0; private mine: Car | null = null; private keys: Car['keys'];
  constructor(private M: Mile, readonly course: CourseId, private rivals: readonly Rival[], readonly watch: boolean, private onEnd: (r: Result) => void) {
    const C = M.plot('circuit')!, W = M.plot('viaduct') ?? C, K = COURSE[course]; this.name = K.name; this.laps = K.laps; this.rng = new Rng(hash32(Math.floor(M.c.time), 0x4ace)); this.luck = this.rng.seed(); this.T = new Track(M, lay(turnsOf(course, [C.cx, C.cy], [W.cx, W.cy]), M.block, true), K.every, [1, 0.42, 0.08]);
  }
  get length() { return this.T.path.long * this.laps; }
  /** The start, and the way off it. */ get start(): V3 { return this.T.pts[0]!; }
  private done(e: Entry) { return e.d.s; }
  /** How far round the player is, metres, all laps. */ private get mineS() { return this.lap * this.T.path.long + this.s; }

  update(dt: number) {
    const M = this.M, c = M.c, T = this.T, k = M.car; this.t += dt; if (this.stage === 'lay') { T.step(); if (T.ready) { this.stage = 'line'; T.dir(0, this.fwd); this.line(); } return; }
    if (k !== this.mine) { if (this.mine) this.mine.keys = this.keys; this.mine = k; this.keys = k?.keys; if (k && !this.watch) k.keys = [...(k.keys ?? []), ['T', 'Back to the last hoop']]; }
    if (this.stage === 'line') {
      for (const e of this.field) e.d.hold(dt, this.t, e.d.s, 0);
      if (this.watch ? this.t > 5 : k && k.pos.distanceTo(this.start) < 17 && Math.abs(c.cars.speed) < 7) { if (k && !this.watch) { const at = T.place(0, V()); at.setLength(c.world.nearest.def.radius + M.body.heightAt(at.clone().normalize()) + 0.35); M.set(k, at, this.fwd.clone()); } this.stage = 'lights'; this.lights = 4; c.say('Get ready', `${this.name}. ${this.field[0]!.r.short}: “${this.rng.pick(this.field).r.line}”`); }
      else if (this.t > 260) this.finish('The others got tired of waiting.'); return;
    }
    if (this.stage === 'lights') {
      const was = Math.ceil(this.lights); this.lights -= dt; for (const e of this.field) e.d.hold(dt, this.t, e.d.s, 0); if (k && !this.watch) { k.body.vx = k.body.vz = k.body.vy = 0; c.cars.speed = 0; }
      const now = Math.ceil(this.lights); if (now !== was && now >= 0 && now < 4) { if (now) { c.announce(String(now), '', 0.8); c.audio.chime(60, 1, 0.4); } else { c.announce('Go', '', 0.9); c.audio.chime(72, 1, 0.9); for (const e of this.field) e.d.v = e.r.id === 'pennant' ? 24 : 9; this.stage = 'go'; this.clockAt = 0; } } return;
    }
    c.law.deaf = this.stage === 'go' && !this.watch ? 'reckless' : null; this.clockAt += dt; this.rivalsGo(dt); if (!this.watch && this.stage === 'go') this.mineGo(dt);
    const at = this.watch ? ((this.field[0]!.d.s % T.path.long) + T.path.long) % T.path.long : this.s; T.light(this.t, dt, at,  this.stage === 'go' && !this.watch ? this.next : -1, this.lap === this.laps - 1);
    if (this.watch && this.stage === 'go' && this.field.filter((e) => e.time > 0 || e.out).length >= Math.min(3, this.field.length)) this.finish(null);
    if (this.stage === 'done' && (this.end += dt) > 9) this.over = true;
  }
  /** Everybody else, lined up in front of it: whoever is new starts last. */
  private line() {
    const M = this.M, T = this.T; this.rivals.forEach((r, i) => { const s = 9 + 6.5 * (this.rivals.length - i), pos = T.place(s, V()), seed = vanSeed(r.car, r.s), k = M.cast(pos, this.fwd, seed, r.name, coatOf(...r.coat)), d = new Driver(M, k, T, LANES[i % LANES.length]!, hash32(i, 77)); d.s = s; const e: Entry = { r, d, time: 0, said: -9, ahead: true, out: false, hurt: 0 };
      k.onHurt = (dv) => { if (dv < 2) return; d.v *= clamp(1 - dv * 0.03, 0.55, 0.96); if (this.t - e.hurt > 5) { e.hurt = this.t; this.M.c.shout(r.short, r.bump); } }; this.field.push(e); });
  }
  private rivalsGo(dt: number) {
    const M = this.M, all = this.length, me = this.mineS, racing = !this.watch && this.stage === 'go', U = this.watch ? null : M.car?.tune, /* They have seen what is under the bonnet, and have been up all night with theirs. */ keen = U ? 1 + 0.62 * (U.speed - 1) : 1, hold = U ? 1 + 0.5 * (U.grip - 1) : 1;
    for (const e of this.field) {
      if (e.out) continue; const k = e.d.car; if (k.hp <= 0 || k.blown || !M.c.cars.pile.cars.includes(k)) { e.out = true; M.c.say(`${e.r.name} is out of the race`); continue; }
      const h = this.T.path.h[e.d.i]!, gap = this.done(e) - me, feel = this.watch ? 0.97 + 0.06 * Math.sin(this.t * 0.17 + e.d.lane * 2) + ((hash32(this.luck, e.d.lane * 10 + 99) % 100) / 100 - 0.5) * 0.1 : gap > 220 ? 0.84 : gap > 70 ? 0.93 : gap < -160 ? 1.1 : gap < -60 ? 1.05 : 1; if (racing && M.at.distanceToSquared(k.pos) < 64 && gap < 0) e.d.v *= 1 - dt * 0.25;
      e.d.dodge = 0; e.d.cap = 1e9; k.body.ghost = false; if (racing && M.car) { a.copy(M.car.pos).sub(k.pos); const on = a.dot(k.fwd), up = a.dot(b.copy(k.pos).normalize()), side = a.dot(b.cross(k.fwd)) * -1; if (Math.abs(on) < 20 && Math.abs(up) < 3.5 && Math.abs(side) < 4.4) { e.d.dodge = side > 0 ? -4 : 4; if (on > 2) { e.d.cap = Math.max(12, Math.abs(M.c.cars.speed) + (on - 7) * 1.5); k.body.ghost = on < 9; } } }
      e.d.drive(dt, this.t, e.time ? 16 : lerp(e.r.top[0], e.r.top[1], smoothstep(8, 60, h)) * keen, e.r.grip * hold, feel, smoothstep(0, 80, e.d.s)); if (!e.time && e.d.s >= all) { e.time = this.clockAt; if (this.stage === 'done' || e.d.s > all + 90) e.time = this.clockAt; }
      if (racing) { const ahead = e.d.s > me; if (ahead !== e.ahead && this.clockAt > 4 && Math.abs(gap) < 40) { e.ahead = ahead; if (this.t - this.told > 3.5 && this.t - e.said > 12) { this.told = e.said = this.t; M.c.shout(e.r.short, ahead ? e.r.by : e.r.over); } } else if (Math.abs(gap) > 12) e.ahead = ahead; }
    }
  }
  private mineGo(dt: number) {
    const M = this.M, c = M.c, T = this.T, k = M.car, p = T.path; if (!k) { if ((this.away += dt) > 14) this.finish('You got out.'); return; } if (k.hp < this.hp) k.hp += (this.hp - k.hp) * 0.6; this.hp = k.hp; if (k.hp <= 0 || k.blown) { this.finish('Your vehicle did not last.'); return; }
    // How far round: the nearest bit of the line near where that was last.
    let best = 1e18, j = this.i; for (let q = -4; q < 26; q++) { const i = (this.i + q + p.n - 1) % (p.n - 1), d = T.pts[i]!.distanceToSquared(k.pos); if (d < best) { best = d; j = i; } } const g = T.gates[this.next]!; this.i = j; const lapEnd = this.next === 0 && p.s[j]! > p.long * 0.6 ? 0 : p.s[j]!; this.s = Math.min(lapEnd, g.s);
    // The line helps to hold it up, as far as a line can.
    { const v = Math.max(0, c.cars.speed), to = seekNear(p.s, (p.s[j]! + 4 + v * 0.35) % p.long); c.cars.carry = Math.sqrt(best) < 40 ? T.pts[to]!.length() : null; }
    const off = Math.sqrt(best); if (off > 130) { if ((this.away += dt) > 16) { this.finish('You left the course.'); return; } } else this.away = Math.max(0, this.away - dt * 2);
    a.copy(k.pos).sub(g.pos); const along = a.dot(g.fwd), wide = Math.sqrt(Math.max(0, a.lengthSq() - along * along)); if (along > -4 && along < 26 && wide < g.r + 4) this.through();
    if (c.input.pressed('KeyT') && !c.talk.isOpen) { const back = this.next ? T.gates[this.next - 1]!.s : this.lap ? p.long - 1 : 0, at = T.place(back, V()), i = seekNear(p.s, back); M.set(k, at, T.dir(i, V())); this.i = i; c.audio.whoosh(0.4); c.cars.speed = 0; }
  }
  private through() {
    const c = this.M.c; if (++this.next < this.T.gates.length) { c.audio.paint(Math.min(9, this.next % 10)); return; } this.next = 0; this.lap++; this.s = 0; this.i = 0;
    if (this.lap >= this.laps) { this.finish(null); return; } c.announce(this.lap === this.laps - 1 ? 'Last lap' : `Lap ${this.lap + 1}`, `${clock(this.clockAt)}, ${place(this.rank)}`, 2); c.audio.chime(67, 1, 1);
  }
  private get rank() { return 1 + this.field.filter((e) => !e.out && this.done(e) > this.mineS).length; }
  private finish(quit: string | null) {
    if (this.stage === 'done') return; this.M.c.cars.carry = null; this.M.c.law.deaf = null; const was = this.stage; this.stage = 'done'; const rank = this.rank, L = [...this.field].sort((x, y) => (x.out ? 1 : 0) - (y.out ? 1 : 0) || (x.time || 1e9) - (y.time || 1e9) || this.done(y) - this.done(x)).map((e) => e.r as Rival | null); if (!this.watch && !quit) L.splice(rank - 1, 0, null);
    if (quit && was !== 'go') this.over = true; this.M.c.audio.chime(quit ? 50 : 76, 1, 1.6); this.onEnd({ order: L, place: quit ? 99 : rank, time: this.clockAt, quit });
  }
  goal() {
    const s = this.stage; if (s === 'lay' || s === 'line') return this.watch ? { title: this.name, step: 'They are lining up on the street in front of the stand.' } : { title: this.name, step: this.M.car ? 'Stop on the start line, in the street in front of the stand.' : 'Get into something fast and stop on the start line.' }; if (s === 'done') return null;
    if (this.watch) { const o = [...this.field].sort((x, y) => this.done(y) - this.done(x)); return { title: this.name, step: s === 'go' ? `${clock(this.clockAt)}. ${o.slice(0, 3).map((e) => e.r.short).join(', ')}` : 'On your marks.' }; }
    return { title: this.name, step: s === 'lights' ? 'Hold W and wait for the lights.' : `${place(this.rank)} of ${this.field.length + 1}. ${this.laps > 1 ? `Lap ${this.lap + 1} of ${this.laps}. ` : ''}Hoop ${this.next + 1} of ${this.T.gates.length}. ${clock(this.clockAt)}` };
  }
  sights(): Sight[] {
    if (this.stage === 'lay' || this.stage === 'done') return []; const at = this.M.at; if (this.stage === 'line') return this.watch ? [] : [mark('start', this.start, 'Start line', at, 4)]; const out: Sight[] = []; if (!this.watch) { const g = this.T.gates[this.next]!, d = g.pos.distanceTo(at); if (d > 60) out.push({ key: 'mile-gate', pos: g.pos, label: '', sub: metres(d), css: '#ffb35c', job: true, edge: true }); }
    for (const e of this.field) { const d = e.d.car.pos.distanceTo(at); if (!e.out && d > 8 && d < (this.watch ? 900 : 260)) out.push({ key: `mile-${e.r.id}`, pos: b.copy(e.d.car.pos).addScaledVector(a.copy(e.d.car.pos).normalize(), 3).clone(), label: e.r.short, css: e.r.id === 'pennant' ? '#ff6a5c' : '#9fd4ff' }); } return out;
  }
  dispose() { this.M.c.cars.carry = null; this.M.c.law.deaf = null; if (this.mine) this.mine.keys = this.keys; this.T.dispose(); for (const e of this.field) this.M.off(e.d.car); this.field.length = 0; }
}
const seekNear = (s: ArrayLike<number>, at: number) => { let i = 0; while (i < s.length - 2 && s[i + 1]! <= at) i++; return i; };
