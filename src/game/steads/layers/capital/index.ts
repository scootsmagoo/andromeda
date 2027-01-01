import type { PlanetBody } from '../../../../render/planet';
import { fetchKits } from '../../../capital';
import type { Ctx, Layer } from '../../../field';
import { Many } from '../../many';
import type { WorldLayer } from '../../kit';

/** What goes on in the streets of Venar Prime, ward by ward: the layer of each folder in game/capital that has one. */
class Capital extends Many {
  private on: Layer[] = []; private gone = false;
  constructor(b: PlanetBody, c: Ctx) { super(); void fetchKits().then((l) => { if (!this.gone) this.on = l.flatMap((k) => (k.layer ? [k.layer(b, c)] : [])); }); }
  protected all() { return this.on; }
  update(dt: number, c: Ctx) { for (const l of this.on) l.update(dt, c); }
  listed() { return this.on.flatMap((l) => [...(l.listed?.() ?? [])]); }
  dispose() { this.gone = true; for (const l of this.on) l.dispose(); this.on = []; }
}
export default { suits: (d) => !!d.prime, make: (b, c) => new Capital(b, c) } satisfies WorldLayer;
