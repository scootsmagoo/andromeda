import * as THREE from 'three';
import { clamp, saturate, smoothstep, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import type { Beastie, Herd } from '../../../../render/life-ground';
import { NATIVE, Odd } from '../../../../render/life-plans';
import type { Tuned } from '../../../../render/life-plans/aerial';
import { dewy } from '../../../../render/life-plans/dewcatcher';
import type { Leap } from '../../../../render/life-plans/foilmoth';
import { flues } from '../../../../render/life-plans/haycock';
import type { Stance } from '../../../../render/life-plans/kit/pose';
import type { Lead } from '../../../../render/life-plans/parasol';
import type { Knocks } from '../../../../render/life-plans/sounder';
import { WARN } from '../../../../render/life-plans/tocsin';
import type { PlanetBody } from '../../../../render/planet';
import { Hole, Puffs } from '../../../../render/steads/harsh-fx';
import { VentArt } from '../../../../render/steads/harsh-vent';
import { KIND, VENT_CELL, blasts, hasVent, offBeat, ventPlan, type VentKind } from '../../../../universe/harsh';
import { FRAME } from '../../../../universe/smallarms';
import { Cells } from '../../../cells';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import type { WorldLayer } from '../../kit';
import { EVERY, Voices } from './voice';

/**
 * What goes with the animals of desert, ice, toxic, molten and airless worlds (src/render/life-plans, the native ones) besides the drawing
 * of them: calls, breath and sparks, what one can do with each, and the vents that the rest of the neighbourhood sits round.
 */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), up = V(), near = (d: number, s: number) => Math.pow(saturate(1 - d / (26 + 9 * Math.min(8, s))), 1.6), BEAT = 1.5, MAX = 90, TUNE = [60, 64, 67, 72, 71, 67, 69, 65, 64, 67, 60];
interface Ears { falls: number; cries: number; next: number; puff: number }
/** What is remembered: vents picked over and caches dug, by key, newest last; and how many of each thing one has done. */
interface Book { got: string[]; tips: string[] }
interface Dug { hole: Hole | null; pos: V3; key: string; drunk: number }

