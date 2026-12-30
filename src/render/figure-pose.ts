import { clamp, saturate, smoothstep } from '../core/math';

/**
 * How a person stands, walks and reaches, worked out on the CPU for one body at a time. Every bone has a turn in the
 * open, away from a pattern with its arms straight out, so the same pose fits any body; the body adds its own lengths.
 * Axes: feet at 0, y up, facing -z, the right hand on +x, metres.
 */
export const BONES = 23;
export const Bone = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, claR: 5, armR: 6, foreR: 7, handR: 8, fingR: 9, claL: 10, armL: 11, foreL: 12, handL: 13, fingL: 14, thighR: 15, shinR: 16, footR: 17, toeR: 18, thighL: 19, shinL: 20, footL: 21, toeL: 22 } as const;
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 8, 2, 10, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21];
/** Where the recordings keep each bone they have. */
const REC = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 15, 16, 17, 19, 20, 21];
const FROM = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
export interface Move { n: number; secs: number; rot: Int16Array; hips: Int16Array; /** Leg lengths covered in one round, and where in it the right foot is furthest forward. */ stride: number; lead: number }
export interface Moves { walk: Move; stroll: Move; run: Move }

type Q = Float64Array;
const mulQ = (o: Q, i: number, a: Q, j: number, b: Q, k: number) => {
  const ax = a[j]!, ay = a[j + 1]!, az = a[j + 2]!, aw = a[j + 3]!, bx = b[k]!, by = b[k + 1]!, bz = b[k + 2]!, bw = b[k + 3]!;
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const mixQ = (o: Q, i: number, b: Q, k: number, t: number) => {
  if (t <= 0) return;
  const s = o[i]! * b[k]! + o[i + 1]! * b[k + 1]! + o[i + 2]! * b[k + 2]! + o[i + 3]! * b[k + 3]! < 0 ? -t : t, r = 1 - t;
  let l = 0;
  for (let c = 0; c < 4; c++) { const v = o[i + c]! * r + b[k + c]! * s; o[i + c] = v; l += v * v; }
  l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) o[i + c]! *= l;
};
/** A turn about one axis. */
const about = (o: Q, i: number, axis: 0 | 1 | 2, a: number) => { o[i] = o[i + 1] = o[i + 2] = 0; o[i + axis] = Math.sin(a / 2); o[i + 3] = Math.cos(a / 2); };
const turn = (q: Q, i: number, x: number, y: number, z: number, o: Q) => {
  const a = q[i]!, b = q[i + 1]!, c = q[i + 2]!, w = q[i + 3]!, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx;
};
/** The shortest way from one direction to another. */
const arc = (o: Q, i: number, a: readonly number[], b: readonly number[]) => {
  const c = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!], w = 1 + a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, l = Math.hypot(c[0]!, c[1]!, c[2]!, w);
  o[i] = c[0]! / l; o[i + 1] = c[1]! / l; o[i + 2] = c[2]! / l; o[i + 3] = w / l;
};
/** Which way a limb lies in the pattern: arms out, legs a little apart. The inside of every elbow, and every kneecap, looks at -z. */
const SPLAY = [0.34202, 0.93969] as const;
/** Puts a limb along `d` with its inside, or its kneecap, towards `n`. Both unit, at right angles. */
const along = (o: Q, i: number, side: number, leg: boolean, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number) => {
  const cx = dy * nz - dz * ny, cy = dz * nx - dx * nz, cz = dx * ny - dy * nx, ax = leg ? side * SPLAY[0] : side, ay = leg ? -SPLAY[1] : 0;
  // The pattern's own third axis: a x (0, 0, -1).
  const ex = -ay, ey = ax;
  const m00 = dx * ax + cx * ex, m01 = dx * ay + cx * ey, m02 = -nx, m10 = dy * ax + cy * ex, m11 = dy * ay + cy * ey, m12 = -ny, m20 = dz * ax + cz * ex, m21 = dz * ay + cz * ey, m22 = -nz, t = m00 + m11 + m22;
  let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (m21 - m12) / s; x = s / 4; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (m02 - m20) / s; x = (m01 + m10) / s; y = s / 4; z = (m12 + m21) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = s / 4; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w;
};

