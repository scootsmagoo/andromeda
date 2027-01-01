import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { spend } from '../../../core/spare';
import type { Shot } from '../../../render/ordnance';
import { CROWN, EGG } from '../../../render/wilds/kraken-head';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Arm, JOINTS, type Coil } from './arm';
import { Nest, ROVERS, SMALL, type Core, type Drift } from './nest';
import { SIZE, type Wreck } from './plan';
import { Voice } from './sound';
import { AFTER, CREWS, NEAR, TOW } from './words';

/**
 * The Tangle, from the first call for help to the last ship out. It is an animal, and it is doing one thing: keeping something warm.
 * It can be driven off, or it can be helped. Everything here is in metres from the middle, along the axes of the system.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), d = V(), e0 = V(), q0 = new THREE.Quaternion(), STILL = V(), UP = V(0, 1, 0);
/** cut: people to free. arms: it has noticed. head: in the middle, eyes open. beak: blind. end: letting go, one way or the other. calm: it is over, or it has come back. */
type Stage = 'cut' | 'arms' | 'head' | 'beak' | 'end' | 'calm';
type Doing = 'rest' | 'wind' | 'strike' | 'reach' | 'lift' | 'chase' | 'grip' | 'hurt' | 'gone' | 'hold' | 'free';
type Blow = 'sweep' | 'slam' | 'throw' | 'grab';
/** What goes on in one arm. */
interface Mind { arm: Arm; foe: Foe; doing: Doing; blow: Blow; t: number; side: V3; mark: V3; coil: Coil; prey: Wreck | null; hit: boolean; sore: number; rest: number }
interface Knot { mind: Mind; w: Wreck }
const HULL = { rover: 380, crown: 520, eye: 620, beak: 1300, knot: 90, thrown: 80 } as const, NEED = 3;

class Tangle implements Wonder {
  ready = false; readonly calm = true;
  private n: Nest; private voice: Voice; private stage: Stage; private minds: Mind[] = []; private ghosts = new Set<Arm>(); private list: Foe[] = []; private eyes: Foe[] = []; private beak!: Foe; private missile!: Foe; private flung: Drift | null = null;
  private ship = V(); private vel = V(); private far = 1e9; private clock = 0; private beat = 0; private groan = 6; private lull = 2; private blowing: Mind | null = null;
  private saved = 0; private ask: { w: Wreck; crew: number; knots: Knot[]; called: boolean } | null = null; private scare = 0; private stolen: { from: Wreck; to: Wreck; t: number } | null = null; private lurk = -1; private beaten = 0;
  private grip: { m: Mind; shake: number; t: number; was: number } | null = null; private hidden = 0;
  private anger = 0; private soothe = 0; private sulk = 0; private dazzle = 0; private flares = 0; private awake = 0; private given = 0; private tow: Core | null = null; private told = 0;
  private film: { kind: 'wake' | 'force' | 'kind'; t: number; secs: number } | null = null; private side = V(0, 0, 1); private facing = V(0, 0, 1); private agape = 0; private suck = 0; private bite = 0;
  private babyV = V(); private play = 0; private greet = 0; private round = 0; private race: { on: boolean; i: number; t: number; gates: { p: V3; n: V3; from: V3 }[]; miss: number } | null = null; private spat = 0;
  constructor(readonly c: WildCtx) {
    const kind = c.has('hatched'), over = c.has('over'); this.n = new Nest(c, kind ? 'flower' : over ? 'loose' : 'tangle'); this.voice = new Voice(c.audio);
    this.stage = kind || over ? 'calm' : 'cut'; for (let i = 0; i < CREWS.length; i++) if (c.has(`cut${i}`)) this.saved++; if (this.stage === 'cut' && this.saved >= CREWS.length) this.stage = c.has('met') ? 'head' : 'arms'; this.given = clamp(c.best('warm') ?? 0, 0, NEED); if (kind) this.given = NEED;
  }
  get sub() { return this.stage === 'calm' ? (this.c.has('hatched') ? 'Open, and full of light' : 'Come apart') : 'Something lives here'; }

  // ------------------------------------------------------------ setting up

  private foe(id: string, name: string, hull: number, radius: number, hostile = true): Foe { return { id: `wild:kraken-${id}`, name, kind: 'The thing in the Tangle', pos: V(), vel: V(), radius, side: 77, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile }; }
  private begin() {
    const n = this.n, at = this.c.at;
    for (let i = 0; i < CROWN + ROVERS; i++) {
      const arm = n.arms[i]!, foe = this.foe(`arm${i}`, 'An arm', i < CROWN ? HULL.crown : HULL.rover, 520); foe.gap = (p) => arm.gap(p.x - at.x, p.y - at.y, p.z - at.z, 3);
      this.minds.push({ arm, foe, doing: i < CROWN ? 'rest' : 'free', blow: 'sweep', t: 0, side: V(1, 0, 0), mark: V(), coil: { at: V(), axis: V(0, 0, 1), r: 50, joints: 12, pitch: 7 }, prey: null, hit: false, sore: 0, rest: i * 0.7 });
    }
    for (const i of [0, 1] as const) { const f = this.foe(`eye${i}`, i ? 'The right eye' : 'The left eye', HULL.eye, 215); this.eyes.push(f); } this.beak = this.foe('beak', 'The beak', HULL.beak, 270); this.missile = this.foe('thrown', 'A thrown wreck', HULL.thrown, 90); this.missile.kind = 'Coming at you';
    this.side.copy(this.ship).normalize(); if (!Number.isFinite(this.side.x) || this.side.lengthSq() < 0.5) this.side.set(0, 0, 1); this.facing.copy(this.side); this.heat(); this.perch(1e3, 0); n.stance(); for (let i = 0; i < CROWN; i++) { n.arms[i]!.lay(); } this.flares = this.c.combat.flares;
    if (this.c.has('hatched')) { n.eggOn = false; n.baby = true; n.babyAt.copy(n.at).add(V(0, 1500, 0)); for (let i = CROWN + ROVERS; i < n.arms.length; i++) n.arms[i]!.out = 1; this.awake = 1; }
    else if (this.c.has('over')) { this.awake = 1; this.c.done('back'); }
  }
  private heat() { this.n.heat = 0.12 + this.given * 0.42; }

  // ------------------------------------------------------------ every frame

