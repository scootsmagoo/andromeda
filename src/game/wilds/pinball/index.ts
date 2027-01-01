import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { TableView } from '../../../render/wilds/pinball';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Bot } from './bot';
import { Dots, RULES } from './dots';
import { Lamps } from './lamps';
import { BUMP, BUMPERS, R, SCOOP, WAIT } from './plan';
import { BOARD, CHAPTERS, FIRST, NAN, Rules, points, type Cut, type Host } from './rules';
import { Sim, TRACKS, type Ball, type Hit } from './sim';
import { PinSound } from './sound';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c0 = V(), m4 = new THREE.Matrix4(), UP = V(0, 1, 0);
const TINT: Record<number, Rgb> = { 0: [1, 1, 1], 1: [1, 0.6, 0.18], 2: [0.35, 1, 0.55], 3: [1, 0.35, 0.5], 9: [0.16, 0.1, 0.3] }, css = (who: number) => TINT[who] ?? TINT[0]!;
/** Where whoever is playing looks from, table axes, and at what. */
const EYE = V(275, 5900, 9500), AIM = V(275, 250, 200), FOV = 53;
/** Where the plunger is, for those who want to be put on it, and where the lost ones come out. */
const KNOB = V(3075, -60, 6900), OUT = V(-1700, -830, 6500);
interface Shot { kind: Cut | 'board'; t: number; dur: number }

/** The Big Table: it plays with itself until somebody comes to be the ball. */
class BigTable implements Wonder {
  private view: TableView; private lamps = new Lamps(); private dots = new Dots(); private sound: PinSound; private sim: Sim; private rules: Rules; private demo: Rules; private bot: Bot; private rng = Math.random;
  private mode: 'away' | 'board' | 'play' = 'away'; private t = 0; private faced = false; private pull = 0; private creak = 0; private seat = V(); private from = V(); private fromQ = new THREE.Quaternion(); private vel = V(); private ballView = false; private shot: Shot | null = null; private eye = V(); private look = V(); private snap = true; private heading = V(0, 0, -1); private keys = [false, false]; private after = 0; private wonT = -1; private last: Ball | null = null;
  constructor(private c: WildCtx) {
    this.view = new TableView(c.world, c.at); this.sound = new PinSound(c.audio); this.ballView = c.has('ballview'); this.sim = new Sim((h) => this.hit(h));
    const quiet: Host = { page: (p) => { if (this.after <= 0) this.dots.show(p); }, noise: (n, k, x) => this.sound.make(n, k, x), shout() {}, cut() {}, keep() {}, forget() {}, has: () => false, score() {}, won() {}, shake() {} };
    this.demo = new Rules(this.sim, this.lamps, quiet, this.rng, Infinity, true); this.rules = this.demo; this.demo.start(); this.bot = new Bot(this.sim, this.rng, 0.95, () => this.rules.shotLit); if (c.has('owner')) this.view.owner.here = 0.6;
  }
  get ready() { return this.view.ready; }
  /** What there is to beat: somebody practises. */
  private get top() { return Math.max(FIRST, this.c.best('nan') ?? 0); }
  private get board(): [string, string][] { const you = this.c.best('score') ?? 0, l: [string, number][] = BOARD.map(([n, s]) => [n, n === NAN ? this.top : s]); if (you) l.push(['You', you]); return l.sort((x, y) => y[1] - x[1]).slice(0, 5).map(([n, s], i) => [`${i + 1} ${n}`, points(s)]); }
  private pages: [string, string][] = []; private pagesAt = -99; private lastScore = 0;
  private idle() { if (this.t - this.pagesAt > 5) { this.pagesAt = this.t; this.pages = [...(this.after > 0 ? [['Game over', points(this.lastScore)] as [string, string]] : []), ['*', ''], ['High scores', 'Beat Nan Tucker'], ...this.board, ['*', ''], ...RULES.map(([p, q]): [string, string] => [p, q]), ['One ship', 'to play']]; } return this.pages; }