/** One body's own measurements. */
export class Frame {
  readonly at: Float64Array;
  readonly fit: Q = new Float64Array(BONES * 4);
  readonly leg: number; readonly thigh: number; readonly shin: number; readonly upper: number; readonly fore: number; readonly ankle: number;
  constructor(joints: readonly (readonly number[])[]) {
    this.at = Float64Array.from(joints.flat());
    const d = (a: number, b: number) => { const v = [0, 1, 2].map((c) => joints[b]![c]! - joints[a]![c]!), l = Math.hypot(...v); return { v: v.map((x) => x / l), l }; };
    for (let b = 0; b < BONES; b++) this.fit[b * 4 + 3] = 1;
    for (const s of [1, -1]) {
      const A = s > 0 ? Bone.armR : Bone.armL, T = s > 0 ? Bone.thighR : Bone.thighL, out = [s, 0, 0], down = [s * SPLAY[0], -SPLAY[1], 0];
      arc(this.fit, A * 4, d(A, A + 1).v, out); arc(this.fit, (A + 1) * 4, d(A + 1, A + 2).v, out); arc(this.fit, (A + 2) * 4, d(A + 2, A + 3).v, out); arc(this.fit, (A + 3) * 4, d(A + 2, A + 3).v, out);
      arc(this.fit, T * 4, d(T, T + 1).v, down); arc(this.fit, (T + 1) * 4, d(T + 1, T + 2).v, down);
    }
    this.thigh = d(Bone.thighR, Bone.shinR).l; this.shin = d(Bone.shinR, Bone.footR).l; this.leg = this.thigh + this.shin;
    this.upper = d(Bone.armR, Bone.foreR).l; this.fore = d(Bone.foreR, Bone.handR).l + 0.065; this.ankle = joints[Bone.footR]![1]!;
  }
}

/** What somebody is up to, in their own axes and their own metres. */
export interface Doing {
  phase: number; /** Metres a second. */ speed: number; idle: number; luck: number; time: number;
  /** Laid out as in `Walkers.act`, or nothing. */
  act: Float32Array | null; o: number;
  /** A child: head this much larger. */ head: number;
  /** Fifteen joints as `Rag` in `ragdoll.ts` has them, from `ro`, and how much of the body goes by them: 0 none, 1 all. */
  rag?: Float32Array | null; ro?: number; rw?: number;
  /** How their people go about, if it is not like everybody else, and how high a chair is by their own measure. */ way?: Way | null; chair?: number;
  /** Where they are looking, radians left of ahead, and how much they mean it. */
  gaze?: number; keen?: number;
}
/** A way of carrying oneself: how far they roll from foot to foot, stoop, put their neck out, spring, and hold their arms off their sides. Radians, and metres. */
export interface Way { roll: number; hunch: number; neck: number; bob: number; out: number }

const rot: Q = new Float64Array(BONES * 4), rec: Q = new Float64Array(BONES * 4), pos = new Float64Array(BONES * 3), hip = new Float64Array(3), t3 = new Float64Array(4), qa = new Float64Array(4), qb = new Float64Array(4), qc = new Float64Array(4), body: Q = new Float64Array(4);
/** One moment of a recording into `rec`. Returns the hips' height in leg lengths. */
const play = (m: Move, phase: number, o: Q) => {
  const f = (((phase + m.lead) % 1) + 1) % 1 * m.n, a = Math.floor(f) % m.n, b = (a + 1) % m.n, t = f - Math.floor(f);
  for (let k = 0; k < REC.length; k++) {
    const i = REC[k]! * 4, p = (a * 19 + FROM[k]!) * 4, q = (b * 19 + FROM[k]!) * 4;
    let l = 0, s = 0;
    for (let c = 0; c < 4; c++) s += m.rot[p + c]! * m.rot[q + c]!;
    s = s < 0 ? -t : t;
    for (let c = 0; c < 4; c++) { const v = m.rot[p + c]! * (1 - t) + m.rot[q + c]! * s; o[i + c] = v; l += v * v; }
    l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) o[i + c]! *= l;
  }
  return (m.hips[a * 3 + 1]! * (1 - t) + m.hips[b * 3 + 1]! * t) / 1e4;
};

