import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { SeaFx } from '../render/seafx';
import { Seabed } from '../render/seabed';
import { deep as folk } from '../render/life-deep';
import { DepthGauge } from '../ui/depth';
import { suitDepth } from '../universe/bench';
import { crush, plight, strain } from '../universe/pressure';
import { afloat } from './afloat';
import { SMALL_ARM } from '../universe/smallarms';
import { wetArm, wetted } from '../universe/wetarms';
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
  private fx: SeaFx | null = null; private bed: Seabed | null = null; private gauge: DepthGauge | null = null;
  private k = 0; private told = 0; private creak = 3; private bite = 0; private last = 0; private puff = 0; private jet = 0; private of: Walker | null = null;
  constructor(private body: PlanetBody, private c: Ctx) {}
  update(dt: number, c: Ctx) {
    if (!this.body.def.ocean) return;
    const w = c.walker, W = c.world, here = W.nearest === this.body, deep = here ? W.deep : 0, near = here && c.near.length() - this.body.def.radius < 60;
    if (!near && this.fx && !this.fx.busy) { this.drop(); }
    if (near && !this.fx) { this.fx = seaFx = new SeaFx(W, this.body); this.gauge = new DepthGauge(); this.hear(c); }
    folk.shut = !!c.riding || !!c.room;
    this.k += ((deep > 0.04 ? 1 : 0) - this.k) * damp(9, dt);
    if (near || this.k > 0.01) c.audio.dive(this.k > 0.01 ? this.k : 0, deep);
    if (!this.fx) return;
    if (w && this.of !== w) this.wire(w);
    const m = c.riding, d = isDiver(m) ? m : null, down = c.room || !w ? 0 : d ? Math.max(0, -(m!.pos.length() - this.body.def.radius)) : w.swimming ? Math.max(0, w.under) : 0;
    if (w && !c.room) this.breath(dt, w, !!m);
    if (w && w.swimming && !c.room) this.shots(dt, c, w);
    this.press(dt, down, d ? d.rated : suitDepth(c.deals.p.suit), !!d);
    this.fx.update(dt, c.time, deep > 0); this.ground(dt, c, down, !!m);
  }
  private met = -99;
  /** What the residents have to say, and what they stir up. */
  private hear(c: Ctx) {
    const near = (p: THREE.Vector3) => saturate(1 - p.distanceTo(c.near) / 30);
    folk.silt = (p, n, size) => { this.fx?.silt(p, n, size); if (near(p) > 0.3) c.audio.rap('soft', near(p) * 0.7, 1); };
    folk.bubble = (p, n, size) => { this.fx?.bubble(p, n, 0.4, size); c.audio.bubbles(Math.min(4, n >> 2), near(p)); };
    folk.song = (k, big, seed) => c.audio.song(k, big, seed);
    folk.circled = (name) => { if (c.time - this.met > 60) c.say('Something is going round you', `${name}. It has not made up its mind`, true); this.met = c.time; c.audio.groan(0.2); };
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
  /** What is on the bottom is only there for those who might see it. */
  private ground(dt: number, c: Ctx, down: number, ride: boolean) {
    const R = this.body.def.radius, bed = c.room ? 0 : -this.body.heightAt(a.copy(c.near).normalize()), want = !!c.walker && !c.room && c.near.length() - R < 25 && bed > -3;
    if (!want) { this.bed?.hide(); return; }
    this.bed ??= new Seabed(c.world, this.body);
    this.bed.update(dt, c.time, c.near, b.copy(c.near).addScaledVector(a, ride ? 0 : 1), ride ? 3 : 1.5, down > 0);
  }
  /** A body in the water is a ball about its middle; one on its feet is one about the knees. */
  collide(p: THREE.Vector3, r: number) {
    if (afloat.on === this.body) { const u = V().copy(p).normalize(); afloat.push(p.addScaledVector(u, 0.9), r + 0.2); p.addScaledVector(u, -0.9); }
    if (!this.bed) return;
    const up = V().copy(p).normalize(), high = this.of?.swimming && !this.c.riding ? 1 : 0.4, m = V().copy(p).addScaledVector(up, high), d = V();
    for (const s of this.bed.solids(m, r)) {
      d.copy(m).sub(s.p); const y = d.dot(up), over = Math.max(0, y - s.h), k = 1 - 0.25 * saturate(y / Math.max(s.h, 0.1)); d.addScaledVector(up, -Math.min(y, s.h));
      const l = d.length(), want = r + s.r * (over > 0 ? 0.8 : k) * (s.h > 5 ? 1 + 0.9 * saturate(1.3 - y * 1.1 / s.r) : 1); if (y < -0.5 || l >= want || l < 1e-4) continue;
      m.addScaledVector(d, (want - l) / l);
    }
    p.copy(m).addScaledVector(up, -high);
  }
  blocked(p: THREE.Vector3) { if (this.bed) for (const s of this.bed.solids(p, 0.1)) { a.copy(p).sub(s.p); const y = a.dot(b.copy(p).normalize()); if (y < s.h && a.addScaledVector(b, -y).length() < s.r * 0.95) return true; } return false; }
  private rounds = 0; private arm = ''; private nag = 0;
  /** Everything that goes through water in a hurry leaves a line of air behind it. What does not go says so. */
  private shots(dt: number, c: Ctx, w: Walker) {
    const A = c.armed, k = A.kit, id = k.current, f = A.fight, n = k.rounds(), fx = this.fx!; this.nag -= dt;
    if (!A.drawn || !id || !f) { this.arm = ''; return; }
    if (!wetArm(id)) { if (c.input.pressed('Mouse0', 'KeyZ') && this.nag < 0) { this.nag = 6; c.audio.dry(); c.say(`${SMALL_ARM[id].name} is no use in the water`, 'Light, a rail, a disc or anything that bends space still works'); } return; }
    if (this.arm === id && n < this.rounds && w.under > 0) {
      const a = wetted(SMALL_ARM[id]), q = w.on.quat.clone().invert(), dir = V().copy(c.look).applyQuaternion(q), from = V().copy(w.pos).addScaledVector(b.copy(w.pos).normalize(), 1.35).addScaledVector(dir, 0.9), rail = a.way === 'rail';
      if (rail || a.look === 'bolt' && !a.way) { const far = Math.min(a.range, rail ? 40 : 14), step = rail ? 0.28 : 0.5; for (let d = 0; d < far; d += step * (1 + d * 0.03)) { c1.copy(from).addScaledVector(dir, d); if (w.on.blocked(c1)) break; fx.bubble(c1, 1, rail ? 0.05 : 0.025, rail ? 0.02 : 0.009); } }
      fx.bubble(from, a.way === 'shove' ? 60 : 8, a.way === 'shove' ? 0.5 : 0.08, 0.018, dir.clone().multiplyScalar(a.way === 'shove' ? 9 : 2)); c.audio.bubbles(3, 0.5);
    }
    this.arm = id; this.rounds = n;
    for (const t of f.munitions.things) if (t.kind === 'disc' && Math.random() < dt * 50) fx.bubble(w.on.toLocal(c1.copy(t.pos).applyQuaternion(f.frame.quat).add(f.frame.pos), c1), 1, 0.08, 0.012);
  }
  private press(dt: number, down: number, limit: number, ride: boolean) {
    const c = this.c, k = strain(down, limit, this.body.def.gravity), s = plight(k), far = Math.round(1 / strain(1, limit, this.body.def.gravity));
    // What it was made for, in this world's metres: water weighs less on a small one.
    this.gauge!.set(down > 0.3 ? down : null, far, s, s === 2 ? 'Too deep' : s === 1 ? 'Hull creaking' : '');
    if (down < 0.3) { this.told = 0; return; }
    if (s > this.told) { if (s === 2) c.say('That is further than the plates go', ride ? 'It will hold for a moment. Not for two' : 'Come up, or wear better ones', true); else c.say(ride ? 'The frame is ticking' : 'Your plates are creaking', `Good for ${far} m here`); this.told = s; }
    else if (s < this.told - 1 || (s === 0 && k < 0.7)) this.told = s;
    if (s && (this.creak -= dt) < 0) { this.creak = (s === 2 ? 1.1 : 3.4) * (0.6 + Math.random() * 0.8); c.audio.groan(clamp((k - 0.8) * 3, 0, 1)); if (s === 2) c.shake(0.25); }
    const hurt = crush(k);
    if (!hurt) { this.last = 0; return; }
    if ((this.bite += dt) > 0.8) { c.hurt(hurt * this.bite); this.bite = 0; }
    // Hurting never kills; being at the bottom of the sea in one's shirt does.
    if (!ride && c.armed.kit.hull <= 12.5 && !c.armed.kit.safe) { if ((this.last += dt) > 5) { this.last = 0; c.fall(); } } else this.last = 0;
  }
  private drop() { this.fx?.dispose(); this.gauge?.dispose(); this.bed?.dispose(); this.bed = null; if (seaFx === this.fx) seaFx = null; this.fx = null; this.gauge = null; if (this.of) this.of.onWater = () => {}; this.of = null; }
  dispose() { this.c.audio.dive(0, 0); this.drop(); }
}
