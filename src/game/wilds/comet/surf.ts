import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { LANE, bend, crest, half, ridgeOf, ridgeZ, slope, wave } from '../../../render/wilds/comet-shape';
import type { FlightInput } from '../../flight';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How hard the river pulls, metres a second a second; how high the ship rides over it; and what the engines and the wave each give. */
export const PULL = 88, RIDE = 13, PACE = 620, DRIVE = 820, HOP = 170, TOSS = 255;
export interface Trick { name: string; points: number }
export interface SurfEvents { launch(speed: number): void; land(tricks: Trick[], air: number, clean: boolean): void; wipe(): void; left(why: 'off' | 'end' | 'lip'): void; caught(): void }
/** What a jump was worth. Turns are in radians, and nearly round counts as round. */
export function judge(roll: number, pitch: number, yaw: number, air: number): Trick[] {
  const n = (a: number) => Math.floor(Math.abs(a) / TAU + 0.22), out: Trick[] = [], many = ['', '', 'Double ', 'Triple ', 'Fourfold '], put = (k: number, one: string, pts: number) => { if (k > 0) out.push({ name: `${many[Math.min(k, 4)]}${k > 1 ? one.toLowerCase() : one}`, points: pts * k * (1 + 0.25 * (k - 1)) }); };
  put(n(roll), 'Roll', 150); put(n(pitch), pitch > 0 ? 'Back flip' : 'Front flip', 250); put(n(yaw), 'Spin', 200); if (air > 2.2) out.push({ name: air > 5 ? 'Enormous air' : air > 3.6 ? 'Big air' : 'Air', points: Math.round(air * 40) }); return out;
}

/**
 * A ship on a wave. In the comet’s own axes: the nose leans it, the ridge drives it, and it leaves the water whenever the water drops away faster than it can
 * fall. In the air it is only falling, and may turn over as often as it likes on the way.
 */
