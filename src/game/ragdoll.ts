import * as THREE from 'three';

/**
 * Somebody who has stopped holding themselves up: fifteen joints, the bones between them, and gravity. Metres, +Y up,
 * in whatever axes the place has. Rules and drawing both read the same joints.
 */
export const RAG = 15;
export const Rag = { pelvis: 0, neck: 1, head: 2, shR: 3, elR: 4, haR: 5, shL: 6, elL: 7, haL: 8, hiR: 9, knR: 10, ftR: 11, hiL: 12, knL: 13, ftL: 14 } as const;
const R = Rag;
/** How thick somebody is at each joint, how light each joint is, for somebody 1.7 m tall. */
export const FAT = [0.115, 0.1, 0.105, 0.085, 0.05, 0.045, 0.085, 0.05, 0.045, 0.1, 0.062, 0.055, 0.1, 0.062, 0.055];
const LIGHT = [0.5, 0.55, 1.1, 0.8, 1.6, 2.2, 0.8, 1.6, 2.2, 0.7, 1.2, 1.7, 0.7, 1.2, 1.7];
/** Standing at ease, facing -z, for whoever has not been drawn yet. */
export const STAND: readonly number[] = [0, 0.93, 0, 0, 1.45, 0, 0, 1.62, -0.03, 0.18, 1.4, 0, 0.25, 1.12, 0.03, 0.27, 0.86, -0.06, -0.18, 1.4, 0, -0.25, 1.12, 0.03, -0.27, 0.86, -0.06, 0.09, 0.89, 0, 0.1, 0.49, -0.03, 0.11, 0.08, 0.02, -0.09, 0.89, 0, -0.1, 0.49, -0.03, -0.11, 0.08, 0.02];
/** Bones: always this long. */
const BONES: [number, number][] = [
  [R.pelvis, R.neck], [R.neck, R.head], [R.neck, R.shR], [R.neck, R.shL], [R.shR, R.shL], [R.pelvis, R.hiR], [R.pelvis, R.hiL], [R.hiR, R.hiL],
  [R.shR, R.elR], [R.elR, R.haR], [R.shL, R.elL], [R.elL, R.haL], [R.hiR, R.knR], [R.knR, R.ftR], [R.hiL, R.knL], [R.knL, R.ftL],
];
/** Muscle and gristle: pulled back towards their own length, some more than others. */
const GRISTLE: [number, number, number][] = [[R.shR, R.hiR, 0.35], [R.shL, R.hiL, 0.35], [R.shR, R.hiL, 0.35], [R.shL, R.hiR, 0.35], [R.shR, R.pelvis, 0.6], [R.shL, R.pelvis, 0.6], [R.neck, R.hiR, 0.6], [R.neck, R.hiL, 0.6]];
/** Things that do not fold flat: no nearer than this share of the two bones end to end, or of the standing distance. */
const FOLDS: [number, number, number, number][] = [[R.shR, R.haR, R.elR, 0.38], [R.shL, R.haL, R.elL, 0.38], [R.hiR, R.ftR, R.knR, 0.42], [R.hiL, R.ftL, R.knL, 0.42]];
const APART: [number, number, number][] = [
  [R.head, R.shR, 0.86], [R.head, R.shL, 0.86], [R.head, R.pelvis, 0.86], [R.knR, R.neck, 0.5], [R.knL, R.neck, 0.5],
];
/** Limbs keep out of each other: metres, for the same 1.7 m. */
const CLEAR: [number, number, number][] = [[R.knR, R.knL, 0.13], [R.ftR, R.ftL, 0.12], [R.haR, R.pelvis, 0.17], [R.haL, R.pelvis, 0.17], [R.elR, R.neck, 0.22], [R.elL, R.neck, 0.22], [R.haR, R.haL, 0.09], [R.haR, R.neck, 0.18], [R.haL, R.neck, 0.18], [R.elR, R.pelvis, 0.2], [R.elL, R.pelvis, 0.2]];
/** What tenses when somebody is knocked over, and goes slack on the way down: limbs end to end, and the trunk with the thighs. */
const SPANS: [number, number][] = [[R.shR, R.haR], [R.shL, R.haL], [R.hiR, R.ftR], [R.hiL, R.ftL], [R.neck, R.knR], [R.neck, R.knL], [R.head, R.pelvis]];
const TALL: [number, number][] = [[R.pelvis, R.neck], [R.hiR, R.knR], [R.knR, R.ftR], [R.hiL, R.knL], [R.knL, R.ftL]];
/** Halfway along these there is somebody too: what lies over the edge of a step or a bench rests on it. */
const MIDS: [number, number, number][] = [[R.pelvis, R.neck, 0.085], [R.hiR, R.knR, 0.06], [R.hiL, R.knL, 0.06], [R.knR, R.ftR, 0.045], [R.knL, R.ftL, 0.045]];
const SAMPLES = RAG + MIDS.length;
export const STEP = 1 / 90;
const NONE: readonly number[] = [];
const HARD = 5;

