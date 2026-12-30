import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import type { Crash } from './crash';
import type { Wreck } from './gore';
import type { Patch } from './kerbside';
import { RAG, Rag, Ragdoll } from './ragdoll';

/** Anybody who can be got out of the way. `p` is where their own business has them, planet axes; `hit` is where they are instead. */
export interface Folk { p: THREE.Vector3; face: THREE.Vector3; scale: number; here: number; seed: number; hit?: Fall | null; /** Inside something that carries them. */ aboard?: boolean; /** Height against most people's, for those whose people are tall or short. */ tall?: number }
/** Nobody shorter than this is ever hurt, by anything. */
export const GROWN = 0.8;
/** Harm that nobody walks away from. Less than this and the clinic will do. */
export const FATAL = 100;
type Stage = 'leap' | 'fly' | 'lie' | 'sit' | 'rise' | 'back';

const SHOUT = [
  'I have the right of way! I have had it since birth!', 'My other knee was the good one!', 'I am fine! I was going that way!', 'You could have just waved!', 'That was my lunch! That was going to be my lunch!', 'Do you know how long this coat has been in my family? Since Thursday!',
  'Lovely. Now I have seen the whole street.', 'I will be writing to somebody! As soon as I find out who!', 'Mind the paint! Mine, I mean!', 'Seven out of ten! You bent your bonnet!', 'I bounce. You are lucky that I bounce.', 'Nobody move! I had a contact lens!',
  'My doctor told me to get out more. I shall be having a word with my doctor.', 'Was that the number nine?', 'I have been thrown out of better cars than that!', 'Excuse me! You have dropped a wing mirror!',
];
const DODGE = ['There is a pavement! I was on it!', 'I heard you humming a street away, and I still nearly died!', 'Slow down! The soup will still be there!', 'You drive like my mother! She is not allowed to either!', 'Both hands! Use both hands!', 'That is not what the horn is for, but thank you!', 'I saw my whole life! There was a lot of queueing!'];
export const shout = (seed: number, hit: boolean) => { const l = hit ? SHOUT : DODGE; return l[seed % l.length]!; };

/** How somebody is made to stand while this goes on, for crowd.ts: see `Walkers`. */
export class Fall {
  stage: Stage = 'back';
  t = 0;
  /** Feet as if they stood there, and the way they face, planet axes. */
  readonly pos = new THREE.Vector3(); readonly face = new THREE.Vector3();
  speed = 0;
  readonly act = new Float32Array(12);
  /** The turn of the whole body about its middle, planet axes, and how far it is off its feet. */
  readonly turn = new THREE.Quaternion(); high = 0;
  /** Off from where they should be, on the patch. */
  readonly off = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** Every joint of them, on the patch, for as long as nothing is holding them up; and the same as `Walkers.rag` wants it. */
  rag: Ragdoll | null = null; readonly bones = new Float32Array(1 + RAG * 3);
  /** Not getting up, for as long as anybody is there to see. */
  dead = false; /** Nor is there much of them to do it with. */ gone = false; wreck: Wreck | null = null;
  /** Facing, on the patch. */
  yaw = 0; y0 = 0;
  /** Seconds yet before they so much as sit up, how much has been done to them, and how much of that shows. */
  out = 0; harm = 0; leak = 0; pooled = false; float = 0;
  limp = false; said = false;
}

const J = new Float64Array(RAG * 3), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), q1 = new THREE.Quaternion(), NONE = new THREE.Quaternion();

/** People who have been missed, or not quite. They bleed, and they lie there longer than anybody likes, but the clinic in every town is very good. It has its limits: past `FATAL` they stay where they are until the player has gone. */
export class Falls {
  readonly down = new Set<Folk>();
  /** Where somebody's joints are drawn just now, patch axes. */
  joints: (f: Folk, out: Float64Array) => boolean = () => false;
  /** Something for whoever draws blood and dust: a landing, a drip, a pool. Patch axes. */
  onMess: (f: Folk, at: THREE.Vector3, what: 'thump' | 'drip' | 'pool', size: number) => void = () => {};
  constructor(sim: Crash, private patch: Patch, /** Height of whatever is under a place on the patch. */ private floor: (x: number, y: number, z: number) => number, private say: (who: Folk, hit: boolean) => void) { this.sim = sim; }
  private sim: Crash;
  /** Keeps a joint on this side of the walls, patch axes, where somebody knows where they are. */
  wall: ((p: THREE.Vector3) => void) | null = null;