export class Surf {
  on = false; air = false; airT = 0; readonly p = V(); readonly v = V(); readonly q = new THREE.Quaternion(); /** Which way it is heading: nought is up the tail, towards the head. */ yaw = 0; speed = 0; /** 0 to 1 of the best of the ridge. */ drive = 0; surge = 0; big = 1; /** Help from behind, metres a second. */ extra = 0; dazed = 0; readonly n = V(0, 1, 0);
  readonly spin = { roll: 0, pitch: 0, yaw: 0 }; private rate = V(); private climb = 0; cool = 0; private wasDrive = false; private bank = 0; private hop = false;
  constructor(private e: SurfEvents) {}
  way(o: V3) { return o.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  begin(p: V3, v: V3) { this.on = true; this.air = false; this.airT = 0; this.p.copy(p); this.v.copy(v); if (Math.hypot(v.x, v.z) > 20) this.yaw = Math.atan2(v.z, -v.x); this.speed = Math.max(350, Math.hypot(v.x, v.z)); this.spin.roll = this.spin.pitch = this.spin.yaw = 0; this.rate.set(0, 0, 0); this.climb = 0; this.dazed = 0; }
  end(why: 'off' | 'end' | 'lip') { if (!this.on) return; this.on = false; this.cool = why === 'off' ? 2.5 : 4; this.e.left(why); }
  /** How the ship would sit on the water just here. */
  private seat(o: THREE.Quaternion, lean: number) { const f = this.way(a), n = this.n; f.addScaledVector(n, -f.dot(n)).normalize(); b.crossVectors(f, n).normalize(); return o.setFromRotationMatrix(m4.makeBasis(b, n, c.copy(f).negate())).multiply(q1.setFromAxisAngle(Z, -lean)); }
  step(dt: number, inp: FlightInput, throttle: number, t: number) {
    const p = this.p, v = this.v, u = p.z - bend(p.x), firm = Math.abs(inp.x) > 0.3; this.surge = Math.max(0, this.surge - dt / 3); this.dazed = Math.max(0, this.dazed - dt); const curve = Math.sign(inp.x) * Math.abs(inp.x) ** 1.4;
    if (!this.air) {
      const k = crest(p.x, p.z, t); this.drive += (smoothstep(0.35, 0.95, k) - this.drive) * damp(3, dt); if (this.drive > 0.75 && !this.wasDrive) { this.wasDrive = true; this.e.caught(); } else if (this.drive < 0.35) this.wasDrive = false;
      this.yaw -= curve * 1.05 * dt; const m = ridgeOf(p.x, p.z, t), rz = ridgeZ(p.x, m, t), s = Math.cos(this.yaw) > 0 ? -1 : 1;
      // Hands off, it finds the ridge and stays on it: the ridge is where it wants to be.
      if (!firm) this.find(s, m, t, 4.5 * (1 - Math.abs(inp.x) * 2.5), dt);
      slope(p.x, p.z, t, this.big, this.n); const f = this.way(a), fall = f.x * this.n.x + f.z * this.n.z, want = (PACE + DRIVE * this.drive) * (0.35 + 0.65 * throttle) * (1 + 0.45 * (inp.boost ? 1 : 0)) + 700 * smoothstep(0, 1, this.surge) + fall * 620 + this.extra - 420 * smoothstep(0, 1, this.dazed); this.speed += (Math.max(160, want) - this.speed) * damp(want < this.speed ? 0.7 : 1.15, dt);
      const y0 = p.y, slip = firm ? 0 : clamp((rz - p.z) * 0.3, -70, 70) * (Math.abs(rz - p.z) < LANE * 0.36 ? 1 : 0), e = u / half(p.x), shore = e > 0.62 ? -(e - 0.62) * 900 : e < -0.62 ? -(e + 0.62) * 900 : 0; v.x = f.x * this.speed; v.z = f.z * this.speed + slip + shore; p.x += v.x * dt; p.z += v.z * dt; const y1 = wave(p.x, p.z, t + dt, this.big) + RIDE, free = v.y - PULL * 1.5 * dt; const jump = inp.lift > 0 && !this.hop; this.hop = inp.lift > 0;
      if (jump) { v.y = Math.min(TOSS + 90, Math.max(v.y, 0) + HOP); p.y = y0 + v.y * dt; this.fly(); } else if (y0 + free * dt > y1 + 1.2 && v.y > 45) { v.y = free; p.y = y0 + free * dt; this.fly(); } else { v.y = Math.min(TOSS, v.y + ((y1 - y0) / Math.max(dt, 1e-3) - v.y) * damp(24, dt)); p.y = y1; }
      this.bank += (curve * 0.85 - this.bank) * damp(5, dt); this.q.slerp(this.seat(q2, this.bank + (this.dazed > 0 ? Math.sin(t * 17) * 0.5 * this.dazed : 0)), damp(9, dt));
    } else {
      this.airT += dt; v.y -= PULL * dt; this.yaw -= curve * 0.16 * dt; if (!firm) this.find(Math.cos(this.yaw) > 0 ? -1 : 1, ridgeOf(p.x, p.z, t), t, 1.6, dt); const f = this.way(a), h = this.speed; v.x += (f.x * h - v.x) * damp(1.2, dt); v.z += (f.z * h - v.z) * damp(1.2, dt); p.addScaledVector(v, dt); const y = wave(p.x, p.z, t + dt, this.big) + RIDE, high = p.y - y, soon = high / Math.max(40, -v.y); this.drive *= Math.exp(-dt * 0.4);
      // Holding it climbs off the river altogether.
      if (inp.lift > 0 && !this.hop) { this.climb += dt; if (this.climb > 0.55) { v.y = Math.max(v.y, 60); this.end('off'); return; } } else this.climb = 0; if (inp.lift <= 0) this.hop = false;
      const dead = (x: number) => (Math.abs(x) < 0.3 ? 0 : Math.sign(x) * (Math.abs(x) - 0.3) / 0.7), px = -dead(inp.y) * 4.4, yw = -dead(inp.x) * 3.6, ro = inp.roll * 6.4, k = damp(6, dt), r = this.rate; r.x += (px - r.x) * k; r.y += (yw - r.y) * k; r.z += (ro - r.z) * k; const idle = Math.abs(px) + Math.abs(yw) + Math.abs(ro) < 0.2;
      this.q.multiply(q1.set(r.x * dt * 0.5, r.y * dt * 0.5, r.z * dt * 0.5, 1).normalize()).normalize(); this.spin.pitch += r.x * dt; this.spin.yaw += r.y * dt; this.spin.roll += r.z * dt;
      // Somebody who has stopped turning means to land.
      if (idle && (soon < 1.1 && v.y < 0)) { slope(p.x, p.z, t, this.big, this.n); this.q.slerp(this.seat(q2, 0), damp(5.5, dt)); }
      if (p.y <= y) this.touch(y, t);
    }
    if (p.x < 9e3 && Math.cos(this.yaw) > 0) this.end('lip'); else if (p.x > 163e3 && Math.cos(this.yaw) < 0) this.end('end'); else if (Math.abs(p.z - bend(p.x)) > half(p.x) * 1.02) this.end('off');
  }
  /** Turns towards where that ridge is going to be. `s`: −1 up the tail, 1 down it. */
  private find(s: number, m: number, t: number, k: number, dt: number) { const p = this.p, L = 500 + this.speed * 0.55, want = Math.atan2(clamp(ridgeZ(p.x + s * L, m, t) - p.z, -L, L), L), now = s < 0 ? Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)) : Math.atan2(Math.sin(Math.PI - this.yaw), Math.cos(Math.PI - this.yaw)), d = want - now; if (Math.abs(d) < 1.1 && k > 0) this.yaw += (s < 0 ? 1 : -1) * d * damp(k, dt); }
  private fly() { this.air = true; this.airT = 0; this.climb = 0; this.spin.roll = this.spin.pitch = this.spin.yaw = 0; this.rate.set(0, 0, 0); this.e.launch(this.v.y); }
  private touch(y: number, t: number) {
    const p = this.p, s = this.spin; slope(p.x, p.z, t, this.big, this.n); const up = a.set(0, 1, 0).applyQuaternion(this.q).dot(this.n); p.y = y; this.air = false; this.bank = 0; this.hop = true; const air = this.airT;
    // Down the far side is a good place to come down.
    if (up > -0.15 || air < 1) { this.v.y = Math.max(this.v.y, -30); this.speed = clamp(this.speed + (up > 0.6 ? 60 : -80), 200, 3600); this.e.land(judge(s.roll, s.pitch, s.yaw, air), air, up > 0.45); } else { this.speed *= 0.5; this.dazed = 1.5; this.e.wipe(); }
  }
  /** Knocked about by something. */
  knock(side: number) { this.speed *= 0.6; this.dazed = 1.2; this.p.z += side; }
}
const a = V(), b = V(), c = V(), Z = V(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
