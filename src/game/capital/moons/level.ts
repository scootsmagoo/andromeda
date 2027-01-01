import * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import { HIS, MOONS, OUT, YOURS } from '../../../universe/capital/moons/plan';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx } from '../../wilds/kit';
import { ding, thud } from '../../strange/office/sound';
import { lookQuat } from '../../flight';
import { Deck, type Host } from './deck';
import { SAY } from './level-words';
import { MoonThing } from './triad';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = MOONS[1].r, DOCK = V(0, -2300, R + 1900), a = V(), b = V();
/** A plumb bob the size of a country, and the person who keeps it straight. Put out from the inside. */
export class Level extends MoonThing implements Host {
  private ended: 1 | 3 | null = null; private film = -1; private asked = false;
  override get busy() { return this.film >= 0; }
  get yours() { return this.state_ === YOURS; } get regime() { return this.R.side === 'regime'; } get rising() { return this.R.side === 'rising'; } get cases() { return this.R.did('moons.saboteur'); } get pass() { return this.asked; }
  solved(k: 'right' | 'wrong' | 'nobody') { const n = k === 'nobody' ? 0 : this.R.do('moons.saboteur'); if (k === 'right' && n === 1) for (const w of ['palace', 'garrison', 'exchange'] as const) this.R.sway(w, 2, 'Somebody has been moved to the laundry, and everybody has heard.'); if (k === 'nobody') this.R.do('moons.mercy'); this.c.pay(k === 'right' ? 1500 : k === 'wrong' ? 200 : 400, 'From Comptroller Stock'); }
  end(to: 1 | 3) { this.ended = to; }
  hail() {
    const s = this.state_; if (s === OUT) { this.talk(SAY.out, [['Goodbye', null]], 'Level Best', 'No answer'); return; } if (s === YOURS) { this.talk(SAY.yours, [['Good morning, Comptroller', null]]); return; }
    this.talk(SAY.hail, [['I have come to look at something straight', () => { this.asked = true; this.talk(SAY.aboard, [['The same amount', null]]); }], ['What is it for?', () => this.talk(SAY.why, [['And the gun?', () => this.talk(SAY.gun, [['Thank you', null]])], ['Thank you', null]])], ['First I was born, and then', () => this.talk('Yes. That is the order. I am listening. No. No, I am busy until Thursday.', [['Goodbye', null]])], ['Goodbye', null]]);
  }
  private nearDock() { return this.c.flying && this.c.here.distanceTo(this.look.globe(DOCK, a)) < 2600; }
  act() { const s = this.state_; if (this.film >= 0 || s === OUT || !this.nearDock()) return null; return { label: 'Dock at the lift dock', do: () => { thud(this.c.audio.desk, 0.6); this.ended = null; const c = this.c; c.into((k) => new Deck(k, this, c)); } }; }
  protected step(dt: number, c: WildCtx) {
    const L = this.look; if (this.ended && this.film < 0) { const to = this.ended; this.ended = null; this.film = 0; this.settleAs(to === 1 ? OUT : YOURS, 'moons.level', to === 1 ? 'One of the moons is hanging crooked, with its lights out.' : 'One of the moons has changed its colours overnight.'); c.pay(4000, 'Found in the tray, in order'); ding(c.audio.desk); if (to === 1) L.power = 1; }
    if (this.film >= 0) { const T = (this.film += dt); if (this.state_ === OUT) { L.power = T < 2.5 ? 1 : 0.03; L.lean = 0.16 * smoothstep(1, 9, T) + 0.03 * Math.sin(T * 1.3) * Math.exp(-T * 0.2); } if (T > 10) this.film = -1; } else if (this.state_ === OUT) L.lean = 0.16 + 0.012 * Math.sin(c.time * 0.21);
    if (this.state_ !== OUT && this.nearDockGlow(c)) { const k = 0.5 + 0.5 * Math.sin(c.time * 2.4); for (const s of [-1, 1]) L.spots.push([s * 740, -2480, R + 1900, 420, 1.2 * k, 5 * k, 2.4 * k, 0]); }
  }
  private nearDockGlow(c: WildCtx) { return c.far < R * 5; }
  camera(pos: V3, quat: THREE.Quaternion): number | null { if (this.film < 0) return null; const t = smoothstep(0, 10, this.film); a.set(R * (0.9 + 1.9 * t), -R * (0.2 + 0.3 * t), R * (1.7 + 2.1 * t)); this.triad.hang.lie(quat); pos.copy(a).applyQuaternion(quat).add(this.look.centre); lookQuat(b.copy(this.look.centre).sub(pos).addScaledVector(V(0, -R * 0.35, 0).applyQuaternion(quat), 1), V(0, 1, 0).applyQuaternion(quat.clone()), quat); return 50; }
  steer(dt: number, _i: FlightInput, f: Flight) { if (this.film < 0) return false; f.vel.copy(f.pos).sub(this.look.centre).setLength(220); f.pos.addScaledVector(f.vel, dt); return true; }
  held() { return this.film >= 0 ? 'Watch. It is nearly over.' : null; }
  override limit(p: V3) { return Math.max(300, this.gap(p) * 0.4); }
  override goal() { if (this.film >= 0 || this.state_ !== HIS || !this.R.his || !this.c.within) return null; return { title: this.def.name, step: this.regime ? 'Dock at the lift dock and report to Comptroller Stock.' : 'Dock at the lift dock, under the long gallery.' }; }
  override sights() { const out = super.sights(); if (this.c.within && this.state_ !== OUT && this.film < 0) out.push({ key: 'level-dock', pos: this.look.globe(DOCK, V()), label: 'Lift dock', sub: 'The way in', css: '#9ff0c0', edge: true }); return out; }
}
