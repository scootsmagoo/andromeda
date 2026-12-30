import * as THREE from 'three';
import type { Solid } from './crash';
import { GROWN, type Falls, type Folk } from './falls';
import { FAT, RAG, Rag, STEP, type Ragdoll } from './ragdoll';

/**
 * People taking up room: the player and whoever is in the way, bodies against bodies, and bodies against whoever is still standing.
 * All on the patch: metres, +Y up. Nobody here decides anything; they are only solid.
 */
const V = () => new THREE.Vector3(), a = V(), b = V();
/** Metres between the middles of two people who are touching, and how fast the player has to come for it to be a stumble or a fall. */
const TOUCH = 0.52, STUMBLE = 2.2, FLOOR = 6.6;
export interface Near { f: Folk; x: number; y: number; z: number }
/** What somebody walked into says about it. */
const WALKED = ['Do you mind?', 'Careful!', 'I was standing here.', 'Look where you are going.', 'Excuse you.', 'There is room for both of us.', 'Mind my feet.', 'Oh! Sorry. Wait, no. You are sorry.'];
const RAN = ['Hey!', 'Watch it!', 'What is wrong with you?', 'Somebody stop them!', 'My arm!', 'You ran straight into me!'];

/** How far into an outline a round thing is, and the nearest way out. */
export function outOf(pts: ArrayLike<number>, dx: number, dz: number, r: number, out: { nx: number; nz: number; d: number }): boolean {
  let best = -Infinity;
  for (let i = 0, n = pts.length; i < n; i += 2) {
    const j = i + 2 < n ? i + 2 : 0, ux = pts[j]! - pts[i]!, uz = pts[j + 1]! - pts[i + 1]!, l = Math.sqrt(ux * ux + uz * uz);
    if (l < 1e-6) continue;
    const nx = uz / l, nz = -ux / l, e = (dx - pts[i]!) * nx + (dz - pts[i + 1]!) * nz - r;
    if (e >= 0) return false;
    if (e > best) { best = e; out.nx = nx; out.nz = nz; out.d = -e; }
  }
  return best > -Infinity;
}
const way = { nx: 0, nz: 0, d: 0 };
/** Highest of these to lie on under a point, or `floor`. */
export function topOf(list: readonly Solid[], x: number, y: number, z: number, floor: number): number {
  for (const s of list) if (s.y1 > floor && s.y1 < y - 0.13 && (s.x - x) ** 2 + (s.z - z) ** 2 < s.r * s.r && s.taper > 0.9 && outOf(s.pts, x - s.x, z - s.z, 0, way)) floor = s.y1;
  return floor;
}
/** Out sideways of whatever stands higher than the point. */
export function keepOut(list: readonly Solid[], p: THREE.Vector3, r: number) {
  for (const s of list) {
    if (s.y1 < p.y + 0.12 || s.y0 > p.y + 0.1 || (s.x - p.x) ** 2 + (s.z - p.z) ** 2 > (s.r + r) ** 2) continue;
    if (outOf(s.pts, p.x - s.x, p.z - s.z, r, way)) { p.x += way.nx * way.d; p.z += way.nz * way.d; }
  }
}

export class Elbows {
  /** Whoever was walked into has something to say. */
  onWord: (f: Folk, line: string) => void = () => {};
  /** The player ran somebody over with their own two feet, metres a second. */
  onRam: (f: Folk, v: number) => void = () => {};
  /** Whoever the player has hold of: not to be tripped over. */
  hauled: Folk | null = null;
  private last = V(); private lastT = 0; private quiet = 0; private vel = V();
  constructor(private falls: Falls) {}
  /** The patch has been laid again. */
  reset() { this.lastT = 0; }

