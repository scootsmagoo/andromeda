import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { COLD, WARM, raise } from '../../render/ruinstone';
import { Chest } from '../../render/ruinworks';
import { hash32 } from '../../core/rng';
import { ITEM } from '../../universe/items';
import { CH } from '../../universe/ruinplan';
import { SAYINGS, ShrinePlan } from '../../universe/shrineplan';
import { FRAME } from '../../universe/smallarms';
import { SITE, Sites, type Site } from '../../universe/sites';
import type { Act, Ctx, Place } from '../field';
import { PLACES } from '.';
import { bless } from './boons';
import { OldStone, downhill, noteOf, patchOf } from './ruin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), q = V();
/** Seconds of standing about that a circle asks for. */
const STILL = 6.5;

/** A small thing to do by the wayside, and a small thing in return. */
export class Shrine extends OldStone {
  plan: ShrinePlan | null = null;
  private box: Chest | null = null;
  done = false;
  private ground: (x: number, z: number) => number = () => 0;
  /** `song`: how far along they are, and what is being played to them. */
  step = 0; private play: { t: number; i: number }[] = []; private rang: number[] = [];
  /** `lamps`: seconds each has left. */
  left: number[] = []; private flames: { pos: V3; rgb: readonly [number, number, number]; reach: number }[] = [];
  /** `circle`: how long they have stood there. */
  still = 0; private lit = 0;
  private met = false; private hum = 2; private glow = 0; private rested = -999; private line: { x: number; z: number } | null = null;
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, downhill(body, site, 14));
    this.clear(0, 0, 13);
    this.done = c.has(site, 'done');
    this.work.add(this.raising());
  }
  private *raising(): Generator<void, void> {
    const g = patchOf(this.seat, 30), s = this.site, c = this.c;
    yield* g.read();
    this.ground = (x, z) => g.at(x, z);
    const p = new ShrinePlan(s.seed, s.name, s.tier, this.ground);
    yield;
    const stone = yield* raise(this.skin, s.seed, p.pieces, this.ground, {});
    for (const l of p.lamps) this.light(l.x, l.y, l.z, l.p, l.r, l.cold);
    if (p.gift === 'relic') { const h = p.heart, out = 2.4; this.box = new Chest(this.skin, s.seed, { x: 0, y: h.y - 1.17, z: h.z + out, r: 0 }); if (c.has(s, 'relic')) this.box.already(); if (this.done) this.rise(1); this.box.group.visible = this.done; this.root.add(this.box.group); }
    this.left = p.spots.map(() => 0); this.rang = p.spots.map(() => 9);
    this.root.add(stone);
    this.rays.floor = (x, y, z) => Math.max(this.ground(x, z), p.stone.floor(x, y, z));
    this.plan = p;
  }
  get ready() { return !!this.plan; }
  private up = 0;
  private rise(k: number) { this.up = k; const b = this.box!; const y = this.plan ? this.plan.heart.y - 0.22 : b.at.y + 0.95; b.at.y = y - 0.95 * (1 - k); b.group.position.y = b.at.y; }

  update(dt: number, c: Ctx) {
    const here = this.begin(dt, c), p = this.plan;
    if (!p || !here) { this.rays.end(dt, this.time); return; }
    const f = this.feet, r = this.rays, G = this.skin.glow, gain = this.skin.gain.value, near = this.near(0, 0, 34), t = this.time, n = this.night;
    if (f && !this.met && Math.hypot(f.x, f.z) < 15) { this.met = true; c.found(this.site, 'by the way'); }
    this.glow = Math.max(0, this.glow - dt * 0.4);
    const beat = 0.82 + 0.18 * Math.sin(t * 1.1), rest = (0.12 + 0.35 * near + 0.45 * n) * beat;
    G[CH.script] = rest + this.glow; G[CH.door] = (this.done ? 0.8 : 0.35 + 0.4 * near) * beat + this.glow;
    if (p.kind === 'song') this.singing(dt, c, G); else if (p.kind === 'lamps') this.burning(dt, c, G, gain); else if (p.kind === 'circle') this.standing(dt, c, G, rest); else G[CH.first] = this.done ? 1.3 : 0.4 + 0.3 * near;
    if (this.box?.group.visible) { if (this.up < 1) { this.rise(Math.min(1, this.up + dt / 2.2)); if (Math.random() < dt * 20) r.puff(1, 0, this.box.at.y + 0.9, this.box.at.z, 0.8, this.haze, { size: 0.4, a: 0.2 }); } this.box.update(dt, t, r, gain); }
    // A thread of light over the top, and moths of a sort.
    const k = p.crown; r.beam(k.x, k.y, k.z, k.x, k.y + 15 + 2 * Math.sin(t * 0.3), k.z, 0.16, COLD, (0.05 + 0.1 * n + this.glow) * gain); r.glow(k.x, k.y, k.z, 0.9, COLD, (0.12 + 0.12 * n + this.glow) * gain);
    if (n > 0.2 && Math.random() < dt * 5 * n) { const A = Math.random() * 6.28, d = 2 + Math.random() * 10, x = Math.cos(A) * d, z = Math.sin(A) * d; r.mote(x, this.ground(x, z) + 0.4 + Math.random() * 2, z, 0.2, 0.15, 0.1, 4, 0.06, COLD, 0.8 * n); }
    for (const l of p.lamps) if (!l.cold) r.glow(l.x, l.y - 0.3, l.z, 0.8 + 0.8 * n, WARM, 0.22 * gain);
    if (this.line) { const L = this.line, y = p.crown.y - 0.4; r.beam(0, y, 0, L.x * 90, y + 7, L.z * 90, 0.12, COLD, (0.35 + 0.15 * Math.sin(t * 3)) * gain); const w = (t * 0.45) % 1; r.glow(L.x * 90 * w, y + 7 * w, L.z * 90 * w, 1.1, COLD, gain); }
    if ((this.hum -= dt) < 0) { this.hum = 7 + Math.random() * 4; if (near > 0.05) c.audio.drone(50 + [0, 3, 7][hash32(this.site.seed, 3) % 3]!, near * (0.35 + 0.35 * n), 6); }
    r.end(dt, t);
  }

  // ---- What each of them wants

  private ring(i: number, loud: number) {
    const p = this.plan!, s = p.spots[i]!, k = i / Math.max(1, p.spots.length - 1);
    this.rang[i] = 0; this.c.audio.chime(noteOf(k) + 7, loud, 1.1); this.rays.ring(s.x, s.y + 0.06, s.z, 1.3, COLD, this.skin.gain.value);
    for (let j = 0; j < 7; j++) this.rays.mote(s.x, s.y + 1.4, s.z, (Math.random() - 0.5) * 1.2, 0.8 + Math.random(), (Math.random() - 0.5) * 1.2, 1.1, 0.09, COLD, this.skin.gain.value);
  }
  private singing(dt: number, c: Ctx, G: Float32Array) {
    const p = this.plan!;
    for (const x of this.play) if ((x.t -= dt) <= 0) this.ring(x.i, Math.max(0.3, this.near(0, 0, 30)));
    this.play = this.play.filter((x) => x.t > 0);
    p.spots.forEach((_, i) => { this.rang[i]! += dt; G[CH.first + i] = 0.22 + 1.7 * Math.exp(-this.rang[i]! * 2.4) + (this.done ? 0.7 : 0); });
    void c;
  }
  private hear() { this.step = 0; this.play = this.plan!.tune.map((i, k) => ({ t: 0.25 + k * 0.62, i })); }
  private sound(i: number) {
    const p = this.plan!, c = this.c;
    this.play = []; this.ring(i, 1);
    if (this.done) return;
    if (p.tune[this.step] !== i) { this.step = p.tune[0] === i ? 1 : 0; c.audio.deny(); return; }
    if (++this.step === p.tune.length) this.finish();
  }
  private burning(dt: number, c: Ctx, G: Float32Array, gain: number) {
    const p = this.plan!;
    p.spots.forEach((s, i) => {
      if (!this.done && this.left[i]! > 0 && (this.left[i]! -= dt) <= 0) { this.left[i] = 0; c.audio.chime(45, this.near(s.x, s.z, 30) * 0.7, 0.5); this.rays.puff(4, s.x, s.y + 1.7, s.z, 0.15, [0.08, 0.08, 0.085], { up: 1.1, size: 0.3 }); this.wicks(); }
      const k = this.done ? 1 : this.left[i]! / p.burn; G[CH.first + i] = k > 0 ? 0.35 + 1.3 * k : 0.1;
      if (k <= 0) return;
      // How high it burns is how long it has.
const h = 0.3 + 0.7 * k, b = s.y + 1.72;
      this.rays.glow(s.x, b + 0.1, s.z, 1.3 * h + 0.4, WARM, 0.35 * gain);
      for (let q = 0; q < 4; q++) { const u = (this.time * 1.9 + q / 4 + i * 0.37) % 1, w = Math.sin(this.time * 9 + q * 2 + i) * 0.05 * u; this.rays.glow(s.x + w, b + u * 0.75 * h, s.z + w * 0.7, 0.34 * h * (1 - u * 0.75), q & 1 ? WARM : [1, 0.42, 0.12], 2.6 * (1 - u * u) * gain); }
      if (Math.random() < dt * 1.5) this.rays.mote(s.x, b + 0.3, s.z, 0.1, 0.9, 0.05, 1.2, 0.03, WARM, 3);
    });
  }
  /** Lamps that are lit light the ground. */
  private wicks() {
    const L = this.body.lamps; for (const f of this.flames) { const i = L.indexOf(f); if (i >= 0) L.splice(i, 1); } this.flames = [];
    this.plan!.spots.forEach((s, i) => { if (this.done || this.left[i]! > 0) { const f = { pos: this.at(s.x, s.y + 2.2, s.z), rgb: [6, 3.7, 1.7] as const, reach: 11 }; this.flames.push(f); L.push(f); } });
  }
  private kindle(i: number) {
    const s = this.plan!.spots[i]!; this.left[i] = this.plan!.burn; this.c.audio.chime(noteOf(this.left.filter((l) => l > 0).length / this.left.length), 0.9); this.rays.sparks(10, s.x, s.y + 1.7, s.z, 1.6, WARM, 1.6); this.wicks();
    if (this.left.every((l) => l > 0)) this.finish();
  }
  private standing(dt: number, c: Ctx, G: Float32Array, rest: number) {
    const p = this.plan!, f = this.feet, N = p.spots.length, on = !!f && Math.hypot(f.x, f.z) < 1.5 && !this.done && f.y < p.heart.y + 1, calm = on && (c.walker?.speed ?? 9) < 0.5;
    this.still = calm ? this.still + dt : Math.max(0, this.still - dt * 2);
    const k = this.done ? N : Math.min(N, Math.floor((this.still / STILL) * (N + 0.99)));
    if (k > this.lit) { const s = p.spots[k - 1]!; c.audio.chime(noteOf((k - 1) / (N - 1)) + (k > 5 ? 5 : 0), 0.7); this.rays.beam(s.x, s.y + 1.6, s.z, 0, p.heart.y + 1, 0, 0.05, COLD, 1); }
    this.lit = k;
    for (let i = 0; i < N; i++) { G[CH.first + i] = i < k ? 1.5 : rest; if (i < k && !this.done) { const s = p.spots[i]!; this.rays.beam(s.x * 0.95, s.y + 1.8, s.z * 0.95, 0, p.heart.y + 0.25, 0, 0.05, COLD, 0.35 * this.skin.gain.value); } }
    if (this.still >= STILL) this.finish();
  }
  /** What to leave in the bowl: the least of what they have, since it is the walk that counts. */
  private spare(): string | null { return Object.keys(this.c.pack.all).filter((id) => this.c.pack.count(id) > 0 && ['relic', 'ore', 'living', 'data'].includes(ITEM[id]?.kind ?? '')).sort((x, y) => ITEM[x]!.worth - ITEM[y]!.worth)[0] ?? null; }

  // ---- What they get for it

  private finish() {
    const c = this.c, p = this.plan!, s = this.site;
    if (this.done) return;
    this.done = true; this.glow = 1.6; c.done(s, 'done');
    if (p.kind === 'lamps') this.wicks();
    c.audio.discover(); c.shake(0.12);
    for (let i = 0; i < 40; i++) { const A = Math.random() * 6.28, d = Math.random() * 7; this.rays.mote(Math.cos(A) * d, p.Y + 0.2, Math.sin(A) * d, 0, 1 + Math.random() * 2, 0, 2 + Math.random() * 1.5, 0.12, COLD, 2 * this.skin.gain.value); }
    c.armed.kit.hull = FRAME.hull; c.armed.kit.shield = FRAME.shield;
    let gift = p.gift;
    if (gift === 'point' && !this.point()) gift = 'light';
    if (gift === 'light' || gift === 'ward') bless(c, gift);
    if (gift === 'relic' && this.box) { this.box.group.visible = true; this.rise(0); c.audio.grind(0.8, 2.2); }
    c.read(...SAYINGS[hash32(s.seed, 0x5a) % SAYINGS.length]!);
  }
  /** Shows where something better is: the best of what is within a walk or a short hop and has not been seen. */
  private point(): boolean {
    const c = this.c, R = this.body.def.radius, all = new Sites(this.body.terrain!, Object.keys(PLACES) as Site['kind'][]).around(this.site.dir, 8000).filter((x) => x.id !== this.site.id && !c.has(x, 'seen') && !c.has(x, 'been')).map((x) => ({ x, d: x.dir.distanceTo(this.site.dir) * R })).sort((m, n) => n.x.tier * 3000 - n.d - (m.x.tier * 3000 - m.d));
    const best = all[0];
    if (!best) return false;
    c.done(best.x, 'seen');
    this.seat.local(q.copy(best.x.dir).multiplyScalar(R + best.x.h), a); const l = Math.hypot(a.x, a.z); this.line = { x: a.x / l, z: a.z / l };
    c.say(best.x.name, `${SITE[best.x.kind].hint}, ${(best.d / 1000).toFixed(1)} km, the way the light goes`);
    return true;
  }

  acts(): Act[] {
    const p = this.plan, f = this.feet, c = this.c, out: Act[] = [];
    if (!p || !f || Math.hypot(f.x, f.z) > 20) return out;
    const spot = (key: string, i: number, reach: number, label: string, go: () => void) => { const s = p.spots[i]!; out.push({ key, pos: this.at(s.x, s.y, s.z), reach, label, do: go }); };
    if (p.kind === 'song') { p.spots.forEach((_, i) => spot(`ring${i}`, i, 2.1, 'Strike the stone', () => this.sound(i))); if (!this.done) out.push({ key: 'hear', pos: this.at(0, p.heart.y, 0), reach: 2.2, label: 'Ask how it goes', do: () => this.hear() }); }
    if (p.kind === 'lamps' && !this.done) p.spots.forEach((_, i) => { if (this.left[i]! <= 0) spot(`wick${i}`, i, 2.2, 'Light the lamp', () => this.kindle(i)); });
    const h = this.at(p.heart.x, p.heart.y, p.heart.z);
    if (p.kind === 'bowl') {
      if (!this.done) { const id = this.spare(); out.push({ key: 'give', pos: h, reach: 1.9, label: id ? `Leave ${ITEM[id]!.name.toLowerCase()} in the bowl` : 'Leave something in the bowl', hold: id ? 0.8 : undefined, off: id ? null : 'You have nothing to leave. It does not want money', do: () => { if (id && c.pack.take(id)) this.finish(); } }); }
      else if (this.time - this.rested > 90 && (c.armed.kit.hull < FRAME.hull || c.armed.kit.shield < FRAME.shield)) out.push({ key: 'rest', pos: h, reach: 1.9, label: 'Rest here a moment', hold: 1.5, do: () => { this.rested = this.time; c.armed.kit.hull = FRAME.hull; c.armed.kit.shield = FRAME.shield; c.audio.chime(62, 0.8, 1.6); c.say('Mended', 'It was only ever a matter of sitting down'); } });
    }
    if (this.box && this.up >= 1 && !this.box.open) out.push({ key: 'relic', pos: this.at(this.box.at.x, this.box.at.y, this.box.at.z), reach: 2.4, label: 'Open the box', hold: 0.7, do: () => { this.box!.open = true; c.done(this.site, 'relic'); c.audio.grind(0.5, 0.8); c.loot(this.site, 'relic', 1, 'Under the stone'); } });
    return out;
  }

  private in(p: V3): V3 | null { return this.plan && p.distanceToSquared(this.seat.origin) < 40 * 40 ? this.seat.local(p, a) : null; }
  collide(p: V3, r: number) { const l = this.in(p); if (!l) return; const y = l.y; if (this.plan!.stone.collide(l, r)) this.seat.global(l.x, y, l.z, p); }
  floor(p: V3) { const l = this.in(p); return l ? this.site.h + this.plan!.stone.floor(l.x, l.y, l.z) : -Infinity; }
  ceiling(p: V3) { const l = this.in(p); return l ? this.site.h + this.plan!.stone.ceiling(l.x, l.y, l.z) : Infinity; }
  blocked(p: V3) { const l = this.in(p); return !!l && this.plan!.stone.blocked(l.x, l.y, l.z, 0.12); }
  override dispose() { const L = this.body.lamps; for (const f of this.flames) { const i = L.indexOf(f); if (i >= 0) L.splice(i, 1); } super.dispose(); this.box?.dispose(); }
}
export const shrine = (site: Site, body: PlanetBody, c: Ctx): Place => new Shrine(site, body, c);
