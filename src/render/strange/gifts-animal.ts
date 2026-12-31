import * as THREE from 'three';
import type { World } from '../world';
import { Beast, LONG as WHOLE, NODES, bodyForm, eyeAt } from './animal-body';
import { Prop, V } from './gifts';

/** The Long Animal, come when it was called: the same one, drawn in a little so that it fits in the sky. Nose at 0, tail at `LONG`. */
export const LONG = 6400;
const SIZE = LONG / WHOLE, FAT = 1.35;
type V3 = THREE.Vector3;
const EYES = [eyeAt(1), eyeAt(-1)] as const, a = V(), b = V(), q1 = new THREE.Quaternion();

export class Leviathan extends Prop {
  private beast: Beast;
  private constructor(world: World, f: { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry }) { super(world); this.beast = this.keep(new Beast(world, world.lit, f, SIZE, FAT)); this.solid.add(this.beast.group); }
  /** Its body takes a moment to make the first time, a slice at a time, so that no picture waits for it. */
  static async make(world: World): Promise<Leviathan> { const g = bodyForm(); for (;;) { const r = g.next(); if (r.done) return new Leviathan(world, r.value); await new Promise((go) => setTimeout(go, 0)); } }
  /** Lays the back along a way, head at `head` metres along it. `sway` metres it swims up and down by at the tail. */
  lay(way: (l: number, out: V3) => V3, head: number, stroke: number, up: V3, sway: number) { for (let i = 0; i < NODES; i++) { const u = i / (NODES - 1); way(head - u * LONG, this.beast.at[i]!).addScaledVector(up, Math.sin(stroke - u * 7.5) * sway * (0.06 + u ** 1.5)); } }
  /** `anchor` system space; the spine is measured from it. `look` too is from there: whoever it is looking at. `light` 0 to 1 brings it out of the dark. Call after `lay`. */
  pose(anchor: V3, up: V3, o: { jaw: number; flap: number; time: number; light: number; look: V3 | null; lid: number }) {
    const B = this.beast, m = B.mood; m.jaw = o.jaw; m.glow = o.light; m.pulse = 0.6 * o.light; m.front = (o.time * 5200) % (WHOLE * 1.4); m.joy = 0.35 * o.light; m.blink = o.lid; m.wide = o.look ? 0.75 : 0.3; B.flap = o.flap;
    B.settle(o.time, undefined, up); this.show(anchor, q1.identity());
    EYES.forEach((e, i) => { const s = i ? -1 : 1, g = B.gaze[i]!; if (o.look) B.unplace(o.look, b).sub(e).normalize(); else b.set(s, 0, -0.4).normalize(); if (b.x * s < 0.3) b.set(s, b.y * 0.4, -0.5).normalize(); g.copy(a.copy(g).lerp(b, 0.25)).normalize(); });
  }
}
