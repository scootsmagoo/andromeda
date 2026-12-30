import type * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';
import { CivicLives } from './civic-live/stand';

/** Public buildings: what a town is for. The parts of them that move or curve; the walls are the town's own (universe/civic). */
export class Civics implements Layer {
  readonly lives: CivicLives;
  constructor(body: PlanetBody, c: Ctx) { this.lives = new CivicLives(c.world, body); }
  update(dt: number, c: Ctx) { this.lives.update(dt, c.time, c.near, c.city); }
  collide(p: THREE.Vector3, r: number) { this.lives.collide(p, r); }
  floor(p: THREE.Vector3) { return this.lives.floor(p); }
  ceiling(p: THREE.Vector3) { return this.lives.ceiling(p); }
  blocked(p: THREE.Vector3) { return this.lives.blocked(p); }
  dispose() { this.lives.clear(); }
}