export interface RagWorld {
  /** Ground under a point, or null where there is none. */
  floor(x: number, y: number, z: number): number | null;
  /** Pushes a point of this radius out of whatever it is in. */
  collide?(p: THREE.Vector3, r: number): void;
  /** If the middle of them is deeper in something than this, they were inside it to begin with, and walls do not count. */
  readonly deep?: number;
  /** `collide` minds the radius it is given, so that the whole body can be asked about at once. */
  readonly wide?: boolean;
}

const v = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3();

export class Ragdoll {
  readonly p = new Float64Array(RAG * 3);
  readonly q = new Float64Array(RAG * 3);
  /** Height of what is under each joint and each middle, and where that was asked. */
  private ground = new Float64Array(SAMPLES); private askedX = new Float64Array(SAMPLES).fill(1e9); private askedZ = new Float64Array(SAMPLES); private askAge = 9;
  /** How the ground lies: rise along x and along z. */
  private gx = 0; private gz = 0;
  private len = new Float64Array(BONES.length);
  private soft = new Float64Array(GRISTLE.length);
  private near = new Float64Array(APART.length);
  private span = new Float64Array(SPANS.length);
  /** Muscle left over from standing up, 1 to 0, and how many seconds it lasts. */
  firm = 0.9; slack = 0.55;
  /** Where each joint is trying to be, and how hard, 0 to about 0.1. Whoever sets these keeps them up to date: see poise.ts. */
  readonly aim = new Float64Array(RAG * 3); readonly pull = new Float32Array(RAG); trying = false;
  /** Whether any of it touched the ground in the last update. */
  down = false;
  private spare = 0;
  private quiet = 0;
  /** Lying still. Nothing is worked out until something disturbs it. */
  asleep = false;
  /** Seconds since it began, and since anything last touched it. */
  age = 0;
  gravity = 9.8;
  /** 0 limp to 1 rigid as a board: ice, mostly. */
  stiff = 0;
  /** 1 falls, 0 floats, less than nothing goes up. */
  weight = 1;
  /** Hardest landing in the last update, metres a second, and where. For thumps and for stains. */
  bump = 0;
  readonly bumpAt = new THREE.Vector3();
  private hold: Float64Array | null = null;
  /** Joints that are somewhere else by now. They weigh nothing and hit nothing. */
  private lost = new Uint8Array(RAG);

