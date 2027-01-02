import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../core/math';
import { patchLit } from './lit';
import type { Ordnance } from './ordnance';
import { Floating } from './stationkit';
import type { World } from './world';

/**
 * What is left of a ship that is worth having: canisters, tumbling away from where it was with a lamp
 * going round on each. Fly near one and it comes to you.
 */

export interface Can<T = unknown> { id: string; pos: THREE.Vector3; vel: THREE.Vector3; css: string; label: string; /** Seconds it has been out here. */ t: number; load: T; /** Being reeled in. */ caught: boolean }
interface Held<T> extends Can<T> { at: THREE.Quaternion; axis: THREE.Vector3; w: number; wait: number; tint: THREE.Color; seed: number }

const CAP = 48, LAST = 300;
/** Metres at which one starts for the ship, and at which it is aboard. */
export const SCOOP = { reach: 750, grab: 26 } as const;
const V = () => new THREE.Vector3();
const a = V(), b = V(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), size = V();

export class Salvage<T = unknown> {
  private list: Held<T>[] = [];
  private serial = 0;
  private origin = V();
  private group: Floating;
  private mesh: THREE.InstancedMesh;
  private tint: THREE.InstancedBufferAttribute;
  private frame: THREE.Object3D | null = null;
  private frameQ = new THREE.Quaternion();
  constructor(private world: World) {
    const g = canister();
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTint', this.tint);
    this.mesh = new THREE.InstancedMesh(g, patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.55 }), world.lit, {
      key: 'canister', vertPars: 'attribute float aLit; attribute vec4 aTint; varying float vLitK; varying vec4 vTintK; varying vec3 vCanP;', vertBegin: 'vLitK = aLit; vTintK = aTint; vCanP = position;', fragPars: 'varying float vLitK; varying vec4 vTintK; varying vec3 vCanP;',
      // Lit from inside, with a brighter patch that runs round it.
      emissive: 'float run = 0.5 + 0.5 * cos(atan(vCanP.y, vCanP.x) - vTintK.w); totalEmissiveRadiance += vTintK.rgb * vLitK * (1.6 + 5.0 * run * run * run * run);',
    }), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; this.mesh.castShadow = true;
    this.group = new Floating(world, this.origin);
    this.group.add(this.mesh);
    world.scene.add(this.group);
  }
  get cans(): readonly Can<T>[] { return this.list; }

  /** Lets one go. `wait` seconds before it is there, for a ship that has yet to come apart. */
  drop(pos: THREE.Vector3, vel: THREE.Vector3, load: T, label: string, css: string, wait = 0) {
    if (this.list.length >= CAP) this.list.shift();
    const out = V().randomDirection();
    this.list.push({ id: `can${++this.serial}`, pos: pos.clone().addScaledVector(vel, wait).addScaledVector(out, 9), vel: vel.clone().multiplyScalar(0.35).addScaledVector(out, 14 + Math.random() * 26), css, label, t: 0, load, caught: false, at: new THREE.Quaternion().random(), axis: V().randomDirection(), w: 0.7 + Math.random() * 1.6, wait, tint: new THREE.Color(css), seed: Math.random() * TAU });
  }
  /** One step. `at` and `v` are whoever is collecting, or null; gives back what came aboard. */
  update(dt: number, time: number, at: THREE.Vector3 | null, v: THREE.Vector3, room: number, ord: Ordnance): Can<T>[] {
    const got: Can<T>[] = [], w = this.world, cam = w.camPos, n = w.nearest, near = cam.distanceTo(n.pos) < n.def.radius * 1.7;
    // Low over a world they go round with it.
    if (near && this.frame === (n as unknown)) {
      q.copy(n.quat).multiply(this.frameQ.invert());
      for (const c of this.list) { c.pos.sub(n.pos).applyQuaternion(q).add(n.pos); c.vel.applyQuaternion(q); c.at.premultiply(q); }
    }
    this.frame = near ? n as unknown as THREE.Object3D : null; this.frameQ.copy(n.quat);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]!;
      if (dt <= 0) break;
      if (c.wait > 0) { c.wait -= dt; continue; }
      if ((c.t += dt) > LAST || (at && c.pos.distanceTo(at) > 120e3)) { this.list.splice(i, 1); continue; }
      const d = at ? c.pos.distanceTo(at) : Infinity;
      c.caught = !!at && d < SCOOP.reach + room && c.t > 0.5;
      if (c.caught) {
        // Reeled in: faster than whoever is pulling, and slower at the end.
        a.copy(at!).sub(c.pos).divideScalar(Math.max(d, 1));
        b.copy(v).addScaledVector(a, 90 + 420 * smoothstep(0, 500, d));
        c.vel.lerp(b, 1 - Math.exp(-dt * 5));
        if (d < SCOOP.grab + room) { this.list.splice(i, 1); got.push(c); continue; }
      } else c.vel.multiplyScalar(Math.exp(-dt * 0.5));
      c.pos.addScaledVector(c.vel, dt);
      if (n.terrain && near) {
        // Each has a small lifter of its own, which is why they are still up here and the ship is not.
        a.copy(c.pos).sub(n.pos); const r = a.length();
        if (r - n.def.radius < 9000) { const low = n.groundHeight(c.pos) + 45 - (r - n.def.radius); if (low > 0) { c.pos.addScaledVector(a.divideScalar(r), Math.min(low, 60 * dt + low * 0.1)); } }
      }
      c.at.premultiply(q.setFromAxisAngle(c.axis, c.w * dt));
      const far = c.pos.distanceTo(cam), blink = 0.5 + 0.5 * Math.sin(time * 3.4 + c.seed);
      if (far < 9000) ord.lamp(c.pos, c.vel, c.css, clamp(9 + far * 0.004, 9, 34) * (0.55 + 0.45 * blink), 1.1 + 2.2 * blink);
      if (c.caught && Math.random() < dt * 40) ord.lamp(b.copy(c.pos).lerp(at!, Math.random() * 0.9), v, c.css, 2.4, 3);
    }
    this.draw(time);
    return got;
  }
  private draw(time: number) {
    const cam = this.world.camPos;
    this.origin.copy(cam);
    let k = 0;
    for (const c of this.list) {
      const far = c.pos.distanceTo(cam);
      if (c.wait > 0 || far > 12e3) continue;
      const s = Math.min(1, c.t * 3) * (1 - smoothstep(LAST - 4, LAST, c.t));
      this.mesh.setMatrixAt(k, m.compose(a.copy(c.pos).sub(cam), c.at, size.setScalar(s * 1.25)));
      this.tint.setXYZW(k++, c.tint.r, c.tint.g, c.tint.b, time * 2.6 + c.seed);
    }
    this.mesh.count = k; this.mesh.visible = k > 0;
    if (k) this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.mesh.count = 0; this.mesh.visible = false; this.frame = null; }
  dispose() { this.clear(); this.world.scene.remove(this.group); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** An eight-sided drum about five metres long: ribbed, capped, in a cage, with two bands that light up. */
function canister(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], lit: number[] = [];
  const quad = (p: readonly (readonly number[])[], c: readonly number[], e: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]!); col.push(...c); lit.push(e); } };
  const N = 8, steel = [0.2, 0.21, 0.23], dark = [0.035, 0.036, 0.042], paint = [0.5, 0.46, 0.38], lamp = [0.6, 0.6, 0.6];
  // Along the drum: where, how wide, what it is made of from here to the next.
  const cut: [z: number, r: number, c: readonly number[], e: number][] = [[-2.5, 0.55, dark, 0], [-2.5, 0.9, steel, 0], [-2.2, 1.2, steel, 0], [-1.75, 1.2, dark, 0], [-1.7, 1.08, lamp, 1], [-1.35, 1.08, dark, 0], [-1.3, 1.2, paint, 0], [-0.45, 1.2, dark, 0], [-0.4, 1.1, dark, 0], [0.4, 1.1, dark, 0], [0.45, 1.2, paint, 0], [1.3, 1.2, dark, 0], [1.35, 1.08, lamp, 1], [1.7, 1.08, dark, 0], [1.75, 1.2, steel, 0], [2.2, 1.2, steel, 0], [2.5, 0.9, dark, 0], [2.5, 0.55, dark, 0]];
  const at = (i: number, r: number, z: number) => [Math.cos((i / N) * TAU) * r, Math.sin((i / N) * TAU) * r, z];
  for (let k = 0; k < cut.length - 1; k++) for (let i = 0; i < N; i++) { const [z0, r0, c, e] = cut[k]!, [z1, r1] = cut[k + 1]!; quad([at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1)], c, e); }
  for (const s of [-1, 1]) for (let i = 0; i < N; i += 2) quad(s < 0 ? [at(i + 2, 0.55, -2.42), at(i + 1, 0.55, -2.42), at(i, 0.55, -2.42), [0, 0, -2.42]] : [at(i, 0.55, 2.42), at(i + 1, 0.55, 2.42), at(i + 2, 0.55, 2.42), [0, 0, 2.42]], s < 0 ? lamp : dark, s < 0 ? 0.6 : 0);
  // The cage: four rails with feet, and a handle for hands that will never reach it.
  const box = (x: number, y: number, z: number, u: number, v: number, w: number, c: readonly number[], turn: number) => {
    const cs = Math.cos(turn), sn = Math.sin(turn), p = (i: number, j: number, k: number) => { const X = x + i * u, Y = y + j * v; return [X * cs - Y * sn, X * sn + Y * cs, z + k * w]; };
    for (const f of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]) quad(f.map(([i, j, k]) => p(i!, j!, k!)), c, 0);
  };
  for (let i = 0; i < 4; i++) { const t = ((i + 0.5) / 4) * TAU; box(1.42, 0, 0, 0.09, 0.09, 2.2, steel, t); for (const z of [-2, 0, 2]) box(1.26, 0, z, 0.16, 0.07, 0.1, steel, t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aLit', new THREE.Float32BufferAttribute(lit, 1));
  g.computeVertexNormals();
  return g;
}