  update(dt: number, c: WildCtx) {
    if (!this.ready) { if (!spend(5, () => this.n.grow())) return; this.where(c); this.begin(); this.ready = true; }
    this.where(c); this.clock += dt; const n = this.n; this.far = this.ship.length();
    if (this.stage !== 'calm' && this.stage !== 'end') { if (this.stage === 'cut') this.rescue(dt); this.wake(); if (this.stage === 'arms') this.hunted(); }
    if (this.stage === 'calm') this.quiet(dt);
    this.tempers(dt); this.perch(dt, c.time); for (const m of this.minds) this.think(m, dt); this.towing(dt); this.thrown(); if (this.grip && (this.grip.m.doing !== 'grip' || this.soothe > 0.6)) { const m = this.grip.m, was = m.doing; this.letGo(false); if (was !== 'grip') m.doing = was; } if (this.film) this.roll(dt); if (this.stolen) this.steal(dt); if (n.baby) this.infant(dt); if (this.race) this.racing(dt);
    n.strands.u.uClear!.value = this.film ? (this.film.kind === 'force' ? 3100 : this.film.kind === 'wake' ? 1500 : 1900) : 0;
    const W = n.gloom.uWave.value; if (W.y > 0) { W.x += dt * 3600; W.y = W.x > 30e3 ? 0 : W.y * Math.exp(-0.06 * dt); }
    this.noises(dt); n.update(dt, c.time); this.marks(); this.spat = Math.max(0, this.spat - dt);
  }
  /** Walking about somewhere: only the drawing goes on. */
  away(dt: number, c: WildCtx) { if (!this.ready) return; this.where(c); this.n.update(dt, c.time); }
  private where(c: WildCtx) { this.ship.copy(c.here).sub(c.at); this.vel.copy(c.flight.vel); }
  private near(p: V3) { return 1 / (1 + p.distanceTo(this.ship) / 1800); }
  private get fighting() { return (this.stage === 'arms' || this.stage === 'head' || this.stage === 'beak') && this.soothe < 0.5 && this.spat <= 0; }
  private noises(dt: number) {
    if (this.far > 34e3) { if (this.far < 2e5 && this.stage !== 'calm' && (this.beat -= dt) < 0) { this.beat = 2.7; this.n.throb(1); this.voice.beat(0.35, 0); } return; } const k = smoothstep(34e3, 9e3, this.far), angry = this.fighting ? this.anger : 0;
    if ((this.beat -= dt) < 0 && this.n.eggOn) { this.beat = lerp(2.7, 1.1, angry); this.n.throb(lerp(0.9, 1.3, angry) * (this.stage === 'calm' ? 0.4 : 1)); this.voice.beat(k, smoothstep(9e3, 2500, this.far) * (0.4 + this.given * 0.3)); this.n.beast.u.uBeat.value = 1; this.n.egg.u.uKick.value = Math.max(this.n.egg.u.uKick.value, 0.3); }
    this.n.beast.u.uBeat.value *= Math.exp(-3 * dt); if ((this.groan -= dt) < 0) { this.groan = 5 + 8 * Math.random(); if (this.stage !== 'calm' && this.far < 21e3) this.voice.creak(0.5 + 0.5 * Math.random()); }
  }
  /** Colours, lids, eyes: how it feels, and what it is looking at. */
  private tempers(dt: number) {
    const n = this.n, B = n.beast, c = this.c, kind = c.has('hatched'), f = this.fighting && this.stage !== 'arms', pale = this.stage === 'end' && this.film?.kind === 'force' ? 1 : this.stage === 'calm' && !kind ? 0.7 : 0;
    this.anger += ((f ? (this.stage === 'beak' ? 1 : 0.55) : this.stage === 'arms' && this.fighting ? 0.6 : 0) - this.anger) * damp(1.4, dt); this.soothe += ((this.sulk <= 0 && (this.tow || this.given >= NEED || this.stage === 'calm') ? 1 : this.sulk <= 0 && this.given > 0 ? 0.8 : 0) - this.soothe) * damp(1.6, dt); this.sulk = Math.max(0, this.sulk - dt); this.dazzle = Math.max(0, this.dazzle - dt);
    const glad = kind || (this.film?.kind === 'kind' && this.film.t > 3) ? 1 : 0.32 * (this.stage === 'calm' ? 0.4 : this.soothe) * Math.min(1, this.given + (this.tow ? 0.5 : 0)), k = damp(1.8, dt), M = B.mood; M.x += (this.anger * (this.awake > 0.3 ? 1 : 0) - M.x) * k; M.y += (pale - M.y) * k; M.z += (glad - M.z) * k; M.w *= Math.exp(-4 * dt);
    n.strands.u.uDull!.value = lerp(n.strands.u.uDull!.value as number, kind || glad > 0.9 ? 0 : 0.85 - 0.5 * this.anger, damp(0.7, dt)); for (let i = 0; i < 56; i++) n.strands.mood(i, this.stage === 'calm' || this.stage === 'end' ? 0 : this.anger * 0.3, 0, glad > 0.9 ? 1 : 0, 0, 0); if (Math.abs(this.anger - this.told) > 0.03 || glad > 0.9) { this.told = this.anger; n.strands.send(); }
    // A flare in the face, or something going off, and it cannot see.
    const fl = c.combat.flares; if (fl < this.flares && f && this.ship.distanceTo(n.at) < 5200) { this.dazzle = 4.5; this.voice.yelp(0.7); c.combat.say('It is dazzled', 'Shoot while it cannot see you.', 'good'); } this.flares = fl;
    n.toHead(this.tow ? this.tow.pos : this.ship, a); const light = clamp(this.dazzle / 3 + this.n.gloom.uBeamK.value / 60 * smoothstep(5000, 1500, a.length()), 0, 1), sleepy = this.awake < 0.02 ? 1 : 1 - this.awake;
    for (const i of [0, 1] as const) { const E = B.eyes[i]!, out = this.eyes[i]!.hull <= 0; E.u.uPupil.value += ((out ? 0.1 : clamp(0.75 - light * 0.75, 0.02, 1) * (0.8 + 0.2 * Math.sin(c.time * 1.3))) - E.u.uPupil.value) * damp(5, dt); const blink = this.lid[i]! > 0 ? 1 : (c.time * 0.17 + i * 0.03) % 1 < 0.03 ? 1 : 0; this.lid[i] = Math.max(0, this.lid[i]! - dt); E.u.uLid.value += (Math.max(sleepy, blink, out ? 0.62 : 0, this.dazzle > 0 ? 0.5 : 0, pale * 0.5, this.soothe * 0.28) - E.u.uLid.value) * damp(blink ? 16 : 3.2, dt); E.u.uEyeHurt.value += ((out ? 1 : 0) - E.u.uEyeHurt.value) * damp(2, dt); E.u.uIris.value.setRGB(1, lerp(lerp(0.62, 0.14, M.x), 0.75, M.z), lerp(lerp(0.16, 0.04, M.x), 0.45, M.z)); B.look(i, a, damp(4, dt)); }
    const suck = this.stage === 'beak' && this.fighting && this.awake >= 1 && !this.grip; this.agape += dt; const open = suck && this.agape % 11 < 6.5; this.suck += ((open ? 1 : 0) - this.suck) * damp(2, dt); B.gape += ((open ? 0.9 + 0.1 * Math.sin(c.time * 9) : this.film?.kind === 'wake' && this.film.t > 2.4 ? 1 : this.anger * 0.12) - B.gape) * damp(4, dt); B.u.uPuff.value += ((this.anger * 0.5 + this.suck * 0.5) - B.u.uPuff.value) * damp(2, dt); B.update();
    if (open && this.agape % 11 < dt * 1.5) { this.voice.roar(0.8); c.combat.say('It is drawing breath', 'Shoot the beak while it is open. Boost away from the pull.', 'bad', 3); }
    // Its bite.
    n.fromHead(b.set(0, 0, 1250), d); this.bite = Math.max(0, this.bite - dt); if (this.suck > 0.5 && this.bite <= 0 && this.ship.distanceTo(d) < 420) { this.bite = 3; this.voice.slap(); b.copy(this.ship).sub(n.at).normalize(); c.flight.vel.copy(b.multiplyScalar(1500)); c.shake(1.3); this.hit(38, n.at); }
  }
  private lid = [0, 0];
  /** Where it hangs, and which way it looks: always between the player and the thing in the middle, unless there is something better to look at. */
  private perch(dt: number, time: number) {
    const n = this.n, film = this.film; if (film?.kind === 'force' && film.t > 5.5) return; const k = this.soothe > 0.5 && this.awake > 0.5; a.copy(this.ship); if (a.lengthSq() < 1) a.set(0, 0, 1); a.normalize();
    if (k) { b.crossVectors(a, UP); if (b.lengthSq() < 0.01) b.set(1, 0, 0); b.normalize(); a.multiplyScalar(0.12).addScaledVector(b, 0.95).addScaledVector(UP, 0.25).normalize(); } else if (this.awake < 0.02) a.copy(this.side);
    const turn = Math.min(1, dt * (k ? 0.5 : 0.75)); if (this.side.dot(a) < -0.95) a.addScaledVector(b.set(a.y, a.z, a.x), 0.4).normalize(); this.side.lerp(a, turn).normalize(); if (this.film?.kind !== 'force') n.at.copy(this.side).multiplyScalar(3050 + 60 * Math.sin(time * 0.3)).addScaledVector(UP, 90 * Math.sin(time * 0.41));
    b.copy(this.tow ? this.tow.pos : this.awake < 0.02 ? n.eggAt : this.film?.kind === 'force' || this.film?.kind === 'kind' ? n.eggAt : this.ship).sub(n.at); if (b.lengthSq() < 1) b.copy(this.side); b.normalize(); if (this.facing.dot(b) < -0.95) this.facing.add(d.set(b.y, b.z, b.x).multiplyScalar(0.3)); this.facing.lerp(b, Math.min(1, dt * 1.1)).normalize(); face(this.facing, n.quat);
  }

  // ------------------------------------------------------------ people to cut loose

  private pause = 0;
  private rescue(dt: number) {
    const n = this.n; if (this.film) return; this.pause -= dt;
    if (!this.ask && this.pause <= 0 && this.far < 40e3 && !this.stolen && this.lurk < 0) {
      // Whoever is nearest to where the player is going to be: on this side of it, not too deep, and not on top of anybody.
      let best: Wreck | null = null, score = Infinity; d.copy(this.ship).normalize(); if (this.far > 17e3) e0.copy(d).multiplyScalar(16.5e3); else e0.copy(this.ship);
      for (const w of n.plan.wrecks) { if (w.loose || w.gone || w.strand < 0 || w.lit > 0.9 || (w.kind !== 'freighter' && w.kind !== 'barge' && w.kind !== 'hauler') || w.s < 2 || w.s > 3.6) continue; const l = w.pos.distanceTo(e0), s = Math.abs(l - (this.saved ? 3800 : 1500)) + Math.max(0, 11e3 - w.pos.length()) * 2; if (s < score && this.open(w)) { score = s; best = w; } }
      if (best) { let crew = 0; while (this.c.has(`cut${crew}`)) crew++; if (crew >= CREWS.length) return; best.lit = 0.89; best.s = Math.min(best.s, 3); n.wrecks.dirty = true; this.ask = { w: best, crew, knots: [], called: false }; const [hz, r] = SIZE[best.kind]; for (let i = 0; i < 3; i++) { const m = this.minds[CROWN + i]!; m.doing = 'hold'; m.t = 0; m.prey = best; m.arm.out = 1; const C = m.coil; C.axis.set(0, 0, 1).applyQuaternion(best.quat); C.at.copy(best.pos).addScaledVector(C.axis, (i - 1) * hz * best.s * 0.56); C.r = r * best.s * 1.25 + 34; C.joints = 23; C.pitch = 13; this.rootNear(m, best.pos, 2100 + i * 300, i); m.arm.coil = C; m.arm.pull = 9; m.arm.lay(); for (let k = 0; k < 70; k++) m.arm.step(0.03, k * 0.03); m.foe.hull = m.foe.hullMax = HULL.knot; m.foe.name = 'Something round the hull'; this.ask.knots.push({ mind: m, w: best }); } }
    }
    const q = this.ask; if (!q) return; if (!q.called && this.far < 33e3) { q.called = true; const C = CREWS[q.crew]!; this.c.shout(`${C.who}, ${C.ship}`, C.call); this.c.audio.blip(); }
    for (const k of q.knots) if (k.mind.doing === 'hold') { k.mind.arm.ease(dt, { anger: 0.25 }); if (Math.random() < dt * 0.4) k.mind.arm.phase += 0.3; }
    if (q.knots.every((k) => k.mind.doing !== 'hold')) this.freed(q.w, q.crew);
  }
  /** Whether there is a side of it that can be seen and shot at from outside. */
  private open(w: Wreck) { const r = SIZE[w.kind][1] * w.s + 150; a.copy(w.pos).normalize(); b.copy(w.pos).addScaledVector(a, r); return !this.n.solid || this.n.solids.ray(b.clone(), a.clone(), 1700) >= 1700; }
  /** Gives an arm somewhere to grow from: a strand near a place, `away` metres off. */
  private rootNear(m: Mind, p: V3, away: number, salt = 0) {
    let best = Infinity; const P = this.n.plan; for (const w of P.wrecks) if (w.strand >= 0 && !w.gone) { const l = w.pos.distanceTo(p), s = Math.abs(l - away) + ((w.seed * 977 + salt * 0.37) % 1) * 900; if (s < best) { best = s; m.arm.root.copy(P.strand(w.strand, w.u, this.n.lie, e0)); } }
    if (best > 5e3) m.arm.root.copy(p).addScaledVector(d.set(0, 0, 0).sub(p).normalize(), away); m.arm.dir.copy(p).sub(m.arm.root).normalize().addScaledVector(e0.set(Math.sin(salt * 2 + 1), Math.cos(salt * 3), Math.sin(salt * 5)), 0.6).normalize();
  }
  private freed(w: Wreck, crew: number) {
    const c = this.c, C = CREWS[crew]!; this.ask = null; this.pause = 6; this.saved++; c.done(`cut${crew}`); w.lit = 1; this.voice.snap(); c.audio.confirm(); c.shout(`${C.who}, ${C.ship}`, C.free); c.pay(1200, `From the crew of the ${C.ship}`);
    // Out by the nearest way, engines first a cough and then a roar.
    const out = V(), nose = V(); let best = -2; for (const m of this.n.plan.mouths) { const k = m.dot(a.copy(w.pos).normalize()); if (k > best) { best = k; out.copy(m); } } out.multiplyScalar(26e3).sub(w.pos).normalize().lerp(a.copy(w.pos).normalize(), 0.5).normalize();
    this.n.loosen(w, V(), 0, (dt, o) => { const want = q0.setFromUnitVectors(nose.set(0, 0, -1), out); w.quat.slerp(want, damp(0.7, dt)); o.vel.lerp(nose.set(0, 0, -1).applyQuaternion(w.quat).multiplyScalar(60 + 90 * o.t), damp(0.8, dt)); if (o.t < 40 || w.pos.distanceTo(this.ship) < 9e3) return o.t < 70; this.n.end(w); return false; });
    if (this.saved === 1) this.scare = 3; else if (this.saved === 2) { this.lurk = 0; } else { this.stage = 'arms'; this.lull = 5; this.beaten = 0; this.voice.roar(0.7); c.shake(0.5); c.announce('It has noticed you', 'The arms are letting go of the wrecks', 5); }
  }
  /** Quietly lets go of one wreck, and takes hold of another that is nearer. */
  private steal(dt: number) {
    const s = this.stolen!, m = this.minds[CROWN + 3]!, was = s.t; s.t += dt; const C = m.coil, hold = (w: Wreck, k: number) => { const [hz, r] = SIZE[w.kind]; C.axis.set(0, 0, 1).applyQuaternion(w.quat); C.at.copy(w.pos).addScaledVector(C.axis, hz * w.s * 0.25); C.r = r * w.s * 1.3 + 40 + k; C.joints = 20; C.pitch = 15; m.arm.coil = C; };
    m.arm.ease(dt, {}); if (s.t < 2) hold(s.from, 0); else if (s.t < 6.5) { m.arm.coil = null; m.arm.pull = 4; m.arm.want.lerpVectors(s.from.pos, s.to.pos, smoothstep(2.6, 6, s.t)).addScaledVector(UP, 420 * Math.sin(Math.PI * smoothstep(2.4, 6.4, s.t))); if (was < 2) { this.voice.creak(1); s.from.lit = 0; this.n.wrecks.dirty = true; } } else { if (was < 6.5) { this.voice.snap(); this.voice.creak(1.2); this.c.shake(0.25); } hold(s.to, 160 * smoothstep(9, 6.5, s.t)); m.arm.pull = 8; s.to.lit = s.t < 11 ? (Math.sin(s.t * 23) > 0 ? 0.8 : 0.15) : 0.13; if (was < 11 && s.t >= 11) this.n.wrecks.dirty = true; }
    if (s.t > 13) { this.stolen = null; m.doing = 'gone'; m.t = 0; m.arm.coil = null; }
  }

