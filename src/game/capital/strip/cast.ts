import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { HallDeck } from '../../../render/inside-two-deck';
import type { Ctx } from '../kit';

/** People in a room who go where they are told: watchmen, and those they are watching for. */
export interface Actor { pos: THREE.Vector3; face: THREE.Vector3; v: number; cast: number; cloth: Rgb; trim: Rgb; seed: number; hat: number; gone: boolean; /** Where to, one after another. */ way: THREE.Vector3[]; pace: number; crouch: number }
const a = new THREE.Vector3();
export class Cast {
  readonly all: Actor[] = []; private crowd: Crowd; private w: Walkers; private t = 0;
  constructor(private c: Ctx, private d: HallDeck, private max: number) {
    this.crowd = new Crowd(c.world, c.world.self, d.group, max); this.w = { count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max), scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), hat: new Uint8Array(max), act: new Float32Array(max * ACT) };
  }
  add(o: Partial<Actor> & { pos: THREE.Vector3; cloth: Rgb }): Actor { const q: Actor = { face: new THREE.Vector3(0, 0, 1), v: 0, cast: 0, trim: [0.1, 0.1, 0.1], seed: 1000 + this.all.length * 77, hat: 0, gone: false, way: [], pace: 1.6, crouch: 0, ...o }; if (this.all.length < this.max) this.all.push(q); return q; }
  update(dt: number) {
    this.t += dt; const w = this.w; w.count = this.all.length; this.all.forEach((q, i) => {
      const g = q.way[0]; let v = 0; if (g && !q.gone) { a.copy(g).sub(q.pos).setY(0); const d = a.length(); if (d < 0.3) q.way.shift(); else { a.divideScalar(d); q.face.lerp(a, 1 - Math.exp(-dt * 7)).normalize(); v = q.pace; q.pos.addScaledVector(a, Math.min(d, v * dt)); this.d.collide(q.pos, 0.32); } } q.v = v;
      if (q.gone) w.pos.set([0, -60, 0], i * 3); else q.pos.toArray(w.pos, i * 3); q.face.toArray(w.dir, i * 3); w.up.set([0, 1, 0], i * 3); w.speed[i] = v; w.seed[i] = q.seed; w.cast![i] = q.cast; w.hat![i] = q.hat; w.uniform!.set(q.cloth, i * 3); w.trim!.set(q.trim, i * 3); const A = w.act!, o = i * ACT; A.fill(0, o, o + ACT); A[o + 8] = q.crouch;
    }); this.crowd.update(dt, this.t, w, this.c.feet ?? this.d.door.pos);
  }
  dispose() { this.crowd.dispose(); }
}
