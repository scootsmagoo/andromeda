import * as THREE from 'three';
import { clamp } from '../core/math';
import { Solids } from './prize-solid';

/** Where everything in the Archive is. No drawing here: tests can walk it. Deck axes: the way in is +Z, the Map is -Z, the floor is y 0. */

export const LOCK = { z1: 104, z0: 97, w: 2.2, h: 3.6 };
export const PASS = { z1: 97, z0: 73, w: 1.5, h: 12 };
/** Thirteen bays of eight metres between piers. `w` is the drawer fronts, `pier` the face of the piers. */
export const NAVE = { z1: 73, z0: -31, w: 7.4, pier: 6.4, bay: 8, bays: 13, tier: 10, tiers: 5, h: 50 };
export const GATE = { z1: -31, z0: -38, w: 5, spring: 15, h: 20 };
export const HALL = { z: -122, r: 84, low: -40, high: 24, tier: 8, bays: 48, dome: 70, eye: 9 };
export const BRIDGE = { z1: -38, z0: -77, w: 1.7 };
export const STAGE = { z: -78.4, r: 4.6 };
/** The Map: middle, radius, and how far it leans toward the reader. */
export const MAP = { y: 8, z: HALL.z, r: 41, lean: 0.56 };
export const NOOK = { x0: 7.4, x1: 11.4, z0: 10.2, z1: 15.8, h: 4.2, z: 13 };
/** Bays with a slit of daylight high on the right, counted from the way in. */
export const SLITS = [2, 5, 8, 11];
/** Toward the light outside, whatever it is. */
export const DAY: readonly [number, number, number] = [0.236, 0.965, 0.113];

export interface Stand { pos: THREE.Vector3; face: THREE.Vector3 }
interface Area { name: string; x0: number; x1: number; z0: number; z1: number; h: number }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Slabs: left, right, left, right, left, so that the way to the light stays open. */
export const SLABS: readonly (readonly [x: number, z: number])[] = [[-4.5, 61], [4.5, 41], [-4.5, 19], [4.5, -5], [-4.5, -23]];
export const SLAB = { w: 1.5, h: 2.7, d: 0.34 };

/** Metres walked from the lock, which is also the order the lamps come on in. Must match `keyAt` in the shader. */
export function keyAt(x: number, y: number, z: number): number {
  const dx = x, dz = z - HALL.z;
  if (z > -39 || (Math.abs(x) < 6 && Math.abs(y) < 4 && dz > 30)) return 104 - z + Math.max(y - 4, 0) * 0.5;
  return 142 + (Math.abs(Math.atan2(dx, dz)) / Math.PI) * 46 + Math.abs(y - 2) * 0.25;
}
export const LAST = 212;

export class ArchivePlan {
  readonly solids = new Solids();
  readonly lock: Stand = { pos: v(0, 0, 101.6), face: v(0, 0, -1) };
  readonly lectern: Stand = { pos: v(0, 0, -79.8), face: v(0, 0, -1) };
  readonly leaves: Stand[] = SLABS.map(([x, z]) => ({ pos: v(x, 0, z + 2), face: v(0, 0, -1) }));
  readonly cup: Stand = { pos: v(8.3, 0, NOOK.z), face: v(1, 0, 0) };
  /** Overlapping rooms: a body is always wholly inside one of them, or on the stage. */
  readonly areas: Area[] = [
    { name: 'The lock', x0: -LOCK.w, x1: LOCK.w, z0: LOCK.z0, z1: LOCK.z1, h: LOCK.h },
    { name: 'The long passage', x0: -PASS.w, x1: PASS.w, z0: PASS.z0 - 1.6, z1: PASS.z1 + 1.6, h: PASS.h },
    { name: 'The stacks', x0: -NAVE.w, x1: NAVE.w, z0: NAVE.z0, z1: NAVE.z1, h: NAVE.h },
    { name: 'The alcove', x0: NAVE.pier - 2, x1: NOOK.x1, z0: NOOK.z0, z1: NOOK.z1, h: NOOK.h },
    { name: 'The threshold', x0: -GATE.w, x1: GATE.w, z0: GATE.z0, z1: GATE.z1 + 1.6, h: GATE.spring },
    { name: 'The bridge', x0: -BRIDGE.w, x1: BRIDGE.w, z0: BRIDGE.z0, z1: BRIDGE.z1 + 1.6, h: 60 },
  ];

