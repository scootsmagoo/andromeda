import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../../../core/math';
import type { P3 } from '../../life-mesh';

/**
 * How a body plan is moved. A skeleton is a list of bones, each with the two points it runs between when nothing is bent; `Pose` says where
 * they are now, once a frame, in the animal's own axes (+X its left, +Y up, +Z the nose; body units). Nothing here makes garbage.
 */
type V3 = THREE.Vector3;
export interface Bone { /** Where it turns, and where it ends. */ a: P3; b: P3; /** Which way its back faces: knees, for a leg. Any direction not along it. */ up?: P3 }
const RING = 384, ring = Array.from({ length: RING }, () => new THREE.Vector3()); let at = 0;
/** A vector to work with, good until a few hundred more have been asked for: never keep one. */
export const t3 = (x = 0, y = 0, z = 0) => ring[(at = (at + 1) % RING)]!.set(x, y, z);
const QR = Array.from({ length: 64 }, () => new THREE.Quaternion()); let qat = 0; const eu = new THREE.Euler(), ab = new THREE.Vector3();
/** A turn: round X (nose down), then Y (to its left), then Z (leaning to its right), as Euler YXZ. */
export const turn = (x = 0, y = 0, z = 0) => QR[(qat = (qat + 1) % 64)]!.setFromEuler(eu.set(x, y, z, 'YXZ'));

/** Something rigid the rest hangs from: where its middle is, and how it is turned. `rest` is where that middle was to begin with. */
export class Frame {
  readonly p = new THREE.Vector3(); readonly q = new THREE.Quaternion();
  constructor(readonly rest: V3 = new THREE.Vector3()) {}
  set(p: V3, q: THREE.Quaternion) { this.p.copy(p); this.q.copy(q); return this; }
  /** Where a point of the resting body has got to. */
  at(x: number, y: number, z: number) { const v = t3(x, y, z).sub(this.rest); return v.applyQuaternion(this.q).add(this.p); }
  dir(x: number, y: number, z: number) { return t3(x, y, z).applyQuaternion(this.q); }
}

