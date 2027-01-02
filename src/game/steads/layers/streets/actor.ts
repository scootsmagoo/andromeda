import * as THREE from 'three';
import { Rng, hash32 } from '../../../../core/rng';
import type { Rgb } from '../../../../core/math';
import { properName } from '../../../../universe/names';
import type { Doing } from '../../../../universe/enclave/home-life';
import type { Guest } from '../../../people';
import { work } from '../../../homework';
import type { Patch } from './patch';

/** Somebody who belongs to the street and is ours to move: where they stand, what their hands do, where they are walking to. Drawn in the city's own crowd. */
type V3 = THREE.Vector3;
export type Pose = Doing | 'stand' | 'sit' | 'play' | 'point' | 'arms' | 'cheer' | 'carry' | 'hips' | 'cower' | 'wave' | 'hold' | 'sweep' | 'lean' | 'wrestle' | 'think' | 'march' | 'floor' | 'push' | 'hush' | 'think';
const c1 = new THREE.Vector3(), hump = (x: number) => Math.max(0, Math.sin(x));
export interface Look { child?: boolean; cast?: number; cloth?: Rgb; trim?: Rgb; old?: boolean }
let CLOTH: readonly Rgb[] = [[0.2, 0.1, 0.06]];
export const dressIn = (c: readonly Rgb[]) => { CLOTH = c; };

