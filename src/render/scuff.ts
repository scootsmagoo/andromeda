import * as THREE from 'three';
import { CrashFx, Puff } from './crashfx';
import type { PlanetBody } from './planet';
import type { World } from './world';

export type Ground = 'rock' | 'snow' | 'sand' | 'soft';

/** What feet and a jetpack do to the ground: dust, powder and spray, thrown the way they were going. */
export class Scuff {
  private fx: CrashFx | null = null;
  private body: PlanetBody | null = null;
  private o = new THREE.Vector3(1e9, 0, 0);
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private v = new THREE.Vector3();
  private idle = 0;
  private puffs = 0;
  constructor(private world: World) {}

  /** Puts a patch of ground under `pos` (planet axes) and turns the two vectors into it. */
  private lay(b: PlanetBody, pos: THREE.Vector3, vel: THREE.Vector3) {
    if (this.body !== b) { this.fx?.dispose(); this.fx = new CrashFx(this.world, b); this.body = b; this.o.set(1e9, 0, 0); }
    if (pos.distanceToSquared(this.o) > 120 * 120) {
      this.o.copy(pos); this.q.setFromUnitVectors(this.p.set(0, 1, 0), this.v.copy(pos).normalize()); this.fx!.lay(this.o, this.q);
    }
    const inv = this.q.clone().invert();
    this.p.copy(pos).sub(this.o).applyQuaternion(inv); this.v.copy(vel).applyQuaternion(inv);
    this.fx!.floor = this.p.y;
    this.idle = 0;
    return this.fx!;
  }
  private tint(b: PlanetBody, g: Ground, fx: CrashFx) {
    const P = b.def.palette, c = g === 'snow' ? P.snow : g === 'sand' ? P.sand : P.low;
    fx.dust.setRGB(...c).lerp(new THREE.Color(...P.low), g === 'sand' && !b.def.ocean ? 0.5 : 0).lerp(new THREE.Color(0.42, 0.38, 0.32), g === 'snow' ? 0 : 0.35).multiplyScalar(1.15);
  }

  /** One foot down. Walking on turf or rock leaves nothing worth drawing. */
  step(b: PlanetBody, pos: THREE.Vector3, vel: THREE.Vector3, ground: Ground, wet: boolean) {
    const s = vel.length(), loose = ground === 'sand' || ground === 'snow';
    if (!wet && !b.def.atmosphere && !loose) return;
    if (!wet && s < (loose ? 1.5 : 4.5)) return;
    const fx = this.lay(b, pos, vel), { p, v } = this, k = Math.min(1, s / 7);
    if (wet) { fx.burst(Puff.Water, 5 + Math.round(9 * k), p.x, p.y + 0.05, p.z, v.x * 0.45, 1.3 + 1.6 * k, v.z * 0.45, 1.3 + k, 0.8); return; }
    this.tint(b, ground, fx);
    // Kicked back, not forward.
    fx.burst(Puff.Dust, loose ? 2 + Math.round(2 * k) : 1, p.x, p.y + 0.06, p.z, -v.x * 0.12, 0.35 + 0.35 * k, -v.z * 0.12, 0.35, loose ? 0.3 + 0.2 * k : 0.22, 0.6);
  }
  /** Down from a height, `hard` 0 to 1: a ring of it. */
  land(b: PlanetBody, pos: THREE.Vector3, hard: number, ground: Ground, wet: boolean) {
    const fx = this.lay(b, pos, new THREE.Vector3()), { p } = this, n = 6 + Math.round(12 * hard);
    this.tint(b, ground, fx);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.3, s = (1.4 + 3.2 * hard) * (0.7 + Math.random() * 0.5); fx.put(wet ? Puff.Water : Puff.Dust, p.x + Math.cos(a) * 0.25, p.y + 0.08, p.z + Math.sin(a) * 0.25, Math.cos(a) * s, wet ? 2 + 3 * hard : 0.25 + 0.5 * hard, Math.sin(a) * s, 0.4 + 0.4 * hard, 0.8); }
  }
  /** Under a lit jetpack, `high` metres up. */
  blow(b: PlanetBody, below: THREE.Vector3, high: number, dt: number, ground: Ground, wet: boolean) {
    if (high > 5) return;
    this.puffs += dt * 26 * (1 - high / 5);
    if (this.puffs < 1) return;
    const fx = this.lay(b, below, new THREE.Vector3()), { p } = this;
    this.tint(b, ground, fx);
    for (; this.puffs >= 1; this.puffs--) { const a = Math.random() * 6.283, s = 2.2 + 2.4 * Math.random(); fx.put(wet ? Puff.Water : Puff.Dust, p.x + Math.cos(a) * 0.3, p.y + 0.1, p.z + Math.sin(a) * 0.3, Math.cos(a) * s, wet ? 1.4 : 0.3, Math.sin(a) * s, 0.55, 0.7); }
  }
  update(dt: number) {
    if (!this.fx) return;
    this.fx.update(dt, this.body!.def.gravity);
    // Nobody has been near it for a while, or its world has gone.
    if ((this.idle += dt) > 12 || !this.world.planets.includes(this.body!)) { this.fx.dispose(); this.fx = null; this.body = null; }
  }
}
