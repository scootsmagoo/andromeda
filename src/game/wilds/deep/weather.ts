import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../core/math';
import type { DeepSky } from '../../../render/wilds/deep-sky';
import type { Drift, Glows } from '../../../render/wilds/deep-glow';
import type { PlanetBody } from '../../../render/planet';
import { HIGH, LOW, eyeLight, type DeepPlan } from './plan';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface Bolt { on: boolean; t: number; k: number; pts: V3[]; n: number; arms: number; boom: number; near: number }

/** The plan again, read quickly: what the light and the air are like at one height. */
class Read {
  private a: Float32Array; private n = 256; readonly sun = new THREE.Color(); readonly amb = new THREE.Color(); readonly air = new THREE.Color(); haze = 0; below = 0; glow = 0;
  constructor(p: DeepPlan) { this.a = new Float32Array(this.n * 12); for (let i = 0; i < this.n; i++) { const s = p.at(LOW + (i / (this.n - 1)) * (HIGH - LOW)); this.a.set([...s.sun, ...s.amb, ...s.air, s.haze, s.below, s.glow], i * 12); } }
  at(y: number) {
    const f = clamp((y - LOW) / (HIGH - LOW), 0, 1) * (this.n - 1), i = Math.min(this.n - 2, Math.floor(f)), t = f - i, A = this.a, o = i * 12, g = (k: number) => A[o + k]! + (A[o + 12 + k]! - A[o + k]!) * t;
    this.sun.setRGB(g(0), g(1), g(2)); this.amb.setRGB(g(3), g(4), g(5)); this.air.setRGB(g(6), g(7), g(8)); this.haze = g(9); this.below = g(10); this.glow = g(11); return this;
  }
}
/** Light on the ship, lightning, and whatever is falling just now. */
export class Weather {
  readonly read: Read; private bolts: Bolt[] = Array.from({ length: 3 }, () => ({ on: false, t: 0, k: 0, pts: Array.from({ length: 40 }, V), n: 0, arms: 0, boom: 0, near: 0 })); private wait = 2; private was; private a = V(); private b = V(); private col = new THREE.Color(); private fall = V(); /** How bright the lightning is on the ship. */ lit = 0;
  onThunder: (near: number, big: number) => void = () => {};
  constructor(private plan: DeepPlan, private sky: DeepSky, private body: PlanetBody) { this.read = new Read(plan); const L = body.lit; this.was = { sun: L.uSunE.value.clone(), amb: L.uSkyAmb.value.clone(), star: L.uStarAmb.value.clone(), tau: L.uTau.value.clone() }; }
  strike(from: V3, to: V3, big = 1) {
    const f = this.bolts.findIndex((b) => !b.on), b = this.bolts[f < 0 ? 0 : f]!; b.on = true; b.t = 0; b.k = big; b.boom = -1;
    const n = 18, L = from.distanceTo(to); for (let i = 0; i <= n; i++) { const p = b.pts[i]!.copy(from).lerp(to, i / n); if (i && i < n) p.add(this.a.set(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(L * 0.05)); } b.n = n; b.arms = 0;
    for (let j = 0; j < 3; j++) { let at = 3 + Math.floor(Math.random() * (n - 6)); const s = b.n + 1 + j * 7, p = this.a.set(rnd(-1, 1), rnd(-1, 0), rnd(-1, 1)).normalize().multiplyScalar(L * 0.05); b.pts[s]!.copy(b.pts[at]!); for (let i = 1; i < 7; i++) b.pts[s + i]!.copy(b.pts[s + i - 1]!).add(p).add(this.b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(L * 0.025)); at++; b.arms++; }
  }
  update(dt: number, time: number, me: V3, alt: number, cam: V3, sun: V3, glows: Glows, drift: Drift, near: boolean) {
    // Somewhere in the belt, a few kilometres off, more often the nearer to the middle of it one is.
    const belt = smoothstep(-17e3, -27e3, alt) * smoothstep(-52e3, -40e3, alt); this.wait -= dt * belt; if (belt > 0.02 && this.wait < 0) { this.wait = rnd(0.5, 3.4); const an = rnd(0, 6.283), d = rnd(1800, 9e3); this.a.set(me.x + Math.cos(an) * d, clamp(me.y + rnd(1000, 5000), -31e3, -21e3), me.z + Math.sin(an) * d); this.b.copy(this.a).add(new THREE.Vector3(rnd(-3500, 3500), rnd(-9000, -4000), rnd(-3500, 3500))); const p = this.a.clone(), q = this.b.clone(); this.strike(p, q, rnd(0.6, 1.4)); }
    let lit = 0; const S = this.plan.spark; this.bolts.forEach((b, i) => {
      const F = this.sky.flash[i]!; if (!b.on) { F.w = 0; return; } b.t += dt; const m = b.pts[9]!, d = m.distanceTo(me), k = b.k * Math.exp(-b.t * 5) * (0.35 + 0.65 * Math.abs(Math.sin(b.t * 47))) * (b.t < 0.1 ? 1 : 0.8); F.set(m.x, m.y, m.z, k * 6); lit += (k * 5) / (1 + d * d * 1.2e-7);
      if (b.boom < 0) { b.boom = Math.min(2.6, d / 3200); b.near = clamp(1.15 - d / 11e3, 0.08, 1); } if (b.t > b.boom && b.boom >= 0 && b.near) { this.onThunder(b.near, b.k); b.near = 0; }
      if (k > 0.03 && b.t < 0.7) { const q = k * 26; for (let j = 0; j < b.n; j++) glows.line(b.pts[j]!, b.pts[j + 1]!, 12 * b.k, S[0] * q, S[1] * q, S[2] * q); for (let a = 0; a < b.arms; a++) for (let j = 0; j < 6; j++) glows.line(b.pts[b.n + 1 + a * 7 + j]!, b.pts[b.n + 2 + a * 7 + j]!, 6 * b.k, S[0] * q * 0.35, S[1] * q * 0.35, S[2] * q * 0.35); }
      if (b.t > 3) b.on = false;
    }); this.lit = lit;
    // The ship is lit by the same sums as everything else in there.
    const L = this.body.lit, W = this.was, k = near ? smoothstep(16e3, 1500, alt) : 0, r = this.read.at(alt), e = eyeLight(me.x, alt, me.z, sun.x, sun.y, sun.z), c = this.col, H = this.plan.heat;
    c.setRGB(lerp(r.sun.r, 1, e), lerp(r.sun.g, 0.9, e), lerp(r.sun.b, 0.76, e)).multiply(W.sun); L.uSunE.value.copy(W.sun).lerp(c, k); L.uTau.value.copy(W.tau).multiplyScalar(1 - k);
    const hot = r.below * (0.12 + 1.6 * r.glow); c.setRGB(r.amb.r * 2.6 + H[0] * hot + S[0] * lit * 1.4, r.amb.g * 2.6 + H[1] * hot + S[1] * lit * 1.4, r.amb.b * 2.6 + H[2] * hot + S[2] * lit * 1.4); L.uSkyAmb.value.copy(W.amb).lerp(c, k); L.uStarAmb.value.copy(W.star).lerp(c.setRGB(0.05, 0.052, 0.058), k);
    // Whatever is in the air. Each height has its own.
    let amount = 0, fat = 0.3, box = 240; const f = this.fall.set(0, 0, 0);
    if (alt > -13.5e3) { amount = smoothstep(8e3, 2e3, alt) * 0.5; f.set(14, 2, 6); c.copy(r.air).multiplyScalar(0.7); fat = 0.1; }
    else if (alt > -25.5e3) { amount = smoothstep(-13.5e3, -16e3, alt); f.set(9, -26, 5); c.setRGB(1, 1.02, 1.08).multiplyScalar(0.12 + r.amb.g * 1.3 + r.sun.g * 1.5); fat = 0.42; }
    else if (alt > -41e3) { amount = 0.8; f.set(120, -90, 60); c.setRGB(S[0], S[1], S[2]).multiplyScalar(0.2 + lit * 0.6); fat = 0.11; box = 320; }
    else { amount = 1; f.set(4, -240, 3); if (this.plan.ice) c.setRGB(0.55 + 0.45 * H[0], 0.55 + 0.45 * H[1], 0.55 + 0.45 * H[2]).multiplyScalar(0.8); else c.setRGB(H[0], H[1] + 0.12, H[2] + 0.04).multiplyScalar(1.6); fat = this.plan.ice ? 0.16 : 0.2; box = 360; }
    drift.update(dt, time, cam, f, c, amount * (near ? 1 : 0), fat, box);
  }
  dispose() { const L = this.body.lit, W = this.was; L.uSunE.value.copy(W.sun); L.uSkyAmb.value.copy(W.amb); L.uStarAmb.value.copy(W.star); L.uTau.value.copy(W.tau); for (const f of this.sky.flash) f.w = 0; }
}
