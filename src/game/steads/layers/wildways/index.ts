import * as THREE from 'three';
import { TAU, clamp, damp, saturate } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import type { Life } from '../../../../render/life';
import { Flyers, type Bird, type Flock } from '../../../../render/life-air';
import { awake, turnTo } from '../../../../render/life-core';
import { Ground, type Beastie, type Herd, type Rein } from '../../../../render/life-ground';
import type { PlanetBody } from '../../../../render/planet';
import { Eyes, Prints, type Print } from '../../../../render/steads/lair-wild';
import { Trail, about, drinks, notices, straggler, toward, trek } from '../../../../universe/lair-wild';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { season } from '../../economy';
import type { WorldLayer } from '../../kit';
import { ALARMS } from './alarm';

type V3 = THREE.Vector3; const V = () => new THREE.Vector3(), p0 = V(), p1 = V(), p2 = V(), up = V();
const YOUNG = 0.7, SOUND = 340, MOST = 36;
/** What is known of one group between two thoughts about it. */
interface Clan { h: Herd; g: Ground; at: number; reins: Map<Beastie, Rein>; watch: Beastie | null; till: number; out: number; cried: number; fled: boolean; shy: number; drank: boolean; probe: number; way: number | null; prey: { h: Herd; w: Beastie } | null; was: string; feed: { w: Beastie; h: Herd; t: number } | null; play: { w: Beastie; m: Beastie; t: number } | null }
interface Bout { k: Clan; a: Beastie; b: Beastie; t: number; kind: 0 | 1; hit: boolean; n: number }
interface Shadow { k: Clan; w: Beastie; t: number; still: number; trust: number; met: boolean; seen: number }

/**
 * How the animals of a world get on with one another when nobody is hunting the player: somebody keeps watch, the young keep close, hunters
 * hunt and then eat, birds find what is left, whole herds walk with the year, everybody runs from what is big, and one of them wants to
 * know what you are. It only ever asks of `Ground` what its own rules allow (a mood, somewhere to go, a rein), and leaves anyone alone who
 * is somebody's pet or has a quarrel with the player: game/fauna.ts has those.
 */
class Wildways implements Layer {
  private clans = new Map<Herd, Clan>(); private list: Clan[] = []; private turn = 0; private asked = 0; private t = 0; private rng: Rng; private c!: Ctx; private life!: Life;
  private later: { k: Clan; at: V3; t: number }[] = []; private bout: Bout | null = null; private shadow: Shadow | null = null; private curious = 25; private hunted = -90; private told = new Set<string>();
  private birds: { f: Flyers; b: Bird; q: NonNullable<Bird['stoop']>; k: Flock }[] = []; private dead: { h: Herd; w: Beastie } | null = null; private sky = 0;
  private prints: Prints | null = null; private eyes: Eyes | null = null; private trail: { k: Clan; way: Trail; lo: number; hi: number; kind: Print } | null = null; private sought = 0; private steps = new WeakMap<Beastie, number>(); private mark: { k: Clan; till: number } | null = null;
  private mover: Ground | null = null; private calls = 0; private callAt = 0; private was = 1;
  /** Milliseconds a frame, on average, and the worst lately: for the test page. */ ms = 0; worst = 0;
  constructor(private body: PlanetBody) { this.rng = new Rng(hash32(body.def.seed, 0x31d)); }

  update(dt: number, c: Ctx) {
    this.c = c; const life = c.life; if (!life || c.room || !(dt > 0)) return; if (this.life !== life) { this.forget(); this.life = life; }
    const t0 = performance.now(); this.looks = 7; this.t += dt; dt = Math.min(dt, 0.1);
    if (c.near.length() - this.body.def.radius > 2500) { if (this.list.length) this.forget(); ALARMS.length = 0; return; }
    if ((this.asked -= dt) < 0) { this.asked = 1; this.census(); }
    this.alarms(dt);
    if (this.list.length) { const k = this.list[this.turn++ % this.list.length]!; if (this.t - k.at > 0.12) { const d = Math.min(this.t - k.at, 1); k.at = this.t; this.mind(k, d); } }
    this.spar(dt); this.follow(dt); this.wheel(dt); this.tracks(); this.glint(); this.chorus(dt);
    const ms = performance.now() - t0; this.ms += (ms - this.ms) * 0.02; this.worst = Math.max(this.worst * 0.999, ms);
  }

  /** So many looks at the ground a frame, and no more: `Life` has spent its own by the time this comes round. */
  private looks = 0; private high(d: V3) { this.looks--; return this.body.heightAt(d); }

  // ---- Who there is

