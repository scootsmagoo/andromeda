import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import { PLANS, birthplace } from '../../../render/life-plans';
import { draft } from '../../../render/life-plans/kit/odd';
import { steedOf, type Ride } from '../../../render/odd-steed';
import type { PlanetDef } from '../../../universe/types';
import type { GardenPlace } from './base';

/** One animal out of the galaxy's own life, grown in slices, standing on a spot of the patch. */
export class Animal {
  readonly box = new THREE.Group(); readonly ride: Ride; readonly note: string; x = 0; z = 0; y = 0; a = 0; v = 0; goal: [number, number] | null = null; pace = 1.2; wait = 2; private grown = false; readonly size: number;
  constructor(p: GardenPlace, readonly id: string, seed: number, most: number, clock: { value: number }) {
    const plan = PLANS.get(id)!, def = p.body.def, type = (Object.entries(plan.homes).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] ?? def.type) as PlanetDef['type'], w = birthplace({ ...def, seed, type } as PlanetDef, new Rng(seed)), o = draft(plan, seed, w, 'calm', false, false); this.size = Math.min(o.spec.size, most); this.note = new Rng(seed).pick(plan.notes as string[]); this.ride = steedOf(p.c.world, p.body.lit, clock, { kind: 'ground', spec: o.spec }, this.size, (hash32(seed, 3) % 100) / 100, 1); this.box.add(this.ride.group); p.group.add(this.box); p.keep({ dispose: () => this.ride.dispose() });
  }
  *grow(): Generator<void, void> { yield* (this.ride as Ride & { grow(): Generator<void, void> }).grow(); this.grown = true; }
  at(x: number, z: number, a = this.a) { this.x = x; this.z = z; this.a = a; return this; }
  /** Goes where it wants to go, and moves its legs as it does. */
  tick(dt: number, show = true) {
    this.box.visible = show && this.grown; if (!this.box.visible) return; const was = this.a; if (this.goal) { const dx = this.goal[0] - this.x, dz = this.goal[1] - this.z, d = Math.hypot(dx, dz); if (d < 0.5) { this.goal = null; this.v = 0; } else { let e = Math.atan2(dx, dz) - this.a; while (e > Math.PI) e -= Math.PI * 2; while (e < -Math.PI) e += Math.PI * 2; this.a += Math.max(-2.2 * dt, Math.min(2.2 * dt, e)); this.v += (this.pace * (Math.abs(e) < 0.9 ? 1 : 0.35) - this.v) * Math.min(1, dt * 3); this.x += Math.sin(this.a) * this.v * dt; this.z += Math.cos(this.a) * this.v * dt; } } else this.v += (0 - this.v) * Math.min(1, dt * 4);
    this.ride.step(dt, this.v, 1.6, 7, (this.a - was) / Math.max(dt, 1e-3)); this.ride.update(); this.box.position.set(this.x, this.y, this.z); this.box.rotation.y = this.a;
  }
}
/** Which of some kinds there are. */
export const known = (ids: readonly string[]) => ids.filter((i) => PLANS.has(i));
