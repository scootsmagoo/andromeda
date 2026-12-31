import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { FlightInput } from '../../flight';
import { LONG, at, frame, stream, take, type Arm, type Frame, type Thing, type Track } from './course';

const V = () => new THREE.Vector3();
/** How far one must stay off the wall, as a share of the width; metres either side of the quick water that count as in it; what it adds; and what boost adds. */
const WALL = 0.88, CATCH = 95, SURGE = 0.42, BOOST = 0.5;
export type Bump = 'wall' | 'small' | 'big' | 'wheel';
export interface RideEvents { bump(kind: Bump, t: Thing | null, hard: number): void; glint(n: number, chain: number, at: THREE.Vector3): void; passed(t: Thing, near: number): void; wheel(t: Thing): void; caught(): void }

/**
 * A ship in the river. It is a distance along an arm and a place across it, and the nose only leans it about: the water does the rest. So nobody can get
 * lost, turn round or stop, and all there is to do is choose well and keep off things. World is the arm's own metres turned by `quat` and put at `origin`.
 */
export class Ride {
  arm!: Arm; dir: 1 | -1 = 1; s = 0; x = 0; y = 0; vx = 0; vy = 0; yaw = 0; pitch = 0; roll = 0; v = 0; surge = 0; /** Shares of the speed lost to the last knock. */ slow = 0; alt = false; time = 0; boost = 0; stun = 0;
  readonly origin = V(); readonly quat = new THREE.Quaternion(); readonly f: Frame = frame(); private g: Frame = frame(); private q = { x: 0, y: 0 };
  /** Glints still there, arm axes, four numbers each. */ glints = new Float32Array(0); taken = 0; chain = 0; bumps = 0; private best = 0; private since = 9; fresh = true;
  /** What has been smashed or used up, by id, and how far off each thing was last time. */ readonly gone = new Set<number>(); private rel = new Float32Array(0); private lee = new THREE.Quaternion(); private leeT = 1; private bend = V();
  readonly pos = V(); readonly vel = V(); readonly ship = new THREE.Quaternion(); readonly fwd = V();
  constructor(private on: RideEvents) {}

  private wheel: Thing | undefined;
  get track(): Track { return this.alt ? this.arm.alt : this.arm.main; }
  /** 0 to 1 of this arm behind us. */
  get done() { return clamp(this.dir > 0 ? this.s / LONG : 1 - this.s / LONG, 0, 1); }
  /** What kind of water this is. */
  get section() { return this.arm.sections.find((q) => this.s < q.b) ?? this.arm.sections[this.arm.sections.length - 1]!; }
  /** Somewhere along the arm, system space. */
  place(alt: boolean, s: number, x: number, y: number, out: THREE.Vector3, f = this.g) { at(alt ? this.arm.alt : this.arm.main, s, f); return out.set(f.x + f.rx * x + f.ux * y, f.y + f.ry * x + f.uy * y, f.z + f.rz * x + f.uz * y).applyQuaternion(this.quat).add(this.origin); }
  /** Which way things stand there: x right, y up, -z the way the arm runs in. */
  facing(out: THREE.Quaternion, f = this.g) { return out.setFromRotationMatrix(m4.makeBasis(a.set(f.rx, f.ry, f.rz), b.set(f.ux, f.uy, f.uz), c.set(-f.tx, -f.ty, -f.tz))).premultiply(this.quat); }

  /** Into an arm at one end or the other, from wherever the ship is and however it is pointing. */
  begin(arm: Arm, dir: 1 | -1, pos: THREE.Vector3 | null, quat: THREE.Quaternion | null, speed: number) {
    this.arm = arm; this.dir = dir; this.alt = false; this.vx = this.vy = this.yaw = this.pitch = this.roll = this.slow = this.surge = this.stun = 0; this.v = Math.max(700, speed); this.gone.clear(); this.fresh = true; this.wheel = arm.things.find((t) => t.kind === 'wheel'); this.rel = new Float32Array(arm.things.length).fill(NaN);
    this.s = dir > 0 ? 0 : LONG; this.x = this.y = 0; at(arm.main, this.s, this.f);
    if (pos) { a.copy(pos).sub(this.origin).applyQuaternion(q1.copy(this.quat).invert()); const f = this.f; b.set(a.x - f.x, a.y - f.y, a.z - f.z); this.s += b.x * f.tx + b.y * f.ty + b.z * f.tz; this.x = b.x * f.rx + b.y * f.ry + b.z * f.rz; this.y = b.x * f.ux + b.y * f.uy + b.z * f.uz; }
    this.pose(); this.leeT = 1; if (quat) { this.lee.copy(this.ship).invert().premultiply(quat); this.leeT = 0; }
    this.glints = new Float32Array(arm.glints.length * 4); arm.glints.forEach((g, i) => { at(g.alt ? arm.alt : arm.main, g.s, this.g); const f = this.g; this.glints.set([f.x + f.rx * g.x + f.ux * g.y, f.y + f.ry * g.x + f.uy * g.y, f.z + f.rz * g.x + f.uz * g.y, 1], i * 4); });
  }

