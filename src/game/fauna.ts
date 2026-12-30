import * as THREE from 'three';
import { SKY } from './skyknock';
import { clamp, saturate } from '../core/math';
import { hash32 } from '../core/rng';
import { Dens } from '../render/life-den';
import { Flyers, type Bird, type Flock } from '../render/life-air';
import { turnTo } from '../render/life-core';
import type { Beastie, Ground, Herd, Rein } from '../render/life-ground';
import type { Life } from '../render/life';
import type { PlanetBody } from '../render/planet';
import { guards, MOVES, decide, dread, lifeOf, might, swoops, words, type Mind, type Move, type MoveName, type Nature } from '../universe/temperament';
import { RIG, aftermath, facing, girth, plough, shoulder, tall, type Hull } from './beast-knock';
import type { Ctx, Layer, Sight } from './field';
import { Obstacles } from './obstacles';

/**
 * Wild animals with something on their minds. `Ground` walks them about and draws them; `universe/temperament.ts` says what each
 * kind is like; this decides, for those near the player, who warns, who stalks, who goes for whom and whether it lands.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const up = V(), a = V(), b = V(), d = V(), f = V();
/** Metres within which animals have opinions, and how many of a group go at once. */
const EARSHOT = 90;
/** What one of them is in the middle of. */
interface Bout { rein: Rein; move: MoveName | null; ph: 'free' | 'wind' | 'go' | 'spent'; t: number; dx: number; dz: number; hit: boolean; cool: number; hp: number; side: number; far: number; x: number; z: number }
interface Brain { h: Herd; mind: Mind; next: number; since: number; n: number; missed: number; acts: Map<Beastie, Bout>; stamp: number; say: number; frame: number; scan: number; /** The young one all this is about, if it is. */ calf: Beastie | null }
/** Somebody to go for. */
interface Foe { at: V3; vel: V3; r: number; kind: 'foot' | 'rover' | 'pet'; pet: Tame | null }
export interface Tame { pos: V3; face: V3; size: number; steed: { half: number; back: number; nose: number }; wound(n: number): void; ridden: boolean; wing: V3 | null }
interface Spit { at: V3; v: V3; t: number; hurt: number; of: Ground }
interface Dive { f: Flyers; k: Flock; b: Bird; t: number; ph: 'down' | 'up'; x: number; y: number; z: number; locked: boolean; hit: boolean }

