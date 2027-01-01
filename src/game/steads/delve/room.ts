import type { Ctx, Room, Act } from '../../field';
import { DelveDeck, type FloorKit } from '../../../render/steads/delvefloor';
import type * as THREE from 'three';
export class DelveRoom implements Room {
  readonly deck: DelveDeck; readonly lamp = { k: 0.1, wide: 0.8, decay: 0.9 };
  constructor(c: Ctx, readonly kit: FloorKit) { this.deck = new DelveDeck(c.world, kit, 'x', 'Delve', kit.plan.top); }
  update(dt: number, c: Ctx) { const r = this.deck.rays; r.begin(); this.deck.air(c.time, c.feet ?? this.deck.door.pos, dt); r.end(dt, c.time); this.kit.step(); }
  acts(_f: THREE.Vector3): Act[] { return []; }
  dispose() { this.deck.dispose(); }
}