  step(dt: number, inp: FlightInput, throttle: number) {
    const A = this.arm, d = this.dir, T = this.track, f = at(T, this.s, this.f), rough = take(T.rough, this.s), pace = take(T.pace, this.s); this.time += dt; this.since += dt; this.stun = Math.max(0, this.stun - dt * 1.4);
    const hold = 1 - this.stun * 0.75; this.yaw += (inp.x * 0.62 * hold - this.yaw) * damp(5.5, dt); this.pitch += (-inp.y * 0.52 * hold - this.pitch) * damp(5.5, dt); this.boost += ((inp.boost ? 1 : 0) - this.boost) * damp(2.2, dt);
    // ---- How fast.
    stream(A, this.alt, this.s, this.q); const lx = this.x - this.q.x, ly = this.y - this.q.y, off = Math.hypot(lx, ly), was = this.surge; this.surge = clamp(this.surge + (off < CATCH ? dt / 1.1 : off < CATCH * 1.8 ? -dt / 5 : -dt / 1.6), 0, 1); if (was < 0.5 && this.surge >= 0.5) this.on.caught();
    this.slow = Math.max(0, this.slow - dt / 2.4); const want = pace * (0.78 + 0.42 * throttle) * (1 + SURGE * smoothstep(0.1, 1, this.surge)) * (1 + BOOST * this.boost) * (1 - 0.5 * smoothstep(0, 1, this.slow)); this.v += (want - this.v) * damp(want < this.v ? 1.8 : 1.1, dt);
    // ---- Which way the water shoves. In a bend it throws you outward; in rapids it throws you about.
    const h = 256; at(T, clamp(this.s + d * h, 0, LONG), this.g); this.bend.set((this.g.tx - f.tx) / h, (this.g.ty - f.ty) / h, (this.g.tz - f.tz) / h).multiplyScalar(d); const k = clamp(this.v * this.v * 0.17, 0, 1.6e6), bx = this.bend.x * f.rx + this.bend.y * f.ry + this.bend.z * f.rz, by = this.bend.x * f.ux + this.bend.y * f.uy + this.bend.z * f.uz, t = this.time;
    let px = clamp(-bx * k, -150, 150), py = clamp(-by * k, -150, 150); if (rough > 0.02) { px += rough * 135 * (Math.sin(t * 2.3 + this.s * 0.0011) + 0.7 * Math.sin(t * 4.1 + 1.7)); py += rough * 135 * (Math.sin(t * 2.7 + 2.2 + this.s * 0.0013) + 0.7 * Math.sin(t * 3.7)); }
    // The quick water holds on to whoever is in it, a little.
    if (off < CATCH * 1.3) { px -= lx * 0.9; py -= ly * 0.9; }
    for (const e of A.eddies) { const z = Math.abs(e.s - this.s); if (z > e.r * 3 || e.alt !== this.alt) continue; const ex = e.x - this.x, ey = e.y - this.y, l = Math.hypot(ex, ey) || 1, p = 210 * smoothstep(e.r * 3, 0, z) * smoothstep(e.r * 1.8, e.r * 0.4, l); px += (ex / l) * p - (ey / l) * p * 0.8; py += (ey / l) * p + (ex / l) * p * 0.8; }
    // A wheel draws the water in after it, and whatever is in the water.
    const W = this.wheel; if (W && W.alt === this.alt) { const z = this.ahead(W); if (z > 0 && z < 1500) { const n = 0.9 * smoothstep(1500, 500, z); px += clamp((W.x - this.x) * n, -190, 190); py += clamp((W.y - this.y) * n, -190, 190); } }
    const R = f.r * WALL - 14, rr = Math.hypot(this.x, this.y) / R; if (rr > 0.72) { const p = 330 * smoothstep(0.72, 1.05, rr); px -= (this.x / (rr * R)) * p; py -= (this.y / (rr * R)) * p; }
    // ---- Where to. Right is right whichever way along it one goes.
    const most = 640 + 0.13 * this.v, tx = Math.sin(this.yaw) * most * d - inp.roll * 260 * d + px, ty = Math.sin(this.pitch) * most + inp.lift * 330 + py; this.vx += (tx - this.vx) * damp(4.2 - 2.6 * this.stun, dt); this.vy += (ty - this.vy) * damp(4.2 - 2.6 * this.stun, dt);
    const s0 = this.s; this.s += d * this.v * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    this.branch(); at(this.track, this.s, f); this.walls(); this.meet(s0, dt); this.gather(s0);
    const lean = -this.yaw * 0.95 + clamp(-bx * d * this.v * 0.55, -0.5, 0.5) + inp.roll * 0.35 + this.stun * Math.sin(t * 13) * 0.5; this.roll += (lean - this.roll) * damp(4, dt); this.leeT = Math.min(1, this.leeT + dt / 1.5); this.pose();
  }
  /** Which of the two ways round this is, once they have come apart: whichever has more room round the ship. */
  private branch() {
    const F = this.arm.fork; if (this.s < F.a || this.s > F.b) { this.alt = false; return; }
    const f = at(this.track, this.s, this.f), o = at(this.alt ? this.arm.main : this.arm.alt, this.s, this.g), X = f.x + f.rx * this.x + f.ux * this.y - o.x, Y = f.y + f.ry * this.x + f.uy * this.y - o.y, Z = f.z + f.rz * this.x + f.uz * this.y - o.z, x = X * o.rx + Y * o.ry + Z * o.rz, y = X * o.ux + Y * o.uy + Z * o.uz;
    if (Math.hypot(x, y) / o.r < Math.hypot(this.x, this.y) / f.r - 0.02) { this.alt = !this.alt; this.x = x; this.y = y; }
  }
  private walls() {
    const R = this.f.r * WALL - 14, l = Math.hypot(this.x, this.y); if (l <= R) return; const nx = this.x / l, ny = this.y / l, into = this.vx * nx + this.vy * ny; this.x = nx * R; this.y = ny * R; if (into <= 0) return;
    // Along the wall is only fast water and a wet wing. Into it is a bang.
    const hard = into > 210; this.vx -= nx * into * (hard ? 1.7 : 1); this.vy -= ny * into * (hard ? 1.7 : 1); if (hard && this.since > 0.4) { this.since = 0; this.bumps++; this.chain = 0; this.slow = Math.max(this.slow, 0.55); this.surge *= 0.3; this.stun = Math.max(this.stun, 0.4); this.on.bump('wall', null, into); }
  }
  /** Metres ahead (behind if less than nothing) of a thing in the water just now: it does not stay where it was, it comes along. */
  ahead(t: Thing) { return (t.s - this.s) * (1 - t.k) * this.dir; }
  /** And where that is along the arm. */
  where(t: Thing) { return t.s + t.k * (this.s - t.s); }
  private meet(s0: number, dt: number) {
    const L = this.arm.things; for (let i = 0; i < L.length; i++) {
      const t = L[i]!, z = this.ahead(t); if (z > 1500 || z < -900 || this.gone.has(t.id)) { this.rel[i] = z; continue; } const w = this.rel[i]!, off = t.alt === this.alt || this.s < this.arm.fork.a || this.s > this.arm.fork.b; this.rel[i] = z; if (!off) continue;
      const dx = this.x - t.x, dy = this.y - t.y, l = Math.hypot(dx, dy), step = this.v * (1 - t.k) * dt;
      if (w > 0 && z <= 0) { if (t.kind === 'wheel') { if (l < t.size * 0.93) this.on.wheel(t); else if (l < t.size * 1.3) this.knock(t, dx / l, dy / l, 'wheel'); } this.on.passed(t, l - t.r); }
      if (t.r <= 0) continue; const reach = t.r + 13; if (Math.hypot(l, Math.max(0, Math.abs(z) - step * 0.5)) < reach) { const e = l > 1 ? 1 / l : 0; if (t.r < 100) { this.gone.add(t.id); this.knock(t, dx * e, dy * e || 1, 'small'); } else { const room = Math.sqrt(Math.max(0, reach * reach - z * z)); if (l < room) { this.x = t.x + dx * e * room; this.y = t.y + (dy * e || 1) * room; } if (this.since > 0.7) this.knock(t, dx * e, dy * e || 1, 'big'); } }
    } void s0;
  }
  private knock(t: Thing, nx: number, ny: number, kind: Bump) { const p = kind === 'small' ? 330 : 520; this.vx = nx * p + this.vx * 0.2; this.vy = ny * p + this.vy * 0.2; this.since = 0; this.bumps++; this.chain = 0; this.slow = Math.max(this.slow, kind === 'small' ? 0.7 : 1); this.surge = 0; this.stun = 1; this.on.bump(kind, t, p); }
  private gather(s0: number) {
    const lo = Math.min(s0, this.s) - 45, hi = Math.max(s0, this.s) + 45, G = this.arm.glints; for (let i = 0; i < G.length; i++) { const g = G[i]!; if (g.s < lo) continue; if (g.s > hi) break; const o = i * 4 + 3; if (this.glints[o]! <= 0 || (g.alt !== this.alt && g.s > this.arm.fork.a + 3000 && g.s < this.arm.fork.b - 3000)) continue; if (Math.hypot(g.x - this.x, g.y - this.y) > 96) continue; this.glints[o] = 0; this.fresh = true; this.taken++; this.chain++; this.best = Math.max(this.best, this.chain); this.on.glint(this.taken, this.chain, this.place(g.alt, g.s, g.x, g.y, p1)); }
  }
  /** Works out where all that is in system space. */
  private pose() {
    const f = this.f, d = this.dir; this.pos.set(f.x + f.rx * this.x + f.ux * this.y, f.y + f.ry * this.x + f.uy * this.y, f.z + f.rz * this.x + f.uz * this.y).applyQuaternion(this.quat).add(this.origin);
    this.fwd.set(f.tx, f.ty, f.tz).multiplyScalar(d).applyQuaternion(this.quat); this.vel.set(f.tx * d * this.v + f.rx * this.vx + f.ux * this.vy, f.ty * d * this.v + f.ry * this.vx + f.uy * this.vy, f.tz * d * this.v + f.rz * this.vx + f.uz * this.vy).applyQuaternion(this.quat);
    m4.makeBasis(a.set(f.rx * d, f.ry * d, f.rz * d), b.set(f.ux, f.uy, f.uz), c.set(-f.tx * d, -f.ty * d, -f.tz * d)); this.ship.setFromRotationMatrix(m4).premultiply(this.quat).multiply(q1.setFromEuler(e.set(this.pitch, -this.yaw, this.roll, 'YXZ')));
    if (this.leeT < 1) this.ship.premultiply(q1.copy(this.lee).slerp(ID, smoothstep(0, 1, this.leeT)));
  }
  /** Where the river goes to from here, for the eye to follow. */
  gaze(far: number, out: THREE.Vector3) { return this.place(this.alt, clamp(this.s + this.dir * far, -far, LONG + far), this.x * 0.35, this.y * 0.35, out); }
}
const a = V(), b = V(), c = V(), p1 = V(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), e = new THREE.Euler(), ID = new THREE.Quaternion();
export const spinOf = (seed: number, t: number, rate: number, out: THREE.Quaternion) => { const u = (seed % 997) / 997, w = (seed % 613) / 613, z = u * 2 - 1, r = Math.sqrt(1 - z * z); return out.setFromAxisAngle(a.set(Math.cos(w * TAU) * r, z, Math.sin(w * TAU) * r), w * 9 + t * rate); };
export const lerpV = (x: THREE.Vector3, y: THREE.Vector3, k: number, o: THREE.Vector3) => o.set(lerp(x.x, y.x, k), lerp(x.y, y.y, k), lerp(x.z, y.z, k));
