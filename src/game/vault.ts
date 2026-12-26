import * as THREE from 'three';
import { ArchiveDeck } from '../render/archive';
import type { Breaker } from '../render/breaker';
import type { World } from '../render/world';
import type { Engine } from '../universe/breaker';
import type { Flight } from './flight';

const V = () => new THREE.Vector3();
/** How close a ship has to be before the door will take it, and how far out the last stretch begins, and what to leave between the ship and all the ironwork. */
const REACH = 60e3, OUT = 260, OFF = 210;

/** The way into a Quiet Engine, once it has been asked nicely. */
export class Vault {
  readonly deck: ArchiveDeck;
  inside = false;
  private at = V();
  private turn = new THREE.Quaternion();

  constructor(world: World, private body: Breaker, engine: Engine, private radius: number, clearance: number) {
    this.deck = new ArchiveDeck(world, { id: 'archive', name: engine.name, seed: engine.seed, ember: engine.ember, guestRadius: radius, guestClearance: clearance });
    this.settle();
    this.follow();
  }
  /** Finds a wide stretch of outer hull to come up to, and sinks the long room in behind it. */
  private settle() {
    const { radius } = this;
    const b = this.body, dock = this.deck.docks[0]!.pos, dir = V(), p = V();
    const side = V(), over = V();
    let best = Infinity;
    for (let i = 0; i < 90; i++) {
      const y = 0.75 - (1.5 * i) / 89, a = i * 2.39996, r = Math.sqrt(1 - y * y);
      dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
      side.set(0, 1, 0).cross(dir).normalize();
      over.copy(dir).cross(side);
      // In from outside until something is close, then see how much of a wall it is.
      let d = b.radius * 1.3;
      const gap = (x = 0, h = 0) => b.clearance(p.copy(dir).multiplyScalar(d).addScaledVector(side, x).addScaledVector(over, h).applyQuaternion(b.quat).add(b.pos));
      while (d > b.radius * 0.4 && gap() > radius + OFF) d -= Math.max(8, (gap() - radius - OFF + 10) * 0.7);
      let worst = d > b.radius * 0.4 ? 0 : 1e6;
      for (const r of [120, 300]) for (const [x, h] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) worst = Math.max(worst, Math.abs(gap(x, h) - gap()));
      if (worst >= best) continue;
      best = worst;
      this.turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(dir, V(), Math.abs(dir.y) > 0.9 ? V().set(1, 0, 0) : V().set(0, 1, 0)));
      this.at.copy(dir).multiplyScalar(d + 20).sub(p.copy(dock).applyQuaternion(this.turn));
    }
  }
  private follow() {
    this.deck.quat.copy(this.body.quat).multiply(this.turn);
    this.deck.pos.copy(this.at).applyQuaternion(this.body.quat).add(this.body.pos);
  }

  near(p: THREE.Vector3) { return this.body.gap(p) < REACH; }
  /** Takes the ship in. The first part happens in the dark. */
  dock(f: Flight) {
    const d = this.deck.docks[0]!;
    // Its petals will have moved since it first said yes.
    this.settle();
    this.follow();
    this.deck.toWorld(V().copy(d.pos).add(V().set(70, 24, OUT)), f.pos);
    f.quat.copy(this.deck.quat).multiply(d.quat);
    f.vel.set(0, 0, -20).applyQuaternion(f.quat);
    f.comeAlongside(this.deck, d);
  }
  enter() { this.inside = this.deck.inside = this.body.hollow = true; }
  leave() { this.inside = this.deck.inside = this.body.hollow = false; this.deck.visitor = null; }

  update(dt: number, time: number, cam: THREE.Vector3, feet: THREE.Vector3 | null) {
    this.follow();
    this.deck.visitor = this.inside ? feet : null;
    // While it is one of the places the game keeps up to date by itself, that will do.
    if (!this.inside) this.deck.update(dt, time, cam);
  }
  /** What there is to do here. Slabs are numbers. */
  thing(p: THREE.Vector3): number | 'cup' | 'lectern' | 'lock' | null {
    const d = this.deck, near = (q: { pos: THREE.Vector3 }, r: number) => q.pos.distanceTo(p) < r;
    if (near(d.lectern, 2.4)) return 'lectern';
    if (near(d.cup, 2)) return 'cup';
    const i = d.leaves.findIndex((q) => near(q, 2.3));
    return i >= 0 ? i : near(d.lock, 3) ? 'lock' : null;
  }
  dispose() { this.leave(); this.deck.dispose(); }
}
