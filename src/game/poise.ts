import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';
import { RAG, Rag, STAND, type Ragdoll } from './ragdoll';

/**
 * What keeps somebody on their feet, or gets them back there. It does not move anybody: it tells the joints of a `Ragdoll` where
 * they ought to be and how hard to try, and the joints, which have weight, do what they can. Being hit pushes them off their
 * balance; they step after it, and either catch it up or go over with their hands out. Metres, +Y up, axes of the ragdoll.
 */
const R = Rag, V = () => new THREE.Vector3(), a = V(), b = V();
/** Joints of somebody in the middle of something, laid out as `STAND`: half of it, the right side; the left is the same unless said. */
type Shape = readonly number[];
/** Sat on the ground, legs out in front, propped on both hands. */
const SAT: Shape = [0, 0.13, 0.05, 0, 0.62, 0.2, 0, 0.8, 0.12, 0.17, 0.58, 0.19, 0.27, 0.34, 0.3, 0.27, 0.07, 0.38, -0.17, 0.58, 0.19, -0.27, 0.34, 0.3, -0.27, 0.07, 0.38, 0.09, 0.12, 0.02, 0.13, 0.36, -0.3, 0.14, 0.07, -0.58, -0.09, 0.12, 0.02, -0.15, 0.2, -0.36, -0.17, 0.07, -0.75];
/** On hands and knees. */
const FOURS: Shape = [0, 0.5, 0.2, 0, 0.6, -0.3, 0, 0.62, -0.49, 0.18, 0.55, -0.3, 0.22, 0.3, -0.26, 0.2, 0.05, -0.34, -0.18, 0.55, -0.3, -0.22, 0.3, -0.26, -0.2, 0.05, -0.34, 0.09, 0.46, 0.2, 0.12, 0.07, 0.16, 0.12, 0.06, 0.55, -0.09, 0.46, 0.2, -0.12, 0.07, 0.16, -0.12, 0.06, 0.55];
/** Down on the left knee, with a hand on the right one. */
const KNEE: Shape = [0, 0.5, 0.06, 0, 0.98, -0.12, 0, 1.13, -0.22, 0.18, 0.93, -0.12, 0.27, 0.7, -0.22, 0.13, 0.56, -0.38, -0.18, 0.93, -0.12, -0.27, 0.67, -0.1, -0.26, 0.44, -0.2, 0.09, 0.47, 0.05, 0.13, 0.49, -0.36, 0.12, 0.07, -0.36, -0.09, 0.47, 0.05, -0.12, 0.07, 0.06, -0.12, 0.07, 0.47];
/** A shape, seconds to get into it, and how long they stay to think about it. */
type Beat = readonly [Shape, number, number];
const SITTING: readonly Beat[] = [[SAT, 0.85, 1.05], [KNEE, 0.75, 0.2], [STAND, 0.75, 0.05]];
const ROLLING: readonly Beat[] = [[FOURS, 0.95, 0.6], [KNEE, 0.6, 0.25], [STAND, 0.75, 0.05]];

export type PoiseState = 'reel' | 'fold' | 'lie' | 'rise' | 'up';
export class Poise {
  state: PoiseState = 'reel';
  /** Seconds in this state. */
  t = 0;
  /** Where they are standing, which way they are going, and which way they face. */
  x = 0; z = 0; y = 0; vx = 0; vz = 0; yaw = 0;
  private foot = [0, 0, 0, 0, 0, 0]; private from = [0, 0]; private step = -1; private st = 0;
  steps = 0;
  /** They will not catch this one: seconds until they stop trying, or none. */
  doom = Infinity;
  /** The joint that hurts, and whether there is anybody at home to hold it. */
  sore = -1; awake = true;
  private dx = 0; private dz = 0;
  private beats: readonly Beat[] = SITTING; private beat = 0; private bt = 0; private was = new Float64Array(RAG * 3); private slow = 1;
  constructor(readonly rag: Ragdoll, feet: THREE.Vector3, yaw: number, private seed = 0) { this.x = feet.x; this.y = feet.y; this.z = feet.z; this.yaw = yaw; this.plant(); }

