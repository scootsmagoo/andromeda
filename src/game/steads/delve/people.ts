import * as THREE from 'three';
import { damp, type Rgb } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { World } from '../../../render/world';
import type { MateLook } from '../../mates';

/** The few people who live down there, or are stuck there: they stand, sit, and turn round when somebody comes. */
export interface One { pos: THREE.Vector3; r: number; look: MateLook; pose: 'stand' | 'sit' | 'work' | 'tap'; off?: boolean }
export class People {
  private crowd: Crowd; private w: Walkers; private t = 0;
  constructor(world: World, parent: THREE.Object3D, readonly all: One[], dark: Rgb) {
    const n = all.length; this.crowd = new Crowd(world, world.self, parent, n); this.crowd.ambient.setRGB(dark[0] * 1.6, dark[1] * 1.6, dark[2] * 1.6);
    this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) } as Walkers;
    all.forEach((q, i) => { const w = this.w; w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(q.r), 0, Math.cos(q.r)], i * 3); w.seed[i] = q.look.seed; w.cast![i] = q.look.cast; w.scale![i] = q.look.scale; w.uniform!.set(q.look.cloth, i * 3); w.trim!.set(q.look.trim, i * 3); });
  }
  update(dt: number, feet: THREE.Vector3 | null, eye: THREE.Vector3) {
    this.t += dt; const w = this.w; this.all.forEach((q, i) => { const o = i * 3, s = i * ACT, A = w.act!, near = feet ? Math.hypot(feet.x - q.pos.x, feet.z - q.pos.z) : 99; w.pos.set([q.pos.x, q.off ? -900 : q.pos.y, q.pos.z], o); const a = near < 5 && q.pose !== 'sit' ? Math.atan2(feet!.x - q.pos.x, feet!.z - q.pos.z) : q.r, k = damp(4, dt), x = w.dir[o]! + (Math.sin(a) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(a) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; A.fill(0, s, s + ACT); const sway = Math.sin(this.t * 2.2 + i * 1.7) * 0.05; if (q.pose === 'sit') A[s + 8] = 3; else if (q.pose === 'work' && near > 5) { A[s] = 0.14 + sway; A[s + 1] = 1.12; A[s + 2] = -0.42; A[s + 3] = 1; A[s + 4] = -0.12; A[s + 5] = 1.05; A[s + 6] = -0.4; A[s + 7] = 1; } else if (q.pose === 'tap') { A[s + 1] = 1.3 + Math.sin(this.t * 7) * 0.25; A[s + 3] = 1; } });
    this.crowd.update(dt, this.t, w, eye);
  }
  dispose() { this.crowd.dispose(); }
}
