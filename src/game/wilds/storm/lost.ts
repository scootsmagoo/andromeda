import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { PIRATES } from '../../../render/hulls';
import type { Contact, Ship } from '../../../render/traffic';
import { Convoy, type Gloom } from '../../../render/wilds/storm-things';
import type { WildCtx } from '../kit';
import type { Weather } from './weather';
import type { Caller } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export type LostState = 'dark' | 'met' | 'lit' | 'safe' | 'gone';
/** The convoy in the dark, and the one aboard it who is still awake. */
export class Lost {
  readonly fleet: Convoy; state: LostState = 'dark'; private t = 0; private next = 1; private shown = 0; private eng = 0; private wreckers: Contact[] = []; private spotted = false; private mast = V(); private looked = 0; private told = false; private dim = V();
  constructor(private c: WildCtx, private w: Weather, gloom: Gloom, readonly at: V3, seed: number, private say: Caller) { this.fleet = new Convoy(c.world, gloom, at, seed); const h = this.fleet.ships[0]!; this.mast.copy(at).add(h.at).add(V(0, h.half.y * 1.05, 0).applyQuaternion(h.q)); }
  /** Where the lightning goes in. */
  get tip(): V3 { return this.mast; }
  get far() { return this.c.here.distanceTo(this.mast); }
  /** The caller can be pointed at: only for a moment, after each flash, until they have been met. */
  get seen() { return this.state !== 'dark' || this.shown > 0 || this.looked > 75; }
  get left() { return this.wreckers.filter((s) => s.hull > 0 && !(s as Ship).dead).length; }
  set(s: LostState) { this.state = s; this.t = 0; if (s === 'lit' || s === 'safe') this.fleet.wake(0, 1, 1); if (s === 'gone') this.fleet.seen = false; }
  meet() {
    const c = this.c, s = this.say; if (this.state !== 'dark') return; this.state = 'met'; this.t = 0; const head = { name: s.who, title: `${s.ship}, ${s.from}`, css: s.css, radio: true }, asked = new Set<number>();
    const menu = (line: string) => c.talk.open({ ...head, line, options: [...s.ask.flatMap((q, i) => (asked.has(i) ? [] : [{ label: q.q, pick: () => { asked.add(i); menu(q.a); } }])), { label: 'I am getting you out', pick: () => c.talk.open({ ...head, line: s.plan, options: [{ label: 'Hold on to something', note: 'Throw lightning into the mast', pick: () => { c.talk.close(); c.shout(s.who, s.yes); } }] }) }] });
    menu(s.hello);
  }
  /** Lightning in the mast. */
  light() { if (this.state !== 'met') return; this.state = 'lit'; this.t = 0; this.eng = 0.001; this.w.sounds.wake(); this.c.shout(this.say.who, this.say.lit); this.told = false; }
  private raid() {
    const c = this.c, t = c.traffic; this.told = true; if (!t) return; const d = c.here.clone().sub(this.mast); if (d.lengthSq() < 1) d.set(1, 0, 0); d.normalize().applyAxisAngle(UP, 2.4).multiplyScalar(5200).add(this.mast); d.y += 500;
    this.wreckers = t.raise({ faction: PIRATES, classes: ['interceptor', 'interceptor', 'interceptor'], at: d, from: 'here', against: 'player', skill: [1, 0], title: 'Wrecker' }); this.c.shout(this.say.who, this.say.wreckers); this.w.flash(d, d, 5, 3); this.w.boom(4000, 0.7);
  }
  update(dt: number) {
    const c = this.c, f = this.fleet, d = this.far; this.t += dt; this.shown = Math.max(0, this.shown - dt); if (this.state === 'gone') return;
    // Light behind them, never on them: whoever is looking gets the shape and has to guess the rest.
    if (d < 16e3 && (this.next -= dt) < 0) {
      this.next = 1.5 + Math.random() * 1.9; const fwd = V(0, 0, -1).applyQuaternion(c.flight.quat), n = Math.random() < 0.5 ? 0 : Math.floor(Math.random() * f.ships.length), h = f.ships[n]!, p = this.dim.copy(this.at).add(h.at), to = p.clone().sub(c.here); if (to.lengthSq() < 1) to.copy(fwd); to.normalize(); const b = p.clone().addScaledVector(to, 1500 + h.radius), side = V().crossVectors(to, UP); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
      this.w.flash(b.clone().addScaledVector(side, -900).addScaledVector(UP, -300), b.clone().addScaledVector(side, 1100).addScaledVector(UP, 500), 11, 1.9); this.w.boom(b.distanceTo(c.here), 0.8); if (d < 11e3) { this.shown = 1.5; if (!this.spotted) { this.spotted = true; } } if (Math.random() < 0.3) this.w.hit(b.clone().addScaledVector(UP, 1500), b.clone().addScaledVector(side, 400).addScaledVector(UP, -1300), { quiet: true, width: 12 });
    }
    if (d < 9000) this.looked += dt;
    if (this.state === 'dark' && d < 1500 && c.flying) this.meet();
    if (this.eng > 0 && this.eng < 1) { this.eng = Math.min(1, this.eng + dt * 0.35); const k = this.eng; f.wake(0, k * k, (k < 0.7 ? (Math.sin(this.t * 31) > 0.2 ? k : 0.1) : 1)); if (k === 1) this.w.sounds.horn(); }
    if (this.state === 'lit') {
      if (!this.told && this.t > 5) this.raid();
      if (this.told && this.t > 9 && this.t - dt <= 9) c.shout(this.say.who, this.say.cloud);
      if (this.told && this.t > 6 && !this.left) { this.state = 'safe'; this.t = 0; c.shout(this.say.who, this.say.safe); c.doneHere('safe'); this.w.sounds.horn(); }
    }
  }
  /** Its own lamps: small, warm, and there. */
  lamps() { if (this.state === 'gone') return; const L = this.w.lamps, on = this.state === 'dark' || this.state === 'met' ? 0.35 + 0.65 * Math.max(0, Math.sin(this.c.time * 1.3)) ** 6 : 1; L.add(this.mast, 60, 1.6 * on, 1.1 * on, 0.55 * on); if (this.eng > 0 || this.state === 'safe') { const h = this.fleet.ships[0]!; for (const x of [-0.6, 0, 0.6]) L.add(this.dim.set(x * h.half.x, 0, h.half.z * 1.02).applyQuaternion(h.q).add(h.at).add(this.at), 170, 0.9, 1.5, 2.6); } }
  gap(p: V3) { return this.state === 'gone' ? Infinity : this.fleet.gap(p); }
  /** How well they come through, 0 to 1. */
  get loud() { return clamp(1 - this.far / 26e3, 0, 1); }
  dispose() { for (const s of this.wreckers) this.c.traffic?.remove(s.id); this.fleet.dispose(); }
}