  private census() {
    const life = this.life, seen = new Set<Herd>(), me = this.c.near, near: { h: Herd; s: Ground; d: number }[] = [];
    // A full world has hundreds of groups in it. The nearest few dozen are the ones anybody will see, and hunters and big herds can be seen from further off.
    for (const s of life.everyone) if (s instanceof Ground) for (const h of s.herds) { if (!h.list.length) continue; const d = Math.hypot(h.x(me) - h.cx, h.z(me) - h.cz) * (this.clans.has(h) ? 0.85 : 1) * (s.spec.hunts ? 0.5 : s === this.mover ? 0.6 : s.spec.size < 0.5 ? 1.8 : 1); if (d < 450) near.push({ h, s, d }); }
    near.sort((a, b) => a.d - b.d); if (near.length > MOST) near.length = MOST;
    for (const { h, s } of near) { seen.add(h);
      if (!this.clans.has(h)) { const k: Clan = { h, g: s, at: this.t, reins: new Map(), watch: null, till: 0, out: 0, cried: -99, fled: false, shy: 0, drank: false, probe: 0, way: null, prey: null, was: h.mood, feed: null, play: null }; this.clans.set(h, k); }
    }
    for (const [h, k] of this.clans) if (!seen.has(h)) { this.free(k); this.clans.delete(h); if (this.trail?.k === k) this.trail = null; if (this.mark?.k === k) this.mark = null; if (this.shadow?.k === k) this.shadow = null; if (this.bout?.k === k) this.bout = null; }
    this.list = [...this.clans.values()];
    // One kind walks with the year, and it is always the same one.
    this.mover = life.grazers.find((g) => g.spec.plan === 'herd' && g.spec.group[1] >= 5 && g.spec.hours !== 'night' && !g.spec.nature?.bold) ?? null;
  }
  private forget() { for (const k of this.clans.values()) this.free(k); this.clans.clear(); this.list = []; this.bout = null; this.shadow = null; this.trail = null; this.mark = null; this.later = []; for (const x of this.birds) if (x.b.stoop === x.q) x.b.stoop = null; this.birds = []; this.dead = null; }
  /** Asks for somebody's attention. Null if somebody else has it. */
  private take(k: Clan, w: Beastie): Rein | null {
    const had = k.reins.get(w); if (had) return w.rein === had ? had : (k.reins.delete(w), null);
    if (w.rein || w.fall) return null; const r: Rein = { dx: Math.sin(w.head), dz: Math.cos(w.head), want: 0, down: 0, crouch: 0, look: 0, up: 0 }; k.reins.set(w, r); w.rein = r; return r;
  }
  private drop(k: Clan, w: Beastie) { const r = k.reins.get(w); if (r && w.rein === r) { w.rein = null; if (!w.fall) w.tip = 0; } k.reins.delete(w); }
  private free(k: Clan) { for (const w of [...k.reins.keys()]) this.drop(k, w); k.watch = null; k.play = null; k.feed = null; if (this.bout?.k === k) this.bout = null; if (this.shadow?.k === k) this.shadow = null; }
  private grown(k: Clan) { const s = k.g.spec.size * YOUNG; return k.h.list.filter((w) => w.s >= s && !w.fall); }
  private loud(p: V3, far = 90) { return saturate(1.05 - p.distanceTo(this.c.near) / far); }
  private spoke = -60;
  private once(key: string, t: string, s: string) { if (this.told.has(key) || !this.c.free || this.t - this.spoke < 75) return; /* One at a time: what is missed now will happen again. */ this.spoke = this.t; this.told.add(key); this.c.say(t, s); }

  // ---- One group, a few times a second

  private mind(k: Clan, dt: number) {
    const { h, g } = k; if (!h.list.length) return; if (h.hot) { if (k.reins.size) this.free(k); k.was = 'hot'; return; }
    k.shy = Math.max(0, k.shy - dt);
    if (h.mood === 'flee') { if (!k.fled) { k.fled = true; this.free(k); this.spread(k); } return; } k.fled = false;
    if (g.spec.hunts) this.pack(k, dt); else this.peace(k, dt);
    k.was = h.mood;
  }
  /** Fright is catching. */
  private spread(k: Clan) {
    h2(k, p0); k.shy = 40;
    for (const o of this.list) { if (o === k || o.g.spec.hunts || o.shy > 0 || o.h.hot || o.h.mood === 'flee') continue; const d = h2(o, p1).distanceTo(p0); if (d > 130) continue; o.shy = 40; if (this.rng.next() < 0.75 - d / 260) this.later.push({ k: o, at: p0.clone(), t: 0.4 + d / 60 }); else this.heads(o); }
    for (const s of this.life.everyone) if (s instanceof Flyers) s.startle(p0, 45);
  }
  private heads(k: Clan) { for (const w of k.h.list) { w.busy = false; w.next = Math.max(w.next, 3 + w.ph * 3); } }

