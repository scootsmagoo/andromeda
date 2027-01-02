import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { UnderDeck, type Mover, type UnderKit } from '../../../../render/steads/underland';
import type { Beast, UnderLife } from '../../../../render/steads/underland-life';
import type { Lift } from '../../../../universe/underland';
import type { Grot, Small } from '../../../../universe/underhollow';
import type { Act, Ctx, Room, Sight } from '../../../field';
import { Sail } from '../../underland/sail';
import { WORDS, type Word } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), Q = new THREE.Quaternion(), UP = V(0, 1, 0), FAR = V(0, -900, 0);
/** Seconds of wind and quiet: it draws breath, and then lets go of it. */
const BREATH = { all: 11, draw: 6, blow: 8 };
/** What is remembered of one: 1 the thing done, 2 and 4 the boxes. */
export interface Kept { get(): number; set(n: number): void }

/** Inside one of the small ones. One thing to do, two boxes, and one thing to be careful of. */
export class GrotRoom implements Room {
  readonly deck: UnderDeck; readonly W: Word; readonly sort: Small; private sail: Sail; private lifts: Lift[]; private t = 0; private in = false; private crates: { at: V3; i: number; k: number; r: number; A: Mover; B: Mover }[] = []; private after: { t: number; fn(): void }[] = []; private where: Record<string, V3> = {};
  /** How long in the bad air; how awake the sleeper is; how hard it blows. */ private bad = 0; stir = 0; private told = 0; private gust = 0; private wind = 0; private drawn = 0; private heavy = false; private beast: Beast | null = null;
  constructor(private c: Ctx, readonly site: Grot, readonly kit: UnderKit, readonly life: UnderLife, private kept: Kept) {
    const s = (this.sort = site.sort), d = (this.deck = new UnderDeck(c.world, kit, { id: `grot-${site.id}`, name: site.name, seed: site.seed })), r = new Rng(hash32(site.seed, 0x7a1e)); this.W = WORDS[s]; this.lifts = [...kit.plan.lifts]; this.sail = new Sail(d, this.lifts); life.settle(d); for (const k in kit.dug!.spots) this.where[k] = d.spot(k);
    for (const i of [0, 1]) { const at = this.where[`s${i}`]!, A = d.mover('pack'), B = d.mover('packlid'), e = { at, i, k: this.got(2 << i) ? 1 : 0, r: r.range(0, 6.28), A, B }; A.lit(at); B.lit(at); A.set(at, Q.setFromAxisAngle(UP, e.r)); this.lid(e); this.crates.push(e); d.solids.box({ x: at.x, z: at.z, r: e.r, hx: 0.5, hz: 0.36, y0: at.y - 0.3, y1: at.y + 0.72, top: true }); }
    this.beast = s === 'den' ? life.all[0] ?? null : null; if (this.beast) { this.beast.pos.copy(this.where.beast!); this.beast.to.copy(this.where.beast!); this.beast.home.copy(this.where.beast!); this.beast.wait = 1e9; this.beast.S.head = 0.5; const q = this.where.beast!; d.solids.box({ x: q.x, z: q.z, r: 0.5, hx: 4, hz: 4.4, y0: q.y - 1, y1: q.y + 6 }); } this.show();
  }
  private got(bit: number) { return (this.kept.get() & bit) !== 0; }
  private keep(bit: number) { this.kept.set(this.kept.get() | bit); if (this.kept.get() === 7) this.c.done(this.site, 'hoard'); }
  private lid(e: { at: V3; k: number; r: number; B: Mover }) { e.B.set(a.set(0, 0.55, 0.33).applyAxisAngle(UP, e.r).add(e.at), Q.setFromAxisAngle(UP, e.r).multiply(new THREE.Quaternion().setFromAxisAngle(b.set(1, 0, 0), e.k * 1.9))); }
  /** How it stands, for somebody who has been here before. */
  private show() { if (!this.got(1)) return; const s = this.sort, l = this.where; if (s === 'lowair') this.deck.fog = -12; else if (s === 'bellows') this.lifts.push({ x: l.s0!.x * 0.5 + l.end!.x * 0.5, z: l.s0!.z, r: 3.6, y0: -5, y1: 13 }); }
  private soon(t: number, fn: () => void) { this.after.push({ t, fn }); }

