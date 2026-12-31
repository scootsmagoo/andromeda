import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { Phantoms, dart } from '../../../render/wilds/ghost-fleet';
import type { Foe } from '../../combat';
import { lookQuat } from '../../flight';
import type { WildCtx } from '../kit';

const V = () => new THREE.Vector3(), a = V(), b = V(), f = V(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const SIDE = 77;
interface Boy { foe: Foe; q: THREE.Quaternion; k: number; /** Seconds left of turning away. */ off: number; way: THREE.Vector3; gun: number; up: THREE.Vector3; lag: number }

/** The fighters out of her bays. The boys, he calls them. There has been nobody in them for two hundred years, and they are still rather good. */
export class Boys {
  readonly foes: Foe[]; private list: Boy[]; private look: Phantoms;
  constructor(c: WildCtx, n = 6) {
    this.look = new Phantoms(c.world, dart(), n);
    this.list = Array.from({ length: n }, (_, i) => ({ q: new THREE.Quaternion(), k: 0, off: 0, way: V(), gun: 1, up: V().copy(UP), lag: 0.6 + (i % 3) * 0.35, foe: { id: `wild:ghost-boy${i}`, name: 'Ghost fighter', kind: 'Fighter', pos: V(), vel: V(), radius: 15, side: SIDE, hull: 0, hullMax: 34, shield: 0, shieldMax: 0, hostile: true } }));
    this.foes = this.list.map((o) => o.foe); this.look.visible = false;
  }
  get up() { let n = 0; for (const o of this.list) if (o.foe.hull > 0) n++; return n; }
  /** One more away, from here, going that way. False if they are all out. */
  launch(p: THREE.Vector3, way: THREE.Vector3): boolean { const o = this.list.find((x) => x.foe.hull <= 0 && x.k <= 0); if (!o) return false; o.foe.hull = o.foe.hullMax; o.foe.pos.copy(p); o.foe.vel.copy(way).multiplyScalar(330); lookQuat(way, UP, o.q); o.way.copy(way); o.off = 1.1; o.k = 0.01; o.gun = 1.5; return true; }
  /** Home, all of them, at once. */
  recall() { for (const o of this.list) o.foe.hull = 0; }
  struck(foe: Foe, damage: number, c: WildCtx) { foe.hull = Math.max(0, foe.hull - damage); if (foe.hull <= 0) c.ord.blast(foe.pos, foe.vel, 13, 0.8); }
  update(dt: number, c: WildCtx, gap: (p: THREE.Vector3) => number) {
    let any = false; const me = c.me;
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i]!, F = o.foe, live = F.hull > 0; o.k = clamp(o.k + (live ? dt * 1.4 : -dt * 2.6), 0, 1); if (o.k <= 0) { this.look.set(i, F.pos, o.q, 0, 0); continue; } any = true;
      if (live && dt > 0) {
        o.off -= dt; o.gun -= dt; const d = a.copy(me.pos).addScaledVector(me.vel, o.lag).sub(F.pos).length(); a.divideScalar(Math.max(d, 1));
        if (o.off <= 0 && d < 340) { o.off = 2.2 + Math.random() * 1.6; o.way.copy(a).add(f.randomDirection().multiplyScalar(1.3)).normalize(); }
        if (o.off > 0) a.copy(o.way);
        // Not through their own ship.
        const g = gap(F.pos); if (g < 420) { b.copy(F.pos); b.y += 6; const gy = gap(b) - g; b.copy(F.pos); b.x += 6; const gx = gap(b) - g; b.copy(F.pos); b.z += 6; const gz = gap(b) - g; b.set(gx, gy, gz); if (b.lengthSq() > 0.01) a.addScaledVector(b.normalize(), 2.2 * (1 - g / 420)).normalize(); }
        f.copy(F.vel).normalize(); const w = f.angleTo(a), k = w > 1e-4 ? Math.min(1, (1.25 * dt) / w) : 0; b.copy(f).lerp(a, k).normalize(); o.up.lerp(f.subVectors(b, f).multiplyScalar(60).add(UP).normalize(), Math.min(1, dt * 3)).normalize(); F.vel.copy(b).multiplyScalar(o.off > 0 ? 470 : 390); F.pos.addScaledVector(F.vel, dt); lookQuat(b, o.up, q0); o.q.slerp(q0, Math.min(1, dt * 6));
        a.copy(me.pos).addScaledVector(me.vel, d / 1100).sub(F.pos).normalize(); if (o.off <= 0 && o.gun <= 0 && d < 1700 && c.flying && b.angleTo(a) < 0.16) { o.gun = 0.24 + (Math.random() < 0.22 ? 1.4 : 0); c.ord.fire({ by: F.id, side: SIDE, kind: 'pulse', css: '#5dffa0', pos: b.multiplyScalar(18).add(F.pos), vel: F.vel, dir: a.addScaledVector(f.randomDirection(), 0.016).normalize(), damage: 4, range: 2200, speed: 1100 }); }
      }
      this.look.set(i, F.pos, o.q, 1.25, 0.55 + 0.75 * o.k, live ? (1 - o.k) * 1.2 : o.k);
    }
    this.look.visible = any; if (any) this.look.flush(c.time);
  }
  dispose() { this.look.dispose(); }
}