const hung = (o: Q, i: number, s: number, up: Q, swing: number, out: number, twist: number, elbow: number) => {
  // Hanging, elbow, twist, swing, out: in that order, and then whatever the chest does.
  about(qa, 0, 2, s * out); about(qb, 0, 0, swing); mulQ(qc, 0, qa, 0, qb, 0); about(qa, 0, 1, s * twist); mulQ(qb, 0, qc, 0, qa, 0); mulQ(qc, 0, up, 0, qb, 0);
  about(qa, 0, 2, (-s * Math.PI) / 2);
  mulQ(o, i, qc, 0, qa, 0); about(qb, 0, 0, elbow); mulQ(t3, 0, qc, 0, qb, 0); mulQ(o, i + 4, t3, 0, qa, 0);
};
const hold: Q = new Float64Array(8);

/** Where every joint ends up. */
const place = (F: Frame, big: number) => {
  pos[0] = hip[0]!; pos[1] = hip[1]!; pos[2] = hip[2]!;
  for (let b = 1; b < BONES; b++) join(F, b, big);
};
const full: Q = new Float64Array(BONES * 4);
const join = (F: Frame, b: number, big: number) => {
  const p = PARENT[b]!, i = b * 3, j = p * 3, k = p === Bone.head ? big : 1;
  mulQ(full, p * 4, rot, p * 4, F.fit, p * 4);
  turn(full, p * 4, (F.at[i]! - F.at[j]!) * k, (F.at[i + 1]! - F.at[j + 1]!) * k, (F.at[i + 2]! - F.at[j + 2]!) * k, t3);
  pos[i] = pos[j]! + t3[0]!; pos[i + 1] = pos[j + 1]! + t3[1]!; pos[i + 2] = pos[j + 2]! + t3[2]!;
};
/** Two bones from `r` (a joint's index) to a point. `n` is which way the middle joint gives. Writes both turns. */
const reach = (o: Q, i: number, s: number, leg: boolean, S: Float64Array, r: number, x: number, y: number, z: number, L1: number, L2: number, nx: number, ny: number, nz: number) => {
  let ax = x - S[r]!, ay = y - S[r + 1]!, az = z - S[r + 2]!; const l0 = Math.hypot(ax, ay, az) || 1e-6, l = clamp(l0, Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.998);
  ax /= l0; ay /= l0; az /= l0;
  let k = nx * ax + ny * ay + nz * az, bx = nx - ax * k, by = ny - ay * k, bz = nz - az * k; k = 1 / (Math.hypot(bx, by, bz) || 1e-6); bx *= k; by *= k; bz *= k;
  const c = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1), h = Math.sqrt(1 - c * c), dx = ax * c + bx * h, dy = ay * c + by * h, dz = az * c + bz * h;
  let fx = ax * l - dx * L1, fy = ay * l - dy * L1, fz = az * l - dz * L1; k = 1 / Math.hypot(fx, fy, fz); fx *= k; fy *= k; fz *= k;
  // Arms fold towards where they are going, knees the other way: kneecaps point where the knee does.
  const e = leg ? 1 : -1;
  const side = (ux: number, uy: number, uz: number, at: number) => { const q = bx * ux + by * uy + bz * uz; let vx = (bx - ux * q) * e, vy = (by - uy * q) * e, vz = (bz - uz * q) * e; const g = 1 / (Math.hypot(vx, vy, vz) || 1e-6); vx *= g; vy *= g; vz *= g; along(o, at, s, leg, ux, uy, uz, vx, vy, vz); };
  side(dx, dy, dz, i); side(fx, fy, fz, i + 4);
};

/** How far one round of steps takes somebody at this speed, and how much of the recording's swing is in it. */
export const gait = (M: Moves, leg: number, v: number, luck: number) => {
  const run = smoothstep(2.0, 2.9, v / Math.sqrt(leg / 0.86)), w = luck > 0.7 ? M.stroll : M.walk, natural = (w.stride * leg) / w.secs, amp = clamp(Math.pow(v / natural, 0.5), 0.4, 1.12);
  return { run, amp, round: (w.stride * amp * (1 - run) + M.run.stride * clamp(Math.pow((v * M.run.secs) / (M.run.stride * leg), 0.5), 0.7, 1.15) * run) * leg };
};