class Vent {
  readonly art: VentArt; readonly pos: V3; next = 0; from = -1e6; warned = false; d = 1e9; private lit = false; private rode = false;
  constructor(readonly key: string, readonly dir: V3, kind: VentKind, seed: number, body: PlanetBody, c: Ctx) { this.art = new VentArt(c.world, body, dir, ventPlan(kind, seed, body.def.gravity)); this.pos = this.art.seat.origin; }
  get look() { return this.art.plan.look; }
  update(t: number, c: Ctx, L: Harsh) {
    const P = this.art.plan, me = c.feet && !c.room ? c.feet : null, d = (this.d = this.pos.distanceTo(c.near)), k = blasts(P, t); this.from = k.from; this.next = k.next; this.art.update(t, k.from, me, L.day, 2);
    const lamps = L.body.lamps, on = this.art.ready && d < 170; if (on !== this.lit) { this.lit = on; if (on) lamps.push(this.art.lamp); else lamps.splice(lamps.indexOf(this.art.lamp), 1); } if (!this.art.ready) return;
    const left = k.next - t, n = Math.pow(saturate(1 - d / 190), 1.5), felt = !c.riding && !!c.walker?.grounded;
    if (left < 7 && !this.warned) { this.warned = true; L.voices.call('hum', Math.min(1, n * 1.4), 1, 0.5, felt); if (c.life && d < 260) { WARN.at = c.life.time.value + left; WARN.x = this.pos.x; WARN.y = this.pos.y; WARN.z = this.pos.z; } if (me && d < 14) L.tell(`blow-${P.kind}`, 'The ground is humming', this.look.hurt ? 'This vent is about to blow. Step back ten metres.' : 'This vent is about to blow. Stand on the chimney if you want to go up.'); }
    if (left > 8 && this.warned) { this.warned = false; this.rode = false; L.voices.call('blow', n, P.kind === 'mud' ? 0.5 : 1, 0.5, felt); }
    if (P.kind === 'smoker' && this.art.blowing > 0.1 && d < 160) L.embers(this.art.lamp.pos, P.speed * this.art.blowing);
    const u = t - k.from; if (me && u >= 0 && u < P.last * 0.6) {
      const q = this.art.seat.local(me, a), r = Math.hypot(q.x, q.z), C = P.chimneys[0]!; if (d < 45 && felt) c.shake(0.05 * (1 - d / 45) * (this.art.blowing > 0 ? 1 : 0) * c.dt * 30);
      if (!this.rode && r < C.r + (this.look.hurt ? 2.2 : 1.1) && q.y < C.h + (this.look.hurt ? 9 : 3)) { this.rode = true; up.copy(me).normalize(); b.copy(me).sub(this.pos).addScaledVector(up, -b.dot(up)); const out = b.lengthSq() > 0.01 ? b.normalize() : b.set(0, 0, 0);
        if (this.look.hurt) { c.hurt(this.look.hurt); c.shove(out.multiplyScalar(6).addScaledVector(up, 5), 0.3); c.say('Scalded', 'Listen for the hum next time, or watch the neighbours.', true); } else { c.shove(out.multiplyScalar(0.8).addScaledVector(up, P.speed * 0.92), 0); c.say('Up you go', `About ${Math.round((P.speed * 0.92) ** 2 / (2 * Math.max(0.3, L.body.def.gravity)))} metres. Your jets will see to the landing.`); } }
    }
  }
  collide(p: V3, r: number) { if (p.distanceToSquared(this.pos) > 900 || !this.art.ready) return; const S = this.art.seat, q = S.local(p, a), C = this.art.plan.chimneys; let hit = false; for (const [i, k] of C.entries()) { const y = q.y - this.art.feet[i]!; if (y > k.h - 0.15 || y < -3) continue; const t = clamp(y / k.h, 0, 1), cx = k.x + Math.cos(k.turn) * k.lean * y, cz = k.z + Math.sin(k.turn) * k.lean * y, R = k.r * (1 - 0.5 * Math.pow(t, 0.75) + 0.35 * Math.pow(1 - t, 5)) + r, dx = q.x - cx, dz = q.z - cz, l = Math.hypot(dx, dz); if (l < R && l > 1e-3) { q.x = cx + (dx / l) * R; q.z = cz + (dz / l) * R; hit = true; } } if (hit) p.copy(S.global(q.x, q.y, q.z, b)); }
  floor(p: V3): number { if (p.distanceToSquared(this.pos) > 900 || !this.art.ready) return -Infinity; const q = this.art.seat.local(p, a); let top = -Infinity; for (const [i, k] of this.art.plan.chimneys.entries()) { const y = this.art.feet[i]! + k.h; if (q.y > y - 0.5 && Math.hypot(q.x - k.x - Math.cos(k.turn) * k.lean * k.h, q.z - k.z - Math.sin(k.turn) * k.lean * k.h) < k.r * 0.62) top = Math.max(top, this.art.seat.h + y); } return top; }
  drop(L: Harsh) { if (this.lit) { const A = L.body.lamps, i = A.indexOf(this.art.lamp); if (i >= 0) A.splice(i, 1); } this.art.dispose(); }
}