export class Pose {
  /** Three rows of four for every bone: what the shader reads. */
  readonly m: Float32Array; readonly n: number;
  private R0: Float32Array; private L0: Float32Array;
  constructor(readonly bones: readonly Bone[]) {
    this.n = bones.length; this.m = new Float32Array(this.n * 12); this.R0 = new Float32Array(this.n * 9); this.L0 = new Float32Array(this.n);
    const z = new THREE.Vector3(), y = new THREE.Vector3(), x = new THREE.Vector3();
    bones.forEach((b, i) => { z.set(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2]); this.L0[i] = z.length() || 1; if (z.lengthSq() < 1e-9) z.set(0, 0, 1); z.normalize(); y.set(...(b.up ?? [0, 1, 0])); basis(z, y, x); this.R0.set([x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z], i * 9); });
    for (let i = 0; i < this.n; i++) this.m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * 12);
  }
  len(i: number) { return this.L0[i]!; }
  /** The bone's own `a` goes to `p`, turned by `q`, this much larger. */
  put(i: number, p: V3, q: THREE.Quaternion, k = 1, ky = k, kz = k) {
    const { x, y, z, w } = q, o = i * 12, m = this.m, a = this.bones[i]!.a;
    m[o] = (1 - 2 * (y * y + z * z)) * k; m[o + 1] = 2 * (x * y - z * w) * ky; m[o + 2] = 2 * (x * z + y * w) * kz;
    m[o + 4] = 2 * (x * y + z * w) * k; m[o + 5] = (1 - 2 * (x * x + z * z)) * ky; m[o + 6] = 2 * (y * z - x * w) * kz;
    m[o + 8] = 2 * (x * z - y * w) * k; m[o + 9] = 2 * (y * z + x * w) * ky; m[o + 10] = (1 - 2 * (x * x + y * y)) * kz; this.move(o, p, a);
  }
  private move(o: number, p: V3, a: P3) { const m = this.m; m[o + 3] = p.x - m[o]! * a[0] - m[o + 1]! * a[1] - m[o + 2]! * a[2]; m[o + 7] = p.y - m[o + 4]! * a[0] - m[o + 5]! * a[1] - m[o + 6]! * a[2]; m[o + 11] = p.z - m[o + 8]! * a[0] - m[o + 9]! * a[1] - m[o + 10]! * a[2]; }
  /** Fixed to a frame, as it was. */
  hang(i: number, f: Frame, k = 1) { const a = this.bones[i]!.a; this.put(i, f.at(a[0], a[1], a[2]), f.q, k); }
  /** Runs from `a` to `b`, stretching if it must; `up` is where its back faces; `thick` how fat it has grown. */
  seg(i: number, a: V3, b: V3, up: V3, thick = 1) {
    sz.copy(b).sub(a); const l = sz.length(); if (l < 1e-6) sz.set(0, 1, 0); else sz.divideScalar(l); sy.copy(up); basis(sz, sy, sx);
    const R = this.R0, r = i * 9, k = Math.max(0.02, l / this.L0[i]!), o = i * 12, m = this.m, g = (c: number, x: number, y: number, z: number) => { for (let j = 0; j < 3; j++) m[o + c * 4 + j] = x * thick * R[r + j]! + y * thick * R[r + 3 + j]! + z * k * R[r + 6 + j]!; };
    g(0, sx.x, sy.x, sz.x); g(1, sx.y, sy.y, sz.y); g(2, sx.z, sy.z, sz.z); this.move(o, a, this.bones[i]!.a);
  }
  /** Out of sight, for houses not lived in and the like: all of it into one point. */
  gone(i: number, p: V3) { const o = i * 12; this.m.fill(0, o, o + 12); this.m[o + 3] = p.x; this.m[o + 7] = p.y; this.m[o + 11] = p.z; }
  /** A chain of bones from `first`, through these points. */
  string(first: number, pts: readonly V3[], n: number, up: V3, thick = 1) { for (let i = 0; i < n; i++) this.seg(first + i, pts[i]!, pts[i + 1]!, up, thick); }
  /** Two bones from `hip` to `foot`, bending towards `pole` (a direction). Gives back the knee. */
  reach(i: number, j: number, hip: V3, foot: V3, pole: V3, thick = 1): V3 {
    const l1 = this.L0[i]!, l2 = this.L0[j]!, d = t3().copy(foot).sub(hip), far = Math.max(1e-4, d.length()), L = Math.min(far, (l1 + l2) * 0.999); d.divideScalar(far);
    const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), p = t3().copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-8) p.set(0, 0, 1).addScaledVector(d, -d.z); p.normalize();
    const k = far > L ? far / L : 1, knee = t3().copy(hip).addScaledVector(d, l1 * c * k).addScaledVector(p, l1 * Math.sqrt(Math.max(0, 1 - c * c)));
    this.seg(i, hip, knee, p, thick); this.seg(j, knee, foot, p, thick); return knee;
  }
  /** Where a point of the resting body is now, if it hangs from bone `i`. */
  where(i: number, p: P3, out: V3) { const m = this.m, o = i * 12; return out.set(m[o]! * p[0] + m[o + 1]! * p[1] + m[o + 2]! * p[2] + m[o + 3]!, m[o + 4]! * p[0] + m[o + 5]! * p[1] + m[o + 6]! * p[2] + m[o + 7]!, m[o + 8]! * p[0] + m[o + 9]! * p[1] + m[o + 10]! * p[2] + m[o + 11]!); }
}
const sx = new THREE.Vector3(), sy = new THREE.Vector3(), sz = new THREE.Vector3();
function basis(z: V3, y: V3, x: V3) { y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < 1e-8) { y.set(0, 1, 0).addScaledVector(z, -z.y); if (y.lengthSq() < 1e-6) y.set(1, 0, 0).addScaledVector(z, -z.x); } y.normalize(); x.crossVectors(y, z); }

/** What it looks as though it is thinking. */
export type Mood = 'calm' | 'wary' | 'afraid' | 'cross' | 'asleep' | 'keen';
/**
 * One of them, as its plan sees it while posing: where it stands on a flat map (metres, x and z), how it is moving, what it is in the mood
 * for, and somewhere to keep things from one frame to the next. The same whether it is out in a herd, under a saddle or having its picture taken.
 */
