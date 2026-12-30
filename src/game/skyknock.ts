import * as THREE from 'three';
import { clamp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { Ground } from '../render/life-ground';
import type { Life } from '../render/life';

/** Flying into something that was already up there, or standing in the way with its head at that height. A bird is a thump and some feathers; something three hundred metres long is a wall that minds. Planet axes throughout. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), n = V();
/** Metres of radius below which it gives way to a ship and not the other way round. */
export const LIGHT = 2.6;
export interface Bump { /** Off it, unit. */ n: V3; at: V3; deep: number; /** 0 nothing to a ship, 1 a hillside. */ mass: number; name: string; dead: boolean }
/** Whose sky it is, and what the wildlife layer has seen the hull run into on the ground since anybody asked. */
export const SKY: { life: Life | null; body: PlanetBody | null; blows: { n: V3; at: V3; v: number; heavy: number }[]; news: { name: string; dead: boolean; big: boolean } | null } = { life: null, body: null, blows: [], news: null };

/** Nearest point of a line to a ball: how far in, and which way out. */
export function into(p: V3, f: V3 | null, half: number, r: number, at: V3, ball: number, out: V3): number {
  a.copy(at).sub(p); if (f && half > 0) { const k = clamp(a.dot(f), -half, half); a.addScaledVector(f, -k); r *= Math.sqrt(1 - 0.72 * (k / half) ** 2); } const d = a.length(), deep = r + ball - d; if (deep > 0) out.copy(a).divideScalar(d || 1); return deep;
}
export class SkyKnock {
  private last = new WeakMap<object, number>(); private t = 0;
  /** Everything the hull is in, now that it is here. Each bird once; a giant for as long as it lasts. */
  touch(B: PlanetBody, balls: readonly { p: V3; r: number }[], vel: V3, R: number, dt: number, met: (b: Bump) => void) {
    const L = SKY.life; this.t += dt; if (!L || SKY.body !== B || !L.everyone.length) return; const mid = balls[1]!.p, v = vel.length(), reach = R + v * dt + 2;
    for (const s of L.everyone) { if (s instanceof Ground) continue; s.bodies((p, f, half, r, hurt, who) => {
      if (p.distanceToSquared(mid) > (reach + half + r) ** 2) return; let deep = 0; const at = V();
      // The way it has come this frame as well, or a fast one would be through a gull before anybody noticed.
      const back = Math.min(3, Math.ceil((v * dt) / Math.max(3, r + R * 0.3))); for (const o of balls) for (let k = 0; k < back || k < 1; k++) { b.copy(o.p).addScaledVector(vel, (-dt * k) / Math.max(1, back)); const q = into(p, f, half, r, b, o.r, a2); if (q > deep) { deep = q; n.copy(a2); at.copy(b).addScaledVector(a2, -o.r); } }
      if (deep <= 0) return; const big = r > LIGHT, was = this.last.get(who) ?? -9, fresh = this.t - was > (big ? 0.7 : 5); if (!big && !fresh) return; if (fresh) this.last.set(who, this.t);
      const closing = Math.max(0, -vel.dot(n)), w = fresh && v > 4 ? hurt(big ? closing * 1.5 : 400 * saturate(v / 25), b.copy(vel).normalize().clone(), at) : null; if (w) SKY.news = { name: w.name, dead: w.down, big };
      met({ n: n.clone(), at, deep: Math.min(deep, 4), mass: big ? saturate((r * r * Math.max(r, half)) / 900) : 0, name: w?.name ?? '', dead: !!w?.down });
    }); }
  }
}
const a2 = V();
