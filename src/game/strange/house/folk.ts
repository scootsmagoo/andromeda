import * as THREE from 'three';
import { damp, hex, type Rgb, type Vec3 } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { frame, SEAT_SIDE, seatAt } from '../../../render/strange/house-ribbon';
import type { Quarry, Target } from '../../munitions';
import { UP } from './ground';
import { FLOORS, H, LEG, out } from './plan';
import type { House } from './realm';
import { CORNER, SHAFT, TURN_UP, VOID } from './rooms';
import { SHOTS } from './story';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v3 = (p: readonly number[]) => V(p[0], p[1], p[2]);
/** Where each of them stands, in their own floor's axes, and which way they face when nobody is there. */
const POSTS: readonly (readonly [x: number, z: number, fx: number, fz: number])[] = [[11.2, 8.4, -1, -0.5], [11.4, 10.2, 0, 1], [8.6, 10.9, 0.4, -1], [9.7, 10.3, -0.8, -0.8], [10.3, 8.9, 0.5, 1], [8.9, 11.2, -1, -0.3]];
const COPIES = 5, MAN = 6;
const LOOKS: readonly { cast: number; tall: number; coat: string; trim: string; seed: number }[] = [{ cast: 0, tall: 0.94, coat: '#4f7d58', trim: '#e2d6b0', seed: 11 }, { cast: 3, tall: 0.98, coat: '#c96a78', trim: '#f4e4d8', seed: 5 }, { cast: 1, tall: 1.02, coat: '#d9a02a', trim: '#4f8fa0', seed: 23 }, { cast: 4, tall: 1.05, coat: '#2c3f86', trim: '#c8b060', seed: 31 }, { cast: 6, tall: 1.03, coat: '#8a3410', trim: '#e8a850', seed: 47 }, { cast: 2, tall: 0.7, coat: '#7a4bb8', trim: '#f0d040', seed: 53 }, { cast: 1, tall: 1, coat: '#77705c', trim: '#3a3830', seed: 61 }];

