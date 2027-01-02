import * as THREE from 'three';
import type { PlanetBody } from '../render/planet';
import { Flyers, type Bird, type Flock } from '../render/life-air';
import { Ground, type Beastie, type Herd, type Rein } from '../render/life-ground';
import type { Life } from '../render/life';
import { hash32 } from '../core/rng';
import { carries, lifts, type Build } from '../universe/beasts';

type V3 = THREE.Vector3;
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();

/** One wild animal, whichever sort, as somebody walking up to it sees it. */
export interface Wild {
  /** The same thing every time, for the same one. */ readonly key: object;
  readonly name: string; readonly note: string; readonly size: number; readonly build: Build; readonly ph: number; readonly shade: number; readonly seed: number;
  /** Metres it likes to keep. */ readonly shy: number;
  /** Has teeth, and has thought of a use for them. */ readonly fierce: boolean;
  /** Too large to be frightened of anybody. */ readonly calm: boolean;
  /** How many goes at the player it has in it before it listens, how soon it takes fright (1 is ordinary), whether it is past listening just now, and whether it has worn itself out. */ readonly goes: number; readonly jumpy: number; readonly busy: boolean; readonly spent: boolean;
  /** Nothing to fight about, for so many seconds. */ soothe(secs: number): void;
  /** Still up in the air. */ readonly up: boolean;
  /** 0 to 1, how much of it is left. */ readonly hp: number;
  readonly here: boolean;
  /** Metres a second, at a walk and flat out. */ readonly pace: number; readonly dash: number;
  /** Half its length and half its width. */ readonly long: number; readonly wide: number;
  at(out: V3): V3; facing(out: V3): V3;
  /** Holds its attention for the next moment: which way to go (planet axes, level), how fast, and what to do with itself. Null lets go. */
  hold(o: { to: V3; speed: number; down?: number; crouch?: number; look?: number; head?: number } | null): void;
  /** Off, and everybody it knows. */ bolt(from: V3): void;
  /** Comes down to have a look at something. Only for things with wings. */ land?(at: V3): void;
  readonly flesh: THREE.BufferGeometry | null;
  take(): void; give(at: V3, face: V3): void;
}

class Walker implements Wild {
  readonly key: object; readonly size: number; readonly ph: number; readonly shade: number; readonly seed: number; readonly build: Build; readonly up = false; readonly long: number; readonly wide: number;
  private rein: Rein = { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0 };
  constructor(private g: Ground, private h: Herd, private w: Beastie) {
    this.key = w; this.size = w.s; this.ph = w.ph; this.shade = w.shade; this.seed = hash32(g.spec.seed, Math.floor(w.ph * 1e9)); this.build = { kind: 'ground', spec: g.spec };
    const G = g.spec.g; this.long = (G.T * 0.5 + 0.1) * w.s; this.wide = Math.max(G.chest[0], G.belly[0], G.rump[0]) * (G.dome ? 1.38 : 1) * w.s;
  }
  get name() { return this.g.name; } get note() { return this.g.note; }
  get shy() { return Math.min(22, Math.max(7, this.g.spec.shy)); } get fierce() { return this.g.spec.hunts > 0; } get calm() { return !this.fierce && this.w.s > 2.3; }
  private get kind() { return this.g.spec.nature?.kind; } get busy() { return this.h.hot || this.h.wrath > 0; } get spent() { return this.h.tired > 0 && this.h.tired < 30; } soothe(secs: number) { this.h.tired = Math.max(this.h.tired, secs); this.h.wrath = 0; }
  get goes() { const k = this.kind; return !k ? (this.fierce ? 3 : 0) : k === 'predator' || k === 'ambusher' || k === 'territorial' ? 3 : k === 'defensive' ? 2 : 0; }
  get jumpy() { const k = this.kind; return this.calm ? 0.35 : k === 'skittish' ? 1.35 : k === 'docile' ? 0.75 : 1; }
  get hp() { return this.w.hp / (24 * Math.pow(this.w.s, 1.4)); } get here() { return this.h.list.includes(this.w) && this.w.seen && !this.w.fall; }
  get pace() { return this.g.pace; } get dash() { return this.g.pace * this.g.spec.fast; } get flesh() { return this.g.mesh; }
  at(out: V3) { return out.copy(this.w.p); }
  facing(out: V3) { return out.copy(this.h.e).multiplyScalar(Math.sin(this.w.head)).addScaledVector(this.h.n, Math.cos(this.w.head)); }
  hold(o: Parameters<Wild['hold']>[0]) {
    if (!o) { this.w.rein = null; return; }
    const r = this.rein; r.dx = o.to.dot(this.h.e); r.dz = o.to.dot(this.h.n); const l = Math.hypot(r.dx, r.dz) || 1; r.dx /= l; r.dz /= l;
    r.want = o.speed; r.down = o.down ?? 0; r.crouch = o.crouch ?? 0; r.look = o.look ?? 0; r.up = o.head ?? 0; this.w.rein = r; this.h.calm = 0.6;
    if (this.h.mood === 'flee' || this.h.mood === 'visit' || this.h.mood === 'charge') { this.h.mood = 'graze'; this.h.until = 8; this.h.gx = this.h.cx; this.h.gz = this.h.cz; }
  }
  bolt(from: V3) { this.w.rein = null; this.g.bolt(this.h, from, 6); }
  take() { this.g.take(this.h, this.w); }
  give(at: V3, face: V3) { this.g.give(this.h, this.w, at, Math.atan2(face.dot(this.h.e), face.dot(this.h.n))); this.h.calm = 12; }
}

