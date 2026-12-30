import * as THREE from 'three';
import { clamp } from '../core/math';
import type { PlanetBody } from '../render/planet';

type V3 = THREE.Vector3;
const REACH = 95, AGAIN = 0.8;

/**
 * Rocks and trees round a point, as circles on the ground, for animals to go round. A stand-in for `solids.ts`: everything about
 * scatter that animals know goes through `out`, so that one line changes when that arrives.
 */
export class Obstacles {
  private list = new Float32Array(4 * 512); private n = 0; private age = 0; private at = new THREE.Vector3();
  constructor(private body: PlanetBody) {}
  /** Looks again now and then. `p` in planet axes. */
  look(dt: number, p: V3) {
    if ((this.age -= dt) > 0 && this.at.distanceToSquared(p) < 900) return;
    this.age = AGAIN; this.at.copy(p); this.n = 0; const L = this.list;
    for (const g of this.body.group.children) {
      if (!g.userData.scatter || !g.visible || g.position.distanceToSquared(p) > 430 * 430) continue;
      const ox = g.position.x - p.x, oy = g.position.y - p.y, oz = g.position.z - p.z;
      for (const k of g.children) {
        const m = k as THREE.InstancedMesh, kit = m.userData.kit as { shadow: boolean; height: number } | undefined; if (!kit?.shadow) continue;
        const A = m.instanceMatrix.array;
        for (let i = 0, j = 0; i < m.count && this.n < 512; i++, j += 16) {
          const x = A[j + 12]! + ox, y = A[j + 13]! + oy, z = A[j + 14]! + oz; if (x * x + y * y + z * z > REACH * REACH) continue;
          const s = Math.hypot(A[j]!, A[j + 1]!, A[j + 2]!), r = kit.height === 6 ? s * 0.8 : kit.height === 8 ? s * 0.5 : clamp(kit.height * s * 0.021, 0.1, 0.55); if (r < 0.1 || s < 0.02) continue;
          L.set([x, y, z, r], this.n++ * 4);
        }
      }
    }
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
