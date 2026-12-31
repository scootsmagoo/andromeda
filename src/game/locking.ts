import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Body } from '../render/ordnance';

/** Holding a ship in the sights until the missiles know its name. Arithmetic only: nothing here draws or makes a noise. */

export const LOCK = {
  /** Furthest it works, metres. The same as a missile will go. */
  range: 9000,
  /** Radians off the nose it can be caught at, and how far off it may wander once it has been. */
  cone: 0.42, keep: 1.3,
  /** Seconds a full lock takes to run out once the ship is out of sight. */
  drain: 1.3,
} as const;

/** Why it is, or is not, locked. */
export type LockState = 'none' | 'far' | 'aside' | 'hidden' | 'locking' | 'locked';
interface Orb { pos: THREE.Vector3; radius: number }

/** Seconds to a full lock: quicker when near, big, and in the middle. */
export function lockTime(far: number, off: number, radius: number): number {
  const d = clamp(far / LOCK.range, 0, 1), o = clamp(off / LOCK.cone, 0, 1);
  return (0.55 + 1.9 * Math.pow(d, 0.8)) * (1 + 1.4 * o * o) * (radius > 60 ? 0.7 : 1);
}
/** Whether something round stands between two places. */
export function between(from: THREE.Vector3, to: THREE.Vector3, orbs: readonly Orb[]): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, L2 = dx * dx + dy * dy + dz * dz;
  if (L2 < 1) return false;
  for (const o of orbs) {
    const x = o.pos.x - from.x, y = o.pos.y - from.y, z = o.pos.z - from.z, t = (x * dx + y * dy + z * dz) / L2;
    if (t <= 0 || t >= 1) continue;
    const u = x - dx * t, v = y - dy * t, w = z - dz * t;
    if (u * u + v * v + w * w < o.radius * o.radius) return true;
  }
  return false;
}

const a = new THREE.Vector3();

export class Lock {
  /** 0 to 1. */
  k = 0;
  state: LockState = 'none';
  of: Body | null = null;
  /** Seconds it has been held. */
  held = 0;
  get on() { return this.state === 'locked' || (this.k >= 1 && !!this.of); }

  clear() { this.k = this.held = 0; this.of = null; this.state = 'none'; }
  /** One step. Says when the lock is made, and when one that was made is gone. */
  update(dt: number, from: THREE.Vector3, nose: THREE.Vector3, foe: Body | null, orbs: readonly Orb[]): 'made' | 'lost' | null {
    const was = this.k >= 1 && !!this.of;
    if (foe !== this.of) { this.k = this.held = 0; this.of = foe; }
    if (!foe) { this.state = 'none'; return was ? 'lost' : null; }
    a.copy(foe.pos).sub(from);
    const d = a.length(), far = Math.max(0, d - foe.radius), off = Math.max(0, nose.angleTo(a) - Math.atan2(foe.radius * 0.7, d));
    const why: LockState | null = far > LOCK.range * (this.k >= 1 ? 1.15 : 1) ? 'far' : off > (this.k >= 1 ? LOCK.keep : LOCK.cone) ? 'aside' : between(from, foe.pos, orbs) ? 'hidden' : null;
    const full = this.k >= 1;
    if (why) this.k = Math.max(0, this.k - dt / LOCK.drain); else this.k = Math.min(1, this.k + dt / lockTime(far, off, foe.radius));
    // Kept through a moment out of sight: it is only gone once it is well gone.
    this.state = this.k >= 1 ? 'locked' : why ?? 'locking';
    if (this.k >= 1) { this.held += dt; return full && was ? null : 'made'; }
    if (full && was) { this.held = 0; return 'lost'; }
    return null;
  }
}

/** One of the ships T could pick. */
export interface Choice extends Body { hostile: boolean }
/** Radians from the middle inside which there is no doubt who is meant, and how far a look has to move before the round starts again. */
const PLAIN = 0.035, MOVED = 0.14;
/**
 * Goes round the ships in view: the one being looked at first, then the next nearest the middle, until all have
 * had a turn. With enemies about it goes round the enemies, and a trader has to be looked straight at.
 */
export class Picker {
  private seen: string[] = [];
  private last = -99;
  private look = new THREE.Vector3();
  clear() { this.seen.length = 0; this.last = -99; }
  /** `now` in seconds. Null when there is nobody worth picking. `prefer` is the one already in brackets. */
  next<T extends Choice>(list: readonly T[], from: THREE.Vector3, look: THREE.Vector3, current: T | null, now: number, prefer: Body | null = null): T | null {
    // After a pause, or a look somewhere else, it starts again from wherever the player is looking.
    if (now - this.last > 5 || look.angleTo(this.look) > MOVED) this.seen.length = 0;
    this.last = now; this.look.copy(look);
    if (current && !this.seen.includes(current.id)) this.seen.push(current.id);
    const all = list.map((o) => {
      const d = a.copy(o.pos).sub(from).length(), raw = look.angleTo(a) - Math.min(0.4, o.radius / Math.max(d, 1)), plain = raw < PLAIN;
      return { o, d, plain, off: raw - (plain ? 1 : (o.hostile ? 0.08 : 0) + (o === prefer ? 0.2 : 0)) };
    }).filter((x) => x.d < 26e3), war = all.some((x) => x.o.hostile && x.d < 9000);
    let set = all.filter((x) => x.off < 0.34 && (!war || x.o.hostile || x.plain)).sort((p, q) => p.off - q.off);
    // Nobody in front: then whoever means harm, nearest first.
    if (!set.some((x) => x.o !== current)) set = all.filter((x) => x.o.hostile).sort((p, q) => p.d - q.d);
    let hit = set.find((x) => !this.seen.includes(x.o.id));
    if (!hit) { this.seen = current ? [current.id] : []; hit = set.find((x) => x.o !== current); }
    // The only one there is stays picked, rather than T going off to find a planet.
    if (!hit) return war && current?.hostile && all.some((x) => x.o === current) ? current : null;
    this.seen.push(hit.o.id);
    return hit.o;
  }
}
