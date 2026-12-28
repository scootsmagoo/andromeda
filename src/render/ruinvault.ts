import * as THREE from 'three';
import type { VaultPlan } from '../universe/ruinvault';
import type { PlanetType } from '../universe/types';
import { LAMPS, type LitUniforms } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import { Rays } from './ruinfx';
import { COLD, WARM, raise, stoneSkin, strike, type StoneSkin } from './ruinstone';
import { Chest } from './ruinworks';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();

/** Everything there is to see under a ruin, put up a slice at a time while the door is still shut, and kept for the next visit. */
export class VaultKit {
  readonly root = new THREE.Group();
  readonly skin: StoneSkin;
  readonly chests: Chest[] = [];
  ready = false;
  constructor(world: World, type: PlanetType, dirt: THREE.Color, readonly plan: VaultPlan) { this.skin = stoneSkin(world, world.self, type, dirt, { indoors: true }); this.skin.gain.value = 1; }
  *build(): Generator<void, void> {
    const p = this.plan, L = p.lamps, st = p.stone, dir = V();
    // How much of the lamps' light gets to a point, and how boxed in it is. The shader does the rest, with bumps.
    const shade = (at: THREE.Vector3, n: THREE.Vector3) => {
      let sum = 0, got = 0;
      a.copy(at).addScaledVector(n, 0.06);
      for (const l of L) { dir.set(l.x - a.x, l.y - a.y, l.z - a.z); const d = dir.length(); if (d > l.r) continue; const f = (1 - d / l.r) ** 2 * l.p * (0.25 + 0.75 * Math.max(0, dir.dot(n) / d)) / (1 + d * d * 0.12); if (f < 0.002) continue; sum += f; dir.divideScalar(d); if (d < 0.6 || !st.ray(a, dir, d - 0.5)) got += f; }
      let open = 0;
      for (let i = 0; i < 4; i++) { const q = i * 2.4 + at.x * 3.1 + at.z; b.set(Math.cos(q), Math.sin(q * 1.7) * 0.7, Math.sin(q)).addScaledVector(n, 1.1).normalize(); open += (st.ray(a, b, 2.2)?.d ?? 2.2) / 2.2; }
      return Math.min(1, (sum > 0.004 ? 0.1 + 0.9 * (got / sum) : 0.5) * (0.42 + 0.58 * (open / 4)));
    };
    this.root.add(yield* raise(this.skin, p.seed, p.pieces, null, { shade }));
    for (const c of p.chests) { const k = new Chest(this.skin, p.seed + this.chests.length, c, c.best); this.chests.push(k); this.root.add(k.group); yield; }
    this.ready = true;
  }
  dispose() { strike(this.root); this.skin.dispose(); }
}

/** Sets a few of the world's indoor lamps where a room's are, once it is known where the camera is. */
class Lights extends THREE.Object3D {
  extra: { x: number; y: number; z: number; r: number; c: readonly [number, number, number] }[] = [];
  flick = 0;
  constructor(private world: World, private plan: VaultPlan) { super(); }
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force);
    const L: LitUniforms = this.world.self, view = this.world.camera.matrixWorldInverse;
    let n = 0;
    const put = (x: number, y: number, z: number, r: number, c: readonly [number, number, number], p: number) => { if (n >= LAMPS) return; a.set(x, y, z).applyMatrix4(this.matrixWorld).applyMatrix4(view); L.uLamp.value[n]!.set(a.x, a.y, a.z, r); L.uLampC.value[n]!.set(c[0] * p, c[1] * p, c[2] * p); n++; };
    this.plan.lamps.forEach((l, i) => put(l.x, l.y, l.z, l.r, l.cold ? COLD : WARM, l.p * (l.cold ? 0.8 : 1 + 0.06 * Math.sin(this.flick * 9 + i * 2) * Math.sin(this.flick * 5.3 + i))));
    for (const e of this.extra) put(e.x, e.y, e.z, e.r, e.c, 1);
    L.uLampN.value = n;
  }
}

export class VaultDeck extends RoomDeck {
  readonly door = { pos: V(0, 0, 8.9), face: V(0, 0, -1) };
  readonly rays: Rays;
  readonly lights: Lights;
  constructor(world: World, readonly kit: VaultKit, id: string, name: string) {
    super(world, { id, name, seed: kit.plan.seed }, 40);
    this.glow.setRGB(0.034, 0.039, 0.047);
    this.rays = new Rays(world); this.lights = new Lights(world, kit.plan);
    this.rays.floor = (x, y, z) => kit.plan.stone.floor(x, y, z);
    this.group.add(kit.root, this.lights); this.fx.add(this.rays.mesh);
  }
  get ready() { return true; }
  floor(x: number, y: number, z: number) { const f = this.kit.plan.stone.floor(x, y, z); return f > -1e6 ? f : null; }
  ceiling(x: number, y: number, z: number) { return this.kit.plan.stone.ceiling(x, y, z); }
  collide(p: THREE.Vector3, r: number) { this.kit.plan.stone.collide(p, r); }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null { return this.kit.plan.stone.ray(from, dir, max); }
  /** What hangs in the air whoever is there: haloes, the great light, dust in it. */
  air(time: number) {
    const p = this.kit.plan, r = this.rays, q = p.shaft;
    this.lights.flick = time;
    for (const l of p.lamps) if (!l.cold) r.glow(l.x, l.y - 0.28, l.z, 1.1, WARM, 0.42 + 0.06 * Math.sin(time * 7 + l.x));
    if (q) for (const [w, k] of [[q.r, 0.05], [q.r * 0.7, 0.05], [q.r * 0.4, 0.05]] as const) r.beam(q.x, q.y, q.z, q.x, q.y + q.h, q.z, w, COLD, k * (0.9 + 0.1 * Math.sin(time * 0.6)));
    if (Math.random() < 0.07) { const l = p.lamps[(Math.random() * p.lamps.length) | 0]!; r.mote(l.x + (Math.random() - 0.5) * 6, 0.4 + Math.random() * 2.5, l.z + (Math.random() - 0.5) * 6, 0.05, 0.08, 0.03, 6, 0.045, l.cold ? COLD : WARM, 0.5); }
  }
  override dispose() { this.world.self.uLampN.value = 0; this.group.remove(this.kit.root); this.rays.dispose(); super.dispose(); }
}
