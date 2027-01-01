import * as THREE from 'three';
import type { LitUniforms } from '../../../render/lit';
import { makeAir, officeMat, sees, still, Works } from '../../../render/strange/office-kit';
import type { World } from '../../../render/world';
import { PALACE, mendPalace, type PalaceSave } from './save';
import type { Ctx } from '../../field';
import { Him } from '../../strange/parade/him';

/** Him, and whoever is being him today: the body from the parade, for a street or a room. Give it back with `dispose`. */
export class Cast {
  readonly air = makeAir(); private bin: { dispose(): void }[] = []; private live: THREE.MeshStandardMaterial; private cloth: THREE.MeshStandardMaterial; readonly all: Him[] = [];
  constructor(world: World, lit: LitUniforms, private parent: THREE.Object3D, calm = false) {
    sees(world.pipe.depthUniforms); this.air.uThick.value = 0; const l = calm ? still(lit) : lit, D = world.tex.detail; this.live = this.keep(officeMat(l, D, this.air, { key: 'pl' }));
    this.cloth = this.keep(officeMat(l, D, this.air, { key: 'pc', wave: 'float cv = clamp(-position.y / 1.42, 0.0, 1.0); transformed.z += cv * cv * 0.13 * sin(uT * 9.0 + position.y * 7.0 + position.x * 5.0); transformed.x += cv * cv * 0.1 * sin(uT * 6.0 + position.y * 5.0);' }));
  }
  private keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  stage() { return new Works(); }
  mesh(w: Works, o: { move?: boolean; parent?: THREE.Object3D; mat?: THREE.Material } = {}) { const m = new THREE.Mesh(this.keep(w.make()), o.mat ?? this.live); m.castShadow = true; m.receiveShadow = true; (o.parent ?? this.parent).add(m); return m; }
  add(x: number, y: number, z: number, ry: number, scale = 1.06): Him { const h = new Him(this, this.cloth); h.root.position.set(x, y, z); h.root.rotation.y = ry; h.root.scale.setScalar(scale); h.wind = 0.1; h.bearing = 'proud'; this.parent.add(h.root); this.all.push(h); return h; }
  update(dt: number, t: number) { this.air.uT.value = t % 3600; for (const h of this.all) if (h.root.visible) h.update(dt); }
  dispose() { for (const h of this.all) this.parent.remove(h.root); for (const b of this.bin) b.dispose(); this.bin.length = 0; this.all.length = 0; }
}
/** Turns somebody made of parts to look along the floor at a point. */
export function heed(h: Him, x: number, z: number, k: number) { const a = Math.atan2(x - h.root.position.x, z - h.root.position.z), r = h.root.rotation; r.y += Math.atan2(Math.sin(a - r.y), Math.cos(a - r.y)) * k; }

/** A patch's +Z is the block's own -Z (x, up and z have to make a right hand). The Mile is built down the block's +Z, and is the same on both sides: so it is looked at the other way round. */
export const away = <T extends { turn: number }>(s: T): T => ({ ...s, turn: s.turn + Math.PI });

const mended = new WeakSet<object>();
export const palaceOf = (c: Pick<Ctx, 'bag'>): PalaceSave => { const b = c.bag<PalaceSave>('prime-palace', PALACE); if (!mended.has(b)) { mendPalace(b); mended.add(b); } return b; };
