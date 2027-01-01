import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Puff } from '../../../render/wilds/express-rails';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Drive } from './drive';
import { Gang, SIDE } from './gang';
import { GAP, TAIL, TRAIN, VAN } from './plan';
import { Aboard, type Host } from './realm';
import { Night } from './run';
import { Slip, type Knock } from './slip';
import { TrainSound } from './sound';
import { ANNOUNCE, LINES, PLATFORM, WHO, type Who } from './words';

type V3 = THREE.Vector3;
export type Stage = 'chase' | 'freight' | 'gang' | 'points' | 'dock' | 'aboard' | 'stop' | 'rest' | 'over';
const ORDER: readonly Stage[] = ['chase', 'freight', 'gang', 'points', 'dock', 'aboard', 'stop', 'rest', 'over'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), up = V(), O = V(), q0 = new THREE.Quaternion();
/** How fast it goes, a stage at a time. It is not going to slow down by itself. */
const PACE: Record<Stage, number> = { chase: 640, freight: 720, gang: 820, points: 900, dock: 980, aboard: 1250, stop: 0, rest: 0, over: 820 };
/** Two wagons to a coupling: which carriage each coupling is behind, and the clock at Evermore at each stage. */
const CUTS = [VAN + 6, VAN + 3, VAN] as const, CLOCK: Record<Stage, number> = { chase: 31, freight: 36, gang: 41, points: 46, dock: 50, aboard: 53, stop: 59, rest: 60, over: 60 };
const WAVES: readonly (readonly [n: number, big: boolean])[] = [[2, false], [3, false], [2, true]];
/** First sight of it: somewhere beside the line, as it comes by. */
const INTRO = { len: 7.2, pass: 3, v: 1150 };
const FILM = { T: 18.4, D: 9600, len: 23.5 };

class Express implements Wonder, Host {
  readonly n: Night; readonly slip: Slip; readonly sound: TrainSound; stage: Stage = 'chase'; private gang: Gang | null = null; private c: WildCtx; private ran = false; private t = 0; private now = 0; private queue: { at: number; run: () => void }[] = []; private told = new Set<string>();
  private pins: Foe[]; private lamps: Foe[]; private list: Foe[] = []; private cuts = 0; private wave = -1; private toCome = 0; private bigDue = false; private raiseT = 0; private pause = 0; private aim = -1; private right = 0; private missed = 0; private swing: number[]; private falls = 0; private film = -1; private intro = -1; private home = 0; private was = { beat: 0, tunnel: false }; private glide = -1; private back = false; private nowIn = false; private halt = 0; private wash = 0; private dash: { t: number; from: number } | null = null; private annT = 40; private hintT = 0; readonly drive: Drive; private tooted = 0; private met = false; private offer = false;
  constructor(c: WildCtx) {
    this.c = c; this.n = new Night(c.world, c.at, c.spot.seed); this.slip = new Slip(this.n); this.sound = new TrainSound(c.audio); this.drive = new Drive(this.n, this.sound); const L = this.n.line; this.swing = L.points.map(() => 0);
    const foe = (id: string, name: string, kind: string, hull: number, radius: number): Foe => ({ id: `wild:express-${id}`, name, kind, pos: V(), vel: V(), radius, side: SIDE, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true });
    this.pins = CUTS.map((_, i) => foe(`pin${i}`, 'Coupling', 'Holds two burning wagons on', 30, 46)); this.lamps = L.points.map((_, i) => foe(`lamp${i}`, 'Signal lamp', 'Works the points', 34, 44));
    this.n.onBoom = (p) => { const k = smoothstep(9000, 300, p.distanceTo(c.here)); c.shake(0.8 * k); this.sound.crash(0.25 + 0.8 * k); };
    const over = c.has('over'); { // Whoever has just come sees it go by in front of them, and not from the far side of its loop.
      const p = c.here, s = L.near(p.x - c.at.x, p.y - c.at.y, p.z - c.at.z, { s: 0, x: 0, y: 0, far: 0 }).s, home = L.ahead(L.by.s0 - 9e3, s) < 40e3; this.n.head = L.wrap(home ? L.by.s1 + 14e3 : s - 2500); } this.enter(over ? 'over' : 'chase', true); this.n.speed = this.n.want;
  }
  get ready() { return this.n.ready; }
  get calm() { return true; }
  get engaged() { return this.intro >= 0 || this.slip.k > 0 || this.drive.on || this.film >= 0; }
  get bare() { return this.intro >= 0 || this.film >= 0 || this.drive.on; }
  get sub() { return this.film >= 0 ? 'Coming into Evermore' : this.drive.on ? 'You are in the cab' : this.stage === 'over' ? (this.halt > 0 ? 'Standing at Evermore' : 'Running to time') : this.stage === 'rest' ? 'Standing at Evermore' : this.slip.k > 0.5 ? 'In the slipstream' : 'Nobody is in the cab'; }

  // ------------------------------------------------------------ what happens when