  // ------------------------------------------------------------ arms

  /** While it only knows there is somebody: rovers come out of the wrecks. */
  private hunted() {
    if (!this.fighting || this.film) return; const up = this.minds.filter((m, i) => i >= CROWN && m.doing !== 'free' && m.doing !== 'gone').length;
    if (up < (this.beaten > 0 ? 3 : 2) && this.lull < 1 && this.far > 7600 && this.far < 23e3) { const m = this.minds.find((q, i) => i >= CROWN && q.doing === 'free' && q.rest <= 0); if (m) { b.copy(this.vel).multiplyScalar(2).add(this.ship); this.rootNear(m, b, 2300, this.clock); m.arm.out = 0.03; m.arm.lay(); m.doing = 'rest'; m.rest = 2.4; m.t = 0; m.foe.hull = m.foe.hullMax = HULL.rover; m.foe.name = 'An arm'; this.voice.creak(1.2); } }
  }
  private wake() {
    if (this.awake > 0 || this.film || this.far > 7300 || !this.c.flying) return; if (this.stage !== 'head') { this.stage = 'head'; if (this.ask) { for (const k of this.ask.knots) { k.mind.doing = 'gone'; k.mind.t = 0; k.mind.arm.coil = null; } this.ask = null; } } this.stolen = null; this.lurk = -1; this.awake = 0.02; this.lull = 4; this.c.done('met'); this.c.flight.auto = false;
    for (let i = CROWN; i < CROWN + ROVERS; i++) { const m = this.minds[i]!; if (m.doing !== 'free') { m.doing = 'gone'; m.t = 0; m.arm.coil = null; } } if (this.tow || this.given) { this.awake = 1; return; } this.film = { kind: 'wake', t: 0, secs: 6.2 }; this.letGo(false);
  }
  /** Which arms may go for the player now. */
  private pick() {
    if (!this.fighting || this.lull > 0 || this.blowing || this.grip || this.film || this.dazzle > 0 || this.hidden > 0.4 || this.stolen || !this.c.flying) return; const crown = this.stage !== 'arms'; if (crown && (this.awake < 1 || this.ship.distanceTo(this.n.at) > 8200)) return;
    let best: Mind | null = null, score = Infinity; for (let i = crown ? 0 : CROWN; i < (crown ? CROWN : CROWN + ROVERS); i++) { const m = this.minds[i]!; if (m.doing !== 'rest' || m.rest > 0) continue; const l = m.arm.root.distanceTo(this.ship); if (l > m.arm.L * 0.93) continue; const s = l * 0.3 + Math.random() * 2600 + 5200 * smoothstep(0.55, -0.2, a.copy(m.arm.tip).sub(this.ship).normalize().dot(b.set(0, 0, -1).applyQuaternion(this.c.flight.quat))); if (s < score) { score = s; best = m; } }
    if (!best) return; const r = Math.random(), m = best; this.blowing = m; m.t = 0; m.hit = false; m.doing = 'wind'; m.blow = r < 0.34 ? 'sweep' : r < 0.58 ? 'slam' : r < 0.82 ? 'throw' : 'grab';
    m.side.crossVectors(a.copy(this.ship).sub(m.arm.root).normalize(), Math.random() < 0.5 ? UP : b.set(0.6, 0, 0.8)); if (m.side.lengthSq() < 0.01) m.side.set(1, 0, 0); m.side.normalize(); if (Math.random() < 0.5) m.side.negate();
    if (m.blow === 'throw') { m.prey = null; let near = Infinity; for (const w of this.n.plan.wrecks) { if (w.loose || w.gone || w.kind === 'capital' || w.kind === 'broken' || w.kind === 'wheel' || w.kind === 'hulk' || w.kind === 'ribs' || w.lit > 0.88 || SIZE[w.kind][0] * w.s > 480) continue; const l = w.pos.distanceTo(m.arm.root), s = l + 0.4 * w.pos.distanceTo(this.ship); if (l < m.arm.L * 0.8 && s < near && w.pos.distanceTo(this.ship) > 700) { near = s; m.prey = w; } } if (m.prey && !this.flung) m.doing = 'reach'; else m.blow = 'sweep'; }
    if (m.blow === 'grab') m.doing = 'chase'; if (m.doing === 'wind') this.voice.wind(1);
  }
  private free(m: Mind, rest = 2.5) { if (this.blowing === m) { this.blowing = null; this.lull = this.stage === 'beak' ? 1.3 : this.stage === 'arms' ? 2 : 1.7; } m.arm.coil = null; m.prey = null; m.doing = 'rest'; m.rest = rest; m.t = 0; }
  private lead(secs: number, o: V3) { return o.copy(this.ship).addScaledVector(this.vel, secs); }
  private think(m: Mind, dt: number) {
    const A = m.arm, i = this.minds.indexOf(m), crown = i < CROWN, c = this.c, t0 = m.t; m.t += dt; m.rest -= dt; m.sore = Math.max(0, m.sore - dt * 40); if (i === 0) { this.lull -= dt; this.pick(); this.cover(dt); if (this.lurk >= 0) this.lurking(dt); if (this.scare > 0 && (this.scare -= dt) <= 0) this.startle(); }
    const anger = this.anger * (m.doing === 'hold' ? 0.4 : 1); let glow = 0, pale = 0;
    switch (m.doing) {
      case 'free': A.out = Math.max(0, A.out - dt); return;
      case 'hold': A.want.copy(m.coil.at); return;
      case 'gone': A.pull = 3; A.coil = null; A.snake = 0.8; pale = 0.8; if (crown) { A.want.copy(A.root).addScaledVector(A.dir, 2300).addScaledVector(this.facing, -2400); if (m.foe.hull > 0) { m.doing = 'rest'; } } else { A.want.copy(A.root).addScaledVector(A.dir, 900); A.out = Math.max(0, 1 - m.t / 3.4); if (A.out <= 0) { m.doing = 'free'; m.rest = 2; } } break;
      case 'hurt': A.pull = 30; A.snake = 1.6; A.want.copy(A.root).addScaledVector(A.dir, A.L * 0.36).addScaledVector(m.side, 500); if (m.t > 1.5) this.free(m, 3); break;
      case 'rest': {
        A.pull = crown ? 5 : 6; A.snake = 1; A.come.set(0, 0, 0); A.arch = 0.1; if (!crown) A.out = Math.min(1, A.out + dt / 1.8); if (this.pose(m, i, crown, dt)) break;
        const w = c.time * 0.42 + i * 1.9; if (crown && this.awake < 0.02) { A.pull = 4; const C = m.coil; C.at.copy(this.n.eggAt); C.axis.copy(this.side); C.r = EGG + 190; C.joints = 15; C.pitch = 5; A.coil = C; break; } A.coil = null;
        // Spread and waiting, with the ends turning over.
        if (crown) { A.want.copy(A.root).addScaledVector(A.dir, 2300).addScaledVector(this.facing, 900 + 500 * Math.sin(w * 0.7)); } else { a.copy(this.ship).sub(A.root); const l = Math.max(1, a.length()); A.want.copy(A.root).addScaledVector(a, Math.min(l - 700, 2400) / l); if (l > 5600 && this.stage === 'arms') { m.doing = 'gone'; m.t = 0; } }
        A.want.addScaledVector(b.set(Math.sin(w), Math.cos(w * 1.17), Math.sin(w * 0.83 + 1)), 420); break;
      }
      case 'wind': {
        glow = smoothstep(0, 0.9, m.t); A.pull = 26; A.snake = 0.5; this.lead(0.55, a); if (m.blow === 'sweep') A.want.copy(a).addScaledVector(m.side, 1250).addScaledVector(b.copy(A.root).sub(a).normalize(), 350); else { b.crossVectors(m.side, d.copy(a).sub(A.root).normalize()); A.want.copy(a).addScaledVector(b, 1300); m.mark.copy(b); } A.bow.copy(m.side); A.arch = 0.4;
        if (m.t > (this.stage === 'beak' ? 0.95 : 1.2)) { m.doing = 'strike'; m.t = 0; A.arch = 0; this.voice.whip(this.near(A.tip) + 0.3); } break;
      }
      case 'strike': {
        glow = 1; A.pull = 130; A.snake = 0.15; const k = m.t / 0.72; this.lead(0.12, a); if (m.blow === 'sweep') A.want.copy(a).addScaledVector(m.side, lerp(1250, -1500, k)); else A.want.copy(a).addScaledVector(m.mark, lerp(1300, -1300, k));
        if (!m.hit && c.flying) { const g = A.gap(this.ship.x, this.ship.y, this.ship.z, 8); if (g < c.me.radius + 34) { m.hit = true; const v = A.velAt(Math.round(A.near), b); if (v.length() > 60) { this.voice.slap(); c.shake(1.2); c.flight.vel.addScaledVector(v.clampLength(0, 1500), 0.55); c.flight.shake = 1; this.hit(m.blow === 'slam' ? 27 : 21, a.copy(this.ship).addScaledVector(v, -0.05)); } } }
        if (k > 1.15) { if (!m.hit && A.gap(this.ship.x, this.ship.y, this.ship.z, 8) < 260) c.audio.whoosh(1); this.free(m, 1.8 + Math.random() * 2); } break;
      }
      case 'reach': case 'lift': {
        const w = m.prey; if (!w || w.gone) { this.free(m, 1); break; } const C = m.coil; C.axis.set(0, 0, 1).applyQuaternion(w.quat); C.at.copy(w.pos); C.r = SIZE[w.kind][1] * w.s * 1.3 + 30; C.joints = 14; C.pitch = 12;
        if (m.doing === 'reach') { A.pull = 26; if (m.t < 1) { A.coil = null; A.want.copy(w.pos); } else A.coil = C; if (m.t > 1.7) { m.doing = 'lift'; m.t = 0; this.n.loosen(w, STILL, 0.6); this.voice.wind(1); this.voice.creak(1); this.flung = this.n.drifts[this.n.drifts.length - 1]!; this.missile.hull = HULL.thrown; } }
        else {
          // Drawn back, held up where it can be seen, and then let fly at where the ship is going to be.
          glow = smoothstep(0.2, 1.5, m.t); A.coil = C; A.pull = 60; a.copy(this.ship).sub(A.root).normalize(); m.mark.copy(A.root).addScaledVector(a, m.t < 1.4 ? 900 : 2300).addScaledVector(m.side, m.t < 1.4 ? 900 : 200); const o = this.flung; if (!o || o.w !== w) { this.free(m, 1); break; } o.vel.copy(m.mark).sub(w.pos).multiplyScalar(m.t < 1.4 ? 2.2 : 5).clampLength(0, 1600);
          if (m.t > 1.65) { const v = 1150, T = Math.min(5, w.pos.distanceTo(this.ship) / v); this.lead(T * 0.92, a); o.vel.copy(a).sub(w.pos).normalize().multiplyScalar(v); o.spin = 1.6; o.t = 0; this.voice.whip(1); this.free(m, 3); }
        } break;
      }
      case 'chase': {
        glow = 0.45; A.pull = 30 + 8 * m.t; A.snake = 0.3; this.lead(0.35, A.want); A.come.copy(this.vel).normalize().multiplyScalar(0.3); if (t0 < 0.05) c.combat.say('It is reaching for you', 'Boost, or shoot the arm.', 'bad', 2);
        if (m.t > 0.7 && A.tip.distanceTo(this.ship) < c.me.radius + 75) this.seize(m); else if (m.t > 3.8) this.free(m, 2.5); break;
      }
      case 'grip': { glow = 0.25 + 0.25 * Math.sin(c.time * 8); A.pull = 80; A.snake = 0.8; const C = m.coil; C.at.copy(this.ship); C.axis.set(0, 0, 1).applyQuaternion(c.flight.quat); C.r = c.me.radius * 0.8 + 16 + 5 * Math.sin(c.time * 5); C.joints = 11; C.pitch = 9; A.coil = C; this.gripped(dt); break; }
    }
    A.ease(dt, { anger, pale, glow, joy: this.n.beast.mood.z * (crown || this.stage === 'calm' ? 1 : 0.5) });
  }
  /** Where the arms go when it has better things to do than fight. True if it has seen to this one. */
  private pose(m: Mind, i: number, crown: boolean, dt: number): boolean {
    const A = m.arm, n = this.n, c = this.c, film = this.film; if (film?.kind === 'kind' && crown) { A.coil = null; A.pull = 3; A.want.copy(A.root).addScaledVector(A.dir, film.t < 3.2 ? 1500 : 5200).addScaledVector(n.plan.face, film.t < 3.2 ? 0 : 2400); return true; }
    if (film?.kind === 'force' && crown) { if (film.t < 5.5) { const C = m.coil; C.at.copy(n.eggAt); C.axis.copy(this.side); C.r = EGG + 120; C.joints = 16; C.pitch = 10; A.coil = film.t > 1.4 + i * 0.18 ? C : null; A.pull = 8; if (!A.coil) A.want.copy(A.root).addScaledVector(A.dir, 1200); } else if (i % 2) { const C = m.coil; C.at.copy(n.eggAt); C.axis.copy(this.facing); C.r = EGG + 70; C.joints = 15; C.pitch = 8; A.coil = C; A.pull = 60; } else { A.coil = null; A.pull = 40; A.snake = 0.4; A.want.copy(A.root).addScaledVector(this.facing, A.L * 0.97); } return true; }
    if (this.stage === 'calm' && crown) { A.coil = null; A.pull = 3; const w = c.time * 0.25 + i; if (c.has('hatched')) A.want.copy(A.root).addScaledVector(A.dir, 4200).add(b.set(Math.sin(w), Math.cos(w * 0.9), Math.sin(w * 1.3)).multiplyScalar(900)); else { const C = m.coil; C.at.copy(n.eggAt); C.axis.copy(this.side); C.r = EGG + 170; C.joints = 15; C.pitch = 6; A.coil = i < 5 ? C : null; A.want.copy(A.root).addScaledVector(A.dir, 2600); } return true; }
    if (!crown || this.awake < 1 || this.soothe < 0.4) return false;
    // Two of them come and feel at the warm thing on its cable, very lightly. The rest get out of the way.
    A.coil = null; const T = this.tow; if (T && i % 4 === 1 && T.pos.distanceTo(A.root) < 5200) { A.pull = 9; a.copy(A.root).sub(T.pos).normalize(); A.want.copy(T.pos).addScaledVector(a, 130 + 70 * Math.sin(c.time * 1.4 + i)); m.sore = 0; if (Math.random() < dt * 0.25) this.voice.coo(0.35); return true; }
    if (i % 4 === 3) { const C = m.coil; C.at.copy(n.eggAt); C.axis.copy(this.side); C.r = EGG + 200; C.joints = 14; C.pitch = 5; A.coil = C; A.pull = 5; return true; } A.pull = 4; A.want.copy(A.root).addScaledVector(A.dir, 3000).addScaledVector(this.facing, -900); return true;
  }
  /** In a hulk, it cannot get at the ship: it feels round the outside for a while, and gives up. */
  private cover(dt: number) {
    const h = this.fighting && this.n.solid && !this.grip ? this.n.solids.hulk(this.ship) : null; this.hidden = h ? this.hidden + dt : 0; if (!h) return; if (this.hidden > 0.4 && this.hidden - dt <= 0.4) this.c.combat.say('Under cover', 'It cannot reach you in here. Your shield comes back.', 'good', 3);
    if (this.blowing && this.hidden > 0.4 && this.blowing.doing === 'chase') this.free(this.blowing, 2); if (Math.random() < dt * 0.28) { this.voice.tap(); this.c.shake(0.35); }
  }
  private startle() {
    const n = this.n; let to: Wreck | null = null, from: Wreck | null = null, s0 = Infinity; a.set(0, 0, -1).applyQuaternion(this.c.flight.quat); const ok = (w: Wreck) => !w.loose && !w.gone && w.strand >= 0 && (w.kind === 'hauler' || w.kind === 'barge' || w.kind === 'freighter' || w.kind === 'broken');
    for (const w of n.plan.wrecks) if (ok(w)) { b.copy(w.pos).sub(this.ship); const l = b.length(), k = b.dot(a) / Math.max(l, 1), s = Math.abs(l - 1300) + (1 - k) * 2600; if (s < s0) { s0 = s; to = w; } } if (!to) return; s0 = Infinity; for (const w of n.plan.wrecks) if (ok(w) && w !== to) { const s = Math.abs(w.pos.distanceTo(to.pos) - 1500) + (w.pos.distanceTo(this.ship) < 1800 ? 3000 : 0); if (s < s0) { s0 = s; from = w; } } if (!from) return;
    const m = this.minds[CROWN + 3]!; m.doing = 'hold'; this.rootNear(m, to.pos, 2000, 3); m.arm.out = 1; m.arm.lay(); to.lit = 0.85; this.stolen = { from, to, t: 0 }; this.n.wrecks.dirty = true; const o = m.coil; o.at.copy(from.pos); o.axis.set(0, 0, 1).applyQuaternion(from.quat); o.r = SIZE[from.kind][1] * from.s * 1.3 + 40; o.joints = 20; o.pitch = 15; m.arm.coil = o; for (let k = 0; k < 60; k++) m.arm.step(0.03, k * 0.03);
  }
  /** An arm comes up behind the ship, stops, and taps it. */
  private lurking(dt: number) {
    const m = this.minds[CROWN + 3]!, A = m.arm, t0 = this.lurk; this.lurk += dt; const t = this.lurk; if (t0 === 0) { a.set(0, 0, 1).applyQuaternion(this.c.flight.quat).multiplyScalar(2400).add(this.ship); m.doing = 'hold'; this.rootNear(m, a, 300, 1); if (A.root.distanceTo(this.ship) > 3800) A.root.copy(a); A.dir.copy(this.ship).sub(A.root).normalize(); A.out = 0.03; A.coil = null; A.lay(); }
    // Over the shoulder, along the wing, and a look at the nose.
    const s = smoothstep(4.6, 8, t), away = t > 11 ? 700 : 0; a.set(lerp(210, 46, s) + away, lerp(90, 26, s) + away * 0.5, lerp(420, -48, s)).applyQuaternion(this.c.flight.quat); A.ease(dt, {}); A.out = Math.min(1, t / 3); A.pull = 14; A.snake = 0.5; A.coil = null; A.want.copy(this.ship).add(a); if (A.root.distanceTo(this.ship) > 4100) A.root.lerp(this.ship, damp(0.6, dt));
    if (t0 < 4 && t >= 4) this.c.shout(`${NEAR.who}, Second Opinion`, NEAR.line); for (const k of [8.6, 9.3, 9.6]) if (t0 < k && t >= k) { this.voice.tap(); this.c.shake(0.3); } if (t0 < 11 && t >= 11) this.voice.whip(0.4); if (t > 12.2) { m.doing = 'gone'; m.t = 0; this.lurk = -1; }
  }

