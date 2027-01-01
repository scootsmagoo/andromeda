import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';

/**
 * One arm: forty joints that know how far apart they are, each pulled towards where a drawn curve says it ought to be and arriving when it
 * can. The far end is pulled least, so it comes round last and fastest. All in metres from the middle of the nest.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const JOINTS = 40;
const p0 = V(), p1 = V(), p2 = V(), p3 = V(), a = V(), b = V(), c = V(), d = V(), X = V(), Y = V();
/** Far end last: how far along each joint is, and how far it is from the one before, both as shares of the whole. */
const ALONG = new Float64Array(JOINTS), STEP = new Float64Array(JOINTS);
{ let n = 0; for (let i = 1; i < JOINTS; i++) { STEP[i] = lerp(1.7, 0.22, (i / (JOINTS - 1)) ** 0.8); n += STEP[i]!; } for (let i = 1; i < JOINTS; i++) { STEP[i]! /= n; ALONG[i] = ALONG[i - 1]! + STEP[i]!; } }
export { ALONG };

/** Something to be wound round: where, which way it lies, how thick, and how many joints of the arm go round it. */
export interface Coil { at: V3; axis: V3; r: number; joints: number; pitch: number }

export class Arm {
  readonly p = new Float64Array(JOINTS * 3); readonly v = new Float64Array(JOINTS * 3); private goal = new Float64Array(JOINTS * 3); private old = new Float64Array(JOINTS * 3);
  readonly up = new Float32Array(JOINTS * 3); readonly r = new Float32Array(JOINTS);
  /** Where it grows out of, and which way it sets off. */ readonly root = V(); readonly dir = V(0, 0, 1);
  /** Where the end of it is wanted, and which way it should come at it. */ readonly want = V(); readonly come = V(0, 0, 0);
  /** Which way it bows on the way there, and how hard. */ readonly bow = V(0, 1, 0); arch = 0;
  coil: Coil | null = null;
  /** How hard it is pulled (6 lazy, 90 a blow), how much it snakes about, and how much of it is out, 0 to 1. */ pull = 6; snake = 1; out = 1; private shown = -1;
  /** Skin: angry, pale, glad, struck, lit up before a blow; 0 to 1 each. */ anger = 0; pale = 0; joy = 0; hurt = 0; glow = 0;
  phase: number; constructor(readonly L: number, readonly thick: number, seed = 0) { this.phase = seed * 2.399; this.size(); }
  private size() { if (this.out === this.shown) return; this.shown = this.out; for (let i = 0; i < JOINTS; i++) { const u = i / (JOINTS - 1); this.r[i] = this.thick * (0.08 + 0.92 * (1 - u) ** 1.15) * smoothstep(0, 0.3, this.out) * (i === JOINTS - 1 ? 0.25 : 1); } }
  get tip() { return this.at(JOINTS - 1, d); }
  at(i: number, o: V3): V3 { return o.set(this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!); }
  velAt(i: number, o: V3): V3 { return o.set(this.v[i * 3]!, this.v[i * 3 + 1]!, this.v[i * 3 + 2]!); }
  /** Lays it out straight at once, for a start. */
  lay() { const L = this.L * this.out; for (let i = 0; i < JOINTS; i++) { a.copy(this.root).addScaledVector(this.dir, ALONG[i]! * L); a.toArray(this.p, i * 3); } this.v.fill(0); }
  step(dt: number, time: number) {
    if (dt <= 0) { this.frame(); return; } if (dt > 0.035) { const n = Math.min(4, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) this.step(dt / n, time - dt + (dt * (i + 1)) / n); return; }
    this.size(); const { p, v, goal, old } = this, L = this.L * Math.max(this.out, 0.02), K = this.coil, end = K ? JOINTS - K.joints : JOINTS;
    // The curve: out along the root, over, and in at the end.
    if (K) { X.set(0, 1, 0); if (Math.abs(K.axis.y) > 0.9) X.set(1, 0, 0); X.cross(K.axis).normalize(); Y.crossVectors(K.axis, X); p3.copy(K.at).addScaledVector(K.axis, -K.pitch * K.joints * 0.5).addScaledVector(X, K.r); } else p3.copy(this.want);
    p0.copy(this.root); const far = p0.distanceTo(p3), share = K ? ALONG[Math.max(1, end - 1)]! : 1, have = L * share, slack = clamp(1 - far / have, 0, 1);
    p1.copy(p0).addScaledVector(this.dir, have * 0.34).addScaledVector(this.bow, this.arch * have * 0.5); p2.copy(p3).addScaledVector(this.come, -have * 0.28).addScaledVector(this.bow, this.arch * have * 0.3);
    a.copy(p3).sub(p0); if (a.lengthSq() < 1) a.copy(this.dir); a.normalize(); b.set(0, 1, 0); if (Math.abs(a.y) > 0.92) b.set(1, 0, 0); X.crossVectors(a, b).normalize(); const Z = c.crossVectors(a, X), wave = have * 0.16 * Math.sqrt(slack) * this.snake, ph = this.phase + time * (0.35 + this.pull * 0.012);
    for (let i = 0; i < JOINTS; i++) {
      if (i < end) {
        const u = ALONG[i]! / share, k = 1 - u, w0 = k * k * k, w1 = 3 * k * k * u, w2 = 3 * k * u * u, w3 = u * u * u, e = Math.sin(Math.PI * Math.min(1, u)) * wave, s = Math.sin(u * 8.5 - ph) * e, q = Math.cos(u * 6.1 - ph * 0.8 + 1) * e;
        goal[i * 3] = p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3 + X.x * s + Z.x * q; goal[i * 3 + 1] = p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3 + X.y * s + Z.y * q; goal[i * 3 + 2] = p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3 + X.z * s + Z.z * q;
      } else if (K) {
        // Round and round, by as much as each joint is long.
        const n = i - end, seg = STEP[i]! * this.L, th = this.coilTurn(end, i) / Math.max(K.r, seg * 0.3); a.set(0, 1, 0); if (Math.abs(K.axis.y) > 0.9) a.set(1, 0, 0); a.cross(K.axis).normalize(); b.crossVectors(K.axis, a);
        d.copy(K.at).addScaledVector(K.axis, K.pitch * (n - K.joints * 0.5)).addScaledVector(a, Math.cos(th) * K.r).addScaledVector(b, Math.sin(th) * K.r); d.toArray(goal, i * 3);
      }
    }
    old.set(p); const drag = Math.exp(-(1.1 + Math.sqrt(this.pull) * 0.95) * dt);
    for (let i = 1; i < JOINTS; i++) { const u = i / (JOINTS - 1), k = this.pull * (K && i >= end ? 2.4 : lerp(1.7, 0.62, u)) * dt; for (let j = i * 3; j < i * 3 + 3; j++) { v[j] = (v[j]! + (goal[j]! - p[j]!) * k) * drag; p[j]! += v[j]! * dt; } }
    p[0] = p0.x; p[1] = p0.y; p[2] = p0.z;
    // Twice from the end back, so that a pull is felt up the arm, and then once from the root so that nothing is longer than it is.
    for (let n = 0; n < 2; n++) for (let i = JOINTS - 1; i > 1; i--) this.join(i, i - 1, STEP[i]! * L, 0.3);
    for (let i = 1; i < JOINTS; i++) this.join(i - 1, i, STEP[i]! * L, 1);
    const inv = 1 / dt; for (let j = 3; j < JOINTS * 3; j++) v[j] = clamp((p[j]! - old[j]!) * inv, -5000, 5000);
    this.frame();
  }
  private coilTurn(from: number, i: number) { return (ALONG[i]! - ALONG[from]!) * this.L * 0.92; }
  /** Brings joint `j` to `len` from joint `i`, or `k` of the way there. */
  private join(i: number, j: number, len: number, k: number) {
    const p = this.p, x = p[j * 3]! - p[i * 3]!, y = p[j * 3 + 1]! - p[i * 3 + 1]!, z = p[j * 3 + 2]! - p[i * 3 + 2]!, l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-6) { p[j * 3]! += len * k; return; }
    const f = (len / l - 1) * k; p[j * 3]! += x * f; p[j * 3 + 1]! += y * f; p[j * 3 + 2]! += z * f;
  }
  /** Which way its back is, carried along it without a twist. */
  private frame() {
    a.set(0, 1, 0); if (Math.abs(this.dir.y) > 0.9) a.set(1, 0, 0);
    for (let i = 0; i < JOINTS; i++) { const j = Math.min(JOINTS - 2, i); this.at(j + 1, b).sub(this.at(j, c)); if (b.lengthSq() < 1e-9) b.copy(this.dir); b.normalize(); a.addScaledVector(b, -a.dot(b)); if (a.lengthSq() < 1e-6) a.set(b.y, -b.z, b.x).addScaledVector(b, -(b.y * b.x - b.z * b.y + b.x * b.z)); if (a.lengthSq() < 1e-6) a.set(0, 1, 0); a.normalize(); a.toArray(this.up, i * 3); }
  }
  /** Metres from a point to its skin. Which joint was nearest is in `near`. */
  near = 0;
  gap(x: number, y: number, z: number, from = 0): number {
    const p = this.p; let g = Infinity; if (this.out < 0.05) return g;
    for (let i = from; i < JOINTS - 1; i++) {
      const o = i * 3, ax = p[o]!, ay = p[o + 1]!, az = p[o + 2]!, dx = p[o + 3]! - ax, dy = p[o + 4]! - ay, dz = p[o + 5]! - az, px = x - ax, py = y - ay, pz = z - az, l2 = dx * dx + dy * dy + dz * dz, k = l2 > 1e-6 ? clamp((px * dx + py * dy + pz * dz) / l2, 0, 1) : 0, ex = px - k * dx, ey = py - k * dy, ez = pz - k * dz, e = Math.sqrt(ex * ex + ey * ey + ez * ez) - this.r[i]! * (1 - k) - this.r[i + 1]! * k;
      if (e < g) { g = e; this.near = i + k; }
    }
    return g;
  }
  ease(dt: number, m: { anger?: number; pale?: number; joy?: number; glow?: number }, rate = 2.5) { const k = damp(rate, dt); this.anger += ((m.anger ?? 0) - this.anger) * k; this.pale += ((m.pale ?? 0) - this.pale) * k; this.joy += ((m.joy ?? 0) - this.joy) * k; this.glow += ((m.glow ?? 0) - this.glow) * damp(7, dt); this.hurt *= Math.exp(-3.2 * dt); }
}