  private after(secs: number, run: () => void) { this.queue.push({ at: this.now + secs, run }); }
  private say(who: Who, line: string) { this.c.shout(WHO[who].name, line); }
  /** One after another, with time to read them, as long as the stage lasts. */
  private tell(who: Who, lines: readonly string[], wait = 0, always = false) { const s = this.stage; let t = Math.max(wait, this.voice - this.now); for (const l of lines) { this.after(t, () => { if (always || this.stage === s) this.say(who, l); }); t += 2.2 + l.length * 0.046; } this.voice = this.now + t; }
  /** When whoever is speaking will have finished. */ private voice = 0;
  private once(key: string, run: () => void) { if (this.told.has(key)) return; this.told.add(key); run(); }
  private past(s: Stage) { return ORDER.indexOf(this.stage) >= ORDER.indexOf(s); }
  /** Everything as it is when a stage begins. `cold`: nothing has been seen of the ones before. */
  private enter(s: Stage, cold = false) {
    const N = this.n, L = N.line; this.stage = s; this.t = 0; N.want = PACE[s]; N.pull = 14; if (cold) { N.couple(ORDER.indexOf(s) <= ORDER.indexOf('freight')); this.queue.length = 0; } if (s !== 'gang') this.gang?.recall(); N.land.minutes = CLOCK[s]; L.by.k = s === 'over' || s === 'rest' || s === 'stop' ? 0 : 1; N.land.open = s === 'over' ? 1 : 0; N.brake = 0; N.lit = 1;
    if (s !== 'points') { this.aim = -1; } else { this.right = 0; this.missed = 0; this.aim = -1; } if (s === 'gang') { this.wave = -1; this.pause = 3.5; this.toCome = 0; this.bigDue = false; } if (s === 'freight') { this.cuts = 0; for (const p of this.pins) p.hull = p.hullMax; }
    if (!['chase', 'stop', 'rest', 'over', 'aboard'].includes(s)) this.c.done(`at-${s}`); this.choose();
  }
  private choose() { const L = this.list; L.length = 0; if (this.stage === 'freight' && this.cuts < 3) L.push(this.pins[this.cuts]!); if (this.stage === 'gang' && this.gang) L.push(...this.gang.foes); if (this.stage === 'points' && this.aim >= 0) L.push(this.lamps[this.aim]!); }
  /** Where somebody who has been here before takes it up again. */
  private resume(): Stage { const c = this.c; return c.has('at-dock') ? 'dock' : c.has('at-points') ? 'points' : c.has('at-gang') ? 'gang' : 'freight'; }
  foes() { return this.list; }

  private catchUp() {
    const s = this.resume(); this.c.audio.discover(); this.sound.whistle(1.8, 0.9); if (s === 'freight') { this.enter('freight'); this.c.announce('You are in its slipstream', 'With no throttle you keep level with the train', 5); this.tell('guard', LINES.freight, 3); }
    else { this.n.couple(false); this.begin(s); this.c.say('You have caught it up again', 'You are back where you left off'); }
  }
  private begin(s: Stage) {
    this.enter(s); const c = this.c; if (s === 'gang') { this.gang ??= new Gang(c, this.n, c.world.least ? 4 : 6); this.gang.downed = (big) => this.fell(big); this.choose(); this.tell('guard', LINES.gang, 1); this.after(6.5, () => { if (this.stage === 'gang') this.say('mother', LINES.mother[0]!); }); }
    if (s === 'points') { this.tell('guard', LINES.points, 1); c.announce('Something is on the line', 'Fly ahead of the train and shoot the red lamp at each set of points', 6); } if (s === 'dock') { this.tell('guard', LINES.dock, 1.5); c.announce('The line is clear', 'Tie up behind the last carriage, then go and find the cab', 6); }
  }

  // ------------------------------------------------------------ being hit, and hitting

  struck(id: string, damage: number, at: V3, _s: Shot, mine: boolean) {
    const c = this.c; if (this.gang?.struck(id, damage, at)) return; const p = this.pins.findIndex((o) => o.id === id);
    if (p >= 0) { const o = this.pins[p]!; if (o.hull <= 0) return; o.hull = Math.max(0, o.hull - damage); this.sound.clank(180 + 60 * Math.random(), 0.3); c.ord.hullHit(at, this.n.vel, 1); if (o.hull <= 0) this.cut(); return; }
    const l = this.lamps.findIndex((o) => o.id === id); if (l >= 0 && mine) { const o = this.lamps[l]!; if (o.hull <= 0 || l !== this.aim) return; o.hull = Math.max(0, o.hull - damage); this.sound.clank(700, 0.16); if (o.hull <= 0) this.turned(l); }
  }
  private cut() {
    const c = this.c, N = this.n, k = this.cuts++; N.unhook(CUTS[k]! + 1); this.sound.snap(); c.shake(0.7); N.beside(TRAIN[CUTS[k]!]!.back + 130, 0, 10, a); c.ord.blast(a.clone(), N.vel, 24, 1); for (let i = 0; i < 30; i++) N.steam.add(Puff.spark, a, b.randomDirection().multiplyScalar(140).add(N.vel), 0.8, 0.5, 1, 2); this.say('guard', LINES.cut[k]!); this.choose();
    if (this.cuts < 3) c.say(`${3 - this.cuts} ${this.cuts < 2 ? 'couplings' : 'coupling'} to go`, 'Wagons are falling back. Keep out of their way'); else { c.say('The fire is off the train'); N.burning = false; c.audio.discover(); this.after(7.5, () => this.stage === 'freight' && this.begin('gang')); }
  }
  private fell(big: boolean) { const G = this.gang!; if (big) { this.say('mother', LINES.mother[2]!); this.c.shake(0.7); this.sound.crash(0.8); } else this.sound.crash(0.3); if (G.list.some((o) => o.foe.hull > 0) || this.toCome > 0 || this.bigDue) return; this.c.combat.shield = Math.min(this.c.deals.stats.shield, this.c.combat.shield + 60); this.pause = 3; if (this.wave >= WAVES.length - 1) { const s = this.stage; this.after(3.4, () => this.stage === s && this.say('guard', LINES.clear)); this.after(8, () => this.stage === 'gang' && this.begin('points')); this.c.say('The Small Hours are going home'); this.c.audio.discover(); } }
  private fight(dt: number) {
    const G = this.gang!, c = this.c; if (this.slip.k < 0.2) { G.update(dt, 0, false); return; }
    if (!G.out && this.toCome <= 0 && !this.bigDue && this.wave < WAVES.length - 1 && (this.pause -= dt) <= 0) { const [n, big] = WAVES[++this.wave]!; this.toCome = Math.min(n, G.size); this.bigDue = big; this.raiseT = 0; if (big) { this.say('mother', LINES.mother[1]!); c.say('Mother Midnight is coming herself'); } else c.say(this.wave ? 'More of them, from behind' : 'Rocket sledges, from behind'); this.sound.toot(); if (this.wave === 1) this.after(9, () => this.stage === 'gang' && this.say('guard', LINES.plates)); }
    if ((this.toCome > 0 || this.bigDue) && (this.raiseT -= dt) <= 0) { const near = clamp(this.slip.w.back, 300, this.n.long); if (this.toCome > 0) { if (G.raise(false, near)) this.toCome--; } else if (G.raise(true, near)) this.bigDue = false; this.raiseT = 1.3; }
    G.update(dt, Math.max(0.5, (0.72 + 0.1 * this.wave) - 0.1 * this.falls), c.flying);
    // Somebody in the dining car has found the good plates.
    if (this.wave >= 1 && Math.random() < dt * 2.2) for (const o of G.list) { if (o.foe.hull <= 0 || o.z < 500 || o.z > this.n.long || Math.abs(o.x) > 320) continue; this.n.beside(o.z + 30, Math.sign(o.x) * 26, 40, a); b.copy(o.foe.pos).sub(a).normalize().multiplyScalar(210).add(this.n.vel); for (let i = 0; i < 5; i++) this.n.steam.add(Puff.spark, a, d.randomDirection().multiplyScalar(30).add(b), 0.7, 0.7, 1.1, 1); this.sound.s.glass(false); break; }
  }

