import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { HallDeck } from '../inside-two-deck';
import { ACT, Crowd, type Walkers } from '../crowd';
import type { World } from '../world';

/**
 * People who do things people in the street do not: hang from a pole by one knee, turn over, stand on their hands. Each is told where the middle
 * is, which way the back is pointing and where hands and feet are to be; elbows and knees are worked out.
 */
export type P3 = [number, number, number];
/** Where somebody is, room metres. */
export interface Body { /** Middle of the hips. */ at: P3; /** From the hips to the neck. */ up: P3; /** The way the chest faces. */ front: P3; hr: P3; hl: P3; fr: P3; fl: P3; /** Chin: up is more than 0. */ nod?: number }
const v = () => new THREE.Vector3(), U = v(), F = v(), R = v(), N = v(), A = v(), B = v(), D = v(), E = v();
const limb = (a: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3) => {
  D.copy(to).sub(a); let d = D.length(); if (d < 1e-4) { D.set(0, -1, 0); d = 1e-4; } else D.divideScalar(d); const L = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.06, d)); end.copy(a).addScaledVector(D, L);
  const c = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); E.copy(pole).addScaledVector(D, -pole.dot(D)); if (E.lengthSq() < 1e-6) E.set(0.3, 0.1, 1).addScaledVector(D, -(0.3 * D.x + 0.1 * D.y + D.z)); E.normalize(); mid.copy(a).addScaledVector(D, c).addScaledVector(E, h);
};
const mid = v(), end = v(), pole = v(), to = v();
/** Fifteen joints into `out` from `o` on, measured from `from`. */
export function bones(b: Body, from: P3, out: Float32Array, o: number) {
  U.set(...b.up); if (U.lengthSq() < 1e-6) U.set(0, 1, 0); U.normalize(); F.set(...b.front); F.addScaledVector(U, -F.dot(U)); if (F.lengthSq() < 1e-5) F.set(0, 0, 1).addScaledVector(U, -U.z); if (F.lengthSq() < 1e-5) F.set(1, 0, 0); F.normalize(); R.copy(F).cross(U).normalize();
  const put = (i: number, p: THREE.Vector3) => { out[o + i * 3] = p.x - from[0]; out[o + i * 3 + 1] = p.y - from[1]; out[o + i * 3 + 2] = p.z - from[2]; };
  A.set(...b.at); put(0, A); N.copy(A).addScaledVector(U, 0.52); put(1, N); B.copy(N).addScaledVector(U, 0.17).addScaledVector(F, 0.03 - 0.1 * (b.nod ?? 0)); put(2, B);
  for (const s of [1, -1]) { const k = s > 0 ? 3 : 6; B.copy(N).addScaledVector(R, s * 0.18).addScaledVector(U, -0.05); put(k, B); const sh = B.clone(); pole.copy(R).multiplyScalar(s * 0.5).addScaledVector(U, -0.7).addScaledVector(F, -0.45); to.set(...(s > 0 ? b.hr : b.hl)); limb(sh, to, 0.28, 0.27, pole, mid, end); put(k + 1, mid); put(k + 2, end);
    const q = s > 0 ? 9 : 12; B.copy(A).addScaledVector(R, s * 0.09).addScaledVector(U, -0.04); put(q, B); const hi = B.clone(); pole.copy(F).addScaledVector(R, s * 0.22); to.set(...(s > 0 ? b.fr : b.fl)); limb(hi, to, 0.4, 0.41, pole, mid, end); put(q + 1, mid); put(q + 2, end); }
}
/** Somebody in between two bodies. */
export function between(a: Body, b: Body, k: number): Body { const m = (p: P3, q: P3): P3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; return { at: m(a.at, b.at), up: m(a.up, b.up), front: m(a.front, b.front), hr: m(a.hr, b.hr), hl: m(a.hl, b.hl), fr: m(a.fr, b.fr), fl: m(a.fl, b.fl), nod: (a.nod ?? 0) + ((b.nod ?? 0) - (a.nod ?? 0)) * k }; }

/** One of the company. Either `body` says where every joint is, or they stand at `pos` and the twelve numbers of `act` do. */
export interface Player { on: boolean; pos: P3; /** Radians, 0 faces +z. */ a: number; body: Body | null; /** Right hand, left hand (x y z and how firmly), crouch, lean, twist, limp; they face -z. */ act: number[]; speed: number; cast: number; cloth: Rgb; trim: Rgb; hat: number; seed: number; scale: number }
export class Company {
  readonly all: Player[] = []; private crowd: Crowd; private w: Walkers;
  constructor(world: World, d: HallDeck, readonly n: number, amb: Rgb = [0.3, 0.25, 0.24]) {
    this.crowd = d.own(new Crowd(world, world.self, d.group, n)); this.crowd.ambient.setRGB(...amb); const f = (k: number) => new Float32Array(n * k);
    this.w = { count: n, pos: f(3), dir: f(3), up: f(3), speed: f(1), seed: new Uint32Array(n), scale: f(1).fill(1), uniform: f(3), trim: f(3), cast: new Uint8Array(n), hat: new Uint8Array(n), act: f(ACT), tumble: f(5), rag: f(46), gaze: f(2), idle: new Uint8Array(n) };
  }
  add(o: Partial<Player>): Player { const p: Player = { on: true, pos: [0, 0, 0], a: 0, body: null, act: [], speed: 0, cast: 0, cloth: [0.3, 0.3, 0.3], trim: [0.5, 0.4, 0.2], hat: 0, seed: 1000 + this.all.length * 7919, scale: 1, ...o }; this.all.push(p); return p; }
  set light(c: Rgb) { this.crowd.ambient.setRGB(...c); }
  update(dt: number, t: number, cam: THREE.Vector3) {
    const w = this.w; this.all.forEach((p, i) => { const q = p.body, x = q ? q.at[0] : p.pos[0], z = q ? q.at[2] : p.pos[2], y = !p.on ? -60 : q ? Math.min(q.at[1] - 0.93, q.fr[1], q.fl[1]) : p.pos[1]; w.pos.set([x, y, z], i * 3); w.up.set([0, 1, 0], i * 3); if (q) w.dir.set([0, 0, -1], i * 3); else w.dir.set([Math.sin(p.a), 0, Math.cos(p.a)], i * 3);
      w.speed[i] = q ? 0 : p.speed; w.seed[i] = p.seed; w.scale![i] = p.scale; w.uniform!.set(p.cloth, i * 3); w.trim!.set(p.trim, i * 3); w.cast![i] = p.cast; w.hat![i] = p.hat; for (let j = 0; j < ACT; j++) w.act![i * ACT + j] = q ? 0 : p.act[j] ?? 0;
      const o = i * 46; w.rag![o] = q && p.on ? 1 : 0; if (q && p.on) bones(q, [x, y, z], w.rag!, o + 1); });
    w.count = this.all.length; this.crowd.update(dt, t, w, cam);
  }
}
/** Where a hand of somebody in `act` numbers has got to, room metres. */
export function handOf(p: Player, left: boolean, out: THREE.Vector3): THREE.Vector3 {
  const b = p.body; if (b) return out.set(...(left ? b.hl : b.hr)); const o = left ? 4 : 0, x = p.act[o] ?? 0, y = p.act[o + 1] ?? 1, z = p.act[o + 2] ?? 0, s = Math.sin(p.a), c = Math.cos(p.a);
  // They face -z of their own, and that is turned to (sin a, cos a).
  return out.set(p.pos[0] - x * c - z * s, p.pos[1] + y, p.pos[2] + x * s - z * c);
}