  constructor() {
    const s = this.solids;
    for (const a of this.areas) s.add(a.x0 - 0.3, a.x1 + 0.3, -1, 0, a.z0 - 0.3, a.z1 + 0.3);
    s.add(-STAGE.r - 0.3, STAGE.r + 0.3, -1, 0, STAGE.z - STAGE.r - 0.3, STAGE.z + STAGE.r + 0.3);
    for (let i = 0; i <= NAVE.bays; i++) for (const q of [-1, 1]) {
      const z = NAVE.z1 - i * NAVE.bay, a = q * (NAVE.pier - 0.15), b = q * (NAVE.w + 0.6);
      s.add(Math.min(a, b), Math.max(a, b), 0, 50, z - 0.95, z + 0.95);
    }
    for (const [x, z] of SLABS) s.add(x - SLAB.w / 2 - 0.15, x + SLAB.w / 2 + 0.15, 0, SLAB.h, z - SLAB.d / 2 - 0.2, z + SLAB.d / 2 + 0.2);
    // Table and benches of the alcove, reading desks of the stacks.
    s.add(9.15, 10.25, 0, 0.46, NOOK.z - 0.55, NOOK.z + 0.55);
    s.add(10.8, NOOK.x1 + 0.2, 0, 0.45, NOOK.z0, NOOK.z1);
    for (const d of DESKS) s.add(d.x - 0.45, d.x + 0.45, 0, 0.95, d.z - 0.8, d.z + 0.8);
    s.add(-0.75, 0.75, 0, 1.25, -81.6, -80.75);
    s.sort();
  }

  whereIs(p: THREE.Vector3): string | null {
    if (p.y < -1 || p.y > 60) return null;
    if (Math.hypot(p.x, p.z - STAGE.z) <= STAGE.r + 0.01) return 'The Map';
    // The narrower room wins where two overlap.
    let best: Area | null = null;
    for (const a of this.areas) if (p.x >= a.x0 && p.x <= a.x1 && p.z >= a.z0 && p.z <= a.z1 && (!best || a.x1 - a.x0 > best.x1 - best.x0)) best = a;
    return best?.name ?? null;
  }
  floor(x: number, y: number, z: number): number | null { return this.solids.floor(x, y, z); }

  ceiling(x: number, y: number, z: number): number {
    let h = Math.hypot(x, z - STAGE.z) <= STAGE.r ? 60 : -Infinity;
    for (const a of this.areas) if (a.h > h && x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) h = a.h;
    return Math.min(h === -Infinity ? 60 : h, this.solids.ceiling(x, y, z));
  }

  /** Out of the furniture, and back inside: there are no railings, and nobody has ever fallen. */
  collide(p: THREE.Vector3, r: number) {
    for (let i = 0; i < 3; i++) { this.solids.collide(p, r); if (!this.keep(p, r)) return; }
  }
  private keep(p: THREE.Vector3, r: number): boolean {
    let best = Infinity, bx = p.x, bz = p.z, h = 60;
    const near = (x: number, z: number, top: number) => { const d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < best || (d === best && top > h)) { best = d; bx = x; bz = z; h = top; } };
    for (const a of this.areas) {
      const rx = Math.min(r, (a.x1 - a.x0) / 2), rz = Math.min(r, (a.z1 - a.z0) / 2);
      near(clamp(p.x, a.x0 + rx, a.x1 - rx), clamp(p.z, a.z0 + rz, a.z1 - rz), a.h);
    }
    const dx = p.x, dz = p.z - STAGE.z, l = Math.hypot(dx, dz), k = l > STAGE.r - r ? (STAGE.r - r) / l : 1;
    near(dx * k, k === 1 ? p.z : STAGE.z + dz * k, 60);
    if (p.y > h - 1.9) p.y = h - 1.9;
    p.x = bx; p.z = bz;
    return best > 0;
  }
}

/** Reading desks against the drawers, each with somebody's work still on it. */
export const DESKS: readonly { x: number; z: number }[] = [{ x: 6.7, z: 53 }, { x: -6.7, z: 29 }, { x: 6.7, z: -11 }];
