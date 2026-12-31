import * as THREE from 'three';
import { LAMPS } from '../../../render/lit';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import { RealmBase, type StrangeCtx } from '../kit';
import { Bedroom } from './bedroom';
import { FieldStage } from './field';
import { Gaze } from './gaze';
import { Party } from './party';
import { School } from './school';
import { Shoulder } from './shoulder';
import { Sound } from './sound';
import { Coat, V, makeKit, type Dream, type Kit, type Lamp, type Stage, type StageId, type V3 } from './stage';
import { Station } from './station';

const MAKE: Record<StageId, new (k: Kit) => Stage> = { shoulder: Shoulder, school: School, field: FieldStage, station: Station, party: Party, bedroom: Bedroom };
const NEXT: Partial<Record<StageId, StageId>> = { shoulder: 'school', school: 'field', field: 'station', station: 'party', party: 'bedroom' };
/** What the voice says when it gets to you. It has been trying to say it for a long time. */
const SAID = ['Is that you?', 'Are you awake?', 'I did come back.', 'I said I would.', 'You were asleep. You looked so', 'I have only been in the hall.'];

/** The shoulder and the dream: one realm, one scene of it at a time. What is not being looked at may change. */
export class Asleep extends RealmBase implements Dream {
  readonly gaze = new Gaze(); readonly sound: Sound; readonly coat: Coat; readonly kit: Kit; t = 0;
  private stages = new Map<StageId, Stage>(); private at: Stage; private work: { s: Stage; g: Generator<void> } | null = null; private next: { to: StageId; at?: string } | null = null;
  private stride = 0; private was = V(); private caught = 0; private hinted = false; private noted = false; private waking = false; private local = V(); private first = true;
  override gravity = 9.2; readonly step = null;
  constructor(readonly c: StrangeCtx) {
    super(c.world, 'The Sleeper'); this.kit = makeKit(c.world, (x) => this.keep(x)); this.sound = new Sound(() => c.audio.desk); this.coat = new Coat(this.kit, this.group, this.fx); this.at = this.stage('shoulder'); this.work = { s: this.at, g: this.at.build() };
  }
  private stage(id: StageId) { let s = this.stages.get(id); if (!s) { s = new MAKE[id](this.kit); this.stages.set(id, s); this.group.add(s.group); this.fx.add(s.fx); } return s; }
  override get ready() { return this.at.built && !this.next; }
  get door() { const s = this.at.id === 'shoulder' ? this.at.start() : this.at.start(); return { pos: s.pos, face: s.face, reach: this.at.id === 'shoulder' ? 3.2 : 0 }; }
  get sub() { return this.at.sub; }
  get here() { return this.at; }
  go(to: StageId, at?: string) { this.next = { to, at }; if (!this.stage(to).built) this.c.dark(); this.arrive(); }
  private arrive() {
    const n = this.next!, s = this.stage(n.to); if (!s.built) { if (this.work?.s !== s) this.work = { s, g: s.build() }; return; }
    const old = this.at; if (old !== s) { old.leave(this); old.group.visible = old.fx.visible = false; } this.next = null; this.at = s; this.sound.clear(); s.group.visible = s.fx.visible = true; this.coat.place(s.coatAt, s.start(n.at).pos); this.coat.pace = s.pace;
    const p = s.start(n.at); this.wear(); s.enter(this, n.at); this.c.put(p.pos.clone(), p.face.clone()); this.was.copy(p.pos);
  }
  private wear() { const s = this.at; this.glow.setRGB(...s.glow); this.eye = s.eye; this.sun = s.sun; }
  /** Builds whatever is wanted now, and then what will be wanted next. */
  private build(ms: number) {
    const t = performance.now(); if (!this.coat.ready) while (!this.coat.make() && performance.now() - t < ms * 0.5);
    if (!this.work) { const n = this.at.built && !this.next ? NEXT[this.at.id] : undefined; if (!n || this.stage(n).built) return; const s = this.stage(n); this.work = { s, g: s.build() }; }
    while (performance.now() - t < ms) if (this.work.g.next().done) { this.work.s.built = true; this.work = null; break; }
  }
  override update(dt: number, c: StrangeCtx) {
    this.build(this.at.built && !this.next ? 1.6 : 9); if (this.next) { this.arrive(); if (this.next) return; } if (!this.at.built || !c.feet) return;
    if (this.first) { this.first = false; this.at.group.visible = this.at.fx.visible = true; this.wear(); this.at.enter(this); const p = this.at.start(); c.put(p.pos.clone(), p.face.clone()); }
    this.t += dt; this.kit.time.value = this.t % 3600; this.toLocal(c.cam, this.local); this.kit.eye.value.copy(this.local); const cam = c.world.camera, g = this.gaze, s = this.at; g.set(this.local, cam.quaternion, cam.fov, cam.aspect); g.hides = (a, b) => this.at.hides(a, b);
    const f = c.feet, moved = Math.hypot(f.x - this.was.x, f.z - this.was.z); this.was.copy(f);
    if (c.walker?.grounded && moved < 1) { this.stride += moved; if (this.stride > (moved / Math.max(dt, 1e-3) > 7 ? 2.4 : 1.5)) { this.stride = 0; this.sound.step(s.tread, 0.03, 0); } }
    s.update(dt, this); this.wear(); if (this.at !== s) return;
    this.caught = Math.max(0, this.caught - dt); if (this.coat.update(dt, this, s, f, c.free) && !this.caught) this.reached();
    if (this.at !== s) return; if (this.coat.on) { const d = this.coat.pos.distanceTo(f); this.sound.air('dread', this.coat.seen ? 0.02 : 0.05 * Math.max(0, 1 - d / 16), 130); if (!this.coat.seen && d < 9 && Math.floor(this.t * 1.1) !== Math.floor((this.t - dt) * 1.1)) this.sound.heart(0.14 * (1 - d / 9)); if (!this.noted && this.coat.seen && s.id === 'school') { this.noted = true; c.say('Somebody is behind you', 'It only moves while you are not looking at it. Do not let it reach you.'); } }
    this.sound.sing(); this.light();
    if (s.low && !this.hinted && c.walker && !c.walker.grounded && c.input.held('Space') && c.walker.vel.y < -0.4) { this.hinted = true; c.say('Your jetpack does not work in the dream', 'You can still walk, run and jump.'); }
    // Not until the key has been seen to: B means something else in the ship.
    if (this.waking) c.leave(); else if (s.id !== 'shoulder' && c.free && c.input.pressed('KeyB')) this.waking = true;
  }
  private reached() {
    const s = this.at, c = this.c, i = Math.floor(Math.random() * SAID.length); this.caught = 2; this.sound.puff(0.2, 300, 1.4); this.sound.note(45, 0.12, 3); c.shake(0.3);
    const p = s.start('again'); this.coat.place(s.coatAt, p.pos); c.put(p.pos.clone(), p.face.clone(), true); s.enter(this, 'again'); this.was.copy(p.pos); c.shout('A voice', SAID[i]!); c.say('It reached you, and the room began again', 'It moves only while you are not looking at it. It keeps still in a mirror too.');
  }
  private light() {
    const L = this.world.self, view = this.world.camera.matrixWorldInverse, eye = this.gaze.eye, all = this.at.lamps, list: Lamp[] = [...all]; if (this.coat.on) list.push(this.coat.lamp());
    if (list.length > LAMPS) list.sort((a, b) => a.p.distanceTo(eye) - a.r - (b.p.distanceTo(eye) - b.r)); const n = Math.min(LAMPS, list.length), a = V();
    for (let i = 0; i < n; i++) { const l = list[i]!; a.copy(l.p).sub(eye).transformDirection(view).multiplyScalar(l.p.distanceTo(eye)); L.uLamp.value[i]!.set(a.x, a.y, a.z, l.r); L.uLampC.value[i]!.set(l.c[0], l.c[1], l.c[2]); } L.uLampN.value = n;
  }
  pan(p: V3) { const g = this.gaze, d = V().copy(p).sub(g.eye), l = d.length() || 1; return d.dot(g.right) / l; }
  override floor(p: V3) { return this.at.floor(p); }
  /** Low enough that nobody can fly: a dream has its own ideas about that. */
  override ceiling(p: V3) { return this.at.low ? this.at.floor(p) + 4.5 : Infinity; }
  override collide(p: V3, r: number) { this.at.collide(p, r); }
  override blocked(p: V3) { return this.at.blocked(p); }
  fell() { const s = this.at, p = s.start('again'); this.coat.place(s.coatAt, p.pos); this.c.put(p.pos.clone(), p.face.clone(), true); return true; }
  acts(feet: V3): Act[] { return this.at.built ? this.at.acts(this, feet) : []; }
  sights(): Sight[] { return this.at.built ? this.at.sights(this) : []; }
  prompts(): [string, string][] { return this.at.id === 'shoulder' ? [] : [['B', 'Wake up, back in your ship']]; }
  goal() { return this.at.built ? this.at.goal(this) : null; }
  private paper = 0;
  /** Shots go off as they always do; what comes out is paper. */
  private list(): Target[] { const o = this.at.targets(this); if (this.coat.on) o.push({ key: this.coat, mid: this.coat.mid(), r: 0.9, dead: false, soul: true, blow: () => this.shot() }); return o; }
  shot() { this.sound.puff(0.12, 1800, 0.3); if (this.t - this.paper > 12) { this.paper = this.t; this.c.say('Your shots come out as paper', 'Nobody in the dream can be hurt.'); } }
  override dispose() { for (const s of this.stages.values()) { if (s === this.at) s.leave(this); s.dispose(); } this.coat.dispose(); this.sound.dispose(); super.dispose(); }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: { d: number; head: boolean; t: Target } | null = null; for (const t of this.list()) { const o = V().copy(t.mid).sub(from), k = o.dot(dir), e = o.lengthSq() - k * k; if (k <= 0 || k > (best?.d ?? max) || e > t.r * t.r) continue; best = { d: Math.max(0.1, k - t.r * 0.4), head: false, t }; } return best; },
    near: (at, r, out) => { for (const t of this.list()) if (t.mid.distanceTo(at) < r + t.r) out.push(t); },
  };
}
export type { THREE };
