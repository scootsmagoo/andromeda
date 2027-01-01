import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { spend } from '../../../core/spare';
import type { Shot } from '../../../render/ordnance';
import { streakMesh } from '../../../render/wilds/belt-look';
import { BERG, HALO, Marks, WIDTH, berg, halo, type Lump } from '../../../render/wilds/comet-halo';
import { HeadView, lump as rock } from '../../../render/wilds/comet-head';
import { Riders, type Pose } from '../../../render/wilds/comet-riders';
import { Sea, TRACK } from '../../../render/wilds/comet-sea';
import { Head, MIDDLE, ROOM, Run, START, TIDE, bend, half, midRidge, ridgeOf, ridgeZ, wave } from '../../../render/wilds/comet-shape';
import { Tail } from '../../../render/wilds/comet-tail';
import { CROWN, ICE, PIECES, Tree } from '../../../render/wilds/comet-tree';
import { Ribbons, Spark, Sparks } from '../../../render/wilds/whales-road';
import { Floating } from '../../../render/stationkit';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Crew } from './crew';
import { ORD, RideHud, clock } from './hud';
import { IceSound } from './sound';
import { RIDE, Surf, type Trick } from './surf';
import * as W from './words';

type V3 = THREE.Vector3; type Quat = THREE.Quaternion;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c0 = V(), d0 = V(), e0 = V(), qa = Q(), qb = Q(), m4 = new THREE.Matrix4(), UP = V(0, 1, 0), NONE: Foe[] = [], lump: Lump = { x: 0, y: 0, z: 0, r: 0, key: 0 };
/** ride: catch it up. crack: let the steam out. down: the way in. ice: what is in there. wake, split: to be looked at. slide: out. look: back at it. after: whatever they like. */
export type Stage = 'ride' | 'crack' | 'down' | 'ice' | 'wake' | 'split' | 'slide' | 'look' | 'after';
const who = () => Math.floor(Math.random() * 3) as 0 | 1 | 2;
/** How far the halves end up, how much the tree grows, and where the long slide starts and stops. */
const APART = 1900, GROWN = 3, TOP = 9500, FOOT = 128e3, FAR = V(8000, 2600, 10500);
interface Film { t: number; len: number; see(t: number, pos: V3, look: V3): number; end(): void }

class Comet implements Wonder {
  ready = false; stage: Stage; readonly turn = Q(); private back = Q(); readonly o = V(); private spin = Q(); private tilt = Q(); private ang: number; readonly nq = Q(); private nb = Q(); private was = Q();
  head: Head; run!: Run; view!: HeadView; tail!: Tail; sea!: Sea; tree!: Tree; riders!: Riders; marks!: Marks; private sparks!: Sparks; private ribbons!: Ribbons; private streak!: THREE.Mesh; private su = { uAt: { value: V() }, uRun: { value: V() }, uMuch: { value: 0 }, uTint: { value: new THREE.Color(0.7, 0.85, 1) }, uShip: { value: new THREE.Vector4(0, 0, 0, 20) } };
  private gran!: { g: THREE.Group; h: THREE.Mesh }; private slab!: THREE.Mesh; private granAt = V(); private granRoot!: Floating; private work: Generator<void>; private compiled = false; private star: THREE.Color;
  readonly crew: Crew; readonly surf: Surf; readonly hud = new RideHud(); readonly sound: IceSound; private clock = 0; private time = 0; private ticked = false; private knew: boolean; private my = V(); private myV = V(); private np = V(); private lane = 0; private prevY = 0; private gone = new Map<number, number>();
  /** The ride. */ score = 0; private chain = 0; private chainT = 0; rideT = 0; racing = false; private place = 4; private said = new Set<string>(); private rides = 0; private nearT = 0; /** The long slide: how far behind it is, and whether it is only for points. */ lead = 1500; private sport = false; private toss = 0; private slideT = 0;
  private film: Film | null = null; private foe: Foe[] = []; private caps = [34, 34, 34]; private puffs = 0; private jumps = 0; private ventT: number[] = []; private heartK = 0; private halfSaid = false; private humT = 3; private roarT = 0; apart = 0; private grow = 0; private camP = V(); private camQ = Q(); private camOn = 0; private fov = 70; private kick = 0; private track: V3[]; private trackT = 0; private pose: Pose[]; private crackT = -1; private gate = 0; private inside = false; private eyeQ = Q();
  constructor(readonly c: WildCtx) {
    const g = new Rng(c.spot.seed), ax = a.copy(c.at).normalize(), x = ax.clone(), up = V(0, 1, 0).applyAxisAngle(x, g.range(-0.3, 0.3)), z = x.clone().cross(up).normalize(), y = z.clone().cross(x); this.turn.setFromRotationMatrix(m4.makeBasis(x, y, z)); this.back.copy(this.turn).invert(); this.o.copy(c.at).addScaledVector(x, -MIDDLE); this.tilt.setFromEuler(new THREE.Euler(g.range(0.12, 0.3), 0, g.range(-0.2, 0.2))); this.ang = g.range(0, TAU); this.knew = c.has('over'); this.turnHead(0); this.was.copy(this.nq);
    this.stage = c.hasHere('slid') ? 'after' : c.hasHere('open') ? 'down' : c.hasHere('rode') ? 'crack' : 'ride'; this.head = new Head(c.spot.seed, c.world.tier === 'least' ? 96 : 128); this.star = new THREE.Color(...c.world.sys.star.color); this.star.multiplyScalar(1 / Math.max(this.star.r, this.star.g, this.star.b, 1e-3));
    if (c.hasHere('open')) this.caps.fill(0); if (this.stage === 'after') { this.apart = APART; this.grow = 1; }
    this.crew = new Crew((n, l) => c.shout(n, l)); this.sound = new IceSound(c.audio); this.track = Array.from({ length: TRACK }, () => V(0, 1e7, 0)); this.pose = this.crew.poses as Pose[];
    this.surf = new Surf({ launch: (v) => { this.jumps++; this.sound.launch(clamp(v / 300, 0, 1)); this.spray(26, 1); }, land: (t, air, clean) => this.land(t, air, clean), wipe: () => this.wipe(), left: (w) => this.left(w), caught: () => { this.sound.crest(); if (!this.said.has('crest')) { this.said.add('crest'); this.crew.one(0, W.CREST[this.rides % 2]!); } } });
    for (let i = 0; i < 3 + PIECES; i++) this.foe.push({ id: `wild:comet-${i}`, name: i < 3 ? 'Steam cap' : 'Old ice', kind: i < 3 ? 'Ice over a vent' : 'Melt it with shots or engines', pos: V(), vel: V(), radius: i < 3 ? 105 : ICE * 0.8, side: 99, hull: 0, hullMax: i < 3 ? 34 : 110, shield: 0, shieldMax: 0, hostile: true } as unknown as Foe); this.work = this.build();
  }
  private *build(): Generator<void> {
    const c = this.c, w = c.world, s = c.spot.seed, tint = new THREE.Color(0.32, 0.9, 1); yield* this.head.build(); this.run = new Run(this.head); if (c.hasHere('open')) { this.run.shut = false; this.run.broken.fill(true); } yield;
    this.tail = new Tail(w, this.o, this.turn, this.star, tint, s); yield; this.sea = new Sea(w, this.turn, this.star); yield; this.view = new HeadView(w, this.o, this.head, this.run); yield* this.view.build(); this.tree = new Tree(w, this.view, s); yield; this.riders = new Riders(w); yield* this.riders.build(); this.marks = new Marks(w, this.turn, this.star, this.view); yield;
    this.sparks = new Sparks(w, w.tier === 'least' ? 420 : 900); this.ribbons = new Ribbons(w, 5, 34); this.streak = streakMesh(w, w.tier === 'least' ? 500 : 1500, this.su); this.streak.visible = false; w.fx.add(this.streak); yield; this.gran = this.tree.double(); this.slab = new THREE.Mesh(rock(s ^ 5, [0.05, 0.4, 0.5], 0.3, 2), this.view.ice); this.slab.scale.set(150, 32, 210); this.slab.position.y = -24; this.slab.frustumCulled = false; this.gran.g.add(this.slab); this.gran.g.scale.setScalar(0.34); this.granRoot = new Floating(w, this.granAt); this.granRoot.add(this.gran.g); this.granRoot.visible = false; w.scene.add(this.granRoot);
    if (this.stage === 'after') this.open(); void this.tail.ready().then(() => { this.compiled = true; });
  }
  /** The ceiling is gone for good, and the tree has the room it wanted. */
  private open() { this.view.apart = this.apart = APART; this.tree.group.removeFromParent(); this.view.group.add(this.tree.group); for (const p of this.tree.pieces) p.left = 0; this.tree.u.uWake!.value = this.tree.u.uBloom!.value = 1; this.tail.mood.bloom.value = 1; this.sea.u.uBloom.value = 1; this.tree.nan.visible = this.stage === 'after' && !this.knew; }
  get calm() { return true; }
  get beside() { return true; }
  get engaged() { return this.surf.on || !!this.film || this.inside || (this.ready && this.np.length() < 9000); }
  get bare() { return !!this.film || this.surf.on; }
  get shut() { return this.inside; }
  get sub() { return this.surf.on ? 'On the wave' : this.inside ? 'Under the ice' : undefined; }

