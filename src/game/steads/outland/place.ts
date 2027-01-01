import * as THREE from 'three';
import { clamp, damp, hex, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { Lamp, Spark } from '../../../render/colonykit';
import type { PlanetBody } from '../../../render/planet';
import { Murk, Soft, softMaterial, softUniforms, type SoftUniforms } from '../../../render/steads/outland-soft';
import { Kit, type Glints } from '../../../render/stationkit';
import { Peril, dayOf, feastIn, strained, type Step, type Task } from '../../../universe/outland';
import { properName } from '../../../universe/names';
import type { Act, Ctx, Sight } from '../../field';
import { Spans } from '../../spans';
import { Folk, type Day, type Haunt, type Villager } from '../folk';
import { SteadPlace, V, type Stead } from '../kit';
import { worldKey } from '../regard';
import { converse } from './talk';
import { Voice } from './voice';

/** Something to see to: where, what to do about it, and how long that takes. */
export interface Hot { x: number; z: number; /** Over the datum; the ground if not said. */ y?: number; label: string; name?: string; hold?: number; reach?: number; off?(): string | null }
export type Role = 'head' | 'keeper' | 'cook' | 'trader' | 'player' | 'elder' | 'maker' | 'hand' | 'child' | 'watch';
export interface Part { role: Role; /** What they do all day, as they would put it. */ trade: string; work: Haunt; eve?: Haunt; home?: Haunt; up?: number; bed?: number; child?: boolean }
/** Somewhere the weather does not get at people: a round of ground, or a turned box, between two heights. */
export interface Lee { x: number; z: number; r?: number; hx?: number; hz?: number; turn?: number; y0?: number; y1?: number }

/** One way of living somewhere bad: how it is built, what is wrong with the place, what people do about that, and what they have to say. */
export interface Form {
  /** In a few words, as somebody passing through would say it. */ what: string;
  peril: { name: string; /** Seconds of warning, of it, and between. */ warn: number; on: number; every: number; horn: string; comes: string; over: string; tint: Rgb; top: number; dens: number; wind: number; /** What to do in the meantime. */ hide: string; helped: string; aid: string };
  /** What hurts here even on a good day, 0 to 1, where the player stands in the open, and what to say about it. */
  bare?: { now(P: Outland): number; say: string; ease: string };
  /** What people put on against it, hanging by the gate for whoever needs one. */ ward: { label: string; on: string; off: string };
  tasks: readonly Task[];
  /** Where each step of each task is done: by task, then step. */ spots(P: Outland, task: string, step: number): Hot[];
  /** Effects of getting on with it. */ did?(P: Outland, task: string, step: number, i: number): void; began?(P: Outland, task: string, step: number): void;
  chore: { label: string; say: string; sub: string; sound: 'metal' | 'wood' | 'stone' | 'soft' | 'water' };
  /** Where a roof is no help, because it is underneath that is bad. */ low?(P: Outland): boolean;
  lore: readonly string[]; greet: readonly string[]; night: readonly string[]; kids: readonly string[]; fear: readonly string[];
  build(P: Outland): void; tick?(P: Outland, dt: number): void; twinkle?(P: Outland, g: Glints, k: number): void; acts?(P: Outland): Act[];
}
interface Memo { /** Times come by. */ v: number; /** Local day last seen. */ d: number; /** Storms seen out together. */ s: number }
export const colour = (css: string): Rgb => hex(css) as Rgb;
export const shade = (c: Rgb, k: number): Rgb => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Outland extends SteadPlace {
  readonly k = new Kit(); readonly soft = new Soft(); readonly folk: Folk; readonly peril: Peril; readonly voice: Voice; readonly murk: Murk; readonly uSoft: SoftUniforms; softMat: THREE.Material; private air = new THREE.Group();
  /** Ways to walk, places out of the weather, things by the way. */ readonly nodes: { x: number; z: number }[] = []; readonly links: number[][] = []; readonly lees: Lee[] = []; readonly parts: Part[] = []; readonly homes: Haunt[] = []; readonly refuge: Haunt[] = [];
  readonly chores: Hot[] = []; readonly aids: Hot[] = []; beds: Hot[] = []; rack: Hot | null = null; /** Where people sit of an evening. */ hearth = { x: 0, z: 0 }; /** Where somebody coming in is met. */ gate = { x: 0, z: 60 };
  readonly cols: Rgb[]; readonly cast = new Map<Villager, Part>(); readonly memo: Memo; readonly first: boolean;
  /** Height people walk at, where it is not the ground. */ level: (x: number, z: number) => number = (x, z) => this.ground(x, z);
  strain = 0; warded = 0; private told = 0; private aided = new Set<number>(); private chored = new Set<string>(); ate = -1; private met = false; private sang = 0; private wasIn = false; private ached = 0; private nears: Villager | null = null; private moving = false; private rng2: Rng;
  /** What the player is in the middle of. */ now: { task: Task; step: number; left: Hot[]; t: number; n: number } | null = null;
  /** For a form to keep its own things in, and the places its work is done at. */ readonly own: Record<string, number> = {}; readonly anchors: Record<string, Hot[]> = {};
  readonly moves: ((dt: number) => void)[] = []; /** Who has been met this visit, and who has been stood with. */ readonly met2 = new Set<Villager>(); readonly hushed = new Set<Villager>(); private turns = new Map<Villager, Record<string, number>>();
  /** How many times somebody has been asked something, so that they say the next thing. */ turn(v: Villager, what: string) { let t = this.turns.get(v); if (!t) this.turns.set(v, (t = {})); return (t[what] = (t[what] ?? -1) + 1); }
  constructor(stead: Stead, body: PlanetBody, c: Ctx, readonly form: Form) {
    super(stead, body, c); this.most = 20; this.rng2 = new Rng(hash32(stead.seed, 0x0f1)); this.cols = this.culture.colours.map(colour); const F = form.peril;
    this.peril = new Peril(stead.seed, F.warn, F.on, F.every); this.voice = new Voice(c.audio, this.culture.seed, this.culture.music);
    this.uSoft = softUniforms(c.world.tex.detail, this.u.uTime!, this.u.uDim!, new THREE.Vector4(...this.cover.rgb, this.cover.k)); this.softMat = softMaterial(body.lit, this.uSoft); this.bin.push(this.softMat);
    c.world.fx.add(this.air); this.murk = new Murk(c.world, F.tint, stead.radius + 34, this.air); this.bin.push(this.murk, this.voice);
    const all = c.bag<Record<string, Memo>>('outland', () => ({})), key = `${worldKey(c, body)}/${stead.id}`, m = all[key]; this.memo = m && typeof m === 'object' && Number.isFinite(m.v) && Number.isFinite(m.s) ? m : (all[key] = { v: 0, d: -1, s: 0 }); this.first = this.memo.v === 0;
    this.folk = new Folk({ add: (s) => this.add(s), ground: (x, z) => this.level(x, z), get hour() { return me.hour; } }, stead.seed, { at: this.nodes, to: this.links }); const me = this;
    form.build(this);
    this.later(() => this.people2());
    const lamps = () => this.lamps; let bake: Generator<void, void> | null = null; const some = () => { bake ??= this.soft.bake(lamps()); if (!bake.next().done) this.soon(some); }; this.later(some);
    this.later(() => { if (!this.soft.nv) return; const g = this.soft.build(); this.mesh(g, this.group, this.softMat); });
    this.finish(this.k, 0.008);
  }
  // ---- For whoever builds
  /** One slice of building. */ do(fn: () => void) { this.later(fn); }
  get g() { return this.ground; } get lampsOut(): Lamp[] { return this.lamps; } get glowworms(): Spark[] { return this.sparks; } get time2() { return this.t; } get flames() { return this.fires; }
  node(x: number, z: number, ...to: number[]) { const n = this.nodes.push({ x, z }) - 1; this.links.push([]); for (const q of to) this.link(n, q); return n; }
  link(a: number, b: number) { this.links[a]!.push(b); this.links[b]!.push(a); }
  bare(list: { x: number; z: number; r: number }[]) { this.clear(list); }
  put(g: THREE.BufferGeometry, mat: THREE.Material = this.softMat, shadow = true) { return this.mesh(g, this.group, mat, shadow); }
  /** Something apart from the rest, so that it can move or be hidden: soft things, or things of the kit, round their own middle. */
  apart(fn: (s: Soft) => void, shadow = true): THREE.Mesh { const s = new Soft(); fn(s); for (const _ of s.bake(this.lamps)) void _; return this.put(s.build(), this.softMat, shadow); }
  rig(x: number, y: number, z: number, fn: (k: Kit) => void): THREE.Group { const g = new THREE.Group(), k = new Kit(); g.position.set(x, y, z); fn(k); this.group.add(g); this.mesh(k, g); return g; }
  own2(x: { dispose(): void }) { this.bin.push(x); }
  /** Whatever is too crooked for boxes: a cliff, a dome. Filled in a bit at a time; several may share, if the first is big enough for all. */
  solidify(f: (S: Spans) => Generator<void, void>, lo: readonly [number, number, number], hi: readonly [number, number, number], cell: number) { this.later(() => { const S = (this.bulk2 ??= new Spans([lo[0] - 1, lo[1] - 1, lo[2] - 1], [hi[0] + 1, hi[1] + 1, hi[2] + 1], cell)), q = f(S); const some = () => { if (!q.next().done) this.soon(some); else this.bulk = S; }; some(); }); }
  private bulk2: Spans | null = null;
  readonly tmp = V(); /** One more lamp lit, out where it can be seen. */ lit2() { this.own.cairns = (this.own.cairns ?? 0) + 1; }
  lie(k: number) { this.uSoft.uLie.value.w = k; }
  hot(key: string, h: Hot, fn: () => void, o: { off?: string | null } = {}): Act { return this.act(key, h.x, h.y ?? this.g(h.x, h.z), h.z, h.reach ?? 2.2, h.label, fn, { hold: h.hold, off: o.off ?? h.off?.() ?? null }); }
  /** How well something at a spot can be heard from where the player is. */
  near(x: number, z: number, far = 60) { return clamp(1.15 - Math.hypot(this.me.x - x, this.me.z - z) / far, 0, 1); }

  // ---- People
  private people2() {
    const r = this.rng2, F = this.folk; this.parts.forEach((p, i) => {
      const home = p.home ?? this.homes[i % Math.max(1, this.homes.length)] ?? { x: p.work.x, z: p.work.z, in: true }, up = p.up ?? r.range(5.4, 7.4), bed = p.bed ?? (p.child ? r.range(19.4, 20.4) : r.range(21.4, 23.6)), eve = p.eve ?? p.work;
      const v = F.join({ home, work: p.work, eve, up, bed }, p.trade, this.stead.people, p.child ? { child: true } : {}); this.cast.set(v, p); if (!v.people) { v.soul.cloth = shade(r.pick(this.cols), r.range(0.55, 0.85)); v.soul.trim = shade(r.pick(this.cols), 0.8); }
      v.soul.onHurt = () => { if (v.soul.hp <= 0) this.regard.add(-30); else { this.regard.add(-4); this.c.shout(v.name, r.pick([`${this.culture.oath} What was that for?`, 'Put that away!', 'We have children here!'])); } };
    });
  }
  who(role: Role): Villager | null { for (const [v, p] of this.cast) if (p.role === role && v.soul.hp > 0) return v; return null; }
  roleOf(v: Villager): Role { return this.cast.get(v)?.role ?? 'hand'; }
  get day() { return dayOf(this.c.time, this.body.def.day); } get feastIn() { const f = this.culture.feast; return feastIn(this.day, f.every, f.on); } get feast() { return this.feastIn === 0; } get dark() { const h = this.hour; return h < 5.8 || h > 18.3; }
  /** Somebody is put somewhere for a story, and sent back to their own day afterwards. */
  private sent = new Map<Villager, Day>();
  send(v: Villager | null, h: Haunt | null, jump = false) { if (!v) return; if (h) { if (!this.sent.has(v)) this.sent.set(v, this.days.get(v) ?? v.day); v.day = { home: h, work: h, eve: h, up: 0, bed: 24 }; } else { const d = this.sent.get(v); if (!d) return; v.day = d; this.sent.delete(v); } v.at = null; v.wait = 0; v.way = []; v.soul.goal = null; if (jump) { const q = h ?? v.day.work; v.soul.pos.set(q.x, q.y ?? this.level(q.x, q.z), q.z); } }
  call(role: Role, line: string) { const v = this.who(role); this.c.shout(v?.name ?? this.stead.name, line); }
  /** Everybody under a roof, or back to what they were at. */
  private days = new Map<Villager, Day>();
  private scatter(on: boolean) {
    if (on === this.moving || !this.refuge.length) return; this.moving = on; this.folk.all.forEach((v, i) => {
      if (on) { const h = this.refuge[i % this.refuge.length]!; if (this.cast.get(v)?.role === 'watch' || this.sent.has(v)) return; this.days.set(v, v.day); v.day = { home: h, work: h, eve: h, up: 0, bed: 24 }; if (v.soul.gone) return; v.soul.pace = (v.soul.pace ?? 1.4) * 2.1; v.at = null; v.wait = 0; v.way = []; v.soul.goal = null; }
      else { const d = this.days.get(v); if (!d) return; v.day = d; if ((v.soul.pace ?? 1.4) > 2.3) v.soul.pace = (v.soul.pace ?? 1.4) / 2.1; v.wait = (i % 7) * 1.3; } }); if (!on) this.days.clear();
  }

  /** Out of somewhere nobody gets out of by themselves, and put down somewhere better. Costs a good deal of hull. */
  pullOut(x: number, z: number, y: number, why: string, who: string) { const w = this.c.walker; if (!w || this.pulled > this.t - 2) return; this.pulled = this.t; this.c.hurt(22); this.seat.global(x, y, z, w.pos); w.vel.set(0, 0, 0); this.c.audio.hit(false); this.c.shake(0.6); this.c.say(why, '', true); this.call('hand', who); } private pulled = -9;

  // ---- What the place does to people
  /** Out of the weather: in one of the places for it, or under any roof. */
  sheltered(): boolean { const { x, y, z } = this.me; for (const l of this.lees) { if (y < (l.y0 ?? -1e3) || y > (l.y1 ?? 1e3)) continue; const dx = x - l.x, dz = z - l.z; if (l.r ? dx * dx + dz * dz < l.r * l.r : (() => { const c = Math.cos(l.turn ?? 0), s = Math.sin(l.turn ?? 0); return Math.abs(c * dx - s * dz) < l.hx! && Math.abs(s * dx + c * dz) < l.hz!; })()) return true; } return !this.form.low?.(this) && Number.isFinite(this.S.ceiling(x, y, z)); }
  private suffer(dt: number) {
    const c = this.c, F = this.form, P = F.peril; if (!c.feet || c.riding || this.far > this.stead.radius + 20 || c.room) { this.strain = Math.max(0, this.strain - dt / 4); return; }
    const lee = this.sheltered(), storm = this.peril.state === 'on' && !lee ? 1 : 0, usual = F.bare && !lee ? F.bare.now(this) : 0; if (this.warded > 0) this.warded -= dt; if (this.warded < 0) { this.warded = 0; c.say(F.ward.off, ''); }
    const bad = (storm + usual) * (this.warded > 0 ? 0.3 : 1) - (this.warded > 0 ? 0.25 : 0); this.strain = strained(this.strain, bad, dt);
    if (this.strain > 0.45 && this.told < 1 && bad > 0) { this.told = 1; c.say(storm ? P.comes : F.bare!.say, storm ? P.hide : F.bare!.ease, true); c.audio.hit(true); } if (this.strain < 0.1) this.told = 0;
    if (this.strain >= 1 && bad > 0 && (this.ached -= dt) < 0) { this.ached = 1; c.hurt(5); if (this.told < 2) { this.told = 2; c.say('This is hurting you', storm ? P.hide : F.bare!.ease, true); } }
  }
  private weather(dt: number) {
    const Q = this.peril, F = this.form.peril, c = this.c, near = this.far < this.stead.radius + 40; if (!near && Q.state === 'calm') return; const was = Q.step(dt);
    if (was === 'warn') { this.aided.clear(); this.voice.horn(this.near(0, 0, 170)); c.announce(F.name, F.horn, 5); this.call('keeper', F.aid); this.scatter(true); }
    if (was === 'on') { c.audio.rumble(0.7, 0.8, 'roar'); c.say(F.comes, this.sheltered() ? 'You are out of it here' : F.hide, !this.sheltered()); c.shake(0.25); }
    if (was === 'calm') { this.voice.bell(1); this.scatter(false); const n = this.aided.size; if (near) { this.memo.s++; c.keep(); } c.say(F.over, n ? F.helped : ''); if (n) { this.regard.add(1.5 * n); c.pack.add('patch', 1); } }
    const k = Q.k, M = this.murk, U = this.uSoft; M.top = this.base.top + F.top * k; this.thin += ((this.sheltered() && !this.form.low?.(this) ? 0.3 : 1) - this.thin) * damp(3, dt); M.dens = Math.max(this.base.dens, F.dens * k) * this.thin; M.wind = 1 + F.wind * k; U.uGust.value += ((0.45 + 0.25 * Math.sin(this.t * 0.31) + 1.5 * k) - U.uGust.value) * damp(1.5, dt); this.voice.air(clamp((0.1 + 0.9 * k) * this.near(0, 0, 220), 0, 1) * (this.sheltered() ? 0.45 : 1), 0.2 + 0.5 * k + 0.1 * Math.sin(this.t * 0.7));
  }
  private thin = 1;
  /** Murk there always is. */ base = { top: 2, dens: 0 };
  ward() { this.warded = 240; this.strain = Math.min(this.strain, 0.3); this.c.audio.close(0.5); this.c.say(this.form.ward.on, 'It lasts about four minutes'); }

  /** Whether something has been done here for good. */ has2(w: string) { return this.has(w); } done2(w: string) { this.done(w); }
  /** Somebody behind a door, pleased. */ thank() { const r = this.rng2; this.c.audio.rap('wood', 1, 0.5); this.c.shout(properName(r), r.pick(['I was not thirsty. Give it here.', 'Oh, you should not have. In out of that.', 'For me? Is it somebody’s birthday?', 'Leave it on the step. No, do not go. Hand it here.'])); this.regard.add(0.5); }

  // ---- Work
  take(t: Task) { this.now = { task: t, step: -1, left: [], t: 0, n: 0 }; this.c.audio.confirm(); this.advance(0); }
  step(): Step | null { const n = this.now; return n ? n.task.steps[n.step] ?? null : null; }
  advance(to?: number) {
    const n = this.now; if (!n) return; n.step = to ?? n.step + 1; n.t = 0; n.n = 0; const s = n.task.steps[n.step]; this.peril.hold(60);
    if (!s) { n.left = []; const v = this.who(n.task.role as Role); this.c.say('Work finished', `Talk to ${v?.name ?? 'them'}`); this.c.audio.confirm(); return; }
    n.left = s.with ? [] : [...this.form.spots(this, n.task.id, n.step)]; this.form.began?.(this, n.task.id, n.step); if (s.say) this.call(n.task.role as Role, s.say); this.c.say(n.task.title, s.text);
  }
  private did(h: Hot, i: number) {
    const n = this.now, s = this.step(); if (!n || !s) return; n.left.splice(n.left.indexOf(h), 1); n.n++; this.form.did?.(this, n.task.id, n.step, i); this.c.audio.close(0.6); const all = s.need ?? n.n + n.left.length; if (n.n >= all || !n.left.length) this.advance(); else this.c.say(`${n.n} of ${all}`, s.text);
  }
  finishTask() {
    const n = this.now; if (!n) return; const t = n.task, c = this.c; this.now = null; const again = this.has(`t-${t.id}`); this.done(`t-${t.id}`); const pay = Math.round(t.pay * (again ? 0.5 : 1) * (1 + 0.15 * (this.stead.tier - 1))); c.deals.earn(pay); this.regard.add(again ? 3 : 12); if (t.gift && !again) c.pack.add(t.gift[0], t.gift[1]); this.doneDay.set(t.id, this.day); c.audio.discover(); c.announce(t.title, `Done. ${pay} credits`, 4); c.keep();
  }
  readonly doneDay = new Map<string, number>();
  private working(dt: number) { const n = this.now, s = this.step(); if (!n || !s?.secs) return; if (this.c.talk.isOpen) return; n.t += dt; if (s.secs - n.t < 10 && Math.floor(n.t) !== Math.floor(n.t - dt)) this.c.audio.lockTick(0.4); if (n.t > s.secs) { this.c.say(s.late!, 'Have another go', true); this.c.audio.deny(); this.advance(s.back ?? n.step); } }

  // ---- Every frame
  tick(dt: number) {
    if (!this.ready) return; if (this.far > 700) { this.voice.air(0, 0); return; } this.folk.update(dt);
    this.air.position.copy(this.seat.origin).applyQuaternion(this.body.quat).add(this.body.pos).sub(this.c.world.camPos); this.air.quaternion.copy(this.body.quat).multiply(this.seat.quat); this.air.visible = !this.c.room; this.at2.copy(this.air.position).add(this.c.world.camPos);
    this.weather(dt); this.suffer(dt); this.working(dt); this.form.tick?.(this, dt); for (const m of this.moves) m(dt); this.murk.update(this.c.time, this.at2, this.air.quaternion);
    const inside = this.far < 75 && !!this.c.feet; if (inside && !this.met) this.greet(); if (this.far > 150) this.met = false; if (inside !== this.wasIn) { this.wasIn = inside; }
    const h = this.hour; if ((h > 17.5 || h < 0.5 || (this.feast && h > 12)) && this.peril.state === 'calm' && (this.sang -= dt) < 0 && this.ready && this.culture.feast.kind !== 'silence') this.sang = this.voice.tune(0.8 * this.near(this.hearth.x, this.hearth.z, 48), this.feast) + (this.feast ? 0.3 : 3);
    this.nears = this.c.feet && !this.c.talk.isOpen ? this.folk.nearest(this.me.x, this.me.z, 2.6) : null; if (this.nears && Math.abs(this.nears.soul.pos.y - this.me.y) > 1.6) this.nears = null;
    if (this.c.talk.isOpen && this.talking && Math.hypot(this.talking.x - this.me.x, this.talking.z - this.me.z) > 5) { this.c.talk.close(); this.talking = null; }
  }
  private at2 = V();
  private greet() {
    this.met = true; const m = this.memo, c = this.c, d = this.day, v = this.who('watch') ?? this.who('head') ?? this.folk.all[0]; c.found(this.site, this.form.what); if (m.d !== d) { m.v++; m.d = d; c.keep(); } if (!v) return;
    const C = this.culture, old = this.form.tasks.find((t) => this.has(`t-${t.id}`)), n = this.regard.n; let l = this.first ? this.rng2.pick(this.form.greet) : n >= 50 ? `${C.hello} There is a bowl out for you already.` : old ? `${C.hello} ${old.recall}` : n >= 8 ? `${C.hello} Back again. Good.` : `${C.hello} We have seen you before.`; if (this.feast) l = C.feast.kind === 'silence' ? '…' : `${C.hello} You have come on the right day. It is ${C.feast.name}.`; c.shout(v.name, l);
  }
  protected override twinkle(g: Glints, k: number) {
    this.form.twinkle?.(this, g, k); if (!this.feast || !this.dark || this.far > 250) return; const f = this.culture.feast.kind, n = 26;
    // Whatever they let go of on the night, going up.
    if (f === 'lanterns' || f === 'boats' || f === 'masks') for (let i = 0; i < n; i++) { const q = this.t * 0.05 + i / n, u = q % 1, a = i * 2.4 + Math.floor(q) * 1.7, r = 3 + (i % 7) * 2.6 + u * 9; g.add(this.hearth.x + Math.cos(a) * r, this.g(this.hearth.x, this.hearth.z) + 2 + u * 34, this.hearth.z + Math.sin(a) * r, 1.1, 2.6 * k * (1 - u), 1.1 * k * (1 - u), 0.3 * k * (1 - u), 0); }
  }
  // ---- E and names
  acts(_f: THREE.Vector3): Act[] {
    if (this.far > 150 || !this.ready) return []; const out: Act[] = [], me = this.me, c = this.c, near = (h: { x: number; z: number }, r = 4) => Math.abs(h.x - me.x) < r && Math.abs(h.z - me.z) < r; if (c.talk.isOpen) return out;
    // Work in hand comes before whoever happens to be standing on it.
    const v = this.nears; if (v && !this.now?.left.some((h) => Math.hypot(h.x - me.x, h.z - me.z) < 1.2)) out.push(this.act(`who${this.folk.all.indexOf(v)}`, v.soul.pos.x, v.soul.pos.y, v.soul.pos.z, 2.6, `Talk to ${v.name}`, () => { this.talking = v.soul.pos; converse(this, v); }));
    const n = this.now; if (n) n.left.forEach((h, i) => { if (near(h, 5)) out.push(this.hot(`job${i}`, h, () => this.did(h, i))); });
    if (this.peril.state === 'warn') this.aids.forEach((h, i) => { if (!this.aided.has(i) && near(h)) out.push(this.hot(`aid${i}`, h, () => { this.aided.add(i); c.audio.rap('metal', 1, 0.8); c.say(`${this.aided.size} of ${this.aids.length}`, this.aided.size === this.aids.length ? 'That is all of them. Now get under a roof' : h.label); })); });
    else if (!n) this.chores.forEach((h, i) => { const key = `${this.day}/${i}`; if (!this.chored.has(key) && near(h)) out.push(this.hot(`chore${i}`, { ...h, hold: h.hold ?? 1.6 }, () => { this.chored.add(key); const C = this.form.chore; if (C.sound === 'water') c.audio.splash(0.4); else c.audio.rap(C.sound, 1, 0.7); c.say(C.say, C.sub); this.regard.add(1); })); });
    if (this.rack && near(this.rack)) out.push(this.hot('rack', this.rack, () => this.ward(), { off: this.warded > 200 ? 'You are wearing one already' : null }));
    this.beds.forEach((h, i) => { if (near(h)) out.push(this.hot(`bed${i}`, h, () => this.sleep())); });
    const more = this.form.acts?.(this); if (more) out.push(...more); return out;
  }
  private sleep() { const c = this.c, h = this.hour, to = ((6.4 - h + 24) % 24) || 24; if (this.regard.n < 8 && c.deals.p.credits >= 15) { c.deals.earn(-15); } c.armed.kit.heal(); this.strain = 0; c.rest((to / 24) * this.body.def.day); c.say('You slept well', this.regard.n < 8 ? 'They took 15 credits for the blankets' : 'Nobody would take money for it'); }
  sights(feet: THREE.Vector3): Sight[] {
    const out: Sight[] = []; void feet; if (!this.ready || this.far > 190) return out; const at = (x: number, y: number, z: number) => this.seat.global(x, y, z, V()), n = this.now, s = this.step(), id = this.site.id;
    if (n && s) { const late = s.secs ? `${Math.max(0, Math.ceil(s.secs - n.t))} s` : undefined; n.left.forEach((h, i) => out.push({ key: `${id}/j${i}`, pos: at(h.x, (h.y ?? this.g(h.x, h.z)) + 1.9, h.z), label: h.name ?? h.label, sub: late, job: true, edge: true })); if (s.with) { const v = this.who(s.with.role as Role); if (v && !v.soul.gone) out.push({ key: `${id}/jw`, pos: at(v.soul.pos.x, v.soul.pos.y + 2.2, v.soul.pos.z), label: v.name, sub: v.trade, job: true, edge: true }); } }
    else if (n) { const v = this.who(n.task.role as Role); if (v) out.push({ key: `${id}/jd`, pos: at(v.soul.pos.x, v.soul.pos.y + 2.2, v.soul.pos.z), label: v.name, sub: 'Tell them it is done', job: true, edge: true }); }
    else if (this.far < 110) for (const t of this.form.tasks) { const v = this.who(t.role as Role); if (!v || v.soul.gone || this.has(`t-${t.id}`)) continue; out.push({ key: `${id}/a${t.id}`, pos: at(v.soul.pos.x, v.soul.pos.y + 2.2, v.soul.pos.z), label: v.name, sub: 'Has work', job: true }); }
    if (this.peril.state === 'warn') this.aids.forEach((h, i) => { if (!this.aided.has(i)) out.push({ key: `${id}/h${i}`, pos: at(h.x, (h.y ?? this.g(h.x, h.z)) + 1.9, h.z), label: h.label, sub: 'Help if you can' }); });
    const v = this.nears; if (v && !this.c.talk.isOpen) out.push({ key: `${id}/n`, pos: at(v.soul.pos.x, v.soul.pos.y + 2, v.soul.pos.z), label: v.name, sub: v.trade }); return out;
  }
  goal() {
    if (this.far > this.stead.radius + 60) return null; const F = this.form.peril; if (this.peril.state === 'on' && !this.sheltered() && this.c.feet) return { title: F.name, step: F.hide }; if (this.peril.state === 'warn') return { title: F.name, step: `${F.horn}. ${Math.ceil(F.warn - this.peril.t)} s` };
    const n = this.now, s = this.step(); return n ? { title: n.task.title, step: s ? `${s.text}${s.secs ? `. ${Math.max(0, Math.ceil(s.secs - n.t))} s` : ''}` : `Tell ${this.who(n.task.role as Role)?.name ?? 'them'} it is done` } : null;
  }
  scan() { return this.far < 200 ? `${this.stead.name}: ${this.form.what}` : null; }
  override dispose() { this.c.world.fx.remove(this.air); if (this.c.talk.isOpen && this.talking) this.c.talk.close(); super.dispose(); }
  /** Somebody a villager is tied to, and how. Worked out from who they are, so it is the same every time. */
  tie(v: Villager): { to: Villager; how: string } | null { const l = this.folk.all, i = l.indexOf(v); if (l.length < 3 || i < 0) return null; const j = i % 2 ? i - 1 : Math.min(l.length - 1, i + 1), to = l[j]!; if (to === v) return null; const child = this.cast.get(v)?.child, other = this.cast.get(to)?.child, q = hash32(this.stead.seed, Math.min(i, j), 0x7e) % 5; return { to, how: child && other ? 'my friend' : child ? 'my grown-up' : other ? 'my youngest' : ['married to me', 'my sister’s eldest', 'my oldest friend', 'not speaking to me', 'my cousin'][q]! }; }
  surname = (() => { const m = new Map<Villager, string>(); return (v: Villager) => { let s = m.get(v); if (!s) m.set(v, (s = properName(new Rng(hash32(this.stead.seed, this.folk.all.indexOf(v), 0x5a))))); return s; }; })();
}
