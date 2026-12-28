import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import type { Rgb } from '../core/math';
import type { Node } from '../universe/cave';
import type { Meet, Xyz } from '../universe/hollow';
import { PLAN, type BeastKind, type BroodView, type Coat, type Plan } from '../render/brood-body';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Somewhere for them to live: a cave, or a patch of ground with holes in it. Metres, +Y up. */
export interface Lair {
  /** Metres to the nearest rock, less than nothing inside it. */ dist(x: number, y: number, z: number): number;
  normal<T extends Xyz>(x: number, y: number, z: number, out: T): T;
  ray(p: Xyz, v: Xyz, max: number): Meet | null;
  floor(x: number, y: number, z: number): number | null; ceiling(x: number, y: number, z: number): number;
  push(p: V3, r: number): void;
  /** Ways about, or none if it is all one place. */ readonly nodes: readonly Node[];
}
interface Leg { foot: V3; from: V3; to: V3; /** 0 to 1 through a step; 1 is standing. */ t: number; knee: V3; hip: V3 }

/** What the mind wants the body to look like, each moved towards, never jumped to. */
export interface Mood { /** Legs drawn in, 0 to 1. */ fold: number; crouch: number; jaw: number; pitch: number; roll: number; /** The head: left and up, radians. */ yaw: number; nod: number; puff: number; /** The sharp arms: 0 as legs, 1 raised; then `cut` brings them down. */ rear: number; cut: number; flap: number; bright: number }
export const calm = (): Mood => ({ fold: 0, crouch: 0, jaw: 0, pitch: 0, roll: 0, yaw: 0, nod: 0, puff: 0, rear: 0, cut: 0, flap: 0, bright: 1 });

const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), s0 = V(), n0 = V();

/** A body: where it is, which way up, and what its legs are doing about it. */
export class Rig {
  readonly plan: Plan; readonly legs: Leg[];
  readonly pos = V(); readonly up = V(0, 1, 0); readonly fwd = V(0, 0, -1); readonly vel = V();
  /** The middle of it, drawn: with the sway in. */ readonly m = new THREE.Matrix4(); private inv = new THREE.Matrix4();
  readonly now = calm(); readonly want = calm();
  /** What has come off. */ readonly lost = new Set<string>();
  readonly coat: Coat;
  /** On its feet: they hold on to things. Otherwise they only wave. */ grip = true;
  /** Dead and curling up. */ curl = 0;
  private gait = 0; private sway = 0; private jerk = V();
  constructor(readonly kind: BeastKind, readonly size: number, tint: Rgb, glow: Rgb, private seed: number) {
    this.plan = PLAN[kind]; this.coat = { tint, glow, bright: 1, state: [0, 0, 0, 1] };
    this.legs = this.plan.legs.map(() => ({ foot: V(), from: V(), to: V(), t: 1, knee: V(), hip: V() }));
  }
  get ride() { return this.plan.ride * this.size; }
  /** Body axes to the lair's. */
  basis(out = this.m) { a.copy(this.fwd).addScaledVector(this.up, -this.fwd.dot(this.up)); if (a.lengthSq() < 1e-6) a.set(1, 0, 0).addScaledVector(this.up, -this.up.x); a.normalize().negate(); b.copy(this.up).cross(a); return out.makeBasis(b, this.up, a).setPosition(this.pos); }
  place(p: V3, up: V3, fwd: V3) { this.pos.copy(p); this.up.copy(up).normalize(); this.fwd.copy(fwd); this.basis(); this.plan.legs.forEach((L, i) => { const l = this.legs[i]!; l.foot.set(L.rest[0], -this.plan.ride, L.rest[2]).multiplyScalar(this.size).applyMatrix4(this.m); l.t = 1; }); }
  /** A knock: the body gives before the feet do. */
  jolt(v: V3, k: number) { this.jerk.addScaledVector(v, k); if (this.jerk.length() > 0.5) this.jerk.setLength(0.5); }

