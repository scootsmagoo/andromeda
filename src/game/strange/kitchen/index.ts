import * as THREE from 'three';
import { patchLit } from '../../../render/lit';
import type { Outside, Strange, StrangeCtx } from '../kit';
import { Kitchen } from './realm';

type V3 = THREE.Vector3;
/** Stands in until the place itself is built. */
class Blob implements Outside {
  readonly ready = true; readonly enter = 'Go in'; readonly door: { pos: V3; reach: number };
  private mesh: THREE.Mesh;
  constructor(private c: StrangeCtx, private at: V3) {
    const r = c.def.size * 0.3; this.door = { pos: at.clone(), reach: r + 900 };
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 4), patchLit(new THREE.MeshStandardMaterial({ color: c.def.css }), c.world.lit)); c.world.scene.add(this.mesh);
  }
  update() { this.mesh.position.copy(this.at).sub(this.c.world.camPos); }
  gap(p: V3) { return p.distanceTo(this.at) - this.c.def.size * 0.3; }
  dispose() { this.c.world.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const place: Strange = { outside: (c, at) => new Blob(c, at), realm: (c) => new Kitchen(c) };
export default place;
