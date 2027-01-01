import * as THREE from 'three';
import { clamp, damp, lerp, saturate } from '../../../core/math';
import { Puff } from '../../../render/crashfx';
import type { P3 } from '../../../render/life-mesh';
import type { Ring } from '../../../render/steads/lair-fx';
import { GiantBody, type GiantShape, type Part } from '../../../render/steads/lair-body';
import type { Glints, Kit } from '../../../render/stationkit';
import { Solids } from '../../../universe/solids';
import type { Act, Ctx, Sight } from '../../field';
import type { Blow, Quarry, Target } from '../../munitions';
import { V, type V3 } from '../../places/open';
import type { Back } from './back';
import type { Lair } from './place';

/**
 * What every giant has: a body that stands on the ground, parts that can be hit, floors that move about with it, a temper that gives fair
 * warning, a way of losing, and a memory. What each of them is like, and what it wants, is in a file of its own.
 */
export const turnTo = (from: number, to: number) => ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
const a = V(), b = V(), d = V(), e = V(), up = V(), m4 = new THREE.Matrix4();

/** One thing it does to people who insist. `wind` is the warning, and is never left out. Seconds. */
export interface Move {
  id: string; /** Metres to the player it is good for. */ from: number; to: number; /** Not before it has lost this much of its patience: 0, 1 or 2. */ phase?: number; wind: number; go: number; rest: number; /** Shows where it will land. */ mark?(): { x: number; z: number; r: number } | null;
  begin?(): void; winding?(f: number, dt: number): void; run(f: number, dt: number): void; end?(): void;
}
/** A floor that goes about with a bone: metres, from `o` of the resting body. */
export interface Deck { bone: number; o: P3; S: Solids; /** Ground of its own, if it is not all floors and boxes. */ high?(x: number, z: number): number | null; now: THREE.Matrix4; inv: THREE.Matrix4; was: THREE.Matrix4; /** For things built on it. */ group: THREE.Group; on: boolean; reach: number }
export interface Words {
  /** What sort of thing it is, as the people here put it. */ kind: string;
  what: string; /** How to get near it and live. */ near: string; /** What is the matter with it. */ want: string; /** Somebody tried, once. */ fight: string; friend: string; slain: string; gone: string; /** The first thing said to a stranger. */ hail: string;
  /** What the player takes away from it if they must. */ trophy: string; trophySay: string;
}
export type Mood = 'calm' | 'warned' | 'rage' | 'dazed' | 'beaten' | 'leaving' | 'dead' | 'away';
interface Lob { at: V3; v: V3; t: number; T: number; r: number; hurt: number; ring: Ring | null; fire: boolean }
interface Wave { x: number; z: number; r: number; v: number; far: number; hurt: number; ring: Ring | null; hit: boolean }