/** Turns from joints alone: a body that is falling, or has. */
const limp: Q = new Float64Array(BONES * 4), rx = new Float64Array(3), ry = new Float64Array(3), rz = new Float64Array(3), rd = new Float64Array(3), re = new Float64Array(3), rn = new Float64Array(3);
const unit = (a: Float64Array) => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1e-6; a[0]! /= l; a[1]! /= l; a[2]! /= l; };
const flat = (a: Float64Array, n: Float64Array) => { const k = a[0]! * n[0]! + a[1]! * n[1]! + a[2]! * n[2]!; a[0]! -= n[0]! * k; a[1]! -= n[1]! * k; a[2]! -= n[2]! * k; unit(a); };
/** The turn that takes the three axes to `rx`, `ry` and their cross. */
const basis = (o: Q, i: number) => {
  const X = rx, Y = ry, z0 = X[1]! * Y[2]! - X[2]! * Y[1]!, z1 = X[2]! * Y[0]! - X[0]! * Y[2]!, z2 = X[0]! * Y[1]! - X[1]! * Y[0]!;
  rz[0] = z0; rz[1] = z1; rz[2] = z2;
  const m00 = X[0]!, m11 = Y[1]!, m22 = z2, t = m00 + m11 + m22;
  let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (Y[2]! - z1) / s; y = (z0 - X[2]!) / s; z = (X[1]! - Y[0]!) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (Y[2]! - z1) / s; x = s / 4; y = (Y[0]! + X[1]!) / s; z = (z0 + X[2]!) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (z0 - X[2]!) / s; x = (Y[0]! + X[1]!) / s; y = s / 4; z = (z1 + Y[2]!) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (X[1]! - Y[0]!) / s; x = (z0 + X[2]!) / s; y = (z1 + Y[2]!) / s; z = s / 4; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w;
};
const fall = (R: Float32Array, o: number, w: number) => {
  const to = (out: Float64Array, a: number, b: number) => { for (let c = 0; c < 3; c++) out[c] = R[o + b * 3 + c]! - R[o + a * 3 + c]!; unit(out); };
  // Trunk: the line of the hips and the line of the shoulders, each with the spine between them for up.
  const trunk = (r: number, l: number, at: number) => { to(rx, l, r); to(ry, 0, 1); flat(ry, rx); basis(limp, at); };
  trunk(9, 12, Bone.hips * 4); const hz0 = -rz[0]!, hz1 = -rz[1]!, hz2 = -rz[2]!;
  trunk(3, 6, Bone.chest * 4); const cz0 = -rz[0]!, cz1 = -rz[1]!, cz2 = -rz[2]!;
  for (let c = 0; c < 4; c++) limp[Bone.spine * 4 + c] = limp[Bone.hips * 4 + c]!; mixQ(limp, Bone.spine * 4, limp, Bone.chest * 4, 0.5);
  to(rx, 6, 3); to(ry, 1, 2); flat(rx, ry); basis(limp, Bone.head * 4);
  for (let c = 0; c < 4; c++) limp[Bone.neck * 4 + c] = limp[Bone.chest * 4 + c]!; mixQ(limp, Bone.neck * 4, limp, Bone.head * 4, 0.5);
  for (const s of [1, -1]) {
    const C = s > 0 ? Bone.claR : Bone.claL, T = s > 0 ? Bone.thighR : Bone.thighL, a = s > 0 ? 3 : 6, l = s > 0 ? 9 : 12;
    limp.copyWithin(C * 4, Bone.chest * 4, Bone.chest * 4 + 4);
    const limb = (j: number, at: number, leg: boolean, f0: number, f1: number, f2: number) => {
      to(rd, j, j + 1); to(re, j + 1, j + 2);
      // The inside of a bent joint is known; a straight one goes by the way the trunk faces.
      const k = leg ? -1 : 1;
      for (let c = 0; c < 3; c++) rn[c] = re[c]! * k; { const q = rn[0]! * rd[0]! + rn[1]! * rd[1]! + rn[2]! * rd[2]!; rn[0]! += f0 * 0.22 - rd[0]! * q; rn[1]! += f1 * 0.22 - rd[1]! * q; rn[2]! += f2 * 0.22 - rd[2]! * q; } flat(rn, rd);
      along(limp, at, s, leg, rd[0]!, rd[1]!, rd[2]!, rn[0]!, rn[1]!, rn[2]!);
      for (let c = 0; c < 3; c++) rn[c] = rd[c]! * -k; { const q = rn[0]! * re[0]! + rn[1]! * re[1]! + rn[2]! * re[2]!; rn[0]! += f0 * 0.22 - re[0]! * q; rn[1]! += f1 * 0.22 - re[1]! * q; rn[2]! += f2 * 0.22 - re[2]! * q; } flat(rn, re);
      along(limp, at + 4, s, leg, re[0]!, re[1]!, re[2]!, rn[0]!, rn[1]!, rn[2]!);
    };
    limb(a, (C + 1) * 4, false, cz0, cz1, cz2); limp.copyWithin((C + 3) * 4, (C + 2) * 4, (C + 2) * 4 + 4);
    about(qa, 0, 2, -s * 0.5); mulQ(limp, (C + 4) * 4, limp, (C + 3) * 4, qa, 0);
    limb(l, T * 4, true, hz0, hz1, hz2);
    // Feet hang from their shins.
    about(qa, 0, 2, s * 0.3491); about(qb, 0, 0, -0.55); mulQ(qc, 0, qa, 0, qb, 0); mulQ(limp, (T + 2) * 4, limp, (T + 1) * 4, qc, 0); limp.copyWithin((T + 3) * 4, (T + 2) * 4, (T + 2) * 4 + 4);
  }
  for (let b = 0; b < BONES; b++) mixQ(rot, b * 4, limp, b * 4, w);
  for (let c = 0; c < 3; c++) hip[c] = pos[c]! + (R[o + c]! - pos[c]!) * w;
};

