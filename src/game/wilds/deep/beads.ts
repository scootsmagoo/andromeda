import * as THREE from 'three';
import type { Glows } from '../../../render/wilds/deep-glow';
import { HULL, JET, beadStrings, jetAt, jetWay, type P3 } from './plan';

type V3 = THREE.Vector3;
/** Beads in one full cell. */
export const PER = 12;
/** Metres from the middle of a bead that will do. They are not large, and nobody is here to thread needles. */
const REACH = 85;
/** Least distance from a place to the last frame's flight. */
const miss = (p: P3, a: V3, b: V3) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, L = x * x + y * y + z * z, t = L > 1e-6 ? Math.min(1, Math.max(0, ((p[0] - a.x) * x + (p[1] - a.y) * y + (p[2] - a.z) * z) / L)) : 0; return Math.hypot(p[0] - a.x - x * t, p[1] - a.y - y * t, p[2] - a.z - z * t); };

/** Helium, a bubble at a time. Twelve fill a cell, a cell is worth seven kilometres, and what does not fit can be sold. */
export class Beads {
  private all: { p: P3; s: number; back: number }[] = []; private run = 0; private last = -9; private was = new THREE.Vector3(); private have = false;
  constructor(seed: number, /** How many are aboard. */ public held: number) { beadStrings(seed).forEach((l, s) => l.forEach((p) => this.all.push({ p, s, back: 0 }))); }
  get cells() { return Math.min(HULL.cells, this.held / PER); }
  get spare() { return Math.max(0, this.held - HULL.cells * PER); }
  onTake: (run: number, full: boolean) => void = () => {};
  update(dt: number, t: number, me: V3, glows: Glows, hue: readonly number[]) {
    if (!this.have || this.was.distanceTo(me) > 3000) this.was.copy(me); this.have = true; const kx = 0.85 + 0.15 * Math.sin(t * 3);
    for (const b of this.all) {
      if (b.back > 0) { b.back -= dt; continue; } const dx = b.p[0] - me.x, dy = b.p[1] - me.y, dz = b.p[2] - me.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 49e6) continue;
      if (d2 < 9e6 && miss(b.p, this.was, me) < REACH) { b.back = 240; this.run = t - this.last < 3.5 ? this.run + 1 : 0; this.last = t; const c = Math.floor(this.held / PER); this.held++; this.onTake(this.run, Math.floor(this.held / PER) > c && this.held <= HULL.cells * PER); continue; }
      const k = 1.5 * kx; glows.dot(b.p[0], b.p[1] + 9 * Math.sin(t * 1.3 + b.p[0]), b.p[2], 58, hue[0]! * k, hue[1]! * k, hue[2]! * k, 1);
    }
    this.was.copy(me);
  }
}
/** Lumps of frozen iron that go round with the jet, rather slower than a ship does. */
export interface Rock { a: number; s: number; u: number; r: number; w: number; p: V3; hit: number }
export const RATE = 2500;
export class Rocks {
  readonly list: Rock[]; constructor(n: number) { this.list = Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2, s: 0, u: 0, r: 26 + ((i * 7) % 5) * 9, w: i, p: new THREE.Vector3(), hit: 0 })); for (const r of this.list) this.set(r); }
  /** Always on the other side of the pipe from the beads. */
  private set(r: Rock) { const i = ((r.a - 0.12) / 2.25) * 43, k = Math.random() < 0.8 ? -1 : 0; r.s = Math.sin(i * 0.42) * 330 * k + (Math.random() - 0.5) * 240; r.u = Math.cos(i * 0.42) * 290 * k + (Math.random() - 0.5) * 240; }
  /** `a` is how far round the ship is. */
  update(dt: number, a: number) {
    for (const r of this.list) {
      r.a += (RATE / JET.r) * dt; r.hit = Math.max(0, r.hit - dt); let d = r.a - a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (d < -0.12) { r.a = a + 0.3 + Math.random() * 1.3; this.set(r); }
      const p = jetAt(r.a), w = jetWay(r.a); r.p.set(p[0] + w[2] * r.s, p[1] + r.u, p[2] - w[0] * r.s); r.w += dt;
    }
  }
}
