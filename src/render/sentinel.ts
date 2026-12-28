import * as THREE from 'three';
import { TAU, clamp } from '../core/math';
import { S, type Piece } from '../universe/ruinplan';
import { make } from './ruinworks';
import { strike, type StoneSkin } from './ruinstone';

/** The machine the surveyors measured hills with, and later left to mind their things: three legs, a drum, and one large eye. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), t0 = V(), t1 = V(), t2 = V(), q0 = new THREE.Quaternion();
const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number, k: number, o: { rx?: number; rz?: number; b?: number; wear?: number } = {}): Piece => ({ t: 'block', x, y, z, r: 0, sx, sy, sz, k, wear: o.wear ?? 0.12, b: o.b ?? 0.04, rx: o.rx, rz: o.rz });
const drum = (x: number, y: number, z: number, r0: number, r1: number, h: number, k: number, n = 12, rx = 0): Piece => ({ t: 'drum', x, y, z, r: 0, k, r0, r1, h, n, wear: 0, broken: false, rx, rz: rx ? 1e-6 : 0 });
const ring = (x: number, y: number, z: number, R: number, w: number, d: number, k: number, rx = 0, ch?: number): Piece => ({ t: 'arc', x, y, z, r: 0, k, R, w, d, a0: 0, a1: TAU, rx, rz: 0, ch });

/** Metres at scale 1. */
export const THIGH = 1.25, SHIN = 1.5, HIP = 0.5;
export interface SentinelPose {
  /** Middle of the body, and the way it faces. */ x: number; y: number; z: number; yaw: number;
  /** The head, over and above the body. */ look: number; nod: number;
  /** Tilt of the body: forward, sideways. */ lean: number; roll: number;
  feet: THREE.Vector3[];
  /** Whether the plate is up in front, 0 to 1. */ plate: number;
}
export class SentinelBody {
  readonly group = new THREE.Group();
  readonly body: THREE.Group; readonly head: THREE.Group; readonly plate: THREE.Group;
  private upper: THREE.Group[] = []; private lower: THREE.Group[] = []; private bits: { g: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3 }[] = [];
  /** `eye` and `core` are channels of the skin. */
  constructor(skin: StoneSkin, seed: number, readonly scale: number, eye: number, core: number, plated: boolean) {
    const add = (p: Piece[], to: THREE.Object3D) => { const g = make(skin, seed + to.children.length, p); to.add(g); return g; };
    this.body = new THREE.Group(); this.group.add(this.body);
    add([drum(0, -0.34, 0, 0.42, 0.62, 0.3, S.dark, 10), drum(0, -0.05, 0, 0.66, 0.6, 0.34, S.slab, 12), ring(0, -0.04, 0, 0.67, 0.08, 0.08, S.brass, Math.PI / 2), drum(0, 0.28, 0, 0.44, 0.36, 0.16, S.brass, 12), drum(0, -0.6, 0, 0.12, 0.3, 0.28, S.brass, 8),
      // The part that makes it go, on the back where it hoped nobody would look.
      block(0, 0.0, -0.62, 0.62, 0.5, 0.34, S.dark), ring(0, 0.25, -0.84, 0.17, 0.09, 0.1, S.light, 0, core), ring(0, 0.25, -0.84, 0.27, 0.07, 0.14, S.brass)], this.body);
    this.head = new THREE.Group(); this.head.position.y = 0.44; this.body.add(this.head);
    add([drum(0, 0, 0, 0.16, 0.16, 0.16, S.brass, 8), block(0, 0.12, -0.02, 0.92, 0.74, 0.8, S.dark, { b: 0.12 }), block(0, 0.82, -0.05, 0.66, 0.1, 0.94, S.slab, { b: 0.03 }), block(-0.53, 0.2, -0.02, 0.14, 0.54, 0.56, S.slab), block(0.53, 0.2, -0.02, 0.14, 0.54, 0.56, S.slab), block(0, 0.92, -0.2, 0.05, 0.42, 0.05, S.brass, { b: 0 }), block(0.24, 0.92, -0.2, 0.035, 0.24, 0.035, S.brass, { b: 0 }),
      ring(0, 0.5, 0.41, 0.33, 0.09, 0.16, S.brass), ring(0, 0.5, 0.44, 0.22, 0.09, 0.08, S.light, 0, eye), { t: 'mark', x: 0, y: 0.32, z: 0.415, r: 0, k: S.slab, w: 0.36, h: 0.36, art: 'dot', ch: eye }], this.head);
    this.plate = new THREE.Group(); this.body.add(this.plate);
    if (plated) add([-1, 0, 1].flatMap((i): Piece[] => [{ ...block(i * 0.66, -0.75, 1.12 - Math.abs(i) * 0.2, 0.68, 1.5, 0.11, S.slab), r: i * 0.5 } as Piece, { ...block(i * 0.66, 0.68, 1.12 - Math.abs(i) * 0.2, 0.7, 0.09, 0.15, S.brass), r: i * 0.5 } as Piece, { ...block(i * 0.66, -0.77, 1.12 - Math.abs(i) * 0.2, 0.7, 0.09, 0.15, S.brass), r: i * 0.5 } as Piece]).concat([block(-0.3, -0.06, 0.8, 0.08, 0.08, 0.55, S.brass), block(0.3, -0.06, 0.8, 0.08, 0.08, 0.55, S.brass)]), this.plate);
    for (let i = 0; i < 3; i++) {
      this.upper.push(add([block(0, 0, 0, 0.2, THIGH, 0.3, S.dark), block(0, THIGH * 0.2, 0, 0.24, THIGH * 0.34, 0.2, S.slab), drum(0, -0.12, 0, 0.15, 0.15, 0.24, S.brass, 8)], this.group));
      this.lower.push(add([drum(0, 0.05, 0, 0.13, 0.055, SHIN - 0.05, S.dark, 6), drum(0, -0.1, 0, 0.16, 0.16, 0.22, S.brass, 8), drum(0, SHIN - 0.16, 0, 0.07, 0.17, 0.16, S.brass, 8)], this.group));
    }
    this.group.scale.setScalar(scale);
  }
  /** Where the eye is, and the core, metres of whatever the group hangs in. */
  eyeAt(out: THREE.Vector3) { return out.set(0, 0.5, 0.5).applyMatrix4(this.head.matrixWorld); }
  /** In the group's parent, worked out from the pose alone. */
  spot(p: SentinelPose, what: 'eye' | 'core' | 'head' | 'body', out: THREE.Vector3): THREE.Vector3 {
    const s = this.scale, yaw = p.yaw + (what === 'eye' || what === 'head' ? p.look : 0), f = what === 'eye' ? 0.5 : what === 'core' ? -0.84 : 0, h = what === 'eye' || what === 'head' ? 0.94 + (what === 'eye' ? -Math.sin(p.nod) * 0.5 : 0) : what === 'core' ? 0.25 : 0.1;
    return out.set(p.x + Math.sin(yaw) * f * s, p.y + h * s, p.z + Math.cos(yaw) * f * s);
  }
  pose(p: SentinelPose) {
    const s = this.scale;
    if (this.bits.length) return;
    this.body.position.set(p.x / s, p.y / s, p.z / s); this.body.rotation.set(p.lean, p.yaw, p.roll, 'YXZ');
    this.head.rotation.set(p.nod, p.look, 0, 'YXZ');
    this.plate.position.set(0, -0.1 - (1 - p.plate) * 0.42, -(1 - p.plate) * 0.3); this.plate.rotation.x = (1 - p.plate) * 1.15;
    for (let i = 0; i < 3; i++) {
      const a = p.yaw + legAngle(i), hip = t0.set(p.x / s + Math.sin(a) * HIP, p.y / s - 0.12, p.z / s + Math.cos(a) * HIP), foot = t1.copy(p.feet[i]!).divideScalar(s), d = t2.copy(foot).sub(hip), l = clamp(d.length(), 0.3, THIGH + SHIN - 0.02);
      // Knees go up and out, as on anything that has been standing for a long time.
      const along = d.normalize(), k = clamp((THIGH * THIGH + l * l - SHIN * SHIN) / (2 * THIGH * l), -1, 1), bend = Math.sqrt(1 - k * k), out = V(Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55); out.addScaledVector(along, -out.dot(along)).normalize();
      const knee = V().copy(hip).addScaledVector(along, THIGH * k).addScaledVector(out, THIGH * bend), u = this.upper[i]!, w = this.lower[i]!, end = hip.clone().addScaledVector(along, l);
      aim(u, hip, knee, a); aim(w, knee, end, a);
    }
  }
  /** Comes apart. */
  burst(hard: number) {
    const r = () => Math.random() - 0.5;
    for (const g of [this.body, ...this.upper, ...this.lower]) this.bits.push({ g, v: V(r() * 7, 2.5 + Math.random() * 5, r() * 7).multiplyScalar(hard * (g === this.body ? 0.35 : 1) / this.scale), w: V(r() * 9, r() * 9, r() * 9).multiplyScalar(g === this.body ? 0.25 : 1) });
    this.plate.visible = false;
  }
  get apart() { return this.bits.length > 0; }
  fly(dt: number, floor: (x: number, y: number, z: number) => number) {
    const s = this.scale;
    for (const b of this.bits) {
      const o = b.g.position; b.v.y -= (9 / s) * dt; o.addScaledVector(b.v, dt);
      const f = floor(o.x * s, o.y * s + 0.6, o.z * s) / s + (b.g === this.body ? 0.42 : 0.1);
      if (o.y < f) { o.y = f; if (b.v.y < 0) b.v.y *= -0.25; const d = Math.exp(-dt * 7); b.v.x *= d; b.v.z *= d; b.w.multiplyScalar(d); }
      if (b.w.lengthSq() > 0.01) b.g.quaternion.premultiply(q0.setFromAxisAngle(t0.copy(b.w).normalize(), b.w.length() * dt));
    }
  }
  dispose() { strike(this.group); }
}
/** One in front and two behind. */
export const legAngle = (i: number) => (i / 3) * TAU + Math.PI / 3;
const X = V(), Z = V(), m = new THREE.Matrix4();
function aim(g: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, yaw: number) {
  const y = t2.copy(to).sub(from).normalize(); X.set(Math.cos(yaw), 0, -Math.sin(yaw)); Z.crossVectors(X, y).normalize(); X.crossVectors(y, Z);
  g.position.copy(from); g.quaternion.setFromRotationMatrix(m.makeBasis(X, y, Z));
}