  /** Feet where they are. */
  private plant() {
    const p = this.rag.p, f = this.foot;
    f[0] = p[R.ftR * 3]!; f[1] = 0; f[2] = p[R.ftR * 3 + 2]!; f[3] = p[R.ftL * 3]!; f[4] = 0; f[5] = p[R.ftL * 3 + 2]!; this.step = -1;
  }
  /** A place in their own axes: right, up, behind. */
  private put(i: number, x: number, y: number, z: number, k: number) {
    const s = this.rag.size, c = Math.cos(this.yaw), n = Math.sin(this.yaw), A = this.rag.aim, j = i * 3;
    // Facing (sin yaw, cos yaw); the right hand is on (-cos yaw, sin yaw).
    A[j] = this.x + (-c * x - n * z) * s; A[j + 1] = this.y + y * s; A[j + 2] = this.z + (n * x - c * z) * s; this.rag.pull[i] = k;
  }
  /** Pushed, metres a second. */
  shove(vx: number, vz: number) { this.vx += vx; this.vz += vz; this.rag.wake(); if (this.state === 'reel') this.t = Math.min(this.t, 0.3); }
  /** Stops trying. They go over the way they were going, hands first if they are awake to do it. */
  fold(awake: boolean) {
    if (this.state === 'fold' || this.state === 'lie') return;
    this.rag.speed(R.neck, a);
    const l = Math.hypot(a.x + this.vx, a.z + this.vz);
    if (l > 0.25) { this.dx = (a.x + this.vx) / l; this.dz = (a.z + this.vz) / l; } else { const k = this.seed & 1 ? 1 : -1; this.dx = Math.sin(this.yaw) * k; this.dz = Math.cos(this.yaw) * k; }
    this.state = 'fold'; this.t = 0; this.awake = awake; this.rag.firm = awake ? 0.8 : 0.35; this.rag.slack = awake ? 0.7 : 0.25;
  }
  /** Up again. `slow` is how much longer it takes than it would on a good day. */
  rise(slow: number, floor: number) {
    const g = this.rag;
    g.chest(a, b); g.wake();
    const back = a.y > 0.2 && (this.seed & 3) !== 1, l = Math.hypot(b.x, b.z);
    // On their back they sit up toward their feet. Otherwise it is over on to the front, and push.
    if (l > 0.15) this.yaw = back ? Math.atan2(-b.x, -b.z) : Math.atan2(b.x, b.z);
    g.at(R.pelvis, a); this.x = a.x; this.z = a.z; this.y = floor;
    this.beats = back ? SITTING : ROLLING; this.beat = 0; this.bt = 0; this.was.set(g.p); this.slow = slow; this.state = 'rise'; this.t = 0; this.vx = this.vz = 0; g.trying = true;
  }
  /** Whether they are past the part that is done on the floor. */
  get kneeling() { return this.state === 'rise' && this.beat > 0; }
  get sat() { return this.beats === SITTING; }

  update(dt: number, floor: (x: number, y: number, z: number) => number) {
    this.t += dt;
    if (this.state === 'reel') this.reel(dt, floor);
    else if (this.state === 'fold') this.brace(dt);
    else if (this.state === 'lie') this.lie();
    else if (this.state === 'rise') this.climb(dt, floor);
  }

