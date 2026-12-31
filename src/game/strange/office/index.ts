import * as THREE from 'three';
import { patchLit } from '../../../render/lit';
import { Heaven, RealmBase, type Outside, type Strange, type StrangeCtx } from '../kit';

type V3 = THREE.Vector3;
/** Stands in until the place itself is built. */
class Blob implements Outside {
  readonly ready = true; readonly enter = 'Go in'; readonly door: { pos: V3; reach: number };
  private mesh: THREE.Mesh;
  constructor(private c: StrangeCtx, private at: V3) {
    const r = c.def.size * 0.3; this.door = { pos: at.clone(), reach: r + 900 };
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 4), patchLit(new THREE.MeshStandardMaterial({ color: c.def.css }), c.world.lit)); c.world.scene.add(this.mesh);
  }
  update() { this.mesh.position.copy(this.at).sub(this.c.world.camPos); }
  gap(p: V3) { return p.distanceTo(this.at) - this.c.def.size * 0.3; }
  dispose() { this.c.world.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
class Plain extends RealmBase {
  readonly door = { pos: new THREE.Vector3(0, 0, 0), face: new THREE.Vector3(0, 0, -1), reach: 3 };
  override sun = { dir: new THREE.Vector3(0.4, 1, 0.3), color: new THREE.Color(6, 5.6, 5) };
  private sky: Heaven;
  constructor(c: StrangeCtx) {
    super(c.world, c.def.name); this.sky = new Heaven(this, 'return mix(vec3(0.5, 0.45, 0.6), vec3(0.08, 0.12, 0.3), smoothstep(-0.1, 0.7, d.y));'); this.glow.setRGB(0.3, 0.32, 0.4);
    const m = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(60, 50, 4, 64).translate(0, -2, 0)), this.keep(patchLit(new THREE.MeshStandardMaterial({ color: c.def.css, roughness: 0.8 }), c.world.self)));
    m.receiveShadow = m.castShadow = true; this.group.add(m);
  }
  override update(_dt: number, c: StrangeCtx) { this.sky.follow(this, c.cam, c.time); }
  override floor(p: V3) { return Math.hypot(p.x, p.z) < 60 ? 0 : -80; }
}
const place: Strange = { outside: (c, at) => new Blob(c, at), realm: (c) => new Plain(c) };
export default place;
