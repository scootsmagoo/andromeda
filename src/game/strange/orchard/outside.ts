import * as THREE from 'three';
import type { Outside, StrangeCtx } from '../kit';
import { v, type V3 } from './plan';
import { HERE, grow, solidLimbs, type Tree } from './skeleton';
import { Airs, Glows, shared, type Shared } from './stuff';
import { wood, type WoodParts } from './wood';

/** The whole tree, from the ship. */
export class Whole implements Outside {
  ready = false; readonly enter = 'Land on the Doorstep'; readonly door: { pos: V3; reach: number };
  private group = new THREE.Group(); private fx = new THREE.Group(); private s: Shared; private glows: Glows; private parts: WoodParts | null = null; private work: Generator<void, void>; private solid: ((p: V3) => number) | null = null; private airs: Airs; private q = v(); private last = v(NaN); private said = 1e9;
  constructor(private c: StrangeCtx, private at: V3) {
    const w = c.world; this.door = { pos: at.clone().add(HERE), reach: 420 }; this.s = shared(w); this.s.uSun.value.setRGB(1, 0.98, 0.94); this.glows = new Glows(w, this.s, 1400); this.airs = new Airs(w, this.s, 1); this.airs.set(0, HERE, 13, [0.3, 0.52, 1], 1, 0.16); this.fx.add(this.glows.mesh, this.airs.mesh); w.scene.add(this.group); w.fx.add(this.fx); this.group.visible = this.fx.visible = false; this.work = this.build();
  }
  private *build(): Generator<void, void> {
    const T: Tree = yield* grow(); this.parts = yield* wood(T, this.c.world, this.c.world.lit, this.s, v(), this.glows, { near: 60 }); this.group.add(this.parts.group); this.solid = yield* solidLimbs(T);
    // Light caught in the crown, and a lantern where there is somewhere to land.
    for (const [x, y, z, r, k] of [[0, 900, 0, 2300, 0.05], [700, 700, 700, 1300, 0.045], [-800, 1100, -200, 1300, 0.04], [200, 1500, -700, 1200, 0.04], [0, -900, 0, 1500, 0.02]] as const) this.glows.add(v(x, y, z), r, [1, 0.7, 0.42], k);
    this.glows.add(HERE.clone().add(v(0, 16, 0)), 60, [1, 0.82, 0.45], 3, 1); this.ready = true; this.group.visible = this.fx.visible = true;
  }
  update(_dt: number, c: StrangeCtx) {
    if (!this.ready) { const t = performance.now(); while (performance.now() - t < 5) if (this.work.next().done) break; }
    const w = c.world; this.group.position.copy(this.at).sub(w.camPos); this.fx.position.copy(this.group.position); this.s.uT.value = c.time % 3600; this.s.uS.value.copy(w.nearest.sunDir);
  }
  gap(p: V3) { if (!this.solid) return this.said; if (this.last.distanceToSquared(p) < 1e-6) return this.said; this.last.copy(p); const l = this.q.copy(p).sub(this.at); return (this.said = l.length() > 3600 ? l.length() - 3300 : this.solid(l)); }
  dispose() { const w = this.c.world; w.scene.remove(this.group); w.fx.remove(this.fx); this.glows.dispose(); this.airs.dispose(); if (this.parts) for (const b of this.parts.bin) b.dispose(); this.work.return(); }
}
