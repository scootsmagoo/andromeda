import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { K, Kit } from '../../../render/stationkit';
import { HuskDeck, type Door, type Lamp } from '../../../render/steads/husk-deck';
import type { TalkOption } from '../../../ui/talk';
import { before, type HLink, type Thing } from '../../../universe/husk';
import type { Told } from '../../../universe/husk-tales';
import type { HuskPlan, TaleId } from '../../../universe/husk';
import type { Culture } from '../../../universe/culture';
import type { Act, Ctx, Room, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import type { Regard } from '../regard';
import type { Site } from '../../../universe/sites';
import { asSite, type Stead } from '../kit';
import { Cast } from './cast';
import { HuskSound } from './sound';
import { TALES_ } from './tales';

type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What the place outside tells the room about. */
export interface Host { readonly told: Told & { plan: HuskPlan }; readonly stead: Stead; readonly culture: Culture; readonly regard: Regard; readonly skin: number; readonly pull: number; outdoors(deck: HuskDeck): void; changed(): void }
export interface Doing { label: string; off?: string | null; hold?: number; do(): void }
/** What one tale adds to what every base does. Everything may be left out. */
export interface Tale {
  /** The walls are up. */ start?(): void; update?(dt: number, feet: V3, speed: number): void;
  /** What a thing does here in place of the usual: null for nothing any more, undefined for the usual. */ thing?(t: Thing): Doing | null | undefined;
  /** More to do with a thing than one thing, or things that are nowhere in the plan. */ acts?(feet: V3, add: (key: string, x: number, z: number, reach: number, d: Doing) => void): void;
  /** Why a locked door stays shut, or null if it does not. */ lock?(l: HLink): string | null; weld?(l: HLink): Doing | null | undefined; opened?(l: HLink): void;
  /** Words for things with a label and nothing else. */ looks?: Record<string, readonly [string, string]>;
  sights?(): { id: string; label: string; job?: boolean }[]; lit?(sec: number, on: boolean): void; dress?(k: Kit, sec: number, d: HuskDeck): void;
  /** How much is heard walking behind the player. */ steps?: number; quarry?: Quarry; dispose?(): void; /** The lights were never off. */ live?: boolean;
}

/** Inside: in the dark, with a lamp, and then not. */
export class HuskRoom implements Room {
  readonly deck: HuskDeck; readonly lamp = { k: 0.1, wide: 0.9, decay: 1.05 }; readonly snd: HuskSound; readonly cast: Cast; readonly tale: Tale; readonly H: HuskPlan; readonly N: readonly string[]; readonly tw: 0 | 1; readonly rng: Rng; quarry?: Quarry;
  t = 0; private begun = false; private soon: { t: number; f: () => void }[] = []; private was = V(); speed = 0; private third: boolean | null = null; private moved = 0; readonly site: Site; private stoops = false; /** What the player's lamp throws back off the walls. */ private glowworm: Lamp | null = null;
  constructor(readonly c: Ctx, readonly host: Host) {
    const P = this.H = host.told.plan; this.N = host.told.names; this.tw = P.twist; this.site = asSite(host.stead); this.rng = new Rng(hash32(P.seed, 0xd0)); this.snd = new HuskSound(c.audio);
    const D = this.deck = new HuskDeck(c.world, P, { id: `husk-${host.stead.id}`, name: host.stead.name }, host.skin, c.world.lean < 1); D.gravity = clamp(host.pull, 2.6, 9.2); host.outdoors(D); this.cast = new Cast(D, c.world);
    D.mood.setRGB(...(this.over ? [1.12, 1.1, 1.05] : MOOD[P.tale]) as Rgb); this.tale = TALES_[P.tale](this); D.dress = this.tale.dress ?? null; this.quarry = this.tale.quarry;
    P.secs.forEach((_, i) => { D.power[i] = this.lit(i) ? 1 : 0; D.level[i] = D.power[i]!; }); for (const d of D.doors.values()) if (this.has(`o-${d.l.id}`) || (this.over && d.l.gate !== 'vent')) { d.want = d.k = 1; D.pose(d); }
  }
  has(w: string) { return this.c.has(this.site, w); } done(w: string) { this.c.done(this.site, w); }
  get over() { return this.has('solved'); }
  /** Whether there is anything to run the lamps with. */ get running() { return !!this.tale.live || this.has('gen') || this.over; }
  /** A breaker put in, by number. What is said twice has been thrown twice. */
  lit(s: number) { if (!this.running) return false; if (this.tale.live || this.over) return true; if (!this.H.things.some((t) => t.id === 'board')) return true; return this.has(`sec${s}`) !== this.offs.has(s); }
  private offs = new Set<number>();
  thing(id: string): Thing { return this.H.things.find((t) => t.id === id)!; }
  in(t: number, f: () => void) { this.soon.push({ t, f }); }
  /** Somebody, or something, over the loudspeakers. */
  pa(name: string, line: string) { this.snd.make('voice', 0.8); this.c.shout(name, line); }
  talk(name: string, title: string, line: string, options: TalkOption[], bye: string | null = 'I should go', radio = false) { this.c.talk.open({ name, title, line, radio, options: [...options, ...(bye ? [{ label: bye, pick: () => this.c.talk.close() }] : [])] }); }
  /** How many of some papers have been read. */ read(...ids: string[]) { return ids.filter((i) => this.has(`r-${i}`)).length; }
  /** Puts the player somewhere else in here, looking along (sin a, cos a). */
  put(x: number, z: number, a: number) { const w = this.c.walker!; w.enter(this.deck.toWorld(V(x, 0, z), V()), V(Math.sin(a), 0, Math.cos(a)).applyQuaternion(this.deck.quat)); w.pos.set(x, 0, z); w.vel.set(0, 0, 0); this.was.set(x, 0, z); }
  spark(x: number, y: number, z: number) { const l = this.deck.lampAt(x, y, z, 6, [0.7, 0.85, 1], 9); this.snd.make('zap', 0.5); this.in(0.07, () => (l.p = 1)); this.in(0.13, () => (l.p = 11)); this.in(0.2, () => { l.p = 0; this.deck.extra.splice(this.deck.extra.indexOf(l), 1); }); }
  /** Everything dims, and comes back if it was on. */ flicker(k = 0.9, secs = 1.6) { this.deck.fuss.fill(k); this.in(secs, () => this.deck.fuss.fill(0)); }
  open(id: string) { const d = this.deck.doors.get(id); if (d && d.want !== 1) { d.want = 1; this.done(`o-${id}`); } }
  doorTo(room: string): Door | undefined { return [...this.deck.doors.values()].find((d) => d.l.b === room || d.l.a === room); }
  /** That is what happened. Lights on, and everything that goes with it. */
  solve(title: string, sub: string, how = 'a') {
    if (this.over) return; const { c, host } = this, T = host.stead.tier, pay = 420 + 330 * T; this.done('solved'); this.done(`end-${how}`); this.offs.clear(); this.H.secs.forEach((_, i) => (this.deck.power[i] = 1)); this.deck.tint.forEach((q) => q.setRGB(1, 1, 1)); this.deck.mood.setRGB(1.12, 1.1, 1.05); for (const d of this.deck.doors.values()) if (d.l.gate === 'slide') d.want = 1;
    c.audio.discover(); c.deals.earn(pay); host.regard.add(14); c.pack.add('chart', 1); this.in(0.6, () => c.announce(title, sub, 6)); this.in(5, () => c.say('You know what happened here', `${pay} credits and a chart. The lights will stay on.`)); host.changed();
  }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.t += dt; const D = this.deck, w = c.walker; this.host.outdoors(D); if (!D.ready) return;
    if (!this.begun) { this.begun = true; c.found(this.site, 'Abandoned base'); if (w) w.onStep = () => c.audio.rap('metal', 0.5, 1.1); this.tale.start?.(); this.c.audio.hush(); if (!this.over && !this.tale.live) this.in(1.5, () => c.say('No power', 'There will be a generator somewhere. Your lamp will do until then.')); }
    for (const s of [...this.soon]) if ((s.t -= dt) <= 0) { this.soon.splice(this.soon.indexOf(s), 1); s.f(); }
    const f = c.feet; if (!f || !w) { this.cast.update(dt, null, this.deck.toLocal(c.cam, tmp)); return; }
    const v = Math.hypot(f.x - this.was.x, f.z - this.was.z) / Math.max(dt, 1e-3); if (v < 40) this.speed += (v - this.speed) * damp(10, dt); this.was.copy(f); this.moved += v < 40 ? v * dt : 0;
    if (this.paper >= 0 && this.moved - this.paper > 4) { this.paper = -1; c.read('', ''); }
    // Doors with power see to themselves. Without, they stay as they were left.
    for (const d of D.doors.values()) { if (d.l.gate !== 'slide') continue; const on = this.lit(d.l.sec), near = Math.hypot(d.l.x - f.x, d.l.z - f.z) < 2.1; if (this.held.has(d.l.id)) continue; const by = this.cast.list.some((q) => q.path.length && Math.hypot(q.pos.x - d.l.x, q.pos.z - d.l.z) < 1.8) || this.pushes.some((q) => Math.hypot(q.x - d.l.x, q.z - d.l.z) < 1.7); if (!on) { if (by && d.want !== 1) { c.audio.grind(0.5, 0.9); this.open(d.l.id); } continue; } const to = near || by || this.over ? 1 : 0; if (to !== d.want) { if (!to && this.cast.list.some((q) => Math.hypot(q.pos.x - d.l.x, q.pos.z - d.l.z) < 1.6)) continue; d.want = to; c.audio.machine(to ? 'step' : 'stop', 0.25, 0.4); } }
    // On hands and knees.
    const l = D.linkAt(f.x, f.z), low = l?.gate === 'vent'; w.stoop = low ? 0.86 : 0; if (low && !this.stoops) { this.stoops = true; this.third = w.third; w.third = false; w.onStep = () => c.audio.rap('metal', 0.6, 1.8); } else if (!low && this.stoops) { this.stoops = false; if (this.third !== null) w.third = this.third; this.third = null; w.onStep = () => c.audio.rap('metal', 0.5, 1.1); }
    let hum = 0; for (let i = 0; i < D.level.length; i++) hum = Math.max(hum, D.level[i]! * (D.secAt(f.x, f.z) === i ? 1 : 0.4)); const pipe = this.H.things.find((t) => t.k === 'pipe'); this.snd.update(dt, hum, 1 - hum, 0, pipe ? clamp(1.25 - Math.hypot(pipe.x - f.x, pipe.z - f.z) / 9, 0, 1) : 0);
    if (!this.over && hum < 0.5) this.snd.steps(dt, this.speed, this.tale.steps ?? 0.28);
    const G = (this.glowworm ??= D.lampAt(0, 0, 0, 5.5, [1, 0.92, 0.8], 0)); G.x = f.x; G.y = f.y + 1.5; G.z = f.z; G.p = c.world.lamp.intensity > 0 ? 0.12 : 0; this.tale.update?.(dt, f, this.speed); this.cast.update(dt, f, this.deck.toLocal(c.cam, tmp));
  }
  /** Whatever else leans on doors, by where it is. */ readonly pushes: V3[] = [];
  /** Doors somebody is holding shut, or open. */ readonly held = new Set<string>();

  // ---- What there is to do

  acts(feet: V3): Act[] {
    const { c } = this, out: Act[] = [], key = this.site.id, D = this.deck; if (!this.begun || c.talk.isOpen) return out;
    const add = (k: string, x: number, z: number, reach: number, d: Doing) => { if (Math.abs(x - feet.x) + Math.abs(z - feet.z) < 5) out.push({ key: `${key}/${k}`, pos: V(x, 0, z), reach, label: d.label, hold: d.hold, off: d.off, do: () => { this.paper = this.moved; d.do(); } }); };
    const near: { a: Act; f: number }[] = [];
    for (const t of this.H.things) { if (Math.abs(t.x - feet.x) + Math.abs(t.z - feet.z) > 6) continue; const o = t.w < 1.5 || THIN.has(t.k) ? before(t, 0.25) : before(t, 0.1), mid = t.solid && (t.k === 'ring' || t.k === 'table' || t.k === 'block' || t.k === 'planters' || t.k === 'roses'), x = mid ? t.x : o.x, z = mid ? t.z : o.z, d = this.doing(t); if (d) { const k = out.length, dx = t.x - feet.x, dz = t.z - feet.z, w = c.walker?.look ?? tmp, L = Math.hypot(w.x, w.z) || 1; add(t.id, x, z, mid ? Math.max(t.w, t.d) / 2 + 1.1 : 1.35 + t.w * 0.22, d); if (out.length > k) near.push({ a: out[k]!, f: (dx * w.x + dz * w.z) / L / (Math.hypot(dx, dz) || 1) }); } }
    // Two things side by side on one wall: E is about the one being looked at, wherever the feet are.
    for (const q of near) if (near.some((o) => o !== q && o.f > q.f + 0.06 && Math.hypot(o.a.pos.x - q.a.pos.x, o.a.pos.z - q.a.pos.z) < 1)) out.splice(out.indexOf(q.a), 1);

    for (const d of D.doors.values()) { const l = d.l; if (d.want === 1 || Math.abs(l.x - feet.x) + Math.abs(l.z - feet.z) > 7) continue; const q = this.gate(d); if (q) { if (l.gate === 'vent') { const X = l.axis === 'x', s = (X ? feet.x : feet.z) < (l.t0 + l.t1) / 2 ? l.t0 : l.t1; add(`d-${l.id}`, X ? s : l.c, X ? l.c : s, 1.5, q); } else add(`d-${l.id}`, l.x, l.z, 2.1, q); } }
    this.tale.acts?.(feet, add); return out;
  }
  /** How far had been walked when something was last picked up to read. A page is not carried about over the whole view. */ private paper = -1;
  private gate(d: Door): Doing | null {
    const { c } = this, l = d.l, go = () => { this.open(l.id); this.tale.opened?.(l); };
    if (l.gate === 'slide') return this.held.has(l.id) ? { label: 'Crank the door open', off: 'Something is holding it shut', do: () => undefined } : this.lit(l.sec) ? null : { label: 'Crank the door open', hold: 1.1, do: () => { c.audio.grind(0.6, 0.9); go(); } };
    if (l.gate === 'vent') return { label: 'Pull the grille off', hold: 0.8, do: () => { c.audio.rap('metal', 0.9, 7); this.snd.make('chain', 0.5); go(); } };
    if (l.gate === 'lock') { const why = this.tale.lock?.(l); return { label: 'Open the heavy door', hold: 0.8, off: why ?? null, do: () => { c.audio.grind(0.8, 1.2); c.audio.groan(0.4); go(); } }; }
    if (l.gate === 'weld') { const q = this.tale.weld?.(l); if (q === null) return null; return q ?? { label: 'Cut through the weld', hold: 3.2, do: () => { this.cut(l); go(); } }; }
    return null;
  }
  cut(l: HLink) { const { c } = this; for (let i = 0; i < 6; i++) this.in(i * 0.12, () => this.spark(l.x + (i - 3) * 0.1, 0.5 + i * 0.3, l.z)); c.audio.cutHot(); this.in(0.9, () => { c.audio.thump(0.9, 7); c.shake(0.35); }); }
  private doing(t: Thing): Doing | null {
    const { c, tale } = this, q = tale.thing?.(t); if (q !== undefined) return q;
    if (t.id === 'gen') return this.running ? null : { label: 'Start the generator', hold: 1.6, do: () => this.start() };
    if (t.id === 'board') return this.over ? null : { label: 'Throw the breakers', off: this.running ? null : 'There is no power. Start the generator first', do: () => this.breakers() };
    if (t.read) { const [h, b] = t.read; return { label: t.label ?? 'Read it', do: () => { this.done(`r-${t.id}`); c.audio.blip(); c.read(h, b); } }; }
    if (t.loot) return this.has(`l-${t.id}`) ? null : { label: t.label ?? 'Search it', hold: 0.6, do: () => { this.done(`l-${t.id}`); c.audio.lid(0.5, false); c.loot(this.host.stead, t.loot!, 40 + this.H.things.indexOf(t), (t.label ?? 'Crate').replace(/^(Open|Search|Look through|Take something from) (the |what )?/, '').replace(/^./, (x) => x.toUpperCase())); } };
    const L = tale.looks?.[t.id]; if (L && t.label) return { label: t.label, do: () => { this.done(`r-${t.id}`); c.audio.blip(); c.read(...(L as [string, string])); } }; return null;
  }
  private start() {
    const { c } = this, g = this.thing('gen'), D = this.deck; this.done('gen'); c.audio.machine('wind', 1, 2.4); c.shake(0.2); this.spark(g.x, 1, g.z); this.in(0.5, () => this.spark(g.x + 0.3, 0.7, g.z));
    const board = this.H.things.some((t) => t.id === 'board'), list = board ? [g ? this.deck.room(g.room).sec : 0] : this.H.secs.map((_, i) => i); this.in(1.4, () => { for (const s of list) { if (board) this.done(`sec${s}`); D.power[s] = 1; D.fuss[s] = 1; this.in(1.5 + s * 0.2, () => (D.fuss[s] = 0)); this.tale.lit?.(s, true); } c.audio.machine('wake', 0.9); c.say('The generator is running', board ? `Power to: ${this.H.secs[list[0]!]!.replace(/^./, (q) => q.toLowerCase())}. The breaker board does the rest.` : 'The lights are on.'); });
  }
  private breakers() {
    const { c, H, deck: D } = this; c.talk.open({ name: 'Breaker board', title: this.host.stead.name, line: 'Each breaker is one part of the base. Doors open by themselves where there is power.', options: [...H.secs.map((n, s) => ({ label: `${n}: ${this.lit(s) ? 'on' : 'off'}`, note: this.lit(s) ? 'Turn it off' : 'Turn it on', pick: () => { const on = !this.lit(s); if (!this.has(`sec${s}`)) this.done(`sec${s}`); else if (this.offs.has(s)) this.offs.delete(s); else this.offs.add(s); D.power[s] = on ? 1 : 0; c.audio.rap('metal', 0.9, 6); if (on) { D.fuss[s] = 1; this.in(1.1, () => (D.fuss[s] = 0)); } else c.audio.hush(); this.tale.lit?.(s, on); this.breakers(); } })), { label: 'Leave it like that', pick: () => c.talk.close() }] });
  }
  sights(feet: V3): Sight[] { const out: Sight[] = []; if (!this.begun) return out; const put = (id: string, label: string, job = false) => { const t = this.thing(id); if (t && Math.hypot(t.x - feet.x, t.z - feet.z) < (job ? 60 : 7) && (job || this.deck.roomAt(feet.x, feet.z)?.id === t.room)) out.push({ key: `${this.site.id}/s-${id}`, pos: V(t.x, Math.min(2, t.h + 0.35), t.z), label, job, edge: false }); }; if (!this.running && this.H.things.some((t) => t.id === 'gen')) put('gen', 'Generator'); if (this.running && !this.over && this.H.things.some((t) => t.id === 'board')) put('board', 'Breaker board'); for (const s of this.tale.sights?.() ?? []) put(s.id, s.label, s.job); return out; }
  dispose() { const w = this.c.walker; if (w) { w.stoop = 0; if (this.third !== null) w.third = this.third; } this.tale.dispose?.(); this.cast.dispose(); this.snd.dispose(); this.deck.dispose(); }
}
/** Before it is solved. Afterwards they are all just warm. */
const MOOD: Record<TaleId, Rgb> = { soup: [0.95, 0.82, 0.66], builders: [1, 0.98, 0.9], drill: [0.72, 0.76, 0.8], ward: [0.66, 0.78, 0.66], vote: [0.55, 0.58, 0.7], ice: [0.55, 0.68, 0.8], below: [1, 0.92, 0.78], hoax: [0.6, 0.66, 0.5], garden: [0.85, 0.85, 0.75], tune: [0.66, 0.6, 0.72], garrison: [1, 0.62, 0.46] };
const tmp = V(), THIN = new Set(['frame', 'notice', 'gauge', 'speaker', 'clock', 'mirror', 'lever', 'wheel']);
/** A small thing that is somewhere until it is taken. */
export const card = (c: Rgb) => (k: Kit) => { k.mat([0.6, 0.57, 0.48], K.leaf).box(0, 0, 0, 0.16, 0.1, 0.01); k.mat(c).box(0, 0.035, 0.006, 0.1, 0.02, 0.003); };
