import * as THREE from 'three';
import type { Deck } from './flagship';
import type { Dock } from './station';
import { Floating } from './stationkit';
import type { World } from './world';

export interface RoomHit { d: number; normal: THREE.Vector3 }
/**
 * Somewhere under a roof that is reached on foot: a cave, a vault, a bunker. Its own axes, metres, +Y up. Everything drawn goes
 * into `group` (lit, shadowed) or `fx` (see-through, added over the picture); both follow the room about, so what is in them
 * is placed in the room's axes. Light it with `world.self`: under a roof that is nothing but `glow`, plus lamps of your own.
 *
 * Whoever makes one says where the floor, the roof and the walls are. That also makes it an `Arena`, so a `Firefight` can be held in it.
 */
export abstract class RoomDeck implements Deck {
  readonly def: Deck['def'];
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly side = 1;
  readonly offset = new THREE.Vector3();
  readonly docks: Dock[] = [];
  readonly slots: Dock[] = [];
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  readonly approach = new THREE.Vector3(0, 0, 100);
  readonly walks: { pos: THREE.Vector3; dir: THREE.Vector3; length: number }[] = [];
  guest: THREE.Vector3 | null = null;
  /** Light with no particular place it comes from. */
  readonly glow = new THREE.Color(0.1, 0.1, 0.11);
  readonly group: Floating;
  readonly fx: Floating;
  /** Whoever comes in stands here, looking along `face`; going back to it is the way out. */
  abstract readonly door: { pos: THREE.Vector3; face: THREE.Vector3 };
  private inv = new THREE.Quaternion();

  constructor(protected world: World, o: { id: string; name: string; seed: number }, readonly radius: number) {
    this.def = { id: o.id, name: o.name, kind: 'flagship', faction: -1, seed: o.seed, planet: 0, pos: [0, 0, 0], radius };
    this.group = new Floating(world, this.pos);
    this.fx = new Floating(world, this.pos);
    this.group.visible = this.fx.visible = false;
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }
  /** True once there is something to see. */
  abstract get ready(): boolean;
  /** Highest floor at or just above `y`, or null over nothing. */
  abstract floor(x: number, y: number, z: number): number | null;
  abstract ceiling(x: number, y: number, z: number): number;
  abstract collide(p: THREE.Vector3, r: number): void;
  /** First wall, floor or roof along a unit vector. */
  abstract ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null;
  sight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const d = a.distanceTo(b);
    return d < 0.05 || !this.ray(a, b.clone().sub(a).divideScalar(d), d - 0.05);
  }
  toLocal(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).sub(this.pos).applyQuaternion(this.inv.copy(this.quat).invert()); }
  toWorld(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  clearance() { return 1e6; }
  sheltered(_p: THREE.Vector3) { return true; }
  /** Every frame while somebody is inside, after `pos` and `quat` are set. Call `super.update` first. */
  update(_dt: number, _time: number, _cam: THREE.Vector3) {
    this.group.visible = this.fx.visible = this.ready;
    this.group.quaternion.copy(this.quat);
    this.fx.quaternion.copy(this.quat);
  }
  dispose() {
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
  }
}
