import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { Body, type Crash } from './crash';
import type { Patch } from './kerbside';

/** Anybody who can be got out of the way. `p` is where their own business has them, planet axes; `hit` is where they are instead. */
export interface Folk { p: THREE.Vector3; face: THREE.Vector3; scale: number; here: number; seed: number; hit?: Fall | null }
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
  body: Body | null = null;
  /** Facing when it began, on the patch, and lying when it stopped. */
  yaw = 0; readonly lay = new THREE.Quaternion(); y0 = 0;
  limp = false; said = false;
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Quaternion();

/** People who have been missed, or not quite. Nobody here is ever hurt in a way that a cup of tea would not mend. */
export class Falls {
  readonly down = new Set<Folk>();
  constructor(private sim: Crash, private patch: Patch, /** Height of whatever is under a place on the patch. */ private floor: (x: number, y: number, z: number) => number, private say: (who: Folk, hit: boolean) => void) {}

  private begin(f: Folk): Fall {
    const h = f.hit ??= new Fall();
    if (!this.down.has(f)) { this.down.add(f); h.stage = 'back'; h.off.set(0, 0, 0); h.vel.set(0, 0, 0); h.limp = h.said = false; h.turn.copy(NONE); h.high = 0; h.pos.copy(f.p); h.face.copy(f.face); }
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
  throw(f: Folk, vx: number, vy: number, vz: number, wild: number) {
    const h = this.begin(f), s = f.scale;
    if (h.stage === 'fly') return;
    this.patch.to(h.pos, a); this.patch.dir(h.face, b);
    h.yaw = Math.atan2(b.x, b.z);
    const c = (h.body ??= new Body(0.24 * s, 0.86 * s, 0.16 * s, 70 * s * s * s));
    c.place(a.x, a.y + 0.88 * s, a.z); c.face(b.x, b.z); c.vx = vx; c.vy = vy; c.vz = vz; c.ghost = true; c.bounce = 0.25; c.grip = 0.7; c.ref = f; c.wake();
    // Over in the direction they were sent, with something of their own.
    const r = () => (Math.random() - 0.5) * wild;
    c.wx = vz * 0.55 + r(); c.wy = r() * 1.4; c.wz = -vx * 0.55 + r();
    if (!this.sim.bodies.includes(c)) this.sim.add(c);
    h.stage = 'fly'; h.t = 0; h.limp = true; h.said = false;
  }
  private stop(f: Folk) { const h = f.hit; if (h?.body) this.sim.remove(h.body); f.hit = null; this.down.delete(f); }
  clear() { for (const f of [...this.down]) this.stop(f); }
  /** The patch has been laid somewhere else. */
  shift(from: Patch) { for (const f of this.down) { const h = f.hit!; for (const v of [h.off, h.vel]) this.patch.dir(from.way(v, v), v); q0.copy(this.patch.q).multiply(from.inv); h.lay.premultiply(q0); } }

  update(dt: number) {
    for (const f of this.down) {
      const h = f.hit!, A = h.act, s = f.scale;
      if (f.here <= 0) { this.stop(f); continue; }
      h.t += dt; A.fill(0); h.high = 0; h.speed = 0;
      this.patch.to(f.p, a);
      if (h.stage === 'fly' || h.stage === 'lie') {
        const c = h.body!;
        // The turn since they stood: what the body has now, less the way it faced.
        q0.setFromAxisAngle(UP, h.yaw).invert(); q1.set(c.qx, c.qy, c.qz, c.qw).multiply(q0);
        h.lay.copy(q1);
        b.set(c.x, c.y - 0.88 * s, c.z);
        h.off.copy(b).sub(a); h.y0 = b.y;
        const flap = h.stage === 'fly' && c.awake ? 1 : 0.35, w = h.t * 13;
        A.set([0.5 + 0.12 * Math.sin(w), 1.35 + 0.3 * Math.sin(w * 0.8) * flap, -0.2, 0.9, -0.5 - 0.12 * Math.cos(w), 1.3 + 0.3 * Math.cos(w * 0.9) * flap, -0.15, 0.9, 0.25 * flap, 0.1, 0.3 * Math.sin(w * 0.6) * flap, 0]);
        if (h.stage === 'fly' && ((!c.awake || Math.hypot(c.vx, c.vy, c.vz) < 0.7) && c.grounded && h.t > 0.6 || h.t > 6)) { h.stage = 'lie'; h.t = 0; }
        else if (h.stage === 'lie' && h.t > 1.1) {
          // They sit up toward their own feet.
          const face = c.m[5]! > 0 ? -1 : 1;
          h.yaw = Math.atan2(face * c.m[1]!, face * c.m[7]!);
          q0.setFromAxisAngle(UP, h.yaw).invert(); h.lay.set(c.qx, c.qy, c.qz, c.qw).multiply(q0);
          this.sim.remove(c); h.stage = 'sit'; h.t = 0;
        }
      } else if (h.stage === 'sit' || h.stage === 'rise') {
        const k = h.stage === 'sit' ? smoothstep(0, 0.75, h.t) : 1, y = this.floor(a.x + h.off.x, h.y0 + 0.88 * s, a.z + h.off.z);
        b.set(a.x + h.off.x, h.y0 + (y - h.y0) * k, a.z + h.off.z);
        h.off.y = b.y - a.y;
        q1.copy(h.lay).slerp(NONE, k);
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
