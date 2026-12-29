import * as THREE from 'three';

/**
 * Somebody who has stopped holding themselves up: fifteen joints, the bones between them, and gravity. Metres, +Y up,
 * in whatever axes the place has. Rules and drawing both read the same joints.
 */
export const RAG = 15;
export const Rag = { pelvis: 0, neck: 1, head: 2, shR: 3, elR: 4, haR: 5, shL: 6, elL: 7, haL: 8, hiR: 9, knR: 10, ftR: 11, hiL: 12, knL: 13, ftL: 14 } as const;
const R = Rag;
/** How thick somebody is at each joint, how light each joint is, for somebody 1.7 m tall. */
const FAT = [0.115, 0.1, 0.105, 0.085, 0.05, 0.045, 0.085, 0.05, 0.045, 0.1, 0.062, 0.055, 0.1, 0.062, 0.055];
const LIGHT = [0.5, 0.55, 1.1, 0.8, 1.6, 2.2, 0.8, 1.6, 2.2, 0.7, 1.2, 1.7, 0.7, 1.2, 1.7];
/** Standing at ease, facing -z, for whoever has not been drawn yet. */
const STAND = [0, 0.93, 0, 0, 1.45, 0, 0, 1.62, -0.03, 0.18, 1.4, 0, 0.25, 1.12, 0.03, 0.27, 0.86, -0.06, -0.18, 1.4, 0, -0.25, 1.12, 0.03, -0.27, 0.86, -0.06, 0.09, 0.89, 0, 0.1, 0.49, -0.03, 0.11, 0.08, 0.02, -0.09, 0.89, 0, -0.1, 0.49, -0.03, -0.11, 0.08, 0.02];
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
const STEP = 1 / 90;

export interface RagWorld {
  /** Ground under a point, or null where there is none. */
  floor(x: number, y: number, z: number): number | null;
  /** Pushes a point of this radius out of whatever it is in. */
  collide?(p: THREE.Vector3, r: number): void;
}

const v = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3();

export class Ragdoll {
  readonly p = new Float64Array(RAG * 3);
  readonly q = new Float64Array(RAG * 3);
  private ground = new Float64Array(RAG);
  private len = new Float64Array(BONES.length);
  private soft = new Float64Array(GRISTLE.length);
  private near = new Float64Array(APART.length);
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
  constructor(joints: ArrayLike<number> | null, feet: THREE.Vector3, face: THREE.Vector3, /** Against somebody 1.7 m tall. */ readonly size = 1, vel?: THREE.Vector3) {
    const p = this.p, l = Math.hypot(face.x, face.z) || 1, fx = face.x / l, fz = face.z / l;
    for (let i = 0; i < RAG; i++) {
      const j = i * 3;
      if (joints) { p[j] = joints[j]!; p[j + 1] = joints[j + 1]!; p[j + 2] = joints[j + 2]!; continue; }
      const x = STAND[j]! * size, z = STAND[j + 2]! * size;
      p[j] = feet.x - fz * x - fx * z; p[j + 1] = feet.y + STAND[j + 1]! * size; p[j + 2] = feet.z + fx * x - fz * z;
    }
    this.q.set(p);
    if (vel) for (let i = 0; i < RAG; i++) this.kick(i, vel.x, vel.y, vel.z);
    BONES.forEach(([a, b], i) => (this.len[i] = Math.max(this.dist(a, b), 0.02)));
    // Built as they stand, not as they happen to be bent.
    const d = (a: number, b: number) => Math.hypot(STAND[a * 3]! - STAND[b * 3]!, STAND[a * 3 + 1]! - STAND[b * 3 + 1]!, STAND[a * 3 + 2]! - STAND[b * 3 + 2]!) * size;
    GRISTLE.forEach(([a, b], i) => (this.soft[i] = joints ? (this.dist(a, b) + d(a, b)) / 2 : d(a, b)));
    APART.forEach(([a, b, k], i) => (this.near[i] = d(a, b) * k));
  }
  private dist(a: number, b: number) { const p = this.p; return Math.hypot(p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!); }
  private kick(i: number, x: number, y: number, z: number) { this.q[i * 3]! -= x * STEP; this.q[i * 3 + 1]! -= y * STEP; this.q[i * 3 + 2]! -= z * STEP; }
  at(i: number, out: THREE.Vector3) { return out.fromArray(this.p, i * 3); }
  speed(i: number, out: THREE.Vector3) { const j = i * 3, p = this.p, q = this.q; return out.set(p[j]! - q[j]!, p[j + 1]! - q[j + 1]!, p[j + 2]! - q[j + 2]!).divideScalar(STEP); }
  lose(joints: readonly number[]) { for (const i of joints) this.lost[i] = 1; this.wake(); }
  wake() { this.asleep = false; this.quiet = 0; }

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