export class Stance {
  /** Map metres, heading (0 is +z, a quarter turn is +x), metres a second, and how fast it turns. */ x = 0; z = 0; head = 0; v = 0; spin = 0;
  /** Metres to a body unit; its own two numbers, 0 to 1. */ s = 1; ph = 0; shade = 0;
  /** Seconds, and since it was last posed. */ t = 0; dt = 0;
  /** Height of the ground under it, metres over the datum. */ y = 0;
  /** 0 to 1: eating, sunk down, out of sight; -1 to 1 head up; radians its head is turned to its left; flinching; off its feet; night. */ down = 0; low = 0; hide = 0; up = 0; look = 0; flinch = 0; limp = 0; dark = 0;
  /** Where the player is, map metres from it, and how far. */ px = 0; pz = 1e4; pd = 1e4;
  mood: Mood = 'calm';
  /** Which way the sun is: map x, height (the sine of how high it stands), map z. */ readonly sun = new THREE.Vector3(0.5, 0.7, 0.5);
  /** How flushed it is and how brightly lit, 0 to 1: the shader reads these. */ flush = 0; glow = 0;
  /** Posed for somebody's portrait or under a saddle: no pranks. */ tame = false;
  /** Metres it goes at a comfortable walk, and the most it can do. */ walk = 1; dash = 5;
  /** Feet that have come down since the beginning, how hard the last one did, and the last thing it did worth hearing. */ falls = 0; heavy = 0; cry = ''; cries = 0;
  /** Anything the plan likes to keep. */ readonly n: number[] = []; feet: Feet | null = null; kept: unknown = null;
  /** Height of the ground at a map point, metres over the datum. */ high: (x: number, z: number) => number = () => this.y;
  /** How much higher the ground is there than underfoot, body units: looked up now and then and remembered in slot `i` of its own, as asking the ground is the dearest thing there is. */
  rise(i: number, x: number, z: number, every = 5) { const r = this.hills, k = this.tick; if (r[i] === undefined || (k + i) % every === 0) { const h = clamp((this.high(x, z) - this.y) / this.s, -1.5, 1.5); r[i] = r[i] === undefined ? h : r[i]! + (h - r[i]!) * 0.6; } return r[i]!; }
  private readonly hills: number[] = []; /** Times it has been posed. */ tick = 0;
  /** From a map point to its own axes, body units. */
  local(x: number, z: number, h: number) { const dx = x - this.x, dz = z - this.z, c = Math.cos(this.head), s = Math.sin(this.head), k = 1 / this.s; return t3((dz * s - dx * c) * k, (h - this.y) * k, (dx * s + dz * c) * k); }
  /** A map direction in its own axes. */
  into(x: number, y: number, z: number) { const c = Math.cos(this.head), s = Math.sin(this.head); return t3(z * s - x * c, y, x * s + z * c); }
  /** And back: map x, height, map z. */
  world(x: number, y: number, z: number) { const c = Math.cos(this.head), s = Math.sin(this.head); return t3(this.x + (z * s - x * c) * this.s, this.y + y * this.s, this.z + (z * c + x * s) * this.s); }
  /** Something that follows `to` with a will of its own: `hz` how quickly, `hard` 1 stops dead and less swings past. Kept in slot `i`, for good. */
  spring(i: number, to: number, hz: number, hard = 0.5) { const n = this.n, j = i * 2; if (n[j] === undefined || !Number.isFinite(n[j]!)) { n[j] = to; n[j + 1] = 0; } const w = hz * 6.283, dt = Math.min(this.dt, 0.05); n[j + 1] = (n[j + 1]! + (to - n[j]!) * w * w * dt) / (1 + 2 * hard * w * dt + w * w * dt * dt); n[j] = n[j]! + n[j + 1]! * dt; return n[j]!; }
  /** The same without the swinging. */
  ease(i: number, to: number, rate: number) { const n = this.n, j = i * 2; n[j] = n[j] === undefined ? to : n[j]! + (to - n[j]!) * damp(rate, this.dt); return n[j]!; }
  /** 0 to 1 and back, now and then: once every `every` seconds or so, for `len` of them, at its own times. */
  now(every: number, len: number, salt = 0) { const k = this.t / every + this.ph * 7.3 + salt * 0.37, i = Math.floor(k), f = (k - i) * every; if (((i * 73 + salt * 31 + Math.floor(this.ph * 997)) % 5) < 2 || f > len) return 0; return Math.sin((f / len) * Math.PI); }
  say(what: string) { this.cry = what; this.cries++; }
}

/**
 * Feet that stay where they are put. Each has a place under the body it would like to be; when the body has left it far enough behind it is
 * picked up and put down ahead, on the ground as it really lies. `groups` take turns, so that somebody is always standing.
 */