  private peace(k: Clan, dt: number) {
    const { h, g } = k, life = this.life, big = this.grown(k), still = h.mood === 'graze' || h.mood === 'drink', S = g.spec.size, me = this.c.near;
    if (!big.length || h.mood === 'charge' || h.mood === 'visit') { if (k.reins.size) this.free(k); return; }
    // The young keep close to somebody, and on the far side of her from you.
    if (h.mood === 'graze' && h.list.length > big.length) { let i = 0; for (const w of h.list) { if (w.s >= S * YOUNG || w.fall) continue; const m = big[i++ % big.length]!, r = 0.5 + (m.s + w.s) * (0.35 + g.spec.g.T * 0.3), a = h.d < g.spec.shy * 4 ? Math.atan2(m.x - h.x(me), m.z - h.z(me)) + (w.ph - 0.5) : w.ph * TAU + this.t * 0.03; w.ox = m.x + Math.sin(a) * r - h.gx; w.oz = m.z + Math.cos(a) * r - h.gz; w.next = Math.max(w.next, 3); if (!k.play && h.d > g.spec.shy * 2 && awake(g.hours, life.mu) > 0.5 && this.rng.chance(dt / 45)) k.play = { w, m, t: 4 + w.ph * 5 }; } }
    if (k.play) this.romp(k, dt);
    // Season by season, the whole of them.
    if (this.walks(k) && h.mood === 'graze' && this.trekking(k)) { if (k.watch) { this.drop(k, k.watch); k.watch = null; } return; }
    this.thirst(k);
    if (!still || big.length < 3 || h.list.length < 4) { if (k.watch) { this.drop(k, k.watch); k.watch = null; } return; }
    // Somebody always has the watch.
    if (!k.watch || !h.list.includes(k.watch) || k.watch.fall || this.t > k.till) {
      const old = k.watch; if (old) this.drop(k, old); k.out = this.rng.range(0, TAU); k.till = this.t + this.rng.range(35, 60); let best = -1e9; k.watch = null;
      for (const w of big) { if (w === old || k.reins.has(w) || w.rein) continue; const q = (w.x - h.cx) * Math.sin(k.out) + (w.z - h.cz) * Math.cos(k.out) + w.ph; if (q > best) { best = q; k.watch = w; } }
    }
    const w = k.watch; if (!w) return; const r = this.take(k, w); if (!r) { k.watch = null; return; }
    let wide = 0; for (const q of h.list) if (q !== w) wide = Math.max(wide, Math.hypot(q.x - h.cx, q.z - h.cz)); wide = Math.min(wide, 9 + S * 5) + 2 + S * 1.4;
    const tx = h.cx + Math.sin(k.out) * wide - w.x, tz = h.cz + Math.cos(k.out) * wide - w.z, tl = Math.hypot(tx, tz);
    if (tl > 1.5 + S && h.mood !== 'drink') { r.dx = tx / tl; r.dz = tz / tl; r.want = g.pace * 0.8; r.up = 0.3; r.look = 0; r.down = 0; return; }
    const look = Math.sin(this.t * 0.45 + w.ph * 9) * 1.15; r.dx = Math.sin(k.out); r.dz = Math.cos(k.out); r.want = 0.012 * g.pace; r.up = 0.95; r.look = look; r.down = 0;
    if (this.t - k.cried < 14) { r.up = 1; return; }
    // You, and what it thinks of that.
    const see = (x: number, z: number) => { const d = Math.hypot(x - w.x, z - w.z); return { d, off: turnTo(w.head + w.yaw, Math.atan2(x - w.x, z - w.z)) }; }, dark = life.mu < -0.05;
    if (this.c.feet && !(h.calm && h.calm > 0)) { const s = see(h.x(me), h.z(me)); if (s.d < g.spec.shy * 3 + 12 && this.rng.chance(notices(s.d, s.off, 0, dark) * dt)) { this.cry(k, w); r.look = clamp(s.off + w.yaw, -1.2, 1.2); this.once('look', `One of the ${g.name} keeps watch`, 'It has seen you, and told the others. Walk slowly and they will stay.'); return; } }
    for (const q of life.hunters) { if (q.h.mood !== 'stalk' && q.h.mood !== 'chase') continue; const s = see(h.x(q.w.p), h.z(q.w.p)); if (s.d < 100 && this.rng.chance(notices(s.d, s.off, q.h.mood === 'stalk' ? 0.35 + q.w.crouch * 1.4 : 0, dark) * dt * 0.8)) { this.cry(k, w); k.shy = 0; g.bolt(h, q.w.p, 8); return; } }
  }
  private cry(k: Clan, w: Beastie) { k.cried = this.t; this.heads(k); this.c.audio.steed('call', this.loud(w.p, 150), w.s, k.g.spec.seed); w.flinch = Math.max(w.flinch, 0.4); }
  /** Round and round its mother, for no reason. */
  private romp(k: Clan, dt: number) {
    const P = k.play!, { h, g } = k, r = this.take(k, P.w); P.t -= dt;
    if (!r || P.t < 0 || !h.list.includes(P.m) || h.mood !== 'graze' || h.d < g.spec.shy) { this.drop(k, P.w); k.play = null; return; }
    const x = P.w.x - P.m.x, z = P.w.z - P.m.z, l = Math.hypot(x, z) || 1, R = 1.5 + P.m.s * 2.2, s = P.w.ph > 0.5 ? 1 : -1, o = clamp((R - l) / R, -1, 1); r.dx = x / l * o + z / l * s; r.dz = z / l * o - x / l * s; r.want = g.pace * (1.6 + 1.2 * Math.sin(this.t * 2 + P.w.ph * 9)); r.up = 0.5; r.down = 0;
  }

