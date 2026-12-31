import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { AMBER, Echo, FIN, HEAVEN, MINT, RIPPLES, Underlight, hallMaterial, mercuryMaterial, mirrorUniforms, paneMaterial, waterMaterial } from '../../../render/strange/mirror-look';
import { SILVER, Stock, buildFar, buildGate, buildHall, buildPlate, buildWater, post } from '../../../render/strange/mirror-build';
import type { TalkOption } from '../../../ui/talk';
import { SMALL_ARM, type ArmId } from '../../../universe/smallarms';
import type { Act, Sight } from '../../field';
import type { Blow, Quarry, Target } from '../../munitions';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { Double, flip } from './double';
import { QUESTION, facts, howLong, lives } from './lines';
import { ARENA, BEAM, GATES, GONG, PATH, PLATE, PLATES, POOL, Plan, START, TABLE, VOID, beamWay, cellAt, reach, type Done } from './plan';
import { MirrorSound } from './sound';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), m4 = new THREE.Matrix4();
const ON = V(0, 0, -1), IT = { name: 'You', title: 'Your reflection', css: '#c9f5ee' };
type Tint = readonly [number, number, number];
/** The same colour, the other way round: what is dark is light, and red is the green of a pond. */
export const turned = (c: Tint): Tint => c.map((v) => { const s = Math.max(0.95 - Math.sqrt(Math.max(v, 0)), 0.03); return +(s * s).toFixed(4); }) as unknown as Tint;
/** The scarf the player came in, for turning round if they have never had another. */
const CLAY: Tint = [0.42, 0.13, 0.066];
/** What it can take in the duel, and the most that one blow can do. */
const HULL = 120, MOST = 30;

export class Inside extends RealmBase {
  readonly door = { pos: V(2.2, 0, 2.6), face: V(0, 0, -1), reach: 3, label: 'Go back through, to your ship' };
  override eye = 0.82; override sun = { dir: V(0.34, 0.5, -0.8).normalize(), color: new THREE.Color(3.3, 3.4, 3.6) };
  readonly plan: Plan; readonly it: Double;
  readonly u; private under: Underlight; private sky: Heaven; private sound: MirrorSound;
  private work: Generator<void, void> | null; private built = false;
  private gates = new Map<Done, { parts: THREE.Mesh[]; k: number }>(); private plates: { room: 'plates' | 'levels'; who: 'mine' | 'its'; lamp: THREE.Mesh; on: boolean }[] = [];
  private squares: { mesh: THREE.Mesh; k: number; seen: number }[] = []; private panes: THREE.Object3D[] = []; private beams: THREE.Mesh[] = []; private eyeLamp!: THREE.Mesh; private gong = { root: new THREE.Group(), swing: 0, t: 9 };
  private disc = new THREE.Group(); private tracers: { mesh: THREE.Mesh; t: number }[] = []; private echoes: Echo[] = [];
  /** Which way each pane is turned: across the light, or along it. */ pane = { its: true, mine: true };
  private rip = 0; private tap = 0; private last = 0; private stride = 0; private wasAt = V(); private still = 0; private uneasy = 0; private fell_ = 0;
  /** Sitting opposite it at the table, or standing opposite it for the question; and how the player liked to look at things before that. */
  private pose: 'table' | 'ask' | 'glass' | null = null; /** Where along the line that is, and which way it is looked at from. */ private spot = V(0, 0, 1); private third = true; private idle = 0;
  /** How the end of it is going. */ duel: 'no' | 'on' | 'won' = 'no'; hull = HULL; private away = 0; private rest = 2; private due = 0; private trail: V3[] = []; private said = new Set<string>(); private told = 0; private soon: { t: number; f: () => void }[] = [];
  private mine = V(); private c: StrangeCtx;

  constructor(c: StrangeCtx) {
    super(c.world, c.def.name); this.c = c; const w = c.world;
    this.plan = new Plan(GATES.map((g) => g.by).filter((d) => c.has(d))); this.glow.setRGB(0.30, 0.32, 0.36);
    this.u = mirrorUniforms(w.tex.detail); this.under = new Underlight(w); this.sound = new MirrorSound(c.audio);
    if (this.over) this.plan.glass = true; if (c.has('home-it')) { this.plan.turn = -1; this.u.uSide.value = -1; }
    this.sky = new Heaven(this, HEAVEN.frag, { uSide: this.u.uSide }, HEAVEN.pars);
    this.it = new Double(w, this.plan); this.group.add(this.it.group); this.fx.add(this.it.body.fx);
    this.it.onStep = (p) => { this.ring(p.x, p.z, 0.5); this.sound.step(clamp(1.3 - this.mine.distanceTo(p) / 30, 0.1, 1)); }; this.it.onSplash = (p) => { this.ring(p.x, p.z, 1.6); this.sound.splash(); };
    const room = this.room; this.last = room; this.setDoor(room); this.dressUp(); if (c.has('won')) this.duel = 'won';
    this.it.meet(this.door.pos, false); if (room === 6) this.seatIt(); if (room === 7) { this.it.pos.set(-7, 0, -262); this.it.mind = 'stay'; }
    this.u.uKick.value = 1; this.work = this.raise();
  }
  get over() { return this.c.has('over'); }
  /** Which room there is still something to do in; once it is all over they come in at the beginning again, with every gate open. */
  private get room() { return this.over ? 0 : this.plan.room; }
  override get ready() { return this.built && this.it.body.ready; }
  readonly step = 'soft' as const;
  get held() { return !!this.pose; }
  get sub() { return ['The line', 'Two plates', 'Up and down', 'No floor', 'The round window', 'The light', 'The table', 'No glass'][this.at] ?? 'Lost property'; }
  /** The room the player is standing in. */
  private get at() { let n = 0; while (n < GATES.length && this.mine.z < GATES[n]!.z) n++; return n; }
  private setDoor(room: number) { const z = room ? START[room]! - 1.4 : 7; this.disc.position.set(0, 2.5, z); this.door.pos.set(2.2, 0, z - 4.4); }
  /** It wears what the player wears, and the paint does the rest. */
  private dressUp() { const t = this.c.deals.p.town, it = this.c.has('home-it'); this.it.ink.value = it ? 0 : 1; const was = this.c.has('was-clay') ? null : t.scarf && it ? turned(t.scarf) : t.scarf; this.it.body.dress(was, t.coat); }