  // ------------------------------------------------------------ where things are
  private loc(p: V3, o: V3) { return o.copy(p).sub(this.o).applyQuaternion(this.back); }
  private sys(p: { x: number; y: number; z: number }, o: V3) { return o.set(p.x, p.y, p.z).applyQuaternion(this.turn).add(this.o); }
  private nuc(p: V3, o: V3) { return o.copy(p).sub(this.o).applyQuaternion(this.nb); }
  private out(p: { x: number; y: number; z: number }, o: V3) { return o.set(p.x, p.y, p.z).applyQuaternion(this.nq).add(this.o); }
  private turnHead(dt: number) { this.ang = (this.ang + dt * (this.apart > 0 ? 0.003 : this.film ? 0.004 : 0.011)) % TAU; this.spin.copy(this.tilt).multiply(qa.setFromAxisAngle(UP, this.ang)); this.nq.copy(this.turn).multiply(this.spin); this.nb.copy(this.nq).invert(); }
  /** Once a frame, before the ship moves: the head turns, and whoever is near it goes round with it. */
  private tick(dt: number, f: Flight | null) {
    this.ticked = true; this.clock = (this.clock + dt) % TIDE; this.was.copy(this.nq); this.turnHead(dt); if (!f || this.surf.on) return; const r = a.copy(f.pos).sub(this.o).length(), k = smoothstep(9500, 5600, r); if (k <= 0) return;
    qb.copy(this.nq).multiply(qa.copy(this.was).invert()); if (k < 1) qb.slerp(qa.identity(), 1 - k); f.pos.copy(a.applyQuaternion(qb).add(this.o)); f.vel.applyQuaternion(qb); f.quat.premultiply(qb).normalize();
  }

  // ------------------------------------------------------------ flying
  limit(p: V3) {
    const l = this.loc(p, d0), r = l.length(); if (r < 12e3) return clamp(150 + Math.max(0, this.gap(p)) * (r < 5200 ? 1.1 : 0.55), 130, 1500); const x = clamp(l.x, 0, 170e3), dz = Math.max(0, Math.abs(l.z - bend(x)) - half(x)), dx = Math.max(0, l.x - 170e3, -l.x), d = Math.hypot(dx, dz, l.y); let near = d; if (d < 7e3 && l.x > 12e3) near = d; else if (this.stage === 'ride' && !this.racing) near = Math.max(d, 0.6 * Math.hypot(l.x - START, l.y, l.z - bend(START))); else if (this.stage !== 'after') near = Math.max(d, r * 0.5); return clamp(near * 0.2, 950, 4e4);
  }
  gap(p: V3): number {
    const q = this.nuc(p, e0), r = q.length(); if (this.apart <= 0) { if (r > 9000) return r - 6200; let g = Math.min(this.head.gap(q), this.run.gap(q)); if (r < ROOM) g = Math.min(g, this.tree.gap(q)); return g; }
    if (r > 14e3) return r - 11e3; let g = 1e9; for (let i = 0; i < 2; i++) { const h = this.view.halves[i]!, k = b.copy(q).sub(h.position).applyQuaternion(qb.copy(h.quaternion).invert()), l = k.length() || 1, side = i ? k.y : -k.y; g = Math.min(g, Math.max((l - this.head.ground(k.x / l, k.y / l, k.z / l)) * 0.72, side - 150)); } const s = lerp(1, GROWN, this.grow); return Math.min(g, this.tree.gap(b.copy(q).multiplyScalar(1 / s)) * s);
  }
  knock() { return false; }
  push(p: V3, _v: V3, out: V3) { if (this.apart > 0 || this.surf.on || this.film) return out; const q = this.nuc(p, e0); if (q.lengthSq() > 64e6) return out; for (const v of this.view.vents) { if (v.power < 0.15) continue; a.copy(q).sub(v.at); const h = a.dot(v.up), L = v.size * 0.6; if (h < -30 || h > L) continue; const w = a.addScaledVector(v.up, -h).length(), R = 55 + h * 0.2; if (w > R) continue; const k = v.power * (1 - w / R) * (1 - h / L); out.addScaledVector(b.copy(v.up).applyQuaternion(this.nq), 420 * k); this.puffs = Math.max(this.puffs, k); } return out; }
  steer(dt: number, inp: FlightInput, f: Flight): boolean {
    if (!this.ready) return false; this.tick(dt, f); const S = this.surf; if (this.film) { f.vel.set(0, 0, 0); f.boost *= Math.exp(-dt * 4); return true; } S.cool = Math.max(0, S.cool - dt); const l = this.loc(f.pos, this.my);
    if (!S.on) { const in_ = l.x > 11e3 && l.x < 160e3 && Math.abs(l.z - bend(l.x)) < half(l.x) * 0.9, h = in_ ? l.y - wave(l.x, l.z, this.clock, S.big) : 1e9, was = this.prevY; this.prevY = h; if (in_ && S.cool <= 0 && (Math.abs(h) < 62 || (Math.abs(was) < 2e3 && Math.sign(was) !== Math.sign(h)))) { a.copy(f.vel).applyQuaternion(this.back); if (Math.hypot(a.x, a.z) < 60) a.set(0, 0, -1).applyQuaternion(f.quat).applyQuaternion(this.back).multiplyScalar(400); this.catch(l, a); } else return false; }
    f.auto = false; f.tail = null; f.throttle = clamp(f.throttle + ((inp.throttleUp ? 1 : 0) - (inp.throttleDown ? 1 : 0)) * dt * 0.9, 0.15, 1); f.boost += ((inp.boost ? 1 : 0) - f.boost) * damp(4, dt); const n = Math.max(1, Math.ceil(dt / 0.021)); if (this.behind) inp = { ...inp, x: 0, y: 0, roll: 0, lift: 0 }; for (let i = 0; i < n && S.on; i++) S.step(dt / n, inp, f.throttle, this.clock - dt + (dt * (i + 1)) / n); this.sys(S.p, f.pos); f.vel.copy(S.v).applyQuaternion(this.turn); f.quat.copy(this.turn).multiply(S.q).normalize(); return true;
  }
  /** A look over the shoulder, to begin with. */
  private get behind() { return this.stage === 'slide' && this.slideT < 3.4; }
  /** On to the water. */
  private catch(p: V3, v: V3) {
    const S = this.surf, f = this.c.flight, down = this.stage === 'slide', fresh = !this.racing && !down; S.begin(p, v); S.p.y = Math.max(p.y, wave(p.x, p.z, this.clock, S.big) + RIDE); S.q.copy(this.back).multiply(f.quat); f.throttle = Math.max(f.throttle, 0.9); this.camOn = 0; this.lane = ridgeOf(p.x, p.z, this.clock); this.c.audio.whoosh(0.8); this.spray(40, 1.2); for (const t of this.track) t.set(0, 1e7, 0); if (fresh && p.x > 24e3 && Math.cos(S.yaw) > -0.3) this.begin(p.x);
  }
  private begin(x: number) { this.racing = true; this.score = 0; this.chain = 0; this.rideT = 0; this.place = 4; this.rides++; if (Math.abs(this.crew.all[0]!.p.x - x) > 4000 || this.crew.mode !== 'wait') this.crew.line(x, this.lane, this.clock, this.surf.big, -1, 'ride'); this.crew.mode = 'ride'; this.sound.go(); this.hud.flash('Go', 'Race them to the head', 2); this.from = x; if (this.rides === 1) this.crew.say(W.RIDING); }
  private from = START; why = '';
  /** Put alongside them, at the top of the tail. */
  private join() { const c = this.c, x = START + 900, m = midRidge(this.clock), z = ridgeZ(x, m, this.clock); this.surf.cool = 0; this.sys(a.set(x, wave(x, z, this.clock, 1) + 40, z), a); this.sys(b.set(x - 3000, 300, ridgeZ(x - 3000, m, this.clock)), b); this.racing = false; if (this.stage === 'after' || this.stage !== 'ride') this.said.clear(); c.put(a.clone(), b.clone(), 700, true); this.crew.line(START, m, this.clock, 1, -1, 'wait'); this.surf.big = 1; }
  private left(w: 'off' | 'end' | 'lip') { this.why = w;
    const c = this.c, f = c.flight, was = this.racing; f.throttle = 0.7; if (this.stage === 'slide') { if (w === 'end') this.bottom(); return; } this.camOn = 0;
    if (w === 'lip') { f.vel.multiplyScalar(0.8); if (was) this.home(); } else if (was) { this.racing = false; if (w === 'end') c.say('You rode off the end of the tail', 'Turn round and drop back on to it'); this.crew.mode = 'ride'; } this.crew.lane = this.lane;
  }
  /** The top of the tail: how it went. */
  private home() {
    const c = this.c, whole = this.from > START - 9000, best = c.best('score') ?? 0, bt = c.best('time'), n = Math.round(this.score), new_ = n > best; this.racing = false; this.place = this.crew.place(this.surf.p.x); this.crew.mode = 'head'; this.crew.all[1]!.p.set(8600, 1300, 900); if (new_) c.setBest('score', n); if (whole && (bt === null || this.rideT < bt)) c.setBest('time', this.rideT); const first = !c.hasHere('rode'); c.doneHere('rode'); this.sound.points(6);
    c.announce(`${ORD[this.place]} to the head`, `${n.toLocaleString('en-GB')} points${new_ && best ? ', your best' : ''}. ${clock(this.rideT)}${whole && bt !== null && this.rideT < bt ? ', your fastest' : ''}`, 5); if (this.place === 1) c.pay(300, 'First to the head of the comet'); if (this.stage === 'ride') this.go('crack'); if (first) this.crew.say(this.knew ? W.LIP2 : W.LIP, true);
  }
  private go(s: Stage) { this.stage = s; }

