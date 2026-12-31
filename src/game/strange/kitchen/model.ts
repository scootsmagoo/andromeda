import * as THREE from 'three';
import type { Kit } from './kit3';
import { Look, type LampEye, type Sort } from './look';

/** Something built, ready to hang up: one mesh for each sort of surface it has, and its shadow in the lamp if it is to have one. */
export class Model {
  readonly group = new THREE.Group(); private geos: THREE.BufferGeometry[] = []; private shades: THREE.Mesh[] = [];
  constructor(k: Kit, look: Look, root: THREE.Object3D, private eye: LampEye | null = null, o: { moves?: boolean; /** Throws the player's sort of shadow as well. */ near?: boolean; skip?: readonly Sort[] } = {}) {
    for (const s of ['hard', 'soft', 'print'] as const) { const b = k.b[s]; if (!b || !b.i.length || o.skip?.includes(s)) continue; const g = b.build(), m = new THREE.Mesh(g, look.mats[s]); m.receiveShadow = true; m.castShadow = !!o.near; look.hang(m, root); this.geos.push(g); this.group.add(m); if (eye) this.shades.push(eye.add(g, !!o.moves)); }
    (o.moves ? this.group : root).name ||= 'kitchen'; root.add(this.group); this.place();
  }
  /** Copies where it is to its shadow. Call after moving it. */
  place() { this.group.updateMatrix(); for (const s of this.shades) { s.position.copy(this.group.position); s.quaternion.copy(this.group.quaternion); s.scale.copy(this.group.scale); s.visible = this.group.visible; } }
  get tris() { return this.geos.reduce((a, g) => a + (g.index?.count ?? 0) / 3, 0); }
  dispose() { this.group.removeFromParent(); for (const s of this.shades) this.eye?.drop(s); for (const g of this.geos) g.dispose(); }
}
