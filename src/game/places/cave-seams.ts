import * as THREE from 'three';
import type { CaveDeck, Dug } from '../../render/cave-deck';
import { paintOf } from '../../render/lodebed';
import { hash32 } from '../../core/rng';
import { lodeOf, type LodeForm } from '../../universe/lodes';
import type { Act, Ctx } from '../field';
import type { Quarry } from '../munitions';
import { Workings, inRoom, turnOf, type Lode } from '../workings';

/** Things in a wall worth having: somewhere to stand, something to cut or shoot at, and a word when one is gone. */
export interface Mining { acts(feet: THREE.Vector3): Act[]; readonly quarry: Quarry; update(dt: number): void; dispose(): void }

const GLASS = ['lumen', 'frost', 'voidglass', 'sulphur'];
/** The same rock and the same cutter as up on the ground, only smaller, and growing out of whatever is nearest. */
export class Seams implements Mining {
  private works: Workings;
  private all: { id: string; lode: Lode }[] = [];
  constructor(private c: Ctx, deck: CaveDeck, dug: Dug, gone: (id: string) => boolean, private done: (id: string) => void) {
    const paint = paintOf(c.world.nearest.def), rock = dug.dress.look.rock;
    // Cave rock, not whatever is lying about on top.
    this.works = new Workings(c, inRoom(c, deck), { ...paint, rock });
    for (const s of dug.dress.spots) {
      if ((s.kind !== 'ore' && s.kind !== 'crystal') || gone(s.id)) continue;
      const seed = hash32(dug.cave.plan.seed, s.id.length, s.pos.x * 100), form: LodeForm = s.kind === 'crystal' || GLASS.includes(s.item!) ? 'crystal' : seed & 1 ? 'nodule' : 'vein', k = lodeOf(seed, s.item!, form);
      this.all.push({ id: s.id, lode: this.works.add({ ...k, id: s.id, units: Math.max(3, Math.round(k.units * 0.6)), size: s.size * 0.5 }, s.pos, turnOf(s.up, (seed % 628) / 100)) });
    }
    deck.more = (p, r) => this.works.collide(p, r);
  }
  acts(feet: THREE.Vector3) { return this.works.acts(feet); }
  get quarry() { return this.works.quarry; }
  update(dt: number) {
    this.works.update(dt, this.c);
    this.all = this.all.filter((q) => { if (!q.lode.done) return true; this.done(q.id); return false; });
  }
  /** Leaving with most of one counts as having had it. */
  dispose() { for (const { id, lode } of this.all) if (lode.left < lode.hp.length / 2) this.done(id); this.works.dispose(); }
}