class Harsh implements Layer {
  readonly voices: Voices; private puffs: Puffs; private ears = new WeakMap<object, Ears>(); private fed = new WeakMap<object, number>(); private vents: Cells<Vent> | null = null; private epoch: number; private book: Book; private air: boolean; day = 1; private dug: Dug[] = []; private led = new Set<Beastie>(); private beat = { n: 0, last: -9, rest: 0 }; private digs: { w: Beastie; h: Herd; k: Knocks; key: string }[] = []; private tune = 99; private toNote = 0; private shown = 0; private heard: { name: string; pos: V3; until: number } | null = null; private seen = 0;
  constructor(readonly body: PlanetBody, private c: Ctx) {
    this.air = !!body.def.atmosphere; this.voices = new Voices(c.audio, this.air); this.puffs = new Puffs(c.world, body); this.epoch = c.time; const q = c.bag<Partial<Book>>('harshlife', () => ({ got: [], tips: [] })), only = (l: unknown) => (Array.isArray(l) ? l.filter((s): s is string => typeof s === 'string').slice(-MAX) : []); q.got = only(q.got); q.tips = only(q.tips); this.book = q as Book;
    const kind = KIND[body.def.type], R = body.def.radius, T = body.terrain; if (kind && T) this.vents = new Cells<Vent>(R, VENT_CELL, hash32(body.def.seed, 0x7e27), 400, (dir, seed, key) => {
      if (!hasVent(seed)) return null; const r = new Rng(hash32(seed, 0x9b)), e = a.set(0, 1, 0); if (Math.abs(dir.y) > 0.9) e.set(1, 0, 0); e.cross(dir).normalize(); const f = dir.clone().cross(e), E = e.clone(); let best: V3 | null = null, flat = kind === 'mud' ? 0.1 : 0.2;
      for (let i = 0; i < 7; i++) { const x = r.range(-0.36, 0.36) * VENT_CELL, z = r.range(-0.36, 0.36) * VENT_CELL, at = (u: number, v: number) => dir.clone().multiplyScalar(R).addScaledVector(E, x + u).addScaledVector(f, z + v).normalize(), d = at(0, 0), h = body.heightAt(d); if ((kind === 'smoker' && h < 7) || (body.def.ocean && h < 4) || T.urban(d.x, d.y, d.z) > 0) continue; let s = 0; for (const [u, v] of [[11, 0], [-11, 0], [0, 11], [0, -11]] as const) s = Math.max(s, Math.abs(body.heightAt(at(u, v)) - h) / 11); if (s < flat) { flat = s; best = d; } }
      if (!best) return null; const p = best.clone().multiplyScalar(R); for (const s of c.around(900)) if (s.dir.distanceTo(best) * R < s.radius + 45) return null; for (const s of c.steads()) { const l = s.dir.distanceTo(best) * R; if (l > 5000) break; if (l < s.radius + 50) return null; } if (c.parked && c.parked.distanceTo(p.setLength(R + body.heightAt(best))) < 40) return null; return new Vent(key, best, kind, seed, body, c);
    }, (v) => v.drop(this));
  }
  get t() { return this.c.time - this.epoch + 1000; }
  tell(id: string, title: string, sub: string) { if (this.book.tips.includes(id)) return; this.book.tips.push(id); this.c.keep(); this.c.say(title, sub); }
  private keepKey(k: string) { this.book.got.push(k); if (this.book.got.length > MAX) this.book.got.splice(0, this.book.got.length - MAX); this.c.keep(); }
  private mend(n: number) { const K = this.c.armed.kit; K.hull = Math.min(FRAME.hull, K.hull + n); }
  private busy(w: object, secs: number) { const t = this.fed.get(w) ?? -1e9; return this.c.time - t < secs; }