  private hit(h: Hit) {
    const w = this.view; this.rules.on(h);
    if (h.t === 'bumper') { w.bump[h.id] = 1; const [x, z] = BUMPERS[h.id]!; w.burst(x + (h.b.x - x) * 0.62, 240, z + (h.b.z - z) * 0.62, 10, ([[1, 0.2, 0.1], [0.2, 0.85, 1], [1, 0.75, 0.2]] as Rgb[])[h.id]!); } else if (h.t === 'sling') w.burst(h.b.x, 200, h.b.z, 7, [1, 0.9, 0.7]); else if (h.t === 'drop' || h.t === 'gold' || h.t === 'gem') w.burst(h.b.x, h.b.y + 200, h.b.z - 200, 12, h.t === 'gem' ? [0.6, 0.8, 1] : [1, 0.6, 0.15]); else if (h.t === 'knock' && h.v > 3500) w.burst(h.b.x, h.b.y + 120, h.b.z, 4, [1, 0.85, 0.6], 1500, 30); else if (h.t === 'clack') w.burst((h.b.x + h.o.x) / 2, 200, (h.b.z + h.o.z) / 2, 12, [0.8, 0.9, 1]); else if (h.t === 'roll' && (h.id === 'spinL' || h.id === 'spinR')) w.whirl[h.id === 'spinL' ? 0 : 1] = 6 + h.v / 260; else if (h.t === 'ramp') w.burst(h.b.x, h.b.y + 200, h.b.z, 14, [0.2, 0.9, 1]);
  }
  private host(): Host {
    const c = this.c; return {
      page: (p) => this.dots.show(p), noise: (n, k, x) => { this.sound.make(n, k, x); if (n === 'jackpot' || n === 'done' || n === 'super' || n === 'jail') { this.view.crowd = n === 'super' ? 4 : 1.8; } }, shout: (w, l) => c.shout(w, l), cut: (k, ball) => this.cutTo(k, ball), keep: (w) => c.done(w), forget: (w) => c.undo(w), has: (w) => c.has(w), shake: (k) => c.shake(k * (this.ballView ? 0.9 : 0.4)),
      score: (n) => { const old = c.best('score') ?? 0; if (n > old) c.setBest('score', Math.round(n)); c.pay(Math.round(200 + Math.min(n, 2e8) / 40_000), `Prize money. ${points(n)} points${n > old && old ? ', your best yet' : ''}`); }, won: () => { this.wonT = 0; },
    };
  }
  private cutTo(kind: Cut, ball: Ball | null) {
    if (kind === 'ramp') { if (this.sim.balls.filter((q) => q.who !== 9 || !q.held).length > 1 || this.ballView || this.shot) return; this.shot = { kind, t: 0, dur: 2.4 }; } else if (kind === 'scoop') this.shot = { kind, t: 0, dur: 3.1 }; else if (kind === 'lost') { this.shot = { kind, t: 0, dur: 3.3 }; this.view.toWorld(OUT.x, OUT.y, OUT.z, this.seat); } else this.shot = { kind, t: 0, dur: ball ? 6.6 : 5.6 }; this.snap = true;
    if (kind === 'owner') { this.c.done('owner'); if (!ball) this.view.owner.here = 0.02; else this.view.owner.clap = 7; }
  }

  // ---- getting in and out
  private play() {
    const c = this.c, f = c.flight; if (this.mode !== 'away') return; this.mode = 'board'; this.t = 0; this.from.copy(f.pos); this.fromQ.copy(f.quat); this.vel.set(0, 0, 0); this.demo.stop(); this.dots.clear(); this.dots.show({ kind: 'coin', a: 'Player one', b: 'You are the ball', secs: 2.6, pri: 9 }); this.after = 0; if (this.c.has('over') && (c.best('score') ?? 0) >= this.top) c.setBest('nan', Math.ceil(((c.best('score') ?? 0) * 1.08) / 10_000) * 10_000);
    this.rules = new Rules(this.sim, this.lamps, this.host(), this.rng, this.top); this.shot = { kind: 'board', t: 0, dur: 2.7 }; this.snap = false; this.eye.copy(this.view.toLocal(c.world.camPos, a)); this.look.copy(this.view.toLocal(f.pos, a)); this.sound.make('coin'); this.sound.bubble(0); f.auto = false; f.tail = null;
  }
  /** Out at the bottom, with the engines running. */
  private leave(put = true) {
    if (this.mode === 'away') return; const over = this.rules.phase === 'over'; this.mode = 'away'; this.pull = 0; this.shot = null; this.last = null; this.view.inside = null; this.view.extra = []; this.c.group.visible = true; this.after = over ? 14 : 0; this.lastScore = this.rules.score; this.pagesAt = -99; this.rules.stop(); this.rules = this.demo; if (over) { /* The score stays up for a while. */ } else { this.dots.clear(); this.demo.start(); }
    const f = this.c.flight; if (put) { this.view.toWorld(-300, 2300, 14300, a); this.view.toWorld(275, 900, -3000, b); this.c.put(a, b, 0); } else f.vel.set(0, 0, 0); this.view.owner.here = this.c.has('owner') ? 0.6 : 0;
  }