  /** `joints` as `Rag` has them, or null for somebody just standing there. */
  constructor(joints: ArrayLike<number> | null, feet: THREE.Vector3, face: THREE.Vector3, /** Against somebody 1.7 m tall. Joints, where there are any, know better. */ public size = 1, vel?: THREE.Vector3) {
    const p = this.p, l = Math.hypot(face.x, face.z) || 1, fx = face.x / l, fz = face.z / l;
    for (let i = 0; i < RAG; i++) {
      const j = i * 3;
      if (joints) { p[j] = joints[j]!; p[j + 1] = joints[j + 1]!; p[j + 2] = joints[j + 2]!; continue; }
      const x = STAND[j]! * size, z = STAND[j + 2]! * size;
      p[j] = feet.x - fz * x - fx * z; p[j + 1] = feet.y + STAND[j + 1]! * size; p[j + 2] = feet.z + fx * x - fz * z;
    }
    if (joints) { const S = STAND, long = (a: number, b: number) => Math.hypot(S[a * 3]! - S[b * 3]!, S[a * 3 + 1]! - S[b * 3 + 1]!, S[a * 3 + 2]! - S[b * 3 + 2]!); let is = 0, was = 0; for (const [a, b] of TALL) { is += this.dist(a, b); was += long(a, b); } this.size = size = Math.min(1.5, Math.max(0.4, is / was)); }
    this.q.set(p);
    if (vel) for (let i = 0; i < RAG; i++) this.kick(i, vel.x, vel.y, vel.z);
    BONES.forEach(([a, b], i) => (this.len[i] = Math.max(this.dist(a, b), 0.02)));
    // Built as they stand, not as they happen to be bent.
    const d = (a: number, b: number) => Math.hypot(STAND[a * 3]! - STAND[b * 3]!, STAND[a * 3 + 1]! - STAND[b * 3 + 1]!, STAND[a * 3 + 2]! - STAND[b * 3 + 2]!) * size;
    GRISTLE.forEach(([a, b], i) => (this.soft[i] = joints ? (this.dist(a, b) + d(a, b)) / 2 : d(a, b)));
    APART.forEach(([a, b, k], i) => (this.near[i] = d(a, b) * k));
    SPANS.forEach(([a, b], i) => (this.span[i] = Math.min(this.dist(a, b), d(a, b))));
  }
  private dist(a: number, b: number) { const p = this.p; return Math.hypot(p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!); }
  private kick(i: number, x: number, y: number, z: number) { this.q[i * 3]! -= x * STEP; this.q[i * 3 + 1]! -= y * STEP; this.q[i * 3 + 2]! -= z * STEP; }
  at(i: number, out: THREE.Vector3) { return out.fromArray(this.p, i * 3); }
  speed(i: number, out: THREE.Vector3) { const j = i * 3, p = this.p, q = this.q; return out.set(p[j]! - q[j]!, p[j + 1]! - q[j + 1]!, p[j + 2]! - q[j + 2]!).divideScalar(STEP); }
  lose(joints: readonly number[]) { for (const i of joints) this.lost[i] = 1; this.wake(); }
  wake() { if (this.asleep) this.askAge = 9; this.asleep = false; this.quiet = 0; }
  /** Lets all of it go. */
  relax() { this.trying = false; this.pull.fill(0); }
  /** Joules, more or less, for somebody of sixty kilos. */
  energy() { let e = 0; for (let i = 0; i < RAG; i++) e += this.speed(i, v).lengthSq() * 2 + this.p[i * 3 + 1]! * this.gravity * 4; return e; }

