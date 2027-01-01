import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Body } from '../../../render/wilds/eater-body';
import { Fire, Halo, Lines, Lumps, Motes } from '../../../render/wilds/eater-river';
import { APART, BEADS, BEAD_R, CLASP, FOLDS, FRAMES, HEART, HEART_R, Net, RODS, River, SUN, bead, fold, foldOut, girth, reaches } from '../../../render/wilds/eater-shape';
import { Spark, Sparks } from '../../../render/wilds/whales-road';
import type { WildId } from '../../../universe/wilds';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { Wonder, WonderMaker, WildCtx } from '../kit';
import { Site, Visit } from './guests';
import { parties } from './parties';
import { Count } from './sound';
import { CSS, EAR, ENDS, FRIEND, FRIENDS, HEART_SAYS, LATER, LINES, WHO, said } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), e = V(), g = V(), O = V(), qa = new THREE.Quaternion(), m4 = new THREE.Matrix4(), TAU = Math.PI * 2;
export type Stage = 'dark' | 'river' | 'bud' | 'inside' | 'heart' | 'out' | 'after';
/** How hard things are to break, and how fast the fire runs, metres a second. */
const KNOT = 150, STITCH = 150, CLASP_HULL = 520, EACH = 480, BLOW = 190, FLOW = 4600, VIEW = V(-30, -20, 168), MOUTH = V(0, 126, 0);
interface Film { kind: 'open' | 'guest' | 'out' | 'first'; t: number; secs: number; i: number; from: V3; to: V3; id?: WildId }
type Mob = Foe & { kindOf: 'knot' | 'stitch' | 'clasp' | 'fetch'; i: number; hot: number };