  /** Out of the walls, and no faster for it. A joint deep inside something was there to begin with (behind a counter, say) and is left. */
  private keepOut(R: Ragdoll) {
    for (let i = 0; i < RAG; i++) {
      this.wall!(R.at(i, v0));
      if (Math.hypot(v0.x - R.p[i * 3]!, v0.z - R.p[i * 3 + 2]!) > 0.35) continue;
      for (const [k, to] of [[i * 3, v0.x], [i * 3 + 2, v0.z]] as const) {
        const v = Math.abs(R.p[k]! - R.q[k]!);
        if (to !== R.p[k]) { R.p[k] = to; R.q[k] = to - Math.max(-v, Math.min(v, to - R.q[k]!)); }
      }
    }
  }

  private begin(f: Folk): Fall {
    const h = f.hit ??= new Fall();
    if (!this.down.has(f)) { this.down.add(f); h.stage = 'back'; h.off.set(0, 0, 0); h.vel.set(0, 0, 0); h.limp = h.said = h.pooled = h.dead = h.gone = false; h.rag = h.wreck = null; h.bones[0] = h.out = h.harm = h.leak = h.float = 0; h.turn.copy(NONE); h.high = 0; h.pos.copy(f.p); h.face.copy(f.face); }
    return h;
  }
  /** Whether somebody is on their own feet and free to do something about it. */
  free(f: Folk) { const h = f.hit; return !h || !this.down.has(f) || h.stage === 'back'; }
  /** Out of the way, sideways, on the patch. */
  leap(f: Folk, x: number, z: number, far: number) {
    const h = this.begin(f);
    if (h.stage !== 'back') return;
    h.stage = 'leap'; h.t = 0; h.said = false;
    h.vel.set(x, 0, z).normalize().multiplyScalar(far / 0.42);
    this.patch.way(h.vel, h.face).normalize();
  }
  /** Somebody walked into them, or something slow leant on them. */
  nudge(f: Folk, x: number, z: number) { const h = this.begin(f); if (h.stage === 'back') { h.off.x += x; h.off.z += z; } }
  /** Off their feet and through the air, metres a second. `wild` is how much they turn over on the way. */
  throw(f: Folk, vx: number, vy: number, vz: number, wild: number) {
    // Children are quicker than cars. They have had the practice.
    if (f.scale < GROWN) { if (this.free(f)) this.leap(f, vz || 1, -vx, 3.2); return; }
    const h = this.begin(f), R = this.drop(f), r = () => (Math.random() - 0.5) * wild;
    if (!R) return;
    // Knees first: whatever hit them hit them low.
    R.at(Rag.knR, a); R.push(a, b.set(vx, vy * 0.6, vz), 0.7 * f.scale); R.at(Rag.neck, a); R.push(a, b.set(vx * 0.35 + r(), vy * 0.8, vz * 0.35 + r()), 0.5);
    h.harm += 12; h.leak = Math.min(8, h.leak + 1.5);
  }
  /** Hurt by something in particular, at a place, sent some way. All on the patch. */
  strike(f: Folk, damage: number, at: THREE.Vector3, dv: THREE.Vector3, wide: number) {
    const h = this.begin(f), was = h.harm;
    h.harm += damage; h.leak = Math.min(9, h.leak + damage * 0.09); if (h.harm >= FATAL) h.dead = true;
    const R = this.drop(f);
    if (!R) return false;
    R.push(at, dv, wide); h.out = Math.max(h.out, Math.min(75, 5 + h.harm * 0.75));
    return was < 60 && h.harm >= 60;
  }
  /** Drawn towards a point, or away from it if `a` is less than nothing. */
  tug(f: Folk, to: THREE.Vector3, k: number) { const R = this.drop(f); if (R) { R.wake(); R.draw(to, k, 1); R.calm(0.012); this.begin(f).out = Math.max(f.hit!.out, 3); } }
  /** Off the ground for a while. */
  lift(f: Folk, secs: number) { const R = this.drop(f), h = this.begin(f); if (R) { h.float = secs; h.out = Math.max(h.out, 3); R.wake(); } }
  /** Lets go of them. */
  private drop(f: Folk): Ragdoll | null {
    const h = this.begin(f), s = f.scale;
    if (h.stage === 'fly' || h.stage === 'lie') { if (h.stage === 'lie') { h.stage = 'fly'; h.t = 0.3; } return h.rag; }
    this.patch.to(h.pos, a); this.patch.dir(h.face, b); b.y = 0; b.normalize();
    h.yaw = Math.atan2(b.x, b.z);
    h.rag = new Ragdoll(this.joints(f, J) ? J : null, a, b, s);
    h.rag.gravity = this.sim.gravity;
    h.stage = 'fly'; h.t = 0; h.limp = true; h.said = false; h.pooled = false;
    return h.rag;
  }
  /** Somebody who was past help has been helped, now that nobody is looking. */
  onHeal: (f: Folk) => void = () => {};
  private stop(f: Folk) { if (f.hit?.dead) this.onHeal(f); f.hit = null; this.down.delete(f); }
  private world = { floor: (x: number, y: number, z: number) => this.floor(x, y, z) };
  clear() { for (const f of [...this.down]) this.stop(f); }
  /** The patch has been laid somewhere else. */
  shift(from: Patch) { for (const f of this.down) { const h = f.hit!; for (const v of [h.off, h.vel]) this.patch.dir(from.way(v, v), v); h.rag?.move((p) => this.patch.to(from.out(p, p), p)); } }