  private switchyard() {
    const N = this.n, L = N.line, c = this.c; if (this.aim < 0) { if (this.right >= 3) return; if (this.t < 3) return; this.aim = L.nextPoints(N.head, this.right || this.missed ? 15e3 : 23e3); const f = this.lamps[this.aim]!; f.hull = f.hullMax; f.pos.copy(N.land.heads[this.aim]!.p).add(N.at); L.points[this.aim]!.side.k = 0; this.swing[this.aim] = 0; N.land.blocks[this.aim] = true; this.choose(); c.say(this.right ? 'Another set of points ahead' : 'Points ahead', 'Shoot the red lamp beside the line'); this.sound.toot(); return; }
    const p = L.points[this.aim]!, go = L.away(N.head, p.s); N.want = this.swing[this.aim] && go > 3500 ? 1700 : PACE.points; N.pull = N.want > 1000 ? 160 : 90; if (go < 190 && go > -4000) { const was = this.aim; if (p.side.k < 0.5) this.ram(was, p.s); else { this.right++; if (this.right >= 3) { this.say('guard', LINES.over[2]!); this.after(7, () => this.stage === 'points' && this.begin('dock')); c.audio.discover(); } } this.aim = -1; this.t = this.right >= 3 ? 0 : -3; this.choose(); }
  }
  private turned(i: number) { this.swing[i] = 1; this.sound.points(); this.c.say('The points are over', 'The train goes round'); this.c.ord.blast(this.lamps[i]!.pos.clone(), O, 16, 0.6); this.after(1.2, () => this.stage === 'points' && this.right < 2 && this.say('guard', LINES.over[Math.min(1, this.right)]!)); this.choose(); }
  /** Nothing has ever stopped it. It does take the edge off. */
  private ram(i: number, s: number) {
    const N = this.n, c = this.c; N.land.blocks[i] = false; N.spot(s, 0, 50, a); const k = smoothstep(16e3, 500, a.distanceTo(c.here)); N.burst(a, b.copy(N.vel).multiplyScalar(0.5), 2); c.ord.explode(a.clone(), b.clone(), 130); N.speed *= 0.62; this.sound.crash(0.5 + 0.7 * k); c.shake(1.3 * k); this.sound.whistle(1.6, 0.8, 0.5); this.say('guard', LINES.ram[Math.min(2, this.missed++)]!); c.say('The train went through it', 'There is another set of points further on');
    if (this.missed >= 4 && this.right < 3) { this.right = 3; this.after(6, () => this.stage === 'points' && this.begin('dock')); }
  }
  spare() {
    if (!this.past('freight') || ((this.stage === 'over' || this.stage === 'rest') && this.slip.w.far > 7e3)) return false; const c = this.c, N = this.n; c.deals.fitout.hull = 1; c.combat.shield = c.deals.stats.shield; c.ord.explode(c.flight.pos.clone(), N.vel, 22); c.ord.still(c.flight.pos, 9e3, 'player'); this.slip.reset(); const at = this.stage === 'freight' ? TRAIN[CUTS[Math.min(2, this.cuts)]!]!.back : 2400; N.beside(at, -260, 120, a); N.beside(at - 900, 0, 40, b); c.put(a.clone(), b.clone(), 0, true); c.flight.vel.copy(N.vel); c.flight.throttle = 0; c.combat.rest(); if (this.stage === 'gang') { this.gang!.recall(); this.wave = Math.max(-1, this.wave - 1); this.toCome = 0; this.bigDue = false; this.pause = 4; }
    this.after(0.8, () => { this.say('guard', LINES.down[this.falls++ % LINES.down.length]!); c.say('Your ship gave out', 'The guard has patched it up. You are beside the train'); }); return true;
  }