/** Works the whole body out and writes 23 bones of 12 numbers, rows of 3 x 4, at `at` in `out`. */
export function pose(F: Frame, M: Moves, d: Doing, out: Float32Array, at: number) {
  const A = d.act, o = d.o, t = d.time + d.luck * 97, go = smoothstep(0.03, 0.45, d.speed), limp = A ? A[o + 11]! : 0, still = (1 - go) * (1 - limp);
  const bend = A ? A[o + 8]! : 0, flo = bend > 2 ? 0 : clamp(bend - 1, 0, 1), chr = clamp(bend - 2, 0, 1), duck = bend > 2 ? 0 : Math.min(bend, 1) * (1 - flo), low1 = Math.max(flo, chr, duck);
  const hipY = F.at[Bone.thighR * 3 + 1]!, over = F.at[1]! - hipY, legL = hipY - F.ankle, shift = Math.sin(t * 0.43 + Math.sin(t * 0.17) * 2) * still * (1 - low1);
  let lift = 0, run = 0;
  for (let b = 0; b < BONES; b++) { rot[b * 4] = rot[b * 4 + 1] = rot[b * 4 + 2] = 0; rot[b * 4 + 3] = 1; }
  // Standing: the hips over one foot and then the other, the shoulders the other way.
  const drop = 0.012 + duck * legL * 0.46 + flo * (hipY - 0.13) + chr * Math.max(hipY - (d.chair ?? 0.55), 0);
  hip[0] = shift * 0.028; hip[1] = F.at[1]! - drop; hip[2] = F.at[2]!;
  about(rot, 0, 2, -shift * 0.045);
  const breath = 0.012 * Math.sin(t * 1.5) * (1 - go), lean = -(A ? A[o + 9]! : 0), twist = A ? A[o + 10]! : 0;
  for (const [b, k] of UP) { about(qa, 0, 1, twist * k); about(qb, 0, 0, lean * k + breath * k); mulQ(qc, 0, qa, 0, qb, 0); about(qa, 0, 2, shift * 0.05 * k); mulQ(rot, b * 4, qc, 0, qa, 0); }
  if (go > 0) {
    const g = gait(M, F.leg, d.speed, d.luck), w = d.luck > 0.7 ? M.stroll : M.walk; run = g.run;
    lift = play(w, d.phase, rec);
    if (run > 0) { for (const b of REC) for (let c = 0; c < 4; c++) low8[b * 4 + c] = rec[b * 4 + c]!; const h = play(M.run, d.phase, rec); for (const b of REC) { mixQ(low8, b * 4, rec, b * 4, run); for (let c = 0; c < 4; c++) rec[b * 4 + c] = low8[b * 4 + c]!; } lift += (h - lift) * run; }
  }
  const amp = go > 0 ? go * Math.min(1, gait(M, F.leg, d.speed, d.luck).amp * (1 - run) + run) : 0;
  // Legs that are not walking know where their feet are.
  if (amp < 1) {
    pos[0] = hip[0]!; pos[1] = hip[1]!; pos[2] = hip[2]!; join(F, Bone.thighR, 1); join(F, Bone.thighL, 1);
    const stand = 0.02 + 0.05 * ((d.luck * 7.3) % 1);
    for (const s of [1, -1]) {
      const T = s > 0 ? Bone.thighR : Bone.thighL, x0 = F.at[T * 3]!;
      const z = F.at[2]! + (s > 0 ? stand : -stand) * (1 - low1) + (s > 0 ? 0.24 : -0.17) * duck * legL - flo * legL * (s > 0 ? 0.64 : 0.74) - chr * F.thigh * (s > 0 ? 1 : 0.86);
      const x = x0 * (1.12 + 0.25 * low1), out1 = s * (0.12 + 0.1 * ((d.luck * 3.1) % 1)), up = duck * (s > 0 ? 1 : 0), y = F.ankle + up * 0.09 + limp * 0.05;
      reach(rot, T * 4, s, true, pos, T * 3, x, y, z, F.thigh, F.shin, Math.sin(out1), 0.12 * (flo + chr), -1);
      about(qa, 0, 1, -out1); about(qb, 0, 0, -0.7 * up + 0.35 * flo); mulQ(rot, (T + 2) * 4, qa, 0, qb, 0); about(qb, 0, 0, 0.35 * flo); mulQ(rot, (T + 3) * 4, qa, 0, qb, 0);
    }
  }
  body.set(rot.subarray(Bone.chest * 4, Bone.chest * 4 + 4));
  const kind = d.idle;
  for (const s of [1, -1]) {
    const C = s > 0 ? Bone.claR : Bone.claL;
    rot.copyWithin(C * 4, Bone.chest * 4, Bone.chest * 4 + 4);
    let a = 0.03 + 0.03 * Math.sin(t * 0.7 + s), b = 0.1, c = 0.12, e = 0.25;
    if (kind === 1) {
      // Talking with the hands, in bursts.
      const on = smoothstep(-0.2, 0.5, Math.sin(t * 0.5 + s * 0.8)), g = Math.sin(t * 3.1 + s * 1.7) * 0.5 + Math.sin(t * 5.3 + d.luck * 40) * 0.3;
      a += (0.42 + 0.14 * g - a) * on; b += (0.16 + 0.06 * g - b) * on; c += (0.35 - 0.3 * g - c) * on; e += (1.35 + 0.28 * g - e) * on;
    } else if (kind === 2) { a = 0.42 + 0.06 * s; b = 0.12; c = 1.05; e = 1.72 + 0.06 * s; } // arms folded
    else if (kind === 3) { if (s > 0) { a = 0.62; b = 0.08; c = 0.45; e = 1.5 + 0.03 * Math.sin(t * 2); } else { a = 0.5; b = 0.05; c = 0.75; e = 1.42; } }
    else if (kind === 4) { a = -0.5; b = 0.14; c = -0.85; e = 0.75; } // hands behind
    // Sat down, hands go on knees unless they are being used to talk.
    if (chr > 0 && kind !== 1) { a += (0.5 - a) * chr; b += (0.06 - b) * chr; c += (0.3 - c) * chr; e += (0.85 - e) * chr; }
    hung(rot, (C + 1) * 4, s, body, a, b, c, e);
    rot.copyWithin((C + 3) * 4, (C + 2) * 4, (C + 2) * 4 + 4);
  }
  if (go > 0) {
    // Whoever leans or turns on the move does it on top of the recording.
    const bent = twist !== 0 || lean !== 0;
    for (const b of REC) {
      if (bent && b > 0 && b < 15) { const k = b === 1 ? 0.5 : 1; about(qa, 0, 1, twist * k); about(qb, 0, 0, lean * k); mulQ(qc, 0, qa, 0, qb, 0); mulQ(qa, 0, qc, 0, rec, b * 4); rec.set(qa, b * 4); }
      mixQ(rot, b * 4, rec, b * 4, b >= 15 ? amp : b === 0 ? amp : go * (b >= 5 ? Math.min(1, 0.35 + amp * 0.65) : 1));
    }
    hip[1] = hip[1]! + (lift * F.leg * 0.985 + over * 0.6 + F.ankle * 0.4 - hip[1]!) * amp;
    hip[0]! *= 1 - go;
  }
  for (const s of [1, -1]) { const T = s > 0 ? Bone.thighR : Bone.thighL; if (go > 0) { const f = rot, i = (T + 3) * 4; rec.set(f.subarray(i - 4, i), i); mixQ(rot, i, rec, i, go); } }
  // Heads: about the place, at whoever they are talking to, or down at something to read.
  const busy = A ? Math.max(A[o + 3]!, A[o + 7]!) : 0;
  let yaw = still * (kind === 1 ? 0.32 * Math.sin(t * 0.6) : 0.6 * smoothstep(0.3, 0.8, Math.abs(Math.sin(t * 0.19))) * Math.sin(t * 0.31)) + go * 0.35 * smoothstep(0.6, 0.95, Math.sin(t * 0.37));
  let nod = kind === 3 ? -0.42 * still : kind === 1 ? 0.09 * Math.sin(t * 2.3) * still : 0.03 * Math.sin(t * 0.5);
  yaw *= 1 - busy; if (d.keen) yaw += (d.gaze! - yaw) * d.keen; nod = (nod * (1 - busy) - lean * 0.6) * (1 - limp) - 0.5 * limp;
  for (const [b, k] of NECK) { const i = b * 4; if (go < 1) { qc.set(rot.subarray(Bone.chest * 4, Bone.chest * 4 + 4)); mixQ(qc, 0, rec, i, go); } else qc.set(rot.subarray(i, i + 4)); about(qa, 0, 1, yaw * k); about(qb, 0, 0, nod * k); mulQ(t3, 0, qa, 0, qb, 0); mulQ(rot, i, qc, 0, t3, 0); }
  if (d.way) manner(d.way, d.phase, go, kind);
  // Fingers at rest are never straight.
  for (const s of [1, -1]) { const H = s > 0 ? Bone.handR : Bone.handL, w = A ? A[o + (s > 0 ? 3 : 7)]! : 0; about(qa, 0, 2, -s * (0.42 + 0.75 * w + 0.35 * run)); mulQ(rot, (H + 1) * 4, rot, H * 4, qa, 0); }
  // The pattern was made with its arms straight out. Shoulders have to come down with them, or they stay up about the ears.
  for (const s of [1, -1]) { const C = (s > 0 ? Bone.claR : Bone.claL) * 4; turn(rot, C + 4, s, 0, 0, t3); about(qa, 0, 2, -s * DROOP * saturate(0.5 - t3[1]! * 0.7)); mulQ(qb, 0, rot, C, qa, 0); rot.set(qb, C); }
  place(F, d.head);
  // One foot or the other is on the ground; in a run, sometimes neither.
  if (go > 0) {
    let least = 9;
    for (const b of FEET) least = Math.min(least, pos[b * 3 + 1]! - F.at[b * 3 + 1]!);
    const up = -least * (least < 0 ? 1 : (1 - run)) * go + (d.way ? d.way.bob * Math.sin(d.phase * Math.PI * 2) ** 2 * go * (1 - run) : 0); for (let b = 0; b < BONES; b++) pos[b * 3 + 1]! += up;
  }
  // Hands with somewhere to be.
  if (A) for (const s of [1, -1]) {
    const k = o + (s > 0 ? 0 : 4), w = A[k + 3]!; if (w <= 0) continue;
    const U = s > 0 ? Bone.armR : Bone.armL;
    reach(hold, 0, s, false, pos, U * 3, A[k]!, A[k + 1]!, A[k + 2]!, F.upper, F.fore, s * 0.38, -1, 0.2);
    mixQ(rot, U * 4, hold, 0, w); mixQ(rot, (U + 1) * 4, hold, 4, w); mixQ(rot, (U + 2) * 4, hold, 4, w);
    about(qa, 0, 2, -s * (0.42 + 0.75 * w)); mulQ(rot, (U + 3) * 4, rot, (U + 2) * 4, qa, 0);
    for (let b = U + 1; b <= U + 3; b++) join(F, b, 1);
  }
  if (d.rag && d.rw! > 0) { fall(d.rag, d.ro!, d.rw!); place(F, d.head); }
  for (let b = 0; b < BONES; b++) {
    mulQ(t3, 0, rot, b * 4, F.fit, b * 4);
    const x = t3[0]!, y = t3[1]!, z = t3[2]!, w = t3[3]!, k = b === Bone.head ? d.head : 1, i = at + b * 12, j = b * 3, X = F.at[j]!, Y = F.at[j + 1]!, Z = F.at[j + 2]!;
    const a = (1 - 2 * (y * y + z * z)) * k, b1 = 2 * (x * y - z * w) * k, c = 2 * (x * z + y * w) * k, e = 2 * (x * y + z * w) * k, f = (1 - 2 * (x * x + z * z)) * k, g = 2 * (y * z - x * w) * k, h = 2 * (x * z - y * w) * k, l = 2 * (y * z + x * w) * k, m = (1 - 2 * (x * x + y * y)) * k;
    out[i] = a; out[i + 1] = b1; out[i + 2] = c; out[i + 3] = pos[j]! - a * X - b1 * Y - c * Z;
    out[i + 4] = e; out[i + 5] = f; out[i + 6] = g; out[i + 7] = pos[j + 1]! - e * X - f * Y - g * Z;
    out[i + 8] = h; out[i + 9] = l; out[i + 10] = m; out[i + 11] = pos[j + 2]! - h * X - l * Y - m * Z;
  }
}
/** Their own manner on top of anybody's walk. */
const manner = (w: Way, phase: number, go: number, kind: number) => {
  const r = -w.roll * Math.sin(phase * Math.PI * 2) * go, pre = (b: number, axis: 0 | 1 | 2, a: number) => { about(qa, 0, axis, a); mulQ(qb, 0, qa, 0, rot, b * 4); rot.set(qb, b * 4); };
  for (let b = 0; b < 15; b++) if (b !== Bone.head) pre(b, 2, b === 0 ? r * 0.5 : r);
  for (const [b, k] of STOOP) pre(b, 0, -w.hunch * k);
  pre(Bone.neck, 0, -w.neck); pre(Bone.head, 0, w.hunch * 0.15);
  for (const s of [1, -1]) { const U = s > 0 ? Bone.armR : Bone.armL, k = kind === 2 || kind === 3 ? 0.35 : 1; for (let b = U; b < U + 3; b++) pre(b, 2, s * w.out * k); }
};
const STOOP = [[Bone.spine, 0.6], [Bone.chest, 1], [Bone.claR, 1], [Bone.claL, 1]] as const;
const DROOP = 0.3;
const UP = [[Bone.spine, 0.5], [Bone.chest, 1]] as const, NECK = [[Bone.neck, 0.4], [Bone.head, 1]] as const, FEET = [Bone.footR, Bone.toeR, Bone.footL, Bone.toeL], low8: Q = new Float64Array(BONES * 4);
/** Joints as the last pose left them, for tests. */
export const joints = pos;

