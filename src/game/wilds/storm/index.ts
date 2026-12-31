import * as THREE from 'three';
import { spend } from '../../../core/spare';
import { hash32 } from '../../../core/rng';
import { Cloud, LOOKS, PALETTES, pack } from '../../../render/wilds/storm-cloud';
import { Shape } from '../../../render/wilds/storm-field';
import type { WildCtx, Wonder, WonderMaker } from '../kit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
class Storm implements Wonder {
  ready = false; readonly shape: Shape; cloud: Cloud | null = null; private turn = new THREE.Quaternion(); private work: Generator<void> | null;
  constructor(private c: WildCtx) {
    const w = c.world, seed = c.spot.seed, b = w.planets.find((p) => p.def.id === c.spot.planet) ?? w.planets[0]!, r = hash32(seed, 5) >>> 0;
    this.turn.setFromEuler(new THREE.Euler(((r % 100) / 100 - 0.5) * 0.3, 0, (((r >> 8) % 100) / 100 - 0.5) * 0.3)); const back = this.turn.clone().invert(), out = V().copy(c.at).sub(b.pos).applyQuaternion(back), sun = V().copy(w.star.group.position).add(w.camPos).sub(c.at).normalize().applyQuaternion(back);
    this.shape = new Shape(seed, Math.atan2(out.z, out.x), sun, (w.tex.volume.image as { data: Uint8Array }).data, LOOKS[w.tier].fine); this.work = this.make(sun);
  }
  private *make(sun: THREE.Vector3) { yield* this.shape.build(); const s = this.shape, out = new Uint16Array(s.s.length * 4); yield* pack(s, out); const w = this.c.world; const cl = new Cloud(w, s, PALETTES[this.c.spot.seed % PALETTES.length]!, sun, new THREE.Color(...w.sys.star.color), this.turn, this.c.at, out); this.cloud = cl; void cl.ready().then(() => { if (this.cloud) { cl.show(); this.ready = true; } }); }
  update() { if (this.work && spend(5, () => !!this.work!.next().done)) this.work = null; }
  dispose() { this.cloud?.dispose(); this.cloud = null; }
}
export default ((c) => new Storm(c)) satisfies WonderMaker;