  // ------------------------------------------------------------ flying

  limit(p: V3) { const w = this.slip.w; void p; return clamp((Math.hypot(w.far, Math.max(0, w.back - this.n.long), Math.max(0, -w.back)) - 3000) * 0.3, 1300, 2600); }
  gap(p: V3) { return this.n.ready && this.slip.k <= 0 ? this.n.gap(p) - 4 : Infinity; }
  wall(from: V3, dir: V3, range: number) {
    // Nobody has to be a good shot, or under the train, to hit a coupling: what would stop a shot on its way to one does not.
    // Ship, shot and coupling all go along with the train, so the way there is the line between them now, whichever way the shot goes past the land.
    if (this.stage === 'freight' && this.cuts < 3 && this.n.ready) { const me = this.c.flight.pos; d.copy(this.pins[this.cuts]!.pos).sub(me); const l = d.length(); a.copy(from).sub(me); const k = a.dot(d) / l; if (l < 2600 && k > -60 && k < l + 60 && a.lengthSq() - k * k < 54 ** 2) return Infinity; }
    return this.n.ready ? this.n.wall(from, dir, range) : Infinity; }
  steer(dt: number, inp: FlightInput, f: Flight) {
    if (!this.n.ready || dt <= 0) return false; this.step(dt); const N = this.n;
    if (this.drive.on) { this.drive.keys(dt, this.c.input, this.c); N.beside(700, 0, 190, f.pos); f.vel.copy(N.vel); f.throttle = 0; N.turn(N.head - 700, f.quat); return true; }
    if (this.film >= 0) { N.beside(560, -150, 150, f.pos); f.vel.copy(N.vel); f.throttle = 0; N.turn(N.head - 560, f.quat); return true; }
    if (this.intro >= 0) { f.vel.set(0, 0, 0); f.throttle = 0; return true; }
    if (this.glide >= 0) { // Somebody has thrown a rope.
      this.glide += dt; const k = damp(1 + this.glide * 3, dt); N.beside(TAIL + 64, 0, 48, a); b.copy(a).sub(f.pos); f.pos.addScaledVector(N.vel, dt).addScaledVector(b, k); f.vel.copy(N.vel); f.throttle = 0; N.turn(N.head - TAIL, q0); f.quat.slerp(q0, k); return true; }
    const sw = this.slip.w, lag = (this.stage === 'dock' ? TAIL : 0) - sw.back; this.slip.drop = lag > 0 ? clamp(270 + (lag - 1200) * 0.12, 270, 1100) : 270;
    const was = this.slip.k, on = this.slip.fly(dt, inp, f, this.c, (k) => this.knocked(k)); if (on && was <= 0) this.wash = 0.6; return on;
  }
  private knocked(k: Knock) { const c = this.c, f = c.flight; c.ord.hullHit(k.at, k.train ? this.n.vel : O, 1.3); for (let i = 0; i < 18; i++) this.n.steam.add(Puff.spark, k.at, b.randomDirection().multiplyScalar(90).addScaledVector(k.way, 70).addScaledVector(this.n.vel, k.train ? 0.9 : 0.6), 0.6, 0.4, 0.8, 1.6); f.shake = Math.min(1, f.shake + 0.35); this.sound.clank(120 + 80 * Math.random(), 0.5); c.audio.land(0.5); if ((!k.train || k.speed > 170) && this.now > this.sore) { this.sore = this.now + 2.5; c.hurt(k.train ? clamp(k.speed / 40, 3, 10) : 5, k.at); } }
  private sore = 0;
  camera(pos: V3, quat: THREE.Quaternion, dt: number) {
    const N = this.n, c = this.c; if (this.drive.on) return this.drive.camera(pos, quat, dt); if (this.film < 0 && this.intro < 0) return null; const t = this.film, look = (p: V3, fov: number, tilt = 0) => { N.up(N.head, up); lookQuat(b.copy(p).sub(pos), up, quat); if (tilt) quat.multiply(q0.setFromAxisAngle(d.set(0, 0, 1), tilt)); return fov; }, E = N.line.end;
    if (this.intro >= 0) { const q = this.intro, s = this.home; N.spot(s, 92 + 30 * smoothstep(3, 7, q), 26 + 26 * smoothstep(3, 7, q), pos); const on = INTRO.v * (q - INTRO.pass); N.spot(s + (q < INTRO.pass + 0.15 ? Math.max(-900, on) - 140 : clamp(on - 2400 - 800 * (q - 3), -1500, -240)), 0, 62, a); if (q > INTRO.pass - 0.4) { N.spot(s - 700, 0, 60, d); a.lerp(d, smoothstep(INTRO.pass - 0.4, INTRO.pass + 0.5, q)); } return look(a, 56 + 10 * smoothstep(2, 3.4, q), 0.03); }
    if (t < 4.4) { N.beside(-330 - t * 26, 46 - t * 9, 40 + t * 9, pos); N.beside(60, 0, 62, a); return look(a, 46, 0.05); }
    if (t < 8.8) { N.spot(E - 3900, -300, 235, pos); N.beside(t < 6.6 ? 60 : 60 + 600 * smoothstep(6.6, 8.6, t), 0, 60, a); return look(a, 48); }
    if (t < 12.4) { N.beside(1250, 74, 185, pos); N.beside(-1500, 0, 90, a); return look(a, 62, -0.04); }
    if (t < 20.2) { N.spot(E + 34, -58 + (t - 12.4) * 2, 62 - (t - 12.4) * 2.4, pos); N.beside(-4, 0, 70 - smoothstep(13, 18, t) * 16, a); return look(a, 54 - smoothstep(13, 18, t) * 6); }
    N.spot(E - 330, 40, 165, pos); a.copy(N.land.clockAt).add(N.at); void c; return look(a, 42 - (t - 20.2) * 2);
  }
  /** Time for the train, once a frame, whoever gets to it first. */
  private step(dt: number) {
    if (this.ran) return; this.ran = true; const N = this.n; if (this.intro >= 0) { const was = this.intro; this.intro += dt; N.speed = N.want = INTRO.v; N.head = N.line.wrap(this.home + INTRO.v * (this.intro - INTRO.pass - dt)); if (was < 0.3 && this.intro >= 0.3) this.sound.whistle(2.2, 1); if (was < INTRO.pass && this.intro >= INTRO.pass) this.c.shake(0.8); if (this.intro > INTRO.len || this.c.far > 95e3 || (was > 0.5 && this.c.input.pressed('Space', 'Mouse0', 'Enter', 'KeyL'))) { this.intro = -1; N.head = N.line.wrap(this.home + 6200); N.speed = N.want = PACE.chase; this.c.done('seen'); N.spot(this.home, 0, 0, b); if (this.c.far < 95e3) { /* Beside the line, with the train coming up behind: the chase begins at once. */ const L = N.line, s = L.wrap(this.home - 1500), side = N.gap(N.spot(s, 1900, 420, a)) > N.gap(N.spot(s, -1900, 420, b)) ? 1 : -1; N.spot(s, 1900 * side, 420, a); N.spot(L.wrap(s + 4200), 200 * side, 120, b); this.c.put(a.clone(), b.clone(), 560); this.c.flight.throttle = 0.6; } } } if (this.film >= 0) this.roll(dt); else if (this.stage === 'over') this.timetable(dt); this.drive.step(dt, this.c); N.advance(dt); const P = this.pins; P.forEach((o, i) => { const k = TRAIN[CUTS[i]!]!; N.beside(k.back + k.len / 2 + GAP / 2, 0, 9, o.pos); o.vel.copy(N.vel); }); for (const [i, p] of N.line.points.entries()) if (this.swing[i]! > 0 && p.side.k < 1) p.side.k = Math.min(1, p.side.k + dt * 1.4); else if (p.side.k > 0 && i !== this.aim) { const z = N.line.away(p.s, N.head); if (z > N.long + 7000 || z < -9000) { p.side.k = 0; this.swing[i] = 0; N.land.blocks[i] = this.stage !== 'over'; this.lamps[i]!.hull = this.lamps[i]!.hullMax; } }
  }
  /** Out on the line, and every so often in at Evermore for as long as it takes to shut the doors. */
  private timetable(dt: number) {
    const N = this.n, L = N.line, E = L.end - 12, go = L.ahead(N.head, E); N.land.open = 1; for (const i of N.land.blocks.keys()) N.land.blocks[i] = false; if (this.drive.on) return; if (this.halt > 0) { this.halt -= dt; N.speed = N.want = 0; N.brake = 0; if (this.halt < 2.4 && this.halt + dt >= 2.4) { this.sound.whistle(1.4, this.near(0.7)); } if (this.halt <= 0) { N.want = PACE.over; N.pull = 20; N.head = L.wrap(E + 2); } return; }
    const stop = (N.speed * N.speed) / (2 * 34); if (go < stop + 30 && N.speed > 0) { N.pull = 0; N.speed = Math.max(go < 3 ? 0 : 6, Math.min(N.speed, Math.sqrt(2 * 34 * Math.max(0, go - 1)))); N.want = N.speed; N.brake = go > 200 ? 0.35 : 0; if (go < 4 || go > L.L - 50) { N.speed = N.want = 0; N.head = E; this.halt = 26; this.sound.bell(2); } } else { N.brake = 0; N.want = PACE.over; N.pull = 20; }
  }
  /** The nearest place further on where the line is out in the open for a good way both ways. */
  private stand(from: number) { const L = this.n.line; let best = from, room = -1e9; for (let d = 0; d < 34e3; d += 700) { const s = L.wrap(from + d); let g = Math.min(2200, Math.abs(L.away(L.crossing, s)) - 800); for (const t of L.tunnels) g = Math.min(g, Math.abs(L.away(t.s, s)) - t.len / 2 - t.out - 2600); for (const p of L.points) g = Math.min(g, Math.abs(L.away(p.s, s)) - 1200); if (g > room) { room = g; best = s; } if (g >= 2200) break; } return best; }
  private near(k: number) { const e = this.n.ears(this.c.here); return k * Math.max(0.12, e.engine, e.cars * 0.5); }