  update(dt: number, c: Ctx) {
    const d = this.deck, w = c.walker, feet = c.feet; this.t += dt; this.life.update(d, dt, c.time, feet, !!w && w.speed > 6); if (!feet || !w) return; for (const q of this.after) q.t -= dt; for (const q of this.after.filter((x) => x.t <= 0)) q.fn(); this.after = this.after.filter((q) => q.t > 0);
    if (!this.in) { this.in = true; c.announce(this.site.name, this.W.air, 5); this.soon(4, () => c.say(...this.W.hint)); }
    this.sail.fly(dt, c, feet, this.sort === 'cells'); for (const e of this.crates) if (this.got(2 << e.i) && e.k < 1) { e.k = Math.min(1, e.k + dt * 1.7); this.lid(e); }
    d.wade.set(feet.x, feet.z, 0, d.wade.w + ((feet.y < (d.sea !== undefined ? 0.4 : d.fog + 1.5) ? saturate(0.25 + w.speed / 5) : 0) - d.wade.w) * damp(3, dt)); this[this.sort]?.(dt, c, feet); this.lights();
  }
  // ---- What to be careful of

  /** Out of the far end, every so often, and nothing that is not behind a pillar stays where it was. */
  private bellows(dt: number, c: Ctx, feet: V3) {
    const was = this.wind, soft = this.got(1); this.wind = (this.wind + dt) % BREATH.all; const t = this.wind, w = c.walker!; if (soft) { if (was > t) c.audio.whoosh(0.25); this.gust = 0; return; }
    if (was < BREATH.draw && t >= BREATH.draw) { c.audio.groan?.(0.5); if (feet.z < -19) c.say('It is drawing breath', 'Get behind a pillar'); } if (was < BREATH.blow && t >= BREATH.blow) { c.audio.whoosh(1); c.shake(0.15); } const on = t > BREATH.blow ? smoothstep(BREATH.blow, BREATH.blow + 0.4, t) * smoothstep(BREATH.all, BREATH.all - 0.7, t) : 0; this.gust += (on - this.gust) * damp(8, dt); if (this.gust < 0.05 || feet.z > -17) return;
    const shut = this.deck.rock.ray(a.copy(feet).setY(feet.y + 1), b.set(0, 0.02, -1).normalize(), 5.2); if (shut) return; const k = this.gust, v = w.vel, held = c.input.held('Space'); w.push(a.set(0, Math.max(0, held ? Math.min(24 * dt * k, 7 - v.y) : w.grounded ? 1.6 * k : 0), Math.max(0, Math.min(46 * dt * k, 15 - v.z)))); if (this.told < 1) { this.told = 1; c.say('The wind has hold of you', 'Stand close behind a pillar, on the side away from it'); }
  }
  /** Air that is no good to anybody, up to the knees of the tall stones. */
  private lowair(dt: number, c: Ctx, feet: V3) {
    const d = this.deck; if (this.got(1)) { d.fog = Math.max(-12, d.fog - dt * 1.3); } const deep = feet.y + 1.2 < d.fog; if (!deep) { this.bad = Math.max(0, this.bad - dt * 2); return; } const was = this.bad; this.bad += dt; if (was < 0.5 && this.bad >= 0.5) { c.audio.deny(); c.say('Bad air', 'Climb one of the tall stones, or go back to the ledge', true); } if (this.bad > 2.5 && Math.floor(this.bad / 0.8) !== Math.floor(was / 0.8)) c.hurt(5);
    // Nobody is left to lie in it.
    if (this.bad > 14) { this.bad = 0; this.out(c, 'You crawl back up to the ledge', 'It is easier by the stones'); }
  }
  private den(dt: number, c: Ctx, feet: V3) {
    const B = this.beast; if (!B) return; B.wait = 1e9; B.bolt = 0; B.to.copy(B.pos); const w = c.walker!, l = feet.distanceTo(B.pos), near = smoothstep(27, 9, l), loud = w.grounded || w.vel.y < -3 ? saturate((w.speed - 2.6) / 3.5) : w.jetting ? 1 : 0; const was = this.stir; this.stir = clamp(this.stir + dt * (loud * near * 0.75 - (loud * near > 0.02 ? 0 : 0.16)), 0, 1.01);
    if (was < 0.35 && this.stir >= 0.35) { c.audio.steed('grumble', 0.9, 6, 2); c.say('It stirs', 'Stand still, or go slower'); } if (was < 0.72 && this.stir >= 0.72) { c.audio.steed('snort', 1, 7, 1); c.shake(0.25); c.say('It is nearly awake', 'Stand still', true); } if (this.stir >= 1) { this.stir = 0; c.audio.steed('call', 1, 8, 0); c.audio.boom?.(6, 0.7); c.shake(0.9); this.out(c, 'It wakes, and breathes out', 'You are back at the way in. It has gone to sleep again'); }
  }
  private plumb(_dt: number, c: Ctx) { if ((this.drawn2 -= _dt) < 0) { this.drawn2 = 2 + Math.random() * 5; c.audio.chime(84 + Math.floor(Math.random() * 4) * 3, 0.08, 1.5, Math.random() - 0.5); } }
  private drawn2 = 2;
  private sump(dt: number, c: Ctx) { this.plumb(dt, c); } private cells(dt: number, c: Ctx) { if ((this.drawn2 -= dt) < 0) { this.drawn2 = 5; c.audio.drone(43 + Math.floor(Math.random() * 3) * 2, 0.16, 5); } } private loose(dt: number, c: Ctx) { this.deck.gravity = this.heavy ? undefined : this.kit.plan.gravity; if ((this.drawn2 -= dt) < 0) { this.drawn2 = 6; if (!this.heavy) c.audio.drone(60, 0.14, 6); } }
  private out(c: Ctx, t: string, s: string) { const w = c.walker!; w.pos.copy(this.deck.door.pos).setZ(-8); w.vel.set(0, 0, 0); c.audio.whoosh(0.8); c.say(t, s); }

