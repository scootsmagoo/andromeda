import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import { RealmBase, type StrangeCtx } from '../kit';
import { AT, LANDS, LINES, alongLine, honeyAt, kitchen, type LineId } from './build';
import { Cat, catSkin } from './cat';
import { CatMind, perchOf, type Perch, type Stir } from './cat-mind';
import { Homecoming } from './coming-home';
import { FOLK, Folk, LAMPS, STUCK, street, type Who } from './folk';
import { Beam, Blobs } from './glow';
import { Ida } from './ida';
import { CM, Kit } from './kit3';
import { Light } from './light';
import { LampEye, Look } from './look';
import { Model } from './model';
import { INK, LAST, LETTER, PAGE, SHEET, drawInk, lineY, pieceText, scrawl } from './pen';
import { Pelt } from './pelt';
import { Cord, Props } from './props';
import { Solids, type Solid } from './solids';
import { KitchenSound } from './sound';
import { THANKS, speak } from './words';

type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = (x: number, y: number, z: number) => V(x, y, z).multiplyScalar(CM), UP = V(0, 1, 0);
/** Where the torn bits of the letter fetched up, and how each lies there. */
export const LOST: readonly { at: P3; turn: P3; size: number; reach: number }[] = [
  { at: [-178, 102.2, -179], turn: [Math.PI / 2, 0, 0], size: 0.76, reach: 7 }, { at: [0.5, 172.2, 21], turn: [0, 0.5, 0], size: 0.5, reach: 8 }, { at: [-177, 140.05, -165.5], turn: [0, 0.12, 0], size: 0.72, reach: 11 }, { at: [AT.basket.x + 4, 3.1, AT.basket.z - 3], turn: [0, 0.7, 0], size: 1, reach: 15 },
];
/** The end of the thread, where it has fallen in the sink; how much of a splash a drip makes; and how long there is between them. */
const END = V(13, 72.75, -143.5), SPLASH = 4.6, EVERY = 3.6, SWELL = 1.5, BURN = 80, WICK = V(AT.candle.x + 0.15, AT.sill.y + 6.1, AT.candle.z);
interface Ride { t: number; secs: number; at(k: number, out: V3): void; done(): void; drop: boolean; what: string }