  /** A blow at a point: metres a second to whatever is right there, less to the rest. */
  push(at: THREE.Vector3, dv: THREE.Vector3, wide = 0.3) {
    this.wake();
    for (let i = 0; i < RAG; i++) {
      const d = this.at(i, v).distanceToSquared(at), k = 0.16 + 0.84 * Math.exp(-d / (wide * wide * this.size));
      this.kick(i, dv.x * k, dv.y * k, dv.z * k);
    }
  }
  /** Everything, away from a point. Whatever is nearer goes faster, which is what makes them turn over. */
  blast(from: THREE.Vector3, reach: number, speed: number) {
    this.wake();
    for (let i = 0; i < RAG; i++) {
      this.at(i, v).sub(from);
      const d = v.length() || 1e-3, k = Math.max(0, 1 - d / reach) * speed;
      v.multiplyScalar(k / d);
      this.kick(i, v.x, v.y + k * 0.45, v.z);
    }
  }
  /** Pulled towards a point, and round it a little. `a` in metres a second each second. */
  draw(to: THREE.Vector3, a: number, dt: number) {
    this.wake();
    for (let i = 0; i < RAG; i++) {
      this.at(i, v); w.copy(to).sub(v);
      const d = Math.max(w.length(), 0.35), k = (a * dt) / d;
      this.kick(i, w.x * k - w.z * k * 0.5, w.y * k, w.z * k + w.x * k * 0.5);
    }
  }
  /** Slows whatever it is doing: thick air, or something holding it. */
  calm(k: number) { for (let c = 0; c < RAG * 3; c++) this.q[c]! += (this.p[c]! - this.q[c]!) * k; }
  /** Carried along: all of it takes up `k` of the way to going at `to`, metres a second. */
  steer(to: THREE.Vector3, k: number) { this.wake(); this.calm(k); for (let i = 0; i < RAG; i++) this.kick(i, to.x * k, to.y * k, to.z * k); }
  /** Freezes the shape it is in. */
  set(on: boolean) { this.stiff = on ? 1 : 0; this.hold = null; }

  /** Carried over into other axes. */
  move(to: (p: THREE.Vector3) => THREE.Vector3) { for (const l of [this.p, this.q]) for (let i = 0; i < RAG; i++) to(v.fromArray(l, i * 3)).toArray(l, i * 3); }
  /** Joints as somebody standing at `feet` and facing `face` would see them: for `Walkers.rag`, from `o`, with `k` for how much they count. */
  lend(feet: THREE.Vector3, face: THREE.Vector3, out: Float32Array, o: number, k: number) {
    const p = this.p, l = Math.hypot(face.x, face.z) || 1, fx = face.x / l, fz = face.z / l;
    out[o] = k;
    // Their right is face x up; their back is where they are not looking.
    for (let i = 0; i < RAG; i++) { const x = p[i * 3]! - feet.x, z = p[i * 3 + 2]! - feet.z; out[o + 1 + i * 3] = -x * fz + z * fx; out[o + 2 + i * 3] = p[i * 3 + 1]! - feet.y; out[o + 3 + i * 3] = -(x * fx + z * fz); }
  }

  private tie(a: number, b: number, len: number, k: number, only = 0) {
    const p = this.p, i = a * 3, j = b * 3, x = p[j]! - p[i]!, y = p[j + 1]! - p[i + 1]!, z = p[j + 2]! - p[i + 2]!, d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    if (only < 0 && d >= len) return;
    const la = LIGHT[a]!, lb = LIGHT[b]!, e = ((d - len) / d / (la + lb)) * k, s = e * la, t = e * lb;
    p[i]! += x * s; p[i + 1]! += y * s; p[i + 2]! += z * s; p[j]! -= x * t; p[j + 1]! -= y * t; p[j + 2]! -= z * t;
  }
  /** Knees do not go backwards, nor elbows forwards. `sign` 1 for the way the body faces. */
  private hinge(a: number, m: number, b: number, sign: number, k: number) {
    const p = this.p, i = a * 3, j = m * 3, l = b * 3;
    const s = ((p[j]! - (p[i]! + p[l]!) / 2) * fwd.x + (p[j + 1]! - (p[i + 1]! + p[l + 1]!) / 2) * fwd.y + (p[j + 2]! - (p[i + 2]! + p[l + 2]!) / 2) * fwd.z) * sign;
    if (s >= 0) return;
    const c = -s * k * sign, x = fwd.x * c, y = fwd.y * c, z = fwd.z * c;
    p[j]! += x * 0.5; p[j + 1]! += y * 0.5; p[j + 2]! += z * 0.5;
    p[i]! -= x * 0.25; p[i + 1]! -= y * 0.25; p[i + 2]! -= z * 0.25; p[l]! -= x * 0.25; p[l + 1]! -= y * 0.25; p[l + 2]! -= z * 0.25;
  }
  /** Which way a pair of joints faces, into `fwd`. */
  private facing(r: number, l: number) {
    side.fromArray(this.p, r * 3).sub(v.fromArray(this.p, l * 3)); up.fromArray(this.p, R.neck * 3).sub(v.fromArray(this.p, 0));
    return fwd.copy(up).cross(side).normalize();
  }

