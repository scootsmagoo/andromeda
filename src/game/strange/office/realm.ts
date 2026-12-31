import * as THREE from 'three';
import { damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { LAMPS } from '../../../render/lit';
import { halos, makeAir, officeMat, sees, still, type Lamp, type Works } from '../../../render/strange/office-kit';
import type { Act, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import { RealmBase, type StrangeCtx } from '../kit';
import { Afternoons } from './afternoons';
import { Aviary } from './aviary';
import { Causes } from './causes';
import { Finale } from './finale';
import { Folk } from './folk';
import { Gloves } from './gloves';
import { Ground } from './ground';
import { Hall } from './hall';
import { LastPlace } from './lastplace';
import { Names } from './names';
import { canyon, HALL, ISLE_IDS, ISLES } from './plan';
import { DEPARTMENT, next, stamped, type Book, type Next, type Where } from './quest';
import { Skylight } from './skylight';
import { hush, puff, stacks, thud, type Hum } from './sound';
import { Stage } from './stage';
import { Tempers } from './tempers';
import { Transit } from './transit';
import { WHO, type Scene, type WhoId } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** One department. */
export interface Part { update?(dt: number, f: V3 | null): void; acts?(f: V3): Act[]; sights?(f: V3): Sight[]; dispose?(): void; /** Where the thing that the goal is about is to be found. */ mark?(key: string): V3 | null; quarry?: Quarry }
/** Being carried: feet are put where this says, every frame, until it is over. */
export interface Ride { t: number; /** False once there. `cam` is moved as well, if they have a view of their own. */ step(dt: number, feet: V3): boolean; cam?(pos: V3, look: V3): number; floor?: 'stand' | 'fly'; keys?: [string, string][]; over(): void }
/** What the light is like in the building, and on an afternoon. */
export interface Mood { sky: number; haze: Rgb; thick: number; glow: Rgb; sun: Rgb; dir: V3; eye: number }
export const INDOORS: Mood = { sky: 0, haze: [0.062, 0.05, 0.03], thick: 0.0019, glow: [0.15, 0.125, 0.09], sun: [0.42, 0.36, 0.26], dir: V(0.22, 1, 0.34).normalize(), eye: 0.95 };

export class Office extends RealmBase {
  readonly door = { pos: HALL.door.clone(), face: V(0, 0, -1), reach: 2.6, label: 'Go back up to your ship' };
  override sun = { dir: INDOORS.dir.clone(), color: new THREE.Color(...INDOORS.sun) }; override gravity = 9.2;
  readonly air = makeAir(); readonly ground = new Ground(); readonly live: THREE.MeshStandardMaterial; readonly fixed: THREE.MeshStandardMaterial;
  readonly lamps: Lamp[] = []; readonly bright = { value: 1 };
  ride: Ride | null = null; held = false; mood: Mood = INDOORS;
  readonly parts: Part[] = []; folk!: Folk; hall!: Hall; transit!: Transit; finale!: Finale; afternoons!: Afternoons; tempers!: Tempers; gloves!: Gloves; skylight: Skylight;
  private job: Generator<void> | null; private hum: Hum | null = null; private left: Where = 'hall'; time = 0; busy = 0;
  readonly book: Book; /** Asked for now: by the time it is built, they have been. */ readonly first: boolean;
  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); sees(c.world.pipe.depthUniforms); this.book = { has: (w) => c.has(w), right: (id) => c.knows(id, 'over') };
    this.first = !c.has('been'); this.live = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air)); this.fixed = this.keep(officeMat(still(c.world.self), c.world.tex.detail, this.air, { shelves: true }));
    this.skylight = new Skylight(this); this.setMood(INDOORS); this.job = this.build();
    const lamp = new THREE.Object3D(); lamp.updateMatrixWorld = () => this.lampsUp(); this.group.add(lamp);
  }
  get w() { return this.world; }
  get d() { return this.c.audio.desk; }
  get here(): Where { return this.left; }
  has(w: string) { return this.c.has(w); }
  override get ready() { return !this.job; }
  get sub() { return DEPARTMENT[this.left] === 'The hall' ? 'Lost property' : DEPARTMENT[this.left]; }
  get step() { const w = this.left; return w === 'garden' || w === 'gloves' ? 'soft' as const : w === 'beach' ? 'sand' as const : w === 'snow' ? 'snow' as const : 'rock' as const; }

  private *build(): Generator<void> {
    this.folk = new Folk(this); this.parts.push(this.folk);
    for (const make of [() => (this.hall = new Hall(this)), () => (this.transit = new Transit(this)), () => new LastPlace(this), () => new Names(this), () => (this.gloves = new Gloves(this)), () => new Aviary(this), () => (this.tempers = new Tempers(this)), () => new Causes(this), () => (this.afternoons = new Afternoons(this)), () => (this.finale = new Finale(this))]) { const p = make() as Part & { build(): Generator<void> }; yield* p.build(); this.parts.push(p); yield; }
    const h = halos(this.lamps.filter((l) => !l.dark).map((l) => ({ x: l.x, y: l.y, z: l.z, size: 0.9 + l.r * 0.11, rgb: [l.rgb[0] * 0.022, l.rgb[1] * 0.02, l.rgb[2] * 0.017] as Rgb })), this.bright); this.keep(h.geometry); this.keep(h.material); this.fx.add(h);
    this.left = 'hall';
  }
  stage() { return new Stage(this.ground); }
  /** Finishes a piece of building. `move` is for things that will go about, and so are lit as they go. */
  mesh(w: Works, o: { move?: boolean; shade?: boolean; parent?: THREE.Object3D; lamps?: readonly Lamp[]; mat?: THREE.Material } = {}): THREE.Mesh {
    const own = o.lamps ?? (w instanceof Stage ? w.lamps : []); if (!o.move) this.lamps.push(...own);
    const m = new THREE.Mesh(this.keep(w.make(o.move ? [] : own)), o.mat ?? (o.move ? this.live : this.fixed)); m.castShadow = o.shade ?? true; m.receiveShadow = true; (o.parent ?? this.group).add(m); return m;
  }
  many(w: Works, n: number, o: { move?: boolean; shade?: boolean } = {}): THREE.InstancedMesh { const m = this.keep(new THREE.InstancedMesh(this.keep(w.make()), o.move === false ? this.fixed : this.live, n)); m.castShadow = o.shade ?? false; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; }
  /** Writing, on a thing. */
  sign(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, o: { px?: number; k?: number; clear?: boolean; parent?: THREE.Object3D } = {}): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> & { redraw(): void } {
    const px = o.px ?? 160, e = document.createElement('canvas'); e.width = Math.round(w * px); e.height = Math.round(h * px); const g = e.getContext('2d')!, t = this.keep(new THREE.CanvasTexture(e)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), this.keep(new THREE.MeshBasicMaterial({ map: t, transparent: !!o.clear, alphaTest: o.clear ? 0.02 : 0 }))) as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> & { redraw(): void }; m.material.color.setScalar(o.k ?? 0.6);
    m.redraw = () => { g.clearRect(0, 0, e.width, e.height); draw(g, e.width, e.height); t.needsUpdate = true; }; m.redraw(); (o.parent ?? this.group).add(m); return m;
  }
  setMood(m: Mood) { this.mood = m; this.glow.setRGB(...m.glow); this.sun.color.setRGB(...m.sun); this.sun.dir.copy(m.dir); this.eye = m.eye; this.air.uHaze.value.setRGB(...m.haze); this.air.uThick.value = m.thick; this.skylight.day.value = m.sky; this.bright.value = m.sky ? 0 : 1; }

  // ---- Talking

  say(who: WhoId, line: string, options: { label: string; note?: string; off?: string; pick(): void }[] = [], end: string | null = 'I should go') {
    const W = WHO[who], name = who === 'clerk' && this.c.has('name-given') ? 'Barnaby Brook' : W.name; this.busy = 0.4; this.folk.speak(who);
    this.c.talk.open({ name, title: W.title, css: W.css, line, options: [...options, ...(end ? [{ label: end, pick: () => this.c.talk.close() }] : [])] });
  }
  play(who: WhoId, s: Scene, does: (what: string) => void = () => {}, at = 'start') {
    const b = s[at] ?? s.start; this.say(who, b.line, b.say.map((o) => ({ label: o.label, note: o.note, pick: () => { if (!o.to) this.c.talk.close(); if (o.does) does(o.does); if (o.to) this.play(who, s, does, o.to); } })), null);
  }
  /** On paper these are lines. In the corner of an eye they are sentences. */
  page(title: string, text: string) { puff(this.d, 4000, 0.12, 0.14); this.c.read(title, text.replace(/([^.!?:\n])\n+/g, '$1. ').replace(/\n+/g, ' ')); }

  // ---- Where they are

  private zone(f: V3): Where {
    if (f.y > 2000) return f.x < 500 ? 'garden' : f.x < 1500 ? 'beach' : 'snow'; for (const id of ISLE_IDS) { const q = ISLES[id]; if (Math.abs(f.x - q.at.x) < q.hx + 8 && Math.abs(f.z - q.at.z) < q.hz + 8 && f.y > q.at.y - 9) return id; }
    if (f.x > 15.6 && f.z < -36 && f.z > -53 && f.y < 6 && f.y > -2) return 'last'; if (f.y > HALL.gallery - 1.4 && f.x < 14 && f.z > -34 && f.z < 44 && f.y < 24) return 'names'; return Math.abs(f.x) < 40 && f.z > -64 ? 'hall' : this.left;
  }
  private due: { t: number; fn: () => void }[] = [];
  /** In a while, if they are still here. */
  later(secs: number, fn: () => void) { this.due.push({ t: secs, fn }); }
  go(p: V3, face: V3, dark = false) { this.c.put(p, face, dark); }

  override floor(p: V3) {
    if (this.job) return 0; if (this.ride) return this.ride.floor === 'fly' ? p.y - 6 : p.y; if (p.y > 2000) return this.afternoons?.floor(p) ?? 4000;
    let least = -900; const G = ISLES.gloves, x = p.x - G.at.x, z = p.z - G.at.z; if (Math.abs(x) < G.hx && Math.abs(z) < G.hz && p.y > -4) least = canyon(x, z);
    const H = Math.hypot(p.x - HALL.heap.x, p.z - HALL.heap.z) / 4.6; if (H < 1 && p.y > -1 && p.y < 6) least = Math.max(least, 1.25 * (1 - H * H)); return this.ground.floor(p, least);
  }
  override ceiling(p: V3) { return this.ride || p.y > 2000 ? Infinity : this.ground.ceiling(p); }
  override collide(p: V3, r: number) { if (this.ride || this.job) return; this.ground.collide(p, r); if (p.y > 2000) this.afternoons.hold(p); }
  override blocked(p: V3) { if (this.ride) return false; if (this.ground.inside(p, 0.08)) return true; return p.y < this.floor(p) + 0.2; }
  stops(p: V3) { return this.ground.inside(p) || p.y < this.floor(p); }

  override update(dt: number, c: StrangeCtx) {
    this.time = c.time; this.air.uT.value = c.time % 3600; if (this.job) { const t = performance.now(); while (this.job && performance.now() - t < 14) if (this.job.next().done) this.job = null; if (this.job) return; this.hall.begin(); }
    const f = c.feet, w = c.walker; if (!f || !w) return; this.skylight.follow(this, c.cam, c.time); this.busy = c.talk.isOpen ? 0.4 : Math.max(0, this.busy - dt);
    const R = this.ride; if (R) { R.t += dt; if (R.step(dt, f)) { w.vel.set(0, R.floor === 'fly' ? -6 : 0, 0); } else { this.ride = null; w.vel.set(0, 0, 0); this.busy = 0.35; R.over(); } }
    this.held = !!this.ride || this.finale.playing; for (const q of this.due) q.t -= dt; const now = this.due.filter((q) => q.t <= 0); if (now.length) { this.due = this.due.filter((q) => q.t > 0); for (const q of now) q.fn(); }
    if (f.y < -120 && !this.ride) this.handedIn();
    const at = this.zone(f); if (at !== this.left) { this.left = at; if (!this.ride && at !== 'hall') c.announce(DEPARTMENT[at], '', 3); }
    for (const p of this.parts) p.update?.(dt, f);
    const wake = this.finale.dim ? 0.05 : 0.24 + 0.06 * stamped(this.book) + (c.has('open') ? 0.12 : 0) + (c.has('over') ? 0.3 : 0); this.air.uWake.value += (wake - this.air.uWake.value) * damp(this.finale.dim ? 1.4 : 0.8, dt);
    const D = this.d; if (D && !this.hum) this.hum = stacks(D); this.hum?.level(this.mood.sky ? 0 : 0.5);
  }
  /** Over the edge. It is a lost property office: they know what to do with things that come down. */
  private handedIn() { this.c.shake(0.3); thud(this.d); this.go(V(HALL.heap.x, 1.3, HALL.heap.z), V(0, 0, -1), true); this.c.say('You fell off the edge', 'Somebody found you and handed you in at the front.'); }
  fell = () => { this.tempers.rest(); const at = this.left === 'tempers' ? ISLES.tempers : null; if (at) this.go(at.tube.clone(), at.face, true); else this.go(V(0, 1.3, 33), V(0, 0, -1), true); this.c.say('You were knocked out', at ? 'You woke up by the tube. Open the big jar to try again.' : 'You woke up on the heap by the door.'); return true; };

  acts(f: V3): Act[] { if (this.job || this.ride || this.finale.playing || this.busy > 0) return []; const all = this.parts.flatMap((p) => p.acts?.(f) ?? []); if (!all.some((a) => a.key.startsWith('bird-'))) return all; const talk = all.some((a) => a.key === `talk-${this.next().key}`); return all.filter((a) => !a.key.startsWith(talk ? 'bird-' : 'talk-')); }
  sights(f: V3): Sight[] {
    if (this.job || this.ride || this.finale.playing) return []; let out = this.parts.flatMap((p) => p.sights?.(f) ?? []); const n = this.next(), p = this.spot(n); if (p) out = out.filter((s) => s.pos.distanceTo(p) > 1.3);
    if (p && p.distanceTo(f) > 3) out.push({ key: 'job', pos: p, label: n.at === this.left || n.at === 'hall' ? n.title : DEPARTMENT[n.at], sub: '', job: true, edge: true }); return out;
  }
  /** Where to send them for a thing: straight to it in here, or to the tubes if it is somewhere else. */
  private spot(n: Next): V3 | null {
    const far = (w: Where) => ISLE_IDS.includes(w as never), me = this.left; if (n.at !== me && (far(n.at) || far(me))) return this.transit.gate(me); for (const p of this.parts) { const q = n.key ? p.mark?.(n.key) : null; if (q) return q; } return null;
  }
  next(): Next { return next(this.book, this.left); }
  goal() { if (!this.ready) return null; if (this.finale.playing) return { title: 'For Claude', step: 'Kept for you, and now handed back' }; if (this.tempers.goal) return this.tempers.goal; const n = this.next(); return { title: n.title, step: n.step }; }
  prompts(): [string, string][] { return this.finale?.playing ? this.finale.keys : this.ride?.keys ?? []; }
  quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const p of this.parts) { const h: ReturnType<Quarry['line']> = p.quarry?.line(from, dir, max) ?? null; if (h && (!best || h.d < best.d)) best = h; } return best; },
    near: (at, r, out) => { for (const p of this.parts) p.quarry?.near(at, r, out); }, noise: (at, loud) => { for (const p of this.parts) p.quarry?.noise?.(at, loud); },
  };
  private camP = V(); private camL = V(); private m = new THREE.Matrix4();
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    const own = this.finale?.playing ? this.finale.cam(this.camP, this.camL, dt) : this.ride?.cam?.(this.camP, this.camL); if (!own) return this.face(pos, quat, dt); pos.copy(this.camP).add(this.pos); quat.setFromRotationMatrix(this.m.lookAt(this.camP, this.camL, this.camL.clone().sub(this.camP).normalize().y < -0.97 ? V(0, 0, -1) : V(0, 1, 0))); return own;
  }

  /** Seconds more to look at the clerk, though nobody is speaking. */ stare = 0;
  private near = 0; private lens = 60; private turned = new THREE.Quaternion(); private who = V();
  /** Turns the view gently to whoever is speaking, with their face above what they say. */
  private face(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    this.stare -= dt; const open = this.ride ? null : this.c.talk.isOpen ? this.folk?.voice ?? null : this.stare > 0 ? 'clerk' as const : null, clerk = open === 'clerk'; if (!this.near && !open) { this.lens = this.world.camera.fov; return null; }
    this.near = open ? Math.min(1, this.near + dt * 1.8) : Math.max(0, this.near - dt * 2.6); if (!this.near) return this.lens; const f = this.c.feet;
    if (open && f) { const b = clerk ? null : this.folk.body(open); if (clerk) this.who.copy(this.hall.clerk.root.position).add(this.v.set(0, 2.95, 0.5)); else if (b) this.who.set(b.at.x, b.at.y + (b.pose === 'lie' ? 0.5 : b.pose === 'sit' ? 1.15 : 1.62) * (b.scale ?? 1), b.at.z);
      this.camP.set(f.x, f.y + 1.68, f.z); const d = Math.max(0.6, Math.hypot(this.who.x - f.x, this.who.z - f.z)); if (clerk && d < 6) this.camP.x += Math.sign(this.camP.x || 1) * 0.5; if (pos.distanceTo(this.camL.copy(this.camP).add(this.pos)) > 0.9) { const x = (this.who.x - f.x) / d, z = (this.who.z - f.z) / d; this.camP.set(f.x - x * 1 - z * 0.62, f.y + 1.82, f.z - z * 1 + x * 0.62); } this.camL.copy(this.who); this.camL.y -= d * 0.17; this.turned.setFromRotationMatrix(this.m.lookAt(this.camP, this.camL, V(0, 1, 0))); this.eyeAt.copy(this.camP); }
    const k = smoothstep(0, 1, this.near); quat.slerp(this.turned, k); if (k > 0) pos.lerp(this.v.copy(this.eyeAt).add(this.pos), k); return lerp(this.lens, 46, k);
  }
  private eyeAt = V();

  // ---- Lamps for whatever moves

  private pick: Lamp[] = []; private turn = 0; private v = V();
  private lampsUp() {
    const L = this.world.self, cam = this.world.camera; this.v.copy(this.world.camPos).sub(this.pos); if (this.mood.sky) { L.uLampN.value = 0; return; }
    if (this.turn-- <= 0) { this.turn = 7; const p = this.camP2.copy(this.c.feet ?? this.v).addScaledVector(this.c.look, 4), near = this.lamps.map((l) => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) - l.r - (l.first ?? 0) })).filter((q) => q.d < 0 && q.l.rgb[0] + q.l.rgb[2] > 0).sort((a, b) => a.d - b.d); this.pick = near.slice(0, LAMPS).map((q) => q.l); }
    cam.updateMatrixWorld(); this.pick.forEach((l, i) => { const p = this.camP2.set(l.x, l.y, l.z).sub(this.v).applyMatrix4(cam.matrixWorldInverse), k = this.bright.value * 0.95; L.uLamp.value[i]!.set(p.x, p.y, p.z, l.r); L.uLampC.value[i]!.set(l.rgb[0] * k, l.rgb[1] * k, l.rgb[2] * k); }); L.uLampN.value = this.pick.length;
  }
  private camP2 = V();
  /** A place on a smooth path for a view: 0 to 1. */ static ease = (t: number) => smoothstep(0, 1, t);
  override dispose() { this.job = null; hush(this.hum); for (const p of this.parts) p.dispose?.(); this.skylight.dispose(); super.dispose(); }
}
