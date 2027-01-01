import * as THREE from 'three';
import { clamp, damp, saturate, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { DelveDeck } from '../../../render/steads/delvefloor';
import { FoeView } from '../../../render/steads/delvefoe';
import { route } from '../../../universe/cave';
import type { Foe as Plan, FoeKind } from '../../../universe/delveplan';
import type { Ctx } from '../../field';
import type { Comrade, Guard } from '../../firefight';
import type { Blow, Quarry, Target } from '../../munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d0 = V();
export type Own = Exclude<FoeKind, 'bug' | 'crew'>;
/** Health, how fast, how wide, middle and top, what a blow costs, and seconds of warning before one. Nobody is hit without having been told. */
export const KINDS: Record<Own, { hp: number; run: number; r: number; mid: number; top: number; hit: number; tell: number; mass: number; name: string }> = {
  rush: { hp: 58, run: 3.5, r: 0.45, mid: 1, top: 1.45, hit: 15, tell: 0.62, mass: 2, name: 'Guard' }, shot: { hp: 40, run: 2.6, r: 0.5, mid: 0, top: 9, hit: 10, tell: 0.85, mass: 1.3, name: 'Watcher' },
  brute: { hp: 300, run: 2.1, r: 1, mid: 1.5, top: 2.3, hit: 30, tell: 1.15, mass: 9, name: 'Brute' }, mite: { hp: 13, run: 4.6, r: 0.3, mid: 0.2, top: 9, hit: 5, tell: 0.34, mass: 0.5, name: 'Mite' },
};
type State = 'rest' | 'hunt' | 'tell' | 'act' | 'after' | 'stun' | 'dead';
export interface Live { i: number; kind: Own; pos: V3; vel: V3; r: number; hp: number; max: number; state: State; t: number; room: number; home: V3; size: number; walk: number; arm: number; lean: number; fall: number; eye: number; flash: number; seed: number; who: Comrade | null; seen: number; sees: boolean; path: number[]; think: number; cool: number; dir: V3; left: number; cold: number; burn: number; lift: number; side: number; hitYet: boolean; /** What gets through to it, if not everything. */ shield?: (d: number, w: Blow) => number; mark: Target; proxy: Guard; off: boolean; gone: boolean; bow: number }
interface Bolt { pos: V3; vel: V3; age: number; by: Live | null; dmg: number; size: number; rgb: Rgb }
interface Drop { pos: V3; vel: V3; age: number; what: 'coin' | 'heart'; n: number }
export interface Rules { /** How much harder than at the top. */ k: number; /** Whoever is at peace, as long as it lasts. */ calm?(room: number): boolean; dead?(f: Live): void; /** Somebody at peace has been hit. */ struck?(room: number): void; wide?: number }

export class Foes {
  readonly all: Live[] = []; readonly bolts: Bolt[] = []; private drops: Drop[] = []; private rng: Rng; private voiceAt = 0; private was = V(); readonly vel = V(); private boltAt = -9; readonly rgb: Rgb;
  constructor(readonly c: Ctx, readonly deck: DelveDeck, readonly view: FoeView, plans: readonly Plan[], readonly rules: Rules, gone: (i: number) => boolean) {
    this.rng = new Rng(deck.def.seed ^ 0xf0e5); this.rgb = deck.kit.look.accent; plans.forEach((p, i) => { if (p.k === 'bug' || p.k === 'crew' || gone(i)) return; this.add(p.k, V(p.x, p.y, p.z), p.r, p.room, p.seed, i); });
  }
  add(kind: Own, at: V3, r: number, room: number, seed: number, i = -1, size = 1): Live {
    this.view.ready(kind); const K = KINDS[kind], hp = K.hp * this.rules.k * size, q = new Rng(seed), f: Live = { i, kind, pos: at.clone(), vel: V(), r, hp, max: hp, state: 'rest', t: q.range(0, 2), room, home: at.clone(), size: size * (kind === 'mite' ? q.range(0.95, 1.35) : q.range(0.94, 1.07)), walk: q.range(0, 6), arm: 0, lean: 0, fall: 0, eye: 0, flash: 0, seed: q.range(0, 9), who: null, seen: 99, sees: false, path: [], think: q.range(0, 0.4), cool: q.range(0.4, 1.6), dir: V(0, 0, 1), left: 0, cold: 0, burn: 0, lift: 0, side: q.chance(0.5) ? 1 : -1, hitYet: false, mark: null!, proxy: null!, off: false, gone: false, bow: 0 };
    if (kind === 'shot') f.pos.y += 1.7; f.mark = { key: f, mid: V(), r: K.r * size * 1.1, dead: false, foe: false, blow: (w) => this.blow(f, w) }; f.proxy = { id: 9500 + this.all.length, state: 'fight', pos: V(), vel: f.vel, face: V(0, 0, 1), look: { crouch: 0 } } as unknown as Guard; this.all.push(f); return f;
  }
  get fighting() { return this.all.some((f) => f.state !== 'dead' && f.state !== 'rest' && !f.off); }
  alive(room?: number) { let n = 0; for (const f of this.all) if (f.state !== 'dead' && (room === undefined || f.room === room)) n++; return n; }
  private midOf(f: Live, o: V3) { return o.copy(f.pos).setY(f.pos.y + KINDS[f.kind].mid * f.size * (1 - f.fall * 0.6)); }

  // ---- Being hit

  blow(f: Live, w: Blow) {
    const { c } = this, K = KINDS[f.kind]; if (f.state === 'dead' || f.off) return; let d = w.damage, soft = !!w.head; if (this.rules.calm?.(f.room)) this.rules.struck?.(f.room); this.wake(f.room, f);
    if (f.kind === 'brute') { const front = -(w.dir.x * Math.sin(f.r) + w.dir.z * Math.cos(f.r)), open = f.state === 'after' || f.state === 'stun'; if (w.how !== 'blast' && front > 0.1 && !open) { d *= 0.4; soft = false; this.deck.rays.sparks(3, w.at.x, w.at.y, w.at.z, 2.5, [1, 0.75, 0.4]); } else if (front < -0.25 || open) { d *= 1.9; soft = true; } } else if (soft) d *= 1.5;
    if (f.state === 'stun') d *= 1.4; if (f.shield) d = f.shield(d, w); f.hp -= d; f.flash = 0.5; if (w.how === 'cold') f.cold = Math.min(1, f.cold + 0.12); if (w.how === 'fire') f.burn = 2.5; const push = (w.punch / K.mass) * (w.how === 'shove' || w.how === 'blast' ? 1 : 0.35); f.vel.addScaledVector(w.dir, push); if (w.how === 'lift') f.lift = 2.2; if (push > 6 && f.kind !== 'brute') this.stun(f, 0.9);
    const dead = f.hp <= 0; c.armed.fight?.onHit(soft ? 'head' : 'body', dead, null); if (dead) this.die(f, w.dir);
  }
  stun(f: Live, t: number) { if (f.state === 'dead') return; f.state = 'stun'; f.t = 0; f.left = t; f.arm = 0; }
  die(f: Live, dir: V3) {
    const { deck, c } = this, m = this.midOf(f, a); f.hp = 0; f.state = 'dead'; f.t = 0; f.mark.dead = true; f.mark.foe = false; f.proxy.state = 'down'; f.vel.addScaledVector(dir, 2); const n = this.near(f.pos); deck.rays.sparks(f.kind === 'mite' ? 8 : 22, m.x, m.y, m.z, 4, this.rgb, 3, 0.035); deck.rays.puff(f.kind === 'brute' ? 12 : 5, m.x, m.y, m.z, 0.5 * f.size, [0.25, 0.22, 0.2], { a: 0.25, size: 0.5 }); const s = deck.F.delve.sort; if (s === 'crypt') c.audio.rap('wood', n, 1); else if (s === 'library') c.audio.rap('soft', n, 1); else c.audio.scrape(0.6 * n); if (f.kind === 'brute') { c.audio.boom(14, n); c.shake(0.35 * n); }
    const r = this.rng, k = f.kind === 'mite' ? 0.16 : f.kind === 'brute' ? 1 : 0.62; if (r.chance(k)) this.drop(m, 'coin', Math.round((f.kind === 'brute' ? 45 : f.kind === 'mite' ? 5 : 11) * (1 + deck.F.n * 0.18) * r.range(0.7, 1.4))); if (r.chance(f.kind === 'brute' ? 1 : f.kind === 'mite' ? 0.07 : 0.24)) this.drop(m, 'heart', f.kind === 'brute' ? 45 : 18); this.rules.dead?.(f);
  }
  drop(at: V3, what: Drop['what'], n: number) { const r = this.rng; this.drops.push({ pos: at.clone(), vel: V(r.range(-2, 2), 4, r.range(-2, 2)), age: 0, what, n }); }
  /** Everybody in a room looks up at once. */
  wake(room: number, by?: Live) { if (by && by.state !== 'rest') return; let any = false; for (const f of this.all) if (f.room === room && f.state === 'rest' && !f.off && (!this.rules.calm?.(f.room) || by)) { f.state = 'hunt'; f.t = 0; f.cool = this.rng.range(0.5, 1.9); f.seen = 0; any = true; } if (any) this.voice(by ?? this.all.find((f) => f.room === room)!, true); }
  private voice(f: Live, loud = false) { const { c, deck } = this; if (c.time < this.voiceAt) return; this.voiceAt = c.time + 1.1; const n = this.near(f.pos) * (loud ? 1 : 0.7), s = deck.F.delve.sort; if (s === 'crypt') c.audio.rap('wood', n, 0.6); else if (s === 'library') c.audio.whoosh(0.5 * n); else if (s === 'pumps') c.audio.bubbles(4, n); else if (s === 'hold') c.audio.machine('step', n); else c.audio.machine('wake', n * 0.7); }
  near(p: V3) { return 1 / (1 + (this.c.feet?.distanceTo(p) ?? 40) / 11); }

  // ---- Doing things to others

  /** Everybody about, whoever's side they are on, gets what is going. */
  burst(at: V3, r: number, dmg: number, o: { by?: Live | null; own?: number; fling?: number; high?: number; mine?: number } = {}) {
    const { c } = this, f = c.armed.fight, feet = c.feet, high = o.high ?? 2.2; if (feet && Math.hypot(feet.x - at.x, feet.z - at.z) < r + 0.3 && Math.abs(feet.y - at.y) < high) { this.strike(null, dmg * (o.mine ?? 1), at); if (o.fling) c.shove(d0.set(feet.x - at.x, 0, feet.z - at.z).normalize().multiplyScalar(o.fling).setY(3.5), 0.5); }
    for (const q of f?.allies ?? []) if (q.state !== 'down' && Math.hypot(q.pos.x - at.x, q.pos.z - at.z) < r + 0.3 && Math.abs(q.pos.y - at.y) < high) this.strike(q, dmg * 0.6, at);
    for (const g of f?.near?.(at, r + 0.6) ?? []) if (!g.dead && g.key !== o.by) { const dir = V().copy(g.mid).sub(at).setY(0.4).normalize(); g.blow({ damage: dmg * (o.own ?? 1.6), dir, at: g.mid.clone(), punch: 6, how: 'blast', arm: ARM }); }
  }
  /** What share of a blow lands on the player. */ ease = 1;
  strike(who: Comrade | null, dmg: number, from: V3) { const { c } = this, f = c.armed.fight; if (who) { f?.maul(who, dmg * 0.6, V().copy(who.pos).sub(from).setY(0).normalize()); return; } dmg *= this.ease; if (f) f.hurt(dmg, from); else c.hurt(dmg); c.shake(Math.min(0.6, dmg / 40)); }
  fire(from: V3, to: V3, speed: number, dmg: number, by: Live | null, rgb = this.rgb, size = 0.16) { this.bolts.push({ pos: from.clone(), vel: to.clone().sub(from).normalize().multiplyScalar(speed), age: 0, by, dmg, size, rgb }); this.c.audio.shot('mortar', this.near(from) * 0.6, false); }

  // ---- Every frame

  private spies(f: Live, p: V3) { a.copy(f.pos); a.y += f.kind === 'shot' ? 0 : KINDS[f.kind].mid * 1.3 * f.size; b.copy(p); b.y += 1.2; return this.deck.sight(a, b); }
  private choose(f: Live, feet: V3) {
    const fight = this.c.armed.fight; let best = f.pos.distanceTo(feet) * 0.9, who: Comrade | null = null, see = best < 30 && this.spies(f, feet); if (!see) best += 14; for (const q of fight?.allies ?? []) { if (q.state === 'down') continue; const d = f.pos.distanceTo(q.pos); if (d + 2 < best && this.spies(f, q.pos)) { best = d; who = q; see = true; } } f.who = who; f.sees = see; if (see) f.seen = 0;
  }
  update(dt: number) {
    const { c, deck } = this, feet = c.feet, fight = c.armed.fight, F = deck.F, S = F.stone, N = F.nodes; if (feet && dt > 1e-4) { const v = a.copy(feet).sub(this.was).divideScalar(dt); if (v.length() < 25) this.vel.lerp(v, Math.min(1, dt * 9)); this.was.copy(feet); }
    const room = deck.room; let telling = 0; for (const f of this.all) if ((f.state === 'tell' || f.state === 'act') && !f.who && f.kind !== 'mite') telling++;
    for (const f of this.all) {
      if (f.gone || f.off) continue; const K = KINDS[f.kind], fast = K.run * (1 - f.cold * 0.6); f.t += dt; f.flash *= Math.exp(-dt * 9); f.cold = Math.max(0, f.cold - dt * 0.14); if (f.burn > 0 && f.state !== 'dead') { f.burn -= dt; f.hp -= dt * 9; if (this.rng.chance(dt * 14)) { const m = this.midOf(f, a); deck.rays.mote(m.x, m.y, m.z, 0, 1.4, 0, 0.6, 0.12, [1, 0.4, 0.08], 0.8); } if (f.hp <= 0) this.die(f, d0.set(0, 0, 0)); }
      const calm = this.rules.calm?.(f.room) ?? false; f.eye += ((f.state === 'rest' ? (calm ? 0.5 : 0.12) : f.state === 'dead' ? 0 : f.state === 'stun' ? 0.3 + 0.3 * Math.sin(f.t * 30) : f.state === 'tell' ? 1.7 : 1) - f.eye) * damp(8, dt);
      if (f.state === 'dead') { f.fall = Math.min(1, f.fall + dt * 2.6); f.arm *= 0.9; f.vel.multiplyScalar(Math.exp(-dt * 4)); this.move(f, dt); if (f.t > 9) f.gone = true; continue; }
      if (!feet) continue; const to = f.who?.pos ?? feet, far = Math.hypot(to.x - f.pos.x, to.z - f.pos.z); let wx = 0, wz = 0, speed = 0, face: V3 | null = null;
      if (calm && f.state !== 'rest' && f.state !== 'stun') { f.state = 'rest'; f.arm = 0; f.path = []; f.hp = Math.min(f.max, f.hp + dt * 20); }
      switch (f.state) {
        case 'rest': { f.arm = 0; if (calm) { const d = f.pos.distanceTo(feet); f.bow += ((d < 4.5 ? 0.5 : 0) - f.bow) * damp(3, dt); if (d < 8) face = feet; if (f.home.distanceTo(f.pos) > 1.5) { wx = f.home.x - f.pos.x; wz = f.home.z - f.pos.z; speed = 1; face = null; } } else { f.bow *= 0.95; f.think -= dt; if (f.think < 0) { f.think = 0.3; const d = f.pos.distanceTo(feet); if ((room === f.room || d < 9) && d < (c.walker && c.walker.speed < 1.8 ? 10 : 19) && Math.abs(f.pos.y - feet.y) < 7 && this.spies(f, feet)) this.wake(f.room); } } break; }
        case 'hunt': {
          f.bow = 0; f.seen += dt; f.cool -= dt; f.think -= dt; f.arm *= Math.exp(-dt * 9); if (f.think < 0) { f.think = 0.28 + this.rng.range(0, 0.15); this.choose(f, feet); if (!f.sees && N.length) { const at = nearest(N, f.pos), go = nearest(N, to); f.path = at >= 0 && go >= 0 ? route(N, at, go).slice(0, 14) : []; if (f.path.length > 1) { const p = N[f.path[1]!]!.pos; if (f.pos.distanceTo(b.set(p[0], p[1], p[2])) < 5 && !S.ray(a.copy(f.pos).setY(f.pos.y + (f.kind === 'shot' ? 0 : 0.8)), d0.copy(b).setY(b.y + 0.8).sub(a).normalize(), a.distanceTo(b) - 0.2)) f.path.shift(); } } else f.path = []; }
          if (f.seen > 16) { f.state = 'rest'; f.path = []; f.t = 0; break; }
          const high = Math.abs(to.y - f.pos.y) < 1.6; if (f.sees) face = to;
          if (f.sees && (high || f.kind === 'shot')) {
            const dx = (to.x - f.pos.x) / (far || 1), dz = (to.z - f.pos.z) / (far || 1);
            if (f.kind === 'shot') { const want = far > 12 ? 1 : far < 6.5 ? -1 : 0; wx = dx * want + -dz * f.side * 0.7; wz = dz * want + dx * f.side * 0.7; speed = fast * (want ? 1 : 0.6); if (this.rng.chance(dt * 0.35)) f.side = -f.side; if (f.cool <= 0 && far < 24 && c.time - this.boltAt > 0.5) { f.state = 'tell'; f.t = 0; this.boltAt = c.time; c.audio.whirr(0, 0.3, 0); } }
            else if (f.kind === 'rush') { wx = dx; wz = dz; speed = far > 5 ? fast * 1.15 : fast * 0.35; if (far < 5.5) { wx = dx * 0.3 - dz * f.side; wz = dz * 0.3 + dx * f.side; if (f.cool <= 0 && (telling < 2 || f.who)) { f.state = 'tell'; f.t = 0; telling++; c.audio.whoosh(0.35 * this.near(f.pos)); } } }
            else if (f.kind === 'brute') { wx = dx; wz = dz; speed = far > 2.4 ? fast * (far > 8 ? 1.5 : 1) : 0; if (far < 3.6 && f.cool <= 0) { f.state = 'tell'; f.t = 0; c.audio.grind(this.near(f.pos), 1); } }
            else { wx = dx; wz = dz; speed = fast; const w = Math.sin(f.t * 5 + f.seed) * 0.7; wx -= dz * w; wz += dx * w; if (far < 2.9 && f.cool <= 0) { f.state = 'tell'; f.t = 0; } }
          } else if (f.path.length) { const p = N[f.path[0]!]!.pos; wx = p[0] - f.pos.x; wz = p[2] - f.pos.z; if (Math.hypot(wx, wz) < 0.7) f.path.shift(); speed = fast; } else if (f.sees) { wx = to.x - f.pos.x; wz = to.z - f.pos.z; speed = far > 1 ? fast : 0; }
          break; }
        case 'tell': { const k = saturate(f.t / K.tell); face = f.t < K.tell * 0.8 ? to : null; f.arm = k; f.lean = f.kind === 'mite' ? -0.3 * k : -0.18 * k; const m = this.midOf(f, a); deck.rays.glow(m.x, m.y + (f.kind === 'rush' ? 0.9 : 0), m.z, 0.5 + k * (f.kind === 'brute' ? 1.4 : 0.6), this.rgb, 0.5 * k); if (f.kind === 'brute') { const q = this.front(f, 1.7); deck.rays.ring(q.x, f.pos.y + 0.06, q.z, 3.3, [1, 0.3, 0.1], 0.35 + 0.6 * k, 0.12 * k); } if (f.kind === 'shot') { b.copy(to).setY(to.y + 1.1); deck.rays.beam(f.pos.x, f.pos.y, f.pos.z, b.x, b.y, b.z, 0.03, this.rgb, 0.5 * k); }
          if (f.t >= K.tell) { f.state = 'act'; f.t = 0; f.hitYet = false; f.left = f.kind === 'shot' ? 1 + (F.n > 3 ? 1 : 0) + (F.n > 7 ? 1 : 0) : 0; f.dir.set(Math.sin(f.r), 0, Math.cos(f.r)); if (f.kind === 'rush') c.audio.whoosh(0.7 * this.near(f.pos)); } break; }
        case 'act': {
          if (f.kind === 'rush') { f.arm = clamp(1 - f.t * 6, -1, 1); f.lean = 0.35; f.vel.x = f.dir.x * 9.5; f.vel.z = f.dir.z * 9.5; const d = Math.hypot(to.x - f.pos.x, to.z - f.pos.z); if (!f.hitYet && d < 1.25 && Math.abs(to.y - f.pos.y) < 1.5) { f.hitYet = true; this.strike(f.who, K.hit * (0.85 + this.rules.k * 0.15), f.pos); if (!f.who) c.shove(d0.copy(f.dir).multiplyScalar(5).setY(2), 0.15); c.audio.thump(0.9, 6); } const x = f.pos.x, z = f.pos.z; this.move(f, dt); const gone = Math.hypot(f.pos.x - x, f.pos.z - z); if (f.t > 0.08 && gone < 9.5 * dt * 0.35) { this.stun(f, 2.3); const m = this.midOf(f, a); deck.rays.sparks(18, m.x + f.dir.x * 0.5, m.y, m.z + f.dir.z * 0.5, 4, [1, 0.8, 0.4]); c.audio.rap(F.delve.sort === 'crypt' ? 'wood' : 'metal', this.near(f.pos), 1); c.shake(0.15 * this.near(f.pos)); } else if (f.t > 0.62) { f.state = 'after'; f.t = 0; f.left = 0.75; } continue; }
          if (f.kind === 'shot') { face = to; if (f.t > 0.24) { f.t = 0; f.left--; const sp = 11 + F.n * 0.35, t = f.pos.distanceTo(to) / sp; b.copy(to).setY(to.y + 1.05); if (!f.who) b.addScaledVector(this.vel, Math.min(0.5, t * 0.45)).setY(to.y + 1.05); this.fire(this.front(f, 0.4).setY(f.pos.y), b, sp, K.hit * (0.85 + this.rules.k * 0.15), f); f.vel.addScaledVector(d0.set(Math.sin(f.r), 0, Math.cos(f.r)), -2); if (f.left <= 0) { f.state = 'after'; f.left = 0.5; f.arm = 0; } } break; }
          if (f.kind === 'brute') { f.arm = clamp(1 - f.t * 9, -1, 1); f.lean = 0.5 * saturate(f.t * 8); if (!f.hitYet && f.t > 0.16) { f.hitYet = true; const q = this.front(f, 1.7).clone(); this.burst(q.setY(f.pos.y), 3.3, K.hit * (0.85 + this.rules.k * 0.15), { by: f, fling: 7, own: 1.4 }); deck.rays.ring(q.x, q.y + 0.06, q.z, 3.3, [1, 0.5, 0.2], 1, 0.4); deck.rays.puff(16, q.x, q.y + 0.2, q.z, 2.2, [0.3, 0.26, 0.22], { a: 0.35, size: 0.8 }); deck.rays.sparks(24, q.x, q.y + 0.1, q.z, 5, [1, 0.7, 0.3]); c.audio.boom(16, this.near(f.pos)); c.shake(0.6 * this.near(f.pos)); } if (f.t > 0.4) { f.state = 'after'; f.t = 0; f.left = 2.1; } break; }
          // A mite jumps.
          if (f.t < dt * 1.5) { f.vel.set(f.dir.x * 7, 3.1, f.dir.z * 7); } { const d = Math.hypot(to.x - f.pos.x, to.z - f.pos.z); if (!f.hitYet && d < 0.8 && Math.abs(to.y - f.pos.y) < 1.6) { f.hitYet = true; this.strike(f.who, K.hit * (0.85 + this.rules.k * 0.15), f.pos); c.audio.snap(0.7, 0.5); } } this.move(f, dt); if (f.t > 0.55) { f.state = 'after'; f.t = 0; f.left = 0.5; } continue; }
        case 'after': { f.arm *= Math.exp(-dt * (f.kind === 'brute' ? 1 : 6)); f.lean = f.kind === 'brute' ? 0.42 : f.lean * 0.9; if (f.t > f.left) { f.state = 'hunt'; f.t = 0; f.lean = 0; f.cool = (f.kind === 'mite' ? 0.7 : f.kind === 'shot' ? 2.3 : f.kind === 'brute' ? 1.1 : 1.5) * this.rng.range(0.75, 1.35); } break; }
        case 'stun': { f.lean = 0.3 + 0.1 * Math.sin(f.t * 9); f.arm *= 0.9; if (f.t > f.left) { f.state = 'hunt'; f.t = 0; f.lean = 0; f.cool = 0.5; } break; }
      }
      if (f.state === 'hunt' || f.state === 'rest') f.lean += ((f.state === 'rest' ? f.bow : speed > 2.5 ? 0.16 : 0.04) - f.lean) * damp(6, dt);
      // Nobody stands in anybody.
      for (const o of this.all) if (o !== f && o.state !== 'dead' && !o.off) { const dx = f.pos.x - o.pos.x, dz = f.pos.z - o.pos.z, l = Math.hypot(dx, dz), w = (K.r + KINDS[o.kind].r) * 1.15; if (l < w && l > 1e-3) { f.vel.x += (dx / l) * dt * 14; f.vel.z += (dz / l) * dt * 14; } }
      const l = Math.hypot(wx, wz); if (l > 1e-3) { wx /= l; wz /= l; } const k = damp(f.kind === 'mite' ? 9 : 6, dt), sp = f.lift > 0 ? 0 : speed; f.vel.x += (wx * sp - f.vel.x) * k; f.vel.z += (wz * sp - f.vel.z) * k; const going = Math.hypot(f.vel.x, f.vel.z), want = face ? Math.atan2(face.x - f.pos.x, face.z - f.pos.z) : going > 0.3 ? Math.atan2(f.vel.x, f.vel.z) : f.r, turn = Math.atan2(Math.sin(want - f.r), Math.cos(want - f.r)); f.r += clamp(turn, -1, 1) * Math.min(1, dt * (f.kind === 'brute' ? 1.9 : f.state === 'rest' ? 2 : 7)); f.walk += going * dt * (f.kind === 'brute' ? 1.7 : f.kind === 'mite' ? 9 : 2.6); this.move(f, dt);
    }
    this.fly(dt, feet); this.gather(dt, feet); if (fight) for (const f of this.all) if (f.state !== 'dead' && f.state !== 'rest' && !f.off) { f.proxy.pos.copy(f.pos); f.proxy.pos.y += KINDS[f.kind].mid * f.size - 1.05; fight.beasts.push(f.proxy); }
  }
  private front(f: Live, d: number) { return d0.set(f.pos.x + Math.sin(f.r) * d, f.pos.y, f.pos.z + Math.cos(f.r) * d); }
  private move(f: Live, dt: number) {
    const S = this.deck.F.stone, K = KINDS[f.kind], p = f.pos, hover = f.kind === 'shot' && f.state !== 'dead'; if (f.lift > 0) { f.lift -= dt; f.vel.y += (1.2 - f.vel.y) * damp(4, dt); } else if (!hover) f.vel.y -= 16 * dt; const ox = p.x, oz = p.z, oy = p.y; p.x += f.vel.x * dt; p.z += f.vel.z * dt; p.y += f.vel.y * dt; a.copy(p); if (hover) a.y -= 1; S.collide(a, K.r * 0.85); p.x = a.x; p.z = a.z; let fl = S.floor(p.x, hover ? p.y : Math.max(p.y, oy), p.z);
    if (!hover && f.state !== 'dead' && fl < oy - 1.3 && f.state !== 'stun' && Math.hypot(f.vel.x, f.vel.z) < 8.5) { p.x = ox; p.z = oz; f.vel.x = f.vel.z = 0; fl = S.floor(ox, oy, oz); } // Not off an edge, unless thrown, or in too much of a hurry.
    if (hover) { const y = Math.max(fl, p.y - 4) + 1.75 + 0.35 * Math.sin(f.seed + this.c.time * 0.6), top = S.ceiling(p.x, p.y - 0.9, p.z) - 0.5; f.vel.y += ((Math.min(top, y) - p.y) * 3 - f.vel.y) * damp(5, dt); } else if (p.y <= fl) { p.y = fl; f.vel.y = 0; } else if (f.vel.y <= 0 && p.y - fl < 0.4) p.y += (fl - p.y) * damp(18, dt); if (p.y < -40 && f.state !== 'dead') this.die(f, d0.set(0, 0, 0));
  }
  private fly(dt: number, feet: V3 | null) {
    const { deck, c } = this, fight = c.armed.fight, B = this.bolts; for (let i = B.length - 1; i >= 0; i--) {
      const q = B[i]!, l = q.vel.length(), step = l * dt; q.age += dt; a.copy(q.vel).divideScalar(l || 1); let hit = q.age > 5 || !!deck.ray(q.pos, a, step + 0.05); q.pos.addScaledVector(q.vel, dt); const p = q.pos; deck.rays.glow(p.x, p.y, p.z, q.size * 2.6, q.rgb, 0.95); deck.rays.beam(p.x, p.y, p.z, p.x - a.x * 0.7, p.y - a.y * 0.7, p.z - a.z * 0.7, q.size * 0.55, q.rgb, 0.8);
      if (!hit && feet && q.age > 0.03 && Math.hypot(p.x - feet.x, p.z - feet.z) < 0.42 + q.size && p.y > feet.y && p.y < feet.y + 1.75) { this.strike(null, q.dmg, b.copy(p).addScaledVector(q.vel, -0.2)); hit = true; } if (!hit) for (const o of fight?.allies ?? []) if (o.state !== 'down' && Math.hypot(p.x - o.pos.x, p.z - o.pos.z) < 0.45 && p.y > o.pos.y && p.y < o.pos.y + 1.8) { this.strike(o, q.dmg, p); hit = true; break; }
      if (!hit) for (const f of this.all) if (f !== q.by && f.state !== 'dead' && !f.off && this.midOf(f, b).distanceTo(p) < KINDS[f.kind].r * f.size + 0.15) { this.blow(f, { damage: q.dmg * 1.2, dir: a.clone(), at: p.clone(), punch: 3, how: 'shot', arm: ARM }); hit = true; break; }
      if (hit) { deck.rays.sparks(7, p.x, p.y, p.z, 2.6, q.rgb); deck.rays.glow(p.x, p.y, p.z, 1, q.rgb, 1); B.splice(i, 1); }
    }
  }
  private gather(dt: number, feet: V3 | null) {
    const { deck, c } = this; for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]!, p = d.pos, near = feet ? p.distanceTo(a.copy(feet).setY(feet.y + 0.8)) : 99; d.age += dt; if (near < 3.4 && d.age > 0.5) { d.vel.lerp(b.copy(a).sub(p).normalize().multiplyScalar(9), damp(7, dt)); } else { d.vel.y -= 12 * dt; d.vel.x *= Math.exp(-dt * 1.5); d.vel.z *= Math.exp(-dt * 1.5); } p.addScaledVector(d.vel, dt); const f = deck.F.stone.floor(p.x, p.y + 0.3, p.z) + 0.25; if (near >= 3.4 && p.y < f) { p.y = f; d.vel.y *= -0.35; if (Math.abs(d.vel.y) < 0.6) d.vel.y = 0; } const rgb: Rgb = d.what === 'coin' ? [1, 0.68, 0.18] : [0.25, 1, 0.55]; deck.rays.glow(p.x, p.y + Math.sin(d.age * 3) * 0.05, p.z, d.what === 'coin' ? 0.3 : 0.42, rgb, 0.9); deck.rays.glow(p.x, p.y, p.z, 0.1, [1, 1, 1], 0.8);
      if (near < 0.75 && d.age > 0.4) { this.drops.splice(i, 1); if (d.what === 'coin') { c.deals.earn(d.n); c.audio.coin(); } else { const K = c.armed.kit; K.hull = Math.min(100, K.hull + d.n); c.audio.pocket(); deck.rays.ring(feet!.x, feet!.y + 0.1, feet!.z, 1, rgb, 0.8, 0.2); } } else if (d.age > 90) this.drops.splice(i, 1); }
  }
  draw(dt: number, time: number) { void dt; const V0 = this.view; V0.begin(); for (const f of this.all) { if (f.gone || f.off || (this.deck.kit.seen.get(f.room) === undefined && f.state === 'rest')) continue; V0.draw({ kind: f.kind, x: f.pos.x, y: f.pos.y - (f.state === 'dead' && f.t > 6.5 ? (f.t - 6.5) * 0.4 : 0), z: f.pos.z, r: f.r, size: f.size, walk: f.walk, stride: saturate(Math.hypot(f.vel.x, f.vel.z) / 2.4), arm: f.arm, lean: f.lean, fall: f.fall, eye: f.eye, flash: f.flash, seed: f.seed, t: time }); } }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null, bd = max; for (const f of this.all) { if (f.state === 'dead' || f.off || f.gone) continue; const K = KINDS[f.kind], m = this.midOf(f, b), R = K.r * f.size, h = f.kind === 'rush' || f.kind === 'brute' ? (K.top - K.mid * 0.3) * f.size * 0.62 : 0; // A few balls, one on top of the other.
      for (const k of h ? [-0.8, 0, 0.85] : [0]) { const x = m.x - from.x, y = m.y + k * h - from.y, z = m.z - from.z, t = x * dir.x + y * dir.y + z * dir.z; if (t < 0 || t > bd + R) continue; const o = x * x + y * y + z * z - t * t, rr = R * (k > 0 ? 0.75 : 1); if (o > rr * rr) continue; const d = Math.max(0, t - Math.sqrt(rr * rr - o)); if (d < bd) { bd = d; f.mark.mid.copy(m); f.mark.foe = f.state !== 'rest'; best = { d, head: k > 0 && f.kind === 'rush', t: f.mark }; } } } return best; },
    near: (at, r, out) => { for (const f of this.all) { if (f.state === 'dead' || f.off || f.gone) continue; this.midOf(f, f.mark.mid); f.mark.foe = f.state !== 'rest'; if (f.mark.mid.distanceTo(at) < r + f.mark.r) out.push(f.mark); } },
    noise: (at, loud) => { for (const f of this.all) if (f.state === 'rest' && !f.off && !this.rules.calm?.(f.room) && f.pos.distanceTo(at) < Math.min(20, loud * 0.5) && (f.room === this.deck.roomAt(at).id)) { this.wake(f.room); return; } },
  };
  dispose() { this.view.dispose(); }
}
import { SMALL_ARM } from '../../../universe/smallarms';
/** What a wall, a hammer or a falling block counts as. */
export const ARM = SMALL_ARM.shove;
function nearest(N: readonly { pos: readonly [number, number, number] }[], p: V3) { let k = -1, bd = 1e9; for (let i = 0; i < N.length; i++) { const q = N[i]!.pos, d = (q[0] - p.x) ** 2 + 3 * (q[1] - Math.min(p.y, p.y)) ** 2 + (q[2] - p.z) ** 2; if (d < bd) { bd = d; k = i; } } return k; }
