import * as THREE from 'three';
import { saturate } from '../core/math';
import type { Beast, Brood, Foe, Host } from './brood';
import type { Ctx } from './field';
import type { Comrade } from './firefight';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** The lair's axes against those of the fight and those of the player's feet. In a cave they are all the same. */
export interface Axes { feet(c: Ctx, out: V3): V3 | null; toFight(p: V3, out: V3): V3; fromFight(p: V3, out: V3): V3; toFeet(d: V3, out: V3): V3 }
export const SAME: Axes = { feet: (c, out) => (c.feet ? out.copy(c.feet) : null), toFight: (p, out) => out.copy(p), fromFight: (p, out) => out.copy(p), toFeet: (d, out) => out.copy(d) };

/** Stands between a brood and the game: who there is to bite, and what a bite does. */
export class Between implements Host {
  private me: Foe = { pos: V(), vel: V(), ally: null }; private pals = new Map<Comrade, Foe>(); private list: Foe[] = []; private was = V(); private told0 = -9;
  constructor(private c: Ctx, private axes: Axes, private lampOn: () => boolean, private onDead: (b: Beast) => void) {}
  /** Every frame, before the brood. */
  update(dt: number, brood: Brood) {
    const { c, axes, me } = this, f = c.armed.fight, p = axes.feet(c, V()); this.list.length = 0;
    if (!p) return void (f && (f.beasts.length = 0));
    if (dt > 1e-4) { const v = p.clone().sub(this.was).divideScalar(dt); if (v.length() < 25) me.vel.lerp(v, Math.min(1, dt * 10)); } this.was.copy(p); me.pos.copy(p); this.list.push(me);
    if (!f) return;
    for (const a of f.allies) { let q = this.pals.get(a); if (!q) this.pals.set(a, (q = { pos: V(), vel: V(), ally: a })); axes.fromFight(a.pos, q.pos); this.list.push(q); }
    brood.proxies(f.beasts, (x) => axes.toFight(x, V()));
  }
  foes() { return this.list; }
  lamp() { return this.lampOn(); }
  hurt(who: Foe, damage: number, from: V3, by: V3 | null) {
    const { c, axes } = this, f = c.armed.fight, at = axes.toFight(from, V());
    if (who.ally) { f?.maul(who.ally, damage * 0.6, V().copy(who.ally.pos).sub(at).setY(0).normalize()); return; }
    if (f) f.hurt(damage, at); else c.hurt(damage);
    if (by && !c.walker?.dazed) c.shove(axes.toFeet(by, V()), saturate((by.length() - 4) / 12)); c.shake(Math.min(0.7, damage / 28));
  }
  told(killed: boolean, soft: boolean, hard: boolean) { const f = this.c.armed.fight; if (hard && !killed) { this.c.audio.tink('carbine', 0.7, 0.6); return; } if (!killed && this.c.time - this.told0 < 0.05) return; this.told0 = this.c.time; f?.onHit(soft ? 'head' : 'body', killed, null); }
  near(at: V3) { return 1 / (1 + (this.list[0]?.pos.distanceTo(at) ?? 40) / 13); }
  voice(what: Parameters<Host['voice']>[0], at: V3, size: number) { this.c.audio.beast(what, Math.min(1, this.near(at) * Math.sqrt(Math.max(1, size)) * 1.1), size); }
  boom(at: V3, size: number) { this.c.audio.boom(8 + 14 * size, this.near(at)); this.shake(at, size); }
  shake(at: V3, k: number) { const n = this.near(at); if (n > 0.3) this.c.shake(k * n * n); }
  crunch(at: V3, k: number) { this.c.audio.thump(this.near(at), 3 + 6 * k); }
  died(b: Beast) { this.onDead(b); }
}
/** What can be had out of one, and what it is called when somebody asks. */
export const YIELD: Record<Beast['kind'], { label: string; items: readonly [string, number, number, number][] }> = {
  skitter: { label: 'Break off a plate', items: [['chitin', 0.7, 1, 1], ['gland', 0.06, 1, 1]] }, hanger: { label: 'Break off a plate', items: [['chitin', 1, 1, 3], ['silicate', 0.7, 1, 3]] },
  spitter: { label: 'Cut out the gland', items: [['gland', 1, 1, 2], ['resin', 0.4, 1, 2]] }, ram: { label: 'Lever off the armour', items: [['chitin', 1, 3, 5], ['resin', 0.6, 1, 3]] },
  wing: { label: 'Take the lamp', items: [['gland', 0.4, 1, 1], ['fibre', 0.8, 1, 2], ['lumen', 0.12, 1, 1]] }, mother: { label: 'See what she was sitting on', items: [['egg', 1, 3, 6], ['chitin', 1, 4, 7], ['gland', 1, 2, 3], ['lumen', 1, 2, 4], ['voidglass', 0.6, 1, 2]] },
};