  // ------------------------------------------------------------ points
  private get mult() { return Math.min(6, 1 + Math.floor(this.chain / 3)); }
  private award(what: string, pts: number, css?: string) { const n = Math.round(pts * this.mult); this.score += n; this.chain++; this.chainT = 7; this.hud.flash(what, `+${n.toLocaleString('en-GB')}`, 1.6, css); }
  private land(t: Trick[], air: number, clean: boolean) { this.sound.land(clamp(air / 4, 0.1, 1)); this.spray(20 + air * 14, 1 + air * 0.25); this.kick = Math.min(1, air * 0.25); if (air > 1) this.c.shake(0.15 + 0.1 * air); if (!t.length) return; const p = t.reduce((s, q) => s + q.points, 0) * (clean ? 1 : 0.6), tricks = t.filter((q) => !/air/i.test(q.name)); this.award(t.map((q) => q.name).join(' + ') + (clean ? '' : ', rough landing'), p); this.sound.points(t.length + 2); this.surf.surge = Math.min(1.5, this.surf.surge + 0.25 + 0.2 * tricks.length); if (tricks.length && Math.random() < 0.4) this.crew.one(who(), W.PRAISE[(Math.random() * W.PRAISE.length) | 0]!); }
  private wipe() { this.chain = 0; this.sound.land(1); this.c.shake(0.9); this.spray(80, 2); this.hud.flash('Upside down', 'The chain is gone', 1.8, '#ffc4b0'); if (Math.random() < 0.7) this.crew.one(who(), W.WIPE[(Math.random() * W.WIPE.length) | 0]!); if (this.stage === 'slide') this.lead -= 250; }
  private spray(n: number, k: number) { if (!this.sparks) return; const S = this.surf; this.sys(S.p, c0); for (let i = 0; i < n; i++) { a.randomDirection(); a.y = Math.abs(a.y) * 1.2; a.multiplyScalar(70 * k * (0.4 + Math.random())); a.x += S.v.x * 0.72; a.z += S.v.z * 0.72; a.applyQuaternion(this.turn); this.sparks.fly(i % 3 ? Spark.Glow : Spark.Puff, b.copy(c0).addScaledVector(a, 0.01), a, 0.7 + 0.8 * Math.random(), i % 3 ? 2.2 : 10, i % 3 ? 0.7 : 55 * k, 0.5, 0.8, 1, undefined, 0.5); } }
  /** Rings, ice, the others: whatever the ship goes past on the way. */
  private pass(dt: number, px: number) {
    const S = this.surf, t = this.clock, p = S.p; this.lane = ridgeOf(p.x, p.z, t); const k0 = Math.floor(Math.min(px, p.x) / HALO), k1 = Math.floor(Math.max(px, p.x) / HALO); this.chainT -= dt; if (this.chainT <= 0) this.chain = 0;
    for (let k = k0 + 1; k <= k1; k++) for (let m = this.lane - 1; m <= this.lane + 1; m++) { const key = k * 64 + m + 32; if (k * HALO < 15e3 || k * HALO > 158e3 || this.time - (this.gone.get(key) ?? -99) < 25) continue; halo(k, m, t, S.big, a); if (Math.hypot(p.y - a.y, p.z - a.z) > WIDTH * 1.25) continue; this.gone.set(key, this.time); this.sound.halo(this.chain); const high = ((k % 4) + 4) % 4 === 0; this.award(high ? 'High ring' : 'Ring', high ? 120 : 40, '#bff2ff'); S.surge = Math.min(1.6, S.surge + 0.55); this.sys(a, c0); for (let i = 0; i < 26; i++) { const an = (i / 26) * TAU; b.set(S.v.x * 0.8, Math.sin(an) * 120, S.v.z * 0.8 + Math.cos(an) * 120).applyQuaternion(this.turn); this.sparks.fly(Spark.Glow, c0, b, 0.8, 3.4, 0.5, i % 3 === 0 ? 1.2 : 0.5, 0.9, i % 3 === 1 ? 0.5 : 1.2); } }
    this.nearT -= dt; const bk = Math.round(p.x / BERG); for (let k = bk - 1; k <= bk + 1; k++) for (let m = this.lane - 1; m <= this.lane + 1; m++) { berg(k, m, t, S.big, this.stage === 'slide', lump); if (lump.r <= 0) continue; const dx = Math.abs(p.x - lump.x), d = Math.hypot(Math.max(0, dx - Math.abs(S.v.x) * dt * 0.5), p.y - lump.y - this.fall(lump), p.z - lump.z) - lump.r * 1.02; if (d < 9) { if (this.toss <= 0) { this.toss = 1.2; S.knock(Math.sign(p.z - lump.z || 1) * (lump.r + 20)); this.sound.crack(1); this.c.shake(1); this.c.hurt(7, this.sys(lump, a).clone()); this.chain = 0; this.spray(50, 1.6); this.hud.flash('Hit the ice', '', 1.2, '#ffc4b0'); if (this.stage === 'slide') this.lead -= 200; } } else if (d < 75 && this.nearT <= 0 && this.toss <= 0 && dx < 200) { this.nearT = 0.9; this.award('Close pass', 90); this.sound.launch(0.3); } }
    if (this.racing) { for (let i = 0; i < 3; i++) { const o = this.crew.all[i]!; if (this.nearT <= 0 && o.p.distanceTo(p) < 70) { this.nearT = 2; this.award(`Past ${W.WHO[i]}`, 80); } } }
  }
  /** Ice comes down just ahead of whoever is running from it. */
  private fall = (l: Lump) => (this.stage === 'slide' ? 1500 * smoothstep(700, 3000, l.x - this.surf.p.x) : 0);

