import type * as THREE from 'three';
import { damp } from '../../../core/math';
import { LOCK, type LockPlan } from '../../../universe/moonbase';
import type { Box } from '../../../universe/solids';
import type { Audio } from '../../audio';

/** How long a lock takes to change its air. Long enough to be a thing that happens, short enough not to be a thing that is waited for. */
const CYCLE = 2.3;
/** Two doors, one of them open at most. Nobody presses anything: it sees who is coming. */
export class Lock {
  /** Which door is open, or is to be. */ side: 'in' | 'out' = 'out'; /** Seconds of changing air left. */ left = 0;
  private open = [0, 1]; private rest = false; private ask: 'in' | 'out' | null = null; readonly boxes: Box[];
  constructor(readonly plan: LockPlan, private leaves: readonly [THREE.Object3D, THREE.Object3D]) {
    const at = (v: number): Box => ({ x: plan.x + Math.sin(plan.a) * v, z: plan.z + Math.cos(plan.a) * v, r: plan.a, hx: LOCK.hx + 0.1, hz: 0.12, y0: plan.y - 0.5, y1: plan.y + LOCK.h }); this.boxes = [at(0.32), at(LOCK.long - 0.16)];
  }
  /** Into the lock's own axes: across, and along from the room to the outside. */
  local(x: number, z: number): [number, number] { const s = Math.sin(this.plan.a), c = Math.cos(this.plan.a), a = x - this.plan.x, b = z - this.plan.z; return [a * c - b * s, a * s + b * c]; }
  /** What is shut just now. */
  get shut(): Box[] { return this.boxes.filter((_, i) => this.open[i]! < 0.75); }
  isOpen(side: 'in' | 'out') { return this.open[side === 'in' ? 0 : 1]! > 0.75; }
  inside(x: number, y: number, z: number, edge = 0.95) { const [u, v] = this.local(x, z); return Math.abs(u) < LOCK.hx + 0.2 && v > edge && v < LOCK.long - edge && Math.abs(y - this.plan.y) < 1.8; }
  /** Somebody who is not the player would like a door. */
  want(side: 'in' | 'out') { this.ask ??= side; }
  private cycle(to: 'in' | 'out', A: Audio, near: number) { this.side = to; this.left = CYCLE; if (near > 0.1) { A.close(0.5 * near); A.spout(1, 0.35 * near); } }
  /** `me` is where the player's feet are, or null. True in the one frame that the air has come or gone round them. */
  update(dt: number, me: THREE.Vector3 | null, A: Audio, near: number): boolean {
    let done = false; const p = this.plan, [u, v] = me ? this.local(me.x, me.z) : [99, 99], level = !!me && Math.abs(me.y - p.y) < 3.2, within = !!me && this.inside(me.x, me.y, me.z);
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { done = within; if (near > 0.1) { A.lid(0.5, false); A.chime(this.side === 'in' ? 69 : 64, 0.35 * near, 0.6); } } }
    else {
      const close = level && Math.abs(u) < 2.4, chamber = level && Math.abs(u) < LOCK.hx + 0.25 && v > 0.2 && v < LOCK.long;
      if (!chamber) this.rest = false;
      if (within && !this.rest) { this.rest = true; this.cycle(this.side === 'in' ? 'out' : 'in', A, near); }
      // Changed their mind, and standing with their nose to the other door.
      else if (within && this.rest && (this.side === 'out' ? v < 1.25 : v > LOCK.long - 1.25)) this.cycle(this.side === 'in' ? 'out' : 'in', A, near);
      else if (!chamber && close && v > -3 && v <= 0.2 && this.side === 'out') this.cycle('in', A, near);
      else if (!chamber && close && v >= LOCK.long && v < LOCK.long + 4.5 && this.side === 'in') this.cycle('out', A, near);
      else if (this.ask && !chamber && !(close && v > -3 && v < LOCK.long + 4.5) && this.ask !== this.side) this.cycle(this.ask, A, near);
      this.ask = null;
    }
    for (const i of [0, 1]) { const to = this.left <= 0 && (this.side === 'in') === (i === 0) ? 1 : 0; this.open[i]! += (to - this.open[i]!) * damp(to ? 6 : 11, dt); this.leaves[i]!.position.y = p.y + this.open[i]! * (LOCK.h - 0.28); } return done;
  }
}
