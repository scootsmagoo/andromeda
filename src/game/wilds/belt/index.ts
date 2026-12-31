import * as THREE from 'three';
import { BeltField } from '../../../render/wilds/belt-field';
import { KINDS, kindOf } from '../../../render/wilds/belt-shape';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
class Shoals implements Wonder {
  f: BeltField; private l = new THREE.Vector3();
  constructor(private c: WildCtx) { const k = /[?&]belt=(\w+)/.exec(location.search)?.[1]; this.f = new BeltField(c.world, c.at, KINDS.find((q) => q === k) ?? kindOf(c.spot.seed, false), c.spot.seed, c.here); }
  get ready() { return this.f.ready; }
  update(dt: number, c: WildCtx) { const f = this.f; f.ship.copy(c.here).sub(c.at); f.shipV.copy(c.flight.vel); f.nose.set(0, 0, -1).applyQuaternion(c.flight.quat); f.shipR = c.me.radius; f.update(dt, () => {}); }
  gap(p: THREE.Vector3) { const l = this.l.copy(p).sub(this.c.at); return l.lengthSq() > 8e4 ** 2 ? 1e5 : this.f.gap(l.x, l.y, l.z); }
  limit() { return 900; }
  dispose() { this.f.dispose(); }
}
export default ((c) => new Shoals(c)) satisfies WonderMaker;
