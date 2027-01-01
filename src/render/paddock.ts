import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { tangents } from './life-mesh';
import type { PlanetBody } from './planet';
import { K, Kit } from './stationkit';
import { thingMat } from './things';
import type { World } from './world';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), Q = V();
const WOOD: Rgb = [0.2, 0.125, 0.07], PALE: Rgb = [0.3, 0.21, 0.13], ROOF: Rgb = [0.13, 0.17, 0.18], STRAW: Rgb = [0.42, 0.31, 0.12], IRON: Rgb = [0.12, 0.13, 0.14];

/** A ring of fence outside the player's town, for those who live there and would sooner not live in it. */
export class Paddock {
  static readonly R = 17;
  /** The middle of it, planet axes. */ readonly at: V3;
  private e: V3; private n: V3; private mesh: THREE.Mesh; private gate: number;
  private lamp: { pos: V3; rgb: readonly [number, number, number]; reach: number };
  constructor(world: World, private body: PlanetBody, home: V3, /** How far off it may be at the least. */ off = 196) {
    // The flattest dry place just outside the last house.
    const R = body.def.radius, H = (p: V3) => body.heightAt(D.copy(p).normalize()), o = home.clone().normalize(), [e0, n0] = tangents(o), h0 = H(home); let best = home.clone(), cost = Infinity, turn = 0;
    for (let i = 0; i < 28; i++) {
      const a = i * 2.4, r = off + i * 1.6, p = V().copy(o).multiplyScalar(R).addScaledVector(e0, Math.cos(a) * r).addScaledVector(n0, Math.sin(a) * r).normalize(), h = body.heightAt(p); p.multiplyScalar(R + h);
      if (body.def.ocean && h < 2) continue;
      let k = Math.abs(h - h0) * 0.12; for (let j = 0; j < 6; j++) k += Math.abs(H(Q.copy(p).addScaledVector(e0, Math.cos(j * 1.047) * 15).addScaledVector(n0, Math.sin(j * 1.047) * 15)) - h);
      if (off < 100) for (const q of body.cleared) if (!q.tall && q.pos.distanceTo(p) < q.r + Paddock.R + 2) k += 8;
      if (k < cost) { cost = k; best = p; }
    }
    this.at = best; const up = V().copy(best).normalize(); [this.e, this.n] = tangents(up); if (V().crossVectors(up, this.n).dot(this.e) < 0) this.n.negate(); this.gate = turn = Math.atan2(V().copy(home).sub(best).dot(this.n), V().copy(home).sub(best).dot(this.e));
    const k = new Kit(), r = Paddock.R, rng = new Rng(hash32(body.def.seed, 0x9add));
    /** Height of the ground at a point of the plan, measured from the middle. */
    const g = (x: number, z: number) => { Q.copy(best).addScaledVector(this.e, x).addScaledVector(this.n, z); return R + H(Q) - Q.length(); };
    const N = 44, open = 0.15, post = (i: number): [number, number, number] => { const a = turn + open + (i / N) * (TAU - open * 2); return [Math.cos(a) * r, g(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r]; };
    let was: [number, number, number] | null = null;
    for (let i = 0; i <= N; i++) {
      const p = post(i), t = rng.range(-0.05, 0.05), end = !i || i === N, h = end ? 2.1 : 1.35 + rng.range(-0.05, 0.08);
      k.mat(end ? PALE : WOOD, K.box, i).rod([p[0], p[1] - 0.4, p[2]], [p[0] + t, p[1] + h, p[2] - t], end ? 0.13 : 0.085, 8, end ? 0.12 : 0.07, true);
      if (was) for (const y of [0.55, 1.08]) k.mat(PALE, K.box, i * 3 + y).bar([was[0], was[1] + y + rng.range(-0.04, 0.04), was[2]], [p[0], p[1] + y + rng.range(-0.04, 0.04), p[2]], 0.05, 0.13);
      was = p;
    }
    // Gate posts carry a beam, a lamp, and no opinions.
    const a = post(0), b = post(N), mid: [number, number, number] = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 2.75, (a[2] + b[2]) / 2];
    k.mat(PALE, K.box, 5); for (const p of [a, b]) k.rod([p[0], p[1], p[2]], [p[0], mid[1] + 0.1, p[2]], 0.12, 8, 0.1, true); k.bar([a[0], mid[1], a[2]], [b[0], mid[1], b[2]], 0.14, 0.18);
    k.mat(IRON, K.metal).rod([mid[0], mid[1], mid[2]], [mid[0], mid[1] - 0.3, mid[2]], 0.015, 5); k.glow([1, 0.62, 0.28], 9).ball(mid[0], mid[1] - 0.42, mid[2], 0.11, 12); k.mat(IRON, K.metal).at(mid[0], mid[1] - 0.33, mid[2], () => k.lathe([[0.2, 0], [0.05, 0.1], [0, 0.11]], 12));
    // Somewhere out of the rain, on the far side from the gate.
    const sx = -Math.cos(turn) * (r - 4.6), sz = -Math.sin(turn) * (r - 4.6), sy = g(sx, sz);
    k.at(sx, sy, sz, () => {
      for (const x of [-3.4, 0, 3.4]) for (const z of [-2.1, 2.1]) k.mat(WOOD, K.box, x + z).bar([x, -0.6, z], [x, z < 0 ? 2.7 : 3.5, z], 0.2);
      k.mat(PALE, K.box, 9); for (const z of [-2.1, 2.1]) k.bar([-3.8, z < 0 ? 2.72 : 3.52, z], [3.8, z < 0 ? 2.72 : 3.52, z], 0.16);
      for (let i = 0; i < 16; i++) k.mat(ROOF, K.metal, i).bar([-3.95 + i * 0.527, 2.62 + (i % 2) * 0.025, -2.75], [-3.95 + i * 0.527, 3.8 + (i % 2) * 0.025, 2.75], 0.52, 0.05);
      for (let i = 0; i < 9; i++) k.mat(i % 2 ? WOOD : PALE, K.box, i + 30).box(0, -0.15 + i * 0.285, -2.12, 6.9, 0.26, 0.06);
      for (let i = 0; i < 7; i++) k.mat([STRAW[0] * rng.range(0.8, 1.15), STRAW[1] * rng.range(0.8, 1.1), STRAW[2]], K.leaf, i).at(-2.7 + (i % 4) * 0.96, i < 4 ? 0 : 0.5, -1.35 + (i < 4 ? 0 : 0.06), () => k.box(0, 0, 0, 0.9, 0.5, 0.62, 0.07), rng.range(-0.08, 0.08));
      for (let i = 0; i < 26; i++) { const q = rng.range(0, TAU), d = rng.range(0, 2.4); k.mat(STRAW, K.leaf, i).at(Math.cos(q) * d, 0.02, 0.4 + Math.sin(q) * d * 0.6, () => k.box(0, 0, 0, 0.5, 0.05, 0.035), rng.range(0, 3)); }
    }, Math.atan2(Math.cos(turn), Math.sin(turn)));
    // A trough, with a skin of water in it.
    const q = turn + 1.25, tx = Math.cos(q) * (r - 2), tz = Math.sin(q) * (r - 2);
    k.at(tx, g(tx, tz), tz, () => { k.mat(WOOD, K.box, 3).box(0, 0.12, 0, 2.6, 0.1, 0.8); for (const s of [-1, 1]) { k.box(0, 0.2, s * 0.38, 2.6, 0.42, 0.07); k.box(s * 1.28, 0.2, 0, 0.07, 0.42, 0.8); k.bar([s * 0.9, -0.3, -0.35], [s * 0.9, 0.15, 0.35], 0.12); k.bar([s * 0.9, -0.3, 0.35], [s * 0.9, 0.15, -0.35], 0.12); } k.mat([0.03, 0.09, 0.11], K.glass).box(0, 0.5, 0, 2.45, 0.02, 0.68); }, Math.atan2(Math.cos(q), Math.sin(q)));
    this.mesh = new THREE.Mesh(k.build(), thingMat(world, body.lit).mat);
    this.mesh.position.copy(best); this.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.e, up, this.n));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    body.group.add(this.mesh);
    this.lamp = { pos: V(mid[0], mid[1] - 0.5, mid[2]).applyQuaternion(this.mesh.quaternion).add(best), rgb: [1, 0.62, 0.28], reach: 15 };
    body.lamps.push(this.lamp);
  }
  /** So many metres outside the gate. */
  gateAt(m: number) { const r = Paddock.R + m, p = V().copy(this.at).addScaledVector(this.e, Math.cos(this.gate) * r).addScaledVector(this.n, Math.sin(this.gate) * r); return p.setLength(this.body.def.radius + this.body.heightAt(D.copy(p).normalize())); }
  /** The fence is a fence, unless one goes over it. */
  collide(p: V3, r: number) {
    D.copy(p).sub(this.at); const x = D.dot(this.e), z = D.dot(this.n), d = Math.hypot(x, z), g = r + 0.08;
    if (Math.abs(d - Paddock.R) > g || d < 1 || p.length() - this.body.def.radius - this.body.heightAt(Q.copy(p).normalize()) > 1.15) return;
    let a = Math.atan2(z, x) - this.gate; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) * Paddock.R < 2.5 - r * 0.6) return;
    const to = d < Paddock.R ? Paddock.R - g : Paddock.R + g, k = (to - d) / d; p.addScaledVector(this.e, x * k).addScaledVector(this.n, z * k);
  }
  dispose() { const i = this.body.lamps.indexOf(this.lamp); if (i >= 0) this.body.lamps.splice(i, 1); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