  private lights() {
    const { deck: d, where: l, t, sort: s } = this, G = d.glows; let n = 0; const ball = (p: V3, r: number, q: Rgb) => { if (n < 48) G.put(n++, p, p, r, q); }, line = (p: V3, q: V3, r: number, k: Rgb) => { if (n < 48) G.put(n++, p, q, r, k); };
    for (const e of this.crates) if (!this.got(2 << e.i)) ball(a.copy(e.at).setY(e.at.y + 1), 0.35, [0.5, 0.36 + 0.1 * Math.sin(t * 2 + e.i), 0.12]);
    for (const q of this.lifts) for (let i = 0; i < 4; i++) { const k = (t * 0.16 + i / 4) % 1, x = q.x + Math.sin(i * 2 + t * 0.5) * q.r * 0.4, z = q.z + Math.cos(i * 2.7 + t * 0.4) * q.r * 0.4, y = Math.max(q.y0, -1) + k * (q.y1 - Math.max(q.y0, -1)), g = 0.14 * Math.sin(k * Math.PI); line(a.set(x, y, z), b.set(x, y + 4, z), 1, [g * 1.3, g, g * 0.7]); }
    if (s === 'plumb') line(a.set(0, 61, l.sun!.z), b.set(0, -2, l.sun!.z), 5, [0.13, 0.16, 0.17]); else if (s === 'sump' && this.got(1)) { ball(a.copy(l.end!).setY(l.end!.y + 1.6), 1.6, [2.4, 1.5, 0.6]); } else if (s === 'bellows' && this.gust > 0.02) for (let i = 0; i < 14; i++) { const k = (t * 1.5 + i * 0.37) % 1, z = -92 + k * 74, x = l.h3!.x * 0.4 + Math.sin(i * 5.1) * 5, y = 2 + ((i * 7) % 9) * 0.7, g = 0.5 * this.gust * Math.sin(k * 3.14); line(a.set(x, y, z), b.set(x, y, z + 6), 0.09, [g, g * 1.1, g * 1.3]); }
    else if (s === 'den' && this.beast) { const k = 0.5 + 0.5 * Math.sin(t * (0.7 + this.stir * 2)); ball(a.copy(this.beast.pos).setY(this.beast.pos.y + 3), 5, [0.05 + this.stir * 0.5 * k, 0.16 * k, 0.13 * k]); } else if (s === 'loose') { const p = a.copy(l.end!).setY(l.end!.y + 3); const g = this.heavy ? 0.15 : 0.8 + 0.2 * Math.sin(t); ball(p, 2.6, [0.5 * g, 0.35 * g, 1.1 * g]); }
    for (let i = n; i < this.drawn; i++) G.put(i, FAR, FAR, 0, [0, 0, 0]); this.drawn = Math.max(n, 1);
  }