  /**
   * The player among people: `feet` on the patch, `n` of `near` about. Returns how far the player is pushed back, in `out`.
   */
  walk(dt: number, feet: THREE.Vector3, near: readonly Near[], n: number, out: THREE.Vector3): boolean {
    out.set(0, 0, 0); this.quiet -= dt;
    const v = this.vel;
    if (this.lastT > 0 && dt > 0) { v.copy(feet).sub(this.last).divideScalar(dt); v.y = 0; if (v.lengthSq() > 400) v.set(0, 0, 0); } else v.set(0, 0, 0);
    this.last.copy(feet); this.lastT = 1;
    let any = false;
    for (let i = 0; i < n; i++) {
      const q = near[i]!, f = q.f, dx = q.x - feet.x, dz = q.z - feet.z, d2 = dx * dx + dz * dz;
      if (d2 > 9 || Math.abs(q.y - feet.y) > 1.3) continue;
      const h = f.hit;
      if (h?.rag && (h.stage === 'fly' || h.stage === 'lie')) { if (d2 < 2.2 && f !== this.hauled) this.kick(h.rag, feet, v); continue; }
      const r = TOUCH * (0.75 + 0.25 * f.scale), d = Math.sqrt(d2) || 1e-3, nx = d > 0.01 ? dx / d : Math.sin(f.seed), nz = d > 0.01 ? dz / d : Math.cos(f.seed);
      if (d >= r) continue;
      const into = v.x * nx + v.z * nz, deep = r - d, busy = h?.stage === 'sit' || h?.stage === 'rise' || h?.stage === 'leap', fixed = busy || !!f.rooted;
      if (into > STUMBLE && !busy && !f.rooted) {
        const k = into > FLOOR ? 0.72 : 0.32, fell = into > FLOOR;
        // A little round to the side, so that they are not carried along in front.
        const s = (dx * v.z - dz * v.x > 0 ? 1 : -1) * into * 0.22, went = h?.stage !== 'reel' && this.falls.topple(f, nx * into * k + nz * s, nz * into * k - nx * s);
        if (went && fell) this.onRam(f, into);
        if (went && f.scale >= GROWN && this.quiet <= 0) { this.quiet = 5; const l = fell ? RAN : WALKED; this.onWord(f, l[f.seed % l.length]!); }
        if (went && fell) { out.x -= nx * into * 0.05; out.z -= nz * into * 0.05; }
      } else if (!fixed) this.falls.nudge(f, nx * deep * 0.6, nz * deep * 0.6);
      // Both of them give, unless one of them cannot.
      const give = deep * (fixed ? 1 : 0.55);
      out.x -= nx * give; out.z -= nz * give; any = true;
    }
    if (any) { this.last.add(out); const l = out.length(); if (l > 0.4) out.multiplyScalar(0.4 / l); }
    return any;
  }
  /** Boots. */
  private kick(R: Ragdoll, feet: THREE.Vector3, v: THREE.Vector3) {
    const s = Math.hypot(v.x, v.z);
    if (s < 0.6) return;
    for (let i = 0; i < RAG; i++) {
      R.at(i, a);
      const dx = a.x - feet.x, dz = a.z - feet.z, d = Math.hypot(dx, dz), r = 0.2 + FAT[i]! * R.size;
      if (d > r || a.y - feet.y > 0.5) continue;
      const k = Math.min(s, 6) * 0.3, l = d || 1;
      R.wake(); b.set(v.x * 0.16 + (dx / l) * k * 0.5, 0.15 * k, v.z * 0.16 + (dz / l) * k * 0.5); this.limb(R, i, b);
    }
  }
  /** Moves one joint on, metres a second. */
  private limb(R: Ragdoll, i: number, dv: THREE.Vector3) { const j = i * 3, q = R.q; q[j]! -= dv.x * STEP; q[j + 1]! -= dv.y * STEP; q[j + 2]! -= dv.z * STEP; }