  update(dt: number, world: RagWorld) {
    this.age += dt; this.bump = 0;
    if (this.asleep) return;
    const p = this.p, q = this.q, n = Math.min(Math.floor((this.spare += dt) / STEP), 12), k = this.size;
    this.spare = Math.min(this.spare - n * STEP, STEP);
    if (!n) return;
    for (let i = 0; i < RAG; i++) this.ground[i] = world.floor(p[i * 3]!, p[i * 3 + 1]! + 0.25, p[i * 3 + 2]!) ?? -1e9;
    if (this.stiff > 0 && !this.hold) { this.hold = new Float64Array(RAG * RAG); for (let a = 0; a < RAG; a++) for (let b = a + 1; b < RAG; b++) this.hold[a * RAG + b] = this.dist(a, b); }
    for (let s = 0; s < n; s++) {
      const fall = this.gravity * this.weight * STEP * STEP;
      for (let i = 0; i < RAG; i++) {
        const j = i * 3; let x = (p[j]! - q[j]!) * 0.9975, y = (p[j + 1]! - q[j + 1]!) * 0.9975, z = (p[j + 2]! - q[j + 2]!) * 0.9975;
        const l = Math.hypot(x, y, z), top = 42 * STEP; if (l > top) { x *= top / l; y *= top / l; z *= top / l; }
        q[j] = p[j]!; q[j + 1] = p[j + 1]!; q[j + 2] = p[j + 2]!;
        p[j]! += x; p[j + 1]! += y - (this.lost[i] ? 0 : fall); p[j + 2]! += z;
      }
      for (let it = 0; it < 5; it++) {
        if (this.hold) for (let a = 0; a < RAG; a++) for (let b = a + 1; b < RAG; b++) this.tie(a, b, this.hold[a * RAG + b]!, 0.6);
        else {
          for (let c = 0; c < GRISTLE.length; c++) this.tie(GRISTLE[c]![0], GRISTLE[c]![1], this.soft[c]!, GRISTLE[c]![2]);
          for (let c = 0; c < APART.length; c++) this.tie(APART[c]![0], APART[c]![1], this.near[c]!, 0.7, -1);
          for (const [a, b, m] of CLEAR) this.tie(a, b, m * k, 0.7, -1);
          this.facing(R.hiR, R.hiL); this.hinge(R.hiR, R.knR, R.ftR, 1, 0.8); this.hinge(R.hiL, R.knL, R.ftL, 1, 0.8);
          this.facing(R.shR, R.shL); this.hinge(R.shR, R.elR, R.haR, -1, 0.35); this.hinge(R.shL, R.elL, R.haL, -1, 0.35);
          for (const [a, b, m, f] of FOLDS) this.tie(a, b, (this.boneOf(a, m) + this.boneOf(m, b)) * f, 0.8, -1);
        }
        for (let c = 0; c < BONES.length; c++) this.tie(BONES[c]![0], BONES[c]![1], this.len[c]!, 1);
        // The floor has the last word.
        for (let i = 0; i < RAG; i++) {
          if (this.lost[i]) continue;
          const j = i * 3, low = this.ground[i]! + FAT[i]! * k;
          if (p[j + 1]! >= low) continue;
          const vy = (q[j + 1]! - p[j + 1]!) / STEP;
          if (it === 0 && vy > this.bump) { this.bump = vy; this.bumpAt.set(p[j]!, this.ground[i]!, p[j + 2]!); }
          // Too far down to have fallen there: a step, or the edge of something. Out sideways, by way of up.
          p[j + 1] = p[j + 1]! < low - 0.5 ? p[j + 1]! + 0.06 : low;
          if (it) continue;
          // Bodies do not bounce much, nor slide far.
          q[j + 1] = p[j + 1]! + Math.min(vy * STEP, 0.1) * (vy > 2 ? 0.16 : 0); q[j]! += (p[j]! - q[j]!) * 0.22; q[j + 2]! += (p[j + 2]! - q[j + 2]!) * 0.22;
        }
      }
    }
    if (world.collide) for (const i of SOLID) {
      if (this.lost[i]) continue;
      this.at(i, v); w.copy(v); world.collide(v, FAT[i]! * k + 0.02);
      const x = v.x - w.x, z = v.z - w.z, d = Math.hypot(x, z);
      if (d < 1e-4) continue;
      const j = i * 3, into = -((p[j]! - q[j]!) * x + (p[j + 2]! - q[j + 2]!) * z) / d;
      if (into / STEP > this.bump) { this.bump = into / STEP; this.bumpAt.copy(w); }
      const f = Math.min(1, 0.35 / d); p[j]! += x * f; p[j + 2]! += z * f;
      q[j] = p[j]! - (p[j]! - q[j]! + 0) * 0.3; q[j + 2] = p[j + 2]! - (p[j + 2]! - q[j + 2]!) * 0.3;
      if (into > 0) { q[j]! -= (x / d) * into * 0.25; q[j + 2]! -= (z / d) * into * 0.25; }
    }
    let most = 0;
    for (let i = 0; i < RAG; i++) { if (this.lost[i]) continue; const j = i * 3; most = Math.max(most, (p[j]! - q[j]!) ** 2 + (p[j + 1]! - q[j + 1]!) ** 2 + (p[j + 2]! - q[j + 2]!) ** 2); }
    this.quiet = Math.sqrt(most) / STEP < 0.22 ? this.quiet + dt : 0;
    if (this.quiet > 0.35 || (this.age > 9 && Math.sqrt(most) / STEP < 1)) if (this.weight > 0.5) { this.asleep = true; q.set(p); }
  }
  private boneOf(a: number, b: number) { for (let c = 0; c < BONES.length; c++) if (BONES[c]![0] === a && BONES[c]![1] === b) return this.len[c]!; return 0; }

  /** Whether a line runs into any of it: how far along, or null. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    let best = max, any = false;
    for (let i = 0; i < RAG; i++) {
      if (this.lost[i]) continue;
      this.at(i, v).sub(from);
      const t = v.dot(dir), r = (FAT[i]! + 0.05) * this.size, off = v.lengthSq() - t * t;
      if (t < 0 || off > r * r || t - r > best) continue;
      best = Math.max(0, t - Math.sqrt(r * r - off)); any = true;
    }
    return any ? best : null;
  }
  /** Which way is out of the chest, and which way the head lies. */
  chest(face: THREE.Vector3, head: THREE.Vector3) { this.facing(R.shR, R.shL); face.copy(fwd); head.copy(up).normalize(); }
}
const SOLID = [R.pelvis, R.head, R.neck, R.elR, R.elL, R.knR, R.knL, R.ftR, R.ftL];