  update(dt: number, c: Ctx) {
    this.c = c; const life = c.life, t = this.t, me = c.feet && !c.room ? c.feet : null; if (c.room) return; this.day = life ? smoothstep(-0.08, 0.2, life.mu) : 1; this.vents?.update(dt, c.near.length() - this.body.def.radius < 2500 + Math.max(0, this.body.heightAt(b.copy(c.near).normalize())) ? c.near : null); if (this.vents) for (const v of this.vents) v.update(t, c, this);
    let huddle = 0, cosy = 0, charge = 0, clean = 0; const felt = !c.riding && !!c.walker?.grounded; if (life) for (const s of life.everyone) {
      if (!(s instanceof Odd) || !s.kin.native) continue; const id = s.kin.id, v = s.kin.voice;
      for (const { S, w, h } of s.heard) {
        let e = this.ears.get(w); if (!e) this.ears.set(w, (e = { falls: S.falls, cries: S.cries, next: c.time + 2 + 14 * S.ph, puff: 0 })); const k = near(w.d, w.s);
        if (S.falls !== e.falls) { e.falls = S.falls; if (!this.air && S.heavy > 0.05 && k > 0.05 && felt) c.audio.thump(k * 0.7 * Math.min(1, S.heavy * (0.4 + w.s * 0.15)), 3 + w.s); }
        if (S.cries !== e.cries) { e.cries = S.cries; this.voices.call(S.cry, k, w.s / s.spec.size, S.ph, felt); this.did(id, S, w, h, s); }
        const every = EVERY[v]; if (every && c.time > e.next && !w.fall) { if (e.next > c.time - 30 && S.mood !== 'asleep') this.voices.call(v, k * 0.8, w.s / s.spec.size, S.ph, felt); e.next = c.time + every * (0.6 + 0.9 * ((S.ph * 17.3 + c.time * 0.37) % 1)) + h.list.length * 0.7; }
        if (w.fall) continue; this.breathe(id, s, w, h, e, dt);
        if (me && w.d < 7) { if (id === 'huddler' && w.d < 2.6) huddle++; else if (id === 'kilnback' && w.d < 2 + w.s) cosy = 1; else if (id === 'heliograph' && w.d < 1.5 + w.s && S.sun.y > 0.02) charge = 1; else if (id === 'potsnail' && w.d < 1.5 + w.s) clean = 1; }
        if (id === 'standin' && w.d < 14 && c.free && c.input.pressed('KeyG')) S.n[62] = 1;
        if (id === 'foilmoth') { const q = S.kept as Leap, p = c.parked && c.parked.distanceToSquared(w.p) < 160 * 160 ? c.parked : me && me.distanceToSquared(w.p) < 90 * 90 ? me : null; if (p) { const W = (q.warm ??= { x: 0, z: 0, r: 0, y: 0 }); W.x = h.x(p); W.z = h.z(p); W.r = p === me ? 3 : c.craft.radius + 2; } else q.warm = null; }
        if (id === 'aerial') { const q = S.kept as Tuned, p = c.parked; if (p && p.distanceToSquared(w.p) < 420 * 420) { const o = (q.to ??= { x: 0, z: 0, r: 0 }); o.x = h.x(p); o.z = h.z(p); o.r = c.craft.radius + 2.2; } else q.to = null; }
      }
    }
    // Company. It mends a person, a little at a time, in whatever way each of them does that.
    if (me && c.free) { const K = c.armed.kit, get = Math.max(huddle >= 3 ? 5 : 0, cosy * 6, clean * 4); if (huddle >= 3) this.tell('huddle', 'They have made room for you', 'It is warm in here. Stay and you will mend.'); if (cosy) this.tell('kiln', 'It is like standing by an oven', 'Stay close and you will mend.'); if (clean) this.tell('pot', 'The air is clean beside the garden', 'Stay close and you will mend.'); if (get && K.hull < FRAME.hull) this.mend(get * dt); if (charge) { this.tell('mirror', 'The mirrors are on you', 'Your shield charges while you stand in the light.'); if (K.shield < K.room) K.shield = Math.min(K.room, K.shield + 12 * dt); } }
    for (let i = this.digs.length - 1; i >= 0; i--) { const { w, h, k, key } = this.digs[i]!; if (!w.fall && this.led.has(w) && (k.go === 1 || k.go === 2)) continue; this.digs.splice(i, 1); this.free(w); if (k.go !== 3) { k.go = 0; continue; } const at = h.dirAt(k.x, k.z, V()); this.dug.push({ hole: null, pos: at.multiplyScalar(this.body.def.radius + this.body.heightAt(at)), key, drunk: hash32(Math.round(h.cx * 10), Math.round(h.cz * 10)) & 0xffff }); c.say('It has dug something up', 'It does not want it. You may.'); }
    if (this.tune < TUNE.length && (this.toNote -= dt) < 0) { c.audio.chime(TUNE[this.tune++]!, 0.4, 0.8); this.toNote = 0.4; }
    for (let i = this.dug.length - 1; i >= 0; i--) { const d = this.dug[i]!; d.hole?.update(t, dt); if (d.pos.distanceTo(c.near) > 700) { d.hole?.dispose(); this.dug.splice(i, 1); } } for (const w of this.led) if (w.fall || w.d > 400) this.free(w);
    if (this.heard && (c.time > this.heard.until || this.heard.pos.distanceTo(c.near) < 60)) this.heard = null; this.puffs.update(t);
  }
  /** Something has just been done that leaves something behind. */
  private did(id: string, S: Stance, w: Beastie, h: Herd, s: Odd) {
    const c = this.c; if (id === 'parasol' && S.cry === 'well') { const k = S.kept as Lead, p = h.dirAt(k.x, k.z, V()), d: Dug = { hole: new Hole(this.body, p, this.body.def.palette.sand), pos: V(), key: `w${Math.round(p.x * 4000)}.${Math.round(p.y * 4000)}.${Math.round(p.z * 4000)}`, drunk: 0 }; d.pos.copy(d.hole!.pos); this.dug.push(d); this.free(w); if (w.d < 60) c.say('Water', `${s.name} has dug down to it. There is enough for both of you.`); }
    if (id === 'duneswim' && w.d < 120) for (let i = 0; i < 9; i++) this.spray(w.p, 1.6 * w.s, 1.3, this.body.def.palette.sand, 2.6);
    if (id === 'smith' && S.cry === 'anvil' && w.d < 55) { up.copy(w.p).normalize(); s.spot(h, w, 1, [0, 0, 0], a); for (let i = 0; i < 5; i++) this.puffs.puff(a, b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6).addScaledVector(up, 2.5), 0.035, -0.7 - Math.random() * 0.5, [1, 0.45, 0.1]); }
    if ((S.cry === 'hiss' || S.cry === 'sizzle') && w.d < 50) for (let i = 0; i < 3; i++) this.spray(w.p, 0.6, 0.5, [0.7, 0.66, 0.62], 1.6);
  }
  embers(p: V3, v: number) { up.copy(p).normalize(); for (let i = 0; i < 2; i++) this.puffs.puff(p, b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4).addScaledVector(up, v * (0.25 + 0.35 * Math.random())), 0.07 + 0.07 * Math.random(), -1.6 - Math.random() * 1.2, [1, 0.4, 0.08]); }
  private spray(p: V3, speed: number, size: number, col: Rgb, life: number) { up.copy(p).normalize(); this.puffs.puff(p, b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(speed).addScaledVector(up, speed * (0.3 + 0.5 * Math.random())), size * (0.7 + 0.6 * Math.random()), life * (0.7 + 0.5 * Math.random()), col); }
  /** Steam out of chimneys, smoke out of a furnace, spores off a whale. */
  private breathe(id: string, s: Odd, w: Beastie, h: Herd, e: Ears, dt: number) {
    if (w.d > 75 || (e.puff -= dt) > 0) return; if (id === 'haycock') { e.puff = 0.5 + 0.5 * Math.random(); const F = flues(s.genes as { flues: number }), f = F[Math.floor(Math.random() * F.length)]!; s.spot(h, w, 0, f, a); this.puffs.puff(a, up.copy(w.p).normalize().multiplyScalar(0.9), 0.16 * w.s, 2.6, [0.9, 0.94, 1]); }
    else if (id === 'kilnback') { e.puff = 0.35 + 0.4 * Math.random(); up.copy(w.p).normalize(); a.copy(w.p).addScaledVector(up, w.s * 1.02); this.puffs.puff(a, b.copy(up).multiplyScalar(1.3), 0.14 * w.s, 3, [0.2, 0.18, 0.17]); if (Math.random() < 0.6) this.puffs.puff(a, b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).addScaledVector(up, 3.4), 0.03, -1.2, [1, 0.4, 0.08]); }
    else if (id === 'ashwing') { e.puff = 0.5 + Math.random(); if (w.lift > 0.5) this.puffs.puff(a.copy(w.p).addScaledVector(up.copy(w.p).normalize(), w.lift), b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.8), 0.028, -1.6, [1, 0.42, 0.1]); }
    else if (id === 'huddler') { e.puff = 3 + 5 * Math.random(); s.spot(h, w, 0, [0, 0.8, 0.2], a); this.puffs.puff(a, up.copy(w.p).normalize().multiplyScalar(0.25), 0.09, 1.5, [0.85, 0.9, 1]); } else e.puff = 9;
  }

  acts(feet: V3): Act[] {
    const o: Act[] = [], c = this.c, life = c.life, t = c.time; if (c.room) return o;
    if (life) for (const s of life.everyone) if (s instanceof Odd && s.kin.native) for (const { S, w, h } of s.heard) {
      if (w.d > 9 + w.s || w.fall) continue; const A = (key: string, label: string, reach: number, hold: number, run: () => void, off: string | null = null, hi = 0.35) => o.push({ key: `${key}${w.ph}`, pos: this.flank(w, h, feet, hi), reach, label, hold, off, do: run });
      const reach = 1.8 + w.s * 0.8; switch (s.kin.id) {
        case 'dewcatcher': if (dewy(S.sun.y) > 0.6 && !this.busy(w, 240)) A('dew', 'Drink from its cup', reach, 0.8, () => { this.fed.set(w, t); this.voices.call('sip', 1); this.mend(40); c.say('Cold, and a little like flint', 'Your hull is mended by 40.'); }, null, 0.9); break;
        case 'haycock': if (!this.busy(w, 300)) A('milk', 'Milk it', reach, 2, () => { this.fed.set(w, t); this.voices.call('sip', 1); this.mend(FRAME.hull); h.calm = Math.max(h.calm ?? 0, 30); c.say('Hot milk', 'It comes out hot. Your hull is as good as new.'); }); S.n[61] = this.busy(w, 300) ? 0 : 1.2; break;
        case 'parasol': { const k = S.kept as Lead; if (k.go === 0 && !this.busy(w, 200) && !h.list.some((q) => this.led.has(q))) A('lead', 'Let it look for water', reach, 0.6, () => { this.fed.set(w, t); this.lowest(h, w, k); k.go = 1; k.t = 6; this.lead(w); S.say('hollow'); c.say('It has caught the smell of water', 'Follow it. It waits if you fall behind.'); }); break; }
        case 'smith': if (S.n[60] === 1 && t > this.beat.rest) A('beat', this.beat.n ? `Strike in time (${this.beat.n} of 6)` : 'Strike in time with them', reach + 1, 0, () => this.strike(h, life.time.value)); break;
        case 'aerial': { const k = S.kept as Tuned; A('radio', 'Play it some music', reach, 0.5, () => this.play(h, k, s), k.song > 0 ? 'It is listening' : null, 0.6); break; }
        case 'sounder': { const k = S.kept as Knocks; if (k.go === 0) A('stamp', 'Knock back, three times', reach + 2, 0.4, () => this.knock(h, w, k, S)); break; }
        case 'rollstone': if (S.n[61] === 1) A('push', 'Give it a push', reach, 1, () => { S.n[62] = 1; this.voices.call('stir', 1); c.say('Off it goes', 'The others have left a gap for it.'); }); break;
      }
    }
    for (const d of this.dug) if (d.pos.distanceTo(feet) < 5) { if (d.hole) o.push({ key: d.key, pos: d.pos, reach: 3, label: 'Drink', hold: 0.6, off: this.c.armed.kit.hull >= FRAME.hull && d.drunk ? 'You have had enough' : null, do: () => { d.drunk++; this.voices.call('sip', 1); this.mend(FRAME.hull); c.say('Sweet water', 'Your hull is as good as new.'); } }); else o.push({ key: d.key, pos: d.pos, reach: 3, label: 'Take what it dug up', hold: 0.8, do: () => { this.dug.splice(this.dug.indexOf(d), 1); this.keepKey(d.key); c.loot({ seed: hash32(this.body.def.seed, d.drunk), tier: 2 }, 'nest', 5, 'Buried a long time'); } }); }
    if (this.vents) for (const v of this.vents) { if (!v.art.ready || v.pos.distanceTo(feet) > 14) continue; const key = `v${this.body.def.seed.toString(36)}.${v.key}`; if (this.book.got.includes(key)) continue; const k = v.art.plan.chimneys[1]!, p = v.art.seat.global(k.x, v.art.feet[1]! + Math.min(1.2, k.h * 0.6), k.z, V()); o.push({ key, pos: p, reach: 1.9 + k.r, label: 'Break off some of the crust', hold: 1.4, off: v.art.blowing > 0.05 ? 'Not while it is blowing' : null, do: () => { this.keepKey(key); c.audio.crack(1, true, 0.5); c.say(v.look.name, c.pack.loot({ items: [{ id: v.look.gift, n: v.look.gift === 'lumen' ? 1 : 3 }], credits: 0, arm: null })); } }); }
    return o;
  }
  /** The side of it that one is standing at; but not its head, which is where it is fed. */
  private flank(w: Beastie, h: Herd, feet: V3, hi: number): V3 { const o = w.p.clone().addScaledVector(up.copy(w.p).normalize(), hi * w.s), x = h.x(feet) - w.x, z = h.z(feet) - w.z, l = Math.hypot(x, z) || 1, S = Math.sin(w.head), C = Math.cos(w.head), front = (x * S + z * C) / l > 0.72, k = front ? 0.3 * w.s : Math.min(l * 0.75, 0.6 * w.s); return front ? o.addScaledVector(h.e, -S * k).addScaledVector(h.n, -C * k) : o.addScaledVector(h.e, (x / l) * k).addScaledVector(h.n, (z / l) * k); }
  private lead(w: Beastie) { w.led = true; w.rein = null; this.led.add(w); }
  private free(w: Beastie) { w.led = false; this.led.delete(w); }
  /** The lowest ground within a short walk: that is where it is. */
  private lowest(h: Herd, w: Beastie, k: { x: number; z: number }) { let lo = Infinity; const e = w.ph * 9; for (let i = 0; i < 14; i++) { const q = e + i * 0.449 * 2, r = 34 + 9 * (i % 4), x = w.x + Math.sin(q) * r, z = w.z + Math.cos(q) * r, g = this.body.heightAt(h.dirAt(x, z, b)); if (this.body.def.ocean && g < 2) continue; if (g < lo) { lo = g; k.x = x; k.z = z; } } }
  private strike(h: Herd, lt: number) {
    const off = offBeat(lt, BEAT / 2), t = this.c.time, B = this.beat; if (t - B.last > 2.4) B.n = 0; B.last = t; if (off < 0.5) { B.n++; this.voices.call('anvil', 1, 1.2, 0.3); this.c.shake(0.05); } else { B.n = 0; this.voices.call('clap', 1); this.c.say('Out of time', 'Strike when one of their heads comes down.'); return; }
    if (B.n >= 6) { B.n = 0; B.rest = t + 90; h.calm = 40; const again = this.busy(h, 600); this.fed.set(h, t); this.c.say('Six in a row', again ? 'They nod. It is the same nod as before, which is the point of it.' : this.c.pack.loot({ items: [{ id: 'iron', n: 4 }, { id: 'titanium', n: 1 }], credits: 0, arm: null }));}
  }
  private play(h: Herd, k: Tuned, s: Odd) {
    const c = this.c; for (const { S, h: o } of s.heard) if (o === h) (S.kept as Tuned).song = 13; k.song = 13; this.tune = 0; const near = c.around(6000).filter((q) => q.dir.distanceTo(a.copy(c.near).normalize()) * this.body.def.radius > 250 && !c.has(q, 'seen')), q = near[this.shown++ % Math.max(1, Math.min(4, near.length))]; this.tell('radio', 'It likes that', 'When it has heard enough it points at the next loudest thing on this world.');
    if (!q) { c.say('It sways, and points straight up', 'Nothing else on this moon is transmitting.'); return; } const pos = q.dir.clone().multiplyScalar(this.body.def.radius + q.h), m = pos.distanceTo(c.near); this.heard = { name: q.name, pos, until: c.time + 240 }; c.say(`It points at ${q.name}`, `${m > 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} metres`} from here. Marked for four minutes.`);
  }
  private knock(h: Herd, w: Beastie, k: Knocks, S: Stance) {
    const c = this.c; this.voices.call('mine', 1); for (const { h: o, S: q } of (h.owner as Odd).heard) if (o === h) (q.kept as Knocks).joy = 5; const key = `c${this.body.def.seed.toString(36)}.${h.key}`; if (this.book.got.includes(key) || this.led.has(w) || this.dug.some((d) => d.key === key)) { c.say('It knocks back', 'Three, then a pause, then three.'); S.say('rap3'); return; }
    this.lowest(h, w, k); k.go = 1; k.t = 5; this.lead(w); S.say('rap2'); c.say('It knows of a hollow', 'Follow it. It waits if you fall behind.'); this.digs.push({ w, h, k, key });
  }

  sights(feet: V3): Sight[] {
    const o: Sight[] = [], c = this.c; for (const w of this.led) if (w.d < 200) o.push({ key: `led${w.ph}`, pos: w.p.clone().addScaledVector(up.copy(w.p).normalize(), w.s * 1.5), label: 'Follow', sub: `${Math.round(w.d)} m`, edge: true }); for (const d of this.dug) if (!d.hole) o.push({ key: d.key, pos: d.pos.clone().addScaledVector(up.copy(d.pos).normalize(), 0.9), label: 'Dug up', sub: `${Math.round(d.pos.distanceTo(feet))} m` });
    if (this.heard) o.push({ key: 'heard', pos: this.heard.pos, label: this.heard.name, sub: `${(this.heard.pos.distanceTo(feet) / 1000).toFixed(1)} km`, edge: true }); if (this.vents && c.time < this.seen) for (const v of this.vents) { const left = v.next - this.t; o.push({ key: `vent${v.key}`, pos: v.art.seat.global(0, 5, 0, V()), label: v.look.name, sub: `${Math.round(v.d)} m, ${v.art.blowing > 0.05 ? 'blowing' : `blows in ${Math.ceil(left)} s`}`, edge: true }); } return o;
  }
  scan(feet: V3): string | null { if (!this.vents) return null; let v: Vent | null = null, d = 620; for (const q of this.vents) { const l = q.pos.distanceTo(feet); if (l < d) { d = l; v = q; } } if (!v) return null; this.seen = this.c.time + 45; return d < 40 ? `${v.look.name}. ${v.look.note}` : `${v.look.name}, ${Math.round(d)} m`; }
  collide(p: V3, r: number) { if (this.vents) for (const v of this.vents) v.collide(p, r); }
  floor(p: V3) { let top = -Infinity; if (this.vents) for (const v of this.vents) top = Math.max(top, v.floor(p)); return top; }
  /** For the script: whatever vents are up. */ get up() { return this.vents ? [...this.vents] : []; }
  dispose() { this.voices.dispose(); this.puffs.dispose(); this.vents?.clear(); for (const d of this.dug) d.hole?.dispose(); this.dug.length = 0; }
}
const layer: WorldLayer = { suits: (d) => !d.rubble && (NATIVE.has(d.type) || d.type in KIND), make: (body, c) => new Harsh(body, c) };
export default layer;
export type { Harsh };