  /** Bodies on bodies, and bodies on people. */
  mix(near: readonly Near[], n: number) {
    const l = this.lot; l.length = 0;
    for (const f of this.falls.down) { const h = f.hit!; if (h.rag && !h.gone && h.stage !== 'back') l.push(f); }
    for (let i = 0; i < l.length; i++) {
      const A = l[i]!.hit!.rag!;
      for (let j = i + 1; j < l.length; j++) { const B = l[j]!.hit!.rag!; if (!(A.asleep && B.asleep)) this.pair(A, B); }
      if (A.asleep || l[i]!.hit!.stage !== 'fly') continue;
      // Skittles.
      const s = A.speed(Rag.pelvis, a).length();
      if (s < 2) continue;
      A.at(Rag.neck, b);
      for (let k = 0; k < n; k++) {
        const q = near[k]!, f = q.f, dx = q.x - b.x, dz = q.z - b.z;
        if (f === l[i] || dx * dx + dz * dz > 0.36 || Math.abs(q.y + 0.9 - b.y) > 1.1 || !this.falls.free(f) || f.hit?.stage === 'reel' || dx * a.x + dz * a.z < 0) continue;
        if (this.falls.topple(f, a.x * 0.6, a.z * 0.6)) A.calm(0.35);
      }
    }
  }
  private lot: Folk[] = [];
  private pair(A: Ragdoll, B: Ragdoll) {
    const p = A.p, q = B.p, dx = p[0]! - q[0]!, dy = p[1]! - q[1]!, dz = p[2]! - q[2]!;
    if (dx * dx + dy * dy + dz * dz > 4 * A.size * B.size) return;
    let hard = 0;
    for (let i = 0; i < RAG; i++) for (let j = 0; j < RAG; j++) {
      const k = i * 3, m = j * 3, x = p[k]! - q[m]!, y = p[k + 1]! - q[m + 1]!, z = p[k + 2]! - q[m + 2]!, r = FAT[i]! * A.size + FAT[j]! * B.size + 0.02, d2 = x * x + y * y + z * z;
      if (d2 >= r * r || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), e = Math.min(r - d, 0.06), nx = x / d, ny = y / d, nz = z / d, s = A.asleep ? 0 : B.asleep ? 1 : 0.5, t = 1 - s;
      const rel = ((p[k]! - A.q[k]!) - (q[m]! - B.q[m]!)) * nx + ((p[k + 1]! - A.q[k + 1]!) - (q[m + 1]! - B.q[m + 1]!)) * ny + ((p[k + 2]! - A.q[k + 2]!) - (q[m + 2]! - B.q[m + 2]!)) * nz;
      hard = Math.max(hard, -rel / STEP);
      // Out of each other, and no faster for it.
      p[k]! += nx * e * s; p[k + 1]! += ny * e * s; p[k + 2]! += nz * e * s; q[m]! -= nx * e * t; q[m + 1]! -= ny * e * t; q[m + 2]! -= nz * e * t;
      const c = rel < 0 ? rel : 0; A.q[k]! += nx * (e + c) * s; A.q[k + 1]! += ny * (e + c) * s; A.q[k + 2]! += nz * (e + c) * s; B.q[m]! -= nx * (e + c) * t; B.q[m + 1]! -= ny * (e + c) * t; B.q[m + 2]! -= nz * (e + c) * t;
    }
    // Landed on hard enough to notice.
    if (hard > 1.6) { if (A.asleep) A.wake(); if (B.asleep) B.wake(); }
  }

  /** Something with an engine against somebody who is lying there: `v` metres a second on the patch, `n` the way out of it, `d` how far in. */
  shunt(f: Folk, vx: number, vz: number, inside: (x: number, z: number, r: number, out: typeof way) => boolean, low: number, high: number): boolean {
    const R = f.hit?.rag;
    if (!R || f.hit!.gone) return false;
    let hit = false; const s = Math.hypot(vx, vz);
    for (let i = 0; i < RAG; i++) {
      const j = i * 3, p = R.p, r = FAT[i]! * R.size;
      if (p[j + 1]! + r < low || p[j + 1]! - r > high || !inside(p[j]!, p[j + 2]!, r, way)) continue;
      const d = Math.min(way.d, 0.35);
      p[j]! += way.nx * d; p[j + 2]! += way.nz * d;
      R.q[j] = p[j]! - (vx * 0.9 + way.nx * s * 0.15) * STEP; R.q[j + 2] = p[j + 2]! - (vz * 0.9 + way.nz * s * 0.15) * STEP; R.q[j + 1]! -= Math.min(s * 0.12, 1.4) * STEP; hit = true;
    }
    if (hit) R.wake();
    return hit;
  }
}
