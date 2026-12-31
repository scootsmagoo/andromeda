import * as THREE from 'three';
import type { Kit } from '../stationkit';
import { Floating, Kit as Maker } from '../stationkit';
import type { World } from '../world';
import { S, warship } from './ghost-form';
import { phantomSkin, skinUniforms, type Skin } from './ghost-skin';

/** Ships that are not there: any number of one kind, drawn in green light. System space comes in; the middle of them all is kept near the eye. */
export class Phantoms {
  readonly u: Skin; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private group: Floating; private at; private turn; private look; private middle = new THREE.Vector3();
  constructor(private world: World, kit: Kit, readonly n: number) {
    const b = kit.build(), g = new THREE.InstancedBufferGeometry(); g.setIndex(b.index); for (const q of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(q, b.getAttribute(q)); g.setAttribute('aN4', b.getAttribute('normal'));
    const f = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', (this.at = f())); g.setAttribute('aTurn', (this.turn = f())); g.setAttribute('aLook', (this.look = f())); g.instanceCount = n;
    this.u = skinUniforms(world.tex.detail); this.mesh = new THREE.Mesh(g, phantomSkin(world.pipe.depthUniforms, this.u, { uAlpha: { value: 1 } }, 'fleet')); this.mesh.frustumCulled = false; this.group = new Floating(world, this.middle); this.group.add(this.mesh); world.fx.add(this.group);
  }
  /** `k` how much of it is there, 0 to 1; `hot` how white it flares. */
  set(i: number, p: THREE.Vector3, q: THREE.Quaternion, size: number, k: number, hot = 0) { if (!i) this.middle.copy(this.world.camPos); const m = this.middle; this.at.setXYZW(i, p.x - m.x, p.y - m.y, p.z - m.z, k > 0 ? size : 0); this.turn.setXYZW(i, q.x, q.y, q.z, q.w); this.look.setXYZW(i, k, hot, 0, 0); }
  flush(time: number) { this.u.uTime!.value = time % 3600; this.at.needsUpdate = this.turn.needsUpdate = this.look.needsUpdate = true; }
  set visible(b: boolean) { this.group.visible = b; }
  dispose() { this.world.fx.remove(this.group); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
export const fleetKit = () => warship(false, 0, 40);
/** One of the fighters out of her bays: thirty metres of very old idea. */
export function dart(): Kit {
  const k = new Maker(); k.mat([0.3, 0.3, 0.3], S.armour, 1); const ring = (z: number, w: number, h: number) => ([[0, h], [w, h * 0.3], [w * 0.8, -h * 0.6], [0, -h], [-w * 0.8, -h * 0.6], [-w, h * 0.3]] as const).map(([x, y]) => [x, y, z] as [number, number, number]);
  k.loft([ring(-17, 0.4, 0.4), ring(-9, 1.7, 1.3), ring(0, 2.6, 2.4), ring(9, 3, 2.4), ring(14, 2, 1.6)], { crease: 0.4 });
  for (const s of [-1, 1]) { k.quad([s * 2, 0, -4], [s * 15, -2.4, 8], [s * 15, -2.4, 13], [s * 2, 0, 11]); k.quad([s * 2, 0, 11], [s * 15, -2.4, 13], [s * 15, -2.4, 8], [s * 2, 0, -4]); k.box(s * 15, -3.4, 8, 1.4, 2, 15, 0.4); }
  k.glow([0.3, 1, 0.6], 9, S.lamp); k.at(0, 0, 13.6, () => k.box(0, -0.9, 0, 3, 1.8, 0.6)); return k;
}
