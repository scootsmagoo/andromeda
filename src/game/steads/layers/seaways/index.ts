import type * as THREE from 'three';
import { spend } from '../../../../core/spare';
import { Rng } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { chartSeas, type Seaways } from '../../../../universe/seaways';
import { peopled } from '../../../../universe/steads';
import type { Ctx, Layer } from '../../../field';
import type { WorldLayer } from '../../kit';
import { Fleet } from './fleet';

type V3 = THREE.Vector3;
/** Everything afloat on one world. */
export class SeaLife implements Layer {
  readonly fleet: Fleet; seas: Seaways | null = null; private chart: Generator<void, Seaways> | null = null; private c: Ctx;
  constructor(readonly body: PlanetBody, c: Ctx) { this.c = c; this.fleet = new Fleet(body, c, body.view.wave); void Rng; }
  update(dt: number, c: Ctx) {
    this.c = c; if (!this.seas) { const all = c.steads(); if (all.length) { const d = this.body, h = (v: V3) => d.terrain!.height(v.x, v.y, v.z); this.chart ??= chartSeas(d.def.seed, d.def.radius, h, all.filter((s) => s.kind === 'harbour').sort((a, b) => a.nth - b.nth)); spend(1.2, () => { const r = this.chart!.next(); if (r.done) this.seas = r.value; return !!r.done; }); } }
    this.fleet.update(dt, this.seas);
  }
  collide(p: V3, r: number) { this.fleet.collide(p, r); } floor(p: V3) { return this.fleet.floor(p); } ceiling(p: V3) { return this.fleet.ceiling(p); } blocked(p: V3) { return this.fleet.blocked(p); }
  dispose() { this.fleet.dispose(); void this.c; }
}
export default { suits: (d) => !!d.ocean && peopled(d) && d.type !== 'toxic', make: (b, c) => new SeaLife(b, c) } satisfies WorldLayer;
