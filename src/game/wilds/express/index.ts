import * as THREE from 'three';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Night } from './run';
class Express implements Wonder {
  readonly n: Night; private c: WildCtx;
  constructor(c: WildCtx) { this.c = c; this.n = new Night(c.world, c.at, c.spot.seed); }
  get ready() { return this.n.ready; }
  update(dt: number, c: WildCtx) { this.n.grow(6); if (!this.n.ready) return; this.n.advance(dt); this.n.draw(dt, c.cam, c.time); }
  gap(p: THREE.Vector3) { return this.n.ready ? this.n.gap(p) : Infinity; }
  wall(a: THREE.Vector3, b: THREE.Vector3, r: number) { return this.c && this.n.ready ? this.n.wall(a, b, r) : Infinity; }
  dispose() { this.n.dispose(); }
}
const make: WonderMaker = (c) => new Express(c); export default make;
