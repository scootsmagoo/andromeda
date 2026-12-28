import * as THREE from 'three';
import { saturate } from '../core/math';
import type { Tracers } from '../render/tracers';
import type { Brood } from './brood';
import type { Act, Ctx } from './field';
import type { Quarry, Target } from './munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V();
export interface EggSpot { id: string; pos: V3; size: number; den: number }
interface Clutch { spot: EggSpot; slot: number; hp: number; warm: number; mark: Target }

/** Clutches lying about. They can tell when somebody is standing over them, and can be robbed by those who are quick or quiet. */
export class Eggs {
  private all: Clutch[] = [];
  /** One slot of `mesh` a clutch, in the lair's own axes. */
  constructor(private c: Ctx, spots: readonly EggSpot[], readonly mesh: THREE.InstancedMesh, private T: Tracers, private brood: Brood, private gone: (id: string) => void) {
    spots.forEach((spot, slot) => { const e: Clutch = { spot, slot, hp: 26, warm: 0, mark: null! }; e.mark = { key: e, mid: spot.pos.clone().setY(spot.pos.y + 0.25), r: 0.45 * spot.size, dead: true, blow: (b) => { if (e.hp <= 0 || b.how === 'pull' || b.how === 'lift') return; e.hp -= b.damage; T.bleed(b.at, b.dir, 0.4, [0.5, 0.3, 0.05]); c.audio.splat(0.6); if (e.hp <= 0) this.smash(e); } }; this.all.push(e); this.set(e, 1); });
    mesh.frustumCulled = false;
  }
  private set(e: Clutch, k: number) { this.mesh.setMatrixAt(e.slot, M.compose(e.spot.pos, Q.setFromAxisAngle(UP, e.slot * 2.4), S.setScalar(e.spot.size * k))); this.mesh.instanceMatrix.needsUpdate = true; }
  /** Gives up what was in it, dead or alive. */
  private smash(e: Clutch, alive = 0) {
    const p = e.mark.mid; e.hp = 0; this.T.mince(p, UP, [0.5, 0.26, 0.04], 0.6); this.T.dust(p, UP, 0.5); this.c.audio.splat(0.9); this.all.splice(this.all.indexOf(e), 1); this.set(e, 0); this.gone(e.spot.id);
    for (let i = 0; i < alive; i++) { const a = i * 2.4 + e.slot; this.brood.hatch(p.clone().add(V(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3)), `h${e.spot.id}-${i}`, e.spot.den, V(Math.cos(a) * 1.6, 3, Math.sin(a) * 1.6)); }
  }
  /** `feet` in the lair's axes. */
  update(dt: number, feet: V3, speed: number) {
    for (const e of this.all) { const l = e.spot.pos.distanceTo(feet), was = e.warm; e.warm = l < 3 ? e.warm + dt * (1 + speed * 0.3) : Math.max(0, e.warm - dt * 0.5); if (e.warm > 0 || was > 0) this.set(e, 1 + 0.05 * saturate(e.warm) * Math.sin(this.c.time * 14)); if (e.warm > 4.5) { this.smash(e, 2); break; } }
  }
  acts(feet: V3, out: (p: V3) => V3 = (p) => p): Act[] {
    return this.all.filter((e) => e.spot.pos.distanceTo(feet) < 2.4).map((e) => ({ key: e.spot.id, pos: out(e.spot.pos), reach: 2.2, label: 'Lift one out, gently', hold: 1.6, do: () => { this.c.pack.add('egg', 1); const woke = Math.random() < 0.4; this.smash(e, woke ? 1 : 0); this.c.say('Empty egg', woke ? 'That one was. Its neighbour was not' : 'Nobody woke up'); } }));
  }
  readonly quarry: Quarry = {
    line: (f, d, m) => { let best = m, got: Clutch | null = null; for (const e of this.all) { const v = S.copy(e.mark.mid).sub(f), t = v.dot(d), h = e.mark.r ** 2 - (v.lengthSq() - t * t); if (h > 0 && t > 0 && t - Math.sqrt(h) < best) { best = Math.max(0, t - Math.sqrt(h)); got = e; } } return got ? { d: best, head: false, t: got.mark } : null; },
    near: (at, r, out) => { for (const e of this.all) if (e.mark.mid.distanceTo(at) < r + e.mark.r) out.push(e.mark); },
  };
}
/** Several lots of things to shoot at, as one. */
export const together = (...q: readonly Quarry[]): Quarry => ({
  line: (f, d, m) => { let best: ReturnType<Quarry['line']> = null; for (const x of q) { const h = x.line(f, d, best?.d ?? m); if (h && h.d < (best?.d ?? m)) best = h; } return best; },
  near: (at, r, out) => { for (const x of q) x.near(at, r, out); },
  noise: (at, loud) => { for (const x of q) x.noise?.(at, loud); },
});
