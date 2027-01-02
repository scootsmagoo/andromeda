import * as THREE from 'three';
import type { PlanetBody } from '../render/planet';
import { standing } from './solids';

type V3 = THREE.Vector3;
const REACH = 95, AGAIN = 0.8;

/**
 * Rocks and trees round a point, as circles on the ground, for animals to go round.
 */
export class Obstacles {
  private list = new Float32Array(4 * 512); private n = 0; private age = 0; private at = new THREE.Vector3();
  constructor(private body: PlanetBody) {}
  /** Looks again now and then. `p` in planet axes. */
  look(dt: number, p: V3) {
    if ((this.age -= dt) > 0 && this.at.distanceToSquared(p) < 900) return;
    this.age = AGAIN; this.at.copy(p); this.n = 0; const L = this.list;
    for (const s of standing(this.body).list(p, REACH)) { if (this.n >= 512) break; if (s.r >= 0.1) L.set([s.at.x - p.x, s.at.y - p.y, s.at.z - p.z, s.r], this.n++ * 4); }
  }
  /** Moves `p` out of whatever it is in, as a circle of radius `r`. What is less than a third of `tall` it steps over. True if it had to. */
  out(p: V3, r: number, tall: number): boolean {
    const L = this.list, x = p.x - this.at.x, y = p.y - this.at.y, z = p.z - this.at.z; let hit = false;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const dx = x - L[j]!, dy = y - L[j + 1]!, dz = z - L[j + 2]!, q = L[j + 3]! + r, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= q * q || d2 < 1e-6 || L[j + 3]! < tall * 0.12) continue;
      const d = Math.sqrt(d2), k = (q - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; hit = true;
    }
    return hit;
  }
}