/** The family, each stood on their own floor, and the man on the stairs, of whom there are several. */
export class Folk {
  private crowd: Crowd; private w: Walkers; readonly at: V3[] = []; private lastWord = 0; private keys = LOOKS.map(() => ({}));
  constructor(private h: House) {
    const n = MAN + COPIES; this.crowd = new Crowd(h.c.world, h.c.world.self, h.group, n); this.crowd.ambient.setRGB(0.16, 0.14, 0.12);
    this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), idle: new Uint8Array(n), gaze: new Float32Array(n * 2) };
    for (let i = 0; i < n; i++) { const l = LOOKS[Math.min(i, MAN)]!; this.w.seed[i] = l.seed * 7919; this.w.cast![i] = l.cast; this.w.uniform!.set(hex(l.coat), i * 3); this.w.trim!.set(hex(l.trim), i * 3); this.at.push(V()); this.w.dir[i * 3] = 1; } this.move(1);
  }
  here(i: number) { return this.w.scale![i]! > 0; }
  /** Whose down they go by just now. The man with the parcel only ever had the one. */
  floor(i: number) { return i < MAN ? i : 0; }
  /** On a chair, once the table has come as far as theirs. */
  private sits(k: number) { return this.h.tableAt(k) ? (k < 6 ? { s: k * LEG + seatAt(2), k } : { s: seatAt(3), k: 0 }) : null; }
  private move(dt: number) {
    const w = this.w, h = this.h, f = h.c.feet, t = h.c.time; for (let i = 0; i < w.count; i++) {
      const o = i * 3, man = i >= MAN, seat = h.where === 'hall' && (i <= MAN) ? this.sits(i) : null, a = w.act!, q = i * ACT; a.fill(0, q, q + ACT); let p: V3, u: V3, d: V3, here = true;
      if (man && !seat) { here = h.where === 'stair' && !h.c.has('over'); const c = CORNER[2], m = (VOID + SHAFT) / 2 + 0.5; p = V(c[0] * m, 6 + (i - MAN - (COPIES >> 1)) * TURN_UP + h.stairLift, c[1] * m); u = UP[0]!; d = V(-c[0], 0, -c[1]); a[q] = 0.16; a[q + 1] = 1.05; a[q + 2] = -0.3; a[q + 3] = 1; a[q + 4] = -0.16; a[q + 5] = 1.05; a[q + 6] = -0.3; a[q + 7] = 1; }
      else if (seat) { const m = frame(seat.s, SEAT_SIDE - 0.04, 0.0); p = V().setFromMatrixPosition(m); u = UP[seat.k]!; d = v3([m.elements[0]!, m.elements[1]!, m.elements[2]!]).negate(); a[q + 8] = 3; const e = Math.sin(t * 0.9 + i * 2), r = Math.max(0, e); a[q] = 0.2; a[q + 1] = 0.86 + r * 0.42; a[q + 2] = -0.42 + r * 0.16; a[q + 3] = 1; a[q + 4] = -0.2; a[q + 5] = 0.85; a[q + 6] = -0.42; a[q + 7] = 1; if (i === 5) { p.addScaledVector(u, 0.12); } }
      else { const b = POSTS[i]!; here = h.where === 'hall'; p = v3(out(i, [b[0], -H, b[1]])); u = UP[i]!; d = v3(out(i, [b[2], 0, b[3]])).normalize(); if (i === 1) { const s = Math.sin(t * 4) * 0.06; a.set([0.18, 1.0, -0.42 + s, 1, -0.18, 1.0, -0.42 + s, 1, 0, 0.12], q); } if (i === 0) { const s = Math.sin(t * 6) * 0.02; a.set([0.07, 1.1 + s, -0.3, 1, -0.07, 1.1 - s, -0.3, 1], q); } if (i === 3) a.set([0.1, 1.45, -0.3, 0.8, 0, 0, 0, 0, 0, -0.18], q); }
      if (f && here && !seat && p.distanceTo(f) < 5.5) { const e = f.clone().sub(p); e.addScaledVector(u, -e.dot(u)); if (e.lengthSq() > 0.04) { d = e.normalize(); if (i < MAN) a.fill(0, q, q + ACT); } }
      this.at[i]!.copy(p); w.pos.set([p.x, p.y, p.z], o); w.up.set([u.x, u.y, u.z], o); const k = damp(4, dt), g = V(w.dir[o], w.dir[o + 1], w.dir[o + 2]).lerp(d, k); g.addScaledVector(u, -g.dot(u)); if (g.lengthSq() < 0.01) g.copy(d); g.normalize(); w.dir.set([g.x, g.y, g.z], o); w.scale![i] = here || seat ? LOOKS[Math.min(i, MAN)]!.tall : 0; if (man && i > MAN && seat) w.scale![i] = 0;
    }
  }
  update(dt: number) { this.move(dt); this.crowd.update(dt, this.h.c.time, this.w, this.h.eyeAt.value); }
  /** Bullets go home to the floor they came from, long before they get to anybody. People say so. */
  readonly quarry: Quarry = (() => {
    const target = (i: number): Target => ({ key: this.keys[Math.min(i, MAN)]!, mid: this.at[i]!.clone().addScaledVector(V(this.w.up[i * 3], this.w.up[i * 3 + 1], this.w.up[i * 3 + 2]), 0.9 * this.w.scale![i]!), r: 0.6, dead: false, soul: true, blow: () => { const t = this.h.c.time; if (t - this.lastWord < 3) return; this.lastWord = t; this.h.c.shout(i < MAN ? FLOORS[i]!.who : 'The man on the stairs', i === 5 ? 'Missed! You will ALWAYS miss.' : i < MAN ? SHOTS[Math.floor(t) % SHOTS.length]! : 'Please do not. I have not finished my round.'); } });
    return {
      line: (from, dir, max) => { let best: { d: number; head: boolean; t: Target } | null = null; for (let i = 0; i < this.w.count; i++) { if (this.w.scale![i]! <= 0) continue; const q = target(i), e = q.mid.clone().sub(from), d = e.dot(dir); if (d < 0 || d > (best?.d ?? max) || e.addScaledVector(dir, -d).length() > 0.75) continue; best = { d, head: false, t: q }; } return best; },
      near: (at, r, o) => { for (let i = 0; i < this.w.count; i++) if (this.w.scale![i]! > 0 && this.at[i]!.distanceTo(at) < r + 1) o.push(target(i)); },
    };
  })();
  dispose() { this.crowd.dispose(); }
}
export type { Rgb, Vec3 };
