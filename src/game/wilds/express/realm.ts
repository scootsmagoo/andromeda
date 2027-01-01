import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { hash32, Rng } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { LAMPS } from '../../../render/lit';
import { halos, makeAir, officeMat, sees, still, type Lamp, type Works } from '../../../render/strange/office-kit';
import { ROOM_SKY, ROOM_SKY_PARS } from '../../../render/wilds/express-room';
import { Puff } from '../../../render/wilds/express-rails';
import type { Act, Sight } from '../../field';
import { Ground, type Block } from '../../strange/office/ground';
import { Stage } from '../../strange/office/stage';
import { Heaven, RealmBase, type StrangeCtx } from '../../strange/kit';
import type { WildCtx } from '../kit';
import { ABOARD, CAB, SLEEPERS } from './aboard-words';
import { buildCab, buildDiner, buildGarden, buildRoof, buildSleeper, buildTrolley, buildVan, CARS, DIPS, K, NINE, ROOF_Y, SEAT, WHISTLE, Z_CAB, Z_MAIL } from './rooms';
import { TRAIN, spot, type Spot } from './plan';
import type { Night } from './run';
import type { TrainSound } from './sound';
import { WHO, type Who } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** What the carriages need of whoever is running the train. */
export interface Host { readonly n: Night; readonly sound: TrainSound; readonly over: boolean; stopNow(): void; wantDrive(): void }
export interface Body { who?: Who; at: V3; /** Radians: 0 looks along +z. */ turn: number; cast: number; cloth: Rgb; trim: Rgb; pose?: 'sit' | 'lie'; gone?: boolean }
interface Door { mesh: THREE.Object3D; block: Block; x: number; z: number; k: number; open(): boolean }
type Place = 'van' | 'diner' | 'sleeper' | 'garden' | 'roof' | 'cab';
const NAMES: Record<Place, string> = { van: 'Guard’s van', diner: 'Dining car', sleeper: 'Sleeping car', garden: 'Garden car', roof: 'On the roof', cab: 'The cab' };
/** Gantries over the roof: how often, how fast they look, and how high the bar is over the roof. */
const EVERY = 8.5, RUSH = 130;