  pose(dt: number, lair: Lair) {
    const P = this.plan, S = this.size, w = this.now, t = this.want, L = this.legs, speed = this.vel.length(), k = damp(9, dt);
    for (const x of Object.keys(w) as (keyof Mood)[]) w[x] += (t[x] - w[x]) * (x === 'cut' ? damp(26, dt) : x === 'rear' || x === 'crouch' ? damp(12, dt) : k);
    this.jerk.multiplyScalar(Math.exp(-dt * 9)); this.gait += dt * speed / (0.7 * S); this.sway += dt;
    this.basis(m0); const live = this.grip ? 1 : 0;
    const bob = (Math.sin(this.gait * 6.3) * 0.025 * saturate(speed) + Math.sin(this.sway * 2.1 + this.seed) * 0.014) * P.ride * live - w.crouch * P.ride * 0.45;
    e0.set(w.pitch + 0.02 * Math.sin(this.sway * 1.7 + this.seed), 0, w.roll + 0.03 * Math.sin(this.gait * 3.1) * saturate(speed), 'YXZ'); q0.setFromEuler(e0);
    this.m.multiplyMatrices(m0, m1.compose(a.set(0, bob * S, 0), q0, s0.setScalar(S))); this.m.elements[12]! += this.jerk.x; this.m.elements[13]! += this.jerk.y; this.m.elements[14]! += this.jerk.z;
    // Feet: they stay where they are put, until where they are put is no use any more.
    const busy = [false, false]; for (let i = 0; i < L.length; i++) if (L[i]!.t < 1) busy[P.legs[i]!.turn] = true;
    for (let i = 0; i < L.length; i++) {
      const l = L[i]!, p = P.legs[i]!, reach = (p.up + p.lo) * S, sharp = p.part === 'blade'; l.hip.set(...p.hip).applyMatrix4(this.m);
      if (!this.grip || w.fold > 0.03) {
        // Tucked in, or waving about.
        const u = this.grip ? w.fold : 1, wag = this.curl > 0 ? 0 : Math.sin(this.sway * 11 + i * 2.1) * 0.13 * (this.grip ? 0 : 1);
        a.set(p.rest[0] * lerp(0.62, 0.35, this.curl) + wag, lerp(-P.ride * 0.55, -P.ride * 0.25, this.curl), p.rest[2] * lerp(0.7, 0.4, this.curl) + wag * 0.7); if (this.grip) a.set(p.hip[0] + p.rest[0] * 0.22, -P.ride * 0.92, p.hip[2] * 0.6 + p.rest[2] * 0.2);
        a.applyMatrix4(this.m); if (this.grip && u < 0.98) { b.set(p.rest[0], -P.ride, p.rest[2]).multiplyScalar(S).applyMatrix4(m0); a.lerp(b, 1 - u); } l.foot.lerp(a, damp(this.curl > 0 ? 5 : 14, dt)); l.t = 1; l.from.copy(l.foot); l.to.copy(l.foot);
      } else {
        a.set(p.rest[0], -P.ride, p.rest[2]).multiplyScalar(S).applyMatrix4(m0).addScaledVector(this.vel, 0.13);
        const off = l.foot.distanceTo(a), far = 0.2 * reach + 0.05 * speed;
        if (l.t >= 1 && (off > far * 1.9 || (off > far && !busy[1 - p.turn]))) { busy[p.turn] = true; l.from.copy(l.foot); l.t = 0; }
        if (l.t < 1) {
          // Onto whatever is there.
          for (let j = 0; j < 2; j++) { const g = lair.dist(a.x, a.y, a.z); if (Math.abs(g) > 0.6 * reach) break; lair.normal(a.x, a.y, a.z, n0); a.addScaledVector(n0, -g); }
          l.to.copy(a); l.t = Math.min(1, l.t + dt / clamp(0.34 * S * P.ride / Math.max(speed, 0.6) + 0.06, 0.07, 0.26)); const u = smoothstep(0, 1, l.t); l.foot.lerpVectors(l.from, l.to, u).addScaledVector(this.up, Math.sin(u * Math.PI) * 0.16 * reach * 0.6);
        }
      }
      if (sharp && this.grip && (w.rear > 0.02 || w.cut > 0.02)) { const s = Math.sign(p.hip[0]), y = lerp(P.ride * 0.95, -P.ride * 0.75, w.cut), z = lerp(-0.6, -1.05, w.cut) * (p.up + p.lo) * 0.72; a.set(s * lerp(Math.abs(p.rest[0]) * 1.25, 0.06, w.cut), y, z).applyMatrix4(this.m); f.copy(l.foot).lerp(a, saturate(Math.max(w.rear, w.cut))); this.bend(l, p.up * S, p.lo * S, f, i); f.copy(l.foot); } else this.bend(l, p.up * S, p.lo * S, l.foot, i);
    }
  }
  private ends: V3[] = [];
  /** Two bones between two places, knee up and out. */
  private bend(l: Leg, up: number, lo: number, foot: V3, i: number) {
    const end = (this.ends[i] ??= V()); d.copy(foot).sub(l.hip); let r = d.length(); const max = (up + lo) * 0.985; if (r > max) { d.multiplyScalar(max / r); r = max; } end.copy(l.hip).add(d); d.normalize();
    const cos = clamp((up * up + r * r - lo * lo) / (2 * up * r), -1, 1), along = up * cos, side = up * Math.sqrt(1 - cos * cos);
    e.copy(l.hip).sub(c.setFromMatrixPosition(this.m)); e.addScaledVector(this.up, -e.dot(this.up)).normalize().multiplyScalar(0.5).add(this.curl > 0 ? c.copy(this.up).multiplyScalar(lerp(1, -0.4, this.curl)) : this.up); e.addScaledVector(d, -e.dot(d)); if (e.lengthSq() < 1e-5) e.copy(this.up); e.normalize();
    l.knee.copy(l.hip).addScaledVector(d, along).addScaledVector(e, side);
  }
  /** A stick from one place to another, its spikes to the outside. */
  private stick(p: V3, q: V3, out: V3, thick: number, m: THREE.Matrix4) { b.copy(q).sub(p); const l = b.length() || 1e-4; b.divideScalar(l); a.copy(b).cross(out); if (a.lengthSq() < 1e-6) a.set(1, 0, 0).cross(b); a.normalize(); c.copy(a).cross(b); return m.makeBasis(a.multiplyScalar(thick), b.multiplyScalar(l), c.multiplyScalar(thick)).setPosition(p); }