  /** Asks what is under every part that has moved since it was last asked. */
  private survey(world: RagWorld, dt: number) {
    const p = this.p, g = this.ground, all = (this.askAge += dt) > 0.3; let moved = all;
    if (all) this.askAge = 0;
    for (let i = 0; i < SAMPLES; i++) {
      let x, y, z;
      if (i < RAG) { const j = i * 3; x = p[j]!; y = p[j + 1]!; z = p[j + 2]!; } else { const M = MIDS[i - RAG]!, a = M[0] * 3, b = M[1] * 3; x = (p[a]! + p[b]!) / 2; y = (p[a + 1]! + p[b + 1]!) / 2; z = (p[a + 2]! + p[b + 2]!) / 2; }
      if (!all && Math.abs(x - this.askedX[i]!) + Math.abs(z - this.askedZ[i]!) < 0.035) continue;
      this.askedX[i] = x; this.askedZ[i] = z; g[i] = world.floor(x, y + 0.25, z) ?? -1e9; moved = true;
    }
    if (!moved) return;
    // The lie of the land, as a sheet laid through all of that. Where no sheet fits there are steps, and steps are level.
    let mx = 0, mz = 0, mg = 0;
    for (let i = 0; i < RAG; i++) { mx += p[i * 3]!; mz += p[i * 3 + 2]!; mg += g[i]!; }
    mx /= RAG; mz /= RAG; mg /= RAG;
    let xx = 1e-3, zz = 1e-3, xz = 0, xg = 0, zg = 0;
    for (let i = 0; i < RAG; i++) { const x = p[i * 3]! - mx, z = p[i * 3 + 2]! - mz, h = g[i]! - mg; xx += x * x; zz += z * z; xz += x * z; xg += x * h; zg += z * h; }
    const det = xx * zz - xz * xz; this.gx = this.gz = 0;
    if (det < 1e-5 || mg < -1e6) return;
    const a = (xg * zz - zg * xz) / det, b = (zg * xx - xg * xz) / det;
    if (Math.abs(a) + Math.abs(b) > 1.6) return;
    for (let i = 0; i < RAG; i++) if (Math.abs(g[i]! - mg - a * (p[i * 3]! - mx) - b * (p[i * 3 + 2]! - mz)) > 0.07) return;
    this.gx = a; this.gz = b;
  }
  /** Necks, hips and shoulders only go so far. */
  private limits() {
    this.facing(R.hiR, R.hiL); side.normalize(); up.normalize();
    this.hinge(R.hiR, R.knR, R.ftR, 1, 0.8); this.hinge(R.hiL, R.knL, R.ftL, 1, 0.8);
    this.bound(R.hiR, R.knR, fwd, 0.36, 9); this.bound(R.hiL, R.knL, fwd, 0.36, 9);
    this.bound(R.hiR, R.knR, side, 0.34, 0.74); this.bound(R.hiL, R.knL, side, 0.74, 0.34);
    this.facing(R.shR, R.shL); side.normalize(); up.normalize();
    this.hinge(R.shR, R.elR, R.haR, -1, 0.35); this.hinge(R.shL, R.elL, R.haL, -1, 0.35);
    this.bound(R.shR, R.elR, fwd, 0.62, 9); this.bound(R.shL, R.elL, fwd, 0.62, 9);
    this.bound(R.neck, R.head, up, -0.45, 9); this.bound(R.neck, R.head, side, 0.6, 0.6); this.bound(R.neck, R.head, fwd, 0.5, 0.85);
  }
  /** Keeps the way from `a` to `b` between so far against a direction and so far along it, in shares of its own length. */
  private bound(a: number, b: number, d: THREE.Vector3, back: number, on: number) {
    const p = this.p, i = a * 3, j = b * 3, x = p[j]! - p[i]!, y = p[j + 1]! - p[i + 1]!, z = p[j + 2]! - p[i + 2]!, l = Math.sqrt(x * x + y * y + z * z), t = x * d.x + y * d.y + z * d.z, e = t < -back * l ? -back * l - t : t > on * l ? on * l - t : 0;
    if (!e) return;
    const s = e * 0.42, u = e * 0.18;
    p[j]! += d.x * s; p[j + 1]! += d.y * s; p[j + 2]! += d.z * s; p[i]! -= d.x * u; p[i + 1]! -= d.y * u; p[i + 2]! -= d.z * u;
  }