  private reel(dt: number, floor: (x: number, y: number, z: number) => number) {
    const g = this.rag, s = g.size, f = this.foot, v = Math.hypot(this.vx, this.vz), A = g.aim;
    g.trying = true; g.firm = 0;
    // Feet on the ground take the speed out of it. In the middle of a step there is only the one.
    const k = Math.max(0, 1 - ((this.step < 0 ? 5.5 : 2.6) * dt) / Math.max(v, 1e-3));
    this.vx *= k; this.vz *= k; this.x += this.vx * dt; this.z += this.vz * dt; this.y = floor(this.x, this.y + 0.5 * s, this.z);
    const cx = (f[0]! + f[3]!) / 2, cz = (f[2]! + f[5]!) / 2, ox = this.x + this.vx * 0.16 - cx, oz = this.z + this.vz * 0.16 - cz;
    if (this.step < 0 && Math.hypot(ox, oz) > 0.15 * s) {
      // Whichever foot is further behind goes.
      const r = (f[0]! - this.x) * ox + (f[2]! - this.z) * oz, l = (f[3]! - this.x) * ox + (f[5]! - this.z) * oz;
      this.step = Math.abs(r - l) < 0.004 ? this.steps & 1 : r < l ? 0 : 1; this.st = 0; this.steps++; this.from[0] = f[this.step * 3]!; this.from[1] = f[this.step * 3 + 2]!;
    }
    if (this.step >= 0) {
      const i = this.step * 3, sd = this.step ? -1 : 1, c = Math.cos(this.yaw), n = Math.sin(this.yaw), tx = this.x + this.vx * 0.2 - c * 0.12 * sd * s, tz = this.z + this.vz * 0.2 + n * 0.12 * sd * s, q = Math.min(1, (this.st += dt / 0.2)), e = q * q * (3 - 2 * q);
      f[i] = this.from[0]! + (tx - this.from[0]!) * e; f[i + 2] = this.from[1]! + (tz - this.from[1]!) * e; f[i + 1] = Math.sin(q * Math.PI) * 0.11 * s;
      if (q >= 1) this.step = -1;
    }
    const give = clamp(1.25 - v * 0.12, 0.6, 1), soft = this.sore >= R.hiR ? 0.5 : 1, low = 0.05 + 0.045 * v + (soft < 1 ? 0.1 : 0);
    for (let i = 0; i < RAG; i++) this.put(i, STAND[i * 3]!, STAND[i * 3 + 1]! - (i < R.hiR || i === R.hiR || i === R.hiL ? low : 0), STAND[i * 3 + 2]!, JOINT[i]! * give);
    // The top half goes on the way it was sent for a while.
    const lean = clamp(v * 0.075, 0, 0.3) * s / Math.max(v, 1e-3);
    for (const [i, h] of LEAN) { A[i * 3]! += this.vx * lean * h; A[i * 3 + 2]! += this.vz * lean * h; }
    for (const [i, o] of [[R.ftR, 0], [R.ftL, 3]] as const) { A[i * 3] = f[o]!; A[i * 3 + 2] = f[o + 2]!; A[i * 3 + 1] = floor(f[o]!, this.y + 0.4 * s, f[o + 2]!) + 0.075 * s + f[o + 1]!; g.pull[i] = (this.step === o / 3 ? 0.07 : 0.12) * (this.sore === i || this.sore === i - 1 ? soft : 1); }
    // Arms out for balance, and one of them to wherever it hurts.
    const out = smoothstep(0.5, 1.8, v), w = Math.sin(this.t * 11 + this.seed) * 0.12;
    if (out > 0) { this.put(R.haR, 0.27 + 0.3 * out, 0.86 + 0.42 * out + w, -0.12, 0.012 * out); this.put(R.haL, -0.27 - 0.3 * out, 0.86 + 0.42 * out - w, -0.12, 0.012 * out); this.put(R.elR, 0.25 + 0.18 * out, 1.12 + 0.12 * out, 0, 0.006); this.put(R.elL, -0.25 - 0.18 * out, 1.12 + 0.12 * out, 0, 0.006); }
    this.nurse(0.02);
    if (this.t > this.doom) { this.fold(true); return; }
    g.at(R.neck, a);
    const off = Math.hypot(a.x - cx, a.z - cz) / s;
    if (off > 0.62 || (this.steps > 5 && v > 1) || a.y - this.y < 0.95 * s) { this.fold(true); return; }
    if (v < 0.08 && this.step < 0 && this.t > 0.5 && off < 0.3) { this.state = 'up'; this.t = 0; }
  }
  /** A hand goes to where it hurts. */
  private nurse(k: number) {
    const g = this.rag, i = this.sore;
    if (i < 0 || !this.awake) return;
    const left = i === R.shR || i === R.elR || i === R.haR || (i !== R.shL && i !== R.elL && i !== R.haL && i !== R.hiL && i !== R.knL && i !== R.ftL && (this.seed & 2) > 0), h = left ? R.haL : R.haR, j = i === R.pelvis ? R.neck : i, A = g.aim, p = g.p;
    if (i === R.ftR || i === R.ftL) return;
    const m = i === R.pelvis ? 0.45 : i === R.neck ? 0.25 : 0; g.chest(a, b);
    for (let c = 0; c < 3; c++) A[h * 3 + c] = p[j * 3 + c]! + (p[c]! - p[j * 3 + c]!) * m + (c === 0 ? a.x : c === 1 ? a.y : a.z) * 0.13 * g.size;
    g.pull[h] = k;
  }
  /** On the way down. */
  private brace(_dt: number) {
    const g = this.rag, s = g.size, A = g.aim;
    g.trying = this.t < 0.9;
    if (!g.trying) { g.relax(); this.state = 'lie'; this.t = 0; return; }
    g.pull.fill(0);
    if (!this.awake) { if (this.t > 0.12) { g.relax(); this.state = 'lie'; this.t = 0; } return; }
    g.at(R.neck, a);
    const high = a.y - this.y;
    // Falling on their hands, whichever way that is. Backwards it is elbows and swearing.
    if (high > 0.3 * s) for (const [h, sh] of [[R.haR, R.shR], [R.haL, R.shL]] as const) { const j = h * 3, q = sh * 3, p = g.p; A[j] = p[q]! + this.dx * 0.34 * s; A[j + 2] = p[q + 2]! + this.dz * 0.34 * s; A[j + 1] = Math.max(this.y + 0.05, p[q + 1]! - 0.42 * s); g.pull[h] = 0.02; }
    // And chins in.
    const n = R.head * 3, m = R.neck * 3; A[n] = g.p[m]! - this.dx * 0.06 * s; A[n + 1] = g.p[m + 1]! + 0.16 * s; A[n + 2] = g.p[m + 2]! - this.dz * 0.06 * s; g.pull[R.head] = 0.012;
  }
  /** Not still at once, if they are awake: knees up, and a hand on it. */
  private lie() {
    const g = this.rag;
    if (!this.awake || this.sore < 0 || this.t > 3.2 || !g.down) { if (g.trying) g.relax(); return; }
    g.trying = true; g.pull.fill(0); this.nurse(0.01);
    const k = 0.003 * (0.6 + 0.4 * Math.sin(this.t * 3.1 + this.seed)) * smoothstep(3.2, 2.4, this.t), A = g.aim, p = g.p;
    g.chest(a, b);
    for (const i of [R.knR, R.knL]) { for (let c = 0; c < 3; c++) A[i * 3 + c] = p[c]! * 0.6 + p[R.neck * 3 + c]! * 0.4 + (c === 0 ? a.x : c === 1 ? a.y : a.z) * 0.36 * g.size; g.pull[i] = i === R.knR ? k : k * 0.6; }
    this.rag.wake();
  }
  private climb(dt: number, floor: (x: number, y: number, z: number) => number) {
    const g = this.rag, B = this.beats[this.beat]!, S = B[0], to = B[1] * this.slow, q = Math.min(1, (this.bt += dt) / to), e = q * q * (3 - 2 * q), A = g.aim, was = this.was;
    g.trying = true; g.firm = 0; g.wake();
    if (S === STAND || S === KNEE) this.y += (floor(this.x, this.y + 0.6 * g.size, this.z) - this.y) * Math.min(1, dt * 12);
    for (let i = 0; i < RAG; i++) this.put(i, S[i * 3]!, S[i * 3 + 1]!, S[i * 3 + 2]!, (0.02 + 0.05 * e) * (i === R.haR || i === R.haL || i === R.elR || i === R.elL ? 0.5 : 1));
    // From where they were to where they mean to be, and not in a straight line through the floor.
    if (e < 1) for (let c = 0; c < RAG * 3; c++) A[c] = was[c]! + (A[c]! - was[c]!) * e;
    // Sat up, there is a moment to feel for bumps.
    if (S === SAT && this.bt > to) { const n = R.head * 3, p = g.p; for (let c = 0; c < 3; c++) A[R.haR * 3 + c] = p[n + c]!; A[R.haR * 3 + 1]! += 0.06; g.pull[R.haR] = 0.02; g.pull[R.elR] = 0; }
    if (this.bt < to + B[2] * this.slow) return;
    this.bt = 0; this.was.set(g.p);
    if (++this.beat >= this.beats.length) { this.beat--; this.state = 'up'; this.t = 0; return; }
    // Weight goes over the foot that is on the ground.
    if (this.beats[this.beat]![0] === STAND) { this.x += Math.sin(this.yaw) * 0.26 * g.size; this.z += Math.cos(this.yaw) * 0.26 * g.size; }
  }
}
/** How hard each joint tries to stay where it belongs in somebody standing. Hands hardly at all. */
const JOINT = [0.05, 0.034, 0.022, 0.032, 0.004, 0.002, 0.032, 0.004, 0.002, 0.045, 0.008, 0, 0.045, 0.008, 0];
const LEAN = [[R.pelvis, 0.35], [R.hiR, 0.35], [R.hiL, 0.35], [R.neck, 1], [R.shR, 1], [R.shL, 1], [R.head, 1.15]] as const;