  /** Spring to the pole and autumn back again, in a line, those who know the way in front. */
  private walks(k: Clan) { return k.g === this.mover && this.life.mu > 0.02 && !k.h.nearCity && (k.way === null ? trek(season(this.c, this.body, k.h.dir), 1, 0) !== null : Number.isFinite(k.way)); }
  private trekking(k: Clan): boolean {
    const { h, g } = k, life = this.life, y = h.dir.y; if (h.nearCity) return false;
    if (k.way === null) { const b = trek(season(this.c, this.body, h.dir), y, this.body.def.seed); if (b === null) return false; k.way = b; }
    if (!Number.isFinite(k.way)) return false;
    const ax = Math.sin(k.way), az = Math.cos(k.way), on = h.cx * ax + h.cz * az, far = g.size * 1.15;
    if (this.looks > 1) { h.dirAt(h.cx + ax * 45, h.cz + az * 45, p0); const a = this.high(p0); if ((life.sea && a < 1.5) || Math.abs(a - h.list[0]!.h0) > 26 || life.stand(p0) > 0.75) k.way += 0.5; }
    if (on > far) {
      // Out of sight at one end of the world, and in at the other.
      if (h.d < g.range * 1.02) { k.way = NaN; return false; }
      const sx = -ax * far * 1.9, sz = -az * far * 1.9, q = Math.hypot(h.cx + sx - h.x(this.c.near), h.cz + sz - h.z(this.c.near)); h.dirAt(h.cx + sx, h.cz + sz, p0); if (q < g.range * 1.02 || (life.sea && this.high(p0) < 2)) { k.way = NaN; return false; }
      for (const w of h.list) { w.x += sx; w.z += sz; w.seen = false; } h.cx += sx; h.cz += sz;
    }
    const gap = 1.2 + g.spec.size * 1.7; h.gx = h.cx + ax * g.size * 0.4; h.gz = h.cz + az * g.size * 0.4; h.until = 8; h.mood = 'graze';
    h.list.forEach((w, i) => { if (w.s < g.spec.size * YOUNG) return; const b = (h.list.length / 2 - i) * gap, s = (w.ph - 0.5) * 2.2 * gap; w.ox = ax * b + az * s; w.oz = az * b - ax * s; w.next = 5; w.busy = false; }); return true;
  }
  /** At first light and last, water, if there is any that one could walk to. */
  private thirst(k: Clan) {
    const { h, g } = k, life = this.life; if (!drinks(life.mu)) { k.drank = false; k.probe = 0; return; }
    if (k.drank || !life.sea || h.mood !== 'graze' || h.hot || g.spec.habitat === 'shore' || h.list[0]!.h0 > 60 || this.looks < 1) return;
    if (k.probe >= 27) { k.drank = true; return; }
    const a = (k.probe % 9) * 0.698 + h.list[0]!.ph * TAU, r = g.size * [0.35, 0.65, 1][Math.floor(k.probe / 9)]!, x = h.cx + Math.sin(a) * r, z = h.cz + Math.cos(a) * r; k.probe++;
    if (this.high(h.dirAt(x, z, p0)) > 0.2) return; let lo = 0, hi = 1; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (this.high(h.dirAt(h.cx + (x - h.cx) * m, h.cz + (z - h.cz) * m, p0)) > 0.12) lo = m; else hi = m; }
    h.gx = h.cx + (x - h.cx) * lo; h.gz = h.cz + (z - h.cz) * lo; h.tx = x; h.tz = z; h.mood = 'drink'; h.until = clamp((r * lo) / (g.pace * 0.9) + 45, 50, 420); k.drank = true;
  }

  // ---- Hunters

  private pack(k: Clan, dt: number) {
    const { h, g } = k, c = this.c, big = this.grown(k); if (k.feed) return this.feast(k, dt);
    if (h.mood === 'stalk' && h.prey) {
      const P = h.prey; if (P.w.s < P.h.owner.spec.size * YOUNG) { const i = straggler(P.h.list, P.h.owner.spec.size); if (i < 0) { h.mood = 'graze'; h.prey = null; h.until = 12; return; } P.w = P.h.list[i]!; }
      // One straight at them, and the others round the sides.
      if (k.was !== 'stalk') { this.hunted = this.t; const dx = h.x(P.w.p) - h.cx, dz = h.z(P.w.p) - h.cz, l = Math.hypot(dx, dz) || 1, s = Math.min(24, l * 0.45); big.forEach((w, i) => { const q = i ? (i % 2 ? s : -s) : 0; w.ox = (dz / l) * q; w.oz = (-dx / l) * q; }); }
      k.prey = P; if (h.d < 200 && h.d > 15) this.once('hunt', `The ${g.name} are hunting`, `${name(P.h)}, ${toward(h.x(P.w.p) - h.x(c.near), h.z(P.w.p) - h.z(c.near))} of you. Keep still and you can watch.`); return;
    }
    if (h.mood === 'chase') { if (k.was === 'stalk') for (const w of h.list) { w.ox *= 0.25; w.oz *= 0.25; } if (h.prey) { if (h.prey.w.s < h.prey.h.owner.spec.size * YOUNG) { const i = straggler(h.prey.h.list, h.prey.h.owner.spec.size); if (i >= 0) h.prey.w = h.prey.h.list[i]!; else { h.mood = 'pant'; h.until = 12; h.prey = null; return; } } k.prey = h.prey; } return; }
    if (k.prey) { const P = k.prey; k.prey = null; if (P.h.fallen.includes(P.w)) { k.feed = { w: P.w, h: P.h, t: 0 }; h.tired = 60; if (h.d < 260) { this.c.audio.beast('roar', this.loud(P.w.p, 220), g.spec.size); this.once('kill', `The ${g.name} have made a kill`, 'They will not want company for a while.'); } return; } }
    // If nothing much has happened lately, something does, where it can be seen.
    if (this.t - this.hunted > 150 && c.feet && !c.riding && h.d > 30 && h.d < 420 && (h.mood === 'graze' || h.mood === 'rest') && h.tired <= 0 && awake(g.hours, this.life.mu) > 0.4 && big.length) {
      let best = 230, got: Clan | null = null; for (const o of this.list) { const s = o.g.spec; if (s.hunts || o.h.mood === 'flee' || o.h.hot || o.h.list.length < 2 || s.size * s.g.hip > g.spec.hunts || s.size < g.spec.size * 0.25) continue; const d = Math.hypot(h.x(o.h.o) + o.h.cx - h.cx, h.z(o.h.o) + o.h.cz - h.cz); if (d > 24 && d < best) { best = d; got = o; } }
      this.hunted = this.t - 130; if (got) { const i = straggler(got.h.list, got.g.spec.size); if (i >= 0 && got.h.list[i]!.seen) { h.prey = { h: got.h, w: got.h.list[i]! }; h.mood = 'stalk'; h.until = 150; k.was = 'graze'; } }
    }
  }
  /** Dinner, in order of who is who, and one of them looking up. */
  private feast(k: Clan, dt: number) {
    const { h, g } = k, F = k.feed!, W = F.w; F.t += dt; const end = F.t > 48 || !F.h.fallen.includes(W) || h.mood === 'flee';
    if (end) { k.feed = null; for (const w of [...k.reins.keys()]) this.drop(k, w); const a = this.rng.range(0, TAU); h.gx = h.cx + Math.sin(a) * 60; h.gz = h.cz + Math.cos(a) * 60; h.mood = 'graze'; h.until = 40; h.tired = 90; return; }
    h.mood = 'graze'; h.until = 6; const x = h.x(W.p), z = h.z(W.p); h.gx = x; h.gz = z; let i = 0;
    for (const w of h.list) { const r = this.take(k, w), n = i++; if (!r) continue; const a = (n / h.list.length) * TAU + W.ph * 6, R = W.s * 0.45 + w.s * (0.3 + g.spec.g.T * 0.5), dx = x + Math.sin(a) * R - w.x, dz = z + Math.cos(a) * R - w.z, l = Math.hypot(dx, dz);
      if (l > 0.5 + w.s * 0.5) { r.dx = dx / l; r.dz = dz / l; r.want = g.pace * (l > 12 ? 2.4 : 1); r.down = 0; r.up = 0; continue; }
      const f = Math.hypot(x - w.x, z - w.z) || 1, guard = h.list.length > 1 && (Math.floor(F.t / 9) + n) % h.list.length === 0, tug = Math.sin(this.t * 2.1 + w.ph * 30); r.dx = (x - w.x) / f; r.dz = (z - w.z) / f; r.want = Math.abs(turnTo(w.head, Math.atan2(r.dx, r.dz))) > 0.3 ? 0.03 * g.pace : 0; r.down = guard ? 0 : 1; r.up = guard ? 0.9 : 0; r.look = guard ? Math.sin(this.t * 0.8) * 1.1 : 0; if (!guard && tug > 0.93) { w.flinch = Math.max(w.flinch, 0.22); W.flinch = 0.2; } }
  }

  // ---- Two of them with something to settle, or something else in mind

  private spar(dt: number) {
    const B = this.bout, life = this.life;
    if (!B) {
      if (!this.list.length || !this.rng.chance(dt / 26)) return; const k = this.list[Math.floor(this.rng.next() * this.list.length)]!, { h, g } = k, spring = season(this.c, this.body, h.dir) === 'spring';
      if (g.spec.hunts || h.hot || h.mood !== 'graze' || h.d > 220 || h.d < g.spec.shy * 1.3 || g.spec.size < 0.5 || g.spec.g.leg === 'arch' || awake(g.hours, life.mu) < 0.5 || (!spring && Math.abs(life.mu) > 0.3 && this.rng.chance(0.6)) || this.walks(k)) return;
      const big = this.grown(k).filter((w) => w !== k.watch && !w.rein && w.crouch < 0.5); if (big.length < 2) return; big.sort((p, q) => q.s - p.s); this.bout = { k, a: big[0]!, b: big[1]!, t: 0, kind: g.spec.seed % 3 ? 0 : 1, hit: false, n: 0 }; return;
    }
    const { k, a, b } = B, { h, g } = k, ra = this.take(k, a), rb = this.take(k, b); B.t += dt;
    const over = () => { this.drop(k, a); this.drop(k, b); this.bout = null; };
    if (!ra || !rb || a.fall || b.fall || h.mood !== 'graze' || h.hot || !h.list.includes(a) || !h.list.includes(b)) return over();
    const long = g.spec.g.T * 0.5 * (a.s + b.s), x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1, ux = x / l, uz = z / l;
    if (B.kind) {
      // Round each other, heads up, one way and then the other, with a bow at each turn.
      const R = long * 1.1 + 0.6, beat = Math.floor(B.t / 5), s = beat % 2 ? 1 : -1, bow = B.t % 5 > 3.7, o = clamp((l - R) / R, -1, 1);
      for (const [w, r, vx, vz] of [[a, ra, ux, uz], [b, rb, -ux, -uz]] as const) { r.dx = bow ? vx : vx * o + vz * s; r.dz = bow ? vz : vz * o - vx * s; r.want = bow ? 0.05 * g.pace : g.pace * 1.1; r.up = bow ? -0.9 : 1; r.look = clamp(turnTo(w.head, Math.atan2(vx, vz)), -1.15, 1.15); r.down = 0; }
      if (bow && B.n !== beat) { B.n = beat; this.c.audio.steed(beat % 2 ? 'happy' : 'ask', this.loud(a.p), a.s, g.spec.seed); }
      if (B.t > 29) { b.ox = a.ox + uz * long; b.oz = a.oz - ux * long; a.next = b.next = 12; a.busy = b.busy = true; over(); } return;
    }
    // A run-up, a knock that can be heard across the valley, and then again, until one of them thinks better of it.
    const T = B.t % 7.5; 
    for (const [w, r, s] of [[a, ra, 1], [b, rb, -1]] as const) {
      const vx = ux * s, vz = uz * s; r.look = 0; r.down = 0;
      if (T < 3) { const want = long * 2.6 + 2; if (l < want) { r.dx = -vx; r.dz = -vz; r.want = g.pace * 1.3; r.up = 0.3; } else { r.dx = vx; r.dz = vz; r.want = 0.02 * g.pace; r.up = 0.7; } }
      else if (T < 4.2) { r.dx = vx; r.dz = vz; r.want = 0.03 * g.pace; r.up = -0.8; w.tip += (0.16 * Math.sin((T - 3) * 2.6) - w.tip) * damp(6, dt); }
      else if (!B.hit) { r.dx = vx; r.dz = vz; r.want = g.pace * 3; r.up = -0.95; w.tip *= 1 - damp(5, dt); }
      else { r.dx = vx; r.dz = vz; r.want = l > long * 1.15 ? g.pace * 0.5 : 0; r.up = -0.9; w.tip = 0; }
    }
    if (T >= 4.2 && !B.hit && l < long * 1.22 + 0.25) { B.hit = true; B.n++; a.flinch = b.flinch = 0.9; a.v *= -0.2; b.v *= -0.2; const n = this.loud(a.p, 170); this.c.audio.steed('stamp', n, a.s, g.spec.seed); this.c.audio.steed('snort', n * 0.8, b.s, g.spec.seed + 1); p0.copy(a.p).add(b.p).multiplyScalar(0.5); this.life.dust(p0, a.s * 0.5); }
    if (T < 1) B.hit = false;
    if (B.n >= 3 && T > 6.6) { b.ox = -ux * 9 - h.gx + b.x; b.oz = -uz * 9 - h.gz + b.z; b.ox = clamp(b.ox + ux * 22, -30, 30); b.oz = clamp(b.oz + uz * 22, -30, 30); b.next = 9; this.c.audio.steed('happy', this.loud(a.p), a.s, g.spec.seed); this.heads(k); this.once('spar', `Two of the ${g.name} were fighting over a third`, 'It is mostly for show. The one that lost will try again tomorrow.'); over(); }
    else if (B.t > 40) over();
  }

  // ---- One that wants to know what you are

  private follow(dt: number) {
    const c = this.c, life = this.life, S = this.shadow;
    if (!S) {
      if (!c.feet || c.riding || life.player.speed > 6 || (this.curious -= dt) > 0) return; this.curious = 4;
      for (const k of this.list) { const { h, g } = k, N = g.spec.nature; if (g.spec.hunts || h.hot || h.mood !== 'graze' || h.wrath > 0 || g.spec.size > 2 || g.spec.size < 0.35 || g.spec.g.leg === 'arch' || (N && N.kind !== 'docile' && N.kind !== 'skittish') || h.d > 46 || h.d < 5 || awake(g.hours, life.mu) < 0.4 || h.list.length < 2 || k.reins.size > 2) continue;
        let w: Beastie | null = null, best = 60; for (const q of h.list) { if (q.rein || q.fall || q === k.watch || q.crouch > 0.5 || q.s < g.spec.size * YOUNG) continue; if (q.d < best) { best = q.d; w = q; } } if (w && this.take(k, w)) { this.shadow = { k, w, t: 0, still: 0, trust: 0, met: false, seen: 0 }; return; } }
      return;
    }
    const { k, w } = S, { h, g } = k, r = this.take(k, w), me = c.near, end = (n: number) => { this.drop(k, w); w.ox = clamp(w.x - h.gx, -60, 60); w.oz = clamp(w.z - h.gz, -60, 60); w.next = 1; this.shadow = null; this.curious = n; };
    if (!r || !c.feet || c.riding || h.hot || h.mood === 'flee' || w.fall || !h.list.includes(w)) return end(60); S.t += dt;
    const x = h.x(me) - w.x, z = h.z(me) - w.z, l = Math.hypot(x, z) || 1, v = life.player.speed, home = Math.hypot(w.x - h.cx, w.z - h.cz);
    if (S.t > 240 || l > 70 || home > g.size * 1.1) { if (S.met) this.c.audio.steed('call', this.loud(w.p, 120), w.s, g.spec.seed); return end(S.met ? 150 : 70); }
    if (v > 7 || (v > 5 && l < 6)) { S.trust = Math.max(0, S.trust - dt * 0.4); if (l < 9 && !S.met) { h.until = 0; r.dx = -x / l; r.dz = -z / l; r.want = g.pace * g.spec.fast * 0.7; r.up = 0.5; return; } }
    S.still = v < 0.4 ? S.still + dt : 0; S.trust = Math.min(1, S.trust + dt * (S.still > 1 ? 0.05 : 0.012));
    // It is not following anybody. It happened to be going this way.
    p0.copy(w.p).sub(me).normalize(); const seen = life.gaze.dot(p0) > 0.86 && !S.met; S.seen = seen ? S.seen + dt : 0;
    const keep = S.met ? 2.6 + w.s : S.still > 3 ? 1.8 + w.s + 8 * Math.max(0, 0.75 - S.trust) : 7 + w.s * 2 + 8 * (1 - S.trust); r.crouch = 0; r.look = clamp(turnTo(w.head, Math.atan2(x, z)), -1.15, 1.15); r.down = 0; r.up = 0.7;
    if (seen && S.still < 3) { r.want = 0; const coy = S.seen % 7 > 3; r.down = coy ? 1 : 0; r.look = coy ? 0 : r.look; r.up = coy ? 0 : 1; }
    else if (l > keep + 1) { r.dx = x / l; r.dz = z / l; r.want = Math.min(g.pace * 3, g.pace * (S.still > 3 ? 0.45 : 0.9) + Math.max(0, l - keep - 4) * 0.35); r.up = 0.35; }
    else if (l < keep - 2.5 && !S.met) { r.dx = -x / l; r.dz = -z / l; r.want = g.pace * 0.8; }
    else { r.dx = x / l; r.dz = z / l; r.want = Math.abs(turnTo(w.head, Math.atan2(x, z))) > 0.5 ? 0.04 * g.pace : 0; if (S.met && Math.sin(this.t * 0.5 + w.ph * 9) > 0.7) r.down = 1; }
    if (l < 22 && S.t > 8) this.once('shadow', `One of the ${g.name} is following you`, 'It stops when you look at it. Stand still and it may come closer.');
  }
  private sniff() {
    const S = this.shadow; if (!S) return; const { k, w } = S, g = k.g; S.met = true; S.trust = 1; S.t = 60; k.h.calm = 400; this.c.audio.steed('snort', 0.6, w.s, g.spec.seed); setTimeout(() => this.c.audio.steed('happy', 0.9, w.s, g.spec.seed), 700);
    for (const o of this.list) if (o.g === g) o.h.calm = Math.max(o.h.calm ?? 0, 400); this.c.say('It sniffed your hand', `The ${g.name} here will not run from you for a while.`);
  }

  // ---- What finds the dead

  private wheel(dt: number) {
    if ((this.sky -= dt) < 0) {
      this.sky = 2; const me = this.c.near; if (!this.dead) { let best = 650; for (const k of this.list) for (const w of k.h.fallen) { if (!w.fall || w.fall.wake || w.fall.t < 4 || w.fall.t > 55 || w.s < 0.4) continue; const d = w.p.distanceTo(me); if (d < best) { best = d; this.dead = { h: k.h, w }; } }
        if (this.dead) { const at = this.dead.w.p, all: { f: Flyers; k: Flock; b: Bird; d: number }[] = []; for (const s of this.life.everyone) if (s instanceof Flyers && !s.spec.darts && s.spec.size > 0.3) s.wild(at, 800, (k, b, p) => { if (!b.stoop && !b.rein) all.push({ f: s, k, b, d: p.distanceTo(at) - s.spec.size * 260 }); }); all.sort((p, q) => p.d - q.d); this.birds = all.slice(0, 6).map(({ f, k, b }) => { const q = { x: b.x, y: b.y, z: b.z, v: 10 }; b.down = false; b.stoop = q; return { f, k, b, q }; }); } }
      else if (!this.dead.h.fallen.includes(this.dead.w) || this.dead.w.fall!.t > 74) { for (const x of this.birds) if (x.b.stoop === x.q) x.b.stoop = null; this.birds = []; this.dead = null; }
    }
    if (!this.dead) return; const at = this.dead.w.p, t = this.dead.w.fall?.t ?? 0, h = at.length() - this.body.def.radius;
    this.birds.forEach((x, i) => { if (x.b.dead || x.b.stoop !== x.q) return; const s = x.f.spec.size, a = this.t * (0.42 - 0.02 * i) + i * 1.3, r = 9 + s * 5 + i * 2.5; x.q.x = x.k.x(at) + Math.sin(a) * r; x.q.z = x.k.z(at) + Math.cos(a) * r; x.q.y = h + 14 + s * 3 + i * 4.5 - Math.min(8, t * 0.12); const d = Math.hypot(x.q.x - x.b.x, x.q.z - x.b.z); x.q.v = d > 30 ? 15 : 6 + s; });
  }

  // ---- Noise that runs ahead of whatever made it

  private alarms(dt: number) {
    for (let i = ALARMS.length - 1; i >= 0; i--) {
      const A = ALARMS[i]!, r0 = A.r; A.r += SOUND * dt; for (const k of this.list) { const d = h2(k, p1).distanceTo(A.at); if (d < r0 || d >= A.r || d > A.far || k.h.hot) continue; k.shy = 45; if (k.h.mood !== 'flee') k.g.bolt(k.h, A.at, 7 + 9 * (1 - d / A.far)); k.fled = true; this.free(k); }
      if (Math.floor(r0 / 110) !== Math.floor(A.r / 110)) for (const s of this.life.everyone) if (s instanceof Flyers) s.startle(A.at, Math.min(A.r, A.far));
      if (A.r > A.far) ALARMS.splice(i, 1);
    }
    for (let i = this.later.length - 1; i >= 0; i--) { const L = this.later[i]!; if ((L.t -= dt) > 0) continue; this.later.splice(i, 1); if (!L.k.h.hot && L.k.h.mood !== 'flee') { L.k.fled = true; this.free(L.k); L.k.g.bolt(L.k.h, L.at, 5); } }
  }

  // ---- Feet, and what they leave

  private tracks() {
    const c = this.c, life = this.life; if (!c.feet) return; const me = c.near;
    // Those who are here now.
    if (this.t * 30 % 2 < 1) for (const { h, w } of life.close) { if (w.fall || w.d > 38 || w.v < 0.25 || h.owner.spec.size < 0.2) continue; const n = Math.floor(w.phase * 2), had = this.steps.get(w); this.steps.set(w, n); if (had === undefined || had === n) continue; const P = (this.prints ??= new Prints(this.body)), kind = footOf(h.owner); if (P.feet !== kind) { if (w.d > 20) continue; P.fresh(1, kind); } if (life.sea && w.h0 < 0.1) continue; const s = n & 1 ? 1 : -1, g = h.owner.spec.g; lean(h, w.ge, w.gn); p0.copy(h.e).multiplyScalar(Math.sin(w.head)).addScaledVector(h.n, Math.cos(w.head)); p2.crossVectors(p0, up).normalize(); P.put(1, p1.copy(w.p).addScaledVector(p2, s * w.s * g.chest[0] * 0.7).addScaledVector(p0, s * w.s * g.T * 0.22), up, p0, 0.1 + w.s * 0.2); }
    // And those who were, and where they have got to.
    const T = this.trail;
    if (!T) { if (this.t < this.sought || life.player.speed > 9) return; this.sought = this.t + 6; let k: Clan | null = null, best = 1e9; for (const o of this.list) { const h = o.h, q = o.g.spec; if (h.d < 90 || h.d > 620 || h.hot || q.size < 0.35 || q.habitat === 'shore') continue; const d = h.d * (q.hunts ? 0.6 : 1) * (awake(o.g.hours, life.mu) > 0.4 ? 1 : 2); if (d < best) { best = d; k = o; } } if (!k) return;
      // Begun a little way off, across the player's path, so that it is come upon.
      const h = k.h, px = h.x(me), pz = h.z(me), a = Math.atan2(h.cx - px, h.cz - pz) + (this.rng.chance(0.5) ? 2 : -2), d = 34; this.trail = { k, way: new Trail(px + Math.sin(a) * d, pz + Math.cos(a) * d, h.cx, h.cz, this.rng), lo: 0, hi: 0, kind: footOf(k.g) }; (this.prints ??= new Prints(this.body)).fresh(0, this.trail.kind); return; }
    this.prints?.light(this.mark?.k === T.k ? saturate((this.mark.till - this.t) / 6) : 0);
    const { h, g } = T.k, q = T.way.near(h.x(me), h.z(me)); if (q.d > 130 || h.d < 35 || (q.s > T.way.long - 12)) { this.trail = null; this.sought = this.t + 25; return; }
    const step = Math.max(0.45, g.spec.g.hip * g.spec.size * 0.75), lo = Math.max(0, Math.floor((q.s - 30) / step)), hi = Math.floor(Math.min(T.way.long, q.s + 52) / step); if (T.hi === 0) T.lo = T.hi = lo;
    if (T.hi < lo) T.hi = lo; for (let n = 0; n < 2 && T.hi < hi && this.looks > 2; n++) { const i = T.hi++, side = i & 1 ? 1 : -1, lane = ((i * 7) % Math.min(4, h.list.length)) - 1, p = T.way.at(i * step, lane * (0.7 + g.spec.size) + side * g.spec.size * 0.16), y = this.high(h.dirAt(p.x, p.z, p0)); if (life.sea && y < 0.3) continue; const e = 0.5, a = (this.high(h.dirAt(p.x + e, p.z, p1)) - y) / e, b = (this.high(h.dirAt(p.x, p.z + e, p1)) - y) / e; lean(h, a, b); h.at(p.x, p.z, y, p1); p0.copy(h.e).multiplyScalar(Math.sin(p.head)).addScaledVector(h.n, Math.cos(p.head)); this.prints!.put(0, p1, up, p0, 0.1 + g.spec.size * 0.2); }
  }

  // ---- The dark, and who is in it

  private glint() {
    const c = this.c, life = this.life, dark = saturate((0.02 - life.mu) / 0.1); if (dark <= 0 || !c.feet) { if (this.eyes) { this.eyes.start(c.near); this.eyes.end(); } return; }
    const E = (this.eyes ??= new Eyes(c.world, this.body)), me = c.near; E.start(me); p2.copy(me).normalize();
    for (const k of this.list) { const { h, g } = k; if (h.d > 95 || g.spec.size < 0.25) continue; const lit = g.spec.hunts ? RED : g.spec.seed % 2 ? GREEN : GOLD;
      for (const w of h.list) { if (w.d < 7 || w.d > 95 || w.fall || w.hide > 0.3 || w.crouch > 0.8) continue; const a = w.head + w.yaw, x = h.x(me) - w.x, z = h.z(me) - w.z, l = Math.hypot(x, z), face = (x * Math.sin(a) + z * Math.cos(a)) / l; if (face < 0.12 || w.graze > 0.7) continue; const see = saturate((life.gaze.dot(p0.copy(w.p).sub(me).normalize()) - 0.72) / 0.2), blink = (this.t * 0.23 + w.ph * 7) % 1 > 0.965 ? 0 : 1, v = dark * see * blink * saturate((face - 0.12) * 2.5) * saturate((95 - w.d) / 30) * saturate((w.d - 7) / 8); if (v < 0.02) continue;
        g.skull(h, w, p0); const r = g.spec.g.head.r * w.s; for (const s of [-1, 1]) E.put(p1.copy(p0).addScaledVector(h.e, Math.cos(a) * s * r * 0.8 + Math.sin(a) * r).addScaledVector(h.n, -Math.sin(a) * s * r * 0.8 + Math.cos(a) * r).addScaledVector(p2, r * 0.25), lit, v * 1.5); } }
    E.end();
  }
  /** Half of them say goodnight as the other half get up. */
  private chorus(dt: number) { const mu = this.life.mu; if (Math.sign(mu) !== Math.sign(this.was) && Math.abs(mu - this.was) < 0.02) { this.calls = 6; this.callAt = 1; } this.was = mu; if (!this.calls || (this.callAt -= dt) > 0 || !this.list.length) return; this.calls--; this.callAt = 2 + this.rng.next() * 4; const k = this.list[Math.floor(this.rng.next() * this.list.length)]!, w = k.h.list[0]; if (w && awake(k.g.hours, mu) > 0.3) this.c.audio.steed('call', 0.25 + 0.6 * this.loud(w.p, 300), w.s, k.g.spec.seed); }

  // ---- What the player is told

  acts(_feet: V3): Act[] {
    const S = this.shadow; if (!S || S.met || S.w.d > 4 + S.w.s || S.trust < 0.25) return [];
    return [{ key: 'wildhand', pos: S.w.p, reach: 4.4 + S.w.s, label: 'Hold out your hand', hold: 2, do: () => this.sniff() }];
  }
  sights(feet: V3): Sight[] {
    if (this.acts(feet).length) { const w = this.shadow!.w; return [{ key: 'wildnear', pos: V().copy(w.p).addScaledVector(up.copy(w.p).normalize(), 0.6 + w.s * 1.8), label: this.shadow!.k.g.name, sub: 'Wants to know what you are', edge: true }]; }
    const M = this.mark; if (!M) return []; const h = M.k.h; if (this.t > M.till || h.hot || !h.list.length) { this.mark = null; return []; } let w = h.list[0]!; for (const q of h.list) if (q.d < w.d) w = q; if (w.d < 14) return [];
    return [{ key: 'wildmark', pos: V().copy(w.p).addScaledVector(up.copy(w.p).normalize(), 1.2 + w.s * 1.8), label: M.k.g.name, sub: `${doing(M.k)}, ${about(w.p.distanceTo(feet))}` }];
  }
  /** F: tracks underfoot first, and then whatever is going on within sight. */
  scan(feet: V3): string | null {
    const T = this.trail; if (T && T.hi > T.lo) { const h = T.k.h, x = h.x(feet), z = h.z(feet), q = T.way.near(x, z); if (q.d < 14) { this.mark = { k: T.k, till: this.t + 120 }; const n = h.list.length; return `Tracks of ${T.k.g.name}, ${n > 6 ? 'a whole herd' : n > 2 ? 'a few of them' : n > 1 ? 'two of them' : 'one alone'}, heading ${toward(h.cx - x, h.cz - z)}. Follow them`; } }
    let got: Clan | null = null, best = 0; for (const k of this.list) { if (k.h.d > 450 || k.h.hot) continue; const v = k.feed ? 5 : k.h.mood === 'chase' || k.h.mood === 'stalk' ? 4 : this.bout?.k === k ? 3 : this.walks(k) ? 2.5 : k.h.mood === 'drink' ? 2 : 0; if (v > best) { best = v; got = k; } }
    if (!got) return null; this.mark = { k: got, till: this.t + 90 }; const h = got.h; return `The ${got.g.name}, ${about(h.d)} ${toward(h.cx - h.x(feet), h.cz - h.z(feet))} of you: ${doing(got).toLowerCase()}`;
  }
  /** What everybody is up to, for the test page. */
  get state() { return { mu: +this.life.mu.toFixed(2), clans: this.list.length, watch: this.list.filter((k) => k.watch).length, moods: this.list.map((k) => k.feed ? 'feed' : k.h.mood).join(' '), reins: this.list.reduce((n, k) => n + k.reins.size, 0), bout: !!this.bout, shadow: !!this.shadow, trail: this.trail ? [this.trail.lo, this.trail.hi, Math.round(this.trail.way.long)] : null, birds: this.birds.length, way: this.list.filter((k) => this.walks(k)).length, ms: +this.ms.toFixed(3), worst: +this.worst.toFixed(2) }; }
  dispose() { this.forget(); this.prints?.dispose(); this.eyes?.dispose(); ALARMS.length = 0; }
}