  /** Joints somebody else has hold of, and where they are holding them. */
  gripped: readonly number[] = NONE; readonly grip = new Float64Array(RAG * 3);
  update(dt: number, world: RagWorld) {
    this.age += dt; this.bump = 0;
    if (this.asleep) return;
    const p = this.p, q = this.q, n = Math.min(Math.floor((this.spare += dt) / STEP), 12);
    this.spare = Math.min(this.spare - n * STEP, STEP);
    if (!n) return;
    this.down = false;
    this.firm = Math.max(0, this.firm - (n * STEP) / this.slack);
    if (this.stiff > 0 && !this.hold) { this.hold = new Float64Array(RAG * RAG); for (let a = 0; a < RAG; a++) for (let b = a + 1; b < RAG; b++) this.hold[a * RAG + b] = this.dist(a, b); }
    // Going fast, the walls are looked at more than once.
    const parts = Math.min(3, Math.max(1, Math.ceil((Math.sqrt(this.fastest()) * n) / 0.22)));
    for (let c = 0, done = 0; c < parts; c++) {
      const m = Math.round((n * (c + 1)) / parts) - done; done += m;
      this.survey(world, (m * STEP));
      for (let s = 0; s < m; s++) this.tick();
      if (world.collide) this.walls(world);
    }
    const most = Math.sqrt(this.fastest()) / STEP;
    // Nearly still is as good as still: the last of it is let out, or somebody would tremble until morning.
    if (this.down && most < 0.9 && !this.trying && this.age > 0.8) this.calm(Math.min(0.5, dt * 5));
    this.quiet = most < 0.25 ? this.quiet + dt : 0;
    if (!this.trying && this.weight > 0.5 && (this.quiet > 0.3 || (this.age > 9 && most < 1))) { this.asleep = true; q.set(p); }
  }
  /** The most any joint moves in one step, squared. */
  private fastest() { const p = this.p, q = this.q; let most = 0; for (let i = 0; i < RAG; i++) { if (this.lost[i]) continue; const j = i * 3, m = (p[j]! - q[j]!) ** 2 + (p[j + 1]! - q[j + 1]!) ** 2 + (p[j + 2]! - q[j + 2]!) ** 2; if (m > most) most = m; } return most; }