  update(dt: number, c: WildCtx) {
    const w = this.view; this.t += dt; if (!this.faced) { this.faced = true; this.face(1); } else if (this.mode === 'away' && c.far > 45e3) this.face(1 - Math.exp(-dt * 0.35));
    if (this.mode !== 'away' && c.flying && c.input.pressed('KeyJ')) this.leave(); // And the key goes on to the engines.
    if (this.mode !== 'away' && c.flight.mode !== 'fly') this.leave(false); const frozen = this.mode !== 'away' && !c.flying; if (!frozen) this.tick(dt, c);
    const N = (this.mode !== 'away' ? 1 : smoothstep(38e3, 7e3, c.far)); this.sound.near = this.mode === 'away' ? N * 0.7 : 1; c.audio.aside = Math.max(this.mode !== 'away' ? 1 : N * 0.9, 0); this.sound.tune = this.mode === 'away' ? 'idle' : this.mode === 'board' ? 'play' : this.rules.owner ? 'owner' : this.rules.chapter >= 0 ? (['dark', 'coin', 'house'] as const)[this.rules.chapter]! : this.rules.jail ? 'jail' : 'play'; this.sound.band(frozen ? 0 : this.mode === 'away' ? 0.6 : 1); this.aside = true;
    let top = 0; for (const q of this.sim.balls) if (!q.held) top = Math.max(top, Math.hypot(q.vx, q.vz)); this.sound.rolling(frozen ? 0 : clamp(top / 10_000, 0, 1), 0);
    const r = this.rules, act = this.mode === 'play' || this.mode === 'away', page = act && r.phase !== 'over' && !(r.demo && this.t % 34 > 13) ? { score: points(r.score), ball: r.demo ? 'Demo' : `Ball ${r.ball}`, foot: this.foot(), left: r.chapter >= 0 ? r.left / CHAPTERS[r.chapter]!.secs : 0 } : null; if (this.dots.update(dt, page, this.idle())) w.dots(this.dots.px, r.owner ? [0.75, 0.75, 1] : r.chapter === 2 ? [1, 0.1, 0.05] : r.chapter === 0 ? [0.7, 0.25, 1] : r.jail ? [0.15, 0.9, 1] : [1, 0.36, 0.05]);
    this.lamps.update(dt, this.t); w.pull = this.pull; const g = w.u.uGate.value; g.x += ((r.shotLit[1] ? 1 : 0.25) - g.x) * damp(4, dt); g.y += ((r.shotLit[4] ? 1 : 0.25) - g.y) * damp(4, dt); g.z += ((this.sim.balls.some((q) => q.lvl === 1 && !q.held) ? 1 : 0.12) - g.z) * damp(6, dt);
    const o = w.owner; o.press[0] = o.press[0]! + ((this.sim.flippers[0]!.on ? 1 : 0) - o.press[0]!) * damp(30, dt); o.press[1] = o.press[1]! + ((this.sim.flippers[1]!.on ? 1 : 0) - o.press[1]!) * damp(30, dt); if (this.mode !== 'away') { const want = r.owner || this.shot?.kind === 'owner' ? 1 : c.has('owner') ? 0.5 : 0; o.here += (want - o.here) * damp(want > o.here ? 0.9 : 1.5, dt); }
    o.update(dt, this.t, this.mode !== 'away' && this.shot?.kind !== 'owner' && this.shot?.kind !== 'lost' && this.shot?.kind !== 'board'); w.update(dt, this.t, this.sim, this.lamps, css);
    if (this.wonT >= 0 && (this.wonT += dt) > 3.2) { this.wonT = -1; c.finish(); }
  }
  private aside = false;
  private foot() { const r = this.rules; return r.demo ? 'Press L to play' : r.owner ? (r.last ? 'Scoop!' : `${r.hit.filter((x) => !x).length} shots to go`) : r.chapter >= 0 ? CHAPTERS[r.chapter]!.name : r.jail ? 'Hit the ramps' : r.scoopLit ? 'Scoop is lit' : r.mult > 1 ? `Bonus x${r.mult}` : ''; }
  private tick(dt: number, c: WildCtx) {
    const i = c.input, r = this.rules, S = this.sim;
    if (this.after > 0 && this.mode === 'away' && (this.after -= dt) <= 0) this.demo.start();
    if (this.mode === 'away') { this.bot.update(dt); S.step(dt); this.demo.update(dt); if (this.demo.phase === 'over' && this.after <= 0) this.after = 6; return; }
    i.eat('KeyT', 'KeyQ', 'KeyG', 'KeyK', 'KeyE', 'KeyX', 'KeyF', 'KeyH', 'KeyI', 'KeyR', 'Tab');
    if (this.mode === 'board') {
      const k = this.t / 2.6; if (i.pressed('Space')) this.t = Math.max(this.t, 2); if (Math.floor(this.t * 6) !== Math.floor((this.t - dt) * 6) && k < 0.7) this.sound.bubble(k); if (k >= 1) { this.mode = 'play'; this.view.extra = []; r.start(); this.sound.make('knock', 0.6); this.shot = null; } return;
    }
    if (i.pressed('KeyV')) { i.eat('KeyV'); this.ballView = !this.ballView; this.snap = true; if (this.ballView) c.done('ballview'); else c.undo('ballview'); c.audio.blip(); }
    /* A tap shorter than a frame still counts. */ const L = i.held('KeyA', 'ArrowLeft', 'Mouse0') || i.pressed('KeyA', 'ArrowLeft', 'Mouse0'), D = i.held('KeyD', 'ArrowRight', 'Mouse2') || i.pressed('KeyD', 'ArrowRight', 'Mouse2'); if ((L && !this.keys[0]) || (D && !this.keys[1]) || i.pressed('Space')) { if (this.shot && this.shot.t > 0.5 && this.shot.kind !== 'ramp') { this.shot = null; this.snap = true; r.hurry(); } else if (this.shot?.kind === 'ramp') { this.shot = null; this.snap = true; } } this.keys[0] = L; this.keys[1] = D;
    S.flip(0, L); S.flip(1, D); if (i.pressed('KeyS', 'ArrowDown')) r.nudge((Math.random() < 0.5 ? -1 : 1) * 500);
    if (r.phase === 'lane' && S.waiting) { const hold = i.held('Space', 'KeyW', 'ArrowUp') && !this.shot; if (hold) { this.pull = Math.min(1, this.pull + dt / 1.15); if ((this.creak -= dt) < 0) { this.creak = 0.07; this.sound.creak(this.pull); } } else if (this.pull > 0.03) { S.plunge(this.pull); this.sound.make('launch', this.pull); c.shake(0.3 * this.pull); this.pull = 0; } else this.pull = 0; } else this.pull = Math.max(0, this.pull - dt * 14);
    S.step(dt); r.update(dt); if (r.phase === 'over') this.leave();
  }
  /** It turns to look at whoever is coming, and leans back to show the playfield. */
  private face(k: number) {
    const c = this.c, z = a.copy(c.here).sub(c.at).normalize(), x = b.set(1, 0, 0).applyQuaternion(c.flight.quat); x.addScaledVector(z, -x.dot(z)); if (x.lengthSq() < 0.05) x.set(0, 1, 0).cross(z); x.normalize(); const y = c0.copy(z).cross(x), al = 0.55, zz = V().copy(z).multiplyScalar(Math.cos(al)).addScaledVector(y, -Math.sin(al)); y.multiplyScalar(Math.cos(al)).addScaledVector(z, Math.sin(al)); const q = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, y, zz)); this.view.turn(k >= 1 ? q : this.view.quat.slerp(q, k));
  }

  // ---- the ship
  steer(dt: number, _i: FlightInput, f: Flight): boolean {
    if (this.mode === 'away') return false; const w = this.view, g = this.c.group; f.throttle = 0; f.boost = 0; f.shake = 0; f.auto = false;
    if (this.mode === 'board') { // Up over the end of the table and down into the lane, in a bubble that goes from soap to silver.
      const k = smoothstep(0, 1, this.t / 2.45), to = w.toWorld(WAIT[0], R, WAIT[1], a), mid = w.toWorld(3075, 2600, 7400, b), was = c0.copy(f.pos); f.pos.copy(this.from).multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(to, k * k); f.vel.copy(f.pos).sub(was).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 4000); f.quat.copy(this.fromQ).slerp(w.quat, k); g.visible = k < 0.93; const s = smoothstep(0.1, 0.55, this.t / 2.6); w.extra = s > 0 ? [{ p: f.pos, r: R * (0.25 + 0.75 * s), solid: smoothstep(0.5, 0.95, k) * 0.98 + 0.02 }] : []; return true;
    }
    if (this.shot?.kind === 'lost') { // Out through the slot at the bottom, end over end.
      const t = this.shot.t; w.toWorld(OUT.x + 120 * t, OUT.y - 260 * t * t, OUT.z + 1100 * t, f.pos); w.toWorld(OUT.x, OUT.y - 200, OUT.z + 3000, a); f.quat.copy(w.quat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 2.1, Math.PI, t * 1.3))); f.vel.set(0, 0, 0); g.visible = true; w.extra = t < 0.9 ? [{ p: f.pos, r: R * (0.9 + 0.3 * smoothstep(0.5, 0.9, t)), solid: 1 - smoothstep(0.35, 0.9, t) }] : []; return true;
    }
    w.extra = []; g.visible = false; const q = this.rules.mine ?? null; this.last = q; if (q) { w.toWorld(q.x, q.y + R, q.z, f.pos); f.vel.set(q.vx, q.vy, q.vz).applyQuaternion(w.quat); if (q.held) f.vel.set(0, 0, 0); a.set(q.vx, 0, q.vz); if (a.lengthSq() > 1e4) { m4.lookAt(a.normalize(), V(), UP); f.quat.copy(w.quat).multiply(new THREE.Quaternion().setFromRotationMatrix(m4)); } } else f.vel.set(0, 0, 0); return true;
  }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (this.mode === 'away' || !this.ready) return null; const w = this.view, e = a, l = b, S = this.shot, q = this.last; let fov = FOV, rate = 7, up = UP; if (S) { S.t += dt; if (S.t >= S.dur || (S.kind === 'ramp' && (!q || q.way < 0))) { this.shot = null; this.snap = S.kind !== 'board' && S.kind !== 'owner'; } }
    const s = this.shot; w.inside = null; e.copy(EYE); l.copy(AIM); if (q && !q.held) { e.x += clamp(q.x, -2500, 2500) * 0.05; l.x += clamp(q.x, -2500, 2500) * 0.04; l.z += q.z * 0.05; }
    // On a tall narrow window the table would not fit across: further back.
    const wide = this.c.world.camera.aspect; if (wide < 1.25) { e.sub(l).multiplyScalar(1.25 / Math.max(0.4, wide)).add(l); }
    if (s?.kind === 'board') { const f = this.c.flight.pos; if (s.t < 1.35) { w.toLocal(f, l); e.copy(l).add(c0.set(-900, 700, 2300)); rate = 4; fov = 56; } else rate = 3.2; }
    else if (s?.kind === 'ramp' && q && q.way >= 0) { const T = TRACKS[q.way]!, o = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 }; T.at(q.s, o, n); const h = Math.hypot(n.x, n.z) || 1; e.set(q.x - (n.x / h) * 1350 - (n.z / h) * 300, q.y + 1050, q.z - (n.z / h) * 1350 + (n.x / h) * 300); l.set(q.x + n.x * 700, q.y + 120, q.z + n.z * 700); rate = 5; fov = 68; }
    else if (s?.kind === 'scoop') { const k = s.t / s.dur, d = smoothstep(0.02, 0.42, k), fall = Math.max(0, k - 0.3); e.set(lerp(SCOOP[0] + 200, SCOOP[0] + 20, d), lerp(1700, 260, d) - fall * fall * 42000, lerp(SCOOP[1] + 1900, SCOOP[1] + 30, d)); l.set(SCOOP[0], e.y - lerp(900, 2000, d), SCOOP[1] - 10); up = c0.set(Math.sin(fall * 5), 0.001, -Math.cos(fall * 5)); rate = 40; fov = lerp(60, 92, smoothstep(0.3, 0.9, k)); }
    else if (s?.kind === 'lost') { const n = smoothstep(0.7, 1.5, s.t); w.toLocal(this.c.flight.pos, l); e.copy(l).add(c0.set(lerp(-900, -42, n), lerp(-260, 15, n), lerp(1500, 66, n))); l.y += lerp(160, 5, n); this.snap = true; fov = 62; }
    else if (s?.kind === 'owner') { const k = s.t / s.dur, h = smoothstep(0.74, 1, k), an = -2.5 + k * 0.9; e.set(275 + Math.sin(an) * 21000, 5200 + 4200 * k, 5200 + Math.cos(an) * 21000).lerp(c0.copy(EYE), h); l.set(275, 4600, 8600).lerp(c0.copy(AIM), h); rate = 14; fov = lerp(58, FOV, h); }
    else if (this.ballView && q) { // From inside the ball: a city, and somebody has thrown you through it.
      if (q.held) { e.set(SCOOP[0], 900, SCOOP[1] + 900); l.set(SCOOP[0], 0, SCOOP[1]); } else { const v = Math.hypot(q.vx, q.vz), h = this.heading; if (v > 500) { c0.set(q.vx / v, 0, q.vz / v); if (c0.z > 0.2 && q.z > 1200) c0.set(clamp(-q.x / 4000, -0.4, 0.4), 0, -1).normalize(); if (h.dot(c0) < -0.98) h.x += 0.1; h.lerp(c0, damp(v > 3000 ? 6 : 3, dt)).normalize(); } else h.lerp(c0.set(0, 0, -1), damp(2, dt)).normalize(); e.set(q.x - h.x * 230, q.y + R + 150, q.z - h.z * 230); l.set(e.x + h.x * 1000, e.y - 60, e.z + h.z * 1000); w.inside = q; rate = 60; fov = 78 + 10 * smoothstep(3000, 11000, v); }
    }
    const k = this.snap ? 1 : damp(rate, dt); this.snap = false; this.eye.lerp(e, k); this.look.lerp(l, k); if (up === UP) up = this.eye.distanceToSquared(this.look) < 1 ? UP : UP; m4.lookAt(this.eye, this.look, up); quat.copy(w.quat).multiply(new THREE.Quaternion().setFromRotationMatrix(m4)); w.toWorld(this.eye.x, this.eye.y, this.eye.z, pos); return fov;
  }

  // ---- what the game asks
  /** The cabinet as a few boxes, and the bumpers as drums, for ships that fly in to look. */
  gap(p: V3): number {
    if (this.mode !== 'away' || !this.ready) return Infinity; const q = this.view.toLocal(p, a), far = q.length(); if (far > 24000) return far - 13000; const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => { const dx = Math.abs(q.x - x) - hx, dy = Math.abs(q.y - y) - hy, dz = Math.abs(q.z - z) - hz; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0); };
    let g = Math.min(box(275, -1100, -100, 3340, 1100, 6410), box(-2980, 160, -100, 90, 180, 6410), box(3530, 160, -100, 90, 180, 6410), box(275, 3600, -7090, 3600, 3300, 610)); for (const [x, z] of BUMPERS) g = Math.min(g, Math.max(Math.hypot(q.x - x, q.z - z) - BUMP * 1.1, q.y - 640)); return g;
  }
  limit(p: V3) { if (this.mode !== 'away') return Infinity; const g = this.gap(p); return g > 2e4 ? Math.max(1500, g * 0.35) : clamp(500 + g * 0.22, 500, 1800); }
  get bare() { return this.mode !== 'away'; }
  get calm() { return this.mode !== 'away' || this.c.far < 30e3; }
  act() { if (!this.ready) return null; if (this.mode === 'away') return this.view.toLocal(this.c.here, a).distanceTo(KNOB) < 9500 ? { label: this.after > 0 ? 'Play again' : 'Play', do: () => this.play() } : null; return { label: 'Leave the table', do: () => this.leave() }; }
  prompts(): [string, string][] { if (this.mode !== 'play') return []; return this.rules.phase === 'lane' ? [['Hold Space', 'Plunger'], ['A D', 'Flippers'], ['V', this.ballView ? 'From above' : 'From the ball']] : [['A D', 'Flippers'], ['S', 'Nudge'], ['V', this.ballView ? 'From above' : 'From the ball']]; }
  goal() { if (this.mode === 'away') return { title: 'The Big Table', step: this.act() ? (this.after > 0 ? 'Press L to play again' : 'Press L to get in and be the ball') : 'Fly to the plunger, at the near end on the right' }; return this.mode === 'board' ? { title: 'The Big Table', step: 'Getting in' } : this.rules.goal(); }
  private marks = [{ key: 'wild-pinball-lane', pos: V(), label: 'Plunger', sub: 'Press L there to play', css: '#ff4f4f', edge: true }];
  sights() { if (this.mode !== 'away' || !this.ready || this.c.far > 60e3) return []; this.view.toWorld(KNOB.x, KNOB.y, KNOB.z, this.marks[0]!.pos); return this.marks; }
  get sub() { return this.mode === 'away' ? `High score ${points(this.top)}` : points(this.rules.score); }
  dispose() { if (this.mode !== 'away') { this.c.group.visible = true; this.mode = 'away'; } if (this.aside) this.c.audio.aside = 0; this.sound.dispose(); this.view.dispose(); }
}
const make: WonderMaker = (c) => new BigTable(c);
export default make;