  // ------------------------------------------------------------ every frame
  update(dt: number, c: WildCtx) {
    if (!this.ready) { if (!this.compiled) spend(6, () => !!this.work.next().done); else { this.ready = true; this.tail.show(); this.view.add(); if (this.stage !== 'ride') { this.crew.mode = 'head'; this.crew.all.forEach((o, i) => o.p.set(8000 + 400 * i, 1300, 900 * i)); } } return; }
    const f = c.flight, S = this.surf; if (!this.ticked) { this.tick(dt, null); if (S.on) S.end('off'); } this.ticked = false; this.time += dt; this.loc(c.here, this.my); this.nuc(c.here, this.np); this.myV.copy(f.vel).applyQuaternion(this.back); this.toss = Math.max(0, this.toss - dt); this.kick *= Math.exp(-dt * 4);
    const r = this.np.length(); this.inside = this.apart <= 0 && r < 5000 && (r < ROOM * 1.05 || (r < this.head.ground(this.np.x, this.np.y, this.np.z) - 150 && this.head.near(this.np, { s: 0, d: 0 }).d < 260)); if (S.on) { if (this.racing) this.rideT += dt; this.pass(dt, S.p.x - S.v.x * dt); } this.crew.talk(dt);
    if (c.within && c.flying && !this.said.has('hello') && this.stage !== 'after' && this.stage !== 'slide') { this.said.add('hello'); this.crew.say(this.stage !== 'ride' ? [] : this.knew ? W.AGAIN : W.HELLO); }
    this.crew.step(dt, this.clock, S.big, this.my, S.on ? S.speed : f.vel.length(), S.on, this.lane, (i) => { if (this.racing && Math.random() < 0.06) this.crew.one(i as 0 | 1 | 2, 'Did you see that? Tell me that you saw that.'); });
    if (this.stage === 'ride') this.riding(); else if (this.stage === 'crack') this.crack(dt); else if (this.stage === 'down') this.down(); else if (this.stage === 'ice') this.ice(dt); else if (this.stage === 'slide') this.slide(dt); else if (this.stage === 'after') this.after(dt); if (this.racing && this.stage !== 'ride') this.riding(); this.steam(dt); if (r < 6500 && this.apart <= 0) this.lap();
    if (this.film) { const F = this.film; F.t += dt; if (F.t > F.len || (F.t > 0.8 && c.input.pressed('Space', 'Escape', 'Enter', 'Mouse0'))) { c.input.eat('Space', 'Escape', 'Enter', 'Mouse0'); this.film = null; F.end(); } }
    this.draw(dt, c);
  }
  private riding() { const x = this.surf.p.x, say = (k: string, l: W.Line) => { if (!this.said.has(k)) { this.said.add(k); this.crew.say([l]); } }; if (!this.surf.on) { if (this.stage === 'ride' && this.np.length() < 9500) { this.c.doneHere('rode'); this.go('crack'); this.crew.mode = 'head'; } return; } const was = this.place; this.place = this.crew.place(x); if (this.racing && this.place === 1 && was > 1 && this.rideT > 8 && this.rideT < 999 && !this.said.has('lead')) { this.said.add('lead'); this.crew.one(who(), W.PASSED[(Math.random() * 3) | 0]!); } if (x < 92e3) say('b0', W.BIGGER[0]!); if (x < 56e3) say('b1', W.BIGGER[1]!); if (x < 27e3) say('b2', W.BIGGER[2]!); }
  /** A time for going all the way round the Long Crack. */
  private lap() { const A = this.run.arches, s = A[this.gate]; if (!s) return; const go = (q: typeof s) => Math.abs(a.copy(this.np).sub(q.at as V3).dot(q.on as V3)) < 90 && a.lengthSq() < 640 * 640; if (go(s)) { if (!this.gate) this.crackT = this.time; this.gate++; this.sound.halo(this.gate); if (this.gate === A.length) { const t = this.time - this.crackT, was = this.c.best('crack'); if (was === null || t < was) this.c.setBest('crack', t); this.c.say(`The Long Crack in ${clock(t)}`, was === null ? 'All eight arches' : t < was ? 'Your fastest' : `Your best is ${clock(was)}`); this.gate = 0; } } else if (this.gate && (go(A[0]!) || this.time - this.crackT > 240)) { this.gate = go(A[0]!) ? 1 : 0; this.crackT = this.time; } }
  private crack(dt: number) { void dt; if (this.np.length() < 8000 && !this.said.has('crack')) { this.said.add('crack'); this.crew.say(W.CRACK); } }
  private down() { const r = this.np.length(); if (this.inside && !this.said.has('down')) { this.said.add('down'); this.crew.say(this.knew ? W.DOWN2 : W.DOWN); this.sound.hum(0.5); } if (r < ROOM * 1.02) { this.go('ice'); this.crew.say(this.knew ? W.ROOM2 : W.ROOM, true); } }
  private ice(dt: number) {
    const P = this.tree.pieces, f = this.c.flight, hot = f.boost > 0.3 ? 1 : f.throttle; let n = 0; if (this.np.length() < ROOM * 1.1 && hot > 0.1) { let bi = -1, bd = 95; P.forEach((p, i) => { if (p.left <= 0) return; const d = p.p.distanceTo(this.np) - ICE * p.s * (0.55 + 0.33 * p.left); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) { this.melt(bi, 48 * (0.35 + 0.65 * hot) * dt, 0); if (Math.random() < dt * 30) { b.copy(P[bi]!.p).sub(this.np).normalize().multiplyScalar(40).add(this.np); this.out(b, c0); this.sparks.fly(Spark.Puff, c0, a.randomDirection().multiplyScalar(30), 1.4, 12, 70, 0.5, 0.75, 0.9); } } }
    for (const p of P) if (p.left <= 0) n++; if ((this.humT -= dt) < 0) { this.humT = 1.15; this.sound.hum(0.3 + 0.7 * (n / PIECES)); } if (n >= 5 && !this.halfSaid) { this.halfSaid = true; this.crew.say([[this.knew ? 3 : 1, this.knew ? W.HALF2 : W.HALF]]); } if (n === PIECES) this.wake();
  }
  private melt(i: number, d: number, hit: number, at?: V3) { const p = this.tree.pieces[i]!; if (p.left <= 0) return; p.left -= d / 110; if (hit) p.hit = Math.min(1, p.hit + hit); if (at && Math.random() < 0.6) this.tree.chip(this.nuc(at, b), 1, 12); if (p.left <= 0) { p.left = 0; this.tree.chip(p.p, 26, 46); const n = this.tree.pieces.filter((q) => q.left <= 0).length; this.sound.piece(n - 1); this.c.shake(0.35); this.out(p.p, c0); for (let k = 0; k < 30; k++) this.sparks.fly(k % 2 ? Spark.Glow : Spark.Puff, c0, a.randomDirection().multiplyScalar(60 + 180 * Math.random()), 1.2 + Math.random(), k % 2 ? 5 : 60, k % 2 ? 1 : 200, 0.5, 0.9, 1, undefined, 0.5); } }
  /** Geysers by day, silence by night. */
  private steam(dt: number) {
    if (this.apart > 0) return; a.copy(this.o).multiplyScalar(-1).normalize().applyQuaternion(this.nb); const t = this.time; for (let i = 0; i < this.view.vents.length; i++) { const v = this.view.vents[i]!, day = smoothstep(-0.12, 0.45, v.up.dot(a)); let want: number; if (v.cap >= 0) { const s = this.ventT[i] ?? -1; if (!this.run.broken[v.cap]) want = 0; else if (s < 0) want = 0.55; else { this.ventT[i] = s - dt; want = clamp(s, 0.5, 1); } } else if (v.crack) { const u = (t / 5.5 + v.ph) % 1; want = (0.35 + 0.65 * day) * smoothstep(0.1, 0.22, u) * smoothstep(0.62, 0.45, u); } else want = day * (0.5 + 0.35 * Math.sin(t * 0.3 + v.ph * 7)); v.power += (want - v.power) * damp(v.crack ? 6 : 1.5, dt); }
    this.run.breathe(t, !this.c.has('mouth')); if (this.puffs > 0.1) { this.c.shake(0.35 * this.puffs); if (Math.random() < dt * 2.4) this.sound.steam(0.5 * this.puffs); } this.puffs *= Math.exp(-dt * 6);
  }

  // ------------------------------------------------------------ things to shoot
  foes() {
    if (!this.ready || this.apart > 0) return NONE; const cap = (this.stage === 'crack') && this.np.length() < 11e3, ice = this.stage === 'ice'; for (let i = 0; i < this.foe.length; i++) { const f = this.foe[i]!; if (i < 3) { f.hull = cap ? this.caps[i]! : 0; if (f.hull > 0) this.out(this.run.caps[i]!.at, f.pos); } else { const p = this.tree.pieces[i - 3]!; f.hull = ice ? Math.max(0, p.left * 110) : 0; f.radius = ICE * p.s * (0.55 + 0.3 * p.left); if (f.hull > 0) this.out(p.p, f.pos); } } return this.foe;
  }
  struck(id: string, damage: number, at: V3, _s: Shot, mine: boolean) { const i = +id.slice(11); if (!mine || !(i >= 0)) return; if (i >= 3) { this.melt(i - 3, damage, 0.5, at); this.foe[i]!.hull = Math.max(0, this.tree.pieces[i - 3]!.left * 110); return; } if (this.caps[i]! <= 0) return; this.caps[i]! -= damage; this.foe[i]!.hull = Math.max(0, this.caps[i]!); if (this.caps[i]! <= 0) this.pop(i); else this.sound.crack(0.25); }
  private pop(i: number) {
    const c = this.c, R = this.run; R.broken[i] = true; this.ventT[i] = 5; this.view.show(); this.sound.crack(1); this.sound.steam(1); c.shake(1.2); this.out(R.caps[i]!.at, c0); b.copy(R.caps[i]!.up as V3).applyQuaternion(this.nq); for (let k = 0; k < 70; k++) this.sparks.fly(k % 3 ? Spark.Glow : Spark.Puff, c0, a.randomDirection().multiplyScalar(140).addScaledVector(b, 120 + 500 * Math.random()), 1.5 + Math.random(), k % 3 ? 6 : 50, k % 3 ? 1 : 260, 0.5, 0.9, 1.1, undefined, 0.5); const n = R.broken.filter(Boolean).length; this.crew.one(n === 1 ? 2 : 0, W.CAP[n - 1]!);
    if (n === 3) { R.shut = false; c.done('mouth'); c.doneHere('open'); this.view.show(); this.out(this.head.mouth, c0); for (let k = 0; k < 60; k++) this.sparks.fly(Spark.Puff, c0, a.randomDirection().multiplyScalar(260), 2 + Math.random(), 60, 380, 0.5, 0.9, 1.1, undefined, 0.5); this.go('down'); c.announce('The way in is open', 'Fly down into the ice', 4); this.crew.say(this.knew ? W.OPEN2 : W.OPEN); } else c.say(`${n} of 3 caps broken`, 'The steam is out');
  }

  // ------------------------------------------------------------ the middle of it
  private wake() {
    this.go('wake'); this.sound.spring(); this.crew.say(this.knew ? W.WAKE2 : W.WAKE, true); const N = this.tree.nan.position, T = this.tree.u, to = V(-N.x, 0, -N.z).normalize(), side = V(-to.z, 0, to.x), face = N.clone().add(V(0, 168, 0));
    this.film = { t: 0, len: this.knew ? 12 : 21, see: (t, p, l) => { T.uBloom!.value = smoothstep(0.3, 6, t); T.uWake!.value = smoothstep(1, 4.5, t); const h = this.tree.head, k = smoothstep(7.2, 9.5, t); h.rotation.x = lerp(0.55, -0.12, k); h.rotation.y = -0.62 * smoothstep(9.5, 11.5, t) + 0.5 * smoothstep(13.5, 15, t); if (t < 6.6) { const u = t / 6.6; p.set(880 - 130 * u, -420 + 330 * u, 560 - 60 * u); l.set(0, 120 - 120 * u, 0); return 84; } const u = (t - 6.6) / 14; p.copy(face).addScaledVector(side, 235 - 40 * u).addScaledVector(to, 120 + 50 * u); p.y += 12 + 30 * u; l.copy(face); l.y += 16; return 46; }, end: () => this.split() };
  }
  private split() {
    const c = this.c; this.go('split'); c.doneHere('free'); this.tree.u.uBloom!.value = this.tree.u.uWake!.value = 1; this.tree.head.rotation.set(-0.1, 0, 0); this.crew.say(W.SPLIT, true); let boom = 0; this.sound.crack(1); const B = this.tail.mood.burst.value;
    this.film = { t: 0, len: 9.5, see: (t, p, l) => {
      this.view.heat.value = smoothstep(0, 2.8, t) * (1 - 0.8 * smoothstep(4, 8, t)); if (t > 1.1 * (boom + 1) && boom < 2) { boom++; this.sound.crack(1); c.shake(0.5); } if (t > 3.2 && boom < 9) { boom = 9; this.open(); this.tree.nan.visible = false; this.sound.roar(1); this.sound.spring(); c.shake(1.6); } if (t > 3.2) { const k = (t - 3.2) / 5.5; this.apart = this.view.apart = Math.max(1, APART * (1 - (1 - clamp(k, 0, 1)) ** 2.4)); this.grow = smoothstep(0, 1, k); { const x = 0.3 + (t - 3.2) * 4.2; B.set(x, 0, 0, 3.2 * Math.exp(-(t - 3.2) * 0.55) * (1 - smoothstep(4, 11, x))); } this.tail.mood.bloom.value = this.sea.u.uBloom.value = smoothstep(4, 9, t) * 0.8; if (Math.random() < 0.5) this.sound.roar(0.25); }
      const u = t / 9.5; p.copy(FAR).applyAxisAngle(UP, 0.25 * u).multiplyScalar(1.12 - 0.1 * u); p.x *= -1; l.set(0, 300 * smoothstep(3, 8, t), 0); return 56; }, end: () => { this.apart = this.view.apart = APART; this.grow = 1; if (this.view.halves[0]!.parent && this.tree.group.parent !== this.view.group) this.open(); this.tree.nan.visible = false; this.tail.mood.burst.value.w = 0; this.view.heat.value = 0; this.away_(false); } };
  }
  /** On to the wave, heading down, with all of it coming after. */
  private away_(sport: boolean) {
    const c = this.c, S = this.surf, x = TOP + 2200, m = midRidge(this.clock); this.sport = sport; this.go('slide'); S.big = 1.22; S.extra = 520; this.lead = 1500; this.slideT = 0; this.sea.u.uFront.value.set(TOP + 700, 1); this.score = 0; this.chain = 0; this.toss = 0; const z = ridgeZ(x, m, this.clock); this.racing = false; this.sys(a.set(x, wave(x, z, this.clock, S.big) + 30, z), a); this.sys(b.set(x + 4000, 200, ridgeZ(x + 4000, m, this.clock)), b); c.put(a.clone(), b.clone(), 1700, false); this.loc(a, d0); S.cool = 0; this.catch(d0, e0.set(1800, 0, 0)); S.yaw = Math.PI; S.speed = 1900; S.surge = 1.4; S.q.setFromRotationMatrix(m4.makeBasis(a.set(0, 0, 1), b.set(0, 1, 0), c0.set(-1, 0, 0))); this.crew.line(x, m, this.clock, S.big, 1, 'slide', 200); this.camOn = 0; this.sound.go(); this.hud.flash('Ride it out', 'Stay ahead of the ice', 2.6); if (!sport) this.crew.say(W.SLIDE);
  }
  private slide(dt: number) {
    const S = this.surf, c = this.c, go = this.sea.u.uFront.value; this.slideT += dt; if (!S.on) { if (this.time > 0 && this.slideT > 0.5 && !this.film) { if (this.sport) { this.stop(); return; } this.back_(); } return; } const x = S.p.x, f = 1950 + (this.lead - 1350) * 0.42 + 120 * Math.sin(this.slideT * 0.37); this.lead = Math.min(3200, this.lead + (S.v.x - f) * dt); go.set(x - this.lead, Math.min(1, go.y + dt * 0.8)); this.score += dt * S.speed * 0.02 * (this.lead < 900 ? 2 : 1);
    if ((this.roarT -= dt) < 0) { this.roarT = 0.7; this.sound.roar(clamp(1.3 - this.lead / 2600, 0.15, 1)); } c.shake(dt * 2.2 * clamp(1.2 - this.lead / 1500, 0, 1)); if (this.slideT > 9 && !this.said.has('s2')) { this.said.add('s2'); }
    if (this.lead < 130) { if (this.sport) { c.announce('The ice caught you', `${Math.round(this.score).toLocaleString('en-GB')} points after ${clock(this.slideT)}`, 5); this.score_(); this.stop(); return; } this.lead = 1700; S.p.x += 500; S.v.y = 260; S.p.y += 60; S.surge = 1.5; S.speed = 2300; S.dazed = 0.8; this.toss = 1.5; c.shake(1.6); this.sound.crack(1); c.hurt(6, this.sys(S.p, a).clone()); this.spray(90, 3); this.chain = 0; if (!this.said.has('lost')) { this.said.add('lost'); this.crew.one(2, W.LOST); } } if (x > FOOT) this.bottom();
  }
  private score_() { const n = Math.round(this.score), b_ = this.c.best('slide'); if (b_ === null || n > b_) this.c.setBest('slide', n); return b_ === null || n > b_; }
  private stop() { this.surf.big = 1; this.surf.extra = 0; if (this.surf.on) { this.surf.on = false; this.surf.cool = 3; this.c.flight.vel.y += 1; this.c.flight.pos.add(a.set(0, 300, 0).applyQuaternion(this.turn)); } this.go('after'); this.crew.mode = 'ride'; this.camOn = 0; }
  /** Fallen off the side with the whole thing still coming: fished out and put back. */
  private back_() { const S = this.surf, x = Math.max(TOP + 2000, S.p.x), z = ridgeZ(x, midRidge(this.clock), this.clock); S.cool = 0; this.catch(d0.set(x, wave(x, z, this.clock, S.big) + 120, z), e0.set(2000, 0, 0)); S.yaw = Math.PI; this.lead = Math.max(this.lead, 1500); this.hud.flash('Back on the wave', '', 1.4); }
  /** Far enough. */
  private bottom() {
    const c = this.c, S = this.surf, up = this.score_(); c.announce('You outran it', `${Math.round(this.score).toLocaleString('en-GB')} points${up ? ', your best' : ''}`, 5); S.on = false; S.cool = 6; S.big = 1; S.extra = 0; this.crew.mode = 'ride'; if (this.sport) { this.stop(); c.pay(250, 'The long slide'); return; }
    this.go('look'); c.doneHere('slid'); this.sys(a.set(FOOT + 6000, 9000, bend(FOOT) - 4000), a); c.put(a.clone(), this.sys(b.set(0, 0, 0), b).clone(), 0, false); this.sound.spring(); this.crew.say(this.knew ? W.OUT2 : W.OUT, true); const from = V(FOOT - 40e3, 21e3, -30e3), to = V(15e3, 5200, 21e3); this.film = { t: 0, len: this.knew ? 11 : 18, see: (t, p, l) => { const u = smoothstep(0, 1, t / (this.knew ? 11 : 18)); this.tail.mood.bloom.value = this.sea.u.uBloom.value = lerp(0.8, 1, u); p.lerpVectors(from, to, u); l.set(lerp(30e3, 0, smoothstep(0, 0.6, u)), 0, 0); return lerp(62, 40, u); }, end: () => this.done() };
  }
  private done() { const c = this.c; this.go('after'); this.camOn = 0; this.tree.nan.visible = !this.knew; this.sys(a.set(13e3, 3200, 15e3), a); c.put(a.clone(), this.o.clone(), 200, true); this.surf.cool = 4; this.crew.mode = 'head'; c.pay(4000, 'A whip-round among the comet riders'); c.finish(); this.crew.say(W.FINISH); }
  private after(dt: number) { void dt; }
  spare() {
    const c = this.c; if (!this.ready || !c.within) return false; const S = this.surf; if (!S.on && this.np.length() > 14e3) return false; c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.5); c.combat.shield = c.deals.stats.shield; if (S.on || this.film) return true; if (this.inside) this.out(this.stage === 'ice' ? this.head.down(this.head.long - 40, d0) : this.head.down(60, d0), a); else a.copy(c.here).sub(this.o).setLength(8800).add(this.o); c.put(a.clone(), this.inside ? this.out(this.head.down(this.stage === 'ice' ? this.head.long : 400, d0), b).clone() : this.o.clone(), 100, true); c.announce('The riders pulled you out', 'Your ship is patched up. Go back in.', 5); return true;
  }