/** Aboard. Four carriages, a roof, and a cab with nobody in it. */
export class Aboard extends RealmBase {
  readonly door = { pos: V(0, 0, -1.6), face: V(0, 0, -1), reach: 2.2, label: 'Go back to your ship' };
  override sun = { dir: V(0.8, 0.45, 0.3).normalize(), color: new THREE.Color(1, 0.7, 0.45) }; override gravity = 9.2;
  readonly ground = new Ground(); readonly lamps: Lamp[] = []; private air = makeAir(); private live: THREE.MeshStandardMaterial; private fixed: THREE.MeshStandardMaterial; private sky: Heaven; private job: Generator<void> | null; private inside = new THREE.Group(); private outside = new THREE.Group(); private outer = new THREE.Group(); private outerFx = new THREE.Group(); private glowK = { value: 1 };
  private folk: Body[] = []; private crowd: Crowd | null = null; private w: Walkers | null = null; private talking: Who | null = null; private doors: Door[] = []; private cars: THREE.Object3D[] = []; private trolley!: THREE.Object3D; private trolleyBlock!: Block; private bars: THREE.Object3D[] = []; private barGlow!: THREE.Object3D; private handles: THREE.Object3D[] = []; private dial!: ReturnType<Aboard['sign']>;
  private place: Place = 'van'; private time = 0; private go = 0; private lean = 0; private roll = 0; private busy = 0; private due: { t: number; fn: () => void }[] = []; private barT = 3; private barZ = 1e9; private hitT = 0; private slide = -1; private shush = 0; private snore = 0; private cabT = -1; private brakes = 0; private told = false; private ready2 = false; private sat = false; private dialT = 0; private dark = 0; private ended = false; private check = V(0, 0, -3); private heard = new Set<string>(); private puffT = 0; private slam = 0; private tunnel = 0;
  constructor(readonly c: StrangeCtx, readonly host: Host, readonly wild: WildCtx) {
    super(c.world, 'The Night Express'); sees(c.world.pipe.depthUniforms); this.live = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air)); this.fixed = this.keep(officeMat(still(c.world.self), c.world.tex.detail, this.air)); this.air.uThick.value = 0.0007; this.air.uHaze.value.setRGB(0.05, 0.036, 0.03); this.glow.setRGB(0.1, 0.085, 0.09); this.eye = 1;
    this.sky = new Heaven(this, ROOM_SKY, { uGo: { value: 0 }, uFast: { value: 1 }, uTun: { value: 0 } }, ROOM_SKY_PARS); this.group.add(this.inside, this.outside); this.outer.scale.setScalar(K); this.outerFx.scale.setScalar(K); c.world.scene.add(this.outer); c.world.fx.add(this.outerFx); this.job = this.build();
    const lamp = new THREE.Object3D(); lamp.updateMatrixWorld = () => this.lampsUp(); this.group.add(lamp);
  }
  override get ready() { return !this.job; }
  get sub() { return NAMES[this.place]; }
  get step() { return this.place === 'garden' ? 'soft' as const : 'rock' as const; }
  get held() { return this.sat || this.ended; }
  private get over() { return this.host.over; }
  private has(w: string) { return this.over || this.c.has(`ab-${w}`); }
  private did(w: string) { this.c.done(`ab-${w}`); }

  // ------------------------------------------------------------ building

  private *build(): Generator<void> {
    const over = this.over, out = this.outside, into = this.inside; for (const b of [buildVan, buildDiner, buildSleeper, buildGarden]) { yield* this.part(b, into); this.cars.push(into.children[into.children.length - 1]!); } yield* this.part(buildRoof, out); yield* this.part(buildCab, out);
    // Doors: from the van, the dining car and the sleeping car, and what has grown over the last one.
    const open = [() => this.has('ticket'), () => this.has('trolley'), () => this.has('key'), () => over]; for (const [i, z] of [CARS.van[1], CARS.diner[1], CARS.sleeper[1]].entries()) { const s = new Stage(new Ground()); s.dye('wood', [0.2, 0.075, 0.03]).box(0, 0, 0, 2.7, 3.3, 0.1); s.dye('brass', [0.62, 0.42, 0.15]).box(0, 1.35, 0, 2.5, 0.06, 0.14); s.rod([1.05, 0.9, 0.1], [1.05, 1.5, 0.1], 0.03, 0.03, 8); s.dye('lamp', [0.17, 0.11, 0.055]).box(0, 1.9, 0, 1.3, 1, 0.12); const mesh = this.mesh(s, { move: true, parent: into }); mesh.position.set(0, 0, z); this.doors.push({ mesh, block: this.ground.box(0, 0, z, 2.7, 3.3, 0.2), x: 0, z, k: 0, open: open[i]! }); yield; }
    { const s = new Stage(new Ground()); buildTrolley(s); this.trolley = this.mesh(s, { move: true, parent: into }); const on = this.has('trolley'); this.trolley.position.set(on ? 4.6 : 0, 0, CARS.diner[1] + 1.9); this.trolleyBlock = this.ground.box(0, 0, CARS.diner[1] + 1.9, 3.2, 2, 1.5); this.trolleyBlock.off = on; yield; }
    for (let i = 0; i < 1; i++) { const s = new Stage(new Ground()); s.dye('brass', [0.1, 0.1, 0.11]).box(0, 1.75, 0, 30, 0.5, 0.6); s.dye('wood', [0.5, 0.06, 0.03]).box(0, 1.65, 0.05, 30, 0.12, 0.7); for (const x of [-15, 15]) s.box(x, -32, 0, 1, 42, 1); s.box(0, 9.5, 0, 31, 0.8, 0.8); for (let k = -3; k <= 3; k++) s.dye('lamp', [3.2, 0.22, 0.08]).ball(k * 2.1, 2, 0.36, 0.28, 10); const m = this.mesh(s, { move: true, parent: out }); m.visible = false; this.bars.push(m); }
    { const h = (this.barGlow = halos([-3, -2, -1, 0, 1, 2, 3].map((k) => ({ x: k * 2.1, y: 2, z: 0.7, size: 5, rgb: [1.5, 0.12, 0.04] as Rgb })))); this.keep(h.geometry); this.keep(h.material); this.fx.add(h); }
    for (let i = 0; i < 4; i++) { const s = new Stage(new Ground()); if (i === 0) { s.dye('brass', [0.62, 0.42, 0.15]); for (let k = 0; k < 20; k++) { const a = (k / 20) * 6.2832, b = ((k + 1) / 20) * 6.2832; s.rod([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], [Math.cos(b) * 0.5, Math.sin(b) * 0.5, 0], 0.035, 0.035, 6); if (k % 5 === 0) s.rod([0, 0, 0], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], 0.025, 0.025, 6); } } else if (i < 3) { s.dye('wood', i === 1 ? [0.04, 0.1, 0.07] : [0.5, 0.05, 0.03]).rod([0, 0, 0], [0, 1.15, 0], 0.04, 0.03, 8); s.dye('brass', [0.62, 0.42, 0.15]).ball(0, 1.2, 0, 0.09, 10); } else { s.dye('brass', [0.75, 0.52, 0.2]).rod([0, 0, 0], [0, 1.1, 0], 0.012, 0.012, 6); s.rod([-0.2, 0, 0], [0.2, 0, 0], 0.045, 0.045, 10); s.ball(-0.2, 0, 0, 0.06, 8); s.ball(0.2, 0, 0, 0.06, 8); } const m = this.mesh(s, { move: true, parent: out }); const P = i === 3 ? WHISTLE : V([-3.1, 2.2, 4][i]!, [1.3, 0.85, 0.85][i]!, 0); m.position.set(P.x, ROOF_Y.cab + P.y, i === 3 ? WHISTLE.z : Z_CAB - 4.6); this.handles.push(m); }
    this.dial = this.sign(1.5, 0.62, (g, w, h) => { g.fillStyle = '#120d08'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8923c'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#ffc46a'; g.textAlign = 'center'; g.font = `600 ${h * 0.46}px sans-serif`; g.fillText(`${this.toGo().toFixed(1)} km`, w / 2, h * 0.52); g.font = `500 ${h * 0.2}px sans-serif`; g.fillText('to Evermore', w / 2, h * 0.82); }, { parent: out, k: 1.1 }); this.dial.position.set(-1.9, ROOF_Y.cab + 3.35, Z_CAB - 5.05);
    { const s = this.sign(0.5, 0.5, (g, w, h) => { g.fillStyle = '#c8923c'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.48, 0, 7); g.fill(); g.fillStyle = '#20120a'; g.font = `700 ${h * 0.66}px serif`; g.textAlign = 'center'; g.fillText('9', w / 2, h * 0.73); }, { clear: true, parent: into, k: 0.8 }); s.position.set(NINE.x - 2.05 + 0.02, 2.75, NINE.z + 1.75); s.rotation.y = -Math.PI / 2; }
    yield; const h = halos(this.lamps.filter((l) => !l.dark).map((l) => ({ x: l.x, y: l.y, z: l.z, size: 0.8 + l.r * 0.1, rgb: [l.rgb[0] * 0.02, l.rgb[1] * 0.02, l.rgb[2] * 0.02] as Rgb })), this.glowK); this.keep(h.geometry); this.keep(h.material); this.fx.add(h); this.people(); yield; this.borrow(); this.begin();
  }
  private *part(make: (s: Stage, over: boolean) => Generator<void> | void, parent: THREE.Object3D): Generator<void> { const s = new Stage(this.ground), g = make(s, this.over); if (g) yield* g; this.mesh(s, { parent }); yield; }
  private mesh(w: Works, o: { move?: boolean; parent: THREE.Object3D }): THREE.Mesh { const own = w instanceof Stage ? w.lamps : []; if (!o.move) this.lamps.push(...own); const m = new THREE.Mesh(this.keep(w.make(o.move ? [] : own)), o.move ? this.live : this.fixed); m.castShadow = m.receiveShadow = true; o.parent.add(m); return m; }
  private sign(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { clear?: boolean; k?: number; parent: THREE.Object3D }) {
    const e = document.createElement('canvas'); e.width = Math.round(w * 200); e.height = Math.round(h * 200); const g = e.getContext('2d')!, t = this.keep(new THREE.CanvasTexture(e)); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), this.keep(new THREE.MeshBasicMaterial({ map: t, transparent: !!o.clear, alphaTest: o.clear ? 0.02 : 0 }))); m.material.color.setScalar(o.k ?? 0.6); const r = Object.assign(m, { redraw: () => { g.clearRect(0, 0, e.width, e.height); draw(g, e.width, e.height); t.needsUpdate = true; } }); r.redraw(); o.parent.add(r); return r;
  }
  /** The real train is standing in the dark somewhere while we are in here. It will do for the view from the roof. */
  private borrow() { const n = this.host.n; this.outer.add(n.rolling.group); this.outerFx.add(n.rails.group); }
  private giveBack() { for (const [i, r] of this.host.n.rolling.rides.entries()) if (i < 3) r.on = true; this.host.n.hangAgain(); }

  private people() {
    const add = (b: Body) => this.folk.push(b), D = CARS.diner, over = this.over; add({ who: 'guard', at: V(2.6, 0, -13), turn: -1.9, cast: 0, cloth: [0.05, 0.06, 0.12], trim: [0.6, 0.42, 0.14] }); add({ who: 'waiter', at: V(-1.9, 0, D[0] - 7), turn: 0.9, cast: 4, cloth: [0.03, 0.03, 0.035], trim: [0.7, 0.68, 0.62] });
    add({ who: 'widow', at: V(3.6, 0.06, D[0] - 15.1), turn: 0, cast: 3, cloth: [0.2, 0.06, 0.24], trim: [0.6, 0.5, 0.35], pose: 'sit' }); add({ who: 'clerk', at: V(-3.6, 0.06, D[0] - 22.1), turn: 0, cast: 0, cloth: [0.14, 0.15, 0.18], trim: [0.4, 0.1, 0.08], pose: 'sit' }); add({ who: 'robot', at: V(3.6, 0.06, D[0] - 29.1), turn: 0, cast: 5, cloth: [0.4, 0.42, 0.42], trim: [0.1, 0.5, 0.45], pose: 'sit' }); add({ who: 'band', at: V(-3.9, 0.06, D[1] + 7.6), turn: Math.PI, cast: 3, cloth: [0.45, 0.07, 0.13], trim: [0.7, 0.6, 0.4], pose: 'sit' });
    add({ who: 'tarr', at: V(NINE.x, 0.12, NINE.z), turn: -Math.PI / 2, cast: 3, cloth: [0.16, 0.2, 0.28], trim: [0.62, 0.42, 0.15], pose: 'sit' }); add({ who: 'gardener', at: V(2.2, 0, CARS.garden[0] - 17), turn: 0.4, cast: 0, cloth: [0.13, 0.2, 0.09], trim: [0.3, 0.16, 0.06] });
    // Everybody else has been on a train before, and is getting on with their supper.
    const r = new Rng(0x7e1), cl: Rgb[] = [[0.3, 0.06, 0.05], [0.07, 0.1, 0.2], [0.24, 0.2, 0.13], [0.08, 0.16, 0.12], [0.3, 0.22, 0.3]], n = this.world.quality === 'low' ? 8 : 16, seats: Body[] = []; for (let k = 0; k < 5; k++) for (const s of [-1, 1]) for (const f of [-1, 1]) { const at = V(s * 3.6, 0.06, D[0] - 14 - k * 7 + f * 1.1); if (k === 4 && s < 0) continue; if (this.folk.some((b) => b.at.distanceTo(at) < 0.9)) continue; seats.push({ at, turn: f > 0 ? Math.PI : 0, cast: r.pick([0, 3, 4, 0, 5]), cloth: r.pick(cl), trim: r.pick(cl), pose: 'sit' }); } for (let i = seats.length - 1; i > 0; i--) { const j = r.int(0, i), t = seats[i]!; seats[i] = seats[j]!; seats[j] = t; } this.folk.push(...seats.slice(0, n)); void over;
    const m = this.folk.length; this.crowd = new Crowd(this.world, this.world.self, this.group, m, 20, 26); this.crowd.ambient?.setRGB(0.34, 0.27, 0.22); const w = this.w = { count: m, pos: new Float32Array(m * 3), dir: new Float32Array(m * 3), up: new Float32Array(m * 3), speed: new Float32Array(m), seed: new Uint32Array(m), scale: new Float32Array(m).fill(1), uniform: new Float32Array(m * 3), trim: new Float32Array(m * 3), cast: new Uint8Array(m), act: new Float32Array(m * ACT), tumble: new Float32Array(m * 5), gaze: new Float32Array(m * 2) } as Walkers;
    this.folk.forEach((b, i) => { w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(b.turn), 0, Math.cos(b.turn)], i * 3); w.seed[i] = hash32(0x3e, i); w.cast![i] = b.cast; w.uniform!.set(b.cloth, i * 3); w.trim!.set(b.trim, i * 3); });
  }
  private body(who: Who) { return this.folk.find((b) => b.who === who)!; }
  private walkers(dt: number, f: V3) {
    const w = this.w!; if (!this.c.talk.isOpen) this.talking = null; this.folk.forEach((b, i) => {
      const o = i * 3, d = b.at.distanceTo(f), near = d < (this.talking && this.talking === b.who ? 9 : 4.5) && !!b.who, want = near && !b.pose ? Math.atan2(f.x - b.at.x, f.z - b.at.z) : b.turn, k = damp(3, dt), x = w.dir[o]! + (Math.sin(want) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(want) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; w.pos[o] = b.at.x; w.pos[o + 1] = b.at.y; w.pos[o + 2] = b.at.z; w.scale![i] = b.gone ? 0 : 1; const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT);
      if (b.pose === 'sit') { A[s + 8] = 3; const q = Math.atan2(f.x - b.at.x, f.z - b.at.z) - b.turn; w.gaze![i * 2] = clamp(Math.atan2(Math.sin(q), Math.cos(q)), -1.1, 1.1); w.gaze![i * 2 + 1] = near ? 1 : 0; } else if (this.talking && this.talking === b.who) { const g = Math.sin(this.time * 2.6 + i); A[s] = 0.24 + 0.05 * g; A[s + 1] = 1.12 + 0.07 * Math.sin(this.time * 3.7); A[s + 2] = -0.34; A[s + 3] = 0.8; }
    }); this.crowd!.update(dt, this.time, w, this.toLocal(this.c.cam, this.v));
  }

  // ------------------------------------------------------------ getting about

  private begin() {
    const T = this.body('tarr'); if (this.over) { T.at.set(NINE.x, 0.12, NINE.z); }
    if (!this.over) { const at = this.has('roof') ? 'roof' : this.has('key') ? 'garden' : this.has('soup') && this.has('trolley') ? 'sleeper' : this.has('ticket') ? 'diner' : 'van'; if (at === 'roof') this.toRoof(); else if (at !== 'van') this.c.put(V(0, 0.05, CARS[at][0] - 1.6), V(0, 0, -1), true); }
  }
  private show() { const out = this.place === 'roof' || this.place === 'cab'; this.inside.visible = !out; if (this.place !== 'roof') for (const b of this.bars) b.visible = false; this.outside.visible = this.outer.visible = this.outerFx.visible = out; }
  private toRoof() { this.did('roof'); this.place = 'roof'; this.show(); this.barT = 5; this.check.set(0, ROOF_Y.roof, DIPS[0]!); this.c.put(this.check, V(0, 0, -1), true); this.hear('roof', () => this.c.say('On the roof', 'Run forward along the boards. When red lamps come, get down in a dip')); }
  private toCab() { this.place = 'cab'; this.show(); this.c.put(V(1.2, ROOF_Y.cab + 0.02, Z_CAB + 3.2), V(-0.2, 0, -1).normalize(), true); }
  private later(t: number, fn: () => void) { this.due.push({ t, fn }); }
  private hear(k: string, fn: () => void) { if (!this.heard.has(k)) { this.heard.add(k); fn(); } }
  override floor(p: V3) { return this.job ? 0 : this.ground.floor(p, -900); }
  override ceiling(p: V3) { return this.ground.ceiling(p); }
  override collide(p: V3, r: number) { if (!this.job) this.ground.collide(p, r); }
  override blocked(p: V3) { return this.ground.inside(p, 0.08); }
  stops(p: V3) { return this.ground.inside(p); }
  fell = () => { this.c.put(this.check.clone(), V(0, 0, -1), true); this.c.say('You came off the train', 'You were on a luggage strap. You are back where you were.'); return true; };

  override update(dt: number, c: StrangeCtx) {
    this.time = c.time; this.air.uT.value = c.time % 3600; if (this.job) { const t = performance.now(); while (this.job && performance.now() - t < 14) if (this.job.next().done) this.job = null; if (this.job) return; this.show(); }
    const f = c.feet, w = c.walker, n = this.host.n; if (!f || !w) return; this.sky.follow(this, c.cam, c.time); this.busy = c.talk.isOpen ? 0.35 : Math.max(0, this.busy - dt); for (let i = 0; i < this.due.length; i++) if ((this.due[i]!.t -= dt) <= 0) this.due.splice(i--, 1)[0]!.fn();
    const v = n.speed, k = v / 1250; this.go = (this.go + v * dt) % 409600; const u = this.sky.u; u.uGo!.value = this.go; u.uFast!.value = clamp(k, 0, 1.2);
    // Tunnels come when the train has one, and take the sun with them.
    const tun = n.line.tunnels.some((q) => Math.abs(n.line.away(n.head - 4000, q.s)) < q.len / 2) ? 1 : 0; if (tun !== this.slam) { this.slam = tun; if (k > 0.1) this.host.sound.s.air(tun ? 300 : 900, tun ? 90 : 300, 0.7, 0.35, { wet: 0.8 }); } this.tunnel += (tun - this.tunnel) * damp(9, dt); u.uTun!.value = this.tunnel; const a = c.time * 0.021; this.sun.dir.set(Math.cos(a) * 0.85, 0.3 + 0.16 * Math.sin(c.time * 0.05), Math.sin(a) * 0.5 - 0.1).normalize(); const gate = 1 - 0.55 * smoothstep(0.86, 1, Math.sin(this.go / 260)) * smoothstep(0.05, 0.3, k); this.sun.color.setRGB(1.5, 0.95, 0.56).multiplyScalar((1 - this.tunnel) * gate);
    // She leans. Everything that hangs, hangs the other way.
    this.lean = smoothstep(0.05, 0.5, k) * (Math.sin(c.time * 0.62) * 0.7 + 0.3 * Math.sin(c.time * 0.23 + 1)); this.roll = this.lean * 0.035 + 0.0035 * Math.sin(c.time * 17) * Math.min(1, k);
    for (const d of this.doors) { const near = Math.abs(f.z - d.z) < 3.4 && Math.abs(f.x) < 4 && f.y < 8, o = d.open() && near ? 1 : 0; if (o && d.k < 0.02) this.host.sound.s.air(700, 300, 0.4, 0.14, { wet: 0.3 }); d.k += (o - d.k) * damp(7, dt); d.mesh.position.x = d.k * 2.6; d.block.off = d.k > 0.35; }
    const old = this.place; if (old !== 'roof' && old !== 'cab') { const z = f.z; this.place = z > CARS.van[1] - 2 ? 'van' : z > CARS.diner[1] - 2 ? 'diner' : z > CARS.sleeper[1] - 2 ? 'sleeper' : 'garden'; if (this.place !== old) c.announce(NAMES[this.place], '', 2.5); }
    // There are doors between the carriages, and nothing to be seen through a shut one.
    { const Z = [CARS.van, CARS.diner, CARS.sleeper, CARS.garden] as const; this.cars.forEach((m, i) => { m.visible = f.z < Z[i]![0] + 14 && f.z > Z[i]![1] - 14; }); } this.barGlow.visible = this.place === 'roof' && this.bars[0]!.visible; this.outdoors(dt, f); if (this.place === 'roof') this.roof(dt, f); if (this.place === 'cab') this.cab(dt); if (this.slide >= 0) this.rollAway(dt); if (this.place === 'sleeper') this.hushed(dt, f);
    if (f.y < (this.place === 'roof' || this.place === 'cab' ? 14 : -12)) this.fell(); this.walkers(dt, f); const loud = this.place === 'roof' ? [0.7, 0.9] : this.place === 'cab' ? [0.8, 0.2] : [0.05, this.place === 'sleeper' ? 0.16 : 0.26]; this.host.sound.update(dt, loud[0]!, loud[1]! + 0.3 * this.tunnel, v, 400, 0);
  }

  /** What the real train is doing, drawn round whoever is on top of it. */
  private outdoors(dt: number, f: V3) {
    if (this.place !== 'roof' && this.place !== 'cab') return; const n = this.host.n, R = n.rolling, cam = this.toLocal(this.c.cam, this.v), ox = -cam.x / K, oy = -cam.y / K, oz = (Z_MAIL - cam.z) / K, bend = Math.sin(this.time * 0.11);
    const at = (s: number, o: Spot) => { const u = s + TRAIN[2]!.back, e = u > 1400 ? u - 1400 : u < -260 ? u + 260 : 0, x = bend * e * Math.abs(e) * 3.2e-5, dx = bend * Math.abs(e) * 6.4e-5, l = Math.hypot(1, dx), y = -e * e * 6e-6; o.px = x; o.py = y; o.pz = -u; o.tx = dx / l; o.ty = 0; o.tz = -1 / l; o.rx = 1 / l; o.ry = 0; o.rz = dx / l; o.ux = 0; o.uy = 1; o.uz = 0; return o; };
    for (const [i, r] of R.rides.entries()) { r.light = 1; r.heat = 1; if (i === 0) r.on = this.place !== 'cab'; if (i === 2) r.on = false; } R.set(0, at, ox, oy, oz, ZERO); R.skid = 0; R.update(dt, this.time, n.speed); n.rails.set(0, n.long, at, ox, oy, oz, clamp(-TRAIN[2]!.back - (cam.z - Z_MAIL) / K, -9000, 6000), this.time);
    // Smoke out of the funnel, over the top of everybody.
    const S = n.steam, lean = this.world.quality === 'low' ? 0.5 : 1; this.puffT -= dt * lean; const wv = V(0, 0, 1); while (this.puffT < 0) { this.puffT += 0.05; const z = Z_MAIL + (280 - 214 - TRAIN[2]!.back) * K, r = Math.random(); this.toWorld(V((r - 0.5) * 3, 132 * K + 2, z), this.p); S.add(Puff.steam, this.p, wv.set((Math.random() - 0.5) * 9, 17 + 9 * Math.random(), 82 + 30 * Math.random()), 5, 42, 3.4, 1); if (r < 0.5) S.add(Puff.spark, this.p, wv.set((Math.random() - 0.5) * 26, 12 * Math.random(), 110), 0.14, 0.1, 2, 2); } S.update(dt, this.c.cam); void f;
  }
  private roof(dt: number, f: V3) {
    this.hitT -= dt; this.barT -= dt; if (this.barT <= 0 && f.z > Z_MAIL - 52) { this.barT = EVERY; this.barZ = f.z - 430; this.host.sound.toot(0.2); }
    for (const [i, b] of this.bars.entries()) { const z = this.barZ - i * 1.5; b.visible = i === 0 && z < f.z + 260; b.position.set(0, ROOF_Y.roof, z); if (i === 0) this.barGlow.position.copy(b.position); } const was = this.barZ; this.barZ += RUSH * dt; if (was < f.z && this.barZ >= f.z) { const up = f.y - ROOF_Y.roof; this.host.sound.s.air(1400, 200, 0.5, 0.5, { wet: 0.5 }); this.c.shake(0.25); if (up > 0.55 && up < 4 && this.hitT < 0 && f.z > Z_MAIL - 46) { this.hitT = 1.5; this.c.shake(0.9); this.host.sound.clank(140, 0.6); this.c.put(this.check.clone(), V(0, 0, -1), true); this.c.say('The gantry caught you', 'Get down off the boards when red lamps are coming'); } }
    for (const z of DIPS) if (Math.abs(f.z - z) < 1.6 && z < this.check.z) { this.check.set(0, ROOF_Y.roof + 0.05, z); } if (f.z < Z_MAIL - 60) { this.check.set(0, ROOF_Y.tender + 0.1, Z_MAIL - 70); this.hear('tender', () => this.c.say('Over the coal', 'The cab is at the far end')); }
  }
  /** Somebody in there can hear feet. */
  private hushed(dt: number, f: V3) { const w = this.c.walker!, v = Math.hypot(w.vel.x, w.vel.z); this.shush -= dt; this.snore -= dt; if (this.snore < 0) { this.snore = 1.9 + Math.random() * 2; this.host.sound.s.snore(0.6, Math.floor(Math.random() * 9)); } if (v > 6.4 && this.shush < 0 && !this.over) { this.shush = 4; this.c.shout('Somebody in a berth', SLEEPERS[Math.floor(Math.random() * SLEEPERS.length)]!); this.c.shake(0.15); this.host.sound.s.tone(160, 70, 0.14, 0.3); } void f; }
  private rollAway(dt: number) {
    const t = (this.slide += dt), ok = this.trolleyBlock.off, p = this.trolley.position; if (ok) { p.x = 4.6 * smoothstep(0, 0.9, t) ** 1.5; if (t > 0.85 && t - dt <= 0.85) { this.host.sound.s.glass(false); this.host.sound.clank(200, 0.5); this.c.shake(0.3); this.did('trolley'); this.c.say('The trolley is out of the way'); } } else p.x = -0.9 * Math.sin(Math.min(1, t / 1.3) * Math.PI); if (t > 1.3) this.slide = -1;
  }

  // ------------------------------------------------------------ the cab

  private toGo() { return this.cabT < 0 ? 96 : 11 + 84 * Math.exp(-this.cabT / 110); }
  private cab(dt: number) {
    if (this.over) return; if (this.cabT < 0) { this.cabT = 0; this.did('roof'); this.later(1.2, () => this.c.say('There is nobody here', 'Find a way to stop the train')); } this.cabT += dt; if ((this.dialT -= dt) < 0) { this.dialT = 0.2; this.dial.redraw(); } const n = this.host.n; if (this.dark > 0) { this.dark -= dt; n.speed = Math.max(820, n.speed - 330 * dt); this.c.shake(0.12); } void n;
  }
  private brake(i: number) {
    const S = this.host.sound, H = this.handles[i]!; this.brakes |= 1 << i; this.dark = 1.5; S.shriek(1.6); this.c.shake(0.7); const last = this.brakes === 7; if (i === 0) H.rotation.z += 2; else H.rotation.x = -0.9; if (i === 2) { H.visible = false; this.dark = 0; S.clank(520, 0.4); } this.later(i === 2 ? 0.5 : 2.2, () => { this.c.say(i === 0 ? 'The hand brake is not enough' : i === 1 ? 'The steam brake is not enough' : 'The emergency brake is not fixed to anything', CAB.brakes[i]!); S.whistle(0.8, 0.5); });
    if (last) this.later(4, () => { const b = this.body('tarr'); b.at.set(-4.55, ROOF_Y.cab - 0.04, Z_CAB + 1.4); b.turn = Math.PI / 2; this.told = true; this.host.sound.s.air(900, 400, 0.5, 0.2); this.c.say('Mina Tarr is here', 'Ask who is driving'); });
  }
  private blow() {
    this.ended = true; const S = this.host.sound; S.whistle(1.3, 1); S.whistle(1.3, 1, 1.6); S.whistle(1.9, 1, 3.2); S.s.tone(466, 622, 1.6, 0.12, { at: 3.5, type: 'triangle', wobble: 4, hz: 5, wet: 1 }); this.c.shake(0.2); this.later(0.2, () => this.c.shout(WHO.tarr.name, 'Two long. That is it.')); this.later(3.4, () => this.c.shout(WHO.tarr.name, 'And up at the end.')); this.later(6, () => { S.hiss(2, 0.4); this.c.shake(0.4); this.c.shout(WHO.tarr.name, 'She heard you. Hold on to something. No. Hold on to everything.'); }); this.later(8.6, () => { for (const k of ['ticket', 'soup', 'trolley', 'key', 'roof']) this.wild.undo(`ab-${k}`); this.host.stopNow(); this.c.leave(); });
  }

  // ------------------------------------------------------------ talking, and things to do

  private play(who: Who, at = 'start') {
    const S = ABOARD[who]!, b = S[at] ?? S.start!, W = WHO[who]; this.busy = 0.35; this.talking = who; this.c.talk.open({ name: W.name, title: W.title, css: W.css, radio: who === 'master', line: b.line, options: b.say.map((o) => ({ label: o.label, pick: () => { if (!o.to) this.c.talk.close(); if (o.does) this.does(o.does); if (o.to) this.play(who, o.to); } })) });
  }
  private does(k: string) {
    const c = this.c, S = this.host.sound; switch (k) {
      case 'ticket': this.did('ticket'); S.clank(800, 0.3); c.say('You have a ticket to Evermore', 'The door to the dining car is unlocked'); break;
      case 'soup': this.did('soup'); S.clank(1200, 0.12); c.say('You have a bowl of soup', 'It is for berth nine, in the sleeping car'); break;
      case 'key': this.did('key'); S.clank(1500, 0.2); c.audio.discover(); c.say('You have the key to the cab', 'Go forward through the garden car'); break;
      case 'play': S.tune(); break; case 'eat': S.clank(1200, 0.1); c.say('Leek and potato', 'It is very good'); break;
      case 'call': S.bell(1); this.later(0.7, () => this.play('master')); break; case 'promise': this.promised = true; S.bell(3); this.later(0.8, () => this.play('tarr', 'tell')); break; case 'ready': this.ready2 = true; break; default: break;
    }
  }
  private promised = false;
  private line(who: Who): string {
    if (this.over) return 'after'; switch (who) { case 'guard': return this.has('ticket') ? 'again' : 'start'; case 'waiter': return this.has('soup') ? 'again' : 'start'; case 'tarr': return this.told ? (this.ready2 ? 'hurry' : this.promised ? 'tell' : 'cab') : !this.has('soup') ? 'early' : this.has('key') ? 'again' : 'start'; case 'gardener': return this.heard.has('halloran') ? 'again' : 'start'; default: return 'start'; }
  }
  acts(f: V3): Act[] {
    if (this.job || this.sat || this.ended || this.busy > 0) return []; const out: Act[] = []; for (const b of this.folk) if (b.who && !b.gone && b.at.distanceTo(f) < 5) { const who = b.who, bed = who === 'tarr' && b.pose && b.at.y < 5; out.push({ key: `talk-${who}`, pos: bed ? V(b.at.x - 1.5, 0, b.at.z) : b.at, reach: 3.3, label: who === 'tarr' && !this.has('key') ? 'Talk to berth nine' : `Talk to ${WHO[who].name}`, do: () => { this.play(who, this.line(who)); if (who === 'gardener') this.heard.add('halloran'); } }); }
    if (this.place === 'diner' && !this.has('trolley') && this.slide < 0) out.push({ key: 'trolley', pos: V(0, 0, CARS.diner[1] + 2.9), reach: 2.8, label: 'Let off the trolley’s brake', hold: 0.5, do: () => { const ok = this.lean > 0.22; this.slide = 0; this.trolleyBlock.off = ok; this.host.sound.s.air(500, 300, 0.9, 0.2); if (!ok) this.c.say('It rolled back again', 'Let the brake off when the floor leans to the right'); } });
    if (this.place === 'garden') { const z = CARS.garden[1]; if (this.over) out.push({ key: 'up', pos: V(0, 0, z + 1.2), reach: 2.6, label: 'Go forward to the cab', do: () => this.toCab() }, { key: 'sit', pos: V(SEAT.x - 0.4, 0, SEAT.z), reach: 2, label: 'Sit in seat one', do: () => { this.sat = true; this.c.say('Seat one, carriage one', 'Press E or Space to get up'); } }); else out.push({ key: 'ladder', pos: V(0, 0, z + 2.6), reach: 2.6, label: 'Climb out onto the roof', off: this.has('key') ? null : 'You need the key to the cab first', do: () => this.toRoof() }); }
    if (this.place === 'roof') out.push({ key: 'cabin', pos: V(0, ROOF_Y.cab, Z_CAB + 7), reach: 4, label: 'Unlock the cab', do: () => { this.host.sound.clank(900, 0.3); this.toCab(); } });
    if (this.place === 'cab') { const y = ROOF_Y.cab; if (this.over) out.push({ key: 'drive', pos: V(0, y, Z_CAB - 3.4), reach: 2.6, label: 'Drive the train', do: () => { this.host.wantDrive(); this.c.leave(); } }, { key: 'back', pos: V(0, y, Z_CAB + 4.4), reach: 2, label: 'Go back to the carriages', do: () => { this.place = 'garden'; this.show(); this.c.put(V(0, 0.05, CARS.garden[1] + 2.4), V(0, 0, 1), true); } });
      else if (this.ready2) out.push({ key: 'whistle', pos: V(WHISTLE.x, y, WHISTLE.z + 0.8), reach: 2.6, label: 'Pull the whistle', hold: 0.8, do: () => this.blow() }); else for (const [i, [x, label, hold]] of ([[-3.1, 'Screw down the hand brake', 1.6], [2.2, 'Open the steam brake', 1.1], [4, 'Pull the emergency brake', 0.8]] as const).entries()) if (!(this.brakes & (1 << i)) && this.dark <= 0) out.push({ key: `brake${i}`, pos: V(x, y, Z_CAB - 3.8), reach: 1.9, label, hold, do: () => this.brake(i) });
      if (!this.over && !this.heard.has('mug')) out.push({ key: 'mug', pos: V(0, y, Z_CAB - 1.2), reach: 1.5, label: 'Look at the driver’s seat', do: () => { this.heard.add('mug'); this.c.read('The driver’s seat', CAB.empty); } }); }
    return out;
  }
  sights(f: V3): Sight[] {
    if (this.job || this.sat || this.ended) return []; const out: Sight[] = []; for (const b of this.folk) if (b.who && !b.gone && b.at.distanceTo(f) < 15) { const W = WHO[b.who], secret = b.who === 'tarr' && !this.has('key'); out.push({ key: `who-${b.who}`, pos: V(b.at.x, b.at.y + (b.pose ? 1.65 : 2.1), b.at.z), label: secret ? 'Berth nine' : W.name, sub: secret ? undefined : b.who === 'tarr' && this.place === 'cab' ? 'Retired' : W.title, css: W.css }); }
    const j = this.aim(); if (j && j.pos.distanceTo(f) > 2.6) { for (let i = out.length - 1; i >= 0; i--) if (out[i]!.pos.distanceTo(j.pos) < 1.2) out.splice(i, 1); out.push({ key: 'job', pos: j.pos, label: j.label, job: true, edge: true }); } return out;
  }
  private aim(): { pos: V3; label: string } | null {
    if (this.over) return null; const who = (w: Who, label: string) => { const b = this.body(w); return { pos: V(b.at.x, b.at.y + 2, b.at.z), label }; }, P = this.place; if (P === 'roof') return { pos: V(0, ROOF_Y.cab + 1.5, Z_CAB + 6.5), label: 'Cab' }; if (P === 'cab') { if (this.ready2) return { pos: V(WHISTLE.x, ROOF_Y.cab + WHISTLE.y, WHISTLE.z), label: 'Whistle' }; if (this.told) return who('tarr', WHO.tarr.name); const i = [0, 1, 2].find((k) => !(this.brakes & (1 << k))); return i === undefined ? null : { pos: V([-3.1, 2.2, 4][i]!, ROOF_Y.cab + 2, Z_CAB - 4.6), label: ['Hand brake', 'Steam brake', 'Emergency brake'][i]! }; }
    if (!this.has('ticket')) return who('guard', WHO.guard.name); if (!this.has('soup')) return who('waiter', WHO.waiter.name); if (!this.has('trolley')) return { pos: V(0, 2.1, CARS.diner[1] + 1.9), label: 'Trolley' }; if (!this.has('key')) return who('tarr', 'Berth nine'); return { pos: V(0, 2.4, CARS.garden[1] + 2), label: 'Ladder to the roof' };
  }
  goal() {
    if (!this.ready || this.ended) return null; const P = this.place; if (this.over) return null; if (P === 'roof') return { title: 'Get to the cab', step: this.bars[0]!.visible && this.barZ < (this.c.feet?.z ?? 0) ? 'Gantry coming: get down in a dip' : 'Run forward along the boards' };
    if (P === 'cab') { const k = `${this.toGo().toFixed(0)} km to the end of the line`; return { title: this.ready2 ? 'Tell it there is another train' : 'Stop the train', step: this.ready2 ? 'Pull the whistle' : this.told ? `Talk to Mina Tarr. ${k}` : this.brakes === 7 ? k : `Try the brakes. ${k}` }; }
    if (!this.has('ticket')) return { title: 'Get through the train', step: 'Talk to the guard' }; if (!this.has('soup')) return { title: 'Find the key to the cab', step: 'Ask in the dining car. The head waiter may know' }; if (!this.has('trolley')) return { title: 'Take the soup to berth nine', step: this.lean > 0.22 ? 'The floor leans right: let the trolley go now' : 'Let the trolley’s brake off when the floor leans to the right' }; if (!this.has('key')) return { title: 'Take the soup to berth nine', step: 'Walk, do not run' }; return { title: 'Get to the cab', step: 'The forward door is overgrown. Climb the ladder in the garden car' };
  }
  prompts(): [string, string][] { return this.sat ? [['Space', 'Get up']] : []; }

  // ------------------------------------------------------------ the eye

  private near = 0; private eyeAt = V(); private turned = new THREE.Quaternion(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = V(); private p = V(); private L = V(); private sitT = 0;
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (this.job) return null; const fov = this.world.camera.fov; if (this.sat) { this.sitT += dt; const i = this.c.input; if (this.sitT > 0.5 && i.pressed('KeyE', 'Space', 'KeyW', 'KeyS', 'Mouse0')) { this.sat = false; this.sitT = 0; } const t = this.time * 0.07; this.p.set(SEAT.x - 0.35, 1.5, SEAT.z); this.L.set(SEAT.x + 8, 2.5 + 1.1 * Math.sin(t * 0.7), SEAT.z - 5 + 5 * Math.sin(t)); pos.copy(this.p).add(this.pos); quat.setFromRotationMatrix(this.m.lookAt(this.p, this.L, UP)); this.tip(quat); return 62; }
    const who = this.c.talk.isOpen ? this.talking : null, f = this.c.feet; this.near = who && who !== 'master' ? Math.min(1, this.near + dt * 1.8) : Math.max(0, this.near - dt * 2.6); if (this.near > 0 && f) { if (who && who !== 'master') { const b = this.body(who); this.p.copy(pos).sub(this.pos); { const d = Math.max(0.6, Math.hypot(b.at.x - f.x, b.at.z - f.z)), x = (b.at.x - f.x) / d, z = (b.at.z - f.z) / d; if (Math.hypot(this.p.x - f.x, this.p.z - f.z) > 0.9) this.p.set(f.x - x - z * 0.62, f.y + 1.82, f.z - z + x * 0.62); this.eyeAt.copy(this.p); } this.L.set(b.at.x, b.at.y + (b.pose ? 1.12 : 1.55), b.at.z); this.L.y -= this.p.distanceTo(this.L) * 0.17; this.turned.setFromRotationMatrix(this.m.lookAt(this.p, this.L, UP)); } const k = smoothstep(0, 1, this.near); quat.slerp(this.turned, k); pos.lerp(this.L.copy(this.eyeAt).add(this.pos), k); this.tip(quat); return lerp(fov, 48, k); }
    this.tip(quat); return this.place === 'roof' ? Math.max(fov, 68) : fov;
  }
  private tip(quat: THREE.Quaternion) { const a = this.place === 'roof' ? this.roll * 0.4 : this.roll; quat.premultiply(this.q.setFromAxisAngle(this.v.set(0, 0, 1), a)); }
  private pick: Lamp[] = []; private turnL = 0;
  private lampsUp() {
    const L = this.world.self, cam = this.world.camera; this.v.copy(this.world.camPos).sub(this.pos); if (this.turnL-- <= 0) { this.turnL = 7; const p = this.p.copy(this.c.feet ?? this.v).addScaledVector(this.c.look, 3); this.pick = this.lamps.map((l) => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.r })).filter((q) => q.d < 0).sort((a, b) => a.d - b.d).slice(0, LAMPS).map((q) => q.l); }
    cam.updateMatrixWorld(); this.pick.forEach((l, i) => { const p = this.p.set(l.x, l.y, l.z).sub(this.v).applyMatrix4(cam.matrixWorldInverse); L.uLamp.value[i]!.set(p.x, p.y, p.z, l.r); L.uLampC.value[i]!.set(l.rgb[0], l.rgb[1], l.rgb[2]); }); L.uLampN.value = this.pick.length;
  }
  override dispose() { this.job = null; this.crowd?.dispose(); this.giveBack(); this.outer.removeFromParent(); this.outerFx.removeFromParent(); super.dispose(); }
}
const ZERO = V(); void spot;