  private tick() {
    const p = this.p, q = this.q, k = this.size, fall = this.gravity * this.weight * STEP * STEP, top = 42 * STEP;
    for (let i = 0; i < RAG; i++) {
      const j = i * 3, t = this.trying && !this.lost[i] ? this.pull[i]! : 0, keep = 0.9975 - (t > 0 ? Math.min(0.75, 1.7 * Math.sqrt(t)) : 0);
      let x = (p[j]! - q[j]!) * keep, y = (p[j + 1]! - q[j + 1]!) * keep, z = (p[j + 2]! - q[j + 2]!) * keep;
      const l = x * x + y * y + z * z; if (l > top * top) { const f = top / Math.sqrt(l); x *= f; y *= f; z *= f; }
      if (t > 0) { x += (this.aim[j]! - p[j]!) * t; y += (this.aim[j + 1]! - p[j + 1]!) * t; z += (this.aim[j + 2]! - p[j + 2]!) * t; }
      q[j] = p[j]!; q[j + 1] = p[j + 1]!; q[j + 2] = p[j + 2]!;
      p[j]! += x; p[j + 1]! += y - (this.lost[i] ? 0 : fall * (1 - Math.min(1, t * 14))); p[j + 2]! += z;
    }
    for (let it = 0; it < HARD; it++) {
      // Somebody has hold of them, with two hands and not very well.
      for (const i of this.gripped) { const j = i * 3, g = this.grip, x = g[j]! - p[j]!, y = g[j + 1]! - p[j + 1]!, z = g[j + 2]! - p[j + 2]!, l = Math.sqrt(x * x + y * y + z * z), m = l > 1e-5 ? Math.min(l * 0.5, 0.012) / l : 0; p[j]! += x * m; p[j + 1]! += y * m; p[j + 2]! += z * m; }
      if (this.hold) for (let a = 0; a < RAG; a++) for (let b = a + 1; b < RAG; b++) this.tie(a, b, this.hold[a * RAG + b]!, 0.6);
      else if (it % 2 === 0) {
        for (let c = 0; c < GRISTLE.length; c++) { const g = GRISTLE[c]!; this.tie(g[0], g[1], this.soft[c]!, g[2] * 1.3); }
        if (this.firm > 0.02) for (let c = 0; c < SPANS.length; c++) this.tie(SPANS[c]![0], SPANS[c]![1], this.span[c]!, 0.4 * this.firm);
        for (let c = 0; c < APART.length; c++) this.tie(APART[c]![0], APART[c]![1], this.near[c]!, 0.8, -1);
        for (let c = 0; c < CLEAR.length; c++) { const e = CLEAR[c]!; this.tie(e[0], e[1], e[2] * k, 0.8, -1); }
        this.limits();
        for (let c = 0; c < FOLDS.length; c++) { const f = FOLDS[c]!; this.tie(f[0], f[1], (this.len[8 + c * 2]! + this.len[9 + c * 2]!) * f[3], 0.9, -1); }
      }
      for (let c = 0; c < BONES.length; c++) this.tie(BONES[c]![0], BONES[c]![1], this.len[c]!, 1);
      this.stand(it);
    }
  }
  /** The floor has the last word. */
  private stand(it: number) {
    const p = this.p, q = this.q, g = this.ground, k = this.size, nl = 1 / Math.sqrt(1 + this.gx * this.gx + this.gz * this.gz), nx = -this.gx * nl, nz = -this.gz * nl;
    for (let i = RAG; i < SAMPLES; i++) {
      const M = MIDS[i - RAG]!, a = M[0] * 3, b = M[1] * 3, e = g[i]! + M[2] * k - (p[a + 1]! + p[b + 1]!) / 2;
      if (e <= 0 || e > 0.16 || this.lost[M[1]]) continue;
      p[a + 1]! += e; p[b + 1]! += e; q[a + 1]! += e; q[b + 1]! += e;
      if (!it) { const f = 0.12; q[a]! += (p[a]! - q[a]!) * f; q[a + 2]! += (p[a + 2]! - q[a + 2]!) * f; q[b]! += (p[b]! - q[b]!) * f; q[b + 2]! += (p[b + 2]! - q[b + 2]!) * f; }
    }
    for (let i = 0; i < RAG; i++) {
      if (this.lost[i]) continue;
      const j = i * 3, e = g[i]! + (FAT[i]! * k) / nl - p[j + 1]!;
      if (e <= 0) continue;
      this.down = true;
      // Too far down to have fallen there: a step, or the edge of something. Out sideways, by way of up.
      if (e > 0.5) { p[j + 1]! += 0.06; if (!it) q[j + 1] = p[j + 1]!; continue; }
      const c = e * nl;
      if (it) { p[j]! += nx * c; p[j + 1]! += nl * c; p[j + 2]! += nz * c; continue; }
      let x = p[j]! - q[j]!, y = p[j + 1]! - q[j + 1]!, z = p[j + 2]! - q[j + 2]!;
      const vn = x * nx + y * nl + z * nz, hit = -vn / STEP;
      p[j]! += nx * c; p[j + 1]! += nl * c; p[j + 2]! += nz * c;
      if (hit > this.bump) { this.bump = hit; this.bumpAt.set(p[j]!, g[i]!, p[j + 2]!); }
      // Bodies do not bounce much. How far they slide depends on what is leaning on them.
      x -= nx * vn; y -= nl * vn; z -= nz * vn;
      const t = Math.sqrt(x * x + y * y + z * z), f = Math.max(0, 1 - 0.05 - (0.85 * c) / Math.max(t, 1e-6)), out = vn < 0 ? Math.min(-vn, 0.1) * (hit > 2 ? 0.16 : 0) : vn;
      q[j] = p[j]! - x * f - nx * out; q[j + 1] = p[j + 1]! - y * f - nl * out; q[j + 2] = p[j + 2]! - z * f - nz * out;
    }
  }
  private walls(world: RagWorld) {
    const p = this.p, q = this.q, k = this.size;
    // Nothing within arm's reach of the middle: nothing to ask fifteen times.
    this.at(R.pelvis, v); w.copy(v); world.collide!(v, 1.5 * k);
    if (world.wide !== false && Math.abs(v.x - w.x) + Math.abs(v.z - w.z) < 1e-6) return;
    // Those who were inside something to begin with (behind a counter, say) are left there.
    if (world.deep) { v.copy(w); world.collide!(v, 0.1 * k); if (Math.hypot(v.x - w.x, v.z - w.z) > world.deep) return; }
    const mx = w.x, mz = w.z;
    for (let i = 0; i < RAG; i++) {
      if (this.lost[i]) continue;
      this.at(i, v); w.copy(v); world.collide!(v, FAT[i]! * k + 0.02);
      let x = v.x - w.x, z = v.z - w.z; const d = Math.hypot(x, z);
      if (d < 1e-4) continue;
      // Out by the side the rest of them is on, not the far one.
      if (i && x * (mx - w.x) + z * (mz - w.z) < 0 && d > 0.12) { const l = Math.hypot(mx - w.x, mz - w.z) || 1; x = ((mx - w.x) / l) * d; z = ((mz - w.z) / l) * d; }
      const j = i * 3, nx = x / d, nz = z / d, f = Math.min(d, 0.35);
      let vx = p[j]! - q[j]!, vz = p[j + 2]! - q[j + 2]!; const into = -(vx * nx + vz * nz);
      if (into / STEP > this.bump) { this.bump = into / STEP; this.bumpAt.copy(w); }
      p[j]! += nx * f; p[j + 2]! += nz * f;
      if (into > 0) { vx += nx * into * 1.2; vz += nz * into * 1.2; }
      q[j] = p[j]! - vx * 0.8; q[j + 2] = p[j + 2]! - vz * 0.8;
    }
  }


  /** Which joint `ray` found. */
  struck = 0;
  /** Whether a line runs into any of it: how far along, or null. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    let best = max, any = false;
    for (let i = 0; i < RAG; i++) {
      if (this.lost[i]) continue;
      this.at(i, v).sub(from);
      const t = v.dot(dir), r = (FAT[i]! + 0.05) * this.size, off = v.lengthSq() - t * t;
      if (t < 0 || off > r * r || t - r > best) continue;
      best = Math.max(0, t - Math.sqrt(r * r - off)); any = true; this.struck = i;
    }
    return any ? best : null;
  }
  /** Which way is out of the chest, and which way the head lies. */
  chest(face: THREE.Vector3, head: THREE.Vector3) { this.facing(R.shR, R.shL); face.copy(fwd); head.copy(up).normalize(); }
}