  // ------------------------------------------------------------ the greatest emergency stop there has ever been

  /** Somebody in the cab has asked it nicely. */
  stopNow() { this.queue.length = 0; this.voice = 0; this.back = false; this.glide = -1; this.enter('stop'); const N = this.n, E = N.line.end; N.couple(false); N.head = N.line.wrap(E - 12 - FILM.D); N.speed = N.want = (2 * FILM.D) / FILM.T; N.pull = 0; this.film = 0; this.sound.shriek(8); this.sound.whistle(3, 1); this.was.beat = 0; }
  /** They have got off again, without seeing to it. */
  leftTrain() { this.back = true; }
  wantDrive() { this.back = false; this.glide = -1; this.startDrive(); }
  get over() { return this.c.has('over'); }
  private roll(dt: number) {
    const N = this.n, c = this.c, E = N.line.end - 12, was = this.film; let t = (this.film += dt); if (was > 1 && c.input.pressed('Space', 'Mouse0', 'Enter', 'KeyL')) { t = this.film = Math.max(t, t < FILM.T ? FILM.T - 0.6 : FILM.len); } const k = Math.max(0, 1 - t / FILM.T), v = (2 * FILM.D * k) / FILM.T; N.head = N.line.wrap(E - FILM.D * k * k); N.speed = N.want = 0; N.brake = smoothstep(0, 0.4, t) * smoothstep(FILM.T, FILM.T - 1.4, t); N.vel.copy(N.dir(N.head, a)).multiplyScalar(v); this.film = t; N.rails.front = clamp(N.line.away(N.head, E + 20), 30, 6200); this.v = v; N.seem = v; c.shake(0.05 * N.brake);
    const at = (x: number) => was < x && t >= x; if (at(8.6)) this.sound.shriek(8); if (at(13.2)) this.sound.whistle(2.2, 0.9); if (at(FILM.T)) { this.sound.clank(330, 0.5); this.sound.hiss(3, 0.5); c.shake(0.3); for (let i = 0; i < 40; i++) { N.beside(30 + 400 * Math.random(), (Math.random() < 0.5 ? -1 : 1) * 42, 16, a); N.steam.add(Puff.steam, a, b.randomDirection().multiplyScalar(24), 14, 110, 4, 1); } } if (at(19.6)) this.sound.bell(1); for (let i = 0; i < 12; i++) if (at(20.3 + i * 0.24)) this.sound.s.tone(392, 391, 1.6, 0.12, { wet: 0.9 }); N.land.minutes = t < 20.3 ? 59 : 60;
    if (t >= FILM.len) { this.film = -1; N.rails.front = 6200; N.vel.set(0, 0, 0); this.v = 0; N.seem = null; this.arrive(); }
  }
  /** What the sound is told in the film, when the train is being put where it is rather than driven. */ private v = 0;
  private arrive() {
    const c = this.c, N = this.n; this.enter('rest'); N.head = N.line.wrap(N.line.end - 12); N.speed = N.want = 0; N.beside(820, -165, 150, a); N.spot(N.line.end, 0, 190, b); c.put(a.clone(), b.clone(), 0); this.slip.reset(); c.finish(); this.sound.tune(); c.pay(6000, 'For stopping the Night Express'); this.after(5, () => this.say('tarr', PLATFORM.tarr)); this.after(11, () => { this.offer = true; }); this.after(75, () => this.depart()); c.point(null);
  }
  private depart() { if (this.stage !== 'rest') return; const N = this.n; this.sound.whistle(2, this.near(1)); this.after(2, () => { if (this.stage === 'rest') { this.enter('over'); N.speed = 1; N.head = N.line.wrap(N.line.end - 8); N.land.open = 0; this.c.say('The Night Express is leaving', 'It will stop here every time round from now on'); } }); }