/** Measures a recording: how far a planted foot goes back in one round, in leg lengths, and when the right one leads. */
export function measure(m: Omit<Move, 'stride' | 'lead'>): Move {
  const M = { ...m, stride: 1, lead: 0 }, z = [new Float64Array(m.n), new Float64Array(m.n)], y = [new Float64Array(m.n), new Float64Array(m.n)];
  for (let f = 0; f < m.n; f++) {
    play(M, f / m.n, rec);
    for (const s of [0, 1]) { const T = s ? Bone.thighL : Bone.thighR, k = s ? -1 : 1; let a = 0, b = 0; for (const j of [0, 1]) { turn(rec, (T + j) * 4, k * SPLAY[0], -SPLAY[1], 0, t3); a += t3[2]! * 0.5; b += t3[1]! * 0.5; } z[s]![f] = a; y[s]![f] = b; }
  }
  // Whichever foot is lower is the one that stands, and the ground goes back under it.
  let far = 0, lead = 0, best = 9, n = 0;
  for (let f = 0; f < m.n; f++) { const g = (f + 1) % m.n, s = y[0]![f]! < y[1]![f]! ? 0 : 1, d = z[s]![g]! - z[s]![f]!; if (d > 0) { far += d; n++; } if (z[0]![f]! < best) { best = z[0]![f]!; lead = f / m.n; } }
  M.stride = (far / Math.max(n, 1)) * m.n; M.lead = lead;
  return M;
}
export { saturate };