  update(dt: number) {
    for (const f of this.down) {
      const h = f.hit!, A = h.act, s = f.scale;
      if (f.here <= 0) { this.stop(f); continue; }
      h.t += dt; A.fill(0); h.high = 0; h.speed = 0;
      this.patch.to(f.p, a);
      if (h.stage === 'fly' || h.stage === 'lie') {
        const R = h.rag!;
        if (h.float > 0) { h.float -= dt; h.t = Math.min(h.t, 0.4); R.wake(); R.gravity = -1.1; R.calm(1.4 * dt); if (h.float <= 0) R.gravity = this.sim.gravity; }
        R.update(dt, this.world);
        if (this.wall && !R.asleep) this.keepOut(R);
        if (R.bump > 2) this.onMess(f, R.bumpAt, 'thump', R.bump);
        R.at(Rag.pelvis, b); b.y = this.floor(b.x, b.y + 0.3, b.z);
        h.off.copy(b).sub(a); h.y0 = b.y; h.out -= dt; q1.copy(NONE);
        R.lend(b, v0.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), h.bones, 0, 1);
        A[11] = h.harm > 45 || h.dead ? 1 : 0;
        if (h.leak > 0) {
          h.leak -= dt * 0.8;
          if (h.stage === 'fly' && Math.random() < dt * 5) this.onMess(f, v0.copy(b), 'drip', 0.03 + Math.random() * 0.07);
          if (R.asleep && !h.pooled) { h.pooled = true; R.at(Rag.neck, v0).setY(b.y); this.onMess(f, v0, 'pool', 0.28 + 0.1 * h.leak); }
        }
        if (h.stage === 'fly' && ((R.asleep && h.t > 0.6) || h.t > 7)) { h.stage = 'lie'; h.t = 0; }
        else if (h.stage === 'lie' && h.t > 1.1 && h.out <= 0 && !h.dead) {
          // They sit up toward their own feet, or push themselves up off their face.
          R.chest(v0, v1); const face = v0.y > 0 ? -1 : 1;
          if (Math.hypot(v1.x, v1.z) > 0.1) h.yaw = Math.atan2(face * v1.x, face * v1.z);
          h.stage = 'sit'; h.t = 0;
        }
      } else if (h.stage === 'sit' || h.stage === 'rise') {
        const k = h.stage === 'sit' ? smoothstep(0, 0.75, h.t) : 1, y = this.floor(a.x + h.off.x, h.y0 + 0.88 * s, a.z + h.off.z);
        b.set(a.x + h.off.x, h.y0 + (y - h.y0) * k, a.z + h.off.z);
        h.off.y = b.y - a.y;
        q1.copy(NONE);
        if (h.rag) { if (k < 1) h.rag.lend(b, v0.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), h.bones, 0, 1 - k); else { h.rag = null; h.bones[0] = 0; } }
        A[8] = h.stage === 'sit' ? 2 * k : 2 * (1 - smoothstep(0, 1.15, h.t));
        A[9] = h.stage === 'sit' ? 0.12 : 0.35 * Math.sin(Math.min(1, h.t / 1.15) * Math.PI);
        // A hand to the head, then a fist at whoever it was.
        if (h.stage === 'sit' && h.t > 0.7) { const shake = h.t > 1.6 ? 0.09 * Math.sin(h.t * 17) : 0; A.set([0.2, 1.62 + shake, h.t > 1.6 ? -0.42 : -0.1, 0.9], 0); }
        if (h.stage === 'sit' && h.t > 1.2 && !h.said) { h.said = true; this.say(f, true); }
        if (h.stage === 'sit' && h.t > 2.7) { h.stage = 'rise'; h.t = 0; } else if (h.stage === 'rise' && h.t > 1.2) { h.stage = 'back'; h.t = 0; }
      } else if (h.stage === 'leap') {
        const k = h.t / 0.42;
        if (k < 1) { h.off.addScaledVector(h.vel, dt); h.high = Math.sin(k * Math.PI) * 0.42; A.set([0.42, 1.55, -0.45, 1, -0.42, 1.5, -0.45, 1, 0.3, 0.55, 0, 0]); h.speed = 3; }
        else { A[8] = 0.95 * smoothstep(1.7, 1.1, h.t); A[9] = 0.3 * A[8]!; A.set([0.18, 1.5, -0.12, A[8]!, -0.18, 1.5, -0.12, A[8]!], 0); if (!h.said && h.t > 0.9) { h.said = true; this.say(f, false); } if (h.t > 1.8) { h.stage = 'back'; h.t = 0; } }
        q1.copy(NONE);
        b.set(a.x + h.off.x, 0, a.z + h.off.z); b.y = this.floor(b.x, a.y + 0.6, b.z); h.off.y = b.y - a.y;
      } else {
        // Back to whatever it was they were doing.
        const l = Math.hypot(h.off.x, h.off.z), pace = Math.min(l / Math.max(dt, 1e-3), h.limp ? 1.15 + clamp((h.t - 5) * 0.2, 0, 2) : 1.5 + clamp(h.t * 0.2, 0, 1.6));
        if (l < 0.03 || l > 120) { this.stop(f); continue; }
        const go = (pace * dt) / l; h.off.x -= h.off.x * go; h.off.z -= h.off.z * go;
        h.speed = pace;
        q1.copy(NONE);
        if (l > 0.3) { b.set(-h.off.x, 0, -h.off.z).normalize(); this.patch.way(b, b); h.face.lerp(b, damp(6, dt)).normalize(); } else h.face.lerp(f.face, damp(5, dt)).normalize();
        if (h.limp) { const w = Math.sin(h.t * 5.2), k = clamp(1.6 - h.t * 0.08, 0, 1); A[9] = k * (0.1 + 0.07 * w); A[10] = k * 0.12 * w; A[8] = k * (0.07 + 0.07 * Math.max(0, w)); A.set([0.24, 0.98, 0.12, 0.8 * k], 0); }
        b.set(a.x + h.off.x, 0, a.z + h.off.z); b.y = this.floor(b.x, a.y + 0.6, b.z); h.off.y = b.y - a.y;
      }
      this.patch.out(b, h.pos);
      if (h.stage === 'sit' || h.stage === 'rise' || h.stage === 'lie' || h.stage === 'fly') this.patch.way(b.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), h.face);
      // From patch axes into the planet's.
      h.turn.copy(this.patch.inv).multiply(q1).multiply(this.patch.q);
      if (h.high) h.high = clamp(h.high, 0, 2);
    }
  }
}