export abstract class Giant {
  body!: GiantBody; parts: Part[] = []; private ends: { p: Part; a: V3; b: V3; t: Target; mid: V3 }[] = []; readonly decks: Deck[] = [];
  mood: Mood = 'calm'; /** Seconds in this mood. */ t = 0; hp = 1; most = 1; phase = 0; readonly nose = V();
  /** Patch metres. */ get x() { return this.body.at.x; } get z() { return this.body.at.z; } set x(v: number) { this.body.at.x = v; } set z(v: number) { this.body.at.z = v; } get yaw() { return this.body.yaw; } set yaw(v: number) { this.body.yaw = v; }
  /** Metres a second, and a walk. */ v = 0; pace = 2.2; /** Radians a second. */ turns = 0.35;
  protected move: Move | null = null; protected stage: 'wind' | 'go' | 'rest' | null = null; protected st = 0; private cool = 3; private ring: Ring | null = null; protected last = '';
  private lobs: Lob[] = []; private waves: Wave[] = []; private falls = 0; private hurtAt = -99; private tried = 0; protected heat = 0; /** Recent pain, for flinching. */ flinch = 0; private out = 0; /** Who has hold of the player's feet. */ carrying: Deck | null = null; private voiceAt = 6; private told = new Set<string>();
  /** Where it has been called to. */ called: { x: number; z: number; t: number } | null = null;
  /** Whoever sits on it, metres a second upwards, and metres off the ground. */ rider: Back | null = null; rise = 0; aloft = 0; /** Not solid, for a moment, to those who ride it. */ ghost = false;
  /** The rider has got off. */ let?(): void;
  abstract readonly words: Words;
  abstract readonly moves: readonly Move[];
  /** Metres from nose to tail, about, for how far off things are noticed. */ abstract readonly long: number;
  constructor(readonly P: Lair) {}
  get c(): Ctx { return this.P.c; } get me(): V3 { return this.P.me; } get rng() { return this.P.rng; }
  protected make(shape: GiantShape, hp: number, parts: Part[]) {
    this.body = new GiantBody(this.P.c.world, this.P.body.lit, this.P.group, shape, this.P.clock); this.hp = this.most = hp; this.parts = parts;
    this.ends = parts.map((p) => { const mid = V(), self = this; return { p, a: V(), b: V(), mid, t: { key: p, get r() { return p.r * self.body.size; }, get dead() { return !self.able; }, get foe() { return self.mood === 'rage'; }, get meek() { return self.mood !== 'rage'; }, mid, blow: (q: Blow) => self.struck(q, p) } as Target }; });
  }
  /** Alive and about. */ get able() { return this.mood !== 'dead' && this.mood !== 'away' && this.mood !== 'leaving'; }
  get friend() { return this.P.did('friend'); }
  /** Metres from its skin to the player, about. */ get near() { let n = 1e9; const h = a.copy(this.me).setY(this.me.y + 1); for (const q of this.ends) n = Math.min(n, near(h, q.a, q.b, b) - q.p.r * this.body.size); return Math.max(0, n); }
  get gap() { return Math.hypot(this.me.x - this.x, this.me.z - this.z); }
  /** Which way the player is from it, as a heading. */ get toMe() { return Math.atan2(this.me.x - this.x, this.me.z - this.z); }
  /** 0 to 1: how well something at patch metres is heard. */ loud(x = this.x, z = this.z, reach = 260) { return Math.pow(saturate(1 - Math.hypot(this.me.x - x, this.me.z - z) / reach), 1.5); }

  // ---- For each of them to say
  /** Puts it where it begins. Everything is known by now, and the ground can be asked. */ abstract begin(): void;
  /** Going about its business. */ protected abstract live(dt: number): void;
  /** Between blows. */ protected abstract stalk(dt: number): void;
  /** Where the bones are. */ protected abstract pose(dt: number): void;
  /** Things to do about it. */ acts(_o: Act[]): void { /* Nothing, if nothing is said. */ }
  sights(_o: Sight[]): void { /* Nothing in particular. */ }
  /** Lights of its own. */ shine?(g: Glints, k: number): void;
  /** The state it is in, in two words. */ abstract state(): string;
  protected onPhase(_n: number): void { /* Roars, and no more. */ }
  /** How much a part minds just now. */ protected softness(p: Part) { return p.soft; }
  /** Called. What it does about it, if anything. */ whistled(): boolean | string { return false; }
  /** Grown into the ground: it goes down, if it goes. */ rooted = false;
  /** Things to do here when it is not about any more. */ after(_o: Act[]): void { /* Nothing. */ }
  voice(k: number, what: 'song' | 'roar' | 'groan' = 'song') { const n = this.loud(); if (n < 0.02) return; if (what === 'song') this.c.audio.song(n * k, this.long / 24, this.P.stead.seed % 7); else if (what === 'groan') this.c.audio.groan(n * k); else { this.c.audio.beast('roar', n * k, 3.4); this.c.audio.rumble(1.2 * k, n, 'roar'); } }