const GREEN = [0.25, 0.9, 0.45] as const, GOLD = [1, 0.7, 0.22] as const, RED = [1, 0.3, 0.12] as const;
/** The middle of a group, planet axes. */
const h2 = (k: Clan, out: V3) => out.copy(k.h.o).addScaledVector(k.h.e, k.h.cx).addScaledVector(k.h.n, k.h.cz);
const name = (h: Herd) => h.owner.name;
const lean = (h: Herd, ge: number, gn: number) => up.copy(h.dir).addScaledVector(h.e, -ge).addScaledVector(h.n, -gn).normalize();
const footOf = (g: Ground): Print => { const l = g.spec.g.leg; return l === 'hoof' ? 'hoof' : l === 'paw' || l === 'column' ? 'pad' : l === 'arch' ? 'dot' : 'claw'; };
const doing = (k: Clan): string => k.feed ? 'Feeding' : k.h.mood === 'stalk' ? `Stalking the ${k.h.prey ? name(k.h.prey.h) : 'herd'}` : k.h.mood === 'chase' ? 'Running something down' : k.h.mood === 'drink' ? 'Drinking' : k.h.mood === 'rest' ? 'Asleep' : k.h.mood === 'flee' ? 'Running' : k.h.mood === 'pant' ? 'Getting its breath back' : k.way !== null && Number.isFinite(k.way) ? 'On the move' : k.g.spec.hunts ? 'Looking about' : 'Grazing';

export default { suits: (d) => d.type !== 'gas' && d.type !== 'icegiant' && d.type !== 'city', make: (b) => new Wildways(b) } satisfies WorldLayer;
