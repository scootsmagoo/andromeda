import * as THREE from 'three';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { AT, kitchen } from './build';
import { Cat, catSkin } from './cat';
import { CM, Kit } from './kit3';
import { LampEye, Look } from './look';
import { Model } from './model';
import { SHEET, drawInk } from './pen';
import { Solids } from './solids';
type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Kitchen extends RealmBase {
  readonly door = { pos: V(AT.door.x, AT.sill.y + 0.5, AT.door.z).multiplyScalar(CM), face: V(0.1, 0, 1), reach: 4 };
  readonly solids = new Solids(); readonly room = new THREE.Group(); private look: Look; private eyeL: LampEye; private sky: Heaven; private built = false; private work: Generator<void, void>; cat!: Cat; base!: Model; override eye = 0.95;
  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); this.room.scale.setScalar(CM); this.group.add(this.room); this.glow.setRGB(0.3, 0.26, 0.22);
    const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; drawInk(cv.getContext('2d')!); const ink = this.keep(new THREE.CanvasTexture(cv)); ink.colorSpace = THREE.SRGBColorSpace; ink.anisotropy = 8;
    this.look = this.keep(new Look(c.world, c.world.self, false, CM, ink)); this.eyeL = this.keep(new LampEye(c.world, this.look)); this.sky = new Heaven(this, 'float n = d.y; return mix(vec3(0.02,0.03,0.07), vec3(0.05,0.08,0.16), smoothstep(-0.6,0.8,n));'); this.work = this.make();
  }
  private *make(): Generator<void, void> { const k = new Kit(this.solids); yield* kitchen(k); this.base = this.keep(new Model(k, this.look, this.room, this.eyeL)); yield; const g = yield* catSkin(this.c.world.quality === 'low'); this.cat = this.keep(new Cat(this.look, this.eyeL, g, this.room, this.c.world.quality === 'low' ? 9 : 14)); this.room.add(this.cat.group); this.built = true; }
  override get ready() { return this.built; }
  override update(dt: number, c: StrangeCtx) { const t0 = performance.now(); while (!this.built && performance.now() - t0 < 6) if (this.work.next().done) break; this.sky.follow(this, c.cam, c.time); this.look.u.uTime.value = c.time; if (!this.built) return; this.cat.update(dt); this.eyeL.render(); }
  override floor(p: V3) { return this.solids.floor(p); }
  override ceiling(p: V3) { return this.solids.ceiling(p); }
  override collide(p: V3, r: number) { this.solids.collide(p, r); }
  override blocked(p: V3) { return this.solids.inside(p); }
}
