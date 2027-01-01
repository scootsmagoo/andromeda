import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx } from '../kit';
import { HALL } from './plan';
import type { Night, Where } from './run';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), n = V(), t0 = V(), up = V(), right = V(), at = V(), q1 = new THREE.Quaternion();
const curve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.5;

/** What is the matter: somebody has been scraped along something. */
export interface Knock { speed: number; train: boolean; at: V3; way: V3 }

/**
 * Flying beside the train. The air it drags along takes the ship with it, so the controls are all about the train: no throttle is keeping level with it,
 * throttle is overtaking it, and S with none left is dropping back. It lets go of the ship a few kilometres out.
 */
export class Slip {
  /** 0 out of it, 1 altogether in it. */ k = 0; /** How the ship moves as the train sees it. */ readonly rel = V(); readonly w: Where = { s: 0, x: 0, y: 0, far: 1e9, back: 0 }; /** Seconds until rock, if it goes on like this; and which sort. */ ahead: { t: number; what: 'tunnel' | 'bridge' | 'hall' } | null = null;
  private was = V(); private had = false; private rates = V(); private frame = V(); private bump = 0; private back = 0; /** Metres in front of the engine that still count. */ front = 15e3; /** How fast S lets the train go by. */ drop = 270; /** Just been let in. */ fresh = false;
  constructor(private night: Night) {}
  reset() { this.had = false; this.rel.set(0, 0, 0); this.rates.set(0, 0, 0); }
  measure(p: V3) { const N = this.night, w = N.where(p, this.w), out = Math.hypot(Math.max(0, w.far - 30), Math.max(0, w.back - N.long - 600), Math.max(0, -w.back - this.front)); this.k = smoothstep(6200, 3600, out); return w; }
  /** Flies it. Says whether it did, and what was hit. */
  fly(dt: number, inp: FlightInput, f: Flight, c: WildCtx, knock: (k: Knock) => void): boolean {
    const N = this.night, was = this.k, w = this.measure(f.pos), k = this.k; if (k <= 0 || f.mode !== 'fly') { this.had = false; return false; } this.fresh = was <= 0;
    N.dir(w.s, t0); this.frame.copy(t0).multiplyScalar(N.speed * k); if (!this.had) { this.had = true; this.was.copy(t0); this.rel.copy(f.vel).sub(this.frame); this.rates.set(0, 0, 0); }
    // The line turns, and the ship with it.
    q1.setFromUnitVectors(this.was, t0); if (this.was.dot(t0) > 0.995) { f.quat.premultiply(q1).normalize(); this.rel.applyQuaternion(q1); } this.was.copy(t0);
    const gain = f.perf.turn, dead = Math.hypot(inp.x, inp.y) < 0.05 ? 0 : 1, e = damp(dead ? 6.5 : 10, dt), R = this.rates; R.x += (-curve(inp.y) * 1.05 * gain * dead - R.x) * e; R.y += (-curve(inp.x) * gain * dead - R.y) * e; R.z += (inp.roll * 1.6 - R.z) * e; q1.set(R.x * dt * 0.5, R.y * dt * 0.5, R.z * dt * 0.5, 1).normalize(); f.quat.multiply(q1).normalize();
    f.boost += ((inp.boost ? 1 : 0) - f.boost) * damp(3, dt); f.pulse *= Math.exp(-dt * 2); f.shake *= Math.exp(-dt * 5);
    if (inp.throttleUp) f.throttle = Math.min(1, f.throttle + dt * 0.75); if (inp.throttleDown) f.throttle = Math.max(0, f.throttle - dt * 0.95); this.back += ((inp.throttleDown && f.throttle <= 0 ? 1 : 0) - this.back) * damp(3, dt);
    const nose = a.set(0, 0, -1).applyQuaternion(f.quat), far = clamp((w.far - 250) / 1800, 0, 1), top = (430 + 260 * far) * clamp(f.perf.speed, 0.8, 1.25) * (1 + f.boost * 1.75), want = b.copy(nose).multiplyScalar(top * (f.throttle + f.boost * 0.4 * (1 - f.throttle))).addScaledVector(t0, -this.drop * this.back);
    if (inp.lift) want.addScaledVector(at.set(0, 1, 0).applyQuaternion(f.quat), inp.lift * 150); this.rel.lerp(want, damp(f.throttle < 0.03 && !inp.boost ? 2.6 : 2.1, dt)); this.lane(w, dt);
    f.vel.copy(this.frame).add(this.rel); f.pos.addScaledVector(f.vel, dt); this.solid(dt, f, c, knock); return true;
  }
  /** Nobody gets round a tunnel at a kilometre a second by hand. What the train drags along goes through with it, and so does the ship. */
  private lane(w: Where, dt: number) {
    const N = this.night, L = N.line, v = Math.max(200, N.speed + this.rel.dot(t0)); this.ahead = null; N.up(w.s, up); right.crossVectors(t0, up); let gx = 0, gy = 0, t = 9;
    const see = (s0: number, s1: number) => { const to = L.ahead(w.s, s0), len = s1 - s0; if (L.ahead(s0, w.s) <= len) return 0; return to < v * 5.5 ? to / v : -1; };
    for (const q of L.tunnels) { const s = see(q.s - q.len / 2 - 60, q.s + q.len / 2 + 40); if (s < 0) continue; this.ahead = { t: s, what: 'tunnel' }; t = s; const r = Math.hypot(w.x, w.y - 32), most = q.r - 48; if (r > most) { gx = -(w.x / r) * (r - most); gy = -((w.y - 32) / r) * (r - most); } }
    { const q = L.viaduct, s = see(q.s - q.len / 2 - 60, q.s + q.len / 2 + 60); if (s >= 0) { this.ahead = { t: s, what: 'bridge' }; t = s; if (w.y < 18) gy = 30 - w.y; } }
    if (L.by.k < 0.5) { const s = see(L.end - 9400, L.end + 500); if (s >= 0) { this.ahead = { t: s, what: 'hall' }; t = s; if (w.y < 92) gy = 100 - w.y; const s2 = see(L.end - HALL.back - 200, L.end + HALL.on + 60); if (s2 >= 0) { const r = Math.hypot(w.x, w.y); if (r > 205) { gx = -(w.x / r) * (r - 200); gy = -(w.y / r) * (r - 200); } }
      // The way out at the far end is only as big as an engine and its smoke.
      const s3 = N.speed > 40 ? see(L.end + HALL.on - 120, L.end + HALL.on + 60) : -1; if (s3 >= 0) { t = Math.min(t, s3); const r = Math.hypot(w.x, w.y - 20); if (r > 74) { gx = -(w.x / r) * (r - 72); gy = -((w.y - 20) / r) * (r - 72); } } } }
    if (gx || gy) { const d = Math.hypot(gx, gy), v2 = Math.min(1100, d / Math.max(0.3, t - 0.5) + 30), e = damp(t < 2 ? 9 : 4, dt), ux = gx / d, uy = gy / d, now = this.rel.dot(right) * ux + this.rel.dot(up) * uy; if (now < v2) { this.rel.addScaledVector(right, ux * (v2 - now) * e); this.rel.addScaledVector(up, uy * (v2 - now) * e); } }
  }
  private p: Where = { s: 0, x: 0, y: 0, far: 0, back: 0 };
  private solid(dt: number, f: Flight, c: WildCtx, knock: (k: Knock) => void) {
    const N = this.night, r = Math.min(24, c.me.radius * 0.7) + 2, w = N.where(f.pos, this.p); this.bump -= dt; let g1 = N.trainGap(w), g2 = N.landGap(f.pos, w); if (g1 > r && g2 > r) return; const train = g1 - r < g2 - r, g = train ? g1 : g2;
    // Which way is out.
    for (const k of ['x', 'y', 'z'] as const) { at.copy(f.pos); at[k] += 1.5; N.where(at, this.p); n[k] = (train ? N.trainGap(this.p) : N.landGap(at, this.p)) - g; } if (n.lengthSq() < 1e-9) N.up(w.s, n); n.normalize(); f.pos.addScaledVector(n, Math.min(r - g + 0.5, 70));
    const into = -(train ? this.rel : f.vel).dot(n); if (into > 0) this.rel.addScaledVector(n, into * (into > 40 ? 1.25 : 1)); if (this.bump <= 0 && (into > 25 || !train)) { this.bump = 0.55; knock({ speed: into, train, at: at.copy(f.pos).addScaledVector(n, -r), way: n }); }
  }
}
