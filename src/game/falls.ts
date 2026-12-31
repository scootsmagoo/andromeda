import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import type { Crash } from './crash';
import type { Wreck } from './gore';
import type { Patch } from './kerbside';
import { Poise } from './poise';
import { RAG, Rag, Ragdoll } from './ragdoll';

/** Anybody who can be got out of the way. `p` is where their own business has them, planet axes; `hit` is where they are instead. */
export interface Folk { p: THREE.Vector3; face: THREE.Vector3; scale: number; here: number; seed: number; hit?: Fall | null; /** Inside something that carries them. */ aboard?: boolean; /** Height against most people's, for those whose people are tall or short. */ tall?: number; /** Sitting, or behind something: not to be moved. */ rooted?: boolean }
/** Nobody shorter than this is ever hurt, by anything. */
export const GROWN = 0.8;
/** Harm that nobody walks away from. Less than this and the clinic will do. */
export const FATAL = 100;
/** `reel` is hit but still standing, for now. */
type Stage = 'leap' | 'reel' | 'fly' | 'lie' | 'sit' | 'rise' | 'back' | 'nap';
/** Bodies that may be moving about at one time. The oldest of any more than that have to make do with lying where they are. */
const LOOSE = 14;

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
  /** What gets them up again, or keeps them up: only while there is a `rag`. */
  poise: Poise | null = null;
  /** Seconds until they are drawn standing by themselves again. */
  ease = 0;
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
  wall: ((p: THREE.Vector3, r: number) => void) | null = null;
  /** What there is to lie on, where that is more than the ground: benches, bonnets, somebody's stall. */
  rest: ((x: number, y: number, z: number) => number) | null = null;
  /** Called for each body that is about to move, with the middle of it: whoever knows the walls can fetch them. */
  ready: (at: THREE.Vector3) => void = () => {};
  /** Metres a second each second, where the cars have a different idea of it. */
  gravity: number | null = null;
  private get g() { return this.gravity ?? this.sim.gravity; }

  private begin(f: Folk): Fall {
    const h = f.hit ??= new Fall();
    if (!this.down.has(f)) { this.down.add(f); h.stage = 'back'; h.off.set(0, 0, 0); h.vel.set(0, 0, 0); h.limp = h.said = h.pooled = h.dead = h.gone = false; h.rag = h.wreck = h.poise = null; h.ease = 0; h.bones[0] = h.out = h.harm = h.leak = h.float = 0; h.turn.copy(NONE); h.high = 0; h.pos.copy(f.p); h.face.copy(f.face); }
    return h;
  }
  /** Whether somebody is on their own feet and free to do something about it. */
  free(f: Folk) { const h = f.hit; return !h || !this.down.has(f) || h.stage === 'back' || h.stage === 'reel'; }
  /** Sits down where they are and sleeps, for so many seconds. False for whoever is busy falling over. */
  doze(f: Folk, secs: number) { const h = this.begin(f); if (h.stage === 'nap') { h.out = Math.max(h.out, secs); return true; } if (h.stage !== 'back' || h.rag) return false; h.stage = 'nap'; h.t = 0; h.out = secs; h.limp = false; return true; }
  /** And up again. */
  rouse(f: Folk) { const h = f.hit; if (h?.stage === 'nap') h.out = Math.min(h.out, 0); }
  /** Out of the way, sideways, on the patch. */
  leap(f: Folk, x: number, z: number, far: number) {
    const h = this.begin(f);
    if (h.stage !== 'back') return;
    h.stage = 'leap'; h.t = 0; h.said = false;
    h.vel.set(x, 0, z).normalize().multiplyScalar(far / 0.42);
    this.patch.way(h.vel, h.face).normalize();
  }
  /** Somebody walked into them, or something slow leant on them. */
  nudge(f: Folk, x: number, z: number) { const h = this.begin(f); if (h.stage === 'back') { h.off.x += x; h.off.z += z; } else if (h.stage === 'reel') { h.poise!.x += x; h.poise!.z += z; } }
  /** Pushed, `vx` and `vz` metres a second: a step or two, or over they go. False for whoever is in no state to be. */
  topple(f: Folk, vx: number, vz: number): boolean {
    if (f.scale < GROWN) { if (this.free(f)) this.leap(f, vx, vz, 1.4); return false; }
    const h = this.begin(f);
    if (h.stage !== 'back' && h.stage !== 'reel') return false;
    const v = Math.hypot(vx, vz), R = this.reel(f);
    R.at(Rag.neck, a); R.push(a, b.set(vx * 0.55, 0, vz * 0.55), 0.45);
    h.poise!.shove(vx * 0.8, vz * 0.8); if (v > 4.2) { h.poise!.doom = Math.min(h.poise!.doom, 0.28); h.harm += 2; }
    return true;
  }
  /** Off their feet and through the air, metres a second. `wild` is how much they turn over on the way. */
  throw(f: Folk, vx: number, vy: number, vz: number, wild: number) {
    // Children are quicker than cars. They have had the practice.
    if (f.scale < GROWN) { if (this.free(f)) this.leap(f, vz || 1, -vx, 3.2); return; }
    const h = this.begin(f), R = this.drop(f); if (h.poise) { h.poise.fold(false); h.poise.awake = false; } const r = () => (Math.random() - 0.5) * wild;
    if (!R) return;
    // Knees first: whatever hit them hit them low.
    R.at(Rag.knR, a); R.push(a, b.set(vx, vy * 0.6, vz), 0.7 * f.scale); R.at(Rag.neck, a); R.push(a, b.set(vx * 0.35 + r(), vy * 0.8, vz * 0.35 + r()), 0.5);
    h.harm += 12; h.leak = Math.min(8, h.leak + 1.5);
  }
  /** Hurt by something in particular, at a place, sent some way. All on the patch. */
  strike(f: Folk, damage: number, at: THREE.Vector3, dv: THREE.Vector3, wide: number) {
    const h = this.begin(f), was = h.harm, up = h.stage === 'back' || h.stage === 'leap' || h.stage === 'reel', punch = Math.hypot(dv.x, dv.z);
    h.harm += damage; h.leak = Math.min(9, h.leak + damage * 0.09); if (h.harm >= FATAL) h.dead = true;
    // A light blow is something to stagger from. A hard one, a second one, or one from which there is no coming back, is not.
    if (up && !h.dead && punch < 9 && dv.y < 4 && damage < 70) {
      const R = this.reel(f), P = h.poise!;
      R.push(at, dv, Math.min(wide, 0.45)); P.shove(dv.x * (wide > 0.8 ? 0.6 : 0.34), dv.z * (wide > 0.8 ? 0.6 : 0.34));
      let near = 9; for (let i = 0; i < RAG; i++) { const d = R.at(i, v0).distanceToSquared(at) + (i === Rag.haR || i === Rag.haL ? 0.02 : 0); if (d < near) { near = d; P.sore = i; } }
      const leg = P.sore >= Rag.hiR; if (h.harm > 26 || punch > 4.5 || leg) P.doom = Math.min(P.doom, P.t + (leg ? 0.3 : punch > 4.5 ? 0.22 : 0.55) + (f.seed % 5) * 0.05);
      h.out = Math.max(h.out, Math.min(75, 3 + h.harm * 0.6));
      return was < 60 && h.harm >= 60;
    }
    const R = this.drop(f);
    if (!R) return false;
    if (up) h.poise!.fold(!h.dead && h.harm < 60); else if (h.dead) h.poise!.awake = false;
    R.push(at, dv, wide); h.out = Math.max(h.out, Math.min(75, 5 + h.harm * 0.75));
    return was < 60 && h.harm >= 60;
  }
  /** Drawn towards a point, or away from it if `a` is less than nothing. */
  tug(f: Folk, to: THREE.Vector3, k: number) { const R = this.drop(f); if (R) { this.begin(f).poise?.fold(true); R.wake(); R.draw(to, k, 1); R.calm(0.012); this.begin(f).out = Math.max(f.hit!.out, 3); } }
  /** Carried along at `v` for as long as somebody goes on asking. */
  waft(f: Folk, v: THREE.Vector3, k: number) { const R = this.drop(f), h = this.begin(f); if (R) { h.poise?.fold(true); R.relax(); h.float = Math.max(h.float, 0.15); h.out = Math.max(h.out, 2); R.steer(v, k); } }
  /** Off the ground for a while. */
  lift(f: Folk, secs: number) { const R = this.drop(f), h = this.begin(f); if (R) { h.poise?.fold(true); R.relax(); h.float = secs; h.out = Math.max(h.out, 3); R.wake(); } }
  /** Lets go of them. */
  private drop(f: Folk): Ragdoll | null {
    const h = this.begin(f), R = this.body(f);
    if (h.stage === 'fly') return R;
    if (h.stage === 'lie' || h.stage === 'sit' || h.stage === 'rise') { if (h.poise!.state === 'rise') { R.relax(); h.poise!.state = 'lie'; h.poise!.t = 9; } h.stage = 'fly'; h.t = 0.3; return R; }
    h.stage = 'fly'; h.t = 0; h.limp = true; h.said = false; h.pooled = false;
    return R;
  }
  /** On their feet, but only just. */
  private reel(f: Folk): Ragdoll {
    const h = this.begin(f), was = h.stage, R = this.body(f);
    if (was !== 'reel') { h.stage = 'reel'; h.t = 0; h.pooled = false; h.poise = new Poise(R, this.patch.to(h.pos, a), h.yaw, f.seed); if (h.speed > 0.3) h.poise.shove(b.x * h.speed * 0.6, b.z * h.speed * 0.6); }
    return R;
  }
  /** Their joints, from however they are standing just now if there are none yet. */
  private body(f: Folk): Ragdoll {
    const h = f.hit!;
    this.patch.to(h.pos, a); this.patch.dir(h.face, b); b.y = 0; b.normalize();
    if (h.rag && h.stage !== 'back') return h.rag;
    h.yaw = Math.atan2(b.x, b.z); h.ease = 0;
    h.rag = new Ragdoll(this.joints(f, J) ? J : null, a, b, f.scale, h.speed > 0.3 ? v1.copy(b).multiplyScalar(h.speed) : undefined);
    h.rag.gravity = this.g; h.poise = new Poise(h.rag, a, h.yaw, f.seed); h.poise.fold(true);
    return h.rag;
  }
  /** Somebody who was past help has been helped, now that nobody is looking. */
  onHeal: (f: Folk) => void = () => {};
  /** On their own feet, and drawn on them. */
  private up(h: Fall) { h.stage = 'back'; h.t = 0; h.ease = 0.28; h.limp = h.harm > 10; h.rag!.relax(); }
  private stop(f: Folk) { if (f.hit?.dead) this.onHeal(f); f.hit = null; this.down.delete(f); }
  /** `wall` minds the radius it is given. */
  get wide() { return this.world.wide; } set wide(on: boolean) { this.world.wide = on; }
  private world = { floor: (x: number, y: number, z: number) => (this.rest ? this.rest(x, y, z) : this.floor(x, y, z)), collide: (p: THREE.Vector3, r: number) => this.wall?.(p, r), deep: 0.6, wide: false };
  private under = (x: number, y: number, z: number) => this.floor(x, y, z);
  /** How many bodies are moving, and have been longest. */
  private crowded() { let n = 0, old: Ragdoll | null = null; for (const f of this.down) { const R = f.hit!.rag; if (!R || R.asleep || f.hit!.stage !== 'fly') continue; n++; if (!old || R.age > old.age) old = R; } if (n > LOOSE && old!.age > 2) { old!.asleep = true; old!.q.set(old!.p); } }
  clear() { for (const f of [...this.down]) this.stop(f); }
  /** The patch has been laid somewhere else. */
  shift(from: Patch) { for (const f of this.down) { const h = f.hit!; for (const v of [h.off, h.vel]) this.patch.dir(from.way(v, v), v); h.rag?.move((p) => this.patch.to(from.out(p, p), p)); if (h.poise) { const P = h.poise; this.patch.to(from.out(a.set(P.x, P.y, P.z), a), a); P.x = a.x; P.y = a.y; P.z = a.z; this.patch.dir(from.way(a.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), a), a); P.yaw = h.yaw = Math.atan2(a.x, a.z); } } }

  update(dt: number) {
    if (dt <= 0) return;
    this.crowded();
    for (const f of this.down) {
      const h = f.hit!, A = h.act;
      if (f.here <= 0) { this.stop(f); continue; }
      h.t += dt; A.fill(0); h.high = 0; h.speed = 0;
      this.patch.to(f.p, a);
      if (h.rag && h.stage !== 'back' && h.stage !== 'leap') {
        const R = h.rag, P = h.poise!;
        if (h.float > 0) { h.float -= dt; h.t = Math.min(h.t, 0.4); R.wake(); R.gravity = -1.1; R.calm(1.4 * dt); if (h.float <= 0) R.gravity = this.g; }
        if (!R.asleep) { this.ready(R.at(Rag.pelvis, v0)); if (h.float <= 0) P.update(dt, this.under); R.update(dt, this.world); }
        if (R.bump > 2) this.onMess(f, R.bumpAt, 'thump', R.bump);
        // Falling far enough is an injury all by itself.
        if (R.bump > 7.5 && h.stage === 'fly' && h.t > 0.12) { const n = (R.bump - 7.5) * 13; h.harm += n; h.out = Math.max(h.out, Math.min(75, 5 + h.harm * 0.75)); h.leak = Math.min(9, h.leak + n * 0.05); if (h.harm >= FATAL && R.bump > 13) { h.dead = true; P.awake = false; } }
        const lying = h.stage === 'fly' || h.stage === 'lie';
        if (lying) { R.at(Rag.pelvis, b); b.y = this.floor(b.x, b.y + 0.3, b.z); } else { b.set(P.x, P.y, P.z); h.yaw = P.yaw; }
        h.off.copy(b).sub(a); h.y0 = b.y; h.out -= dt;
        R.lend(b, v0.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), h.bones, 0, 1);
        A[11] = lying && (h.harm > 45 || h.dead) ? 1 : 0;
        if (h.leak > 0) {
          h.leak -= dt * 0.8;
          if ((h.stage === 'fly' || h.stage === 'reel') && Math.random() < dt * 5) this.onMess(f, v0.copy(b), 'drip', 0.03 + Math.random() * 0.07);
          if (R.asleep && !h.pooled) { h.pooled = true; R.at(Rag.neck, v0).setY(b.y); this.onMess(f, v0, 'pool', 0.28 + 0.1 * h.leak); }
        }
        if (h.stage === 'reel') { if (P.state === 'fold') { h.stage = 'fly'; h.t = 0; h.limp = true; h.said = false; h.pooled = false; } else if (P.state === 'up') this.up(h); }
        else if (h.stage === 'fly' && ((R.asleep && h.t > 0.6) || h.t > 7)) { h.stage = 'lie'; h.t = 0; }
        else if (h.stage === 'lie' && h.t > 0.6 && h.out <= 0 && !h.dead) { h.stage = 'sit'; h.t = 0; P.awake = true; P.rise(clamp(1 + h.harm * 0.008, 1, 1.5), b.y); }
        else if (h.stage === 'sit') { if (h.t > 1.2 && !h.said) { h.said = true; this.say(f, true); } if (P.kneeling || P.state === 'up') { h.stage = 'rise'; h.t = 0; } }
        else if (h.stage === 'rise' && P.state === 'up') this.up(h);
      } else if (h.stage === 'nap') {
        // Their own business goes on without them; they stay where they sat down.
        h.out -= dt; if (h.out > 0) h.ease = Math.min(1, h.ease + dt / 1.1); else if ((h.ease -= dt / 0.7) <= 0) { h.ease = 0; h.stage = 'back'; h.t = 0; }
        const k = smoothstep(0, 1, h.ease), br = Math.sin(h.t * 1.5 + (f.seed % 7));
        A.set([0.13, 0.62, -0.34, k, -0.13, 0.62, -0.34, k, 1.9 * k, (0.62 + 0.05 * br) * k, 0.06 * k * Math.sin(f.seed), h.ease > 0.4 ? 1 : 0]);
        q1.copy(NONE); this.patch.to(h.pos, b); b.y = this.floor(b.x, b.y + 0.5, b.z); h.off.copy(b).sub(a);
      } else if (h.stage === 'leap') {
        const k = h.t / 0.42;
        if (k < 1) { h.off.addScaledVector(h.vel, dt); h.high = Math.sin(k * Math.PI) * 0.42; A.set([0.42, 1.55, -0.45, 1, -0.42, 1.5, -0.45, 1, 0.3, 0.55, 0, 0]); h.speed = 3; }
        else { A[8] = 0.95 * smoothstep(1.7, 1.1, h.t); A[9] = 0.3 * A[8]!; A.set([0.18, 1.5, -0.12, A[8]!, -0.18, 1.5, -0.12, A[8]!], 0); if (!h.said && h.t > 0.9) { h.said = true; this.say(f, false); } if (h.t > 1.8) { h.stage = 'back'; h.t = 0; } }
        q1.copy(NONE);
        b.set(a.x + h.off.x, 0, a.z + h.off.z); b.y = this.floor(b.x, a.y + 0.6, b.z); h.off.y = b.y - a.y;
      } else {
        // Back to whatever it was they were doing.
        if (h.ease > 0) { h.ease -= dt; h.bones[0] = Math.max(0, h.ease / 0.28); if (h.ease <= 0) { h.rag = h.poise = null; h.bones[0] = 0; } b.copy(a).add(h.off); this.patch.out(b, h.pos); h.face.copy(this.patch.way(b.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), b)); h.t = 0; continue; }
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
      if (h.rag && h.stage !== 'back') this.patch.way(b.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), h.face);
      // From patch axes into the planet's.
      h.turn.copy(this.patch.inv).multiply(q1).multiply(this.patch.q);
      if (h.high) h.high = clamp(h.high, 0, 2);
    }
  }
}