  // ------------------------------------------------------------ afterwards

  private startDrive() { this.drive.start(this.c); this.halt = 0; this.queue.length = 0; this.enter('over'); }
  act() {
    if (!this.n.ready || this.film >= 0 || this.intro >= 0 || this.glide >= 0) return null; const s = this.stage, w = this.slip.w, slow = this.slip.rel.length() < 190; if (this.drive.on) return { label: 'Leave the cab', do: () => this.drive.stop(this.c) };
    if (s === 'rest' && this.offer && w.far < 500 && w.back > -400 && w.back < 1700) return { label: 'Talk to the stationmaster', do: () => this.platform() };
    if (s !== 'dock' && s !== 'over' && s !== 'rest') return null; if (this.slip.k > 0.9 && slow && w.back > TAIL - 30 && w.back < TAIL + 460 && Math.abs(w.x) < 150 && w.y > -90 && w.y < 190) return { label: s === 'dock' ? 'Tie up behind' : 'Go aboard', do: () => this.tie() };
    if (s === 'over' && this.slip.k > 0.9 && slow && w.back > 130 && w.back < 420 && Math.abs(w.x) < 190 && w.y > -20 && w.y < 220) return { label: 'Take the controls', do: () => this.startDrive() }; return null;
  }
  private tie() { this.glide = 0; this.sound.clank(300, 0.4); this.c.audio.confirm(); }
  private platform() { const c = this.c, M = WHO.master, say = (line: string, options: { label: string; pick(): void }[]) => c.talk.open({ name: M.name, title: M.title, css: M.css, line, options }); this.offer = false; const end = { label: 'Thank you', pick: () => { c.talk.close(); this.after(6, () => this.depart()); } }; say(PLATFORM.master, [{ label: 'Put me down for a seat', pick: () => say(PLATFORM.yes, [end]) }, { label: 'I came by ship', pick: () => say(PLATFORM.later, [end]) }]); }
  prompts(): [string, string][] { if (this.drive.on) return this.drive.prompts(); if (this.film > 1 || this.intro > 0.5) return [['Space', 'Skip']]; return []; }
  goal() {
    const N = this.n, w = this.slip.w, k = this.slip.k; if (this.film >= 0 || this.intro >= 0) return null; if (this.drive.on) return this.drive.goal(); switch (this.stage) {
      case 'chase': return { title: 'Catch the Night Express', step: w.far > 12e3 ? 'It is the marked light. Fly to it and hold Shift' : 'Get alongside it' };
      case 'freight': return this.cuts > 2 ? { title: 'The fire is off the train', step: 'Keep up with it' } : { title: `Cut the burning wagons loose, ${this.cuts} of 3`, step: 'Get close in behind the last carriage and shoot the marked coupling' };
      case 'gang': return { title: this.wave < 0 ? 'Somebody is coming' : this.bigDue || this.gang?.list.some((o) => o.big && o.foe.hull > 0) ? 'Stop Mother Midnight' : 'Drive off the Small Hours', step: k > 0.2 ? 'Stay with the train. With no throttle you keep level with it' : 'Get back to the train' };
      case 'points': { if (this.aim < 0) return { title: `Set the points, ${Math.min(3, this.right)} of 3`, step: this.right > 2 ? 'The line is clear' : 'Get in front of the engine' }; const km = Math.max(0, N.line.away(N.head, N.line.points[this.aim]!.s)) / 1000; return this.swing[this.aim] ? { title: `Set the points, ${this.right} of 3`, step: 'They are over. Watch it go round' } : { title: `Set the points, ${this.right} of 3`, step: `Fly ahead along the rails and shoot the red lamp. The train is ${km.toFixed(0)} km from the wreck` }; }
      case 'dock': return { title: 'Get aboard', step: w.back > TAIL - 30 && w.back < TAIL + 460 ? (this.slip.rel.length() < 190 ? 'Come in close behind the red lamps and press L' : 'Let the throttle off') : 'Go to the veranda on the last carriage. S with no throttle drops back' };
      case 'rest': return { title: 'Evermore', step: this.offer ? 'The stationmaster wants a word' : 'It is midnight, and the train is in' };
      default: return null;
    }
  }
  sights() {
    const N = this.n, out = this.marks; out.length = 0; if (!N.ready || this.film >= 0 || this.intro >= 0) return out; const w = this.slip.w, put = (key: string, p: V3, label: string, sub: string | undefined, edge = true, css = '#ffb347') => out.push({ key: `wild:${key}`, pos: p, label, sub, css, edge }); if (this.drive.on) { put('ex-last', a2.copy(N.land.clockAt).add(N.at), 'Evermore', undefined, false); return out; }
    if (this.stage === 'chase' || (this.slip.k <= 0.05 && this.stage !== 'over')) put('ex-train', N.beside(N.long / 2, 0, 60, a1), 'The Night Express', `${Math.round(N.speed)} m/s`); else if (this.stage === 'freight' && this.cuts < 3) { if (this.c.combat.foe !== this.pins[this.cuts]) put('ex-pin', this.pins[this.cuts]!.pos, 'Coupling', w.far > 260 || Math.abs(w.back - TRAIN[CUTS[this.cuts]!]!.back) > 700 ? 'Shoot it' : undefined); } else if (this.stage === 'points' && this.aim >= 0) { if (!this.swing[this.aim]) put('ex-lamp', this.lamps[this.aim]!.pos, 'Signal lamp', 'Shoot it', true, '#ff5a3c'); put('ex-wreck', N.spot(N.line.points[this.aim]!.s, 0, 60, a1), 'Wreck on the line', undefined, false, '#c8a080'); } else if (this.stage === 'dock') put('ex-van', N.beside(TAIL + 24, 0, 40, a1), 'Last carriage', 'Tie up here');
    else if (this.stage === 'over') { const v = N.beside(TAIL + 24, 0, 40, a1); if (w.far < 9e3) { put('ex-van', v, 'Last carriage', 'Go aboard', false); put('ex-cab', N.beside(244, 0, 84, a2), 'Cab', 'Take the controls', false); } else put('ex-train', N.beside(N.long / 2, 0, 60, a1), 'The Night Express', this.halt > 0 ? 'Standing at Evermore' : 'Running to time'); }
    return out;
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = [];
  held() { return this.intro >= 0 ? 'In a moment. Press Space to skip' : this.film >= 0 ? 'Not while it is stopping' : this.drive.on ? 'Leave the cab first. Press L' : null; }

  // ------------------------------------------------------------ every frame

  away(dt: number) { if (!this.n.ready) return; this.ran = false; this.now += dt; if (this.stage !== 'over') this.n.want = PACE.aboard; if (this.stage === 'rest') { this.n.want = 0; } this.step(dt); this.ran = false; this.nowIn = true; this.glide = -1; if (this.stage === 'dock') this.back = true; else if (this.stage === 'over' || this.stage === 'rest') this.back = true; }
  update(dt: number, c: WildCtx) {
    const N = this.n; N.grow(7); if (!N.ready) return; this.now += dt; this.t += dt; if (this.nowIn) { this.nowIn = false; if (this.film >= 0) { this.film = 0; this.n.rails.front = 6200; } if (this.back && this.film < 0 && !this.drive.on) { this.back = false; N.beside(TAIL + 150, 0, 60, a); N.beside(TAIL - 200, 0, 50, b); c.put(a.clone(), b.clone(), 0, true); c.flight.vel.copy(N.vel); this.slip.reset(); } }
    this.step(dt); this.ran = false; for (let i = 0; i < this.queue.length; i++) if (this.queue[i]!.at <= this.now) { this.queue.splice(i--, 1)[0]!.run(); }
    if (!(c.flight.mode === 'fly' && c.flying)) this.slip.measure(c.here); const w = this.slip.w, k = this.slip.k;
    if (this.glide > 2.1) { this.glide = -1; if (this.stage === 'dock' || this.stage === 'over' || this.stage === 'rest') { this.queue.length = 0; this.voice = 0; c.into((s) => new Aboard(s, this, c)); } }
    switch (this.stage) {
      case 'chase': if (this.intro < 0 && c.flying && c.far < 76e3 && !c.has('seen')) { this.home = this.stand(N.line.wrap(N.head + 2500)); this.intro = 0; } if (this.intro >= 0) break; if (c.flying && c.far < 76e3) if (!c.has('hailed')) this.once('hail', () => { c.done('hailed'); this.tell('guard', LINES.hail, 1.5, true); }); if (k > 0.45 && c.flying) this.catchUp(); break;
      case 'freight': this.help(dt, w.y > 0 && w.far < 900 && Math.abs(w.back - TRAIN[CUTS[Math.min(2, this.cuts)]!]!.back) < 900, 9, 'Shoot the coupling in the marker', 'It is between the wagons, low down. Get closer if the shots fall short'); break;
      case 'gang': this.fight(dt); break; case 'points': this.switchyard(); break;
      case 'dock': this.once('fast', () => this.after(24, () => this.stage === 'dock' && this.say('guard', LINES.faster[1]!))); break;
      case 'rest': if (this.offer && !this.met) { this.met = true; c.say('The stationmaster is on the platform', 'Press L to talk'); } break;
      case 'over': this.afterwards(dt); break; default: break;
    }
    // Going by something heavy at a kilometre a second can be felt.
    const S = this.slip, tun = !!S.ahead && S.ahead.what === 'tunnel' && S.ahead.t <= 0; if (tun !== this.was.tunnel) { this.was.tunnel = tun; this.sound.s.air(tun ? 300 : 900, tun ? 90 : 300, 0.7, 0.5, { wet: 0.8 }); c.shake(0.35); } if (S.ahead && S.ahead.t > 0 && S.ahead.t < 4.5 && c.flying) { if (S.ahead.what === 'tunnel' && Math.hypot(w.x, w.y) > 130) this.hint('tunnel', 'Tunnel ahead', 'The slipstream will take you in with the train'); } this.toots(k);
    this.wash *= Math.exp(-dt); const e = N.ears(c.cam), v = this.film >= 0 ? this.v : N.speed; this.sound.update(dt, e.engine, Math.max(e.cars, tun ? 0.7 : 0), v, v - S.rel.dot(N.vel) / Math.max(1, v), N.brake * 0.6); N.lamp = 1; if (this.stage === 'points' && this.aim >= 0 && !this.swing[this.aim]) { const q = N.land.heads[this.aim]!.p, on = Math.sin(c.time * 7) > -0.3 ? 1 : 0.25; N.land.extra.length = 0; N.land.extra.push({ x: q.x, y: q.y, z: q.z, s: 190, c: [16 * on, 1.2 * on, 0.5 * on], b: 0 }); } else { N.land.extra.length = 0; if (this.aim >= 0) { const q = N.land.heads[this.aim]!.p; N.land.extra.push({ x: q.x, y: q.y, z: q.z, s: 150, c: [1, 9, 3.5], b: 0 }); } }
    N.draw(dt, c.cam, c.time);
  }
  /** It whistles for tunnels, and for the crossing, as it always has. */
  private toots(k: number) { const N = this.n, L = N.line; if (this.now < this.tooted || this.drive.on || this.stage === 'rest' || this.film >= 0 || N.speed < 30) return; for (const s of [L.crossing - 900, ...L.tunnels.map((t) => t.s - t.len / 2 - 900)]) { const g = L.away(N.head, s); if (g < 0 && g > -1200) { this.tooted = this.now + 9; if (k > 0) this.sound.whistle(1.3, this.near(0.9)); } } }
  private hint(key: string, t: string, s: string) { this.once(`hint-${key}`, () => this.c.say(t, s)); }
  private help(dt: number, when: boolean, secs: number, t: string, s: string) { this.hintT = when ? this.hintT + dt : Math.max(0, this.hintT - dt); if (this.hintT > secs) { this.hintT = -25; this.c.say(t, s); } }
  /** Tail to front under the wheels, for anybody who would like to know how quick they are. */
  private afterwards(dt: number) {
    const c = this.c, w = this.slip.w, N = this.n; if (this.drive.on || !c.flying) { this.dash = null; return; } const under = w.y < 4 && w.y > -110 && Math.abs(w.x) < 46; if ((this.annT -= dt) < 0 && w.far < 1800 && w.back > 0 && w.back < N.long) { this.annT = 70 + 50 * Math.random(); this.say('guard', ANNOUNCE[Math.floor(Math.random() * ANNOUNCE.length)]!); }
    if (!this.dash) { if (under && w.back > TAIL && w.back < TAIL + 500) { this.dash = { t: 0, from: w.back }; c.say('Under the whole train', 'Stay between the rails, all the way to the engine'); this.sound.toot(); } return; }
    this.dash.t += dt; if (!under || this.dash.t > 60) { this.dash = null; c.say('Out from under it', 'Start again behind the last carriage'); return; } if (w.back < 20) { const t = this.dash.t, best = c.best('under'); this.dash = null; if (best === null || t < best) c.setBest('under', t); c.announce(`Under the train in ${t.toFixed(1)} s`, best === null || t < best ? 'That is the best yet' : `Your best is ${best.toFixed(1)} s`, 5); this.sound.whistle(1.5, 1); c.audio.discover(); }
  }
  dispose() { this.gang?.dispose(); this.sound.dispose(); this.n.dispose(); }
}
const a1 = V(), a2 = V();
const make: WonderMaker = (c) => new Express(c);
export default make;