  // ------------------------------------------------------------ the picture
  camera(pos: V3, quat: Quat, dt: number): number | null { const f = this.eye(pos, quat, dt); this.eyeQ.copy(quat); return f; }
  private eye(pos: V3, quat: Quat, dt: number): number | null {
    if (!this.ready) return null; if (this.film) { const F = this.film, fov = F.see(F.t, a, b); if (this.stage === 'look') { this.sys(a, pos); this.sys(b, c0); lookQuat(c0.sub(pos), d0.copy(UP).applyQuaternion(this.turn), quat); } else { this.out(a, pos); this.out(b, c0); lookQuat(c0.sub(pos), d0.copy(UP).applyQuaternion(this.nq), quat); } return fov; } const S = this.surf; if (!S.on) return null;
    if (this.behind) { const u = this.slideT / 3.4, w = S.way(a); b.copy(w).multiplyScalar(120 - 20 * u).add(S.p); b.y = Math.max(wave(b.x, b.z, this.clock, S.big) + 12, S.p.y + 16 - 8 * u); b.z += 30 - 60 * u; c0.copy(S.p).sub(b); c0.y = 20; lookQuat(c0, UP, qa); this.sys(b, pos); quat.copy(this.turn).multiply(qa); this.camOn = 0; return 58; }
    // Behind and above, looking where the water is going, whatever the ship is doing about it.
    const R = clamp(this.c.flight.perf.radius, 7, 40), way = S.way(a), sp = clamp(S.speed / 2000, 0, 1.4); b.copy(way).multiplyScalar(-(R * 3.6 + 9) - 7 * sp).add(S.p); b.y += R * 1.15 + 6 + (S.air ? 5 : 0); const fl = wave(b.x, b.z, this.clock, S.big) + 9; if (b.y < fl) b.y = fl; const climb = S.air ? clamp(S.v.y / Math.max(400, S.speed), -0.35, 0.3) * 0.55 : clamp(S.v.y / Math.max(400, S.speed), -0.3, 0.3) * 0.7; d0.copy(way).setY(climb - 0.12); lookQuat(d0, UP, qa); qa.multiply(qb.setFromAxisAngle(c0.set(0, 0, 1), S.air ? 0 : clamp(Math.asin(clamp(e0.set(1, 0, 0).applyQuaternion(S.q).y, -1, 1)) * 0.28, -0.3, 0.3)));
    const k = this.camOn ? damp(5.5, dt) : 1; if (!this.camOn) { this.camOn = 1; this.camQ.copy(qa); this.camP.copy(b).sub(S.p); this.fov = 72; } this.camQ.slerp(qa, k); this.camP.lerp(d0.copy(b).sub(S.p), damp(9, dt)); d0.copy(this.camP).add(S.p); d0.y = Math.max(d0.y, wave(d0.x, d0.z, this.clock, S.big) + 7) - this.kick * 3; this.fov += (70 + 12 * sp + 9 * smoothstep(0, 1, S.surge) - this.fov) * damp(3, dt); this.sys(d0, pos); quat.copy(this.turn).multiply(this.camQ); if (this.c.flight.shake > 0.01) { const s = this.c.flight.shake * 0.012; quat.multiply(qb.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0, 1).normalize()); } return this.fov;
  }
  private draw(dt: number, c: WildCtx) {
    const cam = this.loc(c.cam, e0), S = this.surf, t = this.clock, w = c.world, x = clamp(cam.x, 9e3, 165e3), off = Math.hypot(cam.x - x, cam.y * 1.4, Math.max(0, Math.abs(cam.z - bend(x)) - half(x))), show = smoothstep(32e3, 13e3, off) * smoothstep(1500, 8500, cam.x); this.tail.time.value = this.time % 20000; this.tail.mood.veil.value = show; if (this.stage !== 'slide') this.sea.u.uFront.value.y = Math.max(0, this.sea.u.uFront.value.y - dt * 0.6); this.sea.u.uBig.value = S.big;
    // Where the ship has been.
    if ((this.trackT -= dt) <= 0 && S.on && !S.air) { this.trackT = 0.055; const T = this.track, l = T.pop()!; l.copy(S.p); T.unshift(l); } for (let i = 0; i < TRACK; i++) { const o = this.sea.u.uTrack.value[i]!, l = this.track[i]!; o.set(l.x, l.z, l.y > 9e6 ? 0 : 1 - (i + 1) / TRACK); } if (S.on && !S.air) this.sea.u.uTrack.value[0]!.set(S.p.x, S.p.z, 1); else if (!S.on) this.sea.u.uTrack.value[1]!.z = 0; this.sea.update(cam, t, show);
    this.view.group.quaternion.copy(this.nq); const far = a.copy(c.cam).sub(this.o).length(), q = this.nuc(c.cam, b), in_ = this.apart <= 0 && far < 5000 && (far < ROOM * 1.05 || q.length() < this.head.ground(q.x, q.y, q.z) - 60 && this.head.near(q, { s: 0, d: 0 }).d < 260); this.view.update(this.time, far, in_);
    // One warm thing in the middle.
    const s = lerp(1, GROWN, this.grow), free = this.tree.free, U = this.view.u, T = this.tree.u; this.tree.group.scale.setScalar(s); this.heartK += ((this.apart > 0 ? 0.55 : 0.35 + 1.5 * free + (this.stage === 'wake' ? 1.1 : 0)) - this.heartK) * damp(1.6, dt); qa.copy(this.eyeQ).invert(); this.out(a.copy(CROWN).multiplyScalar(s), a).sub(c.cam).applyQuaternion(qa); (U.uHeart.value as THREE.Vector4).set(a.x, a.y, a.z, 900 * s); U.uHeartC.value.setRGB(1.0 * this.heartK, 0.72 * this.heartK, 0.56 * this.heartK); a.copy(c.here).sub(c.cam); a.addScaledVector(d0.set(0, 0, -1).applyQuaternion(c.flight.quat), 26).applyQuaternion(qa); U.uLamp0.value.set(a.x, a.y, a.z, in_ && !this.film ? 0.75 : 0);
    a.copy(this.o).multiplyScalar(-1).normalize().applyQuaternion(qa); T.uSunV!.value.copy(a); const sun = this.apart > 0 ? 1 : 0; (T.uSunC!.value as THREE.Color).copy(this.star).multiplyScalar(1.5 * sun); (T.uAmb!.value as THREE.Color).setRGB(0.10 + 0.10 * sun + 0.14 * free, 0.16 + 0.05 * sun + 0.06 * free, 0.22 + 0.06 * sun + 0.02 * free); if (far < 60e3) this.tree.update(dt, this.time); if (this.apart <= 0) this.tree.group.visible = far < 9000; else this.tree.group.visible = true;
    // The others, and what they leave on the water.
    const P = this.sparks, R = this.ribbons; P.begin(dt, c.cam); const live = !this.inside && !(this.film && this.stage !== 'look') && (this.stage !== 'split'); this.crew.all.forEach((o, i) => { const p = this.pose[i]!; this.sys(o.p, p.p); p.q.copy(this.turn).multiply(o.q); p.heat = clamp(o.v.length() / 1900, 0.1, 1); p.on = live && p.p.distanceTo(c.cam) < 60e3; if (p.on && !o.air && this.crew.mode !== 'head' && o.v.lengthSq() > 9e4 && Math.random() < dt * 40) { a.set(o.v.x * 0.5, 60 + 50 * Math.random(), o.v.z * 0.5 + (Math.random() - 0.5) * 160).applyQuaternion(this.turn); P.fly(Spark.Puff, p.p, a, 0.9, 8, 46, 0.4, 0.62, 0.8, undefined, 0.6); } if (p.on) R.feed(i, p.p, 26); else R.clear(i); }); this.riders.update(this.time, c.cam, this.pose, P);
    const g = (this.knew && this.stage !== 'after') || this.stage === 'slide' || this.stage === 'look', D = this.crew.all[1]!; this.granRoot.visible = g && this.pose[1]!.on; if (g) { a.copy(D.p).add(d0.set(D.v.x > 0 ? -90 : 90, 6, 105)); if (this.crew.mode !== 'head') a.y = wave(a.x, a.z, t, S.big) + 15; this.sys(a, this.granAt); this.gran.g.quaternion.copy(this.pose[1]!.q).multiply(qb.setFromAxisAngle(UP, Math.PI)); this.gran.h.rotation.y = 0.5 * Math.sin(this.time * 0.5); }
    // The ship’s own.
    const f = c.flight, ship = S.on && !this.film; if (ship) { const r = clamp(f.perf.radius, 7, 40); for (const k of [0, 1]) { a.set((k ? 1 : -1) * r * 0.85, 0, r * 0.4).applyQuaternion(f.quat).add(f.pos); R.feed(3 + k, a, 18); } if (!S.air) { const hard = Math.abs(e0.set(1, 0, 0).applyQuaternion(S.q).y), n = dt * (26 + 190 * hard + 50 * S.drive); for (let i = 0; i < n; i++) if (i + 1 <= n || Math.random() < n - i) { const side = Math.random() < 0.5 ? 1 : -1; a.set(S.v.x * 0.78, 30 + 70 * Math.random() * (0.5 + hard), S.v.z * 0.78 + side * (40 + 130 * Math.random())).applyQuaternion(this.turn); b.copy(S.p); b.y -= RIDE * 0.7; this.sys(b, c0); P.fly(i % 3 ? Spark.Puff : Spark.Glow, c0, a, 0.5 + 0.5 * Math.random(), i % 3 ? 4 : 1.6, i % 3 ? 20 : 0.4, 0.42, 0.66, 0.85, undefined, 0.5); } } } else { R.clear(3); R.clear(4); } P.flush(); const css = this.riders.css; R.flush(c.cam, (l, k, o) => { const e = (1 - k) ** 1.6; if (l < 3) { const q = css[l]!; o.set(q[0] * 0.8 * e, q[1] * 0.8 * e, q[2] * 0.8 * e, 2.6 + 5 * k); } else o.set(0.45 * e, 0.85 * e, 1.1 * e, 0.8 + 2.4 * k); });
    this.marks.update(this.loc(c.cam, e0), this.lane, t, S.big, this.time, show > 0.3 && off < 7000, S.on && Math.cos(S.yaw) < 0 ? 1 : -1, this.gone, this.stage === 'slide', this.fall);
    // Snow going by.
    const snow = clamp(show * smoothstep(5000, 900, Math.abs(cam.y)) * 0.9 + (far < 16e3 && !in_ ? 0.5 * smoothstep(16e3, 7000, far) : 0), 0, 1) * (this.film ? 0 : 1); this.streak.visible = snow > 0.02; if (this.streak.visible) { const m = (v: number) => ((v / 620) % 1 + 1) % 1, u = this.su; a.copy(f.vel).multiplyScalar(S.on ? 0.86 : 0.9); b.copy(c.cam); u.uAt.value.set(m(b.x), m(b.y), m(b.z)); u.uRun.value.copy(a).multiplyScalar(0.03).clampLength(0, 60); u.uMuch.value = snow; const sp = u.uShip.value; a.copy(c.here).sub(c.cam); sp.set(a.x, a.y, a.z, clamp(f.perf.radius, 8, 40)); }
    const on = S.on && !this.film, place = this.racing ? `${ORD[this.place]} of 4, ${clock(this.rideT)}` : this.stage === 'slide' ? `The ice is ${Math.max(0, Math.round(this.lead / 10) * 10)} m behind` : clock(this.rideT), bst = this.stage === 'slide' ? c.best('slide') : c.best('score'); this.hud.update(dt, on, this.score, this.mult, place, bst ? `Best ${Math.round(bst).toLocaleString('en-GB')}` : ''); this.sound.bed(on ? 0.9 : this.np.length() < 9000 ? 0.35 : show * 0.25, on ? S.speed * 2 : f.vel.length(), on ? clamp(S.p.x < 60e3 ? 0.8 : 0.4, 0, 1) * (S.air ? 0.2 : 1) : 0.1, S.air ? 1 : 0); void w;
  }

  // ------------------------------------------------------------ words
  act() {
    if (!this.ready || this.film || !this.c.within && this.my.x < 1e5) return null; const S = this.surf; if (S.on) return null; if (this.stage === 'ice' || this.inside) return null; const dS = Math.hypot(this.my.x - START, this.my.y, this.my.z - bend(START)), up = { label: this.stage === 'ride' ? 'Ride with them' : 'Race to the head', do: () => this.join() };
    if (this.stage === 'after') return this.np.length() < 45e3 ? { label: 'Ride the long slide', do: () => { this.said.add('s2'); this.away_(true); } } : up; if (dS < 30e3) return up; return null;
  }
  prompts(): [string, string][] { if (this.film) return [['Space', 'Skip']]; const S = this.surf; if (!S.on || this.behind) return []; if (S.air ? this.jumps > 5 : this.rideT + this.slideT > 16) return []; return S.air ? [['Mouse', 'Flip and spin'], ['A D', 'Roll'], ['Hold Space', 'Fly off']] : [['Mouse', 'Steer'], ['Shift', 'Boost'], ['Space', 'Jump']]; }
  goal() {
    if (!this.ready || this.film) return null; const T = this.c.spot.name, n = this.run.broken.filter(Boolean).length, S = this.surf; switch (this.stage) {
      case 'ride': return S.on ? { title: T, step: `Stay on the ridge and ride up to the head: ${Math.max(0, Math.round((S.p.x - 9e3) / 1000))} km` } : { title: T, step: 'Fly down on to the tail and ride it. The riders are at the top of it' };
      case 'crack': return { title: T, step: this.np.length() > 9000 ? 'Fly to the head of the comet' : `Shoot the 3 steam caps in the Long Crack (${n} of 3)` };
      case 'down': return { title: T, step: this.inside ? 'Follow the tunnel down' : 'Fly in through the hole in the Long Crack' };
      case 'ice': return { title: T, step: `Melt the ice in the middle (${this.tree.pieces.filter((p) => p.left <= 0).length} of ${PIECES}): shoot it, or push up against it with your engines on` };
      case 'slide': return { title: T, step: `Ride down the tail ahead of the ice: ${Math.max(0, Math.round((FOOT - S.p.x) / 1000))} km` };
      case 'after': return { title: T, step: S.on ? 'Ride to the head' : this.np.length() < 45e3 ? 'Press L to ride the long slide, or fly to the riders to race' : 'Press L to race the riders to the head' }; default: return null; }
  }
  private sight = [{ key: 'wild:comet-0', pos: V(), label: '', sub: undefined as string | undefined, css: '#9fe8ff', edge: true }, { key: 'wild:comet-1', pos: V(), label: '', sub: undefined as string | undefined, css: '#9fe8ff', edge: true }, { key: 'wild:comet-2', pos: V(), label: '', sub: undefined as string | undefined, css: '#9fe8ff', edge: true }];
  sights() {
    const o: typeof this.sight = []; if (!this.ready || this.film || this.stage === 'slide') return o; const put = (p: V3, label: string, sub?: string) => { const s = this.sight[o.length]!; s.pos.copy(p); s.label = label; s.sub = sub; o.push(s); }; const S = this.surf; if (S.on) { if (this.racing) put(this.o, 'The head'); return o; }
    if (this.stage === 'ride') { put(this.sys(this.crew.all[1]!.p, a), 'The comet riders', 'Drop on to the tail beside them'); put(this.o, 'The head'); } else if (this.stage === 'crack') { if (this.np.length() > 9000) put(this.o, 'The head'); else this.run.caps.forEach((s, i) => { if (!this.run.broken[i]) put(this.out(s.at, a), 'Steam cap'); }); } else if (this.stage === 'down') { if (this.inside) put(this.out(this.head.down(Math.min(this.head.long, this.head.near(this.np, { s: 0, d: 0 }).s + 420), d0), a), 'Down'); else put(this.out(this.head.mouth, a), 'The way in'); } else if (this.stage === 'after') { put(this.o, this.knew ? 'The tree' : 'Gran’s tree'); put(this.sys(a.set(START, 400, bend(START)), a).clone(), 'Top of the tail', 'Race the riders'); } return o;
  }
  held() { return this.film ? 'Not just now. Wait a few seconds' : null; }
  dispose() { this.work.return(undefined); this.hud.dispose(); this.sound.dispose(); this.tail?.dispose(); this.sea?.dispose(); this.tree?.dispose(); this.view?.dispose(); this.riders?.dispose(); this.marks?.dispose(); this.sparks?.dispose(); this.ribbons?.dispose(); if (this.streak) { this.streak.removeFromParent(); this.streak.geometry.dispose(); (this.streak.material as THREE.Material).dispose(); } this.granRoot?.removeFromParent(); this.slab?.geometry.dispose(); }
}
const make: WonderMaker = (c) => new Comet(c);
export default make;