export class Fauna implements Layer {
  private brains = new Map<Herd, Brain>(); private obst: Obstacles; private dens: Dens; private foes: Foe[] = [];
  private me: Foe = { at: V(), vel: V(), r: 0.4, kind: 'foot', pet: null }; private was = V(); private frame = 0; private c: Ctx;
  private pin: { x: { h: Herd; w: Beastie }; need: number; t: number; bite: number; at: V3 } | null = null;
  private spits: Spit[] = []; private globs: THREE.InstancedMesh; private slow = 0; private dive: Dive | null = null; private diveAt = 14; private told = new Map<string, number>(); private guns = new Map<string, number>();
  private self = false; private ship: Hull; private shipWas = V(); private shipV = V(); private car: Hull; private carWas = V(); private carV = V();
  constructor(private body: PlanetBody, c: Ctx) {
    this.c = c; this.obst = new Obstacles(body); this.dens = new Dens(body, c.world);
    this.globs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.3, 0.02) }), 8); this.globs.count = 0; this.globs.frustumCulled = false; body.group.add(this.globs);
    const big = (mass: number, v: V3): Hull => ({ at: V(), X: V(), Z: V(), hw: 1, hl: 1, down: 1, roof: 1, mass, vel: (_p, out) => out.copy(v), knock: () => {}, shift: () => {} });
    this.ship = big(40e3, this.shipV); this.ship.knock = (at, n, heavy, v) => { if (heavy > 0.02 && !this.c.craft.parked && SKY.blows.length < 4) SKY.blows.push({ n: n.clone(), at: at.clone(), v, heavy }); }; this.car = big(1300, this.carV);
  }

  update(dt: number, c: Ctx) {
    this.c = c; const life = c.life; this.frame++; SKY.life = life; SKY.body = this.body; if (SKY.news) { const q = SKY.news; SKY.news = null; if (q.big) this.tell(`sky${q.name}`, `You flew into a ${q.name}`, 'It is climbing out of your way.'); else if (q.dead) this.tell(`bird${q.name}`, `You hit a ${q.name}`, ''); } this.slow = Math.max(0, this.slow - dt); if (life && this.frame % 60 === 1) life.colony = c.home;
    if (!life || c.room || !life.close.length && !this.brains.size && !this.dive && !this.spits.length && life.danger === 'calm') { if (this.brains.size) this.drop(); this.pin = null; return; }
    dt = Math.min(dt, 0.1); this.engines(dt, c, life);
    const out = !!c.walker?.on.body && !!c.feet && !c.cars.at, car = c.riding?.id === 'rover';
    this.party(dt, c, out);
    if (life.close.length) { this.obst.look(dt, c.near); this.squeeze(life, c); }
    for (const x of life.close) { const N = x.h.owner.spec.nature; if (!N || this.brains.get(x.h)?.frame === this.frame) continue; this.herd(dt, x.h, N, life, c, out, car); }
    for (const [h, B] of this.brains) if (B.frame !== this.frame) { this.free(B); if (B.frame < this.frame - 200) this.brains.delete(h); }
    life.foes.length = 0; for (const x of life.close) if (this.brains.get(x.h)?.mind === 'fight' && !x.w.fall) life.foes.push(x);
    this.held(dt, c); this.gob(dt, c); if (life.danger !== 'calm') this.swoop(dt, c, life, out);
    this.crew(c, life); this.dens.update(dt, c.near, life);
    if (this.slow > 0 && c.walker) c.walker.soft = Math.min(c.walker.soft, 0.5);
  }
  private drop() { for (const B of this.brains.values()) this.free(B); this.brains.clear(); }
  private free(B: Brain) { if (B.mind === 'calm' && !B.acts.size) return; for (const [w, q] of B.acts) { if (w.rein === q.rein) w.rein = null; if (!w.fall) w.lift = w.tip = 0; } B.acts.clear(); B.mind = 'calm'; B.h.hot = false; }

  // ---- Who there is

  private party(dt: number, c: Ctx, out: boolean) {
    const M = this.me; this.foes.length = 0; if (!out) return;
    const rover = c.riding?.id === 'rover', at = c.riding ? c.riding.pos : c.feet!;
    if (dt > 1e-4) { a.copy(at).sub(this.was).divideScalar(dt); if (a.length() < 60) M.vel.lerp(a, Math.min(1, dt * 9)); else M.vel.set(0, 0, 0); } this.was.copy(at);
    M.at.copy(at); M.kind = rover ? 'rover' : 'foot'; M.r = rover ? 1.5 : c.riding ? 0.9 : 0.4; this.foes.push(M);
    for (const p of RIG.pets) if (!p.ridden && !p.wing && p.pos.distanceToSquared(at) < 60 * 60) this.foes.push({ at: p.pos, vel: V(), r: p.steed.half, kind: 'pet', pet: p });
  }

  // ---- One group

  private herd(dt: number, h: Herd, N: Nature, life: Life, c: Ctx, out: boolean, car: boolean) {
    let B = this.brains.get(h); if (!B) this.brains.set(h, (B = { h, mind: 'calm', next: 0, since: 0, n: h.list.length, missed: 0, acts: new Map(), stamp: 0, say: -99, frame: 0, scan: -99, calf: null }));
    B.frame = this.frame; B.since += dt; B.stamp -= dt;
    if ((B.next -= dt) <= 0) { B.next = 0.18; this.ponder(B, N, life, c, out, car); }
    if (h.hot) { h.calm = 0.5; h.mood = 'graze'; h.until = Math.max(h.until, 3); h.gx = h.cx; h.gz = h.cz; for (const w of h.list) this.one(dt, B, N, w, life, c); }
    else if (B.acts.size) this.free(B);
  }
  private ponder(B: Brain, N: Nature, life: Life, c: Ctx, out: boolean, car: boolean) {
    const h = B.h, was = B.mind; let near = 1e9, hp = 1;
    for (const w of h.list) { hp = Math.min(hp, w.hp / lifeOf(w.s)); if (out) near = Math.min(near, w.p.distanceTo(this.me.at) - this.me.r - girth(h.owner, w)); }
    // Whoever shot it from further off than this is somebody else's problem.
    if (!h.list.length) return;
    const dark = life.mu < 0.02; let m = decide(N, { d: N.kind === 'skittish' && !car && this.me.vel.length() < 3 ? 99 : Math.max(0, near), hurt: h.wrath > 0, hp, left: h.list.length / B.n, dark, awake: N.night || life.mu > -0.1 || h.owner.hours !== 'day', car, high: !out || near > EARSHOT || !h.owner.drawn, fright: h.fright, sated: h.tired > 0 }, was);
    // The gentlest of them will put itself between a runner and its young.
    if (N.kind === 'docile' && out && !car && (m === 'calm' || m === 'watch') && h.tired <= 0) {
      const S = h.owner.spec.size; let calf: Beastie | null = null, d0 = 1e9; if (h.list.some((w) => w.s > S * 0.8 && !w.fall)) for (const w of h.list) if (w.s < S * 0.7 && !w.fall) { const q = w.p.distanceTo(this.me.at); if (q < d0) { d0 = q; calf = w; } }
      const g = calf && guards(S, d0 - this.me.r, this.me.vel.length(), was, B.since); if (g) { m = g; B.calf = calf; } else if (B.calf) { B.calf = null; if (was === 'fight') h.tired = 14; }
    } else B.calf = null;
    if (m === 'fight' && this.town(life, h.dirAt(h.x(this.me.at), h.z(this.me.at), a))) { m = 'calm'; h.tired = 25; }
    // A bright enough light is as good as a fence, to those who mind it.
    if (m === 'fight' && dark && N.lamp > 0.45 && h.wrath <= 0 && this.lit(this.me.at)) m = 'stalk';
    if (m !== was) this.turn(B, N, was, m, c, near); else if (m === 'rout' && near < 28 && h.mood !== 'flee') h.owner.bolt(h, this.me.at, 7);
    h.hot = m === 'warn' || m === 'stalk' || m === 'lurk' || m === 'fight';
    if (m === 'calm' && N.kind === 'territorial' && Math.hypot(h.cx, h.cz) > N.warn * 0.6 && h.mood === 'graze') h.gx = h.gz = 0;
    if ((N.kind === 'scavenger') && !h.hot && h.mood !== 'flee') this.carrion(B, life);
  }
  /** Changes its mind, out loud. */
  private turn(B: Brain, N: Nature, was: Mind, m: Mind, c: Ctx, near: number) {
    const h = B.h, g = h.owner, w = h.list[0]!, k = saturate(1.35 - near / 55); B.mind = m; B.since = 0;
    if (m === 'warn') { c.audio.beast(w.s > 1.5 ? 'roar' : 'hiss', k, w.s); if (B.calf) this.tell(`y${g.name}`, `The ${g.name} is guarding its young`, 'Step back, or go slowly.'); else this.tell(`w${g.name}`, `The ${g.name} is warning you`, 'Back away slowly, or it will attack.'); }
    else if (m === 'fight') { c.audio.beast('roar', k, Math.max(0.6, w.s)); if (N.kind === 'ambusher') { h.fright = 0; this.tell(`a${g.name}`, `A ${g.name} was lying in wait`, 'Step aside when it jumps.'); } else this.tell(`f${g.name}`, `The ${g.name} is attacking`, ADVICE[N.moves[0] ?? 'bite']); }
    else if (m === 'stalk' && was === 'calm') this.tell(`s${g.name}`, `A ${g.name} is hunting you`, `${dread(N) || 'It will keep its distance until it is ready.'}`);
    else if (m === 'rout') { this.free(B); B.mind = 'rout'; g.bolt(h, this.me.at, 9); if (N.bold || was === 'fight') { h.tired = 45; if (was === 'fight' || was === 'stalk') this.tell(`r${g.name}`, `The ${g.name} ${h.list.length > 1 ? 'are' : 'is'} running away`, ''); } c.audio.beast('shriek', k, w.s); }
    if (m === 'calm' || m === 'watch') this.free(B), (B.mind = m);
  }
  private tell(key: string, t: string, s: string) { const c = this.c; if (c.time - (this.told.get(key) ?? -999) < 75) return; this.told.set(key, c.time); c.say(t, s, true); }
  private town(life: Life, dir: V3) { return life.urban(dir) > 0.05; }
  private lit(p: V3) { for (const l of this.body.lamps) if (l.reach > 6 && Math.max(l.rgb[0], l.rgb[1], l.rgb[2]) > 0.4 && l.pos.distanceToSquared(p) < 100) return true; return false; }
  /** Dinner, already dead. */
  private carrion(B: Brain, life: Life) {
    const h = B.h; let best = 150, got: Beastie | null = null; if (h.until < 0.5 || this.frame % 4) return;
    for (const g of [...life.grazers, h.owner]) for (const k of g.herds) for (const w of k.fallen) { if (!w.seen || !w.fall || w.fall.t < 3 || w.fall.t > 60 || g === h.owner) continue; const q = Math.hypot(h.x(w.p) - h.cx, h.z(w.p) - h.cz); if (q < best) { best = q; got = w; } }
    if (!got) return;
    h.gx = h.x(got.p); h.gz = h.z(got.p); h.mood = 'graze'; h.until = 6;
    for (const w of h.list) { const x = h.gx - w.x, z = h.gz - w.z, l = Math.hypot(x, z) || 1; w.ox = Math.sin(w.ph * 6.3) * (0.6 + w.s); w.oz = Math.cos(w.ph * 6.3) * (0.6 + w.s); w.busy = true; w.next = 3; if (l < 1.4 + w.s * 1.8 && !w.rein) { const q = this.bout(B, w); Object.assign(q.rein, { dx: x / l, dz: z / l, want: 0, down: 1, crouch: 0.1, look: 0, up: 0 }); w.rein = q.rein; q.t = 4; } else if (w.rein && B.acts.has(w) && (B.acts.get(w)!.t -= 0.7) < 0) { w.rein = null; B.acts.delete(w); } }
  }
  private bout(B: Brain, w: Beastie): Bout { const had = B.acts.get(w); if (had) return had; const q: Bout = { rein: { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0, hide: 0 }, move: null, ph: 'free', t: 0, dx: 0, dz: 1, hit: false, cool: 0.3 + w.ph * 1.6, hp: w.hp, side: w.ph > 0.5 ? 1 : -1, far: 0, x: 0, z: 0 }; B.acts.set(w, q); return q; }

  // ---- One animal

  private one(dt: number, B: Brain, N: Nature, w: Beastie, life: Life, c: Ctx) {
    const h = B.h, g = h.owner, q = this.bout(B, w), r = q.rein; if (w.fall) { q.ph = 'free'; q.move = null; q.cool = 1.2; return; }
    if (this.pin?.x.w === w) return;
    w.rein = r;
    // Pets are worth a bite too, and draw some of them off.
    let F = this.foes[0]; if (!F) return; if (w.ph > 0.55 && this.foes.length > 1) for (const o of this.foes) if (o.pet && w.p.distanceTo(o.at) < w.p.distanceTo(F.at) * (w.ph > 0.8 ? 1.4 : 0.8)) F = o;
    const x = h.x(F.at) - w.x, z = h.z(F.at) - w.z, l = Math.hypot(x, z) || 1, long = g.spec.g.T * 0.5 * w.s + (g.beast.head.z - g.spec.g.T * 0.5) * w.s * 0.6, gap = l - long - F.r, ux = x / l, uz = z / l, run = Math.min(13, g.pace * g.spec.fast * 1.1), aim = Math.atan2(ux, uz);
    r.look = clamp(turnTo(w.head, aim), -1.1, 1.1); r.down = 0; r.hide = 0; q.cool -= dt;
    const face = (rate: number) => { if (g.spec.g.leg !== 'arch') w.head += clamp(turnTo(w.head, aim), -rate * dt, rate * dt); };
    if (q.ph !== 'free') return this.act(dt, B, w, q, F, gap, l, ux, uz, aim, face, run, life, c);
    w.tip *= 1 - Math.min(1, dt * 6);
    if (B.calf && w.s < g.spec.size * 0.7) { r.dx = -ux; r.dz = -uz; r.want = l < 14 ? run * 0.55 : 0; r.up = 0.2; r.crouch = 0; return; }
    if (B.calf && B.mind === 'warn') {
      // Between the two of them, side on to nobody, and as tall as it goes.
      const k = B.calf, kx = h.x(F.at) - k.x, kz = h.z(F.at) - k.z, kl = Math.hypot(kx, kz) || 1, off = Math.min(kl * 0.6, 1.4 + w.s * 1.3), side = (w.ph - 0.5) * 3 * w.s, tx = k.x + (kx / kl) * off + (kz / kl) * side - w.x, tz = k.z + (kz / kl) * off - (kx / kl) * side - w.z, tl = Math.hypot(tx, tz);
      if (tl > 1 + w.s * 0.6) { r.dx = tx / tl; r.dz = tz / tl; r.want = run * 0.6; r.up = 0.4; r.crouch = 0; } else { face(2.6); r.dx = ux; r.dz = uz; r.want = 0; r.up = (c.time * 0.7 + w.ph) % 1 > 0.6 ? -0.8 : 1; r.crouch = 0.05; if (r.up < 0 && B.stamp < 0) { B.stamp = 1.2; c.audio.steed('stamp', saturate(1.3 - gap / 30), w.s, g.spec.seed); c.audio.steed('snort', saturate(1.2 - gap / 30), w.s, g.spec.seed); life.dust(w.p, w.s * 0.3); } } return;
    }
    if (B.mind === 'lurk') { r.dx = ux; r.dz = uz; r.want = 0; r.crouch = 1; r.up = -0.9; r.look = 0; r.hide = 0.24; return; }
    if (B.mind === 'warn') {
      // Side on and up tall, then head down and a stamp, so that nobody can say they were not told.
      face(1.8); r.dx = ux; r.dz = uz; const beat = (c.time * 0.55 + w.ph) % 1, low = beat > 0.6; r.want = l > N.warn * 0.9 && w.ph > 0.5 ? g.pace * 0.5 : 0; r.up = low ? -0.75 : 1; r.crouch = low ? 0.2 : 0; w.tip += ((low ? -0.03 : 0.1) - w.tip) * Math.min(1, dt * 5);
      if (low && B.stamp < 0) { B.stamp = 1.5; c.audio.steed('stamp', saturate(1.3 - gap / 30), w.s, g.spec.seed); c.audio.beast(w.s > 1.4 ? 'roar' : 'hiss', saturate(1 - gap / 35) * 0.6, w.s); life.dust(w.p, w.s * 0.3); }
      return;
    }
    if (B.mind === 'stalk') {
      // Round behind, by stages, and not all from one side.
      const wait = clamp(1 - B.since / (9 + w.ph * 6), 0, 1), ring = (this.lit(F.at) && life.mu < 0.02 ? 15 : 10 + 14 * wait) + F.r, n = h.list.length, ang = Math.atan2(-ux, -uz) + q.side * (0.35 + (n > 1 ? 0.35 : 0)) , tx = Math.sin(ang) * ring + x, tz = Math.cos(ang) * ring + z, tl = Math.hypot(tx, tz) || 1;
      r.dx = tx / tl; r.dz = tz / tl; r.want = l > 45 ? run * 0.6 : tl < 1.2 ? 0 : g.pace * lerp(1.7, 0.75, saturate((45 - l) / 25)); r.crouch = 0.34; r.up = -0.5; if (c.time % 9 < 2.2 && w.ph > 0.4 && l > 14) r.want = 0;
      return;
    }
    // In earnest. A couple at a time; the others keep moving.
    let busy = 0; for (const o of B.acts.values()) if (o.ph === 'wind' || o.ph === 'go') busy++;
    const cap = h.list.length > 3 && F.kind === 'rover' ? 3 : h.list.length > 2 ? 2 : 1; r.crouch = 0; r.up = -0.2;
    if (q.cool <= 0 && busy < cap) {
      const can = N.moves.filter((m) => { const M = MOVES[m]; return m === 'sweep' || m === 'stomp' ? gap < this.catches(g, w, m, long) * 0.85 : gap < M.from * (m === 'charge' || m === 'spit' ? 1 : 0.55 + 0.45 * w.s) + (m === 'pounce' ? 1 : 0) && gap > (m === 'charge' ? 4.5 : m === 'pounce' ? 2.4 : m === 'spit' ? 5 : -9) && !(m === 'pounce' && w.mass > 900); });
      const m = can[Math.floor(hash32(Math.floor(c.time * 9), Math.floor(w.ph * 1e6)) / 4294967296 * can.length)];
      if (m) { q.move = m; q.ph = 'wind'; q.t = 0; q.hit = false; q.hp = w.hp; q.far = 0; if (this.near(w) > 0.1) c.audio.beast(m === 'spit' || m === 'pinch' ? 'hiss' : m === 'pounce' ? 'chitter' : 'roar', this.near(w), Math.max(0.5, w.s)); return; }
      // Needs a run-up, and is standing on their feet.
      if (gap < 5 && N.moves.every((m) => m === 'charge' || m === 'pounce' || m === 'spit')) { r.dx = -ux + uz * q.side * 0.7; r.dz = -uz - ux * q.side * 0.7; r.want = run * 0.6; return; }
      r.dx = ux; r.dz = uz; r.want = gap > 1 ? run * (gap > 12 ? 0.9 : 0.55) : gap < -0.2 ? 0 : g.pace; return;
    }
    // Waiting for a turn: round and round, a few metres out.
    const ring = 5.5 + w.s * 2 + F.r + w.ph * 3, k = clamp((l - ring) / 3, -1, 1), tx = ux * k + uz * q.side * (1 - Math.abs(k) * 0.6), tz = uz * k - ux * q.side * (1 - Math.abs(k) * 0.6), tl = Math.hypot(tx, tz) || 1;
    r.dx = tx / tl; r.dz = tz / tl; r.want = l > ring * 2 ? run * 0.85 : g.pace * 1.7;
  }
  /** Metres past its nose that a swing or a stamp gets to. */
  private catches(g: Ground, w: Beastie, m: 'sweep' | 'stomp', long: number) { return m === 'stomp' ? MOVES.stomp.reach + 0.45 * w.s : (g.spec.g.T * 0.5 + g.spec.g.tail.len * 0.9) * w.s + MOVES.sweep.reach - long; }
  private near(w: Beastie) { return 1 / (1 + (w.p.distanceTo(this.c.near) / 16) ** 1.3); }

  /** Winding up, doing it, or getting over it. */
  private act(dt: number, B: Brain, w: Beastie, q: Bout, F: Foe, gap: number, l: number, ux: number, uz: number, aim: number, face: (rate: number) => void, run: number, life: Life, c: Ctx) {
    const h = B.h, g = h.owner, r = q.rein, m = q.move!, M = MOVES[m], k = might(w.s), slow = Math.sqrt(Math.max(1, w.s)); q.t += dt; r.want = 0; r.dx = ux; r.dz = uz;
    if (q.ph === 'wind') {
      const T = M.wind * slow, e = saturate(q.t / T); if (T - q.t > 0.18) face(m === 'charge' ? 3.4 : 5);
      if (m === 'charge') { r.up = -0.9; r.crouch = 0.16; if (B.stamp < 0) { B.stamp = 0.45; c.audio.steed('stamp', this.near(w), w.s, g.spec.seed); life.dust(w.p, w.s * 0.35); } }
      else if (m === 'pounce') { r.crouch = 0.6; r.up = -0.4; }
      else if (m === 'stomp') { w.tip = 0.55 * e * (2 - e); r.up = 0.6; }
      else if (m === 'sweep') { r.crouch = 0.14; r.up = 0.4; r.look = 0; }
      else if (m === 'spit') { r.up = 1; w.tip = 0.12 * e; } else { r.up = 0.8 * e; w.tip = 0.07 * e; r.crouch = 0.1; }
      // Hit hard enough, it thinks again.
      if (q.hp - w.hp > lifeOf(w.s) * 0.2) { q.ph = 'spent'; q.t = -0.4; w.tip = 0; c.audio.beast('shriek', this.near(w), w.s); return; }
      if (q.t < T) return;
      q.ph = 'go'; q.t = 0; q.dx = Math.sin(w.head); q.dz = Math.cos(w.head); if (g.spec.g.leg === 'arch') { q.dx = ux; q.dz = uz; }
      if (m === 'charge') w.v = Math.max(w.v, run * 0.35);
      if (m === 'pounce') { const lead = 0.35; q.far = Math.min(11, l + 0.3); a.copy(F.at).addScaledVector(F.vel, lead); const x = h.x(a) - w.x, z = h.z(a) - w.z, n = Math.hypot(x, z) || 1; q.dx = x / n; q.dz = z / n; q.far = Math.min(11, n); w.head = Math.atan2(q.dx, q.dz); q.x = w.x; q.z = w.z; c.audio.beast('shriek', this.near(w), w.s); }
      if (m === 'spit') { this.launch(h, w, F, k * M.hurt, l); c.audio.beast('spit', this.near(w), w.s); }
      return;
    }
    r.dx = q.dx; r.dz = q.dz;
    if (q.ph === 'go') {
      const e = q.t / M.go;
      const inFront = ux * q.dx + uz * q.dz > 0.45;
      if (m === 'charge') {
        r.want = run; r.up = -0.95; r.look = 0; if (inFront && l > 5) { const t = clamp(turnTo(Math.atan2(q.dx, q.dz), aim), -0.55 * dt, 0.55 * dt), s = Math.sin(t), co = Math.cos(t), x = q.dx * co + q.dz * s; q.dz = q.dz * co - q.dx * s; q.dx = x; }
        if (!q.hit && inFront && gap < M.reach + w.v * dt * 1.5) this.land(w, q, F, M, k * clamp(0.45 + w.v / 13, 0.5, 1.25), c);
        if (q.t > M.go * slow || q.hit || (!inFront && q.t > 0.5 && l > 2.5 + w.s)) { q.ph = 'spent'; q.t = 0; }
        return;
      }
      if (m === 'pounce') {
        const T = 0.38 + q.far * 0.034, s = Math.min(1, q.t / T); w.x = q.x + q.dx * q.far * s; w.z = q.z + q.dz * q.far * s; w.lift = (0.45 + q.far * 0.13) * 4 * s * (1 - s); w.tip = 0.42 * (1 - 2 * s); w.fold = 0.5; w.v = 0; r.look = 0;
        if (!q.hit && s > 0.45 && gap < M.reach && w.lift < 1.9) { w.lift = w.tip = 0; if (this.land(w, q, F, M, k, c) && F.kind === 'foot' && !c.riding && w.mass < 420) { this.grab(h, w, c); } }
        if (s >= 1 || q.hit) { w.lift = w.tip = 0; q.ph = 'spent'; q.t = 0; life.dust(w.p, w.s * 0.4); }
        return;
      }
      if (m === 'sweep') { w.head += (dt / M.go) * Math.PI * q.side * 1.05; r.look = 0; if (!q.hit && e > 0.3 && l < (g.spec.g.T * 0.5 + g.spec.g.tail.len * 0.9) * w.s + M.reach + F.r) this.land(w, q, F, M, k, c, q.side); }
      else if (m === 'stomp') { w.tip = lerp(0.55, -0.06, saturate(e * 1.3)); if (e > 0.75 && !q.far) { q.far = 1; const n = this.near(w); c.audio.thump(n, 6 + 3 * w.s); c.audio.crash(0.25 * n * k, n, true); if (n > 0.3) c.shake(0.16 * k * n); life.dust(d.copy(w.p).addScaledVector(facing(h, w, f), w.s * g.spec.g.T * 0.5), w.s * 0.9); if (gap < M.reach + 0.45 * w.s) this.land(w, q, F, M, k, c); } }
      else if (m !== 'spit') { r.want = Math.min(g.pace * M.pace, run); w.v = Math.max(w.v, Math.min(5, gap / 0.12)); r.up = -0.5; w.tip = -0.05; if (!q.hit && (m !== 'kick' || e > 0.35) && gap < M.reach && inFront) this.land(w, q, F, M, k, c); }
      if (e < 1) return;
      q.ph = 'spent'; q.t = 0; return;
    }
    // Blowing, and open to suggestions.
    w.tip *= 1 - Math.min(1, dt * 7); r.crouch = 0.22; r.up = -0.35; r.look = 0; r.want = 0;
    if (q.t < M.spent * slow) return;
    q.ph = 'free'; q.move = null; q.cool = (q.hit ? 0.7 : 0.5) + w.ph * 0.9; q.side = -q.side;
    if (F.kind === 'pet' || q.hit || F.vel.length() < 1) return;
    // It is hard work, missing.
    if (++B.missed >= 2 + Math.min(4, h.list.length)) { B.missed = 0; h.tired = 26; h.wrath = 0; c.audio.steed('grumble', this.near(w), w.s, g.spec.seed); c.say(`The ${g.name} is out of breath`, 'It will leave you alone for a while.'); }
  }

  // ---- What it does to people

  /** It has got there. False if there was nobody there after all. */
  private land(w: Beastie, q: Bout, F: Foe, M: Move, k: number, c: Ctx, side = 0): boolean {
    up.copy(F.at).normalize(); const high = F.at.length() - w.p.length() - w.lift; if (high > w.s * 1.5 + 0.7 || high < -2.5) return false;
    q.hit = true; const hurt = M.hurt * k; d.copy(F.at).sub(w.p); d.addScaledVector(up, -d.dot(up)).normalize(); if (side) d.addScaledVector(a.crossVectors(up, d), side * 0.8).normalize();
    c.audio.crash(0.35, this.near(w), true); if (M === MOVES.bite || M === MOVES.pounce || M === MOVES.pinch) c.audio.beast('chitter', this.near(w), w.s);
    if (F.pet) { F.pet.wound(hurt * 0.005); return true; }
    if (F.kind === 'rover') {
      const S = RIG.sim, dv = clamp((M.shove * 1.3 * w.mass) / (w.mass + 1500), 0.1, 7); S?.push(a.copy(F.at).addScaledVector(d, -1).addScaledVector(up, 0.5).clone(), b.copy(d).multiplyScalar(dv).addScaledVector(up, dv * 0.25).clone()); c.hurt(hurt * 1.1); c.shake(0.15 + dv * 0.08); return true;
    }
    if (c.riding) { c.hurt(hurt); c.shake(0.3); return true; }
    const s = M.shove * clamp(k, 0.6, 1.6); if (s > 2.4) c.shove(V().copy(d).multiplyScalar(s).addScaledVector(up, Math.min(5.5, 1 + s * 0.42)), saturate(s / 13));
    c.shake(Math.min(0.7, hurt / 40)); this.maul(hurt, c); return true;
  }
  /** Hurts whoever is on foot, and there is an end to that. */
  private maul(n: number, c: Ctx) {
    const K = c.armed.kit; if (K.safe) return;
    if (!c.riding && K.shield + K.hull - n <= 0) { K.hull = 0; this.pin = null; for (const B of this.brains.values()) if (B.h.hot) B.h.tired = 90; c.fall(); return; }
    c.hurt(n);
  }
  /** On top of them, until they can get it off. */
  private grab(h: Herd, w: Beastie, c: Ctx) { this.pin = { x: { h, w }, need: 5, t: 0, bite: 0.7, at: V().copy(this.me.at) }; c.shove(V(), 0.9); c.say('It has pinned you down', 'Press E again and again to shake it off.', true); }
  private held(dt: number, c: Ctx) {
    const P = this.pin; if (!P) return; const { h, w } = P.x, W = c.walker;
    if (!W || c.riding || !c.feet || w.fall || !h.list.includes(w) || c.feet.distanceTo(P.at) > 3) { this.pin = null; w.lift = w.tip = 0; return; }
    const q = this.brains.get(h)?.acts.get(w); if (!q) { this.pin = null; return; }
    P.t += dt; if (P.t % 1.5 < dt) c.shove(V(), 0.9); W.vel.set(0, 0, 0); W.pos.copy(P.at);
    w.rein = q.rein; Object.assign(q.rein, { want: 0, crouch: 0.35, up: -0.8, down: 0.5, look: Math.sin(c.time * 17) * 0.7 }); q.ph = 'spent'; q.t = 0;
    facing(h, w, f); w.x = h.x(P.at) - f.dot(h.e) * w.s * 0.35; w.z = h.z(P.at) - f.dot(h.n) * w.s * 0.35; w.v = 0; w.lift = 0.42; w.tip = 0.08 * Math.sin(c.time * 13);
    if ((P.bite -= dt) < 0) { P.bite = 0.75; c.audio.beast('chitter', 1, w.s); c.shake(0.14); this.maul(8 * might(w.s), c); if (!this.pin) { w.lift = w.tip = 0; return; } }
    if (c.input.pressed('KeyE')) { P.need--; c.audio.steed('grumble', 1, w.s, 1); c.shake(0.1); }
    if (P.need > 0 && P.t < 9) return;
    this.pin = null; w.lift = 0.4; w.tip = 0; up.copy(P.at).normalize(); h.owner.ram(h, w, f.multiplyScalar(-4.5).addScaledVector(up, 3).clone(), lifeOf(w.s) * 0.08, true); c.audio.beast('shriek', 1, w.s); c.say('You shook it off');
  }
  private launch(h: Herd, w: Beastie, F: Foe, hurt: number, l: number) {
    if (this.spits.length > 7) return; const at = h.owner.skull(h, w, V()), t = clamp(l / 15, 0.35, 1.3), g = this.body.def.gravity; up.copy(at).normalize();
    const v = V().copy(F.at).addScaledVector(up, 1).addScaledVector(F.vel, t * 0.6).sub(at).divideScalar(t).addScaledVector(up, g * t * 0.5); this.spits.push({ at, v, t: 0, hurt, of: h.owner });
  }
  private gob(dt: number, c: Ctx) {
    const n = this.spits.length; if (!n) { if (this.globs.count) this.globs.count = 0; return; }
    const g = this.body.def.gravity; this.globs.position.copy(c.near);
    this.spits = this.spits.filter((s) => {
      s.t += dt; up.copy(s.at).normalize(); s.v.addScaledVector(up, -g * dt); s.at.addScaledVector(s.v, dt); const F = this.me, live = this.foes.length > 0;
      const wet = () => c.armed.others?.spill((T, into) => { T.stain(into(s.at), a.set(0, 1, 0), 0.5, [0.1, 0.16, 0.01], 0.6, 3); T.dust(into(s.at), a, 0.3); });
      if (live && a.copy(F.at).addScaledVector(up, 0.9).distanceTo(s.at) < 0.75 + F.r) { this.maul(s.hurt, c); c.audio.splat(1); if (F.kind === 'foot' && !c.riding) { this.slow = 2.6; c.say('It spat on you', 'You are slower for a moment.', true); } wet(); return false; }
      if (s.t > 3 || s.at.length() < this.body.def.radius + this.body.heightAt(up)) { c.audio.splat(1 / (1 + s.at.distanceTo(c.near) / 8)); wet(); return false; }
      return true;
    });
    this.spits.forEach((s, i) => this.globs.setMatrixAt(i, M4.makeTranslation(s.at.x - c.near.x, s.at.y - c.near.y, s.at.z - c.near.z))); this.globs.count = this.spits.length; this.globs.instanceMatrix.needsUpdate = true;
  }
  /** From above, for a change. */
  private swoop(dt: number, c: Ctx, life: Life, out: boolean) {
    const D = this.dive, me = this.me, R = life.R;
    if (!D) {
      if ((this.diveAt -= dt) > 0 || !out) return; this.diveAt = 3; if (life.danger === 'night' ? life.mu > 0.02 : life.mu < -0.1) return;
      if (this.town(life, a.copy(me.at).normalize()) || life.tame(a)) return;
      for (const s of life.everyone) if (s instanceof Flyers && s.spec.plan === 'soarer' && swoops(Math.round(s.spec.shape.span * 1e6), s.spec.size, life.danger)) s.wild(me.at, 230, (k, b1) => { if (!this.dive && !b1.down && !b1.rein) this.dive = { f: s, k, b: b1, t: 0, ph: 'down', x: 0, y: 0, z: 0, locked: false, hit: false }; });
      if (this.dive) { c.audio.beast('shriek', 0.8, 1.4); this.tell('dive', `A ${(this.dive as Dive).f.name} is diving at you`, 'Step aside at the last moment, or shoot it.'); }
      return;
    }
    const { k, b: B } = D; D.t += dt; if (!D.f.has(k, B) || !out || D.t > 16) { B.stoop = null; this.dive = null; this.diveAt = 18; return; }
    const at = D.f.place(k, B, V()), far = at.distanceTo(me.at);
    if (D.ph === 'down') {
      if (!D.locked) { D.x = k.x(me.at) + me.vel.dot(k.e) * 0.35; D.z = k.z(me.at) + me.vel.dot(k.n) * 0.35; D.y = me.at.length() - R + 1; if (far < 17) { D.locked = true; c.audio.beast('shriek', 1, 1.1); } }
      B.stoop = { x: D.x, y: D.y, z: D.z, v: D.locked ? 21 : 26 };
      if (far < 1.3 + D.f.spec.size * 0.26 + me.r) {
        D.hit = true; D.ph = 'up'; D.t = 4; const M = MOVES.dive, s = might(D.f.spec.size * 0.4); up.copy(me.at).normalize(); d.set(0, 0, 0).addScaledVector(k.e, B.u).addScaledVector(k.n, B.w).normalize(); c.audio.crash(0.4, 1, true);
        if (me.kind === 'foot' && !c.riding) c.shove(V().copy(d).multiplyScalar(M.shove).addScaledVector(up, 3.5), 0.6); this.maul(M.hurt * s, c); c.shake(0.4);
      } else if (Math.hypot(B.x - D.x, B.y - D.y, B.z - D.z) < 2.2) { D.ph = 'up'; D.t = 4; }
      return;
    }
    B.stoop = { x: D.x + B.u * 6, y: D.y + 70, z: D.z + B.w * 6, v: 17 }; if (D.t > 9) { B.stoop = null; this.dive = null; this.diveAt = D.hit ? 32 : 17; }
  }
  /** Whoever came along has a sidearm, and does not care for this either. Nothing here can hurt them. */
  private crew(c: Ctx, life: Life) {
    const P = c.crew.party; if (!P.length || !c.mates || this.frame % 6) return; let any = false; for (const B of this.brains.values()) if (B.mind === 'fight') any = true; if (!any) return;
    for (const m of P) {
      if (c.time < (this.guns.get(m.id) ?? 0)) continue; const at = c.mates.where(m.id)?.pos; if (!at) continue;
      let best = 38, got: { h: Herd; w: Beastie } | null = null; for (const x of life.close) if (this.brains.get(x.h)?.mind === 'fight' && !(x.w.fall && !x.w.fall.wake)) { const q = x.w.p.distanceTo(at) - (this.pin?.x.w === x.w ? 20 : 0); if (q < best) { best = q; got = x; } }
      this.guns.set(m.id, c.time + 0.9 + Math.random() * 1.1); if (!got) continue;
      const { h, w } = got, from = a.copy(at).addScaledVector(up.copy(at).normalize(), 1.35).clone(), to = h.owner.skull(h, w, V()).lerp(w.p, 0.2);
      c.armed.others?.spill((T, into) => { const p = into(from), q = into(to), dir = q.clone().sub(p).normalize(); T.flash('sidearm', p, dir); T.streak('sidearm', p, q); T.bleed(q, dir, 0.2, life.blood); }); c.audio.arm('sidearm', 1 / (1 + from.distanceTo(c.near) / 12), false);
      if (h.owner.ram(h, w, to.sub(from).normalize().multiplyScalar(0.4), 9, false).down) c.say(`Your crew killed the ${h.owner.name}`);
    }
  }

  // ---- What is solid

  collide(p: V3, r: number) { if (this.self || r > 1.1 || !this.c.life) return; if (this.pin && p.distanceToSquared(this.pin.at) < 9) return; this.self = true; shoulder(this.c.life, p, r, 1.9); this.self = false; }
  /** Keeps animals out of rocks, trees, houses, parked things and each other's dinner. */
  private squeeze(life: Life, c: Ctx) {
    const on = c.walker?.on; this.self = true;
    for (let i = 0; i < life.close.length; i++) {
      const { h, w } = life.close[i]!, g = h.owner; if ((w.v < 0.25 && !w.fall && !h.hot) || w.lift > 0.3 || (!h.hot && (i + this.frame) % 3)) continue;
      const r = girth(g, w), p = a.copy(w.p), high = tall(g, w); let hit = this.obst.out(p, r * 0.9, high);
      if (on?.body && w.d < 45 && (h.hot || w.fall)) on.collide(p, Math.min(0.95, r));
      if (RIG.at && RIG.time > c.time - 0.5 && c.riding?.id !== 'rover') { b.copy(p).sub(RIG.at); const q = b.length(), k = 1.9 + r - q; if (k > 0 && q > 0.01) p.addScaledVector(b, k / q); }
      const x = p.dot(h.e) - w.p.dot(h.e), z = p.dot(h.n) - w.p.dot(h.n); if (Math.abs(x) + Math.abs(z) < 1e-4) continue;
      w.x += x; w.z += z; const q = this.brains.get(h)?.acts.get(w); if (w.fall) { const n = Math.hypot(x, z), v = (w.fall.x * x + w.fall.z * z) / n; if (v < 0) { w.fall.x -= (v * 1.3 * x) / n; w.fall.z -= (v * 1.3 * z) / n; } }
      // Straight into a tree. It will need a moment.
      if (hit && q?.move === 'charge' && q.ph === 'go' && w.v > 5) { q.ph = 'spent'; q.t = -1.2; w.flinch = 1; w.v = 0; c.audio.crash(0.4, this.near(w), true); life.dust(w.p, w.s * 0.6); }
      else if (hit && w.v > 0.3 && !h.hot) { h.gx = h.cx; h.gz = h.cz; hit = false; }
    }
    this.self = false;
  }
  /** Ships and city cars. They are not animals either, but they do run into them. */
  private engines(dt: number, c: Ctx, life: Life) {
    if (!life.close.length || dt < 1e-4) { this.shipWas.set(0, 0, 0); return; }
    const S = this.ship, k = c.craft, Q = Q0.copy(this.body.quat).invert(); this.body.toLocal(k.pos, S.at);
    if (this.shipWas.lengthSq() < 1) this.shipV.set(0, 0, 0); else this.shipV.copy(S.at).sub(this.shipWas).divideScalar(dt); this.shipWas.copy(S.at);
    if (this.shipV.length() < 250 && S.at.distanceToSquared(c.near) < 80 * 80) {
      S.X.set(1, 0, 0).applyQuaternion(k.quat).applyQuaternion(Q); S.Z.set(0, 0, 1).applyQuaternion(k.quat).applyQuaternion(Q); S.hw = k.radius * 0.34; S.hl = k.radius * 0.75; S.down = k.clear; S.roof = k.radius * 0.35; const v = this.shipV.length();
      plough(life, S, c.time, (s) => { if (s.v > 1.5) aftermath(c, s, 1 / (1 + s.at.distanceTo(c.near) / 40)); });
      // Straight down is no sideways at all, and flat all the same.
      if (v > 1.2 && !k.parked) for (let i = life.close.length - 1; i >= 0; i--) { const { h, w } = life.close[i]!; a.copy(w.p).sub(S.at); up.copy(S.at).normalize(); const y = a.dot(up); if (w.fall || Math.abs(a.dot(S.X)) > S.hw || Math.abs(a.dot(S.Z)) > S.hl || y > 0 || y + tall(h.owner, w) < -S.down) continue; const dead = h.owner.ram(h, w, b.copy(S.X).multiplyScalar(Math.sign(a.dot(S.X)) * 3 || 3).clone(), lifeOf(w.s) * saturate(v / 6), true).down; aftermath(c, { h, w, v: Math.max(v, 6), at: w.p.clone(), n: up.clone(), dead, heavy: 0.1, what: 'down' }, 1); }
    }
    const K = c.cars.at; if (!K) { this.carWas.set(0, 0, 0); return; }
    const H = this.car; H.at.copy(K.pos); up.copy(K.pos).normalize(); if (this.carWas.lengthSq() < 1) this.carV.set(0, 0, 0); else this.carV.copy(K.pos).sub(this.carWas).divideScalar(dt); this.carWas.copy(K.pos); if (this.carV.length() > 120) return;
    H.at.addScaledVector(up, 0.7); H.Z.copy(K.fwd).negate(); H.X.crossVectors(up, H.Z).normalize(); H.hw = 0.95 * K.size; H.hl = 2.1 * K.size; H.down = 0.7; H.roof = 0.8;
    H.knock = (_p, _n, heavy, v) => { K.body.vx *= 1 - heavy; K.body.vz *= 1 - heavy; if (heavy > 0.05 && v > 5) K.hp -= v * heavy * 0.8; };
    plough(life, H, c.time, (s) => { if (s.v > 1.5) { aftermath(c, s, 1); c.audio.crash(saturate(s.v * Math.sqrt(s.heavy) * 0.06), 1, true); c.shake(saturate(s.v * s.heavy * 0.08)); } });
  }

  // ---- What the player is told

  sights(feet: V3): Sight[] {
    const out: Sight[] = [];
    if (this.pin) return [{ key: 'pin', pos: V().copy(feet).addScaledVector(up.copy(feet).normalize(), 1.6), label: 'Press E to shake it off', sub: `${this.pin.need} more`, css: '#ff6a4a' }];
    for (const B of this.brains.values()) {
      if (out.length > 3 || !B.h.hot || !B.h.list.length || (B.mind === 'lurk' && this.c.time - B.scan > 25)) continue;
      let w = B.h.list[0]!, best = 1e9; for (const q of B.h.list) { const bt = B.acts.get(q), r = q.p.distanceTo(feet) - (bt?.ph === 'wind' ? 30 : bt?.ph === 'go' ? 25 : 0); if (r < best && !q.fall) { best = r; w = q; } }
      const q = B.acts.get(w), sub = B.mind === 'lurk' ? 'Lying in wait' : B.mind === 'warn' ? (B.calf ? 'Guarding its young' : 'Warning you. Back away') : B.mind === 'stalk' ? 'Hunting you' : q?.move && q.ph !== 'spent' ? MOVES[q.move].say : q?.ph === 'spent' ? 'Off balance' : 'Attacking you';
      out.push({ key: `beast${B.h.key}`, pos: V().copy(w.p).addScaledVector(up.copy(w.p).normalize(), tall(B.h.owner, w) + 0.6 + w.lift), label: B.h.owner.name, sub, css: B.mind === 'warn' || B.mind === 'lurk' ? '#ffc04a' : '#ff6a4a', edge: B.mind !== 'warn' });
    }
    const D = this.dive; if (D?.ph === 'down') out.push({ key: 'dive', pos: D.f.place(D.k, D.b, V()), label: D.f.name, sub: MOVES.dive.say, css: '#ff6a4a', edge: true });
    return out;
  }
  /** F: what the nearest two kinds are like, in so many words. */
  scan(): string | null {
    const life = this.c.life; if (!life) return null; const said = new Map<Ground, number>();
    for (const x of life.close) { const g = x.h.owner; if (!g.spec.nature || (x.w.fall && !x.w.fall.wake)) continue; said.set(g, Math.min(said.get(g) ?? 1e9, x.w.d)); const B = this.brains.get(x.h); if (B) B.scan = this.c.time; }
    return [...said].sort((p, q) => p[1] - q[1]).slice(0, 2).map(([g]) => `${g.name}: ${words(g.spec.nature!)} ${dread(g.spec.nature!)}`.trim().replace(/\.$/, '')).join('. ') || null;
  }
  dispose() { if (SKY.body === this.body) { SKY.life = null; SKY.body = null; SKY.blows.length = 0; } this.drop(); if (this.dive) this.dive.b.stoop = null; this.pin = null; this.dens.dispose(); this.body.group.remove(this.globs); this.globs.geometry.dispose(); (this.globs.material as THREE.Material).dispose(); this.globs.dispose(); }
}
const ADVICE: Record<MoveName, string> = { charge: 'Step aside when it charges, or shoot it in the head.', pounce: 'Step aside when it leaps, or shoot it in the head.', sweep: 'Keep away from its tail, or shoot it in the head.', stomp: 'Keep away from its feet, or shoot it in the head.', kick: 'Step back when it kicks, or shoot it in the head.', bite: 'Step back when it lunges, or shoot it in the head.', pinch: 'Step back when it lunges, or shoot it.', spit: 'Step aside when it spits, or shoot it in the head.', dive: 'Step aside at the last moment.' };
const lerp = (x: number, y: number, k: number) => x + (y - x) * k, M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion();