  // ---- What there is to do

  acts(feet: V3): Act[] {
    const { c, W, where: l, sort: s, site } = this, out: Act[] = [], near = (p: V3, r: number) => Math.abs(feet.x - p.x) < r && Math.abs(feet.z - p.z) < r && Math.abs(feet.y - p.y) < 4;
    for (const e of this.crates) if (!this.got(2 << e.i) && near(e.at, 2.4)) out.push({ key: `s${e.i}`, pos: V(e.at.x, e.at.y + 0.5, e.at.z), reach: 2.4, label: 'Open the box', hold: 0.5, do: () => { const q = W.boxes[e.i]!; this.keep(2 << e.i); c.audio.rap('wood', 0.9, 0.6); c.loot(site, q.table, 11 + e.i, q.title); if (q.text) this.soon(1.2, () => c.read(q.title, q.text!)); } });
    const E = l.end!; if (near(E, 3) && (!this.got(1) || s === 'loose')) out.push({ key: 'end', pos: V(E.x, E.y + 1, E.z), reach: 3, label: W.act, hold: W.hold, do: () => this.work() }); return out;
  }
  private work() {
    const { c, W, sort: s, site } = this, first = !this.got(1); if (s === 'loose') { this.heavy = !this.heavy; c.audio.grind(0.9, 1.4); c.shake(0.4); if (!first) { c.say(this.heavy ? W.done[0] : 'Everything lets go again', this.heavy ? W.done[1] : 'Mind your head'); return; } } this.keep(1); c.audio.discover(); c.say(...W.done); if (W.note) this.soon(3, () => c.read(W.note!.title, W.note!.text)); this.show(); if (s === 'sump') c.audio.confirm(); if (s === 'lowair') { this.deck.fog = 1.4; c.audio.grind(1, 2); c.audio.bubbles?.(0.8); } if (s === 'bellows') { c.audio.grind(1, 2); c.shake(0.4); }
    c.loot(site, s === 'cells' || s === 'den' ? 'relic' : 'crate', 10, s === 'den' ? 'A scale, still warm' : s === 'cells' ? 'Comb, and what was stuck in it' : 'And this was beside it');
  }
  sights(feet: V3): Sight[] {
    const { W, where: l, deck: d, sort: s } = this, out: Sight[] = [], far = (p: V3) => `${Math.round(p.distanceTo(feet))} m`, E = l.end!; if (!this.got(1)) out.push({ key: 'end', pos: V(E.x, E.y + 2.6, E.z), label: W.spot, sub: far(E), job: true, edge: true, css: '#ffd27a' });
    else for (const e of this.crates) if (!this.got(2 << e.i) && e.at.distanceTo(feet) < 34) { out.push({ key: `s${e.i}`, pos: V(e.at.x, e.at.y + 1.6, e.at.z), label: 'Box', sub: far(e.at), css: '#cfe3ee' }); } const o = s === 'loose' || (s === 'sump') ? { pos: d.door.pos, far: d.door.pos.distanceTo(feet) } : d.wayOut(feet); if (o.far > 12) out.push({ key: 'out', pos: V(o.pos.x, o.pos.y + 1.8, o.pos.z), label: 'Way out', sub: `${Math.round(o.far)} m`, css: '#bfe8ff', edge: true }); return out;
  }
  dispose() { this.life.leave(); this.deck.dispose(); }
}