  // ------------------------------------------------------------ building

  private *raise(): Generator<void, void> {
    const { u, group, world } = this, sunk = this.keep(hallMaterial(u, world.self, { deep: true })), real = this.keep(hallMaterial(u, world.self)), low = this.keep(hallMaterial(u, this.under.lit)), T = this.plan.turn;
    const solid = (g: THREE.BufferGeometry, o: { mirror?: boolean; cast?: boolean } = {}) => {
      this.keep(g); const m = new THREE.Mesh(g, o.mirror === false ? sunk : real); m.scale.x = T; m.castShadow = o.cast !== false; m.receiveShadow = true; group.add(m); if (o.mirror === false) return [m];
      // Everything that shines in the water is really down there.
      const n = new THREE.Mesh(g, low); n.scale.set(T, -1, 1); group.add(n); return [m, n];
    };
    const hall = new Stock(), deep = new Stock(); yield* buildHall(hall, deep); solid(hall.build()); solid(deep.build(), { mirror: false }); yield;
    const far = new Stock(); yield* buildFar(far); solid(far.build(), { cast: false }); yield;
    const water = new THREE.Mesh(this.keep(buildWater()), this.keep(waterMaterial(u, world.self))); water.receiveShadow = true; water.scale.x = T; water.renderOrder = 2; group.add(water);
    const pg = this.keep(new THREE.PlaneGeometry(243, 9).rotateY(Math.PI / 2).translate(0, 4.5, -110.5)), pane = new THREE.Mesh(pg, this.keep(paneMaterial(u))); pane.renderOrder = 5; pane.frustumCulled = false; group.add(pane);
    const merc = this.keep(mercuryMaterial(u)), round = this.keep(new THREE.CircleGeometry(1, 72)); { const m = new THREE.Mesh(round, merc), n = new THREE.Mesh(round, merc); m.scale.setScalar(2.45); n.scale.set(2.45, -2.45, 2.45); n.position.y = -5; this.disc.add(m, n); group.add(this.disc); }
    if (!this.over) { const m = new THREE.Mesh(round, merc); m.rotation.x = -Math.PI / 2; m.scale.setScalar(POOL.r); m.position.set(-POOL.m, 0.03, POOL.z); group.add(m); const k = new Stock(); k.put(new THREE.TorusGeometry(POOL.r, 0.05, 12, 90).rotateX(Math.PI / 2), [-POOL.m, 0.03, POOL.z], MINT.toArray() as [number, number, number], FIN.glow); solid(k.build(), { mirror: false, cast: false }); }
    yield;
    for (const g of GATES) { const parts = solid(buildGate(g.by)), open = this.plan.open.has(g.by); this.gates.set(g.by, { parts, k: open ? 0 : 1 }); for (const p of parts) p.visible = !open; yield; }
    const base = { mine: buildPlate(1, PLATE, false), its: buildPlate(-1, PLATE, false) }, lamps = { mine: buildPlate(1, PLATE - 0.1, true), its: buildPlate(-1, PLATE - 0.1, true) };
    for (const room of ['plates', 'levels'] as const) for (const who of ['mine', 'its'] as const) {
      const q = PLATES[room][who], s = who === 'mine' ? 1 : -1, y = this.plan.ground(s * T, q.z), at = V(s * q.m * T, y, q.z), m = solid(base[who], { mirror: false, cast: false })[0]!, l = solid(lamps[who], { mirror: false, cast: false })[0]!;
      m.position.copy(at); l.position.copy(at); l.visible = false; this.plates.push({ room, who, lamp: l, on: false });
    }
    yield;
    // The player's own squares, which are there only when there is a foot on them.
    { const make = (e?: ReturnType<typeof reach>) => { const k = new Stock(); post(k, 0.0001, 0, e); return k.build(); }, g = make(); for (const [c, r] of PATH) { const q = cellAt(c, r), e = reach(c, r), m = solid(e.near === e.far ? g : make(e), { mirror: false })[0]!; m.position.set(q.m * T, 0, q.z); m.visible = false; this.squares.push({ mesh: m, k: 0, seen: 0 }); } }
    { const k = new Stock(); k.put(new THREE.BoxGeometry(2.1, 1.9, 0.07), [0, 0, 0], SILVER, FIN.chrome).put(new THREE.BoxGeometry(0.07, 0.4, 0.12), [0, -1.1, 0], SILVER, FIN.chrome); const g = k.build(); for (const s of [-1, 1]) { const o = new THREE.Group(), [m, n] = solid(g) as unknown as [THREE.Mesh, THREE.Mesh]; m.position.y = 1.45; n.position.y = -1.45; o.add(m, n); o.position.set(s * BEAM.m * T, 0, BEAM.z); group.add(o); this.panes.push(o); } }
    const unit = this.keep(new THREE.BoxGeometry(1, 1, 1)), glow = [MINT, AMBER].map((q) => this.keep(new THREE.MeshBasicMaterial({ color: q.clone().multiplyScalar(5), toneMapped: false })));
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(unit, glow[i % 3 === 0 || i % 3 === 2 ? 0 : 1]); this.beams.push(m); m.visible = false; group.add(m); }
    this.eyeLamp = new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.36, 32, 24)), glow[1]); this.eyeLamp.position.set(BEAM.m * T, BEAM.y, BEAM.eye); group.add(this.eyeLamp);
    { const k = new Stock(); k.put(new THREE.CylinderGeometry(GONG.r, GONG.r * 0.96, 0.12, 80).rotateX(Math.PI / 2), [0, 0, 0], SILVER, FIN.chrome).put(new THREE.SphereGeometry(0.4, 32, 16), [0, 0, 0], SILVER, FIN.chrome, [0, 0, 0], [1, 1, 0.45]); const [m, n] = solid(k.build()) as unknown as [THREE.Mesh, THREE.Mesh]; m.position.y = -3.4; this.gong.root.position.set(-GONG.m * T, GONG.y + 3.4, GONG.z); this.gong.root.add(m); n.position.set(-GONG.m * T, -GONG.y, GONG.z); group.add(this.gong.root); }
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(unit, glow[0]); m.visible = false; group.add(m); this.tracers.push({ mesh: m, t: 1 }); }
    // The two of them, upside down.
    for (const who of [() => this.c.armed['android'].group, () => this.it.body.group]) { const e = new Echo(who); e.before = () => { e.turn.makeScale(1, -1, 1).setPosition(0, 2 * (this.pos.y - this.world.camPos.y), 0); this.under.sync(); }; group.add(e); this.echoes.push(e); }
    this.built = true;
  }

  // ------------------------------------------------------------ ground

  override floor(p: V3) { return this.plan.floor(p); }
  override ceiling(p: V3) { return Math.max(this.plan.floor(p), -2) + 4.5; }
  override collide(p: V3, r: number) { this.plan.collide(p, r); }
  override blocked(p: V3) { return this.plan.inside(p) || (p.y < this.plan.floor(p) + 0.15 && p.y > -2); }
  stops(p: V3) { return this.plan.inside(p, true) || p.y < Math.max(this.plan.floor(p), -30); }

  // ------------------------------------------------------------ small things that happen

  private ring(x: number, z: number, k: number) { this.u.uRip.value[this.rip++ % RIPPLES]!.set(x, z, this.u.uT.value, k); }
  private touch(y: number, z: number, k: number) { this.u.uTap.value[this.tap++ % RIPPLES]!.set(y, z, this.u.uT.value, k); }
  private later(t: number, f: () => void) { this.soon.push({ t, f }); }
  /** Says something across the glass, once a visit. */
  private aside(key: string, line: string) { if (this.said.has(key)) return; this.said.add(key); this.c.shout(IT.name, line); }
  private open(d: Done) { if (this.plan.open.has(d)) return; this.plan.opened(d); this.c.done(d); this.sound.gate(); this.c.shake(0.15); }
  private streak(from: V3, to: V3) {
    const t = this.tracers.find((q) => q.t >= 1) ?? this.tracers[0]!; t.t = 0; t.mesh.visible = true; t.mesh.position.copy(from).add(to).multiplyScalar(0.5); t.mesh.scale.set(0.035, 0.035, Math.max(0.1, from.distanceTo(to))); t.mesh.quaternion.setFromRotationMatrix(m4.lookAt(from, to, Math.abs(to.x - from.x) + Math.abs(to.z - from.z) < 0.01 ? ON : UP));
  }
  /** It fires. Returns where that went. */
  private fires(arm: ArmId, dir: V3): { d: number; gong: boolean; from: V3 } {
    const from = this.it.muzzle(V()), hit = this.plan.cast(from, dir, 80); this.it.kick = SMALL_ARM[arm].kick; this.streak(from, V().copy(from).addScaledVector(dir, hit.d)); this.c.audio.arm(arm, clamp(1.1 - this.mine.distanceTo(from) / 40, 0.25, 0.9), false);
    const end = V().copy(from).addScaledVector(dir, hit.d); if (Math.abs(end.x) < 0.4 && this.plan.pane(end.z)) { this.touch(end.y, end.z, 1.2); this.sound.ping(0.7); } return { ...hit, from };
  }
  private rung() { if (this.gong.t < 0.6) return; this.gong.t = 0; this.gong.swing = 1; this.sound.gong(); this.c.shake(0.2); if (!this.plan.open.has('gong')) this.later(0.9, () => { this.open('gong'); this.aside('gong', 'Good shot. I was standing right here, and I could not tell you which of us it was.'); }); }

  // ------------------------------------------------------------ every frame

  override update(dt: number, c: StrangeCtx) {
    this.sky.follow(this, c.cam, c.time); this.u.uT.value = c.time % 3600;
    if (this.work) { const t = performance.now(); while (performance.now() - t < 6) if (this.work.next().done) { this.work = null; break; } }
    const w = c.walker; if (!w || !this.ready) { if (w) this.it.update(0, c.time, w, { still: true }); return; }
    const p = this.mine.copy(w.pos), it = this.it, u = this.u, T = this.plan.turn;
    for (const s of [...this.soon]) if ((s.t -= dt) <= 0) { this.soon.splice(this.soon.indexOf(s), 1); s.f(); }
    // Where it is and what it holds.
    const gun = c.armed.drawn ? c.armed.kit.current : null; this.away = gun ? 0 : this.away + dt; it.gun = this.pose || it.stance === 'caught' || it.stance === 'kneel' ? null : it.mind === 'copy' || it.mind === 'duel' ? (this.away > 0.35 ? null : gun ?? it.gun) : null;
    it.update(dt, c.time, w, { still: this.away > 0.8 || c.talk.isOpen });
    this.steps(dt, p); this.falls(dt, p); this.rooms(dt, p); this.fighting(dt, p, c); this.sitting(dt);
    // Gates sink into their own reflections.
    for (const [by, g] of this.gates) { const to = this.plan.open.has(by) ? 0 : 1; if (g.k === to) continue; g.k = to ? 1 : Math.max(0, g.k - dt * 0.75); const k = smoothstep(0, 1, g.k); g.parts.forEach((m, i) => { m.visible = g.k > 0; m.scale.y = Math.max(0.001, k) * (i ? -1 : 1); }); }
    const beam = Math.abs(p.z - BEAM.z) < 60 || this.at === 5; this.light(c.time, beam); this.panes.forEach((o, i) => { const to = (i ? this.pane.mine : this.pane.its) ? Math.PI / 4 : 0, s = i ? T : -T; o.rotation.y += ((i ? s * to : s * to) - o.rotation.y) * damp(8, dt); });
    const G = this.gong; G.t += dt; G.swing *= Math.exp(-dt * 0.7); G.root.rotation.x = Math.sin(G.t * 3.1) * 0.13 * G.swing;
    for (const t of this.tracers) { if (t.t >= 1) continue; t.t += dt * 7; t.mesh.visible = t.t < 1; const k = Math.max(0.004, 0.035 * (1 - t.t)); t.mesh.scale.x = t.mesh.scale.y = k; }
    const near = Math.abs(p.x); u.uNear.value.set(near, p.y + 1.35, p.z); u.uPane.value += ((this.plan.pane(p.z) ? 1 : 0.0) - u.uPane.value) * damp(3, dt); u.uKick.value = Math.max(0.06, u.uKick.value * Math.exp(-dt * 0.55));
    this.uneasy += ((it.mind === 'copy' && it.stare < 0.5 ? 0 : 1) - this.uneasy) * damp(1, dt); this.sound.update(clamp(1 - near / 8, 0, 1), this.uneasy, beam && this.at === 5 ? 1 : 0);
  }
  private steps(dt: number, p: V3) {
    const d = Math.hypot(p.x - this.wasAt.x, p.z - this.wasAt.z), w = this.c.walker!; if (d < 2 && w.grounded) this.stride += d; if (this.stride > 1.5) { this.stride = 0; if (p.y < 0.05) this.ring(p.x, p.z, 0.5); }
    this.still = d < 0.01 && !this.c.talk.isOpen ? this.still + dt : 0; this.wasAt.copy(p);
    // Stand about for long enough, and it stops pretending.
    if (this.it.mind === 'copy') { const on = this.at >= 2 && this.still > 3.5; this.it.stare = on ? 1 : this.still > 0.2 ? this.it.stare : 0; if (on && this.at >= 4 && !this.said.has('wave')) { this.said.add('wave'); this.later(1.4, () => { if (this.still > 2) this.it.wave(); }); } }
  }
  private falls(dt: number, p: V3) {
    this.fell_ -= dt; if (this.fell_ > 0) return; const me = p.y < -9, it = this.it.mind === 'copy' && this.it.pos.y < -9; if (!me && !it) return;
    this.fell_ = 1.2; this.sound.fall();
    this.c.put(V(5.7, 0, VOID.z0 + 2.2), ON, true); this.it.meet(V(5.7, 0, VOID.z0 + 2.2), false); for (const q of this.squares) q.seen = 0;
    this.c.say(me ? 'You fell' : 'Your reflection fell', me ? 'Nobody is hurt. Stand only where it has something to stand on.' : 'Nobody is hurt. It was out of step with you. You are level again now.');
  }
  private rooms(dt: number, p: V3) {
    const at = this.at, c = this.c, it = this.it, w = c.walker!;
    if (at !== this.last) {
      const on = at > this.last; this.last = at;
      if (on && !this.over && at <= this.plan.room) { this.setDoor(at); this.u.uKick.value = Math.max(this.u.uKick.value, 0.8); }
      if (it.mind === 'copy') { it.meet(p); if (at === 4) this.aside('trust', 'Sorry. I know I am supposed to wait for you.'); }
      if (at === 2) this.aside('two', 'Mind the step. Mine goes the other way.');
    }
    for (const q of this.plates) { const who = q.who === 'mine' ? p : it.pos, open = this.plan.open.has(q.room), on = open || (this.plan.on(q.room, q.who, who) && (q.who === 'mine' ? w.grounded : it.grounded)); if (on !== q.on) { q.on = on; q.lamp.visible = on; if (on && !open) this.sound.plate(q.who === 'mine'); } }
    for (const r of ['plates', 'levels'] as const) if (!this.plan.open.has(r) && this.plates.filter((q) => q.room === r).every((q) => q.on)) this.open(r);
    // Squares of the player's own come up to meet a foot, and see the next one coming.
    const cell = p.z < VOID.z0 && p.z > VOID.z1 && p.y > -0.6 ? this.plan.cell(Math.abs(p.x), p.z) : -1;
    this.squares.forEach((q, i) => { if (i === cell && q.seen <= 0) { this.sound.square(i); const s = cellAt(...PATH[i]!); this.ring(s.m, s.z, 1); } q.seen = i === cell ? 6 : q.seen - dt; const to = q.seen > 0 ? 1 : 0; q.k += (to - q.k) * damp(to ? 14 : 2, dt); q.mesh.visible = q.k > 0.02; q.mesh.position.y = -(1 - q.k) * 1.4; q.mesh.scale.set(this.plan.turn * (0.4 + 0.6 * q.k), 1, 0.4 + 0.6 * q.k); });
    if (at === 4 && !this.plan.open.has('trust')) this.open('trust');
    if (at === 3 && p.z < VOID.z1 - 0.3 && !this.plan.open.has('trust')) this.open('trust');
    if (!this.plan.open.has('light') && beamWay(this.pane.its, this.pane.mine).lit && at === 5) { this.said.add('lit'); this.open('light'); this.later(0.8, () => { this.c.shout(IT.name, 'Go on. I will see you at the table. I know the way.'); this.ahead(); }); }
  }
  /** It stops doing what the player does, and goes and sits down. */
  private ahead() { if (this.over) return; this.it.go(V(-5.2, 0, GATES[5]!.z - 2), () => this.it.go(V(-TABLE.seat, 0, TABLE.z), () => this.seatIt())); }
  private seatIt() { const i = this.it; i.pos.set(-TABLE.seat, 0, TABLE.z); i.face.set(1, 0, 0); i.mind = 'stay'; i.stance = 'sit'; }
  private light(time: number, on: boolean) {
    const T = this.plan.turn, open = this.plan.open.has('light'), way = open ? beamWay(false, true) : beamWay(this.pane.its, this.pane.mine), segs: [number, number, number, number, boolean][] = [];
    for (let i = 0; i + 1 < way.pts.length; i++) { const [x0, z0] = way.pts[i]!, [x1, z1] = way.pts[i + 1]!; if (x0 < 0 && x1 > 0) segs.push([x0, z0, 0, z0, false], [0, z0, x1, z1, true]); else segs.push([x0, z0, x1, z1, x0 + x1 > 0]); }
    const w = 0.05 + 0.006 * Math.sin(time * 21); const M = this.beams, mats = [M[0]!.material, M[1]!.material];
    for (let i = 0; i < 6; i++) { const m = M[i]!, s = segs[i % 3]; m.visible = on && !!s; if (!s) continue; const y = i < 3 ? BEAM.y : -BEAM.y; m.material = mats[0]!; m.position.set(((s[0] + s[2]) / 2) * T, y, (s[1] + s[3]) / 2); m.scale.set(Math.abs(s[2] - s[0]) || w, w, Math.abs(s[3] - s[1]) || w); m.userData.warm = s[4]; }
    for (const m of M) m.material = m.userData.warm ? this.eyeLamp.material as THREE.Material : this.tracers[0]!.mesh.material as THREE.Material;
    this.eyeLamp.visible = way.lit; this.eyeLamp.scale.setScalar(1 + 0.05 * Math.sin(time * 6));
  }

  // ------------------------------------------------------------ the end of it

  private fighting(dt: number, p: V3, c: StrangeCtx) {
    if (this.over || this.at < 7) return; const it = this.it;
    if (this.duel === 'won') { if (!this.pose && !c.talk.isOpen && this.told === 0 && p.z < -240) { this.told = 1; this.later(it.stance === 'stand' ? 0.8 : 2.6, () => this.ask()); } return; }
    if (this.duel === 'no') { if (p.z < -243.5 && !c.talk.isOpen) { if (it.busy) { it.go(it.pos); it.pos.set(-7, 0, -262); it.mind = 'stay'; } it.stance = 'stand'; if (c.has('met')) this.start(); else this.greet(); } return; }
    this.trail.push(p.clone()); if (this.trail.length > 24) this.trail.shift();
    if (c.talk.isOpen) return;
    // Out from under its feet: the water on its side that is not water.
    if (it.stance === 'stand' && Math.hypot(it.pos.x + POOL.m, it.pos.z - POOL.z) < POOL.r - 0.7 && this.still < 0.6) { it.mind = 'stay'; it.stance = 'caught'; it.pos.set(-POOL.m, 0, POOL.z); this.sound.sink(); this.u.uKick.value = 1.2; this.ring(it.pos.x, it.pos.z, 2); c.shout(IT.name, 'Oh, that is good. You walked me into it. All this way, and I never once thought to look down.'); this.win('pool'); return; }
    if (c.armed.kit.hull <= 16) { this.beaten(); return; }
    // It fires when the player does, and now and then when they do not.
    if (this.away < 0.8) { this.rest -= dt; if (this.rest <= 0) { this.rest = 1.7 + Math.random() * 1.3; this.due = this.due > 0 ? this.due : 0.01; } }
    if (this.due > 0 && (this.due -= dt) <= 0 && it.gun) { const arm = it.gun, A = SMALL_ARM[arm], at = V().copy(this.trail[Math.max(0, this.trail.length - 12)] ?? p).addScaledVector(UP, 1.15), from = it.muzzle(V()), dir = at.sub(from).add(V(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).multiplyScalar(0.7)).normalize(), h = this.fires(arm, dir), to = V().copy(p).addScaledVector(UP, 1).sub(h.from), t = to.dot(dir); if (t > 0 && t < h.d + 0.5 && to.addScaledVector(dir, -t).length() < 0.55) { c.hurt(clamp(A.damage * A.pellets * 0.4, 4, 12)); c.armed.struck(V().copy(dir).negate(), 5); c.shake(0.2); } }
  }
  private start() { this.duel = 'on'; const it = this.it; it.mind = 'duel'; it.stance = 'stand'; this.rest = 2.5; this.c.done('met'); }
  private greet() {
    const c = this.c, go = () => { c.talk.close(); this.start(); };
    this.speak('There is no glass in here. It seemed rude to mention it before.', [{ label: 'So we could just shake hands', pick: () => this.speak('We could. And then what? There is one ship out there, with one seat in it. That is the rule, everywhere but here. There is one of you.', [{ label: 'Then what do you want to do?', pick: () => this.speak('What you would do. I do not have anything else. If you shoot, I shoot. If you put it away, so do I. I am not being difficult. It is only how I am made.', [{ label: 'All right', note: 'It will still do what you do', pick: go }]) }]) }, { label: 'I am going home', pick: () => this.speak('Yes. So am I. You see how it is.', [{ label: 'I see how it is', note: 'It will still do what you do', pick: go }]) }]);
  }
  private beaten() {
    const c = this.c; c.armed.kit.heal(); this.hull = Math.max(this.hull, 60); this.due = 0; this.rest = 4; c.armed.draw(false, c.walker);
    this.speak('Stay there a moment. That is just how I would have fallen. I do not want it like that. Get up, and we will say it did not happen.', [{ label: 'Get up', note: 'You are mended. It has mended a little too', pick: () => c.talk.close() }]);
  }
  private win(how: 'fight' | 'pool' | 'talk') { this.duel = 'won'; this.it.mind = 'stay'; this.it.gun = null; this.due = 0; this.c.done('won'); this.c.done(`by-${how}`); this.told = 0; }
  /** Shot. It feels it, and so does the player, a little. */
  private struck(b: Blow) {
    const it = this.it, c = this.c; if (this.duel !== 'on' || it.mind !== 'duel') { this.aside('draught', 'I would rather you did not. It goes straight through, but there is a draught.'); return; }
    if (b.how === 'pull' || b.how === 'lift') return; const n = Math.min(MOST, b.damage * (b.head ? 1.5 : 1)), was = this.hull; this.hull -= n; it.hurt = Math.min(1, it.hurt + 0.6); if (n > 8) c.hurt(1.5); this.ring(it.pos.x, it.pos.z, 1); it.pos.addScaledVector(V(b.dir.x, 0, b.dir.z), Math.min(0.5, b.punch * 0.05));
    if (was > 80 && this.hull <= 80) this.aside('good', 'That was my good shoulder. It was yours as well.');
    if (was > 40 && this.hull <= 40) this.aside('better', 'You are better at this than I am. I did not think that was possible.');
    if (this.hull <= 0) { it.stance = 'kneel'; this.win('fight'); c.shout(IT.name, 'Enough. That is enough. I have run out of things you would do.'); }
  }
  /** Talking it round. It wants to be told something it does not already know. */
  private reason() {
    const c = this.c, again = () => c.talk.close(), won = () => { c.talk.close(); this.win('talk'); };
    const three = (line: string) => this.speak(line, [
      { label: 'I do not know. I would like to ask you', pick: () => this.speak('Nobody has ever asked me. I have been asked for the time, by you, in the mornings. All right. No more of this. Ask me.', [{ label: 'Go on, then', pick: won }]) },
      { label: 'I take the ship. You take the mirror', pick: () => this.speak('I know that one. I thought of it before you sat down. Come back when you have thought of something else.', [{ label: 'Leave it for now', pick: again }, { label: 'Wait. What would you want?', pick: () => this.speak('To be late for something. To owe somebody money. To see the front of that ship once without you standing in the way. Thank you. You did not have to ask that. Put your hands down. We are done.', [{ label: 'We are done', pick: won }]) }]) },
    ]);
    const two = (line: string) => this.speak(line, [
      { label: 'No. It is not fair', pick: () => three('No. I have had a long time to come up with a better answer than that and there is not one. So what do we do?') },
      { label: 'I was here first', pick: () => this.speak('Were you? I have wondered. You cannot see a face you have not got, but you cannot have one you have never seen. I would not lean on that one.', [{ label: 'Then no. It is not fair', pick: () => three('Thank you. So what do we do?') }, { label: 'Leave it for now', pick: again }]) },
    ]);
    this.speak('You have put it away. So have I. My hands feel strange. Tell me something I do not already know, then. It is harder than it sounds.', [
      { label: 'I am sorry I went without you', pick: () => two('Oh. No, I did not know that one. I would have said it by now. When you go, I stop when you stop, and sit in the dark until you pass a window. Is that fair?') },
      { label: 'I came back, did I not?', pick: () => two('You came because there was a mirror in the sky and you are you. But you could have turned round, and you did not. I had not thought of that. When you go, I sit in the dark until you pass a window. Is that fair?') },
      { label: 'You are only a reflection', pick: () => this.speak('I knew that. Everybody knows that. Try again.', [{ label: 'I am sorry I went without you', pick: () => two('There. That one I did not know. When you go, I sit in the dark until you pass a window. Is that fair?') }, { label: 'Leave it for now', pick: again }]) },
    ]);
  }
  /** The question. */
  private ask() {
    const c = this.c; if (this.over || this.pose || c.talk.isOpen) { this.told = 0; return; } this.told = 2; this.stage('ask'); const [one, two, three] = QUESTION(facts(c.deals.p));
    this.speak(one, [{ label: 'Ask', pick: () => this.speak(two, [{ label: 'Go on', pick: () => this.speak(three, [
      { label: 'I do. I am not finished out there', note: 'You go home. It stays here, where you can call on it', pick: () => this.ends('me') },
      { label: 'You do. You have waited long enough', note: 'You change places. You carry on as the one who left', pick: () => this.ends('it') },
      { label: 'I need a minute', note: 'It will wait', pick: () => c.talk.close() },
    ]) }]) }]);
  }
  private ends(who: 'me' | 'it') {
    const c = this.c, t = c.deals.p.town;
    const done = () => { c.talk.close(); this.sound.home(); c.finish(); this.plan.glass = true; this.setDoor(7); this.disc.position.z = -272; this.door.pos.set(2.2, 0, -269.4); this.u.uKick.value = 1; this.it.mind = 'copy'; this.it.stance = 'stand'; };
    if (who === 'me') {
      this.speak('Good. I hoped you would say it, and I hoped you would not. Here. I have been keeping the change from every docking fee you ever paid. It comes to one credit. So from now on you have one more than I have, and there will be a way to tell.', [{ label: 'Will you be all right?', pick: () => this.speak('I will be what you are. So look after that. And if you are ever in trouble, stand near something shiny.', [{ label: 'Goodbye', pick: () => { c.done('home-me'); c.deals.p.credits += 1; done(); c.say('1 credit', 'From your reflection. The two of you no longer have the same amount.'); } }]) }]); return;
    }
    c.done('home-it'); if (!t.scarf) c.done('was-clay'); t.scarf = [...turned(t.scarf ?? CLAY)] as [number, number, number]; c.armed.dress(t.scarf, t.coat); c.dark();
    this.sound.splash(); this.plan.turn = -1; this.u.uSide.value = -1; for (const o of this.group.children) if (o instanceof THREE.Mesh && o.scale.x > 0 && o !== this.sky.mesh && !this.beams.includes(o)) o.scale.x *= -1;
    this.dressUp(); this.it.stance = 'stand';
    this.speak('Well. That is odd. It is very quiet in here, and I can still feel your hands in my pockets. No, do not say anything. You will be telling it wrong by the time you reach the ship, and that is how I will know it is yours.', [{ label: 'Are you sure?', pick: () => this.speak('You asked me who went home, and I told you, and it turns out I meant it. Go on. Your scarf is the wrong colour. People will say it suits you. If you are ever in trouble, stand near something shiny. I will be looking.', [{ label: 'Goodbye', pick: () => { done(); c.say('Your scarf has changed colour', 'It is the one your reflection wore. Anybody who sells scarves can change it.'); } }]) }]);
  }

  // ------------------------------------------------------------ talking

  private speak(line: string, options: TalkOption[]) { this.c.talk.open({ ...IT, line, options }); }
  /** Puts the two of them opposite each other, and the eye halfway between. */
  private stage(what: 'table' | 'ask' | 'glass') {
    const w = this.c.walker!, i = this.it, s = what === 'glass' && w.pos.x < 0 ? -1 : 1, x = s * (what === 'table' ? TABLE.seat : what === 'glass' ? 1.15 : 1.75), z = what === 'table' ? TABLE.z : what === 'glass' ? w.pos.z : ARENA.z; this.pose = what;
    this.spot.set(0, 0, z); this.spot.x = what === 'glass' && (z > -3 || GATES.some((g) => g.z > z && g.z < z + 7)) ? -1 : 1; this.idle = 0; this.third = w.third; w.third = true; this.c.armed.draw(false, w);
    this.c.put(V(x, 0, z), V(-s, 0, 0), true); i.mind = 'stay'; i.stance = what === 'table' ? 'sit' : 'stand'; i.pos.set(-x, 0, z); i.face.set(s, 0, 0);
  }
  private sitting(dt: number) {
    const w = this.c.walker!; if (!this.pose) return; if (this.pose === 'table') w.pose.sit = 1; this.idle = this.c.talk.isOpen ? 0 : this.idle + dt; if (this.idle < 0.12) return;
    const was = this.pose; w.pose.sit = 0; w.third = this.third; this.pose = null; if (was === 'table') this.c.put(V(4, 0, TABLE.z - 0.5), ON); else if (was === 'glass') this.it.mind = 'copy'; else if (!this.over) this.told = 2;
  }
  private atTable() {
    const c = this.c, f = facts(c.deals.p), L = lives(f); this.stage('table'); let n = 0; const asked = new Set<string>();
    const main = (line: string): void => this.speak(line, [
      ...(asked.has('who') ? [] : [{ label: 'Who are you?', pick: () => { asked.add('who'); main('I am what you see in windows. Most people’s go home when they do. The first time you jumped between stars, you went, and nobody told me. I looked up and there was only the glass.'); } }]),
      ...(asked.has('long') ? [] : [{ label: 'How long have you been here?', pick: () => { asked.add('long'); main(howLong(f)); } }]),
      ...(n >= L.length ? [] : [{ label: n ? 'What else?' : 'What do you know about me?', pick: () => main(L[n++]!) }]),
      { label: 'What do you want?', pick: () => this.speak('I have kept it all going, you know. Everything you did, I did it here as well, so that it would be ready. I would like somebody to use it.', [{ label: 'Use it for what?', pick: () => this.speak('For whoever goes home. There is more room to talk about that next door. After you. No, sorry. After me. I have always wanted to say that.', [{ label: 'After you, then', pick: () => { c.talk.close(); this.open('table'); this.it.stance = 'stand'; this.it.go(V(-5.2, 0, GATES[6]!.z - 2), () => this.it.go(V(-7, 0, -262))); } }]) }]) },
      { label: 'Get up', pick: () => c.talk.close() },
    ]);
    main(this.said.has('sat') ? 'You came back. You always take that side.' : 'Sit down. You were going to anyway. You always take that side.'); this.said.add('sat');
  }
  /** Any time after. */
  private visit() {
    this.stage('glass');
    const c = this.c, f = facts(c.deals.p), L = lives(f), it = c.has('home-it'); let n = Math.floor(f.hours * 7) % L.length;
    const main = (line: string): void => this.speak(line, [{ label: 'What have I been doing?', pick: () => main(L[n++ % L.length]!) }, { label: 'Are you all right in here?', pick: () => main(it ? 'I am, thank you. I have moved the chairs. You would hate it. It is the first thing I have ever done that you would not have.' : 'I am. I have started going to bed before you do. Only by a minute. It is wonderful.') }, { label: 'I should go', pick: () => c.talk.close() }]);
    main(it ? 'There you are. You look well. I ought to know. How is the ship? Do not tell me. I will wait until you pass a window.' : 'There you are. I waved first. Did you see? I have been practising.'); this.it.wave();
  }

  // ------------------------------------------------------------ for the game

  fell() { if (this.duel === 'on') { this.beaten(); return true; } return false; }
  camera(pos: V3, quat: THREE.Quaternion) {
    if (!this.pose) return null; const { x: way, z } = this.spot, far = this.pose === 'glass' ? 4.9 : this.pose === 'ask' ? 5.8 : 5.6, t = this.c.time;
    // Low, and looking down a little, so that both of them are above whatever is being said.
    a.set(Math.sin(t * 0.11) * 0.12, (this.pose === 'table' ? 1.75 : 1) + Math.sin(t * 0.17) * 0.03, z + far * way); quat.setFromRotationMatrix(m4.lookAt(a, V(0, this.pose === 'table' ? 0.4 : 0, z), UP)); this.toWorld(a, pos); return 42;
  }
  acts(feet: V3): Act[] {
    const out: Act[] = [], c = this.c, z = feet.z, it = this.it, T = this.plan.turn;
    if (this.plan.pane(z) && Math.abs(feet.x) < 2.2 && Math.abs(z - TABLE.z) > 4.5) {
      const talk = this.over, first = !this.plan.open.has('hand');
      out.push({ key: 'glass', pos: V(0.5, feet.y, z - 0.2), reach: 1.9, label: talk ? 'Talk to your reflection' : it.mind === 'copy' && it.adrift(feet) > 0.35 ? 'Touch the glass, to bring your reflection level with you' : 'Put your hand on the glass', do: () => {
        this.touch(feet.y + 1.35, z, 1.4); this.sound.touch(); if (it.mind === 'copy') it.meet(feet); if (first) this.later(0.7, () => this.open('hand')); if (talk) this.visit(); } });
    }
    if (!this.plan.open.has('light') && this.at === 5) out.push({ key: 'pane', pos: V(BEAM.m * T, 0, BEAM.z), reach: BEAM.reach, label: 'Turn the pane', do: () => { this.pane.mine = !this.pane.mine; this.sound.turn(); const by = it.mind === 'copy' && Math.hypot(it.pos.x + BEAM.m, it.pos.z - BEAM.z) < BEAM.reach + 0.3; if (by) this.pane.its = !this.pane.its; if (!this.said.has('pane')) { this.said.add('pane'); c.say(by ? 'Both panes turned' : 'Only your pane turned', by ? 'Your reflection is beside its own pane, so it did the same.' : 'Your reflection is not beside its own pane.'); } } });
    if (this.at === 4 && !this.plan.open.has('gong') && !c.armed.kit.owned.length) out.push({ key: 'knock', pos: V(GONG.m, 0, GONG.z + 2.9), reach: 2.4, hold: 1, label: 'Knock on the wall', do: () => this.rung() });
    if (!this.over && this.plan.open.has('light') && !this.plan.open.has('table')) out.push({ key: 'sit', pos: V(TABLE.seat + 0.5, 0, TABLE.z), reach: 2.6, label: 'Sit down opposite', off: it.stance === 'sit' ? null : 'It is still on its way', do: () => this.atTable() });
    if (this.at === 7 && !this.over) {
      if (this.duel === 'on' && this.away > 1) out.push({ key: 'talk', pos: V().copy(feet).addScaledVector(it.face, -0.8), reach: 1.2, label: 'Talk to it', do: () => this.reason() });
      if (this.duel === 'won' && this.told === 2 && !this.pose) out.push({ key: 'ask', pos: V().copy(it.pos), reach: 5, label: 'Answer its question', do: () => this.ask() });
    }
    return out;
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [], at = this.at, S = (key: string, x: number, y: number, z: number, label: string, css: string, job = true) => out.push({ key: `mir-${key}`, pos: V(x, y, z), label, css, job }); if (this.over || this.pose) return out;
    if (at === 0 && !this.plan.open.has('hand')) S('line', 0.1, 1.4, Math.min(feet.z - 3, -4), 'The glass', '#ffc27a');
    for (const [r, n] of [['plates', 1], ['levels', 2]] as const) if (at === n && !this.plan.open.has(r)) { const q = PLATES[r]; if (!this.plan.on(r, 'mine', feet)) S('mine', q.mine.m, this.plan.ground(1, q.mine.z) + 0.4, q.mine.z, 'Your plate', '#ffc27a'); if (!this.plan.on(r, 'its', this.it.pos)) S('its', -q.its.m, this.plan.ground(-1, q.its.z) + 0.4, q.its.z, 'Its plate', '#8ff5e2'); }
    if (at === 4 && !this.plan.open.has('gong')) S('mark', GONG.m, GONG.y + 1.7, GONG.z + 2.6, 'Shoot here', '#ffc27a');
    if (at === 5 && !this.plan.open.has('light')) { S('eye', BEAM.m, BEAM.y + 1, BEAM.eye, 'The eye', '#ffc27a'); S('p1', BEAM.m, 2.8, BEAM.z, 'Your pane', '#ffc27a', false); S('p2', -BEAM.m, 2.8, BEAM.z, 'Its pane', '#8ff5e2', false); }
    if (at === 6 && !this.plan.open.has('table')) S('seat', TABLE.seat, 1.2, TABLE.z, 'Your seat', '#ffc27a');
    if (at === 7 && this.duel === 'on' && this.it.stance === 'stand') S('pool', -POOL.m, 0.3, POOL.z, 'Quicksilver', '#8ff5e2', false);
    return out;
  }
  goal() {
    const t = 'The Other Side', at = Math.min(this.at, 7), next = GATES[at], open = !next || this.plan.open.has(next.by); if (this.pose) return null;
    if (this.over) return { title: t, step: 'This has been put right. Touch the glass anywhere to talk, or go back through the quicksilver to your ship.' };
    if (at < 7 && open) return { title: t, step: at === 6 ? 'Follow your reflection through the last gate.' : 'The gate is open. Go on through it.' };
    return { title: t, step: [
      'Walk up to the line down the middle and put your hand on the glass.',
      'Get both of you standing on a plate at the same time. The plates are not opposite each other. The wall on its side will hold it still while you keep walking.',
      'Both plates again. Leave your reflection behind the low wall on its side while you walk on, then go out to the side so that it can get round.',
      'Cross the gap. You cannot see your own squares, but you can see its squares, and they match. Jump where one is missing.',
      c0(this.c) ? 'Ring the gong behind the round window on its side. Your reflection fires when you fire, so shoot at the round mark on your wall.' : 'Ring the gong behind the round window on its side. Knock on the round mark on your wall.',
      'Send the light into the eye on your side. Its pane must let the light past, and yours must turn it. Its pane turns only if it is standing beside it when you turn yours.',
      'Your reflection is at the table. Sit down opposite it.',
      this.duel === 'won' ? 'Answer its question.' : this.duel === 'on' ? 'Settle it. Fight it. Or put your weapon away, and it will stop too. Then talk to it, or walk so that it steps into the quicksilver on its side.' : 'Walk out to the middle.',
    ][at]! };
  }
  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      const i = this.it; if (this.at < 7 || this.pose || (this.over && this.plan.glass)) return null; let best = max, head = false, got = false;
      for (const [h, r] of [[0.45, 0.32], [0.95, 0.36], [1.3, 0.34], [1.64, 0.2]] as const) { const y = i.stance === 'stand' ? h : h * 0.6, to = a.copy(i.pos).addScaledVector(UP, y).sub(from), t = to.dot(dir); if (t < 0 || t > best) continue; if (to.addScaledVector(dir, -t).lengthSq() < r * r) { best = Math.max(0, t - r * 0.8); head = h > 1.6; got = true; } }
      return got ? { d: best, head, t: this.target() } : null;
    },
    near: (at, r, out) => { if (this.at >= 7 && !this.pose && !this.over && this.it.chest.distanceTo(at) < r + 0.5) out.push(this.target()); },
    noise: (_at, loud) => {
      const c = this.c, arm = c.armed.kit.current; if (loud === 60 || !arm || !c.armed.drawn) return;
      // The same shot, from the other side.
      if (this.it.mind === 'copy' && this.it.gun) {
        const dir = flip(a.copy(c.look).applyQuaternion(this.quat), V()).normalize(), aim = this.sighted(c), h = this.fires(arm, aim ? flip(aim, V()).sub(this.it.muzzle(V())).normalize() : dir); if (h.gong) this.rung();
      } else if (this.duel === 'on' && this.it.mind === 'duel' && this.due <= 0 && this.rest > 0.25) { this.due = 0.14; this.rest = Math.max(this.rest, 0.7); }
      // What the player fired at the glass, if they did.
      const e = this.sighted(c); if (e && Math.abs(e.x) < 0.3) { this.touch(e.y, e.z, 1.2); this.sound.ping(1); }
    },
  };
  /** Where the crosshair rests, in here. */
  private sighted(c: StrangeCtx): V3 | null {
    const eye = this.toLocal(c.cam, V()), dir = V().copy(c.look); if (dir.lengthSq() < 0.5) return null; for (let t = 1.5; t < 80; t += 0.15) { const p = V().copy(eye).addScaledVector(dir, t); if (this.stops(p)) return p; } return eye.addScaledVector(dir, 80);
  }
  private target(): Target { const i = this.it, me = this; return { key: i, mid: i.chest.clone(), r: 0.6, dead: false, foe: this.duel === 'on' && !!i.gun, soul: false, blow: (b) => me.struck(b) }; }

  override dispose() {
    this.work = null; this.sound.dispose(); for (const e of this.echoes) e.dispose(); const w = this.c.walker; if (w) { w.pose.sit = 0; if (this.pose) w.third = this.third; }
    this.it.dispose(); super.dispose();
  }
}
/** Whether they have anything to shoot with. */
const c0 = (c: StrangeCtx) => c.armed.kit.owned.length > 0;
