import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Sail } from '../../../render/wilds/mirrors-sail';
import { segGap } from '../../../render/wilds/mirrors-plan';
import type { Gear, GearCtx, GearWork } from '../kit';
import { Glass } from './sound';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), OPEN = 1.5, LASTS = 8, SHUT = 1.1, TICK = 0.14, PER = 260, LONG = 9000;
const a = V(), b = V(), d = V(), n = V();
/** The sunbeam: a mirror lets itself out far above, and a shaft of daylight comes down where the nose points. */
class Sunbeam implements GearWork {
  private sail: Sail; private snd: Glass; private at = V(); private home = V(); private aim = V(); private sun = V(); private up = V(); private side = V(); private t = 0; private reach = 1700; private tick = 0; private hum = 0; private spark = 0;
  constructor(c: GearCtx) { const q = c.flight.quat; this.at.copy(c.here); this.sun.copy(this.at).normalize().negate(); this.up.set(0, 1, 0).applyQuaternion(q); this.side.set(1, 0, 0).applyQuaternion(q); n.set(0, 0, -1).applyQuaternion(q); this.home.copy(n).multiplyScalar(7000).addScaledVector(this.up, 2500).addScaledVector(this.side, 2100); this.aim.copy(n).multiplyScalar(this.reach); this.sail = new Sail(c.world, this.at); this.snd = new Glass(c.audio); this.snd.bells(7, 0.15); this.snd.chord(0.5); }
  step(dt: number, c: GearCtx): boolean {
    if (dt <= 0) return true; this.t += dt; const t = this.t, open = smoothstep(0, OPEN, t) * (1 - smoothstep(OPEN + LASTS, OPEN + LASTS + SHUT, t)), on = smoothstep(OPEN - 0.25, OPEN + 0.15, t) * (1 - smoothstep(OPEN + LASTS - 0.3, OPEN + LASTS, t)); n.set(0, 0, -1).applyQuaternion(c.flight.quat); a.copy(c.here).sub(this.at);
    // It comes down as far off as whoever is nearest the nose, or else a good way ahead.
    let want = 1700, best = 0.3; for (const f of c.foes) { if (f.hull <= 0) continue; d.copy(f.pos).sub(c.here); const L = d.length(); if (L > 7000) continue; const w = d.angleTo(n); if (w < best) { best = w; want = Math.max(240, L); } }
    this.reach += (want - this.reach) * Math.min(1, dt * 6); b.copy(a).addScaledVector(n, this.reach); this.aim.lerp(b, Math.min(1, dt * 9)).addScaledVector(c.flight.vel, dt * 0.9); b.copy(a).addScaledVector(n, 7000).addScaledVector(this.up, 2500).addScaledVector(this.side, 2100); this.home.lerp(b, Math.min(1, dt * 0.55)).addScaledVector(c.flight.vel, dt); this.sail.draw(c.time, this.home, this.aim, this.sun, open, on, a);
    if (on > 0.5) {
      if ((this.hum -= dt) < 0) { this.hum = 0.34; this.snd.blade(1); } c.shake(dt * 0.5); d.subVectors(this.aim, this.home).normalize(); b.copy(this.aim).addScaledVector(d, LONG);
      if ((this.tick -= dt) < 0) { this.tick = TICK; for (const f of c.foes) { if (f.hull <= 0) continue; a.copy(f.pos).sub(this.at); if (segGap(a, this.home, b) < 95 + f.radius) { c.harm(f, PER * TICK, V().copy(f.pos)); this.snd.sizzle(1); if ((this.spark -= TICK) < 0) { this.spark = 0.3; c.ord.blast(V().copy(f.pos), f.vel, clamp(f.radius * 0.9, 10, 60), 0.8); } } } }
    }
    return t < OPEN + LASTS + SHUT;
  }
  left() { return clamp(1 - this.t / (OPEN + LASTS + SHUT), 0, 1); }
  /** Enter again: folds it away early. */
  again() { if (this.t < OPEN + LASTS) this.t = OPEN + LASTS; }
  end() { this.sail.dispose(); const s = this.snd; setTimeout(() => s.dispose(), 4000); }
}
export default { start(c) { return new Sunbeam(c); } } satisfies Gear;
