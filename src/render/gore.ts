import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { Limb } from '../game/gore';
import type { Crowd } from './crowd';
import type { Ground } from './figures';
import { Tracers } from './tracers';

/**
 * Between a crowd that can come apart and the tracers that make the mess: what runs out of whom, for how long, and who
 * walks it about the place afterwards. The two may keep different axes; `to` and `way` turn the crowd's into the tracers'.
 */
interface Open { row: number; limb: Limb; t: number; rgb: Rgb; key: object }
const BEAT = 7.6, LAST = 5;
const a = new THREE.Vector3(), b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Gore {
  private open: Open[] = [];
  private seen = new WeakSet<object>();
  private trail = new WeakMap<object, number>();
  /** A piece landed: where, in the tracers' axes, and how hard. */
  onFlop: (at: THREE.Vector3, speed: number) => void = () => {};
  constructor(private crowd: Crowd, private T: Tracers, private to: (p: THREE.Vector3) => THREE.Vector3 = (p) => p, private way: (d: THREE.Vector3) => THREE.Vector3 = (d) => d) {}

  /** For a crowd that shares the tracers' axes. */
  static floor(floor: (x: number, y: number, z: number) => number | null, wall: Ground['wall'], gravity = 9.8): Ground {
    return { up: UP, gravity, alt: (p) => p.y - (floor(p.x, p.y + 0.3, p.z) ?? -1e3), wall };
  }

  /** `vel` in the crowd's axes. */
  sever(key: object, slot: number, limb: Limb, vel: THREE.Vector3, rgb: Rgb, burst: boolean): boolean {
    if (!Tracers.gore || slot < 0 || !this.crowd.stump(slot, limb, a, b)) return false;
    const at = this.to(a.clone()), out = this.way(b.clone()), dir = this.way(vel.clone()).normalize();
    if (!this.crowd.sever(slot, limb, vel, rgb, burst)) return false;
    this.open.push({ row: slot, limb, t: 0, rgb, key });
    if (burst) { this.T.chunks(at.clone().addScaledVector(out, 0.12), dir.add(out).multiplyScalar(0.6), 20, 1.2, rgb); this.T.bleed(at.addScaledVector(out, 0.1), this.way(vel.clone()).normalize(), 1, rgb); }
    else { this.T.chunks(at, dir, limb.startsWith('leg') || limb.startsWith('arm') ? 7 : 4, 0.8, rgb); this.T.bleed(at, dir, 0.7, rgb); }
    return true;
  }
  /** Whoever was in a slot is gone from it. */
  close(key: object) { this.open = this.open.filter((o) => o.key !== key); }

  update(dt: number) {
    for (const o of this.open) {
      o.t += dt;
      const k = Math.max(0, 1 - o.t / LAST), beat = 0.35 + 0.65 * Math.max(0, Math.sin(o.t * BEAT * (0.6 + 0.4 * k))) ** 2;
      if (this.crowd.stump(o.row, o.limb, a, b)) this.T.spurt(this.to(a), this.way(b), k * beat * (o.limb === 'head' ? 1 : o.limb.startsWith('leg') || o.limb.startsWith('arm') ? 0.85 : 0.6), dt, o.rgb);
    }
    if (this.open.length && this.open[0]!.t > LAST) this.open = this.open.filter((o) => o.t < LAST);
    for (const p of this.crowd.pieces) {
      if (p.still > 0.6) continue;
      if (p.t < 1.4) { this.to(a.copy(p.a)); this.T.spurt(a, this.way(b.copy(p.a).sub(p.b).normalize()), 0.3 * (1 - p.t / 1.4), dt, p.rgb); }
      if (p.knock < 1.2) continue;
      this.to(a.copy(p.a));
      this.onFlop(a, p.knock);
      const low = this.T.floor(a.x, a.y + 0.2, a.z);
      if (low !== null && a.y - low < 0.4) { a.y = low; this.T.stain(a, UP, 0.07 + 0.03 * Math.min(p.knock, 6), p.rgb, 1); if (!this.seen.has(p)) { this.seen.add(p); this.T.stain(a, UP, 0.24, p.rgb, 0.3, 5); } }
    }
  }
  /** One foot down, `left` or right, for somebody who may have walked through something. Tracers' axes. */
  tread(who: object, feet: THREE.Vector3, face: THREE.Vector3, left: boolean) {
    const rgb = this.T.puddle(feet.x, feet.y, feet.z);
    let wet = this.trail.get(who) ?? 0;
    if (rgb) { wet = 1; this.ink = rgb; }
    if (wet < 0.08) return;
    const s = left ? -1 : 1, low = this.T.floor(feet.x, feet.y + 0.3, feet.z);
    if (low === null) return;
    // Heel, and then the rest of it.
    for (const [f, r] of [[-0.07, 0.036], [0.06, 0.05]] as const) this.T.stain(a.set(feet.x + face.x * f - face.z * 0.1 * s, low, feet.z + face.z * f + face.x * 0.1 * s), UP, r * (0.6 + 0.4 * wet) * 1.35, this.ink, wet > 0.5 ? 0 : 0.7);
    this.trail.set(who, wet * 0.8);
  }
  private ink: readonly [number, number, number] = [0.12, 0.004, 0.004];
}