  /** Where a part is, now. */
  part(name: string, m: THREE.Matrix4): THREE.Matrix4 {
    const w = this.now, at = this.plan.parts[name]!, tick = Math.sin(this.sway * 5 + this.seed); let x = 0, y = 0, z = 0, s = 1; a.set(...at);
    if (name === 'head' || name === 'maw' || name === 'jawL' || name === 'jawR') { x = w.nod; y = w.yaw; }
    const head = this.plan.parts.head ?? this.plan.parts.maw;
    if ((name === 'jawL' || name === 'jawR') && head) { b.set(at[0] - head[0], at[1] - head[1], at[2] - head[2]).applyEuler(e0.set(w.nod, w.yaw, 0, 'YXZ')); a.set(head[0] + b.x, head[1] + b.y, head[2] + b.z); y += (name === 'jawL' ? 1 : -1) * (0.12 + w.jaw * 0.75 + tick * 0.04); }
    if (name === 'sac' || name === 'core') { s = 1 + w.puff * 0.28 + 0.025 * tick; x = 0.05 * Math.sin(this.sway * 1.9 + this.seed); z = 0.06 * Math.sin(this.gait * 3.1); }
    if (name === 'wingL') z = -Math.sin(w.flap) * 0.85 + 0.1; if (name === 'wingR') z = Math.sin(w.flap) * 0.85 - 0.1;
    if (name === 'tail') { x = 0.25 * Math.sin(this.sway * 2.3); y = 0.3 * Math.sin(this.sway * 1.7); }
    return m.compose(a, q0.setFromEuler(e0.set(x, y, z, 'YXZ')), s0.setScalar(s)).premultiply(this.m);
  }
  leg(i: number, lower: boolean, m: THREE.Matrix4) { const l = this.legs[i]!; e.copy(l.knee).sub(d.setFromMatrixPosition(this.m)).normalize(); return lower ? this.stick(l.knee, this.ends[i]!, e, this.size, m) : this.stick(l.hip, l.knee, e, this.size, m); }
  /** Everything that can come off, by name. */
  get names(): string[] { return [...Object.keys(this.plan.parts), ...this.legs.map((_, i) => `leg${i}`)]; }
  draw(view: BroodView, lair: Lair) {
    const C = this.coat, k = this.kind; C.bright = this.now.bright;
    for (const n of Object.keys(this.plan.parts)) {
      if (this.lost.has(n) || (n.startsWith('jaw') && (this.lost.has('head') || this.lost.has('maw')))) continue;
      if (n === 'neck') { if (this.lost.has('head')) continue; a.set(...this.plan.parts.neck!).applyMatrix4(this.m); b.set(this.plan.parts.head![0], this.plan.parts.head![1] - 0.02, this.plan.parts.head![2] + 0.08).applyMatrix4(this.m); f.copy(a); n0.copy(b); view.put(`${k}:neck`, this.stick(f, n0, this.up, this.size, m1), C); continue; }
      view.put(`${k}:${n}`, this.part(n, m1), C);
    }
    for (let i = 0; i < this.legs.length; i++) { if (this.lost.has(`leg${i}`)) continue; view.put(`${k}:up`, this.leg(i, false, m1), C); view.put(`${k}:${this.plan.legs[i]!.part ?? 'lo'}`, this.leg(i, true, m1), C); }
    // Its own bit of dark.
    const g = lair.dist(this.pos.x, this.pos.y, this.pos.z), far = this.plan.ride * this.size + 2.2; if (g < far && g > -0.2) { lair.normal(this.pos.x, this.pos.y, this.pos.z, n0); a.copy(this.pos).addScaledVector(n0, 0.03 - g); const r = this.plan.shade * this.size, q = saturate(1.15 - g / far); b.copy(this.fwd).addScaledVector(n0, -this.fwd.dot(n0)); if (b.lengthSq() < 1e-5) b.set(1, 0, 0); b.normalize(); c.copy(n0).cross(b).normalize(); view.under(m1.makeBasis(c.multiplyScalar(r * 0.8), n0.multiplyScalar(q), b.multiplyScalar(r * 1.15)).setPosition(a)); }
  }
  /** Ball number `i`, in the lair's axes; how big is `balls[i].r * size`. */
  ball(i: number, out: V3) { return out.set(...this.plan.balls[i]!.at).applyMatrix4(this.m); }
  local(p: V3, out: V3) { return out.copy(p).applyMatrix4(this.inv.copy(this.m).invert()); }
}
