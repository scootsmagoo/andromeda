import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Mouth } from '../../../render/wilds/undertow-mouth';
import type { Gear, GearCtx, GearWork } from '../kit';
import { RiverSound } from './sound';

const V = () => new THREE.Vector3();
/** Metres ahead of the ship, metres between them, how wide each is, and seconds they stay open. */
const NEAR = 520, APART = 6000, WIDE = 95, LAST = 14;
/** Two holes and no distance between them. Whatever goes in at either comes out at the other, going as fast as it was: ship, shots and whoever is behind. */
class ShortCut implements GearWork {
  private a: Mouth; private b: Mouth; private t = 0; private rest = 0; private sound: RiverSound; private went = new Map<object, number>();
  constructor(c: GearCtx, p: THREE.Vector3, q: THREE.Vector3) {
    this.a = new Mouth(c.world, p, 1, 11, [0.10, 0.55, 0.95], true); this.b = new Mouth(c.world, q, 1, 23, [1.0, 0.46, 0.14], true); const star = c.world.sys.star; this.a.show(star, c.world.sys, [0.10, 0.55, 0.95]); this.b.show(star, c.world.sys, [1.0, 0.46, 0.14]); this.sound = new RiverSound(c.audio); this.sound.gulp();
  }
  /** Moves something going `v` out of the far side of the other hole, if it has gone in at one. */
  private cross(p: THREE.Vector3, v: THREE.Vector3, room: number): boolean {
    for (const [m, o] of [[this.a, this.b], [this.b, this.a]] as const) {
      d.copy(p).sub(m.pos); if (d.length() > WIDE + room) continue; const l = v.length(); if (l < 1 || d.dot(v) > 0) continue;
      e.copy(v).divideScalar(l); d.addScaledVector(e, -d.dot(e)).clampLength(0, WIDE * 0.6); p.copy(o.pos).add(d).addScaledVector(e, WIDE + room + 12); return true;
    }
    return false;
  }
  step(dt: number, c: GearCtx) {
    this.t += dt; this.rest -= dt; const k = smoothstep(0, 0.6, this.t) * (1 - smoothstep(LAST - 0.8, LAST, this.t)); for (const m of [this.a, this.b]) { m.radius = Math.max(1, WIDE * k); m.update(c.time); } if (k > 0.7) {
      const f = c.flight; if (c.flying && this.rest <= 0 && this.cross(f.pos, f.vel, 4)) { this.rest = 0.8; this.sound.splash(); c.shake(0.35); f.auto = false; }
      c.ord.through(this.a.pos, this.b.pos, WIDE); c.ord.through(this.b.pos, this.a.pos, WIDE);
      // Anything too big to fit goes round.
      for (const o of c.foes) { if (o.radius > WIDE * 0.7 || o.id.startsWith('wild:')) continue; const w = this.went.get(o) ?? -9; if (this.t - w < 1) continue; if (this.cross(o.pos, o.vel, 0)) { this.went.set(o, this.t); this.sound.whoosh(0.7, false); } }
    }
    return this.t < LAST;
  }
  left() { return clamp(1 - this.t / LAST, 0, 1); }
  /** Shots go in at it, so nothing stops them: see `through`. */
  end() { this.a.dispose(); this.b.dispose(); this.sound.hush(); }
}
const d = V(), e = V();
const gear: Gear = {
  start(c) {
    const f = c.flight, dir = V().set(0, 0, -1).applyQuaternion(f.quat), p = f.pos.clone().addScaledVector(dir, NEAR), q = V();
    // Not inside a world: as far as there is room for, and no nearer than is any use.
    const clear = (x: THREE.Vector3) => c.world.planets.every((b) => x.distanceTo(b.pos) > b.def.radius * 1.012 + 400); if (!clear(p)) return 'Too close to the ground. Climb higher or point the nose up';
    for (let far = APART; far >= 1500; far -= 500) if (clear(q.copy(p).addScaledVector(dir, far))) return new ShortCut(c, p, q); return 'No room for the far hole. Point the nose at open sky';
  },
};
export default gear;
