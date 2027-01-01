import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { clamp } from '../../../core/math';
import type { P3 } from '../../life-mesh';
import type { Clay, Look } from './clay';
import type { Bone, Frame, Pose } from './pose';
import { t3 } from './pose';

// What several of the body plans for hard places have in common.

/** `n` bones in a row through points that `at` gives for 0 to n. */
export const row = (n: number, at: (i: number) => P3, up?: P3): Bone[] => Array.from({ length: n }, (_, i) => ({ a: at(i), b: at(i + 1), ...(up ? { up } : {}) }));
export const ring = (n: number, r: number, y: number, turn = 0): P3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283185 + turn; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
/** Legs of two bones each, by where they turn, bend and stand. */
export class Legs {
  readonly n: number;
  constructor(readonly hip: readonly P3[], readonly knee: readonly P3[], readonly foot: readonly P3[], readonly pole: readonly P3[] = hip.map((h, i) => [knee[i]![0] - h[0], 0.6, knee[i]![2] - h[2]] as P3)) { this.n = hip.length; }
  bones(): Bone[] { return this.hip.flatMap((h, i) => [{ a: h, b: this.knee[i]!, up: this.pole[i]! }, { a: this.knee[i]!, b: this.foot[i]!, up: this.pole[i]! }]); }
  get home() { return this.foot.map((p) => [p[0], p[2]] as const); }
  /** `lift` is how high the ankle is over the sole. */
  pose(P: Pose, first: number, f: Frame, at: readonly THREE.Vector3[], lift = 0, pole = 1) { for (let i = 0; i < this.n; i++) { const h = this.hip[i]!, p = at[i]!, k = this.pole[i]!; P.reach(first + i * 2, first + i * 2 + 1, f.at(h[0], h[1], h[2]), t3(p.x, p.y + lift, p.z), t3(k[0], k[1] * pole, k[2])); } }
}
/** Rock that broke rather than wore: `n` flats round a ball. `look` by height, -1 to 1. */
export function rock(c: Clay, on: number, at: P3, r: P3, seed: number, l: Look | ((y: number, x: number, z: number) => Look), flats = 12, fine = 3, turn: P3 = [0, 0, 0]) {
  const g = new THREE.IcosahedronGeometry(1, c.far ? 1 : fine), p = g.getAttribute('position'), v = new THREE.Vector3(), cut = Array.from({ length: flats }, (_, i) => { const a = i * 2.4 + seed, y = 1 - (i + 0.5) / (flats / 2), q = Math.sqrt(Math.max(0, 1 - y * y)); return new THREE.Vector4(Math.cos(a) * q, y, Math.sin(a) * q, 0.74 + 0.2 * Math.abs(Math.sin(i * 12.9 + seed * 7))); });
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let d = 1.06; for (const k of cut) { const w = v.x * k.x + v.y * k.y + v.z * k.z; if (w > 0.1) d = Math.min(d, k.w / w); } p.setXYZ(i, v.x * d, v.y * d, v.z * d); }
  g.computeVertexNormals(); c.solid(on, g, new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...r)), typeof l === 'function' ? { grain: 1, lookAt: (q) => l(q.y, q.x, q.z) } : l);
}
/** A prism with a point: crystals, tusks, shards. */
export function shard(c: Clay, on: number, a: P3, dir: P3, len: number, r: number, l: Look, sides = 5) {
  const d = new THREE.Vector3(...dir).normalize(), m: P3 = [a[0] + d.x * len * 0.72, a[1] + d.y * len * 0.72, a[2] + d.z * len * 0.72]; c.cone(on, a, m, r, r * 0.86, l, sides); c.cone(on, m, [a[0] + d.x * len, a[1] + d.y * len, a[2] + d.z * len], r * 0.86, 0.001, l, sides);
}
/** Which way the wind goes, map radians: one wind for all of them, backing and veering over the minutes. */
export const windAt = (t: number) => 0.9 * Math.sin(t * 0.011) + 0.35 * Math.sin(t * 0.037 + 1) + 0.7;
export const scale = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const hump = (x: number, a: number, b: number) => { const q = clamp((x - a) / (b - a), 0, 1); return Math.sin(q * Math.PI); };
