import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { SeaFx } from '../render/seafx';
import { DepthGauge } from '../ui/depth';
import { suitDepth } from '../universe/bench';
import { crush, plight, strain } from '../universe/pressure';
import type { Ctx, Layer } from './field';
import type { Walker } from './walker';

const V = () => new THREE.Vector3(), a = V(), b = V(), c1 = V();
/** Something that takes its rider down with it, and is made for more than a suit is. */
export interface Diver { /** Metres of water it will stand. */ readonly rated: number }
const isDiver = (m: unknown): m is Diver => typeof (m as Diver | null)?.rated === 'number';
/** The bubbles of the sea the player is at, for anybody who has some to let go of. Null inland. */
export let seaFx: SeaFx | null = null;

/** Being under water: what it sounds like, what goes up past you, how deep it is and what the hull thinks of that. One per world with a sea. */
export class Diving implements Layer {
  private fx: SeaFx | null = null; private gauge: DepthGauge | null = null;
  private k = 0; private told = 0; private creak = 3; private bite = 0; private last = 0; private puff = 0; private jet = 0; private of: Walker | null = null;
  constructor(private body: PlanetBody, private c: Ctx) {}
  update(dt: number, c: Ctx) {
    if (!this.body.def.ocean) return;
    const w = c.walker, W = c.world, here = W.nearest === this.body, deep = here ? W.deep : 0, near = here && c.near.length() - this.body.def.radius < 60;
    if (!near && this.fx && !this.fx.busy) { this.drop(); }
    if (near && !this.fx) { this.fx = seaFx = new SeaFx(W, this.body); this.gauge = new DepthGauge(); }
    this.k += ((deep > 0.04 ? 1 : 0) - this.k) * damp(9, dt);
    if (near || this.k > 0.01) c.audio.dive(this.k > 0.01 ? this.k : 0, deep);
    if (!this.fx) return;
    if (w && this.of !== w) this.wire(w);
    const m = c.riding, d = isDiver(m) ? m : null, down = c.room || !w ? 0 : d ? Math.max(0, -(m!.pos.length() - this.body.def.radius)) : w.swimming ? Math.max(0, w.under) : 0;
    if (w && !c.room) this.breath(dt, w, !!m);
    this.press(dt, down, d ? d.rated : suitDepth(c.deals.p.suit), !!d);
    this.fx.update(dt, c.time, deep > 0);
  }
  /** Splashes, on the way in and on the way out. */
  private wire(w: Walker) {
    this.of = w;
    w.onWater = (into, speed) => {
      const hard = saturate(speed / 11);
      if (into) { if (speed > 1.2) this.c.audio.plunge(hard); a.copy(w.pos); b.copy(a).normalize(); this.fx?.bubble(a.addScaledVector(b, -0.2 - hard), Math.round(12 + 70 * hard), 0.35 + 0.4 * hard, 0.035, b.multiplyScalar(-speed * 0.35)); }
      else if (speed > 1.5) this.c.audio.splash(saturate(speed / 9));
    };
  }
  /** An android has nothing to breathe out. There is always a little air in the joints, and a jetpack makes a fine propeller. */
  private breath(dt: number, w: Walker, riding: boolean) {
    if (!w.swimming || riding) return;
    const fx = this.fx!, up = b.copy(w.pos).normalize(), p = w.pose, mid = a.copy(w.pos).addScaledVector(up, 1.15);
    if (p.rush && w.under > 0) {
      this.jet += dt * (this.c.world.quality === 'low' ? 45 : 80);
      const back = c1.copy(w.vel).normalize(), n = Math.floor(this.jet); this.jet -= n;
      if (n) fx.bubble(V().copy(mid).addScaledVector(back, -0.35), n, 0.09, 0.022, back.clone().multiplyScalar(-2.4).add(w.vel));
      if ((this.puff -= dt) < 0) { this.puff = 0.16 + Math.random() * 0.2; this.c.audio.bubbles(2, 0.35); }
    } else if ((this.puff -= dt) < 0) {
      this.puff = 1.6 + Math.random() * 3.4; if (w.under <= 0.1) return;
      const n = 2 + Math.floor(Math.random() * 5); fx.bubble(V().copy(mid).addScaledVector(w.facing, 0.2), n, 0.05, 0.014); this.c.audio.bubbles(Math.min(3, n), 0.3);
    }
    // Hands that work leave a little behind.
    if (!p.rush && (p.effort ?? 0) > 0.3 && w.under > 0 && Math.random() < dt * 5) fx.bubble(V().copy(mid).addScaledVector(w.facing, 0.5), 1, 0.35, 0.008);
  }
  private press(dt: number, down: number, limit: number, ride: boolean) {
    const c = this.c, k = strain(down, limit, this.body.def.gravity), s = plight(k);
    this.gauge!.set(down > 0.3 ? down : null, limit, s, s === 2 ? 'Too deep' : s === 1 ? 'Hull creaking' : '');
    if (down < 0.3) { this.told = 0; return; }
    if (s > this.told) { if (s === 2) c.say('That is further than the plates go', ride ? 'It will hold for a moment. Not for two' : 'Come up, or wear better ones', true); else c.say(ride ? 'The frame is ticking' : 'Your plates are creaking', `Made for ${limit} m`); this.told = s; }
    else if (s < this.told - 1 || (s === 0 && k < 0.7)) this.told = s;
    if (s && (this.creak -= dt) < 0) { this.creak = (s === 2 ? 1.1 : 3.4) * (0.6 + Math.random() * 0.8); c.audio.groan(clamp((k - 0.8) * 3, 0, 1)); if (s === 2) c.shake(0.25); }
    const hurt = crush(k);
    if (!hurt) { this.last = 0; return; }
    if ((this.bite += dt) > 0.8) { c.hurt(hurt * this.bite); this.bite = 0; }
    // Hurting never kills; being at the bottom of the sea in one's shirt does.
    if (!ride && c.armed.kit.hull <= 12.5 && !c.armed.kit.safe) { if ((this.last += dt) > 5) { this.last = 0; c.fall(); } } else this.last = 0;
  }
  private drop() { this.fx?.dispose(); this.gauge?.dispose(); if (seaFx === this.fx) seaFx = null; this.fx = null; this.gauge = null; if (this.of) this.of.onWater = () => {}; this.of = null; }
  dispose() { this.c.audio.dive(0, 0); this.drop(); }
}