export class Feet {
  private px: number[]; private pz: number[]; private py: number[]; private fx: number[]; private fz: number[]; private fy: number[]; private tx: number[]; private tz: number[]; private ty: number[]; private u: number[]; private len: number[];
  private made = false; readonly n: number; private k: number;
  /** Foot `i` in the animal's own axes, body units, from the last `step`; and how far through the air it is, 0 on the ground. */
  readonly at: V3[]; readonly air: number[];
  constructor(readonly home: readonly (readonly [number, number])[], readonly o: { /** Longest step, body units. */ step: number; /** How high a foot is lifted, body units, and how long it takes at a stroll, seconds. */ lift: number; time: number; groups: readonly number[]; /** At rest, how far out of place a foot is left. */ slack?: number; /** Put down with a thump worth shaking the ground for, 0 to 1. */ heavy?: number }) {
    const n = (this.n = home.length), z = () => new Array<number>(n).fill(0); this.px = z(); this.pz = z(); this.py = z(); this.fx = z(); this.fz = z(); this.fy = z(); this.tx = z(); this.tz = z(); this.ty = z(); this.u = z().map(() => 1); this.len = z().map(() => 1); this.air = z(); this.at = Array.from({ length: n }, () => new THREE.Vector3()); this.k = Math.max(...o.groups) + 1;
  }
  /** `wide` spreads or draws in all of them. */
  step(S: Stance, wide = 1) {
    const { home, o, n } = this, s = S.s, c = Math.cos(S.head), sn = Math.sin(S.head), step = o.step * s, v = Math.abs(S.v) + Math.abs(S.spin) * step * 0.5, T = Math.min(o.time, step / Math.max(0.05, v * this.k)), L = Math.min(step, v * T * this.k), dir = Math.sign(S.v) || 1;
    const fresh = !this.made; this.made = true; let busy = -1; for (let i = 0; i < n; i++) if (this.u[i]! < 1) busy = o.groups[i]!;
    let worst = -1, far = 0;
    for (let i = 0; i < n; i++) {
      const hx = home[i]![0] * wide, hz = home[i]![1] * wide, X = S.x + (hz * sn - hx * c) * s, Z = S.z + (hz * c + hx * sn) * s;
      let ex = X - this.px[i]!, ez = Z - this.pz[i]!, e = Math.hypot(ex, ez);
      if (fresh || e > step * 2.6 + 0.3) { this.px[i] = X; this.pz[i] = Z; this.py[i] = S.high(X, Z); this.u[i] = 1; this.air[i] = 0; }
      else if (this.u[i]! < 1) {
        const u = (this.u[i] = Math.min(1, this.u[i]! + S.dt / this.len[i]!));
        if (u < 0.72) { const left = (1 - u) * this.len[i]!, a = S.head + S.spin * left, ca = Math.cos(a), sa = Math.sin(a), ahead = S.v * left + (L / 2) * dir * (v > 0.05 ? 1 : 0); this.tx[i] = S.x + sa * ahead + (hz * sa - hx * ca) * s; this.tz[i] = S.z + ca * ahead + (hz * ca + hx * sa) * s; if (u < 0.3 || u > 0.6) this.ty[i] = S.high(this.tx[i]!, this.tz[i]!); }
        const q = u * u * (3 - 2 * u); this.px[i] = lerp(this.fx[i]!, this.tx[i]!, q); this.pz[i] = lerp(this.fz[i]!, this.tz[i]!, q); const h = Math.sin(Math.PI * Math.pow(u, 0.85)); this.py[i] = lerp(this.fy[i]!, this.ty[i]!, q) + h * o.lift * s * clamp(L / (step * 0.5), 0.35, 1); this.air[i] = h;
        if (u >= 1) { this.air[i] = 0; S.falls++; S.heavy = o.heavy ?? 0; }
      } else if (e > far && S.limp < 0.1) { ex = ex * sn + ez * c; if (e > (v > 0.05 * s ? Math.max(L * 0.5, step * 0.08) : (o.slack ?? 0.25) * step)) { far = e; worst = i; } }
    }
    // Whoever is furthest behind goes first, and all of its group with it.
    if (worst >= 0 && (busy < 0 || busy === o.groups[worst])) { const g = o.groups[worst]!; for (let i = 0; i < n; i++) if (o.groups[i] === g && this.u[i]! >= 1) { this.u[i] = 0; this.len[i] = Math.max(0.06, T * (v > 0.05 * s ? 1 : 0.7)); this.fx[i] = this.px[i]!; this.fz[i] = this.pz[i]!; this.fy[i] = this.py[i]!; this.ty[i] = this.py[i]!; } }
    for (let i = 0; i < n; i++) { const p = S.local(this.px[i]!, this.pz[i]!, this.py[i]!); if (S.limp > 0) p.lerp(t3(home[i]![0] * (1 + 0.15 * Math.sin(i * 7 + S.ph * 9)), 0.12 + 0.1 * Math.sin(i * 3.1), home[i]![1] * 0.8), S.limp); this.at[i]!.copy(p); }
    return this.at;
  }
  /** The middle of all the feet and how the ground lies under them: height at the origin, rise to the left and ahead. */
  plane(out: { y: number; left: number; ahead: number }) { let y = 0, l = 0, a = 0, xx = 1e-4, zz = 1e-4; for (let i = 0; i < this.n; i++) { const p = this.at[i]!, q = this.air[i]! * this.o.lift * 0.9; y += p.y - q; } y /= this.n; for (let i = 0; i < this.n; i++) { const p = this.at[i]!, h = p.y - this.air[i]! * this.o.lift * 0.9 - y; l += h * p.x; xx += p.x * p.x; a += h * p.z; zz += p.z * p.z; } out.y = y; out.left = clamp(l / xx, -0.8, 0.8); out.ahead = clamp(a / zz, -0.8, 0.8); return out; }
}
export const lie = { y: 0, left: 0, ahead: 0 };
/** A rope of `n` points that hangs off `from` and drags behind, map metres kept in `store`. */
export class Rope {
  readonly p: V3[]; private was: V3[]; private made = false;
  constructor(readonly n: number, readonly gap: number) { this.p = Array.from({ length: n + 1 }, () => new THREE.Vector3()); this.was = this.p.map(() => new THREE.Vector3()); }
  /** Points are kept in the world (`S.world` axes: map x, height, map z) and given back in the animal's own. `fall` pulls down, `air` slows; `floor` keeps it off the ground. */
  step(S: Stance, from: V3, out: V3[], o: { fall: number; air: number; floor?: boolean; push?: V3; /** Which way it would like to stick out, own axes. */ aim?: V3; stiff?: number }) {
    const { p, was, n } = this, g = this.gap * S.s, a = S.world(from.x, from.y, from.z), dt = Math.min(0.05, S.dt); if (!this.made || a.distanceToSquared(p[0]!) > (g * n * 2) ** 2) { this.made = true; for (let i = 0; i <= n; i++) { const q = o.aim ?? t3(0, 0, -1); p[i]!.copy(S.world(from.x + q.x * this.gap * i, from.y + q.y * this.gap * i, from.z + q.z * this.gap * i)); was[i]!.copy(p[i]!); } }
    const aim = o.aim ? S.world(o.aim.x, o.aim.y, o.aim.z).sub(S.world(0, 0, 0)).normalize() : null; p[0]!.copy(a); was[0]!.copy(a);
    for (let i = 1; i <= n; i++) { const q = p[i]!, w = was[i]!, k = Math.exp(-o.air * dt), vx = (q.x - w.x) * k, vy = (q.y - w.y) * k, vz = (q.z - w.z) * k; w.copy(q); q.x += vx; q.y += vy - o.fall * dt * dt; q.z += vz; if (o.push) q.addScaledVector(o.push, dt * dt); if (aim) { ab.copy(p[i - 1]!).addScaledVector(aim, g); q.lerp(ab, damp(o.stiff ?? 3, dt)); } }
    for (let k = 0; k < 2; k++) for (let i = 1; i <= n; i++) { const q = p[i]!, w = p[i - 1]!; ab.copy(q).sub(w); const l = ab.length() || 1; q.copy(w).addScaledVector(ab, g / l); if (o.floor) { const h = S.y + 0.03 * S.s; if (q.y < h) q.y = h; } }
    for (let i = 0; i <= n; i++) out[i]!.copy(S.local(p[i]!.x, p[i]!.z, p[i]!.y)); return out;
  }
}
/** Room for a string of `n` bones: one point more than that. */
export const points = (n: number): V3[] => Array.from({ length: n + 1 }, () => new THREE.Vector3());
/** A curve through the air from a to d, by way of two handles: `n + 1` points. */
export function bow(a: V3, b: V3, c: V3, d: V3, out: V3[], n: number) { for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t; out[i]!.set(a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3, a.z * k0 + b.z * k1 + c.z * k2 + d.z * k3); } return out; }
export { clamp, damp, lerp, saturate, smoothstep };