  // ---- Getting about
  /** One step towards somewhere. Returns how far it still is. */
  protected walk(dt: number, x: number, z: number, v: number, stop = 2, turns = this.turns): number {
    const dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz), w = turnTo(this.yaw, Math.atan2(dx, dz)), want = far > stop ? v * saturate((far - stop) / (v * 1.6 + 0.5) + 0.12) * Math.max(0.12, Math.cos(w)) : 0; if (far > stop) this.face(dt, this.yaw + w, turns); this.v += (want - this.v) * damp(1.6, dt); this.go(dt); return far;
  }
  protected face(dt: number, to: number, turns = this.turns) { const w = turnTo(this.yaw, to); this.yaw += clamp(w * 1.8, -turns, turns) * dt; return Math.abs(w); }
  protected go(dt: number) { const at = this.body.at; at.x += Math.sin(this.yaw) * this.v * dt; at.z += Math.cos(this.yaw) * this.v * dt; }
  protected halt(dt: number) { this.v += -this.v * damp(2.4, dt); this.go(dt); }
  /** One moment on the wing: towards somewhere, so high. Returns how far it still is. */
  protected fly(dt: number, x: number, z: number, high: number, v: number, turns = this.turns): number { const dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz), w = turnTo(this.yaw, Math.atan2(dx, dz)); this.face(dt, this.yaw + w, turns); this.v += (v * (far < 30 ? Math.max(0.15, far / 30) : 1) * Math.max(0.35, Math.cos(w)) - this.v) * damp(0.9, dt); this.lift(dt, high, 7); this.go(dt); return far; }
  protected lift(dt: number, high: number, most: number) { const was = this.aloft; this.rise += (clamp((high - this.aloft) * 0.7, -most, most) - this.rise) * damp(1.6, dt); this.aloft = Math.max(0, was + this.rise * dt); if (this.aloft === 0) this.rise = Math.max(0, this.rise); }
  /** Height it stands at: the ground under its middle, taking its time. */ protected settle(dt: number) { const at = this.body.at, g = this.P.land(at.x, at.z) + this.aloft; at.y += (g - at.y) * (dt > 0 ? damp(this.aloft > 0.5 ? 8 : 3, dt) : 1); }

  // ---- Every frame
  to(m: Mood) { this.mood = m; this.t = 0; }
  tick(dt: number) {
    const B = this.body; this.t += dt; this.flinch *= Math.exp(-dt * 3); this.heat = Math.max(0, this.heat - dt * 0.02); this.carry();
    if (this.mood === 'away') { B.root.visible = false; return; } const far = this.gap;
    if (far < 1500 || !this.posed) { if (this.rider) { /* It goes where it is asked to. */ } else if (this.mood === 'rage') this.fight(dt); else if (this.mood === 'calm' || this.mood === 'warned') { if (this.mood === 'warned') { this.face(dt, this.toMe, this.turns * 1.3); this.halt(dt); if (this.t > 9) { this.to('calm'); this.P.say2('It has lost interest in you', ''); } } else this.live(dt); } else if (this.mood === 'dazed') { this.halt(dt); if (this.t > this.daze) this.to('rage'); } else if (this.mood === 'leaving') this.leave(dt); else this.halt(dt); }
    this.settle(dt); B.stand(dt, this.P.clock.value, this.P.hills.length ? this.P.hilly : this.P.ground, this.me);
    // From the far side of the valley nobody can see it bend its knees.
    if (!this.posed || far < 700 || this.P.beat % 3 === 0) { this.pose(dt); this.posed = true; }
    const mad = this.mood === 'rage' ? 0.55 + 0.2 * this.phase : this.mood === 'dazed' ? 0.8 : this.mood === 'warned' ? 0.35 : 0; B.flush += (mad + this.flinch * 0.4 - B.flush) * damp(3, dt); B.weak.value += ((this.mood === 'rage' || this.mood === 'dazed' || this.mood === 'beaten' ? 1 : 0) - B.weak.value) * damp(2, dt); B.show(far); B.root.visible = B.there;
    for (const q of this.ends) { B.where(q.p.bone, q.p.a, q.a); B.where(q.p.bone, q.p.b, q.b); } for (const k of this.decks) this.shift(k); this.carried(); if (far < 320) for (const q of this.ends) this.P.seat.global((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2, (q.a.z + q.b.z) / 2, q.mid);
    const S = B.S; if (S.falls !== this.falls) { this.falls = S.falls; this.foot(); } this.hurl(dt); if ((this.voiceAt -= dt) < 0 && this.able) { this.voiceAt = 14 + 16 * ((S.t * 0.37) % 1); if (this.mood === 'calm') this.hum(); }
  }
  private posed = false; protected daze = 3;
  protected hum() { this.voice(0.7); }
  /** A foot has come down. */ protected foot() { const B = this.body, S = B.S; if (!S.feet) return; let n = 0, k = 1e9; S.feet.at.forEach((p, i) => { if (S.feet!.air[i]! > 0.001) return; const q = B.out(a.copy(p)), w = Math.hypot(q.x - this.last2.x, q.z - this.last2.z); void w; const l = q.distanceTo(this.me); if (l < k) { k = l; n = i; } }); const q = B.out(a.copy(S.feet.at[n]!)), h = this.loud(q.x, q.z, 130 + this.long); if (h < 0.01) return; this.last2.copy(q); this.c.audio.thump(h * S.heavy, 9); if (h > 0.2) this.c.shake(0.22 * h * h * S.heavy); this.P.dust(q.x, q.y + 0.3, q.z, 5, this.body.size * 0.3, 2.2); }
  private last2 = V();
  /** It goes off over the hill, and does not come back. */
  protected leave(dt: number) { if (this.rooted) { this.aloft -= dt * this.long * 0.045; if (this.P.beat % 4 === 0) { this.P.dust(this.x, this.P.ground(this.x, this.z) + 1, this.z, 8, this.long * 0.2, 6); this.c.shake(0.05 * this.loud()); } if (this.t > 30) { this.P.did('gone', true); this.to('away'); } return; } this.face(dt, this.P.away, this.turns * 1.4); this.v += (this.pace * 2.2 - this.v) * damp(0.8, dt); this.go(dt); if (Math.hypot(this.x, this.z) > 560 || this.t > 150) { this.P.did('gone', true); this.to('away'); } }

  // ---- Floors that move
  protected deck(bone: number, o: P3, reach: number, high?: Deck['high']): Deck { const k: Deck = { bone, o, S: new Solids(), high, now: new THREE.Matrix4(), inv: new THREE.Matrix4(), was: new THREE.Matrix4(), group: new THREE.Group(), on: true, reach }; k.S.reach = reach; k.group.matrixAutoUpdate = false; this.P.group.add(k.group); this.decks.push(k); return k; }
  private shift(k: Deck) { k.was.copy(k.now); this.body.frame(k.bone, k.o, k.now); k.inv.copy(k.now).invert(); k.group.matrix.copy(k.now); k.group.matrixWorldNeedsUpdate = true; k.group.visible = this.body.there; }
  private under(k: Deck, p: V3, out: V3): number { out.copy(p).applyMatrix4(k.inv); if (Math.hypot(out.x, out.z) > k.reach) return -Infinity; const h = k.high?.(out.x, out.z), f = h !== null && h !== undefined && out.y > h - 2.2 ? h : -Infinity; return Math.max(f, k.S.floor(out.x, out.y, out.z)); }
  /** Before it moves: which of its floors the player stands on, if any. */
  private carry() { this.carrying = null; const w = this.c.walker; if (!w || this.c.riding || !this.c.feet) return; for (const k of this.decks) if (k.on) { const f = this.under(k, this.me, d); if (f > -1e8 && d.y - f < (w.grounded ? 0.7 : 5) && d.y > f - 1.5) { this.carrying = k; this.foothold.copy(d); return; } } }
  private foothold = V();
  /** And after: they go where it goes. */
  private carried() { const k = this.carrying, w = this.c.walker; if (!k || !w) return; d.copy(this.foothold).applyMatrix4(k.now); const D = e.copy(d).sub(a.copy(this.foothold).applyMatrix4(k.was)); if (D.lengthSq() < 1e-10 || D.lengthSq() > 400) return; this.P.seat.global(d.x, d.y, d.z, w.pos); this.me.copy(d); }
  floor(p: V3): number { let f = -Infinity; for (const k of this.decks) if (k.on) { const h = this.under(k, p, d); if (h > -1e8) { d.y = h; f = Math.max(f, d.applyMatrix4(k.now).y); } } return f; }
  ceiling(p: V3): number { let f = Infinity; for (const k of this.decks) if (k.on && k.S.lids.length) { d.copy(p).applyMatrix4(k.inv); const h = k.S.ceiling(d.x, d.y, d.z); if (h < 1e8) { d.y = h; f = Math.min(f, d.applyMatrix4(k.now).y); } } return f; }
  /** Pushes somebody of radius `r` out of it, patch metres, in place. True if it moved them. */
  collide(p: V3, r: number): boolean {
    if (!this.able && this.mood !== 'dead' || this.rider) return false; if (Math.hypot(p.x - this.x, p.z - this.z) > this.long * 1.4 + 20) return false; let moved = false;
    for (const k of this.decks) if (k.on) { d.copy(p).applyMatrix4(k.inv); const to = k.S.shove(d.x, d.y, d.z, r); if (to) { d.x = to[0]; d.z = to[1]; p.copy(d.applyMatrix4(k.now)); moved = true; } }
    if (this.carrying) return moved; const s = this.body.size;
    for (const q of this.ends) { if (q.p.thin) continue; a.copy(p).setY(p.y + 0.9); const l = near(a, q.a, q.b, b), R = q.p.r * s + r; if (l >= R) continue; d.copy(a).sub(b); const h = Math.hypot(d.x, d.z); if (h < 0.05) { d.set(p.x - this.x, 0, p.z - this.z); } const w = Math.sqrt(Math.max(0, R * R - d.y * d.y)), n = Math.hypot(d.x, d.z) || 1; if (w <= h) continue; p.x = b.x + (d.x / n) * w; p.z = b.z + (d.z / n) * w; moved = true; }
    return moved;
  }
  blocked(p: V3): boolean { if (this.ghost || Math.hypot(p.x - this.x, p.z - this.z) > this.long * 1.4) return false; const s = this.body.size; for (const q of this.ends) if (!q.p.thin && near(p, q.a, q.b, b) < q.p.r * s * 0.8) return true; for (const k of this.decks) if (k.on) { d.copy(p).applyMatrix4(k.inv); if (k.S.inside(d.x, d.y, d.z)) return true; const h = k.high?.(d.x, d.z); if (h !== null && h !== undefined && d.y < h && d.y > h - 4) return true; } return false; }

  // ---- Being hit
  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      if (!this.able && this.mood !== 'dead' || !this.posed) return null; const P = this.P, o = P.seat.local(from, e).clone(), v = P.seat.dirLocal(dir, up).clone(), s = this.body.size; let best = max, got: (typeof this.ends)[number] | null = null;
      if (a.set(this.x, this.body.at.y, this.z).sub(o).length() > max + this.long * 2) return null;
      for (const q of this.ends) { const k = cast(o, v, q.a, q.b, q.p.r * s, best); if (k !== null && k < best) { best = k; got = q; } }
      return got ? { d: best, head: this.softness(got.p) > 1, t: got.t } : null;
    },
    near: (at, r, out) => { if (!this.able || !this.posed) return; for (const q of this.ends) { const R = q.p.r * this.body.size; if (q.mid.distanceTo(at) < r + R) out.push(q.t); } },
  };
  private struck(q: Blow, p: Part) {
    if (!this.able || this.mood === 'beaten') return; const soft = this.softness(p), n = q.damage * soft; this.flinch = Math.min(1, this.flinch + (soft > 1 ? 0.5 : 0.1)); this.out = 0; const t = this.P.clock.value;
    if (this.friend && this.mood !== 'rage') { if (t - this.hurtAt > 1) { this.tried++; this.P.say2(this.tried < 3 ? 'It trusted you' : 'It will not trust you again', this.tried < 3 ? 'Put the weapon away.' : '', true); this.voice(0.8, 'groan'); } this.hurtAt = t; if (this.tried < 3) return; this.P.broken(); }
    if (this.mood === 'calm' || this.mood === 'warned') { this.hp -= n * 0.5; if (t - this.hurtAt > 0.4) this.tried++; this.hurtAt = t; if (this.mood === 'calm' && this.tried < 4) { this.to('warned'); this.voice(1, 'roar'); this.P.say2(`${this.P.stead.name} felt that`, 'Stop now and it will let it go. Keep shooting and it will fight.', true); this.P.scare(700); } else if (this.t > 0.9 || this.tried > 2) this.anger(); return; }
    if (soft < 0.2) { if (!this.told.has('hide')) { this.told.add('hide'); this.P.say2('Its hide is too thick', 'Aim for the parts that glow.'); } this.hp -= n; } else this.hp -= n;
    if (soft > 1) { this.body.flush = 1; if (this.stage === 'wind' && (this.heat += n / this.most) > 0.05) { this.heat = 0; this.stagger(2.2); } }
    const ph = this.hp < this.most * 0.34 ? 2 : this.hp < this.most * 0.67 ? 1 : 0; if (ph > this.phase && this.hp > 0) { this.phase = ph; this.stagger(3.4); this.voice(1, 'roar'); this.c.shake(0.5); this.P.scare(900); this.onPhase(ph); }
    if (this.hp <= 0) { this.hp = 0; this.stop(); this.to('beaten'); this.voice(1, 'groan'); this.P.beaten(); }
  }
  anger() { if (this.mood === 'rage' || !this.able) return; this.to('rage'); this.cool = 2.2; this.out = 0; this.voice(1, 'roar'); this.c.shake(0.6); this.P.scare(1200); this.c.announce(this.P.stead.name, 'It is angry. Aim for the parts that glow'); }
  /** Knocked out of what it was doing, with its soft places showing. */
  protected stagger(s: number) { this.stop(); this.daze = s; this.to('dazed'); this.c.audio.beast('shriek', this.loud(), 3); this.cool = 0.8; }
  private stop() { if (this.ring) { this.ring.on = false; this.ring = null; } this.move?.end?.(); this.move = null; this.stage = null; }
  /** Lets it drop: the player has gone, or been carried off. */
  calmDown(say = true) { this.stop(); this.to('calm'); this.hp = Math.max(this.hp, this.most * 0.5); this.phase = 0; if (say) this.P.say2(`${this.P.stead.name} has calmed down`, ''); }

  // ---- Fighting
  private fight(dt: number) {
    const far = this.gap; this.out = far > 300 || !this.c.feet && !this.c.riding ? this.out + dt : Math.max(0, this.out - dt); if (this.out > 14) return this.calmDown();
    if (!this.move) { this.stalk(dt); if ((this.cool -= dt) < 0) { const n = this.near, can = this.moves.filter((m) => n >= m.from && n <= m.to && (m.phase ?? 0) <= this.phase && m.id !== this.last); if (!can.length) { this.last = ''; this.cool = 0.5; return; } const m = can[Math.floor(this.P.dice() * can.length)]!; this.move = m; this.last = m.id; this.stage = 'wind'; this.st = 0; m.begin?.(); const k = m.mark?.(); if (k) this.ring = this.P.rings.take(k.x, k.z, k.r, 0); this.voice(0.55, 'roar'); } return; }
    const m = this.move; this.st += dt; const quick = 1 - 0.13 * this.phase;
    if (this.stage === 'wind') { const f = Math.min(1, this.st / (m.wind * quick)); if (this.ring) { this.ring.k = f; if (f < 0.72) { const k = m.mark?.(); if (k) { if (Math.hypot(k.x - this.ring.x, k.z - this.ring.z) > 0.2) this.ring.at = -1; this.ring.x = k.x; this.ring.z = k.z; this.ring.r = k.r; } } } m.winding?.(f, dt); this.halt(dt); if (f >= 1) { this.stage = 'go'; this.st = 0; if (this.ring) { this.spot.set(this.ring.x, 0, this.ring.z); this.ring.on = false; this.ring = null; } } }
    else if (this.stage === 'go') { const f = Math.min(1, this.st / m.go); m.run(f, dt); if (f >= 1) { this.stage = 'rest'; this.st = 0; } }
    else { this.halt(dt); if (this.st > m.rest * quick) { m.end?.(); this.move = null; this.stage = null; this.cool = (1.5 + this.P.dice() * 1.6) * quick; } }
  }
  /** Where the last mark was when it stopped following. */ protected readonly spot = V();
  /** 0 to 1 and back to 0 over a move with this name: for poses. Winding up, doing it, getting over it. */
  protected ply(id: string): { wind: number; go: number; on: boolean } { const m = this.move; if (!m || m.id !== id) return NONE; const r = this.stage === 'rest' ? 1 - saturate(this.st / Math.min(1.2, m.rest)) : 1; return { wind: this.stage === 'wind' ? saturate(this.st / m.wind) : r, go: this.stage === 'wind' ? 0 : this.stage === 'go' ? saturate(this.st / m.go) : r, on: true }; }
  /** Hurts the player, who was warned. */
  strike(n: number, dx: number, dz: number, push: number) {
    const c = this.c, k = c.armed.kit; if (!c.feet && !c.riding) return; d.set(dx, 0, dz); const l = d.length() || 1; d.multiplyScalar(push / l); this.P.seat.dirGlobal(d.setY(push * 0.45), d); if (!k.safe && !c.riding && k.shield + k.hull - n <= 0) { k.hull = 0; this.out = 99; this.calmDown(false); c.fall(); c.say(`${this.P.stead.name} knocked you out`, 'You were carried back to your ship. It has gone back to what it was doing.', true); return; }
    c.hurt(n); c.shake(0.5); if (!c.riding) c.shove(d.clone(), saturate(push / 14)); c.audio.crash(0.6, 1, true);
  }
  /** Something very heavy comes down: dust, noise, hurt under it, and a wave along the ground that can be jumped. */
  slam(x: number, z: number, r: number, hurt: number, wave = 0) {
    const y = this.P.ground(x, z), n = this.loud(x, z, 300), l = Math.hypot(this.me.x - x, this.me.z - z); this.c.audio.boom(0.9, n); this.c.audio.thump(n, 12); this.c.shake(0.9 * n); this.P.dust(x, y + 0.5, z, 26, r * 0.45, 7); if (l < r && this.me.y - y < 6) this.strike(hurt, this.me.x - x, this.me.z - z, 11);
    if (wave > 0) this.waves.push({ x, z, r: r * 0.7, v: 17, far: wave, hurt: hurt * 0.55, ring: this.P.rings.take(x, z, r, 1, [0.9, 0.75, 0.55]), hit: l < r });
  }
  /** Parts with one of these names hurt whoever they touch, once a move. */
  swipe(ids: readonly string[], hurt: number, push: number): boolean { if (this.touchedAt === this.move) return false; const s = this.body.size; for (const q of this.ends) { if (!q.p.id || !ids.includes(q.p.id)) continue; a.copy(this.me).setY(this.me.y + 1); if (near(a, q.a, q.b, b) < q.p.r * s + 0.9) { this.touchedAt = this.move; this.strike(hurt, this.me.x - b.x + Math.sin(this.yaw) * 0.5, this.me.z - b.z + Math.cos(this.yaw) * 0.5, push); return true; } } return false; }
  private touchedAt: Move | null = null; protected fresh() { this.touchedAt = null; }
  /** Throws something, high, at a place that is marked until it lands. */
  lob(from: V3, x: number, z: number, r: number, hurt: number, T = 2.2, fire = false) { if (this.lobs.length > 7) return; const g = this.P.body.def.gravity, to = a.set(x, this.P.ground(x, z), z), v = V().copy(to).sub(from).divideScalar(T); v.y += g * T * 0.5; this.lobs.push({ at: from.clone(), v, t: 0, T, r, hurt, ring: this.P.rings.take(x, z, r, 0), fire }); this.c.audio.whoosh(0.8); }
  private hurl(dt: number) {
    const g = this.P.body.def.gravity; if (this.waves.length) this.waves = this.waves.filter((w) => { w.r += w.v * dt; if (w.ring) { w.ring.r = w.r; w.ring.in = Math.max(0.5, w.r - 5); w.ring.k = w.r / w.far; } const l = Math.hypot(this.me.x - w.x, this.me.z - w.z); if (!w.hit && Math.abs(l - w.r) < 1.6 && this.me.y - this.P.ground(this.me.x, this.me.z) < 0.7 && !this.carrying) { w.hit = true; this.strike(w.hurt, this.me.x - w.x, this.me.z - w.z, 8); } if (w.r < w.far) return true; if (w.ring) w.ring.on = false; return false; });
    if (this.lobs.length) this.lobs = this.lobs.filter((q) => { q.t += dt; q.v.y -= g * dt; q.at.addScaledVector(q.v, dt); if (q.ring) q.ring.k = q.t / q.T; this.P.dust(q.at.x, q.at.y, q.at.z, 1, q.r * 0.3, 0.6, q.fire ? Puff.Fire : Puff.Smoke); if (q.t < q.T) return true; if (q.ring) q.ring.on = false; this.slam(q.at.x, q.at.z, q.r, q.hurt); return false; });
    this.P.rocks.count = 0; for (const q of this.lobs) { m4.makeScale(q.r * 0.3, q.r * 0.3, q.r * 0.3).setPosition(q.at); this.P.rocks.setMatrixAt(this.P.rocks.count++, m4); } this.P.rocks.visible = this.P.rocks.count > 0; if (this.P.rocks.count) this.P.rocks.instanceMatrix.needsUpdate = true;
  }
  /** It is put an end to. */ slay() { this.to('dead'); this.v = 0; this.voice(1, 'groan'); this.c.shake(0.7); }
  /** Anything of its own that has to be given back, and things put up in slices. */
  build(_k: Kit): void { /* Nothing but itself. */ }
  rested(_secs: number): void { /* Slept through it too. */ }
  dispose() { if (this.rider) this.c.dismount(); for (const r of [this.ring, ...this.lobs.map((l) => l.ring), ...this.waves.map((w) => w.ring)]) if (r) r.on = false; for (const k of this.decks) k.group.removeFromParent(); this.body.dispose(); }
}
const NONE = { wind: 0, go: 0, on: false } as const;
/** Distance from a point to a stretch of line, and where on it that is. */
export function near(p: V3, q: V3, r: V3, out: V3): number { const ux = r.x - q.x, uy = r.y - q.y, uz = r.z - q.z, uu = ux * ux + uy * uy + uz * uz, t = uu > 1e-9 ? saturate(((p.x - q.x) * ux + (p.y - q.y) * uy + (p.z - q.z) * uz) / uu) : 0; out.set(q.x + ux * t, q.y + uy * t, q.z + uz * t); return out.distanceTo(p); }
const ro = V();
/** Along a line to a rod with round ends: how far, or null. */
function cast(o: V3, v: V3, q: V3, r: V3, R: number, max: number): number | null { ro.copy(r).sub(q); const L = ro.length(), al = L > 1e-6; if (al) ro.divideScalar(L); const wx = o.x - q.x, wy = o.y - q.y, wz = o.z - q.z, k = al ? v.dot(ro) : 0, dd = wx * v.x + wy * v.y + wz * v.z, ee = al ? wx * ro.x + wy * ro.y + wz * ro.z : 0, den = 1 - k * k; const s = al ? clamp(den > 1e-4 ? (ee - k * dd) / den : 0, 0, L) : 0, t = s * k - dd; if (t < 0 || t - R > max) return null; const x = wx + v.x * t - ro.x * s, y = wy + v.y * t - ro.y * s, z = wz + v.z * t - ro.z * s, m = x * x + y * y + z * z; return m > R * R ? null : Math.max(0, t - Math.sqrt(R * R - m)); }
export { lerp };