  // ------------------------------------------------------------ being hit, and being held

  /** Hurts the ship, and never quite finishes it: before that, it is thrown out. */
  private hit(n: number, from: V3) {
    const c = this.c, D = c.deals; if (this.spat > 0 || this.film) return; if (!D.cheats.god && c.combat.shield <= 0 && D.fitout.hull * D.stats.hull - n < 14) { this.spit(); return; } c.hurt(n, a.copy(from).add(c.at));
  }
  private spit() {
    const c = this.c; this.letGo(false); this.spat = 6; this.lull = 5; a.copy(this.ship).normalize(); if (a.lengthSq() < 0.5) a.set(0, 0, 1); let best = -2; for (const m of this.n.plan.mouths) { const k = m.dot(a); if (k > best) { best = k; b.copy(m); } } if (this.tow) { this.tow.state = 'hot'; this.tow = null; }
    const inside = this.awake > 0; c.put(d.copy(b).multiplyScalar(inside ? 10.5e3 : 21.5e3).add(c.at), c.at, 0, true); c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.6); c.combat.shield = c.deals.stats.shield; c.shake(1); this.voice.slap(); c.announce('It threw you clear', 'Your shield is back up. Go in again when you are ready.', 5); for (const m of this.minds) if (m.foe.hull > 0) m.foe.hull = Math.min(m.foe.hullMax, m.foe.hull + m.foe.hullMax * 0.25);
  }
  private seize(m: Mind) { m.doing = 'grip'; m.t = 0; m.foe.name = 'The arm that has you'; this.grip = { m, shake: 0, t: 0, was: 0 }; this.voice.slap(0.8); this.voice.creak(1.5); this.c.shake(1); this.c.flight.auto = false; }
  private letGo(won: boolean) { const g = this.grip; this.grip = null; if (!g) return; g.m.foe.name = 'An arm'; this.free(g.m, 4); if (won) { g.m.doing = 'hurt'; g.m.t = 0; g.m.arm.hurt = 1; this.lull = 2.6; this.voice.yelp(); this.voice.snap(); const f = this.c.flight; f.vel.set(0, 0, -900).applyQuaternion(f.quat); f.shake = 1; this.c.combat.say('Loose', '', 'good'); } }
  private gripped(dt: number) { const g = this.grip; if (!g) return; g.t += dt; const c = this.c; if (c.flight.mode !== 'fly' || !c.flying) { this.letGo(false); return; } if (Math.floor(g.t / 1.4) > Math.floor((g.t - dt) / 1.4)) { this.hit(4, g.m.arm.at(JOINTS - 14, b)); this.voice.creak(1); if (!this.grip) return; } if (g.shake >= 1) this.letGo(true); else if (g.t > 13) { this.letGo(false); b.copy(this.ship).normalize(); c.flight.vel.copy(b.multiplyScalar(1600)); this.voice.whip(1); c.shake(1.2); this.hit(16, this.n.at); } }
  steer(dt: number, inp: FlightInput, f: Flight): boolean {
    if (this.film) { f.vel.multiplyScalar(Math.exp(-1.6 * dt)); f.pos.addScaledVector(f.vel, dt); f.throttle = Math.min(f.throttle, 0.2); return true; }
    const g = this.grip; if (!g) return false;
    // Rolling works. Rolling the other way straight after works better.
    if (inp.roll) { g.shake += dt * 0.14; if (g.was && Math.sign(inp.roll) !== g.was) g.shake += 0.08; g.was = Math.sign(inp.roll); } if (inp.boost) g.shake += dt * 0.13; g.shake = Math.max(0, g.shake - dt * 0.03); if (inp.roll && inp.boost && Math.random() < dt * 5) this.c.shake(0.15);
    a.copy(this.n.at).sub(this.ship); const l = a.length(); a.multiplyScalar(1 / Math.max(l, 1)); f.vel.lerp(a.multiplyScalar(l > 1900 ? 230 : 0), damp(1.5, dt)); f.pos.addScaledVector(f.vel, dt); b.set(Math.sin(this.c.time * 3.1), Math.sin(this.c.time * 4.3), Math.sin(this.c.time * 3.7)).multiplyScalar(14 * (1 + g.shake)); f.pos.addScaledVector(b, dt); const w = 0.5; f.quat.multiply(q0.setFromAxisAngle(b.set(0, 0, 1), inp.roll * 2.6 * dt)).multiply(q0.setFromAxisAngle(b.set(1, 0, 0), -inp.y * w * dt)).multiply(q0.setFromAxisAngle(b.set(0, 1, 0), -inp.x * w * dt)).normalize(); f.throttle = 0.6; return true;
  }
  push(p: V3, _v: V3, o: V3): V3 { if (this.suck > 0.02 && !this.grip) { this.n.fromHead(a.set(0, 0, 1200), b); a.copy(b).sub(p).add(this.c.at); const l = Math.max(a.length(), 200); if (l < 7000) o.addScaledVector(a, (this.suck * 520 * smoothstep(7000, 2500, l)) / l); } return o; }
  /** The wreck that has been thrown, on its way. */
  private thrown() {
    const o = this.flung; if (!o) return; const w = o.w, r = SIZE[w.kind][1] * w.s, [hz] = SIZE[w.kind]; this.missile.pos.copy(w.pos).add(this.c.at); this.missile.vel.copy(o.vel); this.missile.radius = Math.max(60, hz * w.s * 0.5); if (this.blowing?.prey === w && this.blowing.doing === 'lift') return;
    a.set(0, 0, 1).applyQuaternion(w.quat); b.copy(this.ship).sub(w.pos); const t = clamp(b.dot(a), -hz * w.s, hz * w.s), g = b.addScaledVector(a, -t).length() - r - this.c.me.radius; if (g < 12 && this.c.flying) { this.burst(w, 24); this.c.shake(1.4); this.c.flight.vel.addScaledVector(o.vel, 0.4); this.hit(30, w.pos); return; }
    if (g < 260 && o.t > 0.4 && !o.step) { o.step = () => true; this.c.audio.whoosh(1); } if (o.t > 6 || this.missile.hull <= 0) { if (this.missile.hull <= 0) this.burst(w, 34); else o.step = (_dt, q) => { q.vel.multiplyScalar(Math.exp(-0.2 * _dt)); return true; }; this.flung = null; }
  }
  private burst(w: Wreck, size: number) { const c = this.c; c.ord.explode(a.copy(w.pos).add(c.at).clone(), STILL.clone(), size * 2.4); this.n.flash(w.pos, 900, 60, 26, 8); this.n.end(w); if (this.flung?.w === w) this.flung = null; }

  // ------------------------------------------------------------ things to shoot

  private marks() {
    const L = this.list, n = this.n, at = this.c.at; L.length = 0; this.ghosts.clear(); if (this.grip) this.ghosts.add(this.grip.m.arm); if (this.soothe > 0.5 && this.stage !== 'arms') for (let i = 0; i < CROWN; i++) this.ghosts.add(n.arms[i]!); if (this.lurk >= 0 || this.race) this.ghosts.add(n.arms[CROWN + 3]!); if (this.race) for (let i = 0; i < 3; i++) this.ghosts.add(n.arms[CROWN + i]!); if (this.stage === 'calm' || this.stage === 'end') return;
    if (this.far > 45e3) return; const close = !this.ask || this.ask.w.pos.distanceTo(this.ship) < 7000, look = d.set(0, 0, -1).applyQuaternion(this.c.flight.quat), soothed = this.soothe > 0.5;
    for (let i = 0; i < this.minds.length; i++) { const m = this.minds[i]!, held = m.doing === 'hold' && this.ask?.knots.some((k) => k.mind === m); if (m.foe.hull <= 0 || m.arm.out < 0.4 || (i < CROWN ? this.awake < 1 || this.film : m.doing === 'gone' || m.doing === 'free' || (m.doing === 'hold' && (!held || !close)))) continue; this.spot(m, look, held ? JOINTS - 20 : i < CROWN ? 9 : 6); m.foe.hostile = !soothed || !!held; m.foe.radius = held ? 170 : 520; L.push(m.foe); }
    if (this.awake >= 1 && (this.stage === 'head' || this.stage === 'beak') && !this.film) {
      for (const i of [0, 1] as const) { const f = this.eyes[i]!; if (f.hull <= 0) continue; n.fromHead(a.copy(n.beast.eyes[i]!.at), f.pos).add(at); f.hostile = !soothed; L.push(f); }
      if (this.stage === 'beak') { n.fromHead(a.set(0, 0, 1010), this.beak.pos).add(at); this.beak.hostile = !soothed && this.suck > 0.3; if (this.beak.hull > 0) L.push(this.beak); }
    }
    if (this.flung && this.missile.hull > 0) L.push(this.missile);
  }
  /** The part of an arm that is nearest the sights is the part to aim at. */
  private spot(m: Mind, look: V3, from: number) {
    let best = -9, at = from; const held = m.doing === 'hold'; for (let j = from; j < JOINTS - 1; j += 2) { m.arm.at(j, a).sub(this.ship); const l = Math.max(1, a.length()); let k = a.dot(look) / l - l / 26e3; if (held && l < 4000 && this.n.ray(b.copy(this.ship), a.multiplyScalar(1 / l), l) < l - m.arm.thick - 40) k -= 3; if (k > best) { best = k; at = j; } } m.arm.at(at, a); b.copy(m.foe.pos).sub(this.c.at); if (b.distanceToSquared(a) > 1500 ** 2) b.copy(a); else b.lerp(a, 0.25); m.foe.pos.copy(b).add(this.c.at); m.arm.velAt(at, m.foe.vel).clampLength(0, 900);
  }
  foes() { return this.list; }
  struck(id: string, damage: number, at: V3, shot: Shot, mine: boolean) {
    void shot; const n = this.n, c = this.c, what = id.slice(12); if (this.soothe > 0.3 && mine && !what.startsWith('thrown') && !(this.stage === 'cut')) this.upset();
    if (what === 'thrown') { this.missile.hull -= damage; return; }
    if (what.startsWith('eye')) { const i = +what.slice(3) as 0 | 1, f = this.eyes[i]!; if (n.beast.eyes[i]!.u.uLid.value > 0.75) damage *= 0.25; const was = f.hull; f.hull = Math.max(0, f.hull - damage); n.beast.mood.w = Math.min(1, n.beast.mood.w + 0.3); if (Math.floor(was / 140) !== Math.floor(f.hull / 140)) { this.lid[i] = 1.1; this.voice.yelp(0.8); } if (f.hull <= 0 && was > 0) { this.voice.roar(); c.shake(0.8); n.flash(a.copy(at).sub(c.at), 900, 40, 30, 10); if (this.eyes.every((q) => q.hull <= 0)) { this.stage = 'beak'; this.agape = 8; this.lull = 2; c.announce('It cannot see', 'Shoot the beak when it opens', 5); } else c.combat.say('One eye shut', 'Now the other one.', 'good', 3); } return; }
    if (what === 'beak') { this.beak.hull = Math.max(0, this.beak.hull - damage * (this.suck > 0.3 ? 1 : 0.3)); n.beast.mood.w = Math.min(1, n.beast.mood.w + 0.25); if (this.beak.hull <= 0) this.beatenOff(); return; }
    const m = this.minds.find((q) => q.foe.id === id); if (!m) return; const f = m.foe, was = f.hull; f.hull = Math.max(0, f.hull - damage); m.arm.hurt = Math.min(1, m.arm.hurt + 0.12 + damage / 160); m.sore += damage;
    if (m.doing === 'hold') { if (f.hull <= 0 && was > 0) { m.doing = 'gone'; m.t = 0; m.arm.coil = null; this.voice.snap(); this.voice.yelp(0.6); c.shake(0.3); } return; }
    if (f.hull <= 0 && was > 0) { if (this.grip?.m === m) this.letGo(true); if (this.blowing === m) this.free(m); m.doing = 'gone'; m.t = 0; m.arm.coil = null; this.voice.yelp(); c.shake(0.4); if (this.stage === 'arms' && ++this.beaten >= 4) { this.stage = 'head'; this.lull = 3; this.voice.roar(0.8); c.announce('The arms have pulled back', 'Follow the lights to the middle', 5); } return; }
    if (this.grip?.m === m) { this.grip.shake += damage / 150; return; }
    // Hurt enough in the middle of a swing, it thinks better of it.
    if (m.sore > (m.blow === 'grab' ? 60 : 95) && (m.doing === 'wind' || m.doing === 'chase' || m.doing === 'reach')) { m.sore = 0; this.free(m, 3); m.doing = 'hurt'; m.t = 0; this.voice.yelp(0.7); c.combat.say('It flinched', '', 'good'); }
  }
  /** It was calm, and somebody shot it. */
  private upset() { if (this.sulk > 0) { this.sulk = 9; return; } this.sulk = 9; this.voice.roar(0.7); this.c.combat.say('You have made it angry again', 'It calms down if you stop shooting.', 'bad', 4); }
  wall(from: V3, dir: V3, range: number) { if (this.far > 60e3) return Infinity;
    // Nobody has to work out which bit of a wreck is in the way of what is holding it: a shot on its way there from near by arrives.
    const held = this.stage === 'cut' && this.ask ? this.c.combat.foe : null; if (held && held.hull > 0) { b.copy(held.pos).sub(this.c.flight.pos); const l = b.length(); e0.copy(from).sub(this.c.flight.pos); const k = e0.dot(b) / l; if (l < 2200 && k > -40 && k < l + 40 && e0.lengthSq() - k * k < 45 ** 2) return Infinity; }
    a.copy(from).sub(this.c.at); const p = e0.copy(a); if (p.lengthSq() > 45e3 ** 2) return Infinity; let t = this.n.ray(p, dir, range); for (const o of this.n.cores) if (o.state === 'hot') { b.copy(o.pos).sub(p); const k = b.dot(dir); if (k > 0 && k - 20 < Math.min(t, range) && b.addScaledVector(dir, -k).length() < 34) t = Math.max(0, k - 20); } return t; }
  chipped(at: V3, _dir: V3, shot: Shot) {
    const p = V().copy(at).sub(this.c.at); this.c.ord.hullHit(at, STILL, Math.min(6, 1 + shot.damage / 40)); if (shot.by !== 'player') return;
    for (const o of this.n.cores) if (o.state === 'hot' && o.pos.distanceTo(p) < 60) { this.erupt(o); return; }
    if (this.n.head(p) < 80 && this.awake > 0) { this.n.beast.mood.w = Math.min(0.6, this.n.beast.mood.w + 0.1); if (this.soothe > 0.3) this.upset(); }
  }
  /** A warm reactor, shot. Everything near it is sorry. */
  private erupt(o: Core) {
    const c = this.c, n = this.n; o.state = 'spent'; if (o.host) { n.end(o.host); o.host = null; } const p = o.pos; c.ord.explode(a.copy(p).add(c.at).clone(), STILL.clone(), 260); c.ord.reactor(b.copy(p).add(c.at).clone(), STILL.clone(), 190); n.flash(p, 2600, 160, 120, 90); c.shake(1.2); this.voice.slap(); this.voice.roar(0.6);
    for (const m of this.minds) if (m.arm.out > 0.4 && m.foe.hull > 0 && m.doing !== 'hold' && m.arm.gap(p.x, p.y, p.z) < 1500) { this.struck(m.foe.id, 330, a.copy(p).add(c.at), null as never, false); if (m.foe.hull > 0) { this.free(m, 4); m.doing = 'hurt'; m.t = 0; } } if (n.at.distanceTo(p) < 4200 && this.awake >= 1) { this.dazzle = 6; for (const i of [0, 1] as const) if (this.eyes[i]!.hull > 0) this.struck(this.eyes[i]!.id, 240, a.copy(p).add(c.at), null as never, false); if (this.stage === 'beak') this.struck(this.beak.id, 420, a.copy(p).add(c.at), null as never, false); c.combat.say('The blast has blinded it for a moment', '', 'good', 3); } if (this.soothe > 0.3 && this.stage !== 'calm') this.upset(); const l = this.ship.distanceTo(p); if (l < 700) this.hit(lerp(34, 8, l / 700), p);
  }

  // ------------------------------------------------------------ the other way

  private hotNear(): Core | null { let best: Core | null = null, s = 520; for (const o of this.n.cores) if (o.state === 'hot') { const l = o.pos.distanceTo(this.ship); if (l < s) { s = l; best = o; } } return best; }
  act() {
    if (!this.c.flying || this.film || this.grip) return null; if (this.tow) return this.ship.length() < 2300 && this.n.eggOn ? { label: 'Put the reactor by the egg', do: () => this.give() } : { label: 'Let go of the reactor', do: () => { this.tow!.state = 'hot'; this.tow!.vel.set(0, 0, 0); this.tow = null; this.c.audio.scoop(); } };
    if (this.n.eggOn && this.given < NEED && this.stage !== 'end') { const o = this.hotNear(); if (o) return { label: 'Take the reactor in tow', do: () => this.take(o) }; } if (this.c.has('hatched') && !this.race && this.n.solid && this.n.babyAt.distanceTo(this.ship) < 1500) return { label: 'Race the little one', do: () => this.start() }; return null;
  }
  private take(o: Core) { if (o.host) { o.host.lit = 0.2; o.host = null; this.n.wrecks.dirty = true; } o.state = 'towed'; o.vel.copy(this.vel); this.tow = o; this.c.audio.scoop(); this.voice.creak(0.8); if (this.grip) this.letGo(false); if (this.blowing) this.free(this.blowing, 3); this.sulk = 0; if (this.stage !== 'calm' && this.stage !== 'cut' && !this.c.has('towed')) { this.c.done('towed'); this.lateSay = 2.2; } }
  private lateSay = 0;
  private towing(dt: number) {
    if (this.lateSay > 0 && (this.lateSay -= dt) <= 0) { this.c.say(TOW); this.voice.coo(0.8); } const T = this.tow; if (T) { a.set(0, -8, 95).applyQuaternion(this.c.flight.quat).add(this.ship); b.copy(a).sub(T.pos); T.vel.lerp(b.multiplyScalar(3.4).add(this.vel), damp(7, dt)); T.pos.addScaledVector(T.vel, dt); if (T.pos.distanceTo(this.ship) > 900) T.pos.copy(a); if (this.c.flight.mode === 'pulse') { T.state = 'hot'; T.vel.set(0, 0, 0); this.tow = null; } }
    let n = 0; for (const o of this.n.cores) { if (o.state === 'going') { o.t += dt; const k = (n + this.given) * 2.1; a.set(Math.cos(k), Math.sin(k * 1.3) * 0.6, Math.sin(k)).normalize().multiplyScalar(EGG + 70).add(this.n.eggAt); o.pos.lerp(a, damp(1.3, dt)); if (o.t > 2.6) { o.state = 'given'; this.warmed(); } } if (o.state === 'given' && this.n.eggOn) { const k = n * 2.1 + this.c.time * 0.12; o.pos.set(Math.cos(k), 0.35 * Math.sin(k * 2 + n), Math.sin(k)).normalize().multiplyScalar(EGG + 70).add(this.n.eggAt); } n++; }
  }
  private give() { const T = this.tow; if (!T) return; T.state = 'going'; T.t = 0; this.tow = null; this.c.audio.scoop(); }
  private warmed() {
    const c = this.c; this.given++; c.setBest('warm', this.given); this.heat(); this.soothe = Math.max(this.soothe, 0.6); this.n.egg.u.uKick.value = 1.6; this.voice.warm(this.given); this.voice.coo(1, 1 + 0.12 * this.given); this.n.flash(this.n.eggAt, 1600, 26, 12, 4); this.n.gloom.uWave.value.set(300, 0.5);
    if (this.given >= NEED) { this.film = { kind: 'kind', t: 0, secs: 17 }; this.stage = 'end'; this.letGo(false);
      // From where the egg can be seen, whatever has drifted in front of it.
      for (let k = 0; k < 12; k++) { this.round = k * 0.52; this.stand(1, 0.5, 0.5 + this.round, b); let room = 1e9; const way = b.clone(); for (let l = 500; l <= 2300; l += 150) room = Math.min(room, this.n.solids.gap(d.copy(way).multiplyScalar(l))); if (room > 190) break; } return; } if (this.given === 1) { c.shout(AFTER.first.who, AFTER.first.line); for (let i = 0; i < CROWN; i++) if (this.minds[i]!.foe.hull > 0) this.free(this.minds[i]!, 2); } else c.say('The egg is warmer', 'One more reactor should do it.');
  }

  // ------------------------------------------------------------ how it ends

  private beatenOff() { this.stage = 'end'; this.letGo(false); if (this.flung) this.flung = null; for (const m of this.minds) { m.arm.coil = null; m.prey = null; m.doing = this.minds.indexOf(m) < CROWN ? 'rest' : 'gone'; m.t = 0; m.foe.hull = Math.max(m.foe.hull, 1); } this.blowing = null; this.film = { kind: 'force', t: 0, secs: 15 }; b.copy(this.n.eggAt).sub(this.n.at).normalize(); d.crossVectors(b, UP).normalize(); this.eye0.copy(this.n.at).addScaledVector(b, 3000).addScaledVector(d, 2300).addScaledVector(UP, 900); this.eye1.crossVectors(this.n.at, UP).normalize().multiplyScalar(30e3).addScaledVector(UP, 9e3); this.voice.roar(1.2); this.c.shake(1.5); if (this.tow) { this.tow.state = 'hot'; this.tow = null; } }
  private skip() { const i = this.c.input; const y = i.pressed('Space', 'Enter'); if (y) i.eat('Space', 'Enter'); return y; }
  private roll(dt: number) {
    const F = this.film!, n = this.n, c = this.c, t0 = F.t; F.t += dt; const t = F.t, past = (s: number) => t0 < s && t >= s; if (!this.hurry && t > 0.8 && this.skip()) { this.hurry = true; while (this.film) this.roll(0.1); this.hurry = false; return; }
    if (F.kind === 'wake') { this.awake = Math.max(0.02, smoothstep(0.8, 2.2, t)); if (past(0.1)) this.voice.creak(1.4); if (past(2.3)) { this.voice.roar(1.1); c.shake(1); n.beast.mood.w = 0.6; } if (t >= F.secs) { this.awake = 1; this.film = null; this.c.announce('The thing in the Tangle', 'Blind it, or find out what it is keeping', 5); } return; }
    if (F.kind === 'force') {
      const M = n.murk; if (past(0.6)) { this.voice.yelp(1.4); } if (past(2.6)) { this.voice.coo(0.9, 0.8); c.shake(0.4); } if (past(4)) { n.shift('loose', 10); this.voice.creak(2); this.voice.slap(0.8); this.wreckLights(); }
      if (past(5.4)) { this.voice.whip(1.2); this.voice.roar(0.6); M.u.uInk.value.set(n.at.x, n.at.y, n.at.z, 300); this.facing.copy(n.at).normalize().negate(); face(this.facing, n.quat); }
      // What was still hot in the hulks goes up, one after another, once nobody is holding it.
      n.cores.forEach((o, i) => { if (o.state === 'hot' && past(6.2 + i * 0.75)) { o.state = 'spent'; if (o.host) { n.end(o.host); o.host = null; } c.ord.explode(a.copy(o.pos).add(c.at).clone(), STILL.clone(), 420); c.ord.reactor(b.copy(o.pos).add(c.at).clone(), STILL.clone(), 320); n.flash(o.pos, 3000, 46, 30, 18); c.shake(0.5); this.voice.slap(0.7); } });
      if (t > 5.4) { const s = t - 5.4; M.u.uInk.value.w = 700 + 5600 * (1 - Math.exp(-s * 0.6)); M.u.uInkK.value = smoothstep(0, 0.4, s) * smoothstep(9.5, 4, s); a.copy(this.facing).negate(); n.at.addScaledVector(a, dt * Math.min(5200, 260 * s * s * (0.75 + 0.25 * Math.sin(s * 4)))); this.n.fromHead(b.set(0, -200, 2000), n.eggAt); }
      if (t >= F.secs && this.film) { this.film = null; this.gone(); } return;
    }
    // Kind.
    if (past(0.4)) this.voice.beat(1, 1); if (t < 3.2) { n.egg.u.uCrack.value = smoothstep(0.6, 3, t); n.egg.u.uKick.value = Math.max(n.egg.u.uKick.value, 0.5 + 0.5 * Math.sin(t * 14)); n.heat = 1.5 + t * 0.3; }
    if (past(3.2)) { n.eggOn = false; n.baby = true; n.babyAt.copy(n.eggAt); this.babyV.copy(n.plan.face).multiplyScalar(300); for (let i = CROWN + ROVERS; i < n.arms.length; i++) { n.arms[i]!.out = 1; } n.babyQuat.copy(n.quat); n.stance(); for (let i = CROWN + ROVERS; i < n.arms.length; i++) n.arms[i]!.lay(); n.flash(n.eggAt, 3200, 90, 60, 34); this.voice.squeak(); this.voice.bloom(); c.ord.blast(a.copy(n.eggAt).add(c.at).clone(), STILL.clone(), 60, 0.6); for (const o of n.cores) if (o.state === 'given') o.state = 'spent'; n.gloom.uWave.value.set(100, 1.6); }
    if (past(5)) { n.shift('flower', 9); this.voice.coo(1.4, 1.3); this.wreckLights(); } if (past(6.5)) this.voice.squeak(); if (past(9)) this.voice.squeak(); if (t >= F.secs) { this.film = null; this.hatched(); }
  }
  /** Where the end of it is watched from: near, and then a long way off. */ private eye0 = V(); private eye1 = V();
  private hurry = false;
  /** Everybody who still has an engine starts it. */
  private wreckLights() { const n = this.n; let k = 0; for (const w of n.plan.wrecks) { if (w.loose || w.gone || w.kind === 'ribs' || w.kind === 'broken' || w.kind === 'wheel' || w.kind === 'hulk' || w.lit < 0.12 || k >= 40) continue; w.lit = 1; k++; const out = V().copy(w.pos).normalize(), t1 = 2 + k * 0.35, nose = V(); n.loosen(w, V(), 0, (dt, o) => { if (o.t < t1) return true; w.quat.slerp(q0.setFromUnitVectors(nose.set(0, 0, -1), out), damp(0.5, dt)); o.vel.lerp(nose.set(0, 0, -1).applyQuaternion(w.quat).multiplyScalar(Math.min(1500, 80 * (o.t - t1))), damp(0.7, dt)); if (w.pos.lengthSq() < 60e3 ** 2 && o.t < 90) return true; n.end(w); return false; }); } }
  private gone() { const c = this.c, n = this.n; n.here = false; n.eggOn = false; n.murk.u.uInkK.value = 0; this.stage = 'calm'; this.given = 0; c.setBest('warm', 0); c.done('force'); c.finish(); c.pay(9000, 'From everybody who got away'); c.shout(AFTER.force.who, AFTER.force.line); }
  private hatched() { const c = this.c, first = !c.has('over'); c.done('hatched'); this.stage = 'calm'; c.finish(); a.copy(this.n.plan.face).multiplyScalar(17e3); this.greet = 3; c.put(b.copy(a).add(c.at).clone(), c.at, 60, true); c.pay(first ? 12000 : 6000, 'From everybody who got away'); this.lateLine = 7; c.shout(AFTER.kind.who, AFTER.kind.line); this.play = 0; }
  private lateLine = 0;
  /** Afterwards. */
  private quiet(dt: number) {
    const c = this.c; if (this.lateLine > 0 && (this.lateLine -= dt) <= 0) c.shout(AFTER.many.who, AFTER.many.line);
    if (c.has('back') && !c.has('hatched') && this.far < 40e3 && this.n.here && !c.has('asked')) { c.done('asked'); c.shout(AFTER.back.who, AFTER.back.line); }
  }
  private infant(dt: number) {
    const n = this.n, c = this.c, v = this.babyV; this.play += dt; if (this.greet > 0) { this.greet -= dt; if (n.babyAt.distanceTo(this.ship) > 2500) n.babyAt.copy(this.ship).multiplyScalar(0.93); } const filming = !!this.film; let want = a; const close = this.far < 24e3 && c.flying;
    if (this.race?.on) { const g = this.race.gates[Math.min(this.race.i + 1, this.race.gates.length - 1)]!; want.copy(g.p); } else if (filming) want.copy(n.plan.face).multiplyScalar(900 + 160 * this.play).add(b.set(Math.sin(this.play * 2), Math.cos(this.play * 1.6), Math.sin(this.play * 1.3)).multiplyScalar(420)); else if (close) { const t = c.time * 0.5; b.set(Math.sin(t) * 300, 70 + 90 * Math.sin(t * 1.7), -430 + 160 * Math.cos(t * 0.8)).applyQuaternion(c.flight.quat); want.copy(this.ship).addScaledVector(this.vel, 0.5).add(b); } else want.copy(n.at).add(b.set(Math.sin(c.time * 0.2) * 1900, 1500, Math.cos(c.time * 0.2) * 1900));
    b.copy(want).sub(n.babyAt); const l = Math.max(1, b.length()), top = this.race?.on ? 2600 : l > 9000 ? 6000 : 1900; b.multiplyScalar(Math.min(top, l * 1.3) / l); const puff = 0.6 + 0.7 * Math.max(0, Math.sin(c.time * 5)); v.lerp(b, damp(1.5 * puff, dt)); n.babyAt.addScaledVector(v, dt); if (n.k >= 1) { const g = n.babyAt.distanceTo(n.at) - 2600; if (g < 0 && !filming) n.babyAt.addScaledVector(b.copy(n.babyAt).sub(n.at).normalize(), Math.min(-g, 900 * dt)); }
    // It swims backwards, as they do, so that it can go on looking at whoever it likes.
    b.copy(v).negate(); if (b.lengthSq() < 60 ** 2) b.copy(this.ship).sub(n.babyAt); if (b.lengthSq() > 1) { face(b.normalize(), q0); n.babyQuat.slerp(q0, damp(2.6, dt)); } n.small.u.uPuff.value = puff * 0.7;
    for (let i = 0; i < CROWN; i++) { const A = n.arms[CROWN + ROVERS + i]!, w = c.time * 3 + i * 0.8; A.pull = 26; A.snake = 0.8; A.want.copy(A.root).addScaledVector(A.dir, 200 + 60 * Math.sin(w)).addScaledVector(v, -0.12); A.ease(dt, { joy: 1 }); }
    n.toHead(this.ship, d); b.copy(this.ship).sub(n.babyAt).applyQuaternion(q0.copy(n.babyQuat).invert()).multiplyScalar(1 / SMALL); for (const i of [0, 1] as const) { n.small.look(i, b, damp(6, dt)); n.small.eyes[i]!.u.uPupil.value = 0.85; n.small.eyes[i]!.u.uLid.value = (c.time * 0.31 + 0.2) % 1 < 0.05 ? 1 : 0; } if (Math.random() < dt * 0.16 && l < 3000) this.voice.squeak();
  }

  // ------------------------------------------------------------ a race with somebody who does not mind losing

  private start() {
    const P = this.n.plan, gates: { p: V3; n: V3; from: V3 }[] = [], N = 19; let first = 0, s = Infinity; const at = (k: number) => P.strand((k % N) * 3, 0.46, 'flower', V()); for (let k = 0; k < N; k++) { const l = at(k).distanceTo(this.ship); if (l < s) { s = l; first = k; } } for (let k = 1; k <= 14; k++) { const from = at(first + k), up = P.face; gates.push({ from, p: from.clone().addScaledVector(up, 560 + 260 * Math.sin(k * 1.9)), n: V() }); } for (let i = 0; i < gates.length; i++) gates[i]!.n.copy(gates[Math.min(i + 1, gates.length - 1)]!.p).sub(gates[Math.max(0, i - 1)]!.p).normalize();
    this.race = { on: true, i: 0, t: 0, gates, miss: 0 }; this.c.announce('Through the hoops', 'It holds them up for you', 3); this.voice.squeak(); for (let i = 0; i < 3; i++) { const m = this.minds[CROWN + i]!; m.doing = 'hold'; m.arm.out = 0.05; m.prey = null; m.t = i - 3; }
  }
  private racing(dt: number) {
    const R = this.race!, c = this.c; R.t += dt; const g = R.gates[R.i]; for (let i = 0; i < 3; i++) { const m = this.minds[CROWN + i]!, k = R.i + ((i - (R.i % 3) + 3) % 3), G = R.gates[k]; m.arm.ease(dt, { joy: 1, glow: k === R.i ? 0.6 : 0 }); if (!G) { m.arm.out = Math.max(0, m.arm.out - dt); continue; } if (m.t !== k) { m.t = k; m.arm.root.copy(G.from); m.arm.dir.copy(G.p).sub(G.from).normalize(); m.arm.out = 0.3; m.arm.lay(); } m.arm.out = Math.min(1, m.arm.out + dt * 2); const C = m.coil; C.at.copy(G.p); C.axis.copy(G.n); C.r = 300; C.joints = 24; C.pitch = 4; m.arm.coil = C; m.arm.pull = 34; m.arm.snake = 0.4; }
    if (!g) return; if (this.lamps !== R.i) this.light(R.gates, R.i); a.copy(this.ship).sub(g.p); const along = a.dot(g.n), off = a.addScaledVector(g.n, -along).length(); if (along > 0 && off < 1500) { if (off < 330) { this.voice.gate(R.i); c.shake(0.2); c.audio.whoosh(0.7); } else { R.miss++; c.combat.say('Missed one', 'Two seconds added.', 'bad'); this.c.audio.deny(); } R.i++; }
    if (R.i >= R.gates.length) { const t = R.t + R.miss * 2, was = c.best('hoops'); this.stopRace(); if (was === null || t < was) { c.setBest('hoops', t); c.announce(`${t.toFixed(1)} seconds`, was === null ? 'Your first time round. Try to beat it.' : 'Your best yet', 5); c.audio.discover(); if (was === null) c.pay(1500, 'Found in the little one’s collection'); } else c.announce(`${t.toFixed(1)} seconds`, `Your best is ${was.toFixed(1)}`, 5); this.voice.squeak(); } else if (R.t > 240 || this.far > 45e3) { this.stopRace(); c.say('The race is off', 'Press L near the little one to try again.'); }
  }
  private lamps = -1;
  /** Lamps round this hoop, and dimmer ones round the next. */
  private light(gates: { p: V3; n: V3 }[], i: number) { this.lamps = i; const L = this.n.extra; L.length = 0; for (const [k, n, s, r, g, b2] of [[i, 16, 105, 2.6, 1.6, 0.5], [i + 1, 10, 80, 0.35, 0.8, 1.2]] as const) { const G = gates[k]; if (!G) continue; a.set(0, 1, 0).cross(G.n); if (a.lengthSq() < 0.01) a.set(1, 0, 0); a.normalize(); b.crossVectors(G.n, a); for (let j = 0; j < n; j++) { const t = (j / n) * Math.PI * 2; L.push({ p: G.p.clone().addScaledVector(a, Math.cos(t) * 300).addScaledVector(b, Math.sin(t) * 300), size: s, r, g, b: b2 }); } } }
  private stopRace() { this.race = null; this.lamps = -1; this.n.extra.length = 0; for (let i = 0; i < 3; i++) { const m = this.minds[CROWN + i]!; m.doing = 'free'; m.rest = 1; m.arm.coil = null; } }

  // ------------------------------------------------------------ what the game asks

  /** So far out from the middle, so much towards the way the nest faces, and so far round. Leaves which way is up for that in `d`. */
  private stand(r: number, lift: number, th: number, o: V3) { const f = this.n.plan.face; d.set(-f.y, f.z, f.x).addScaledVector(f, -d.dot(f)).normalize(); a.crossVectors(f, d); const s = Math.sqrt(1 - lift * lift); return o.copy(f).multiplyScalar(lift).addScaledVector(d, Math.cos(th) * s).addScaledVector(a, Math.sin(th) * s).multiplyScalar(r); }
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    const F = this.film, n = this.n; if (!F) { if (this.grip) { b.set(0, 0, 1).applyQuaternion(quat); pos.addScaledVector(b, 130).addScaledVector(d.set(0, 1, 0).applyQuaternion(quat), 45); return 66; }
      // Never from inside an arm.
      if (this.far < 24e3) for (const m of this.minds) { if (m.arm.out < 0.4) continue; e0.copy(pos).sub(this.c.at); const g = m.arm.gap(e0.x, e0.y, e0.z); if (g < 34) { m.arm.at(Math.round(m.arm.near), a); pos.addScaledVector(e0.sub(a).normalize(), 34 - g); } }
      if (n.here && this.far < 9e3) { e0.copy(pos).sub(this.c.at); const g = n.head(e0); if (g < 40) { n.fromHead(a.set(0, 80, clamp(n.toHead(e0, b).z, -2000, 500)), a); pos.addScaledVector(e0.sub(a).normalize(), 40 - g); } } return null; }
    if (F.kind === 'wake') { const k = smoothstep(0, 1.1, F.t) * smoothstep(F.secs, F.secs - 1, F.t); n.fromHead(a.set(0, 250, 600), a).add(this.c.at); lookQuat(b.copy(a).sub(pos).normalize(), d.set(0, 1, 0).applyQuaternion(quat), q0); quat.slerp(q0, k); return lerp(60, 34 - 4 * F.t / F.secs, k); }
    if (F.kind === 'force') { const k = smoothstep(7.4, 13.5, F.t); pos.copy(this.eye0).lerp(this.eye1, k).add(this.c.at); e0.copy(n.at).lerp(b.set(0, 0, 0), smoothstep(6.6, 10, F.t)).add(this.c.at); lookQuat(e0.sub(pos).normalize(), UP, quat); return lerp(50, 60, k); }
    // From one side and above, going slowly round, far enough out for all of it.
    const t = F.t, lift = lerp(0.5, 0.74, smoothstep(4, 12, t)); this.stand(lerp(2200, 41e3, smoothstep(3.6, 11, t) ** 1.4), lift, 0.5 + t * 0.045 + this.round, pos).add(this.c.at); e0.copy(n.plan.face).multiplyScalar(3500 * smoothstep(5, 12, t)); lookQuat(e0.add(this.c.at).sub(pos).normalize(), d, quat); return lerp(44, 56, smoothstep(4, 10, t));
  }
  gap(p: V3) { if (!this.ready) return Infinity; e0.copy(p).sub(this.c.at); return this.n.gap(e0, this.ghosts); }
  knock(speed: number) { if (speed < 60) return true; this.c.shake(Math.min(0.8, speed / 700)); this.c.audio.land(Math.min(1, speed / 500)); if (speed > 260) this.hit(Math.min(9, speed / 90), this.ship); return true; }
  limit(p: V3) { if (!this.ready) return Infinity; const l = p.distanceTo(this.c.at); if (l > 32e3) return Math.max(3000, (l - 28e3) * 0.8); const g = this.gap(p), base = this.race ? 1250 : this.stage === 'calm' ? 1300 : 900; return Math.max(lerp(300, base, clamp(g / 380, 0, 1)), lerp(0, 2600, smoothstep(21e3, 30e3, l))) * (this.tow ? 0.8 : 1); }
  held() { return this.film ? 'Wait a moment' : null; }
  prompts(): [string, string][] { if (this.film) return [['Space', 'Skip']]; if (this.grip) return [['A D', 'Roll one way, then the other, to shake it off'], ['Shift', 'Boost']]; if (this.stage === 'head' && this.awake >= 1 && this.soothe < 0.3) return [['Y', 'A flare in its face dazzles it']]; return []; }
  goal() {
    const s = this.stage, title = 'The Tangle'; if (this.film) return null; if (this.grip) return { title: 'It has hold of you', step: `Roll and boost to get loose: ${Math.round(clamp(this.grip.shake, 0, 1) * 100)}%` };
    if (this.race) return { title: 'Through the hoops', step: `Hoop ${this.race.i + 1} of ${this.race.gates.length}, ${this.race.t.toFixed(1)} seconds` }; if (this.tow && this.n.eggOn && (this.awake > 0 || s === 'calm')) return { title: this.given ? 'Keep the egg warm' : 'The light in the middle', step: this.far < 2300 ? 'Press L to put the reactor by the egg' : 'Take the reactor to the middle' };
    if (this.given && this.given < NEED && s !== 'end') return { title: 'Keep the egg warm', step: `Bring ${this.given === 1 ? 'two more warm reactors' : 'one more warm reactor'} from the hulks` };
    if (s === 'cut') return this.ask ? { title, step: this.ship.distanceTo(this.ask.w.pos) > 2600 ? `Go to the ${CREWS[this.ask.crew]!.ship}` : `Shoot what is holding the ${CREWS[this.ask.crew]!.ship}` } : { title, step: this.far > 24e3 ? 'Fly in. Somebody is calling for help' : 'Listen for the next call' };
    if (s === 'arms') return { title, step: `Drive off the arms: ${this.beaten} of 4` }; if (s === 'head' && this.awake < 1) return { title, step: 'Follow the lights to the middle' }; if (s === 'head') return { title: 'The thing in the Tangle', step: 'Shoot the eyes, or see what it is guarding' }; if (s === 'beak') return { title: 'The thing in the Tangle', step: this.suck > 0.3 ? 'Shoot the beak' : 'Wait for the beak to open' };
    if (this.c.has('hatched')) return this.far < 24e3 ? { title, step: this.c.best('hoops') ? `Race the little one. Your best is ${this.c.best('hoops')!.toFixed(1)} seconds` : 'The little one wants to play' } : null; if (this.n.here && this.n.eggOn) return { title, step: 'Its egg is cold. Bring it warm reactors from the hulks' }; return null;
  }
  private pins: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = [];
  sights() {
    const P = this.pins, at = this.c.at; P.length = 0; if (!this.ready || this.film || this.far > 48e3) return P; const pin = (key: string, p: V3, label: string, sub?: string, css = '#ff7a9c', edge = true) => { P.push({ key: `kraken-${key}`, pos: V().copy(p).add(at), label, sub, css, edge }); };
    if (this.ask) pin('ask', this.ask.w.pos, CREWS[this.ask.crew]!.ship, 'Stuck, and calling for help', '#ffd27a'); if (this.flung && this.missile.hull > 0 && (this.flung.t < 5)) pin('thrown', this.flung.w.pos, 'Wreck', 'Dodge it or shoot it', '#ff5a3c');
    const w = this.blowing; if (w && (w.doing === 'wind' || w.doing === 'strike') && w.t < 1.2) pin('blow', w.arm.tip, w.blow === 'slam' ? 'About to slam' : 'About to swing', undefined, '#ff5a3c');
    if ((this.stage === 'head' && this.awake < 1) || this.tow) pin('mid', this.n.eggAt, this.given || this.stage === 'calm' ? 'The egg' : 'Something warm', undefined, '#ffb45e'); else if (this.given < NEED && this.n.eggOn && this.awake >= 1 && this.stage !== 'end') pin('mid', this.n.eggAt, this.given || this.stage === 'calm' ? 'The egg' : 'Something warm', undefined, '#ffb45e', false);
    if (!this.tow && this.n.eggOn && this.stage !== 'end' && (this.awake >= 1 || this.stage === 'calm' || this.stage === 'arms')) { let i = 0; for (const o of this.n.cores) { if (o.state === 'hot' && (o.pos.distanceTo(this.ship) < (this.given || this.stage === 'calm' ? 40e3 : 9000))) pin(`core${i}`, o.pos, 'Warm reactor', this.stage === 'calm' || this.given ? 'Tow it to the egg' : 'Shoot it from far off, or tow it', '#ffb45e', this.given > 0 || this.stage === 'calm'); i++; } }
    if (this.race) { const g = this.race.gates[this.race.i]; if (g) pin('hoop', g.p, `Hoop ${this.race.i + 1}`, undefined, '#9dffcb'); } else if (this.c.has('hatched') && this.far < 24e3) pin('small', this.n.babyAt, 'The little one', undefined, '#9dffcb', false); return P;
  }
  dispose() { this.voice.dispose(); this.n.dispose(); }
}
/** Faces +Z along a line, the right way up. */
function face(dir: V3, out: THREE.Quaternion) { FX.copy(Math.abs(dir.y) > 0.95 ? FY.set(1, 0, 0) : FY.set(0, 1, 0)).cross(dir).normalize(); FY.crossVectors(dir, FX); FM.makeBasis(FX, FY, dir); return out.setFromRotationMatrix(FM); }
const FX = V(), FY = V(), FM = new THREE.Matrix4();
const make: WonderMaker = (c) => new Tangle(c);
export default make;