class Winged implements Wild {
  readonly key: object; readonly size: number; readonly ph: number; readonly shade = 0; readonly seed: number; readonly build: Build; readonly fierce = false; readonly goes = 0; readonly busy = false; readonly spent = false; readonly calm = false; readonly hp = 1; readonly pace = 1.4; readonly dash = 3; readonly long: number; readonly wide: number;
  constructor(private f: Flyers, private k: Flock, private b: Bird) { this.key = b; this.size = f.sizeOf(b); this.ph = b.ph; this.seed = hash32(k.dir.x * 1e6, Math.floor(b.ph * 1e9)); this.build = { kind: 'air', spec: f.spec }; this.long = 0.24 * this.size; this.wide = 0.12 * this.size; }
  get name() { return this.f.name; } get note() { return this.f.note; }
  get jumpy() { return this.b.down ? 1 : 1.3; } soothe() {}
  get shy() { return Math.min(14, Math.max(8, this.f.spec.shy)); } get up() { return !this.b.down; } get here() { return this.f.has(this.k, this.b); } get flesh() { return this.f.mesh; }
  at(out: V3) { this.f.place(this.k, this.b, out); return this.b.down ? out.addScaledVector(p0.copy(out).normalize(), -0.27 * this.size) : out; }
  facing(out: V3) { return out.copy(this.k.e).multiplyScalar(Math.sin(this.b.head)).addScaledVector(this.k.n, Math.cos(this.b.head)); }
  hold(o: Parameters<Wild['hold']>[0]) {
    if (!o) { this.b.rein = null; return; }
    if (!this.b.down) return;
    const x = o.to.dot(this.k.e), z = o.to.dot(this.k.n), l = Math.hypot(x, z) || 1, go = o.speed > 0.3;
    this.b.rein = { x: this.b.x + (go ? (x / l) * 3 : 0), z: this.b.z + (go ? (z / l) * 3 : 0), head: Math.atan2(x, z), walk: go ? o.speed : 0 };
    this.k.until = Math.max(this.k.until, 6);
  }
  bolt() { this.b.rein = null; this.k.air = true; this.k.until = 40; this.b.wait = 0; }
  land(at: V3) { this.b.rein = { x: this.k.x(at), z: this.k.z(at), head: null, walk: 0 }; }
  take() { this.f.take(this.k, this.b); }
  give(at: V3) { this.f.give(this.k, this.b, at); this.k.air = true; this.k.until = 30; }
}

const kept = new WeakMap<object, Wild>();
/** Everybody within `r` metres that could carry an android; for those on the wing, `sky` metres. */
export function around(life: Life, at: V3, r: number, sky: number, cb: (w: Wild, d: number) => void) {
  for (const s of life.everyone) {
    if (s instanceof Ground) { if (s.rides && carries(s.spec.g, s.spec.size)) s.wild(at, r, (h, w) => { if (w.led || !carries(s.spec.g, w.s) || w.s < s.spec.size * 0.8 || h.owner !== s) return; let q = kept.get(w); if (!q) kept.set(w, (q = new Walker(s, h, w))); cb(q, w.p.distanceTo(at)); }); }
    else if (s instanceof Flyers && lifts(s.spec, s.spec.size * 1.14)) s.wild(at, Math.max(r, sky), (k, b, p) => { if (!lifts(s.spec, s.sizeOf(b))) return; const d = p.distanceTo(at); if (d > (b.down ? r : sky)) return; let q = kept.get(b); if (!q) kept.set(b, (q = new Winged(s, k, b))); cb(q, d); });
  }
}
/** Level ground near something, for things that ask. */
export const groundAt = (body: PlanetBody, p: V3, out: V3) => out.copy(p).setLength(body.def.radius + Math.max(body.heightAt(p1.copy(p).normalize()), body.def.ocean ? 0 : -Infinity));