class Eater implements Wonder {
  ready = false; stage: Stage = 'dark'; readonly quat = new THREE.Quaternion(); readonly body: Body; readonly river = new River(); readonly net = new Net(); readonly open = new Array<number>(FOLDS).fill(0); readonly want = new Array<number>(FOLDS).fill(0);
  private inv = new THREE.Quaternion(); private fire: Fire; private halo: Halo; private motes: Motes; private lines: Lines; private lumps: Lumps; private sparks: Sparks; private snd: Count; private reach; private t = 0; private layT = 0; private mobs: Mob[] = []; private r = new Rng(65);
  /** Which hand, which clasp, and how long this part of it has been going on. */ hand = 0; clasp = 0; since = 0; private grip = [1, 1, 1]; private come = false;
  /** Those the player has helped and has not called yet, next one first. */ queue: WildId[] = []; readonly all: WildId[]; private share: number[]; called = 0; private site: Site | null = null; visits: Visit[] = []; private clock = 0;
  film: Film | null = null; private hurry = false; private number = 411_207_316 + Math.floor(Math.random() * 9999); private next = 6; private radio: { who: string; line: string; at: number }[] = []; private quiet = 0; private told = new Set<string>();
  private lamp = V(0, 90, 60); private beam = V(); private beamOn = 0; seen = 0; private cool = 0; private blip = 0; private down = 0; private loc = V(); private inR = { s: 0, d: 1e9, r: 1 }; private tan = V(0, 0, 1); private flow = 0; private gust = 0; private strays: { s: number; x: number; y: number; r: number; star: boolean; hit: number }[] = []; private q = new THREE.Quaternion();
  private heartAt = V(); private sayT = 12; private lateI = 0; private run = -1; private fight = 0; private kick = 0; private stars = 0; private fetchT = 9; private asked = 0; private rush = 0; private firstSeen = 0; private late = false; friendGlow: number[]; gone = false;
  constructor(private c: WildCtx) {
    // Its back to the sun, and its face to whoever comes: the sun looks past its shoulder.
    const S = a.copy(c.at).negate().normalize(), U = b.set(0, 1, 0).addScaledVector(S, -S.y).normalize(), Y = d.copy(U).multiplyScalar(0.954).addScaledVector(S, 0.3).normalize(), Z = e.copy(S).negate().addScaledVector(Y, S.dot(Y)).normalize(), X = g.crossVectors(Y, Z); this.quat.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); this.inv.copy(this.quat).invert();
    this.body = new Body(c.world, c.at, this.quat); this.fire = new Fire(c.world, this.body, this.river); this.halo = new Halo(this.body); this.motes = new Motes(c.world, { least: 260, low: 500, medium: 900, high: 1300 }[c.world.tier]); this.lines = new Lines(c.world, 200); this.lumps = new Lumps(c.world, 24, [0.16, 0.07, 0.06], 0); this.sparks = new Sparks(c.world, 420); this.snd = new Count(c.audio); this.reach = reaches(this.river); this.net.lay(this.open, 0); this.out(HEART, this.heartAt);
    this.all = FRIENDS.filter((f) => c.knows(f.id, 'over')).map((f) => f.id); this.queue = [...this.all]; this.share = parties(this.all.length, FOLDS); this.friendGlow = this.all.map(() => 0);
    for (let i = 0; i < 26; i++) this.strays.push({ s: this.reach.in + 20 + i * 15, x: this.r.range(-0.62, 0.62), y: this.r.range(-0.62, 0.62), r: this.r.range(0.18, 0.42), star: i % 3 !== 2, hit: 0 });
    if (c.has('over')) this.become('after'); else if (c.hasHere('hands')) { this.fire.u.uFront.value = 1e5; this.grip = [0, 0, 0]; this.fire.u.uEnd.value = 1e5; this.become('bud'); } else this.become('dark');
    this.ready = true;
  }
  /** Its own axes, kilometres, to the system's, metres, and back. */
  private out(p: V3, o: V3) { return o.copy(p).multiplyScalar(1000).applyQuaternion(this.quat).add(this.c.at); }
  private in(p: V3, o: V3) { return o.copy(p).sub(this.c.at).applyQuaternion(this.inv).multiplyScalar(0.001); }
  private way(p: V3, o: V3) { return o.copy(p).applyQuaternion(this.quat); }
  private tell(who: string, line: string, wait = 0.2) { this.radio.push({ who, line, at: this.t + wait }); }
  private once(k: string, who: string, line: string, wait?: number) { if (this.told.has(k)) return; this.told.add(k); this.tell(who, line, wait); }

  become(s: Stage) {
    this.stage = s; this.since = 0; this.mobs.length = 0; const c = this.c;
    if (s === 'dark') this.fire.u.uFront.value = this.reach.in - 560;
    if (s === 'river') this.knots();
    if (s === 'bud') { this.stitches(); this.seen = 0; }
    if (s === 'inside') { this.want.fill(1); this.fetchT = 9; }
    if (s === 'after') { this.late = true; this.open.fill(0.92); this.want.fill(0.92); this.body.u.uHeart.value = 1; this.body.u.uOut.value = 99; this.fire.u.uFront.value = 1e5; this.fire.u.uK.value = 0.28; this.grip = [0, 0, 0]; this.net.lay(this.open, 0); c.world.night = 1; this.queue = [...this.all]; this.called = 0; this.friendGlow.fill(1); }
  }
  private mob(kindOf: Mob['kindOf'], i: number, name: string, hull: number, radius: number): Mob { const m: Mob = { id: `wild:eater-${kindOf}${i}`, name, kind: WHO, pos: V(), vel: V(), radius, side: 100, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true, kindOf, i, hot: 0 } as Mob; this.mobs.push(m); return m; }
  private knots() { this.mobs.length = 0; for (let i = 0; i < 4; i++) this.mob('knot', i, 'Knot of fire', KNOT, 330); this.place(); }
  private stitches() { this.mobs = this.mobs.filter((m) => m.kindOf === 'fetch'); const n = this.share[this.clasp] ?? 0; for (let i = 0; i < 3; i++) this.mob('stitch', i, 'Stitch', STITCH, 260); this.mob('clasp', 9, 'Clasp', CLASP_HULL + EACH * Math.max(0, n - 1), 480); this.place(); this.site?.dispose(); this.site = null; }
  /** Where the things to shoot are just now. */
  private place() {
    if (this.stage === 'river' && this.hand < 3) { const R = this.river.on(this.reach.hands[this.hand]!, a, b); this.across(b, d, e); for (const m of this.mobs) if (m.kindOf === 'knot') { const w = m.i * 1.571 + 0.6 + 0.12 * Math.sin(this.t * 0.6 + m.i * 2); g.copy(a).addScaledVector(d, Math.cos(w) * (R + 0.1)).addScaledVector(e, Math.sin(w) * (R + 0.1)); this.out(g, m.pos); } }
    if (this.stage === 'bud') { const i = this.clasp, o = this.open[i]!; for (const m of this.mobs) { if (m.kindOf === 'clasp') fold(i, CLASP.u, CLASP.v, o, this.t, a).addScaledVector(foldOut(i, CLASP.u, CLASP.v, o, this.t, b), 0.35); else if (m.kindOf === 'stitch') fold(i, CLASP.u + [0.016, -0.005, -0.019][m.i]!, CLASP.v + [0.07, -0.085, 0.06][m.i]!, o, this.t, a).addScaledVector(foldOut(i, CLASP.u, CLASP.v, o, this.t, b), 0.25); else continue; this.out(a, m.pos); } }
  }
  private across(t: V3, x: V3, y: V3) { x.set(0, 1, 0).addScaledVector(t, -t.y); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); y.crossVectors(t, x); }
  /** Which way is out from the clasp they are at, up it, and where it is. */
  private ground(i: number, at: V3, out: V3, up: V3) { fold(i, CLASP.u, CLASP.v, this.open[i]!, this.t, at); foldOut(i, CLASP.u, CLASP.v, this.open[i]!, this.t, out); fold(i, CLASP.u + 0.03, CLASP.v, this.open[i]!, this.t, up).sub(at).normalize(); }
  private stand(i: number, dark = true) { const at = V(), n = V(), u = V(); this.ground(i, at, n, u); this.out(at, a); this.way(n, n); this.way(u, u); this.c.put(b.copy(a).addScaledVector(n, 3300).addScaledVector(u, -500), a, 60, dark); }

  update(dt: number, c: WildCtx) {
    this.c = c; dt = Math.min(dt, 0.1); this.t += dt; this.since += dt; const u = this.body.u, k = (x: number) => damp(x, dt); this.in(c.here, this.loc); this.river.near(this.loc, this.inR);
    if (!this.come) { this.come = true; if (this.stage !== 'after' && c.far < 260e3 && c.far > 110e3) { c.put(this.out(VIEW, a), this.out(b.set(-4, 10, 0), d), 300, true); } }
    this.talkOn(dt); this.acting(dt); if (this.film) this.roll(dt);
    if ((this.layT -= dt) < 0) { let moved = false; for (let i = 0; i < FOLDS; i++) moved ||= Math.abs(this.want[i]! - this.open[i]!) > 0.004; this.layT = moved ? 0.35 : 3; this.net.lay(this.open, this.t); }
    for (let i = 0; i < FOLDS; i++) { const w = this.want[i]! + (this.stage === 'inside' ? -0.035 + 0.035 * Math.sin(this.t * 1.7 + i) : this.late ? 0.03 * Math.sin(this.t * 0.25 + i * 1.05) : 0), q = this.open[i]!; this.open[i] = q + clamp(w - q, -dt * 0.14, dt * 0.32) * (Math.abs(w - q) < 0.08 ? 0.5 : 1); u.uOpen.value[i] = this.open[i]!; }
    const F = this.fire.u, on = this.stage === 'out' || this.late; F.uFront.value = this.stage === 'dark' ? Math.min(this.river.long + 30, F.uFront.value + dt * (this.since > 4.5 ? 210 : 0)) : Math.max(F.uFront.value, this.river.long + 30); F.uFlow.value += dt * (on ? -9 : 4.2 + this.flow * 1.2); const inR = this.stage !== 'dark' && !this.film && this.inR.d < this.inR.r ? 1 : 0; F.uIn.value += (inR - F.uIn.value) * k(5); const glow = this.stage === 'dark' ? smoothstep(4.5, 9, this.since) : on ? 0.14 : this.stage === 'inside' ? 0.5 : 1; u.uFire.value += (glow - u.uFire.value) * k(1.6);
    const H = this.halo.u.uK, full = this.stage === 'dark' ? smoothstep(4, 8, this.since) * 1.3 : this.late ? 0 : this.stage === 'out' ? 1 - smoothstep(4, 11, this.film?.t ?? 20) : this.stage === 'river' ? 1 : 0.7; H.value += (full - H.value) * k(1.5); u.uCount.value.set((this.t * 0.16) % 1.3, this.stage === 'dark' ? 0.3 * smoothstep(2.6, 4, this.since) : this.late ? 0.5 : 0.28 + 0.5 * this.fight); this.fight *= Math.exp(-dt); this.kick *= Math.exp(-dt * 2); this.hunger(dt);
    if (this.stage === 'dark') this.dark(); else if (this.stage === 'river') this.riding(dt); else if (this.stage === 'bud') this.budding(dt); else if (this.stage === 'inside') this.going(); else if (this.stage === 'after') this.after(dt);
    this.place(); for (const m of this.mobs) m.hot *= Math.exp(-dt * 7); this.fetchers(dt); this.draw(dt); this.body.update(this.t);
  }
  /** The night goes out as it eats, and comes back when it stops. */
  private hunger(dt: number) { const w = this.c.world, x = this.stage === 'dark' ? lerp(1, 0.5, smoothstep(0, 9, this.since)) : this.stage === 'river' ? 0.42 - 0.07 * this.hand : this.stage === 'bud' ? 0.24 - 0.025 * this.clasp : this.stage === 'inside' || this.stage === 'heart' ? 0.08 : this.stage === 'out' ? clamp(Math.floor((this.film?.t ?? 20) * 1.6 - 5) / 16, 0.08, 1) : 1, near = smoothstep(420e3, 260e3, this.c.far), y = lerp(1, x, near); w.night += (y - w.night) * damp(this.stage === 'out' ? 9 : 1.2, dt); }
  private talkOn(dt: number) {
    const c = this.c; this.quiet -= dt; if (this.quiet < 0 && this.radio.length && !c.talk.isOpen) { this.radio = this.radio.filter((r) => this.t - r.at < 14 || this.stage === 'out'); const i = this.radio.findIndex((r) => r.at <= this.t); if (i >= 0) { const r = this.radio.splice(i, 1)[0]!; this.quiet = clamp(1.6 + r.line.length * 0.045, 2.4, 6); c.shout(r.who, r.line); if (r.who === WHO) this.snd.say(Math.min(9, 2 + r.line.length / 9), this.late ? 1 : 0); } }
    if (this.late || this.stage === 'heart' || this.stage === 'out' || c.far > 260e3) return;
    if ((this.next -= dt) < 0) { this.next = this.stage === 'dark' ? 5 : 15 + Math.random() * 7; this.number++; this.fight = Math.max(this.fight, 0.4); if (!this.radio.length && this.quiet < 0) this.tell(WHO, said(this.number), 0); else this.snd.say(4, 0, 0.6); }
  }
  private lose() { this.snd.lost(); this.number = Math.floor(Math.random() * 3); this.next = 11; this.fight = 1.6; this.kick = 1; this.radio = this.radio.filter((r) => r.who !== WHO); this.tell(WHO, LINES.lost[(this.clasp + this.hand) % LINES.lost.length]!, 1); }
  private dark() {
    const t = this.since; if (this.c.far > 300e3) { this.since = Math.min(t, 0.5); return; } if (t > 1.5) this.once('e0', EAR, LINES.ear[1]!); if (t > 6) this.once('e2', EAR, LINES.ear[2]!); if (!this.firstSeen && t > 0.6) { this.firstSeen = 1; this.c.announce(WHO, 'It is eating the stars', 6); this.tell(WHO, said(this.number), 0); } if (t > 4.5 && this.firstSeen < 2) { this.firstSeen = 2; this.c.audio.rumble(4, 0.9, 'roar'); this.c.shake(0.3); }
    if (t > 9.5) this.become('river');
  }

  // ---- The river ----
  private riding(dt: number) {
    const c = this.c, R = this.reach, I = this.inR, inside = I.d < I.r; if (this.hand >= 3) { if (I.s > R.out - 6 || this.since > 24) { if (!this.film) { this.c.doneHere('hands'); this.film = { kind: 'first', t: 0, secs: 4.4, i: 0, from: V(), to: V() }; } } return; }
    if (inside) { this.once('hands', EAR, LINES.hands, 2); if ((this.rush -= dt) < 0) { this.rush = 0.5; this.snd.rush(clamp(this.flow, 0.2, 1)); } }
    for (const x of this.strays) { const ahead = x.s - I.s; if (ahead < -6 || x.hit > 0.5) { x.s = I.s + this.r.range(45, 130); x.hit = 0; x.x = this.r.range(-0.62, 0.62); x.y = this.r.range(-0.62, 0.62); } if (x.hit > 0 || !inside) continue; this.stray(x, a); const far = a.distanceTo(this.loc); if (far > (x.star ? 0.75 : x.r + 0.05)) continue; x.hit = 1;
      if (x.star) { this.stars++; this.gust = 2.6; this.snd.star(this.stars); c.combat.shield = Math.min(c.combat.shield + 18, Math.max(c.combat.shield, 100)); this.burst(this.out(a, b), 14, 1.2, 1.1, 0.7, 70, 700); this.once('stray', EAR, 'That was a star, that came loose. It gave us a push. I think that it was glad.'); } else { this.gust = -0.8; c.shake(0.7); c.hurt(7, this.out(a, b)); c.audio.rumble(0.6, 0.8, 'thud'); } }
  }
  private stray(x: { s: number; x: number; y: number }, o: V3) { const R = this.river.on(x.s, o, b); this.across(b, d, e); return o.addScaledVector(d, x.x * R).addScaledVector(e, x.y * R); }
  private burst(p: V3, n: number, r: number, gg: number, bl: number, size: number, fast: number, secs = 1.4) { for (let i = 0; i < n; i++) this.sparks.fly(i % 4 ? Spark.Glow : Spark.Streak, p, g.randomDirection().multiplyScalar(fast * (0.3 + Math.random())), secs * (0.5 + 0.8 * Math.random()), size, size * 0.15, r, gg, bl, undefined, 0.8); }

  // ---- Round the outside ----
  /** Who comes if the player calls now. */ get party(): WildId[] { if (this.stage === 'after') return this.queue.slice(0, 1); let n = 0; for (let i = 0; i <= this.clasp; i++) n += this.share[i] ?? 0; return this.queue.slice(0, Math.min(3 - this.visits.length, Math.max(0, n - this.called))); }
  private call() {
    const who = this.party, c = this.c; if (!who.length) return; if (!this.site) { const at = V(), n = V(), up = V(); this.ground(this.clasp % FOLDS, at, n, up); this.out(at, at); this.way(n, n); this.way(up, up); if (this.late) { up.set(0, 1, 0).applyQuaternion(c.flight.quat); n.set(0, 0, 1).applyQuaternion(c.flight.quat); at.copy(c.here).addScaledVector(n, -13e3).addScaledVector(up, 1200); } this.site = new Site(c, 1, true); this.site.at.copy(at); this.site.face(n, up); this.site.sun.copy(c.at).negate().normalize(); }
    who.forEach((id, i) => { const f = FRIEND[id]; this.visits.push(new Visit(id, this.site!, this.mobs.find((m) => m.kindOf === 'clasp') ?? null, i * 2.6)); this.queue.splice(this.queue.indexOf(id), 1); if (this.late) this.queue.push(id); else this.called++; this.radio = this.radio.filter((r) => r.who !== WHO); this.tell(f.who, f.come, i * 2.6); }); c.audio.discover?.();
    if (!this.late) this.film = { kind: 'guest', t: 0, secs: 3.4, i: this.clasp, from: V(), to: V(), id: who[0]! };
  }
  private acting(dt: number) {
    const S = this.site; if (!S) return; S.begin(dt); for (let i = this.visits.length; i--;) { const v = this.visits[i]!, n = v.step(dt); for (let j = 0; j < n; j++) this.blow(v.id, v.left === 0 && j === n - 1); if (v.over) { this.visits.splice(i, 1); } } S.flush(); this.clock = this.visits.length ? 0 : this.clock + dt; if (this.clock > 2.5) { S.dispose(); this.site = null; this.clock = 0; }
  }
  /** One of the friends has landed one. */
  private blow(id: WildId, last: boolean) {
    const f = FRIEND[id]; this.kick = 1; this.fight = 1; this.c.shake(0.3); if (last) this.tell(f.who, f.hit, 0.6); if (this.stage !== 'bud') return; const s = this.mobs.find((m) => m.kindOf === 'stitch' && m.hull > 0); if (s) { this.broke(s); return; } const k = this.mobs.find((m) => m.kindOf === 'clasp'); if (k && k.hull > 0) { k.hull = Math.max(0, k.hull - BLOW); k.hot = 1; if (k.hull <= 0) this.broke(k); }
  }
  private broke(m: Mob) {
    m.hull = 0; m.hot = 0; this.burst(m.pos, m.kindOf === 'clasp' ? 70 : 30, 1.5, 0.5, 0.35, m.kindOf === 'clasp' ? 260 : 130, m.kindOf === 'clasp' ? 1500 : 800, 2); this.sparks.fly(Spark.Ring, m.pos, O, 1.1, 100, m.kindOf === 'clasp' ? 4200 : 1500, 1.4, 0.5, 0.4, b.copy(this.c.here).sub(m.pos).normalize()); this.c.audio.boom(Math.min(900, this.c.here.distanceTo(m.pos)), 0.8); this.snd.knot(); this.snd.click(m.i);
    if (m.kindOf === 'knot' && this.mobs.every((x) => x.kindOf !== 'knot' || x.hull <= 0)) { this.c.shake(0.8); this.lose(); this.tell(EAR, LINES.slip[this.hand]!, 2.4); this.hand++; this.since = 0; this.gust = 2; if (this.hand < 3) this.knots(); else this.mobs.length = 0; }
    if (m.kindOf === 'clasp' && !this.film) this.unfold();
  }
  private unfold() { this.want[this.clasp] = 1; this.lose(); this.c.shake(1); this.seen = 0; this.film = { kind: 'open', t: 0, secs: 5, i: this.clasp, from: V(), to: V() }; this.tell(EAR, LINES.open[this.clasp]!, 2.6); }
  private budding(dt: number) {
    const c = this.c, K = this.mobs.find((m) => m.kindOf === 'clasp'); if (K && K.hull <= 0 && !this.film) { this.unfold(); return; } if (this.film) return;
    if (c.flying) { if (c.input.pressed('KeyF')) { c.input.eat('KeyF'); this.call(); } if (c.input.pressed('KeyX') && this.queue.length > 1) { c.input.eat('KeyX'); this.queue.push(this.queue.shift()!); this.snd.click(this.queue.length); } }
    if (this.since > 30 && !this.party.length && !this.visits.length) this.once('alone', EAR, LINES.alone);
    // The light it counts by. It goes after whoever is about, and is slow on the turn.
    this.cool -= dt; const rest = (this.since % 15) > 9.5 || this.since < 5 || c.far > 110e3, on = rest || this.cool > 0 ? 0 : 1; this.beamOn += (on - this.beamOn) * damp(2, dt); const v = this.visits.find((q) => q.here); b.copy(v && this.site ? this.site.p(0, 0, 3200, a) : c.here); d.copy(b).sub(this.beam); const l = d.length(); if (l > 9000 || !on) this.beam.copy(b).addScaledVector(a.set(0.5, -0.8, 0.3), 1900); else if (l > 1) this.beam.addScaledVector(d, Math.min(1, (dt * (150 + l * 0.22)) / l)); this.in(this.beam, a); this.ground(this.clasp, b, d, e); g.copy(b).addScaledVector(d, 15).addScaledVector(e, 12 + 2 * Math.sin(this.t * 0.4)); this.lamp.lerp(g, damp(1.1, dt));
    const hit = on && !v && this.beamOn > 0.7 && c.here.distanceTo(this.beam) < 520 && c.flying; this.seen = clamp(this.seen + dt * (hit ? 0.36 : -0.3), 0, 1); if (hit && (this.blip -= dt) < 0) { this.blip = 0.22; this.snd.look(this.seen); this.once('seen', EAR, LINES.seen[0]!); } if (this.seen >= 1) { this.seen = 0; this.cool = 9; c.hurt(16, this.out(this.lamp, a)); c.shake(0.8); this.stand(this.clasp); this.tell(WHO, this.told.has('pick') ? 'Put you down. Where was I?' : LINES.noticed, 0.3); if (!this.told.has('pick')) { this.told.add('pick'); this.tell(EAR, LINES.seen[1]!, 5); } this.next = 12; }
  }
  /** Small things with lights, that it sends to pick up what has been dropped. */
  private fetchers(dt: number) {
    const c = this.c, most = this.stage === 'bud' && this.clasp > 0 ? Math.min(4, 1 + this.clasp) : 0; if (this.film) return; const live = this.mobs.filter((m) => m.kindOf === 'fetch').length; if (live < most && c.flying && (this.fetchT -= dt) < 0) { this.fetchT = 11; const m = this.mob('fetch', this.down++, 'Fetcher', 45, 130); this.ground(this.clasp, a, b, d); this.out(a.addScaledVector(d, -7).addScaledVector(b, 1.5), m.pos); }
    for (let i = this.mobs.length; i--;) { const m = this.mobs[i]!; if (m.kindOf !== 'fetch') continue; if (m.hull <= 0) { this.burst(m.pos, 20, 0.5, 0.9, 1.5, 90, 600); c.audio.boom(300, 0.4); this.mobs.splice(i, 1); continue; } a.copy(c.here).sub(m.pos); const l = a.length(); if (l > 30e3 || !most) { this.mobs.splice(i, 1); continue; } m.vel.lerp(a.multiplyScalar((330 + 40 * Math.sin(this.t + m.i)) / Math.max(1, l)).add(b.set(Math.sin(this.t * 1.3 + m.i), Math.cos(this.t * 1.1 + m.i * 2), Math.sin(this.t * 0.9 + m.i * 3)).multiplyScalar(130)), damp(1.4, dt)); m.pos.addScaledVector(m.vel, dt); if (l < 190 && c.flying) { m.hull = 0; c.hurt(9, m.pos); c.shake(0.4); } }
  }

  // ---- Inside ----
  private going() { const c = this.c, l = this.loc; if (!this.film && l.distanceTo(HEART) < 16) { this.once('heart', EAR, LINES.heart); } if (this.since > 1) this.once('held', this.all.length ? FRIEND[this.all[0]!].who : EAR, LINES.held, 1); if (c.far > 200e3) return; }
  act() { const c = this.c; if (this.film || !c.flying) return null; if (this.stage === 'inside' && this.loc.distanceTo(HEART) < 12) return { label: 'Listen to it', do: () => this.listen(HEART_SAYS.first) }; if (this.late && this.loc.distanceTo(HEART) < 9) return { label: 'Say hello', do: () => { this.tell(WHO, LATER[this.lateI++ % LATER.length]!, 0); } }; return null; }
  private listen(line: string) {
    const c = this.c, S = HEART_SAYS, box = (line: string, options: { label: string; pick(): void }[], who = WHO, css = CSS) => c.talk.open({ name: who, title: who === WHO ? 'The heart of it' : '', css, radio: true, line, options }); this.snd.say(5, 0, 0.7);
    const asks = S.ask.map((q) => ({ label: q.q, pick: () => { this.asked++; this.listen(q.a); } })); const ways = () => box('Which one? Tell me. Please. I will go and get it directly.', S.ways.filter((w) => w.id !== 'all' || this.all.length > 0).map((w) => ({ label: w.q, pick: () => way(w) })));
    const end = (w: (typeof S.ways)[number], i: number) => { this.snd.say(3, 0.3, 0.8); box(w.a[i]!, [{ label: i + 1 < w.a.length ? '…' : 'Go on', pick: () => (i + 1 < w.a.length ? end(w, i + 1) : this.light(w.id)) }]); };
    const roll = (w: (typeof S.ways)[number], i: number) => { const f = FRIEND[this.all[i]!]; this.snd.star(i); this.friendGlow[i] = 2; const on = () => (i + 1 < this.all.length ? roll(w, i + 1) : end(w, 1)); box(f.last, [{ label: 'Next', pick: on }, ...(i + 2 < this.all.length ? [{ label: 'Everybody at once', pick: () => { this.friendGlow.fill(2); end(w, 1); } }] : [])], f.who, f.css); };
    const way = (w: (typeof S.ways)[number]) => { if (w.id === 'all') { box(S.roll, [{ label: 'Next', pick: () => roll(w, 0) }], EAR, '#7fe0d8'); return; } end(w, 0); };
    box(line, [...asks, { label: S.knows, pick: ways }]);
  }
  private light(way: string) { this.c.talk.close(); this.c.setNote('way', way); this.c.setNote('n', String(this.all.length)); this.stage = 'out'; this.since = 0; this.radio.length = 0; this.film = { kind: 'out', t: 0, secs: 17, i: 0, from: V(), to: V() }; }

  // ---- Afterwards ----
  private after(dt: number) {
    const c = this.c; if (c.far > 260e3) return; if (c.flying && !this.film && c.input.pressed('KeyF') && this.queue.length && this.visits.length < 3) { c.input.eat('KeyF'); this.call(); } if (c.flying && c.input.pressed('KeyX') && this.queue.length > 1) { c.input.eat('KeyX'); this.queue.push(this.queue.shift()!); this.snd.click(this.queue.length); }
    if ((this.sayT -= dt) < 0) { this.sayT = 50 + 30 * Math.random(); this.tell(WHO, LATER[this.lateI++ % LATER.length]!, 0); }
    // Down the old bed of the river, in at the top and to the heart, against the clock.
    const I = this.inR; if (this.run < 0) { if (I.d < I.r && Math.abs(I.s - this.reach.in) < 12 && c.flying) { this.run = 0; c.say('The run has started', 'Along the river, in at the top, down to the heart'); this.snd.star(0); } } else { this.run += dt; if (this.run > 300 || (I.d > 60 && this.loc.length() > 130)) { this.run = -1; c.say('The run is off', 'You went too far from the river', true); } else if (this.loc.distanceTo(HEART) < 7) { const t = this.run, was = c.best('run'); this.run = -1; this.snd.light(); if (!was || t < was) { c.setBest('run', t); c.announce(`${t.toFixed(1)} seconds`, was ? `Your best was ${was.toFixed(1)}` : 'Your first time to the heart', 5); } else c.say(`${t.toFixed(1)} seconds`, `Your best is ${was.toFixed(1)}`); } }
  }

  // ---- Short films ----
  private skip() { const i = this.c.input, y = i.pressed('Space', 'Enter'); if (y) i.eat('Space', 'Enter'); return y; }
  private roll(dt: number) {
    const F = this.film!, t0 = F.t, c = this.c; F.t += dt; const past = (s: number) => t0 < s && F.t >= s, u = this.body.u; if (!this.hurry && F.t > 0.6 && this.skip()) { this.hurry = true; if (F.kind === 'guest') F.t = F.secs; while (this.film) this.roll(0.1); this.hurry = false; return; }
    if (F.kind === 'guest') { const v = this.visits[0]; if (v && !v.here && F.t > 0.4 && v.wait < 6) F.t = Math.min(F.t, 0.4); if (v?.act && F.secs < 3.5) F.secs = clamp(v.act.blows[1]! + 1.1, 4, 7.2); }
    if (F.kind === 'out') {
      u.uHeart.value = Math.max(u.uHeart.value, smoothstep(0.8, 3, F.t)); if (past(0.9)) { this.snd.light(); this.c.audio.rumble(3, 0.7, 'roar'); } if (past(1.6)) this.tell(WHO, HEART_SAYS.end, 0); if (past(3.2)) { c.shake(0.6); this.want.fill(0.92); } if (F.t > 3.4) { u.uOut.value = (F.t - 3.4) * 1.0; if (Math.floor(t0 * 3) !== Math.floor(F.t * 3) && F.t < 14) this.snd.star(Math.floor(F.t * 3)); } const f = this.fire.u; f.uEnd.value = 1e5; f.uK.value = lerp(1, 0.28, smoothstep(6, 12, F.t)); if (past(9)) c.finish(); if (past(11)) this.tell(WHO, HEART_SAYS.after, 0);
    }
    if (F.t < F.secs) return; this.film = null;
    if (F.kind === 'first') { this.become('bud'); this.stand(0); c.announce('It has stopped eating', this.queue.length ? 'Call your friends, and break its clasps' : 'Break its clasps', 5); }
    if (F.kind === 'open') { this.open[F.i] = Math.max(this.open[F.i]!, 0.9); this.clasp++; for (const v of this.visits) v.end(); this.visits.length = 0; this.site?.dispose(); this.site = null; if (this.clasp < FOLDS) { this.since = 0; this.stitches(); this.stand(this.clasp); this.lamp.set(0, 90, 0); } else { this.open.fill(1); this.net.lay(this.open, this.t); this.become('inside'); c.put(this.out(MOUTH, a), this.out(HEART, b), 600, true); c.announce('It is open', 'Go down to the heart of it', 5); } }
    if (F.kind === 'out') { this.become('after'); c.put(this.out(a.set(-46, 34, 150), b), this.out(a.set(0, 0, 0), d), 200, false); c.finish(); c.announce(ENDS[c.note('way') ?? 'self'] ?? ENDS.self!, 'Every star is back where it lives', 7); }
  }
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    const F = this.film; if (!F) return null; let fov = 50; const at = V(), n = V(), up = V(); const t = F.t;
    if (F.kind === 'guest') { this.ground(F.i, at, n, up); this.out(at, at); this.way(n, n); this.way(up, up); d.crossVectors(up, n); pos.copy(at).addScaledVector(n, 11800 - 260 * t).addScaledVector(d, -7600 + 350 * t).addScaledVector(up, 1500); b.copy(at).addScaledVector(n, 2600).addScaledVector(up, 900); fov = 62; const K = this.visits[0]?.act?.cam, S = this.site; if (K && S) { S.p(K[0], K[1], K[2], pos); S.p(K[3], K[4], K[5], b); fov = K[6]; up.copy(S.up); m4.lookAt(pos, b, up); quat.setFromRotationMatrix(m4); return fov; } }
    else if (F.kind === 'open') { this.ground(F.i, at, n, up); fold(F.i, CLASP.u, 0, 0, 0, a); a.y = 0; a.normalize(); d.set(-a.z, 0, a.x); pos.copy(a).multiplyScalar(118 + 5 * t).addScaledVector(d, 62 - 5 * t); pos.y = 44 + 4 * t; this.out(pos, pos); this.out(b.set(a.x * 22, 12, a.z * 22), b); fov = 58; }
    else if (F.kind === 'first') { pos.set(-120 + 9 * t, 34, 128); this.out(pos, pos); this.out(b.set(0, 4, 0), b); fov = 56; }
    else if (t < 3.6) { pos.copy(HEART).add(a.set(4.6 - 0.3 * t, 2.2 + 0.5 * t, 7.6 + 0.6 * t)); this.out(pos, pos); this.out(b.copy(HEART).setY(HEART.y + 0.5), b); fov = 52; }
    else { const k = smoothstep(3.6, 17, t); pos.set(lerp(-120, -46, k), lerp(70, 34, k), lerp(168, 150, k)).multiplyScalar(lerp(1.25, 1, k)); this.out(pos, pos); this.out(b.set(0, lerp(14, 0, k), 0), b); fov = 56; }
    this.way(up.set(0, 1, 0), up); m4.lookAt(pos, b, up); quat.setFromRotationMatrix(m4); return fov;
  }

  // ---- Flying ----
  steer(dt: number, i: FlightInput, f: Flight): boolean {
    if (this.film) { f.vel.multiplyScalar(Math.exp(-2 * dt)); f.throttle = Math.min(f.throttle, 0.2); return true; } this.gust *= Math.exp(-dt * 0.9);
    const I = this.inR, run = this.late, R = this.reach; if ((this.stage !== 'river' && !run) || I.d > I.r || I.s < R.in - 40 || !this.c.flying) { this.flow *= Math.exp(-dt * 2); return false; }
    // Carried along, and turned with it as it bends: a river is no trouble to follow.
    const stop = run || this.hand >= 3 ? 1 : clamp((R.hands[this.hand]! - 3 - I.s) / 8, -0.5, 1) * 1, edge = smoothstep(1, 0.72, I.d / Math.max(0.1, I.r)); this.flow += (stop * lerp(0.35, 1, edge) * (run ? 1.3 : 1) + this.gust * 0.3 * Math.max(0, stop) - this.flow) * damp(2, dt); const go = (this.flow * FLOW * dt) / 1000; this.river.on(I.s, a, b); this.river.on(I.s + go, d, e); qa.setFromUnitVectors(this.way(b, b), this.way(e, e)); if (Math.abs(qa.w) < 1) { f.quat.premultiply(qa); f.vel.applyQuaternion(qa); }
    g.copy(d).sub(a).applyQuaternion(this.quat).multiplyScalar(1000); f.pos.add(g); this.tan.copy(e); // It holds on to what is in it, and nobody goes past the hand that has it: out of the side is a matter of a good hard boost.
    this.in(f.pos, g); this.river.near(g, I); const from = this.river.on(I.s, a, b); d.copy(g).sub(a).addScaledVector(b, -d.dot(b)); const l = d.length(), most = from * 0.8; if (l > most && !i.boost) f.pos.addScaledVector(this.way(d, d).divideScalar(l), -Math.min(l - most, dt * 2.4) * 1000); if (!run && this.hand < 3 && I.s > R.hands[this.hand]! + 4) f.pos.addScaledVector(this.way(b, b), -Math.min(I.s - R.hands[this.hand]! - 4, dt * 3) * 1000); return false;
  }
  limit(p: V3) { if (this.stage === 'inside') return 1500; const l = this.in(p, a).length(); if (l > 190) return Infinity; if (this.stage === 'river' && this.inR.d < this.inR.r) return 620; return clamp(420 + this.gap(p) * 0.16, 420, this.stage === 'bud' ? 1500 : 2600); }
  gap(p: V3): number {
    this.in(p, a); const l = a.length(); if (l > 190) return (l - 170) * 1000; const y = a.y; let m = a.distanceTo(HEART) - HEART_R; if (Math.hypot(a.x, a.z) < 24) for (let f = 0; f < FRAMES.length; f++) { const F = FRAMES[f]!; const dy = y - F.y; if (Math.abs(dy) > 9) continue; const c = Math.cos(F.turn), s = Math.sin(F.turn), x = a.x * c + a.z * s, z = -a.x * s + a.z * c, rod = clamp(Math.round(x / APART + (RODS - 1) / 2), 0, RODS - 1), dx = x - (rod - (RODS - 1) / 2) * APART; m = Math.min(m, Math.hypot(dx, dy, Math.max(0, Math.abs(z) - 20)) - 0.13); for (let k = 0; k < BEADS; k++) { bead(f, rod, k, this.t, b); m = Math.min(m, b.distanceTo(a) - BEAD_R); } }
    return Math.min(m, this.net.gap(a.x, a.y, a.z) - 0.05) * 1000;
  }
  wall(from: V3, dir: V3, range: number): number { let s = 0; for (const m of this.mobs) { if (m.hull <= 0) continue; e.copy(m.pos).sub(from); const l = e.dot(dir); if (l > 0 && l < range + 400 && e.lengthSq() - l * l < m.radius * m.radius * 1.7) return range; } for (let i = 0; i < 4; i++) { const q = this.gap(e.copy(from).addScaledVector(dir, s)); if (q < 50) return s; s += q * 0.95; if (s > range) return range; } return range; }
  chipped(at: V3) { this.burst(at, 3, 0.6, 0.25, 0.4, 30, 200, 0.5); }
  knock() { this.snd.click(2); return false; }
  foes() { return this.film ? NONE : this.mobs; }
  struck(id: string, n: number) { const m = this.mobs.find((x) => x.id === id); if (!m || m.hull <= 0) return; if (m.kindOf === 'clasp' && this.mobs.some((x) => x.kindOf === 'stitch' && x.hull > 0)) n *= 0.25; m.hull = Math.max(0, m.hull - n); m.hot = 1; if (m.hull <= 0 && m.kindOf !== 'fetch') this.broke(m); }
  spare() { const c = this.c; c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.6); c.combat.shield = Math.max(c.combat.shield, 60); this.seen = 0; this.cool = 12; this.mobs = this.mobs.filter((m) => m.kindOf !== 'fetch'); this.fetchT = 14; if (this.stage === 'bud') this.stand(this.clasp); else if (this.stage === 'river') { const s = Math.max(this.reach.in, this.inR.s - 14); this.river.on(s, a, b); this.out(a, d); this.way(b, b); c.put(d, e.copy(d).addScaledVector(b, 1000), 200, true); } else c.put(this.out(MOUTH, a), this.out(HEART, b), 300, true); this.tell(EAR, 'It picked us up, and put us back. It was quite careful about it.', 0.5); return true; }
  get calm() { return this.c.far < 400e3; } get engaged() { return !this.late && this.c.far < 260e3; } get bare() { return !!this.film; } held() { return this.film ? 'Something is happening out there' : null; }
  get sub() { return this.late ? 'It is sitting down' : ['dark', 'river'].includes(this.stage) ? 'It is eating a sun' : 'It has stopped eating'; }
  goal() {
    if (this.film) return null; const near = this.c.far < 300e3; if (!near) return null; const title = WHO; if (this.stage === 'dark') return { title, step: 'Look at what is in front of the stars' };
    if (this.stage === 'river') { if (this.hand >= 3) return { title, step: 'It has let go. Ride the river to the end' }; if (this.inR.d > this.inR.r) return { title, step: 'Fly into the river of fire' }; const n = this.mobs.filter((m) => m.hull > 0).length; return { title, step: this.reach.hands[this.hand]! - this.inR.s > 9 ? `Ride the river to its hand (${this.hand + 1} of 3). Fly through loose stars` : `Shoot the knots in its fingers: ${n} left` }; }
    if (this.stage === 'bud') { const s = this.mobs.filter((m) => m.kindOf === 'stitch' && m.hull > 0).length, w = this.party[0]; return { title, step: this.visits.length ? `Break the clasp with them (${this.clasp + 1} of 6)` : w ? `Call ${FRIEND[w].name}, and break the clasp (${this.clasp + 1} of 6)` : s ? `Shoot the stitches, then the clasp (${this.clasp + 1} of 6)` : `Shoot the clasp (${this.clasp + 1} of 6)` }; }
    if (this.stage === 'inside') return { title, step: this.loc.distanceTo(HEART) < 12 ? 'Listen to it' : 'Fly down to the dark heart' }; if (this.late) return { title, step: this.run >= 0 ? `To the heart: ${this.run.toFixed(1)} seconds` : 'Ride the river to the heart against the clock, or call a friend' }; return null;
  }
  prompts(): [string, string][] { const o: [string, string][] = []; if (this.film) return [['Space', 'Skip']]; const w = this.party; if ((this.stage === 'bud' || this.late) && w.length && this.c.far < 260e3) { o.push(['F', w.length > 1 ? `Call ${FRIEND[w[0]!].name} and ${w.length - 1} more` : `Call ${FRIEND[w[0]!].name}`]); if (this.queue.length > w.length) o.push(['X', 'Somebody else first']); } return o; }
  sights() {
    const S: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; if (this.film || this.c.far > 300e3) return S; if (this.stage === 'river') { if (this.hand < 3) { const far = this.inR.d > this.inR.r; this.river.on(far ? Math.max(this.reach.in, Math.min(this.inR.s, this.reach.hands[this.hand]! - 8)) : this.reach.hands[this.hand]!, a); S.push({ key: 'river', pos: this.out(a, V()), label: far ? 'River of fire' : 'Its hand', css: '#ffa04a', edge: true }); } }
    if (this.stage === 'bud') { const K = this.mobs.find((m) => m.kindOf === 'clasp'); if (K) S.push({ key: 'clasp', pos: K.pos, label: 'Clasp', sub: this.mobs.some((m) => m.kindOf === 'stitch' && m.hull > 0) ? 'Stitches first' : undefined, css: CSS, edge: true }); if (this.seen > 0.02) S.push({ key: 'seen', pos: this.out(this.lamp, V()), label: 'Its light is on you', sub: `${Math.round(this.seen * 100)}%`, css: '#ffe9b0', edge: true }); }
    if (this.stage === 'inside' || this.late) S.push({ key: 'heart', pos: this.heartAt, label: 'The heart', css: this.late ? '#ffd58a' : '#9fb0d8', edge: true }); if (this.late && this.run < 0) { this.river.on(this.reach.in, a); S.push({ key: 'run', pos: this.out(a, V()), label: 'Start of the run', sub: this.c.best('run') ? `Best ${this.c.best('run')!.toFixed(1)} s` : undefined, css: '#ffa04a', edge: true }); } return S;
  }

  // ---- What moves ----
  private draw(dt: number) {
    const B = this.body, L = B.limbs, P = B.orbs, t = this.t, c = this.c; L.begin(); P.begin(); this.lines.begin(c.cam); this.sparks.begin(dt, c.cam); this.lumps.begin(c.cam, a.copy(c.at).negate().normalize());
    // Feelers, trailing from the foot of it, each with a small lamp on the end.
    for (let i = 0; i < 20; i++) { const A = (i / 20) * TAU, sway = Math.sin(t * 0.17 + i * 1.9), long = 30 + 16 * Math.sin(i * 5.1), r0 = 5, r1 = 14 + 5 * sway + (i % 3) * 5, r2 = 9 + 9 * Math.sin(t * 0.13 + i * 2.7) + (i % 4) * 5, w = A + 0.25 * sway, w2 = A + 0.5 * Math.sin(t * 0.11 + i); a.set(Math.cos(A) * r0, -67, Math.sin(A) * r0); b.set(Math.cos(w) * r1, -72 - long * 0.5, Math.sin(w) * r1); d.set(Math.cos(w2) * r2, -74 - long, Math.sin(w2) * r2); e.lerpVectors(a, b, 0.5); e.x *= 1.35; e.z *= 1.35; L.add(a.x, a.y, a.z, e.x, e.y, e.z, b.x, b.y, b.z, 1.1, 0.5); g.copy(b).multiplyScalar(2).sub(e).lerp(d, 0.3); L.add(b.x, b.y, b.z, g.x, g.y, g.z, d.x, d.y, d.z, 0.5, 0.1); const k = (this.late ? 1 : 0.3 + 0.5 * Math.max(0, Math.sin(t * 1.1 - i * 0.314))) * (this.stage === 'dark' ? smoothstep(3, 5, this.since) : 1); P.add(d, 0.55, 1.2 * k, (this.late ? 0.9 : 0.5) * k, (this.late ? 0.5 : 0.7) * k, i); }
    // And a crown of lashes round the top, that it sees by, if it sees.
    for (let i = 0; i < 12; i++) { const j = i % FOLDS, v = i < 6 ? -0.45 : 0.4, sw = Math.sin(t * 0.23 + i * 2.1), tall = 15 + 6 * Math.sin(i * 3.7), o = this.open[j]!; fold(j, 0.99, v, o, t, a); fold(j, 0.9, v, o, t, b); d.copy(a).sub(b).normalize(); d.y = lerp(1, d.y, o); d.normalize(); const C = a.x / Math.max(1, Math.hypot(a.x, a.z)), S = a.z / Math.max(1, Math.hypot(a.x, a.z)); b.copy(a).addScaledVector(d, tall); b.x += C * (4 + 2 * sw); b.z += S * (4 + 2 * sw); e.copy(a).addScaledVector(d, tall * 0.6); L.add(a.x, a.y, a.z, e.x, e.y, e.z, b.x, b.y, b.z, 0.85, 0.5); g.copy(b).addScaledVector(d, tall * 0.75); g.x += C * (13 + 5 * sw); g.z += S * (13 + 5 * sw); e.copy(b).multiplyScalar(2).sub(a).lerp(b, 0.45); L.add(b.x, b.y, b.z, e.x, e.y, e.z, g.x, g.y, g.z, 0.5, 0.2); b.copy(g); e.copy(g).addScaledVector(d, 4); e.x += C * 7; e.z += S * 7; g.x += C * 12; g.z += S * 12; g.y -= 4; L.add(b.x, b.y, b.z, e.x, e.y, e.z, g.x, g.y, g.z, 0.2, 0.06); const k = (this.late ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.1 - i * 0.52))) * (this.stage === 'dark' ? smoothstep(3, 5, this.since) : 1); P.add(g, 0.8, 1.5 * k, 1.15 * k, 0.7 * k, i); }
    // The frames inside it, and the beads it counts on.
    const look = this.open.some((o) => o > 0.05) || this.loc.lengthSq() < 3600; if (look) for (let f = 0; f < FRAMES.length; f++) { const F = FRAMES[f]!, C = Math.cos(F.turn), S = Math.sin(F.turn), H = Math.min(26, girth((F.y + 70) / 140) - 4); for (let r = 0; r < RODS; r++) { const x = (r - (RODS - 1) / 2) * APART, z = Math.sqrt(Math.max(1, H * H - x * x)); L.add(x * C - z * S, F.y, x * S + z * C, x * C, F.y - 0.5, x * S, x * C + z * S, F.y, x * S - z * C, 0.16, 0.16); for (let k = 0; k < BEADS; k++) { bead(f, r, k, t, a); const w = ((r * 7 + k * 3 + f) % 5) / 5, h = this.late ? 0.25 : 0.55; P.add(a, BEAD_R, (1 - 0.35 * w) * h, (0.72 + 0.1 * w) * h, (0.45 + 0.55 * w) * h, r * 7 + k); } } }
    for (let h = 0; h < 3; h++) { const want = this.stage === 'dark' ? smoothstep(6, 9, this.since) : this.hand > h || this.stage !== 'river' ? 0 : 1; this.grip[h]! += (want - this.grip[h]!) * damp(1.6, dt); if (this.grip[h]! > 0.02 && this.stage !== 'after') this.fingers(h, this.grip[h]!); }
    for (const m of this.mobs) { if (m.hull <= 0) continue; this.in(m.pos, a); const p = 0.75 + 0.25 * Math.sin(t * 5 + m.i * 2), h = m.hot * 1.5; if (m.kindOf === 'fetch') { P.add(a, 0.1, 0.6 + h, 1 + h, 1.6 + h, m.i); b.copy(m.vel).applyQuaternion(this.inv).multiplyScalar(-0.0011); L.add(a.x, a.y, a.z, a.x + b.x, a.y + b.y + 0.1, a.z + b.z, a.x + b.x * 2, a.y + b.y * 2, a.z + b.z * 2, 0.05, 0.01); } else P.add(a, m.kindOf === 'clasp' ? 0.33 : m.kindOf === 'knot' ? 0.34 : 0.2, 2 * p + h, 0.75 * p + h, 0.28 + h, m.i); }
    if (this.stage === 'bud' || this.stage === 'river' || this.stage === 'dark') this.buckles(L, P); if (this.beamOn > 0.02 && this.stage === 'bud') this.searching();
    if (this.stage === 'river' && this.hand < 3) for (const x of this.strays) { if (x.hit || Math.abs(x.s - this.inR.s) > 130) continue; this.stray(x, a); if (x.star) { P.add(a, 0.16, 1.4, 1.3, 1.1, x.s % 7); this.out(a, b); this.sparks.fly(Spark.Ring, b, O, 0.05, 620, 620, 0.5, 0.45, 0.3, this.way(this.tan, d)); } else { this.out(a, b); this.lumps.add(b, this.q.setFromAxisAngle(d.set(0.6, 0.64, 0.48), t + x.s), x.r * 1000); } }
    // Everybody who came, holding on: a light for each of them round the rim, and a line back to their own.
    if (this.stage === 'inside' || this.stage === 'out') this.all.forEach((id, i) => { const f = (i / this.all.length) * FOLDS, j = Math.floor(f) % FOLDS; fold(j, 0.93, (f % 1) * 1.6 - 0.8, this.open[j]!, t, a); d.copy(a); d.y *= 0.3; d.normalize(); b.copy(a).addScaledVector(d, 11 + 2 * Math.sin(t * 2 + i)); const G = (this.friendGlow[i] = Math.max(1, this.friendGlow[i]! - dt * 0.6)), C = COL(FRIEND[id].css); P.add(b, 0.85 * G, C.r * 2 * G, C.g * 2 * G, C.b * 2 * G, i); this.out(a, a); this.out(b, b); this.lines.add(a, b, 70, 50, C.r * 1.2, C.g * 1.2, C.b * 1.2, 0); });
    L.flush(); P.flush(); this.lumps.flush(); this.lines.flush(); this.sparks.flush(); const I = this.inR, wet = I.d < I.r * 1.2 && (this.stage === 'river' || this.late), M = this.motes.u; if (wet) M.uC.value.setRGB(1.3, 0.55, 0.2); else M.uC.value.setRGB(0.16, 0.19, 0.28); this.way(this.tan, a).multiplyScalar(wet ? this.flow * FLOW : 0); this.motes.update(dt, c.cam, b.copy(c.flight.vel).add(a), a);
  }
  /** A hand round the river: an arm from its side, and four long fingers, a knot in the end of each. */
  private fingers(h: number, k: number) {
    const L = this.body.limbs, R = this.river.on(this.reach.hands[h]!, a, b), at = V().copy(a), T = V().copy(b), x = V(), y = V(); this.across(T, x, y); const root = V(); if (h < 2) { const l = Math.hypot(at.x, at.z), r = girth((at.y + 70) / 140) - 3; root.set((at.x / l) * r, at.y, (at.z / l) * r); } else root.set(-4, 66, 0); const palm = V().copy(root).sub(at); const far = palm.length(); palm.normalize(); const W = V().copy(at).addScaledVector(palm, lerp(far * 0.8, R + 7, k)); g.lerpVectors(root, W, 0.5); g.y += 9 * (h === 2 ? 1 : -1); L.add(root.x, root.y, root.z, g.x, g.y, g.z, W.x, W.y, W.z, 3.2, 1.7);
    for (let i = 0; i < 4; i++) { const w = i * 1.571 + 0.6 + 0.12 * Math.sin(this.t * 0.6 + i * 2), off = (1 - k) * 9 + 0.1, tip = V().copy(at).addScaledVector(x, Math.cos(w) * (R + off)).addScaledVector(y, Math.sin(w) * (R + off)), mid = V().copy(at).addScaledVector(x, Math.cos(w) * (R + 5 + off)).addScaledVector(y, Math.sin(w) * (R + 5 + off)).addScaledVector(palm, 4).addScaledVector(T, -3); tip.lerp(W, (1 - k) * 0.7); L.add(W.x, W.y, W.z, mid.x, mid.y, mid.z, tip.x, tip.y, tip.z, 1.5, 0.3); }
  }
  /** What the folds are held shut with. */
  private buckles(L: Body['limbs'], P: Body['orbs']) {
    for (let i = 0; i < FOLDS; i++) { if (this.stage === 'bud' ? i < this.clasp : false) continue; const o = this.open[i]!; if (o > 0.1) continue; fold(i, CLASP.u, CLASP.v, o, this.t, a); foldOut(i, CLASP.u, CLASP.v, o, this.t, b); fold(i, CLASP.u + 0.02, CLASP.v, o, this.t, d).sub(a).normalize(); e.crossVectors(d, b); const mine = this.stage === 'bud' && i === this.clasp, jerk = mine ? this.kick * 0.25 * Math.sin(this.t * 30) : 0;
      for (let f = 0; f < 6; f++) { const w = f * 1.047 + 0.5, c = Math.cos(w), s = Math.sin(w), l = 1.6 + 0.3 * (f % 2); const px = a.x + b.x * 0.74 - (e.x * c + d.x * s) * 0.06, py = a.y + b.y * 0.74 - (e.y * c + d.y * s) * 0.06, pz = a.z + b.z * 0.74 - (e.z * c + d.z * s) * 0.06, tx = a.x + (e.x * c + d.x * s) * l + b.x * (jerk - 0.15), ty = a.y + (e.y * c + d.y * s) * l + b.y * (jerk - 0.15), tz = a.z + (e.z * c + d.z * s) * l + b.z * (jerk - 0.15); L.add(tx, ty, tz, a.x + (e.x * c + d.x * s) * l * 0.55 + b.x * 1.25, a.y + (e.y * c + d.y * s) * l * 0.55 + b.y * 1.25, a.z + (e.z * c + d.z * s) * l * 0.55 + b.z * 1.25, px, py, pz, 0.24, 0.1); } if (!mine) P.add(g.copy(a).addScaledVector(b, 0.35), 0.4, 0.7, 0.2, 0.14, i); }
  }
  private searching() { const k = this.beamOn, L = this.body.limbs, P = this.body.orbs, l = this.lamp; L.add(0, 68, 0, l.x * 0.5, Math.max(80, l.y + 26), l.z * 0.5, l.x, l.y + 0.7, l.z, 1.3, 0.25); P.add(l, 0.9, 2 * k, 1.7 * k, 1.1 * k, 3); this.out(l, a); d.copy(this.beam).sub(a); b.copy(this.beam).addScaledVector(d.normalize(), 3200); const h = this.seen; this.lines.add(a, b, 160, 640, (0.3 + 0.3 * h) * k, (0.25 + 0.06 * h) * k, 0.15 * k, 0.9); this.lines.add(a, b, 60, 300, 0.3 * k, 0.26 * k, 0.18 * k, 0.9); }
  dispose() { this.gone = true; for (const v of this.visits) v.end(); this.site?.dispose(); this.fire.dispose(); this.halo.dispose(); this.motes.dispose(); this.lines.dispose(); this.lumps.dispose(); this.sparks.dispose(); this.body.dispose(); this.c.world.night = 1; const s = this.snd; setTimeout(() => s.dispose(), 3000); if (this.c.talk.isOpen && this.stage === 'inside') this.c.talk.close(); }
}
const NONE: Mob[] = [], cols = new Map<string, THREE.Color>(), COL = (css: string) => { let c = cols.get(css); if (!c) cols.set(css, (c = new THREE.Color(css))); return c; };
void SUN;
const make: WonderMaker = (c) => new Eater(c);
export default make;
