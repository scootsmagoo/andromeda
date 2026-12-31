import * as THREE from 'three';
import type { CatBody } from './cat';
import { CM } from './kit3';

type V3 = THREE.Vector3; const FAR = -1e4;
/** The cat as something to stand on, bump into and shoot at (to no effect). Metres, worked out once a frame. */
export class Pelt {
  private c = new Float32Array(20 * 7); private n = 0;
  constructor(private body: CatBody) {}
  update() { this.n = 0; for (const [a, b, r] of this.body.lumps()) { const o = this.n++ * 7; this.c.set([a.x * CM, a.y * CM, a.z * CM, b.x * CM, b.y * CM, b.z * CM, r * CM], o); } }
  /** The highest bit of cat under a point, no more than `step` over it. */
  floor(p: V3, step: number): number {
    let h = FAR; const c = this.c; for (let i = 0; i < this.n; i++) { const o = i * 7, dx = c[o + 3]! - c[o]!, dy = c[o + 4]! - c[o + 1]!, dz = c[o + 5]! - c[o + 2]!, R = c[o + 6]!, q = dx * dx + dz * dz, t = q < 0.01 ? (dy > 0 ? 1 : 0) : Math.max(0, Math.min(1, ((p.x - c[o]!) * dx + (p.z - c[o + 2]!) * dz) / q)), x = p.x - c[o]! - dx * t, z = p.z - c[o + 2]! - dz * t, e = x * x + z * z; if (e >= R * R) continue; const y = c[o + 1]! + dy * t + Math.sqrt(R * R - e) + 0.15; if (y > h && y <= p.y + step) h = y; }
    return h;
  }
  collide(p: V3, r: number, step: number, tall: number) {
    const c = this.c; for (let i = 0; i < this.n; i++) { const o = i * 7, dx = c[o + 3]! - c[o]!, dy = c[o + 4]! - c[o + 1]!, dz = c[o + 5]! - c[o + 2]!, R = c[o + 6]!, q = dx * dx + dz * dz, t = q < 0.01 ? 0.5 : Math.max(0, Math.min(1, ((p.x - c[o]!) * dx + (p.z - c[o + 2]!) * dz) / q)), ay = c[o + 1]! + dy * t, y = Math.max(p.y + step, Math.min(p.y + tall, ay)), v = y - ay; if (Math.abs(v) >= R) continue; const w = Math.sqrt(R * R - v * v) + r; let x = p.x - c[o]! - dx * t, z = p.z - c[o + 2]! - dz * t; const d = Math.hypot(x, z); if (d >= w) continue; if (d < 1e-4) { x = 1; z = 0; } else { x /= d; z /= d; } const k = Math.min(0.4, w - d); p.x += x * k; p.z += z * k; }
  }
  inside(p: V3): boolean { const c = this.c; for (let i = 0; i < this.n; i++) { const o = i * 7, dx = c[o + 3]! - c[o]!, dy = c[o + 4]! - c[o + 1]!, dz = c[o + 5]! - c[o + 2]!, R = c[o + 6]!, q = dx * dx + dy * dy + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - c[o]!) * dx + (p.y - c[o + 1]!) * dy + (p.z - c[o + 2]!) * dz) / q)); if ((p.x - c[o]! - dx * t) ** 2 + (p.y - c[o + 1]! - dy * t) ** 2 + (p.z - c[o + 2]! - dz * t) ** 2 < R * R) return true; } return false; }
  /** How far along a line it is, or Infinity. */
  ray(a: V3, d: V3, max: number): number { const p = a.clone(); for (let t = 0; t < max; t += 1.2) if (this.inside(p.copy(a).addScaledVector(d, t))) return t; return Infinity; }
}