/** A kitchen that has been mislaid, with the light on. */
export class Kitchen extends RealmBase {
  readonly door = { pos: M(AT.door.x, AT.sill.y + 0.5, AT.door.z), face: V(0.12, 0, 1), reach: 3.2 }; override eye = 0.95; readonly solids = new Solids(); readonly loose = new Solids(); readonly room = new THREE.Group(); readonly step = 'rock' as const;
  look: Look; private lampEye: LampEye; private light: Light; private sound: KitchenSound; private beam: Beam; private blobs: Blobs; private air = new THREE.Group(); private work: Generator<void, void>; private built = false; private ink: THREE.CanvasTexture; private page: CanvasRenderingContext2D;
  base!: Model; cat!: Cat; mind!: CatMind; pelt!: Pelt; folk!: Folk; props!: Props; ida: Ida | null = null; private cords: Cord[] = []; ride: Ride | null = null; show: Homecoming | null = null;
  /** The match in the player's hand, and how long it has burned. */ match: number | null = null; private hasty = 0; /** The thread's end is in the player's hand. */ thread = false; drip = 0.4; private boxT = -1; private reelT = -1; private saltT = -1; private heat = 0; private pop = -1; private doorK = 0; private clock = false; private time0 = 4 * 60 + 10; private woolV = V(); private woolLost = 0; private salt!: Solid; private wool!: Solid; private reel!: Solid; private box!: Solid; private dot: Stir | null = null; private dotT = 0; private writing = -1; private rolling = 0; private spin = 0; private puffs: { p: V3; v: V3; t: number; life: number; size: number; c: P3; a: number }[] = []; private t = 0; private was = V(); private jitter = 0; private warned = 0; private bored = 0;

  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); this.room.scale.setScalar(CM); this.air.scale.setScalar(CM); this.group.add(this.room); this.fx.add(this.air);
    const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; this.page = cv.getContext('2d')!; drawInk(this.page); if (this.line >= 0) this.finish(1); this.ink = this.keep(new THREE.CanvasTexture(cv)); this.ink.colorSpace = THREE.SRGBColorSpace; this.ink.anisotropy = 8;
    this.look = this.keep(new Look(c.world, c.world.self, false, CM, this.ink)); this.lampEye = this.keep(new LampEye(c.world, this.look)); this.light = new Light(this, c, this.look, this.solids); this.sun = this.light.sun; this.sound = this.keep(new KitchenSound(c)); this.beam = this.keep(new Beam(c.world)); this.blobs = this.keep(new Blobs(c.world)); this.air.add(this.beam.mesh, this.beam.motes, this.blobs.mesh); this.work = this.make();
  }
  private has(w: string) { return this.c.has(w); }
  /** Which of the endings she was given, or -1. */ get line() { return [0, 1, 2].findIndex((i) => this.c.has(`line${i}`)); }
  private count(w: string) { return [1, 2, 3, 4].filter((n) => this.has(`${w}${n}`)).length; }

  // ---- Putting it together
  private *make(): Generator<void, void> {
    const k = new Kit(this.solids), low = this.c.world.quality === 'low'; yield* kitchen(k); street(k); yield; this.base = this.keep(new Model(k, this.look, this.room, this.lampEye)); yield;
    this.props = this.keep(new Props(this.look, this.room, this.lampEye)); this.cords = [0, 1].map(() => this.keep(new Cord(this.look, this.room))); yield;
    this.folk = this.keep(new Folk(this.c, this.group, this.look.mats, () => !this.has('bobbin'))); for (const m of this.folk.meshes) this.look.hang(m, this.room); yield;
    const g = yield* catSkin(low); this.cat = this.keep(new Cat(this.look, this.lampEye, g, this.room, low ? 9 : 16)); this.room.add(this.cat.group); this.pelt = new Pelt(this.cat.body); this.mind = new CatMind(this.cat.body, (a, b) => !this.solids.between(V().copy(a).multiplyScalar(CM), V().copy(b).multiplyScalar(CM), 1.4), { caught: () => this.caught(), thud: (n) => this.thud(n), say: (w) => { const s = this.near(this.cat.body.head, 40); this.sound.cat(w, s.v, s.pan); } });
    this.cat.body.onStep = () => { const s = this.near(this.cat.body.pos, 22); this.sound.thud(0.16 * s.v, s.pan); if (this.mind.on === this.perch) this.c.shake(0.05 * s.v); };
    const L = (x: number, z: number, y0: number, y1: number, o: Partial<Solid>) => this.loose.add({ x: x * CM, z: z * CM, y0: y0 * CM, y1: y1 * CM, ...o }, true); this.salt = L(AT.salt.x - 4.4, AT.salt.z, 80.4, 87.4, { r: 2 * CM }); this.wool = L(AT.wool.x, AT.wool.z, 75, 82, { r: 3.6 * CM }); this.reel = L(AT.reel.x, AT.reel.z, 90, 94.2, { w: 2.5 * CM, l: 2 * CM, c: 1, s: 0 }); this.box = L(AT.biscuits.x, AT.biscuits.z, 150, 170, { w: 7 * CM, l: 3.5 * CM, c: 1, s: 0 });
    L(14.9, AT.spoon.z, 75, 75.75, { r: 2 * CM, thin: true, tag: 'spoon' }); yield; this.restore(); this.built = true;
    if (!this.has('over')) { const q = yield* Ida.make(); this.ida = this.keep(new Ida(this.look, this.lampEye, q, this.room)); this.room.add(this.ida.group); this.ida.show(false); }
  }
  /** Everything as the save says it was left. */
  private restore() {
    const p = this.props; for (let n = 1; n <= 4; n++) { const b = p.bits[n - 1]!, L = LOST[n - 1]!; if (this.has(`laid${n}`)) p.lay(n); else if (this.has(`bit${n}`)) b.group.visible = false; else { b.group.position.set(...L.at); b.group.rotation.set(...L.turn); b.group.scale.setScalar(L.size); } b.place(); }
    if (this.has('drip')) { this.reelT = 9; this.spin = 1; } if (this.has('fed')) { this.boxT = 9; this.mind.tame = 1; if (this.has('cat')) { this.mind.tame = 2; this.mind.settle(); } else this.mind.lieOn(); } if (this.has('over')) this.settled(); this.moveBox(0); this.moveReel(0); this.string(); this.pelt.update();
  }
  /** After she has been: the door open, the game finished, supper put out behind the bread bin. */
  private settled() { const p = this.props; p.moved(); p.after.group.visible = true; p.after.place(); this.clock = true; this.time0 = 21 * 60 + 10; this.setDoor(1); this.mind.tame = 2; this.folk.awe = 1; }
  private setDoor(k: number) { this.doorK = k; const p = this.props; p.hall.group.visible = k > 0.01; p.door.group.rotation.y = -k * 1.75; p.door.place(); this.look.u.uHall.value.setRGB(5.2 * k, 3.5 * k, 1.8 * k); }

  // ---- What there is to stand on
  override get ready() { return this.built; }
  get held() { return !!this.ride || !!this.show || this.writing >= 0; }
  override floor(p: V3) { return Math.max(this.solids.floor(p), this.loose.floor(p), this.pelt?.floor(p, 0.78) ?? -1e4); }
  override ceiling(p: V3) { return this.solids.ceiling(p); }
  override collide(p: V3, r: number) { this.solids.collide(p, r); this.loose.collide(p, r); if (!this.ride && !(this.built && this.onCat)) this.pelt?.collide(p, r, 0.78, 1.75); }
  override blocked(p: V3) { return this.solids.inside(p) || this.loose.inside(p) || !!this.pelt?.inside(p); }
  private get tag() { const f = this.c.feet; return f ? this.solids.under(f)?.tag ?? '' : ''; }
  /** Which level of the cat's world the player is on. */
  private get perch(): Perch | null { const f = this.c.feet; return f ? perchOf({ x: f.x / CM, y: f.y / CM, z: f.z / CM }) : null; }
  private get onCat() { const w = this.c.walker; return !!w && w.grounded && Math.abs(this.pelt.floor(w.pos, 0.3) - w.pos.y) < 0.3; }
  /** How loud something is from here, and from which side. `far` is metres to half as loud. */
  private near(at: { x: number; y: number; z: number }, far: number) { const o = this.toWorld(M(at.x, at.y, at.z), V()).sub(this.c.cam), d = o.length(), r = V().copy(this.c.look).cross(UP); const l = r.length(); return { v: 1 / (1 + (d / far) ** 2), pan: l > 0.01 && d > 0.5 ? clamp(o.dot(r) / d / l, -1, 1) * 0.8 : 0 }; }
  private thud(k: number) { const p = this.cat.body.pos, s = this.near(p, 30); this.sound.thud(k * s.v, s.pan); this.c.shake(0.3 * k * s.v); if (k > 0.5) for (let i = 0; i < 14; i++) { const a = i * 0.45; this.puff(V(p.x + Math.cos(a) * 8, p.y + 1, p.z + Math.sin(a) * 8), V(Math.cos(a) * 9, 3, Math.sin(a) * 9), 1.4, 2.6, [0.1, 0.075, 0.05], 0.1); } }
  private puff(p: V3, v: V3, life: number, size: number, c: P3, a = 0) { if (this.puffs.length < 150) this.puffs.push({ p, v, t: 0, life, size, c, a }); }

  // ---- Getting carried
  private take(secs: number, at: Ride['at'], done: () => void = () => {}, o: { drop?: boolean; what?: string } = {}) { this.ride = { t: 0, secs, at, done, drop: !!o.drop, what: o.what ?? '' }; this.douse('You moved too fast.'); }
  private fling(to: P3, high: number, secs: number, done: () => void = () => {}, from = V().copy(this.c.feet!).divideScalar(CM)) { const b = V(...to), m = V((from.x + b.x) / 2, high * 2 - (from.y + b.y) / 2, (from.z + b.z) / 2); this.face(b); this.take(secs, (k, o) => { const j = 1 - k; o.set(0, 0, 0).addScaledVector(from, j * j).addScaledVector(m, 2 * j * k).addScaledVector(b, k * k).multiplyScalar(CM); }, done); }
  private face(cm: V3) { const w = this.c.walker; if (!w) return; const d = V().copy(cm).multiplyScalar(CM).sub(w.pos).setY(0); if (d.lengthSq() > 0.1) { w.look.copy(d.normalize()); w.facing.copy(d); } }
  private slide(id: LineId, down: boolean) {
    const L = LINES[id], from = V().copy(this.c.feet!), end = M(...LANDS[id][down ? 1 : 0]), upright = id === 'thread' || id === 'towel', hang = upright ? 1 : 2.05, len = V(...L.a).distanceTo(V(...L.b)) * CM, secs = len / (down ? (upright ? 9 : 15) : 9) + 1, e = 0.5 / secs, off = upright ? V(id === 'thread' ? -0.4 : 0, 0, id === 'towel' ? 0.4 : 0) : V(), q = V(); this.face(V(...LANDS[id][down ? 1 : 0]));
    const on = (k: number, o: V3) => { const p = alongLine(id, down ? k : 1 - k); return o.set(p.x, p.y, p.z).multiplyScalar(CM).add(off).setY(p.y * CM - hang); };
    this.take(secs, (k, o) => { if (k < e) { on(0, o); o.lerpVectors(from, q.copy(o), smoothstep(0, e, k)); } else if (k > 1 - e) { on(1, o); o.lerp(end, smoothstep(1 - e, 1, k)); } else { const j = (k - e) / (1 - 2 * e); on(lerp(j, j * j * (3 - 2 * j), 0.5), o); } if (Math.random() < 0.12) this.sound.scratch(); }, () => {}, { drop: true, what: 'Let go' });
  }
  private caught() { this.douse('The cat pounced.'); if (this.thread) this.dropThread(); this.c.shake(0.5); this.c.put(M(AT.basket.x - 9, 2.6, AT.basket.z + 6), V(1, 0, -0.6), true); this.c.say('The cat has put you in its basket', 'You are not hurt. It chases what runs or flies. Walk near it, or stay under things.', true); }

  // ---- Matches, thread, tap
  private douse(why: string) { if (this.match === null) return; this.match = null; this.props.match.group.visible = false; this.props.match.place(); this.c.say('The match went out', `${why} Get another from the matchbox by the cooker.`, true); }
  private dropThread() { this.thread = false; this.string(); }
  /** Lays the two lengths of thread for however things stand. */
  private string() {
    const [a, b] = this.cords as [Cord, Cord], R = V(AT.reel.x, 92.2, AT.reel.z), H = V(AT.handle.x + 3.6, 100.2, AT.handle.z + 1.5), F = V(AT.reel.x, 90.3, -115.6), top = (x: number, z: number) => (x > AT.sink.x0 && x < AT.sink.x1 && z > AT.sink.z0 && z < AT.sink.z1 ? 72.8 : z < -116 ? 90 : -99);
    if (this.has('drip') || this.reelT >= 0) { a.run(H, F, 1, top); const g = this.props.reel.group.position; b.run(F, V(g.x, Math.max(g.y + 1.6, 1), g.z), 0); }
    else if (this.has('thread')) { a.run(R, H, 6, top); b.mesh.visible = false; }
    else if (this.thread && this.c.feet) { const f = this.c.feet; a.run(R, V(f.x / CM, f.y / CM + 1.5, f.z / CM), 5, top); b.mesh.visible = false; }
    else { const L = V(AT.sink.x1 - 0.5, 91.2, -131); a.run(R, L, 0.6, top); b.run(L, END, 2, top); }
  }
  private moveReel(dt: number) { const g = this.props.reel.group; if (this.reelT < 0) return; this.reelT += dt; const t = this.reelT, k = clamp(t / 0.95, 0, 1), sw = Math.exp(-Math.max(0, t - 0.95) * 0.7) * Math.sin((t - 0.95) * 5) * 3; g.position.set(AT.reel.x + (t > 0.95 ? sw * 0.4 : 0), t < 0.25 ? 92.15 : 92.15 - 52 * ((k - 0.26) / 0.74) ** 2 + (t > 0.95 ? Math.abs(sw) * 0.5 : 0), AT.reel.z + 8 * smoothstep(0, 0.3, t)); if (t < 0.25) g.position.y = 92.15; g.rotation.x = Math.min(t, 1.2) * 9; this.props.reel.place(); this.reel.gone = true; this.spin = Math.max(this.spin, smoothstep(0.8, 1.7, t)); this.props.tap.group.rotation.y = -1.35 * this.spin; this.props.tap.place(); }
  private moveBox(dt: number) {
    const m = this.props.box, g = m.group, t = this.boxT; if (t < 0) return; this.boxT += dt; this.box.gone = true; const tip = smoothstep(0, 0.7, t), f = clamp((t - 0.55) / 0.85, 0, 1), a = tip * 1.4 + f * 1.75; g.position.set(lerp(AT.biscuits.x, 178, f), 150 - 146.5 * f * f, lerp(AT.biscuits.z + 6 * tip, -88, f)); g.rotation.set(Math.min(a, Math.PI), 0.08 + f * 0.5, 0); if (f >= 1) { g.position.set(181, 3.6, -78); g.rotation.set(Math.PI / 2, 0, 0.7); } m.place(); const M1 = this.props.meal; if (t > 1.1 && !M1.group.visible) { M1.group.visible = true; M1.place(); }
    if (t < 1.4 && t + dt >= 1.4) { const s = this.near(AT.bowl as never as V3, 60); this.sound.thud(0.6, s.pan); this.c.shake(0.15); for (let i = 0; i < 16; i++) this.puff(V(AT.bowl.x, 4, AT.bowl.z), V(Math.sin(i * 2.4) * 14, 10 + (i % 4) * 4, Math.cos(i * 2.4) * 14), 1.1, 1.6, [0.09, 0.05, 0.02], 0.1); }
  }

  // ---- Every frame
  override update(dt: number, c: StrangeCtx) {
    const t0 = performance.now(), most = this.built ? 1.2 : 7; if (this.work) for (;;) { if (performance.now() - t0 > most) break; if (this.work.next().done) { this.work = null!; break; } } this.look.u.uTime.value = c.time % 3600; this.light.update(this, dt, this.built ? c.feet : null); if (!this.built) return;
    this.t += dt; const w = c.walker, f = w?.pos ?? null, P = this.props, over = this.has('over'), B = this.cat.body;
    if (w && f) this.feet(dt, w, f);
    // The cat, and whoever is stood on it.
    const ridden = w && !this.ride && this.onCat, q = V(); if (ridden) q.copy(f!).divideScalar(CM).sub(B.pos).applyAxisAngle(UP, -B.yaw); this.mind.update(dt, this.stirs(dt, w)); this.cat.update(dt); this.pelt.update(); if (ridden) { q.applyAxisAngle(UP, B.yaw).add(B.pos).multiplyScalar(CM); f!.x = q.x; f!.z = q.z; f!.y = q.y; const g = this.pelt.floor(f!, 0.9); if (g > f!.y - 0.9) f!.y = g; }
    if (this.rolling > 0 && (this.rolling -= dt) <= 0) { this.c.done('cat'); this.mind.up(); c.say('The cat has got off the letter', 'It has gone to its chair. It will not hunt you now. Talk to it with E and it will carry you.'); }
    if (this.show) { const S = this.show, I = this.ida!; S.update(dt); I.update(dt); if (c.input.pressed('Space')) S.skip(); if (S.over) this.end(); }
    // Purring goes through a table.
    const purr = B.purr, pn = this.near(B.pos, 26), same = this.perch === this.mind.on || this.onCat; this.sound.purr(purr * pn.v * 0.34, pn.pan); if (purr > 0.3 && same && !this.show) c.shake(dt * purr * 0.35 * pn.v); if (this.mind.on === 'table' && purr > 0.25) { this.jitter = 1; P.men.forEach((m, i) => { m.group.position.y = AT.board.y + 0.02 + Math.abs(Math.sin(this.t * 61 + i * 2)) * 0.09 * purr; m.place(); }); } else if (this.jitter) { this.jitter = 0; for (const m of P.men) if (m.group.position.y > AT.board.y) { m.group.position.y = AT.board.y + 0.02; m.place(); } }
    this.things(dt, f); this.folk.update(dt, f, this.toLocal(c.cam, V())); if (this.clock) this.time0 += dt / 60; P.hands(Math.floor(this.time0 / 60) % 12, this.time0 % 60);
    this.shine(dt); const r = this.near({ x: AT.radio.x, y: 98, z: AT.radio.z }, 24), k = this.near({ x: AT.clock.x, y: AT.clock.y, z: -178 }, 60), h = this.near({ x: -215, y: 100, z: 84 }, 70); this.sound.update(dt, { radio: 0.02 + 0.2 * r.v, radioPan: r.pan, clock: this.clock ? k.v : 0, clockPan: k.pan, hall: over && this.doorK ? 0.4 * h.v : 0, hallPan: h.pan });
    this.beam.update(this.t, 1); this.lampEye.render();
  }
  private feet(dt: number, w: NonNullable<StrangeCtx['walker']>, f: V3) {
    const c = this.c, x = f.x / CM, y = f.y / CM, z = f.z / CM, R = this.ride;
    if (this.show) { f.copy(this.was); w.vel.set(0, 0, 0); return; }
    if (R) { R.t += dt; const k = clamp(R.t / R.secs, 0, 1); if (R.drop && R.t > 0.6 && c.input.pressed('Space')) { this.ride = null; w.vel.multiplyScalar(0.5); return; } const p = V(); R.at(k, p); f.copy(p); w.vel.set(0, 0, 0); if (k >= 1) { this.ride = null; R.done(); } return; }
    if (this.writing >= 0) { f.copy(this.was); w.vel.set(0, 0, 0); this.writing += dt / 3.4; this.finish(Math.min(1, this.writing)); const P = this.props.pen, k = this.writing, L = lineY(20); P.group.position.set(AT.letter.x - 8 + Math.min(1, k) * 15, AT.letter.y + 0.5 + 0.25 * Math.sin(this.t * 31), AT.letter.z - PAGE.h / 2 + L); P.group.rotation.set(0.5, 0, -0.35 + 0.05 * Math.sin(this.t * 19)); P.place(); if (Math.random() < 0.3) this.sound.scratch(); if (k >= 1.08) { this.writing = -1; P.group.position.set(AT.pen.x, 75.7, AT.pen.z + 6); P.group.rotation.set(0, AT.pen.r, -Math.PI / 2); P.place(); c.say('The letter is finished', this.left().length ? 'The kitchen is not ready yet.' : 'The kitchen is ready. Wait by the draughts board.'); } return; }
    // Out of the kitchen altogether.
    if (y < -45) { this.douse('You fell.'); if (this.thread) this.dropThread(); c.put(this.door.pos.clone(), this.door.face.clone(), true); c.say('You fell out of the kitchen', 'You are back on the window sill.'); return; }
    if (w.vel.y < -17) w.vel.y = -17;
    // Steam, and a draught at the top of it towards the shelf.
    const sx = x - AT.spout.x, sz = z - AT.spout.z, sr = Math.hypot(sx, sz); if (!w.grounded && sr < 5.4 && y > 101 && y < 147) { const lift = 1 - smoothstep(3.6, 5.4, sr); w.vel.y += (10.5 - w.vel.y) * damp(5 * lift, dt); w.vel.x -= sx * dt * 2; w.vel.z -= sz * dt * 2; } if (!w.grounded && y > 141 && y < 158 && Math.abs(sx) < 9 && z < -138 && z > -162) w.vel.z -= dt * 9;
    // Honey.
    const d = y > 74 && y < 76.4 && this.tag !== 'crumb' ? honeyAt(x, z) : 0; this.sound.honey(d > 0.1 ? 0.05 + 0.05 * Math.min(3, w.speed) : 0); if (d > 0.1) { const k = Math.exp(-dt * (5 + 12 * d)); w.vel.x *= k; w.vel.z *= k; if (w.vel.y > 1.6) w.vel.y = 1.6; if (c.time > this.warned) { this.warned = c.time + 30; c.say('You are in the honey', 'Keep pushing one way to wade out. The crumbs are safe to stand on.'); } }
    // A match does not like a wind.
    if (this.match !== null) { this.match += dt; this.hasty = Math.hypot(w.vel.x, w.vel.z) > 6.6 || w.jetting || w.vel.y > 7 ? this.hasty + dt : Math.max(0, this.hasty - dt * 2); if (this.hasty > 0.45) this.douse(w.jetting ? 'The jetpack blew it out.' : 'You were running. Walk with it.'); else if (this.match > BURN) this.douse('It burned down.'); }
    if (this.thread) { this.string(); if (y > 118 || z > -100) { this.dropThread(); c.say('You dropped the thread', 'The end is back in the sink. Take it up the chain and tie it to the tap.', true); } }
    this.was.copy(f);
  }
  /** What the cat might be interested in. */
  private stirs(dt: number, w: StrangeCtx['walker']): Stir[] {
    const l: Stir[] = []; if (w && !this.show && this.mind.tame === 0 && !this.onCat) { const p = V().copy(w.pos).divideScalar(CM), on = perchOf(p), s = w.vel.length(); l.push({ id: 'you', pos: p, speed: this.ride ? 12 : s, k: w.jetting ? 1.5 : 1, safe: !on || !!this.ride || this.solids.ceiling(w.pos) < w.pos.y + 7 }); }
    const s = this.woolV.length(); l.push({ id: 'wool', pos: V(this.wool.x / CM, this.wool.y0 / CM + 3.5, this.wool.z / CM), speed: s * CM * 1.5, k: this.mind.tame ? 0 : 2.2, safe: false }); if (this.dot) { if ((this.dotT -= dt) <= 0) this.dot = null; else l.push(this.dot); } return l;
  }
  /** Everything that moves by itself. */
  private things(dt: number, f: V3 | null) {
    const P = this.props, c = this.c, W = this.wool, wg = P.wool.group;
    // Wool.
    const s = this.woolV.length(), low = Math.abs(W.x / CM) < 110 && W.z / CM > -35 && W.z / CM < 75 ? 75 : 0, h = wg.position.y - 3.75; if (s > 0.2 || h > low + 0.05) { this.woolV.multiplyScalar(Math.exp(-dt * 0.55)); W.x += this.woolV.x * dt * CM; W.z += this.woolV.z * dt * CM; for (const [x, z, r] of [[AT.mug.x, AT.mug.z, 8], [AT.plate.x, AT.plate.z, 16], [AT.jar.x, AT.jar.z, 9], [AT.sugar.x, AT.sugar.z, 10], [AT.flowers.x, AT.flowers.z, 8], [AT.tomcup.x, AT.tomcup.z, 11]] as const) { const dx = W.x / CM - x, dz = W.z / CM - z, d = Math.hypot(dx, dz); if (low && d < r && d > 0.1) { W.x = (x + (dx / d) * r) * CM; W.z = (z + (dz / d) * r) * CM; const k = this.woolV.x * dx + this.woolV.z * dz; if (k < 0) { this.woolV.x -= (1.6 * k * dx) / (d * d); this.woolV.z -= (1.6 * k * dz) / (d * d); this.sound.wood(0.3); } } } W.x = clamp(W.x, -195 * CM, 195 * CM); W.z = clamp(W.z, -108 * CM, 150 * CM); const y = Math.max(low, h - (h > low ? 95 * dt : 0)); W.y0 = y * CM; W.y1 = (y + 7) * CM; wg.position.set(W.x / CM, y + 3.75, W.z / CM); wg.rotation.z -= (this.woolV.x * dt) / 3.75; wg.rotation.x += (this.woolV.z * dt) / 3.75; P.wool.place(); }
    if (low === 0) { this.woolLost += dt; if (this.woolLost > 25 && f && f.distanceTo(V(W.x, W.y0, W.z)) > 25) { this.woolLost = 0; this.woolV.set(0, 0, 0); W.x = AT.wool.x * CM; W.z = AT.wool.z * CM; W.y0 = 75 * CM; W.y1 = 82 * CM; wg.position.set(AT.wool.x, 78.75, AT.wool.z); P.wool.place(); } }
    // Salt, spoon.
    if (this.saltT >= 0) { const was = this.saltT, t = (this.saltT += dt), g = P.salt.group, x0 = AT.salt.x - 4.4; if (t < 6) { g.rotation.z = 0.07 * (1 + t * 0.35) * Math.sin(t * (6 - t * 0.35)); if (Math.floor(was * 1.7) !== Math.floor(t * 1.7)) this.sound.wood(0.35); } else { const k = clamp((t - 6) / 0.45, 0, 1); g.rotation.z = -k * 1.5; g.position.set(lerp(x0, 3.4, k), lerp(80.4, 79.6, k) + Math.sin(k * 3.14) * 1.4, AT.salt.z); if (t > 6.35) { const u = clamp((t - 6.35) / 0.12, 0, 1); P.tilt(u); if (was <= 6.35) { this.sound.boing(); this.c.shake(0.15); const o = f && V().copy(f).divideScalar(CM); if (o && Math.hypot(o.x - 14.9, o.z - AT.spoon.z) < 3.4 && o.y < 79) this.fling([-2.5, 172.1, 24], 192, 2.7, () => { this.c.shake(0.1); if (!this.has('bit2')) this.c.say('You are on top of the lamp', 'Step off the edge when you are ready. You will not be hurt.'); }); else if (o && Math.hypot(o.x - 10, o.z - AT.spoon.z) < 40) this.c.say('The spoon went off without you', 'Stand the salt cellar up again, rock it, and be in the bowl of the spoon before it falls.'); } } } P.salt.place(); this.salt.gone = t > 6; }
    this.moveBox(dt); if (this.reelT >= 0 && this.reelT < 8) { const a = this.reelT; this.moveReel(dt); this.string(); if (a < 1.5 && this.reelT >= 1.5) { c.done('drip'); this.sound.creak(0.5, 0); c.say('The tap has stopped dripping'); } }
    // The tap.
    const tap = !this.has('drip') && this.spin < 0.5, dg = P.drop.group; if (tap) { const a = this.drip; this.drip += dt; const t = this.drip, at = Math.max(0, t - SWELL), y = 105.4 - (31 * at * at) / 1.1; dg.visible = t < SWELL || y > 73; if (t < SWELL) { const k = smoothstep(0.1, SWELL, t); dg.position.set(AT.tap.x, 106.4 - 0.9 * k, AT.tap.mouth); dg.scale.set(k * 1.6 + 0.01, k * 1.9 + 0.01, k * 1.6 + 0.01); } else { dg.position.set(AT.tap.x, y, AT.tap.mouth); dg.scale.setScalar(1.7); } P.drop.place(); const land = SWELL + Math.sqrt((32.4 * 1.1) / 31); if (a < land && t >= land) this.splash(f); if (t > EVERY) this.drip = 0; } else if (dg.visible) { dg.visible = false; P.drop.place(); }
    // The toaster.
    if (this.pop >= 0) { const a = this.pop; this.pop += dt; this.heat = smoothstep(0, 0.6, this.pop) * (1 - smoothstep(1.7, 3.4, this.pop)); if (Math.floor(a * 5) !== Math.floor(this.pop * 5) && this.pop < 1.6) this.sound.tick(0.7, 0, true); if (a < 1.7 && this.pop >= 1.7) { this.sound.toast(); c.shake(0.2); if (this.tag === 'slot') this.fling([158, 150.2, -137], 176, 1.9); } if (this.pop > 3.6) this.pop = -1; }
    if (this.match !== null && f && c.walker) { const w = c.walker, r = V().copy(w.facing).cross(UP), m = P.match.group; m.position.copy(f).addScaledVector(w.facing, 0.42).addScaledVector(r, 0.34).divideScalar(CM); m.position.y += 0.95; m.rotation.set(0, Math.atan2(-w.facing.x, -w.facing.z), 0); m.rotateX(-0.22); m.scale.setScalar(0.9); m.visible = true; P.match.place(); }
  }
  private splash(f: V3 | null) {
    const s = this.near({ x: AT.tap.x, y: 73, z: AT.tap.mouth }, 26); this.sound.drip(0.12 + 0.88 * s.v, s.pan); for (let i = 0; i < 18; i++) { const a = i * 2.4, v = 9 + (i % 5) * 4; this.puff(V(AT.tap.x, 73.4, AT.tap.mouth), V(Math.cos(a) * v, 16 + (i % 7) * 4, Math.sin(a) * v), 0.6, 0.55, [0.12, 0.16, 0.2], 0.05); }
    if (!f || this.ride) return; const d = V(f.x - AT.tap.x * CM, 0, f.z - AT.tap.mouth * CM), l = d.length(); if (f.y / CM > 79 || l > SPLASH * CM) return; if (l < 0.1) d.set(1, 0, 0.6); d.normalize().multiplyScalar(7).setY(4); this.c.shove(d, 0.7); this.c.shake(0.3); if (this.thread) this.dropThread(); this.c.say('A drip knocked you over', 'Keep back until a drop lands, then go. The next takes a few seconds to swell.', true);
  }
  /** Writes the last line, or as much of it as has been written. */
  private finish(k: number) { const g = this.page, [x, y, w] = INK.letter, s = w / PAGE.w, i = LETTER.length, n = Math.round(k * 24); if (n === this.inked) return; this.inked = n; g.save(); g.beginPath(); g.rect(x, y, w, 1448); g.clip(); scrawl(g, LAST[Math.max(0, this.line)]!, x + 1.9 * s, y + lineY(i) * s, 0.46 * s, '#1b2850', 40, k); if (k >= 1) { scrawl(g, 'All my love,', x + 9.5 * s, y + lineY(i + 1) * s, 0.46 * s, '#1b2850', 51); scrawl(g, 'Mum', x + 13 * s, y + lineY(i + 2) * s, 0.5 * s, '#1b2850', 52); } g.restore(); if (this.ink) this.ink.needsUpdate = true; }
  private inked = -1;

  /** Flames, steam, sparks, and the small lights that go with them. */
  private shine(dt: number) {
    const b = this.blobs, L = this.light, t = this.t, fl = (n: number) => 0.85 + 0.15 * Math.sin(t * 13 + n * 7) * Math.sin(t * 7.3 + n); b.start(); L.start(); const K = AT.kettle, S = AT.spout;
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; b.put(K.x + Math.cos(a) * 4.6, 92 + 0.2 * fl(i), K.z + Math.sin(a) * 4.6, 0.55, 0.1, 0.32 * fl(i), 1.3 * fl(i + 3), 2.1); } L.lamp(K.x, 91.8, K.z, 24, 1.2, 3.2, 9);
    for (let i = 0; i < 26; i++) { const k = (t * 0.26 + i / 26) % 1, w = 1.1 + k * 4.4, a = i * 2.4 + t * 0.5, o = 0.17 * smoothstep(0, 0.08, k) * (1 - k) ** 1.3; b.put(S.x + 0.8 + Math.cos(a) * k * 1.9, S.y - 0.5 + k * 46, S.z + Math.sin(a) * k * 1.9 - k * k * 3, w, o * 0.95, o * 0.78, o * 0.62, o * 0.7); }
    if (this.has('candle')) { const k = fl(1), x = WICK.x + 0.15 * Math.sin(t * 2.3); b.put(x, WICK.y + 1, WICK.z, 0.62, 3.4 * k, 1.7 * k, 0.5, 2.6); b.put(x, WICK.y + 1.2, WICK.z, 7, 0.2 * k, 0.095 * k, 0.03); b.put(x, WICK.y + 1.2, WICK.z, 22, 0.035 * k, 0.016 * k, 0.005); L.lamp(WICK.x, WICK.y + 1.5, WICK.z, 40, 34 * k, 16 * k, 5 * k); }
    if (this.match !== null) { const g = this.props.match.group, p = V(0, 2.4, 0).multiplyScalar(0.9).applyQuaternion(g.quaternion).add(g.position), k = fl(2) * (1 - 0.6 * smoothstep(BURN - 14, BURN, this.match)) * (1 - 0.55 * clamp(this.hasty * 2, 0, 1)); b.put(p.x, p.y + 0.45, p.z, 0.3, 3.2 * k, 1.6 * k, 0.45, 2.4); b.put(p.x, p.y + 0.5, p.z, 2.6, 0.24 * k, 0.11 * k, 0.03); L.lamp(p.x, p.y + 0.6, p.z, 18, 13 * k, 6.4 * k, 2 * k); }
    LAMPS.forEach(([x, z], i) => { b.put(x, 96.2, z, 0.26, 2.4 * fl(i), 1.2 * fl(i), 0.35, 2.3); b.put(x, 96.2, z, 2.4, 0.16, 0.075, 0.024); }); L.lamp(LAMPS[1][0], 96, LAMPS[1][1], 26, 10, 5, 1.8); L.lamp(LAMPS[3][0], 96, LAMPS[3][1], 26, 9, 4.5, 1.6); L.lamp(-161.2, 91.4, -164, 12, 7 * fl(5), 2.6 * fl(6), 0.7);
    if (this.heat > 0.01) { L.lamp(AT.toaster.x, 97, AT.toaster.z, 30, 26 * this.heat, 7 * this.heat, 1.4 * this.heat); for (const z of [-3, 3]) b.put(AT.toaster.x, 104, AT.toaster.z + z, 8, 0.14 * this.heat, 0.035 * this.heat, 0.008 * this.heat); } L.lamp(AT.radio.x + 5, 101, AT.radio.z + 8, 12, 2.4, 1.6, 0.7);
    if (this.show || this.doorK) L.lamp(-196, 90, 84, 90, 30 * this.doorK, 19 * this.doorK, 9 * this.doorK);
    if (this.dot) b.put(this.dot.pos.x, this.dot.pos.y + 0.4, this.dot.pos.z, 1.1, 1.6, 0.5, 0.2);
    for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]!; p.t += dt; const k = p.t / p.life; if (k >= 1) { this.puffs.splice(i, 1); continue; } p.v.y -= p.a < 0.08 ? 60 * dt : 6 * dt; p.v.multiplyScalar(p.a < 0.08 ? 1 : Math.exp(-dt * 2)); p.p.addScaledVector(p.v, dt); const o = (1 - k) * (p.a < 0.08 ? 1 : 0.8); b.put(p.p.x, p.p.y, p.p.z, p.size * (p.a < 0.08 ? 1 : 0.5 + k), p.c[0] * o, p.c[1] * o, p.c[2] * o, p.a * o); } b.send();
  }

  // ---- What there is to do
  /** What is not right yet, for the folk to say. */
  left(): string[] { const l: string[] = []; if (!this.has('candle')) l.push('a candle to light in the window'); if (!this.has('drip')) l.push('a tap to stop'); if (!this.has('fed')) l.push('a cat to feed'); else if (!this.has('cat')) l.push('a cat to get off a letter'); if (this.line < 0) l.push(this.count('laid') < 4 ? 'a letter to put back together' : 'a letter to finish'); return l; }
  private told = { has: (w: string) => this.c.has(w), done: (w: string) => this.c.done(w), met: () => this.c.done('met'), left: () => this.left(), pay: () => {} };
  acts(feet: V3): Act[] {
    if (!this.built) return [];
    const c = this.c, l: Act[] = [], x = feet.x / CM, y = feet.y / CM, z = feet.z / CM, over = this.has('over'), P = this.props, add = (key: string, at: P3 | V3, reach: number, label: string, go: () => void, o: { hold?: number; off?: string | null } = {}) => { const p = at instanceof THREE.Vector3 ? at.clone().multiplyScalar(CM) : M(...at); if (Math.abs(p.y - feet.y) < reach + 1 && Math.hypot(p.x - feet.x, p.z - feet.z) < reach) { p.y = feet.y; l.push({ key, pos: p, reach, label, do: go, ...o }); } }, free = this.match === null && !this.thread;
    for (const f of FOLK) { const p = this.folk.at(f.id); if (f.id === 'bobbin' && !this.has('bobbin')) { if (p.distanceTo(feet) < 3.2) add('pull', [STUCK.x, 75, STUCK.z], 3.2, 'Pull Bobbin out of the honey', () => { c.done('bobbin'); this.sound.scratch(); c.talk.open({ name: 'Bobbin', title: 'went out for honey', css: FOLK[4]!.css, line: 'Do not pull the shoes, they are... no. Never mind. The shoes live here now. Thank you. I thought it would be a spoonful.', options: [{ label: 'Go home. Tansy is waiting', pick: () => { c.talk.close(); this.folk.moveHome(); c.dark(); c.say('Bobbin has gone home', 'Talk to Tansy in Bin Street, behind the bread bin.'); } }] }); }, { hold: 1.8, off: this.tag === 'crumb' || y > 75.8 ? null : 'Stand on a crumb to pull' }); continue; } add(f.id, [p.x / CM, p.y / CM, p.z / CM], 4, `Talk to ${f.name}`, () => { this.face(V().copy(p).divideScalar(CM)); speak(c, f.id as Who, this.told); }); }
    // Strings.
    for (const id of Object.keys(LINES) as LineId[]) { const L = LINES[id], [a, b] = LANDS[id], slick = id === 'shelf' || id === 'fridge', off = this.match !== null ? 'You need both hands, and you are holding a match' : null; add(`${id}-a`, a, 4, `Slide down to ${L.foot}`, () => this.slide(id, true), { off }); add(`${id}-b`, b, 4, slick ? 'Climb the string' : `Climb up to ${L.top}`, () => this.slide(id, false), { off: slick ? 'This one is waxed. You can slide down it but not climb it' : off }); }
    // Candle.
    if (!this.has('candle')) { if (this.match === null) add('match', [AT.matches.x + 5, 90, AT.matches.z + 1.5], 4.4, 'Take a match and strike it', () => { this.match = 0; this.hasty = 0; this.sound.strike(); for (let i = 0; i < 10; i++) this.puff(V(x, y + 2.6, z), V(Math.sin(i) * 7, 4 + i, Math.cos(i * 3) * 7), 0.4, 0.24, [1.2, 0.5, 0.12], 0.01); c.say('The match is lit', 'Walk with it to the candle on the window sill. Running or flying will put it out.'); }); else add('candle', [AT.candle.x, 106, AT.candle.z], 7, 'Light the candle', () => { this.match = null; P.match.group.visible = false; P.match.place(); c.done('candle'); this.sound.strike(); this.cheer(); c.say('The candle is lit', 'It can be seen from a long way off.'); }); }
    // Tap.
    if (!this.has('thread')) { if (!this.thread) add('thread', END, 3, 'Take the end of the thread', () => { this.thread = true; c.say('You have the end of the thread', 'Climb the plug chain and tie it to the handle of the tap that drips.'); }, { off: this.match !== null ? 'You are holding a match' : null }); else add('tie', [AT.handle.x + 4, 90, AT.handle.z + 6], 5, 'Tie the thread to the tap', () => { this.thread = false; c.done('thread'); this.sound.scratch(); this.string(); c.say('The thread is tied to the tap', 'The other end is on the cotton reel. Push the reel off the front of the counter.'); }, { hold: 1 }); } else if (!this.has('drip') && this.reelT < 0) add('reel', [AT.reel.x, 90, AT.reel.z - 3], 4.4, 'Push the cotton reel off the edge', () => { this.reelT = 0; this.sound.wood(0.8); }, { hold: 0.8 });
    // Salt and spoon; toaster; biscuits; wool.
    if (this.saltT < 0) add('salt', [AT.salt.x - 5.2, 80.4, AT.salt.z], 3.4, 'Rock the salt cellar', () => { this.saltT = 0; c.say('The salt cellar is about to fall', 'It will land on the handle of the spoon. Be standing in the bowl of the spoon when it does.'); }, { hold: 0.7, off: free ? null : 'Your hands are full' }); else if (this.saltT > 8 && !this.ride) add('right', [3, 75, AT.salt.z], 6, 'Stand the salt cellar up again', () => { this.saltT = -1; this.salt.gone = false; P.salt.group.position.set(AT.salt.x - 4.4, 80.4, AT.salt.z); P.salt.group.rotation.set(0, 0, 0); P.salt.place(); P.tilt(0); this.sound.wood(0.6); }, { hold: 1 });
    if (this.tag === 'slot' && this.pop < 0) l.push({ key: 'toast', pos: feet, reach: 2, label: 'Press the toaster down', off: free ? null : 'Your hands are full', do: () => { this.pop = 0; this.sound.wood(1); c.say('The toaster is on', 'Stand still.'); } });
    if (!this.has('fed') && this.boxT < 0) add('box', [AT.biscuits.x, 150, AT.biscuits.z - 5.5], 7, 'Push the cat biscuits off the fridge', () => { this.boxT = 0; this.sound.wood(0.6); this.sound.spill(); this.mind.dine(() => { c.done('fed'); this.mind.sprawl(() => { if (!this.has('cat')) c.say('The cat has lain down on the letter', 'It is in a good mood and will not hunt you. Climb on by its tail and scratch it behind the ear.'); }); c.say('The cat has eaten', 'It will not hunt you now.'); }); c.say('The cat has heard the biscuits'); }, { hold: 1, off: z > AT.biscuits.z ? 'Get behind it, by the wall' : null });
    add('wool', [this.wool.x / CM, this.wool.y0 / CM, this.wool.z / CM], 4.6, 'Push the ball of wool', () => { const d = V(this.wool.x - feet.x, 0, this.wool.z - feet.z).normalize(); this.woolV.copy(d).multiplyScalar(46); this.sound.wood(0.25); this.woolLost = 0; });
    // Letter.
    for (let n = 1; n <= 4; n++) { if (this.has(`bit${n}`)) continue; const L = LOST[n - 1]!; if (n === 1 && !this.has('wall')) { add('wall', L.at[1] ? [L.at[0], 90, L.at[2] + 4] : L.at, 4, 'Take the page off the wall', () => {}, { off: this.has('bobbin') ? 'It is on Tansy’s wall. Talk to Tansy first' : 'It is on Tansy’s wall, and Tansy wants Bobbin home first' }); continue; } add(`bit${n}`, n === 1 ? [L.at[0], 90, L.at[2] + 4] : L.at, L.reach * CM + 1, 'Pick up a piece of the letter', () => { c.done(`bit${n}`); const b = P.bits[n - 1]!; b.group.visible = false; b.place(); this.sound.scratch(); c.read('A torn piece of a letter', pieceText(n)); }); }
    const got = [1, 2, 3, 4].filter((n) => this.has(`bit${n}`) && !this.has(`laid${n}`)), laid = this.count('laid'), cat = this.mind.mood === 'loaf' && this.mind.on === 'table'; add('letter', [AT.letter.x, 75, AT.letter.z - 9], 9, got.length ? 'Put the pieces back in the letter' : 'Read the letter', () => { if (got.length) { got.forEach((n) => { c.done(`laid${n}`); P.bits[n - 1]!.group.visible = true; P.lay(n); }); this.sound.scratch(); c.say('The pieces fit', this.count('laid') === 4 ? 'The letter is whole, but it has no ending. The pen is beside it.' : 'There are more to find.'); } else c.read('A letter on the table', this.letter()); }, { off: cat ? 'The cat is lying on it' : null });
    if (laid === 4 && this.line < 0) add('pen', [AT.pen.x - 2, 75, AT.pen.z - 3], 8, 'Finish the letter', () => this.write(), { off: cat ? 'The cat is lying on it' : null });
    // The cat.
    const B = this.cat.body, still = this.mind.mood === 'loaf' || this.mind.mood === 'sleep' || this.mind.mood === 'sit'; if (this.mind.tame === 1 && still && this.rolling <= 0) { const e = B.at[5]!, t = B.at[11]!; if (this.onCat || y > e.y - 7) add('ear', V(e.x, y, e.z), 9, 'Scratch the cat behind the ear', () => { this.fling([AT.letter.x + 27, 75.1, AT.letter.z - 26], 97, 1.3); this.sound.cat('trill', 1, 0); this.mind.scratched(() => {}); this.rolling = 7; }, { hold: 2 }); if (y < 80 && this.mind.mood === 'loaf') { const g = () => { const a = B.at, from = V().copy(feet).divideScalar(CM), path = [from, V().copy(a[12]!).add(V(0, 2, 0)), V().copy(a[9]!).add(V(0, 2.4, 0)), V().copy(a[7]!).add(V(0, 4, 0)), V().copy(a[0]!).add(V(0, 6.8, 0)), V().copy(a[1]!).add(V(0, 6.9, 0))]; this.face(a[2]!); this.take(3, (k, o) => { const u = k * 4.999, i = Math.floor(u); o.lerpVectors(path[i]!, path[i + 1]!, u - i).multiplyScalar(CM); }); }; add('tail', t, 5, 'Climb on by the tail', g); add('tail2', V().copy(B.pos), 11, 'Climb on the cat', g); } }
    if (this.mind.tame > 1 && still && this.rolling <= 0 && !this.ride) add('lift', this.onCat ? V(x, y, z) : V().copy(B.pos), this.onCat ? 3 : 14, 'Ask the cat for a ride', () => this.askCat());
    // Smaller things.
    add('dial', [AT.radio.x + 5, 90, AT.radio.z + 9], 3.6, 'Turn the dial of the radio', () => { this.sound.station++; this.sound.fuzz = 0.2 + Math.random() * 0.6; this.sound.tick(1, 0, true); }); add('news', [70, 75, -22], 5, 'Read the newspaper', () => c.read('The Evening Post', NEWS)); add('slip', [AT.board.x - 26, 75, AT.board.z + 17], 3.4, 'Read the slip of paper', () => c.read('A slip of paper by the board', 'Your move.\n\nT.'));
    if (over) add('thanks', [22, 75, 30], 6, 'Read the note', () => c.read('A note, propped against nothing', THANKS)); else if (!this.left().length) add('wait', [AT.board.x + 14, 75, AT.board.z + 24], 9, 'Sit down and wait', () => this.begin(), { off: this.ida ? null : 'Not just yet' });
    return l;
  }
  private letter() { return LETTER.filter(([n]) => n === 0 || this.has(`laid${n}`)).map(([n, t], i, a) => (i && a[i - 1]![0] !== n ? `\n${t}` : t)).join('\n') + (this.line >= 0 ? `\n${LAST[this.line]}\n\nAll my love,\nMum` : ''); }
  private write() { const c = this.c; c.talk.open({ name: 'The letter', title: 'one line short', css: '#e9ddbf', line: 'What I am trying to say is...', options: [...LAST.map((t, i) => ({ label: `“${t}”`, pick: () => { c.talk.close(); c.done(`line${i}`); this.inked = -1; this.writing = 0; } })), { label: 'Not yet', pick: () => c.talk.close() }] }); }
  private cheer() { for (const f of FOLK) if (f.id !== 'bobbin' || this.has('bobbin')) this.folk.cheer(f.id); }
  private askCat() {
    const c = this.c, go = (to: Perch) => () => { c.talk.close(); this.sound.cat('trill', 1, 0); const B = this.cat.body; const from = V().copy(c.feet!).divideScalar(CM); this.take(90, (k, o) => { const s = V(0, 27.4, 1).applyAxisAngle(UP, B.yaw).add(B.pos), u = smoothstep(0, 0.012, k); s.y = B.at[1]!.y + 6.9; o.lerpVectors(from, s, u).multiplyScalar(CM); }, () => {}, { drop: true, what: 'Get off' }); const R = this.ride; this.mind.carry(to, () => { if (this.ride === R) this.ride = null; }); }, at = this.mind.on, o = (to: Perch, label: string) => (at === to ? [] : [{ label, pick: go(to) }]);
    c.talk.open({ name: 'The cat', title: 'was Tom’s', css: '#ffb45e', line: 'It looks at you with one eye, and puts its chin down so that you can get on.', options: [...o('table', 'The table'), ...o('floor', 'The floor, by the basket'), ...o('chair', 'Its chair'), { label: 'Nothing. Good cat', pick: () => { c.talk.close(); this.sound.cat('trill', 1, 0); } }] });
  }

  // ---- The end of it
  private begin() {
    const c = this.c, w = c.walker!; this.was.copy(M(-84, 75.05, 56)); w.pos.copy(this.was); this.face(V(-24, 75, 90)); c.dark(); this.mind.tame = 2; this.mind.settle(); this.mind.be('sit'); this.mind.on = 'chair'; for (const m of this.props.men) m.place();
    this.show = new Homecoming({ c, ida: this.ida!, props: this.props, sound: this.sound, last: LAST[Math.max(0, this.line)]!, door: (k) => this.setDoor(k), clock: (on) => { this.clock = on; }, look: (at) => { this.cat.body.look = at; }, pan: (x, z) => this.near({ x, y: 80, z }, 40).pan });
  }
  private end() { const c = this.c; this.show = null; this.ida?.show(false); this.settled(); this.mind.settle(); this.mind.on = 'chair'; c.put(M(-24, 75.05, 60), V(0.5, 0, -1), true); this.cheer(); c.finish(); }
  camera(pos: V3, quat: THREE.Quaternion, _dt: number): number | null { const S = this.show; if (!S) return null; const a = M(S.at.x, S.at.y, S.at.z), b = M(S.to.x, S.to.y, S.to.z); this.toWorld(a, pos); quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, UP)); return S.fov; }
  prompts(): [string, string][] { if (this.show) return this.show.t > 2 ? [['Space', 'Skip']] : []; return this.ride?.drop ? [['Space', this.ride.what]] : []; }

  // ---- Being told
  private next(): { step: string; at: P3 | null; name: string } {
    const h = (w: string) => this.has(w), S = (step: string, at: P3 | null, name: string) => ({ step, at, name }), y = (this.c.feet?.y ?? 0) / CM;
    if (h('over')) return S('Ida is home. Stay as long as you like. The way out is the saucer on the window sill.', null, ''); if (!h('met')) return S('Talk to the small person on the window sill.', [13, 109, -177.5], 'Pim');
    if (this.match !== null) return S('Walk the match to the candle on the window sill. There is a ruler leaning on the cook books: walk up it. Do not run or fly.', [AT.candle.x, 112, AT.candle.z], 'Candle'); if (this.thread) return S('Climb the plug chain out of the sink and tie the thread to the tap.', [AT.handle.x, 102, AT.handle.z], 'Tap');
    if (!h('candle')) return S('Light the candle in the window. There are matches by the cooker: strike one and walk it over. Running or flying puts it out.', [AT.matches.x, 94, AT.matches.z], 'Matches'); if (!h('thread')) return S('Stop the tap. The end of a thread has fallen in the sink: climb down the plug chain and fetch it. Watch out for the drips.', [END.x, END.y + 3, END.z], 'Thread'); if (!h('drip')) return S('Push the cotton reel off the front of the counter, so the thread turns the tap.', [AT.reel.x, 96, AT.reel.z], 'Cotton reel');
    if (!h('bit3')) return S('Find the torn pieces of the letter. One is on the high shelf. Fly into the steam over the kettle spout and it will lift you.', y > 135 ? [-177, 143, -165.5] : [AT.spout.x, 112, AT.spout.z], y > 135 ? 'Piece of the letter' : 'Steam'); if (!h('bobbin')) return S('Tansy has a piece, but wants Bobbin home first. He is stuck in the honey on the table. Go to him over the crumbs.', [STUCK.x, 79, STUCK.z], 'Bobbin'); if (!h('wall')) return S('Tell Tansy that Bobbin is home. Bin Street is behind the bread bin.', [-178.5, 94, -159], 'Tansy'); if (!h('bit1')) return S('Take the piece of the letter down from Tansy’s wall.', [-178, 102, -178], 'Piece of the letter');
    if (!h('bit2')) return S(this.saltT >= 0 && this.saltT < 6.4 ? 'Get into the bowl of the spoon.' : 'A piece is on top of the lamp. On the table, rock the salt cellar on its tin, then stand in the bowl of the spoon before it falls.', this.saltT >= 0 && this.saltT < 6.4 ? [14.9, 78, AT.spoon.z] : y > 160 ? [0, 174, 20] : [AT.salt.x - 5, 88, AT.salt.z], this.saltT >= 0 && this.saltT < 6.4 ? 'Spoon' : y > 160 ? 'Piece of the letter' : 'Salt cellar');
    if (!h('fed')) return this.boxT >= 0 ? S('The cat is on its way to the biscuits. Let it eat.', null, '') : S('Feed the cat. The biscuits are on top of the fridge. Get into a slot of the toaster and press it down, and it will throw you up there.', y > 146 ? [AT.biscuits.x, 172, AT.biscuits.z] : [AT.toaster.x, 111, AT.toaster.z], y > 146 ? 'Cat biscuits' : 'Toaster'); if (!h('cat')) return S('The cat is lying on the letter. Climb on by its tail, walk towards its head and scratch it behind the ear.', this.mind.mood === 'loaf' ? [this.cat.body.head.x, this.cat.body.head.y + 8, this.cat.body.head.z] : null, 'Cat');
    if (!h('bit4')) return S('The last piece is in the cat’s basket on the floor, by the door. The cat will carry you if you ask, or climb down the red thread.', [AT.basket.x, 16, AT.basket.z], 'Cat basket'); if (this.count('laid') < 4) return S('Put the pieces back in the letter on the table.', [AT.letter.x, 79, AT.letter.z], 'Letter'); if (this.line < 0) return S('Finish the letter with the pen.', [AT.pen.x, 80, AT.pen.z], 'Pen'); return S('Everything is ready. Go to the draughts board on the table, sit down and wait.', [AT.board.x + 14, 80, AT.board.z + 24], 'Draughts board');
  }
  goal() { return this.show || !this.built ? null : { title: this.has('over') ? 'The kitchen is where it should be' : this.has('met') ? 'Get the kitchen ready for its owner' : 'Find out what this place is', step: this.next().step }; }
  sights(feet: V3): Sight[] {
    if (this.show || !this.built) return []; const n = this.next(), l: Sight[] = []; if (n.at) { const p = M(...n.at); if (p.distanceTo(feet) > 5) l.push({ key: 'next', pos: p, label: n.name, job: true, edge: true }); } for (const f of FOLK) { const p = this.folk.at(f.id); if (p.distanceTo(feet) < 13) l.push({ key: f.id, pos: V(p.x, p.y + 2.3, p.z), label: f.name, sub: f.title, css: f.css }); }
    for (const id of Object.keys(LINES) as LineId[]) for (const [i, p] of LANDS[id].entries()) { const q = M(p[0], p[1] + 3, p[2]); if (q.distanceTo(feet) < 26 && Math.abs(q.y - feet.y) < 9 && !((id === 'shelf' || id === 'fridge') && i)) l.push({ key: `s-${id}${i}`, pos: q, label: i ? `Up to ${LINES[id].top}` : `Down to ${LINES[id].foot}`, css: '#e9ddbf' }); } if (this.mind.alarm > 0.35) l.push({ key: 'cat', pos: V().copy(this.cat.body.head).multiplyScalar(CM).setY(this.cat.body.head.y * CM + 7), label: this.mind.hunting ? 'Hunting you' : 'Watching you', sub: 'Stand still or walk', css: '#ff8a5c', edge: true }); return l;
  }

  // ---- Being shot at
  private catKey = {}; private folkKey = FOLK.map(() => ({})); private target(key: object, mid: V3, r: number, blow: Target['blow']): Target { return { key, mid, r, dead: false, soul: true, blow }; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { if (!this.built || this.show) return null; let d = this.pelt.ray(from, dir, max), t: Target | null = d < max ? this.target(this.catKey, V().copy(this.cat.body.pos).multiplyScalar(CM).setY((this.cat.body.pos.y + 14) * CM), 9, () => this.shotCat()) : null; FOLK.forEach((f, i) => { const p = V().copy(this.folk.at(f.id)); p.y += 0.9; const o = p.sub(from), k = o.dot(dir); if (k > 0 && k < Math.min(d, max) && o.addScaledVector(dir, -k).length() < 0.6) { d = k; t = this.target(this.folkKey[i]!, V().copy(this.folk.at(f.id)).setY(this.folk.at(f.id).y + 0.9), 0.7, () => this.shotFolk(f.id)); } }); return t ? { d, head: false, t } : null; },
    near: () => {},
    noise: (at) => { if (!this.built) return; this.folk.duck(at); const w = this.c.walker; if (!w || this.mind.tame) return; const p = V().copy(w.pos); p.y += 1.5; const d = V().copy(this.c.look).normalize().multiplyScalar(1.2); for (let i = 0; i < 110; i++) { p.add(d); if (this.solids.inside(p)) break; } this.dot = { id: 'dot', pos: p.divideScalar(CM), speed: 14, k: 2, safe: false }; this.dotT = 5; },
  };
  private shotCat() { if (this.c.time < this.bored) return; this.bored = this.c.time + 6; this.mind.tame ? this.sound.cat('huff', 1, 0) : this.sound.cat('chirp', 1, 0); this.c.say('Shots do not get through its fur', this.mind.tame ? undefined : 'It thinks you are playing.'); }
  private shotFolk(id: Who) { this.folk.duck(this.folk.at(id)); if (this.c.time < this.bored) return; this.bored = this.c.time + 4; this.c.shout(FOLK.find((f) => f.id === id)!.name, ({ pim: 'Halt! Stop that! I am the guard!', marjoram: 'We are three centimetres tall. Is that not enough?', bicarb: 'My coat! That was a good button.', tansy: 'Not indoors!', bobbin: 'I have had a very long week.' } as const)[id]); }
  override dispose() { this.show = null; super.dispose(); }
}
const NEWS = 'FOG EXPECTED LATE. MOST THINGS FOUND BY MORNING\n\nThe crossword is nearly done. Most of it is in blue, in a small upright hand. Four of the answers are in pencil, in a big untidy one, and three of those are wrong.\n\nNobody has rubbed them out.\n\nThe only one left blank is 9 down: Go back (6).';