export class Actor {
  readonly guest: Guest; readonly pos = new THREE.Vector3(); readonly face = new THREE.Vector3(0, 0, 1); x = 0; z = 0; /** Over the block, if not on the ground. */ lift = 0; h = 0; fx = 0; fz = 1; way: [number, number][] = []; pace = 0; pose: Pose = 'stand'; band = ''; gone = false; /** What the player can do with them. Nothing means a word in passing. */ meet: (() => void) | null = null; /** Told apart by, in a crowd. */ mark: string | null = null; /** For the music: 0 to 1 through the bar. */ beat = 0;
  private stale = 0; /** A step before whoever a place is about, so that they are spoken to rather than the people standing round them. */ private front = new THREE.Vector3(); main = false; /** Whoever has asked for the player: nobody else close by answers while they are within reach. */ static asks: Actor | null = null; /** There is something in reach to be done with the hands: nobody gets a word in. */ static hands = false;
  constructor(readonly P: Patch, readonly id: string, readonly name: string, note: string, readonly seed: number, look: Look = {}) {
    const r = new Rng(hash32(seed, 0xac7)), dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k], child = look.child; const self = this;
    this.guest = { id, name, note, look: { cast: look.cast ?? (child ? r.pick([0, 2]) : r.pick([0, 0, 1, 2, 3, 4, 4])), scale: child ? r.range(0.58, 0.68) : look.old ? r.range(0.9, 0.95) : r.range(0.94, 1.05), cloth: look.cloth ?? dim(r.pick(CLOTH), r.range(0.45, 0.8)), trim: look.trim ?? dim(r.pick(CLOTH), r.range(0.5, 0.9)), seed: r.seed() }, post: { pos: this.pos, face: this.face, front: this.front }, reach: 2.6, meet: () => this.meet?.(), pose: (A, o) => self.act(A, o), pace: 0 };
  }
  static of(P: Patch, id: string, note: string, seed: number, look: Look = {}) { return new Actor(P, id, properName(new Rng(hash32(seed, 0x4a3e))), note, seed, look); }
  get child() { return this.guest.look.scale < 0.8; }
  /** Put down somewhere, looking along (fx, fz) in the block's metres. */
  put(x: number, z: number, fx = this.fx, fz = this.fz, lift = 0) { this.x = x; this.z = z; this.lift = lift; this.h = lift > 2 ? lift : this.P.high(x, z) + lift; this.look(fx, fz); this.way.length = 0; this.pace = 0; this.P.at(x, this.h, z, this.pos); return this; }
  look(fx: number, fz: number) { const l = Math.hypot(fx, fz); if (l < 1e-4) return; this.fx = fx / l; this.fz = fz / l; this.P.way(this.fx, this.fz, this.face); }
  toward(x: number, z: number) { this.look(x - this.x, z - this.z); }
  go(x: number, z: number, speed = 1.35, straight = false) { this.way = straight ? [[x, z]] : this.P.path(this.x, this.z, x, z); this.pace = speed; }
  get moving() { return this.way.length > 0; }
  step(dt: number, time: number) {
    this.now = time; const q = Actor.asks; this.guest.reach = !this.meet || Actor.hands || (q && q !== this) ? 0.01 : this.main || q === this ? 2.9 : 1.7; this.front.copy(this.pos); if (this.main || q === this) this.front.addScaledVector(this.face, 1); this.guest.pace = this.moving ? this.pace : 0; if (!this.way.length) return;
    let left = this.pace * dt; while (left > 0 && this.way.length) { const [x, z] = this.way[0]!, dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz); if (l <= left + 0.02) { this.x = x; this.z = z; left -= l; this.way.shift(); } else { this.x += (dx / l) * left; this.z += (dz / l) * left; this.look(dx, dz); left = 0; } }
    if ((this.stale -= dt) < 0) { this.stale = 0.2; this.to = this.P.high(this.x, this.z); } this.h += (this.to + this.lift - this.h) * Math.min(1, dt * 9); this.P.at(this.x, this.h, this.z, this.pos);
  }
  private to = 0; private now = 0;
  dist(feet: V3) { return c1.copy(feet).sub(this.pos).length(); }
  private act(A: Float32Array, o: number) {
    const t = this.now, s = (this.seed % 97) * 0.21, R = (x: number, y: number, z: number, k = 1) => { A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = k; }, L = (x: number, y: number, z: number, k = 1) => { A[o + 4] = x; A[o + 5] = y; A[o + 6] = z; A[o + 7] = k; }, body = (c: number, l: number, w = 0) => { A[o + 8] = c; A[o + 9] = l; A[o + 10] = w; };
    switch (this.pose) {
      case 'stand': if (!this.moving && Math.sin(t * 0.37 + s) > 0.5) { R(0.12, 1.14, -0.24, 0.8); L(-0.12, 1.16, -0.2, 0.8); } return;
      case 'sit': body(3, 0.1); R(0.16, 0.66, -0.34); L(-0.16, 0.66, -0.34); return;
      case 'floor': body(2, 0.14); R(0.22, 0.42, -0.34); L(-0.22, 0.42, -0.34); return;
      case 'think': body(3, 0.24); R(0.06, 1.0 + 0.02 * Math.sin(t), -0.24); L(-0.14, 0.72, -0.36); if (Math.sin(t * 0.23 + s) > 0.9) R(0.1, 0.84, -0.56); return;
      case 'wrestle': body(3, 0.22); { const w = Math.sin(t * 1.1 + s) * 0.1; R(w, 1.1, -0.5); L(-0.24, 0.98, -0.42); } return;
      case 'point': R(0.3, 1.42, -0.62); L(-0.24, 1.0, -0.06, 0.5); return;
      case 'hips': { const k = hump(t * 0.9 + s); R(0.32, 1.02 + 0.3 * k, -0.12 - 0.24 * k); L(-0.32, 1.02, -0.06); body(0, 0.03, 0.1 * Math.sin(t * 0.7)); return; }
      case 'arms': { const a = hump(t * 2.1 + s), b = hump(t * 1.7 + s + 2); R(0.36, 1.18 + 0.42 * a, -0.32); L(-0.36, 1.18 + 0.42 * b, -0.32); body(0, 0.1 * a, 0.14 * Math.sin(t * 1.3)); return; }
      case 'cheer': { const k = Math.abs(Math.sin(t * 5 + s)); R(0.28, 1.72 + 0.18 * k, -0.1); L(-0.28, 1.72 + 0.18 * k, -0.1); return; }
      case 'wave': R(0.36 + 0.1 * Math.sin(t * 6), 1.78, -0.08); return;
      case 'carry': R(0.17, 1.02, -0.34); L(-0.17, 1.02, -0.34); body(0, 0.08); return;
      case 'hold': R(0.2, 1.24, -0.38); return;
      case 'push': R(0.22, 1.0, -0.46); L(-0.22, 1.0, -0.46); body(0, 0.16); return;
      case 'cower': R(0.1, 1.5, -0.16); L(-0.1, 1.5, -0.16); body(0.7, 0.35); return;
      case 'hush': R(0.02, 1.46, -0.17); return;
      case 'lean': R(0.14, 1.2, -0.2); L(-0.16, 1.16, -0.2); body(0, -0.14); return;
      case 'march': { const k = Math.sin(t * 5.2); R(0.24, 1.14 + 0.08 * k, -0.36); L(-0.24, 1.14 - 0.08 * k, -0.36); return; }
      case 'sweep': { const w = Math.sin(t * 2.4 + s); R(0.16 + 0.22 * w, 1.04, -0.36); L(-0.02 + 0.3 * w, 0.84, -0.42); body(0.04, 0.24, 0.24 * w); return; }
      case 'play': return play(this.band, this.beat, t, R, L, body);
      default: work(this.pose, this.seed, false, t, A, o);
    }
  }
}
type Hand = (x: number, y: number, z: number, k?: number) => void;
/** Hands on whatever it is they play, in time with what is heard. */
function play(b: string, beat: number, t: number, R: Hand, L: Hand, body: (c: number, l: number, w?: number) => void) {
  const q = (beat * 4) % 1, h = (beat * 8) % 1, hit = (k: number) => Math.pow(1 - k, 2), up = Math.floor(beat * 8) % 2;
  if (b === 'drums') { R(0.2, 0.86 + 0.3 * (up ? 1 - hit(h) : 0.6), -0.44); L(-0.24, 0.72 + 0.3 * (up ? 0.6 : 1 - hit(h)), -0.44); body(0.08 * hit(q), 0.12, 0.12 * (up ? 1 : -1)); }
  else if (b === 'harp') { const w = t * 2; R(0.22 + 0.1 * Math.cos(w), 1.04, -0.46 + 0.05 * Math.sin(w)); L(-0.24 + 0.08 * Math.sin(w * 0.8), 1.04, -0.46); body(0, 0.16); }
  else if (b === 'horn') { R(0.06, 1.4, -0.34); L(-0.06, 1.16, -0.56); body(0, -0.05 - 0.05 * Math.sin(t * 0.8)); }
  else if (b === 'box') { const k = 0.05 * Math.sin(beat * 12.566); R(0.23 + k, 1.13, -0.32); L(-0.23 - k, 1.13, -0.32); body(0, 0.04, 0.1 * Math.sin(beat * 6.283)); }
  else if (b === 'strings') { R(0.1, 1.06 + 0.07 * (up ? h : 1 - h), -0.3); L(-0.3, 1.44 - 0.05 * Math.sin(t * 1.4), -0.3); body(0, 0.04, 0.05 * Math.sin(beat * 6.283)); }
  else if (b === 'thumb') { R(0.1, 0.84 + 0.02 * hit(h), -0.3); L(-0.1, 0.84 + 0.02 * hit(q), -0.3); body(0, 0.14); }
  else if (b === 'piano') { R(0.2 + 0.14 * Math.sin(t * 1.3), 0.84 + 0.05 * hit(h), -0.5); L(-0.24 + 0.1 * Math.sin(t * 0.9), 0.84 + 0.05 * hit(q), -0.5); body(3, 0.12, 0.06 * Math.sin(t)); }
  else { R(0.2, 1.22 + 0.02 * hit(h), -0.5); L(0.04, 1.38, -0.28); body(0, 0.03, 0.14 * Math.sin(beat * 6.283)); }
}
