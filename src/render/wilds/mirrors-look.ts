import * as THREE from 'three';
import { spend } from '../../core/spare';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { Rays } from './ghost-fx';
import { Cage } from './mirrors-cage';
import { Light } from './mirrors-light';
import { Places } from './mirrors-places';

/** All of it that can be seen, put together a little at a time. Its axes are the system's, from the middle of the star. */
export class Look {
  readonly group: Floating; readonly fx: Floating; readonly light: Light; readonly cage: Cage; readonly places: Places; readonly rays: Rays; /** How much light the thousand throw about, and how far. */ glint = 0.05; long = 15e3; ready = false; readonly many: number;
  private bin: { dispose(): void }[] = [];
  constructor(world: World, at: THREE.Vector3, seed: number) {
    this.group = new Floating(world, at); this.fx = new Floating(world, at); this.light = new Light(world, at, true); this.cage = new Cage(world, this.light, this.group, seed); this.places = new Places(world, this.light, this.group, this.fx, this.cage.glass); this.many = { least: 40, low: 60, medium: 130, high: 180 }[world.tier];
    this.rays = new Rays(this.many + 40, world.pipe.depthUniforms, this.light.u.uTime!); this.rays.mesh.renderOrder = 3; this.bin.push(this.rays.mesh.geometry, this.rays.mesh.material); this.fx.add(this.light.beams, this.light.motes!, this.rays.mesh); world.scene.add(this.group); world.fx.add(this.fx); this.cage.update(0, 0, new THREE.Vector3()); this.cage.shade();
  }
  build() { if (!this.ready) this.ready = spend(5, () => this.places.step()); return this.ready; }
  begin() { this.light.reset(); this.rays.reset(); }
  end(dt: number, time: number, cam: THREE.Vector3, ship: THREE.Vector3 | null) { this.places.update(dt, time); this.cage.update(dt, time, cam); this.cage.glints(this.rays, this.many, this.glint, this.long); this.rays.flush(); this.light.flush(time, ship); }
  dispose() { this.group.removeFromParent(); this.fx.removeFromParent(); this.places.dispose(); this.cage.dispose(); this.light.dispose(); for (const b of this.bin) b.dispose(); }
}
