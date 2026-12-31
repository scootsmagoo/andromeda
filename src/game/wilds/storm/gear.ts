import * as THREE from 'three';
import { Bolts, Lamps, type Bolt } from '../../../render/wilds/storm-bolts';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { chain } from './arc';
import { Sounds } from './sound';

const BLUE = [0.55, 0.68, 1] as const, REACH = 4500, HOP = 3200, MOST = 6, STROKES = [0.12, 0.62, 1.12] as const, END = 2.2;
/** The storm coil: lightning from the ship into the nearest of them, and on from that one to the next, three times over. */
class Coil implements GearWork {
  private bolts: Bolts; private lamps: Lamps; private sounds: Sounds; private t = 0; private n = 0; private list: Foe[]; private live: { b: Bolt; f: Foe | null; to: Foe; lay: number }[] = []; private at = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private glow = 0;
  constructor(c: GearCtx, first: Foe[]) { this.list = first; this.at.copy(c.here); this.bolts = new Bolts(c.world, this.at, null); this.lamps = new Lamps(c.world, this.at, null); this.sounds = new Sounds(c.audio); this.sounds.taut(1); }
  step(dt: number, c: GearCtx): boolean {
    this.t += dt; this.at.copy(c.here); this.glow *= Math.exp(-dt * 5);
    while (this.n < STROKES.length && this.t >= STROKES[this.n]!) { this.stroke(c, this.n); this.n++; }
    // Both ends of it are moving, and so is what hangs between them.
    for (const l of this.live) if (!l.b.done && (l.lay -= dt) < 0 && l.b.level > 0.05) { l.lay = 0.055; this.from(l.f, c, this.a); this.b.copy(l.to.pos).sub(this.at); this.bolts.move(l.b, this.a, this.b); }
    this.bolts.update(dt, c.time); const L = this.lamps, R = Math.max(c.me.radius, 14); L.reset(); const k = 0.5 + this.glow * 3; L.add(this.b.set(0, 0, -R * 0.9).applyQuaternion(c.flight.quat).add(c.here), R * (1.3 + this.glow), BLUE[0] * k, BLUE[1] * k, BLUE[2] * k, 0.4); if (this.glow > 0.02) for (const f of this.list) L.add(f.pos, f.radius * 3 + 60, BLUE[0] * this.glow * 2, BLUE[1] * this.glow * 2, BLUE[2] * this.glow * 2.4, 0.6); L.flush(c.time);
    return this.t < END;
  }
  private from(f: Foe | null, c: GearCtx, o: THREE.Vector3) { return f ? o.copy(f.pos).sub(this.at) : o.set(0, 0, -c.me.radius * 0.9).applyQuaternion(c.flight.quat); }
  private stroke(c: GearCtx, n: number) {
    if (n) this.list = chain(c.here, new THREE.Vector3(0, 0, -1).applyQuaternion(c.flight.quat), c.foes, REACH * 1.2, HOP, MOST); if (!this.list.length) return; this.live.length = 0; this.glow = 1; let f: Foe | null = null, dmg = n ? 120 : 170;
    for (const g of this.list) {
      const a = this.from(f, c, new THREE.Vector3()), b = g.pos.clone().sub(this.at), wide = 5 + 5 * dmg / 170; this.live.push({ b: this.bolts.add({ a, b, width: wide, rgb: BLUE, arms: f ? 0.7 : 1.4, jag: 0.9, grow: 0.05, life: 0.55, power: 4.5 }), f, to: g, lay: 0.07 });
      if (!f) this.bolts.add({ a: a.clone(), b: b.clone(), width: wide * 0.4, rgb: BLUE, arms: 1.2, jag: 1.7, grow: 0.03, life: 0.4, power: 3 }); c.harm(g, dmg); dmg *= 0.82; f = g;
    }
    this.sounds.loosed(1.15); this.sounds.thunder(0.85, n ? 0.7 : 1); c.shake(n ? 0.45 : 0.8);
  }
  left() { return 1 - this.t / END; }
  end() { this.bolts.dispose(); this.lamps.dispose(); const s = this.sounds; setTimeout(() => s.dispose(), 3500); }
}
export default { start(c) { const list = chain(c.here, new THREE.Vector3(0, 0, -1).applyQuaternion(c.flight.quat), c.foes, REACH, HOP, MOST); return list.length ? new Coil(c, list) : 'No enemy within 4.5 km'; } } satisfies Gear;
