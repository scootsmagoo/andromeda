import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import type { Look, LampEye } from './look';
import { Bones, join, skin, type Lump, type Skin } from './sdf';

/** Marmalade. Eighteen metres at the shoulder, to anybody your size. All of it in centimetres, facing -z, stood on y 0. */
type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1);
const B = { pelvis: 0, waist: 1, chest: 2, neck: 3, head: 4, earL: 5, earR: 6, tail: 7, front: 14, hind: 20 } as const;
const J: P3[] = [[0, 21, 13.5], [0, 21.8, 4], [0, 21.8, -6], [0, 25, -13], [0, 29.5, -18.2], [2.9, 33.6, -20], [-2.9, 33.6, -20], ...Array.from({ length: 7 }, (_, i): P3 => [0, 22.4, 17.6 + i * 4.7])];
const FRONT = [[4, 21.5, -11], [4.4, 13.6, -7.8], [4.4, 4.2, -10.2], [4.4, 1.4, -12.6]] as const, HIND = [[4, 21, 13.5], [4.9, 13, 8.4], [4.7, 7.6, 17.6], [4.7, 1.5, 14.2]] as const;
for (const s of [1, -1]) for (const p of FRONT.slice(0, 3)) J.push([p[0] * s, p[1], p[2]]); for (const s of [1, -1]) for (const p of HIND.slice(0, 3)) J.push([p[0] * s, p[1], p[2]]);
const GINGER: Rgb = [0.74, 0.34, 0.1], CREAM: Rgb = [0.95, 0.88, 0.74], PINK: Rgb = [0.6, 0.24, 0.2];
function lumps(): { body: Lump[]; head: Lump[] } {
  const L: Lump[] = [], a = (bone: number, p: P3, q: P3, ra: number, rb: number, o: Partial<Lump> = {}) => L.push({ bone, a: p, b: q, ra, rb, col: GINGER, kind: 1, ...o });
  a(B.chest, [0, 20.6, -10], [0, 20.8, -4], 6.1, 6.5, { sq: [0.84, 1.08, 1] }); a(B.waist, [0, 20.6, -2], [0, 20.9, 6], 6.2, 5.9, { sq: [0.88, 1.02, 1] }); a(B.pelvis, [0, 21.4, 8.5], [0, 20.8, 14.6], 6, 4.9, { sq: [0.92, 1, 1] }); a(B.chest, [0, 18.6, -13.4], [0, 21, -12.4], 3.8, 4.2, { col: CREAM, kind: 0 }); a(B.waist, [0, 16.4, -2], [0, 16.6, 5], 2.4, 2.2, { col: CREAM, kind: 0 });
  a(B.neck, [0, 24, -12.6], [0, 28.6, -17.4], 4.7, 4.1); a(B.neck, [0, 22.6, -14.6], [0, 26.6, -19], 2.9, 2.6, { col: CREAM, kind: 0 });
  for (let i = 0; i < 7; i++) a(B.tail + i, [0, 22.4, 17.2 + i * 4.7], [0, 22.4, 21.9 + i * 4.7], 1.75 - i * 0.07, 1.68 - i * 0.07, i === 6 ? { col: CREAM, kind: 0 } : { k: 1.2 }); a(B.pelvis, [0, 22.2, 14], [0, 22.4, 18], 3, 1.9);
  for (const [n, s] of [[0, 1], [1, -1]] as const) {
    const f = FRONT.map((p): P3 => [p[0] * s, p[1], p[2]]), h = HIND.map((p): P3 => [p[0] * s, p[1], p[2]]), F = B.front + n * 3, H = B.hind + n * 3;
    a(F, [f[0]![0] * 0.9, 20.8, -10.4], f[1]!, 3.5, 2.15); a(F + 1, f[1]!, f[2]!, 2.1, 1.45); a(F + 2, f[2]!, f[3]!, 1.5, 1.75, { col: CREAM, kind: 0 }); a(F + 2, [f[3]![0] - 0.8, 1.25, -13.4], [f[3]![0] + 0.8, 1.25, -13.4], 1.25, 1.25, { col: CREAM, kind: 0, k: 0.8 });
    a(H, h[0]!, h[1]!, 5, 3.1, { sq: [0.72, 1, 1] }); a(H + 1, h[1]!, h[2]!, 2.8, 1.4); a(H + 2, h[2]!, h[3]!, 1.35, 1.35); a(H + 2, h[3]!, [h[3]![0], 1.3, 11.8], 1.45, 1.65, { col: CREAM, kind: 0 });
  }
  const H: Lump[] = [], b = (p: P3, q: P3, ra: number, rb: number, o: Partial<Lump> = {}) => H.push({ bone: B.head, a: p, b: q, ra, rb, col: GINGER, kind: 1, k: 1.4, ...o });
  b([0, 31.4, -20.4], [0, 31.4, -20.8], 4.85, 4.85, { sq: [1.05, 0.94, 0.98] }); b([0, 28, -16.6], [0, 30, -19], 4.1, 4.2, { bone: B.neck }); b([0, 33, -22.6], [0, 32, -24.6], 2.3, 1.5);
  for (const s of [1, -1]) {
    b([s * 2.7, 29.5, -21.6], [s * 2.2, 29.2, -23], 2.6, 2.1); b([s * 0.95, 29.35, -25], [s * 0.8, 29.4, -25.7], 1.45, 1.2, { col: CREAM, kind: 0, k: 0.7 }); b([s * 2.02, 31.7, -25.3], [s * 2.02, 31.7, -25.3], 1.28, 1.28, { dig: true, k: 0.5 }); b([s * 1.2, 33.4, -24.4], [s * 3.1, 33.2, -23.2], 0.75, 0.7, { k: 0.8 });
    b([s * 2.75, 34.2, -20], [s * 3.75, 39.2, -19.8], 1.95, 0.35, { bone: s > 0 ? B.earL : B.earR, sq: [1, 1, 0.42], k: 0.9 }); b([s * 2.95, 34.9, -20.9], [s * 3.6, 37.9, -20.55], 1.15, 0.25, { dig: true, k: 0.4 });
  }
  b([0, 27.9, -23.6], [0, 28, -24.6], 1.4, 1.1, { col: CREAM, kind: 0 }); b([0, 31, -25], [0, 30.6, -26], 0.85, 0.7); b([0, 30.45, -26.75], [0, 30.1, -26.7], 0.52, 0.34, { col: PINK, kind: 2, sq: [1.35, 1, 1], k: 0.35 });
  return { body: L, head: H };
}
export function* catSkin(low: boolean): Generator<void, THREE.BufferGeometry> { const L = lumps(), a: Skin = yield* skin([...L.body, ...L.head.slice(0, 2).map((h) => ({ ...h, ra: h.ra - 0.3, rb: h.rb - 0.3 }))], [-9, -0.5, -26.5], [9, 37, 53], low ? 0.62 : 0.5, 2.2, 1.5), b: Skin = yield* skin(L.head, [-6.5, 23, -28], [6.5, 40.4, -11.4], low ? 0.32 : 0.25, 1.2, 0.8); return join([a, b]); }

/** How it holds itself. Everything here can be mixed with anything else here. */
export interface Hold { py: number; pz: number; p0: number; s1: number; s2: number; n: number; bend: number; roll: number; /** Front and back feet, from where they stand at rest. */ fx: number; fy: number; fz: number; hx: number; hy: number; hz: number; /** Feet tucked up against the body. */ tuck: number; tail: number; droop: number; curl: number; /** How far the head goes its own way, 0 to 1. */ free: number; head: number }
const STAND: Hold = { py: 21, pz: 13.5, p0: 0, s1: 0, s2: 0, n: 0, bend: 0, roll: 0, fx: 0, fy: 0, fz: 0, hx: 0, hy: 0, hz: 0, tuck: 0, tail: -0.6, droop: -0.07, curl: 0, free: 1, head: 0 };
export const HOLDS = {
  stand: STAND,
  walk: { ...STAND, py: 20.4, tail: 0.85, droop: 0.05, n: -0.12 },
  stalk: { ...STAND, py: 14.6, p0: -0.07, s1: 0.05, s2: -0.03, n: -0.5, tail: -0.35, droop: -0.05 },
  crouch: { ...STAND, py: 13.4, p0: -0.2, s1: 0.04, s2: 0.02, n: -0.5, fz: -3, hz: -2, tail: -0.5, droop: -0.07 },
  sit: { ...STAND, py: 7.2, pz: 9.4, p0: 0.82, s1: -0.1, s2: -0.12, n: -0.3, hx: 1.3, hz: -8.4, fz: 1.2, fx: -1.1, tail: -0.62, droop: 0.1, curl: 0.4 },
  loaf: { ...STAND, py: 5.2, pz: 12, p0: 0, s1: 0.02, s2: 0.02, n: -0.02, tuck: 1, tail: -0.5, droop: 0.08, curl: 0.4 },
  sleep: { ...STAND, py: 5.6, pz: 12, p0: 0, s1: -0.02, s2: 0, n: -0.55, bend: 0.72, roll: 0.16, tuck: 1, tail: -0.5, droop: 0.08, curl: -0.46, free: 0, head: -0.35 },
  air: { ...STAND, py: 21, p0: 0.12, s1: -0.08, s2: 0, n: -0.1, fy: 10, fz: -9, hy: 5, hz: 11, tail: 0.2, droop: -0.04 },
  land: { ...STAND, py: 18, p0: -0.3, s1: 0, s2: 0.05, n: -0.1, fz: -5, tail: 0.7, droop: 0 },
  eat: { ...STAND, py: 19.6, p0: -0.36, s1: 0, s2: -0.1, n: -1.05, fz: -1, tail: -0.3, droop: -0.1, free: 0, head: 0.1 },
  roll: { ...STAND, py: 7.2, pz: 12, p0: 0, s1: -0.05, s2: -0.08, bend: 0.12, roll: 2.3, n: -0.5, tuck: 0.7, tail: -0.4, droop: -0.04, curl: 0.3, free: 0.3, fy: 4, hy: 4 },
} satisfies Record<string, Hold>;
export type HoldName = keyof typeof HOLDS;

const REST = J.map((p) => V(...p)), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Bends a limb of two bones from `a` to reach `c`, its middle joint pushed towards `pole`. */
export function reach(a: V3, c: V3, l1: number, l2: number, pole: V3, out: V3): V3 { const d = a1.copy(c).sub(a); let l = d.length(); if (l < 1e-4) { d.set(0, -1, 0); l = 1e-4; } else d.divideScalar(l); const m = Math.min(l, (l1 + l2) * 0.998), x = clamp((l1 * l1 - l2 * l2 + m * m) / (2 * m), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); const p = a2.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(1, 0, 0); p.normalize(); if (l > m) c.copy(a).addScaledVector(d, m); return out.copy(a).addScaledVector(d, x).addScaledVector(p, h); }

/** Bones, breath and feet. No opinions: those are in cat-mind.ts. */
export class CatBody {
  /** Where it stands and which way it faces, kitchen centimetres. */ readonly pos = V(); yaw = 0; pitch = 0;
  readonly hold: Hold = { ...HOLDS.sleep }; to: HoldName = 'sleep'; /** How fast it changes from one way of standing to another. */ ease = 2.2;
  /** What it looks at, or null for nothing in particular. */ look: V3 | null = null; private gaze = V(0, 0, -1); /** Which way the eyes go, in the head's own axes. */ readonly eye = V(0, 0, -1);
  /** Centimetres a second over the ground, and where in a stride it is. */ speed = 0; private phase = 0; turning = 0; /** A paw has come down. */ onStep: (n: number) => void = () => {};
  /** 0 shut to 1 wide open; 0 slits to 1 all pupil. */ lids = 0; pupil = 0.4; private blink = 3; private blinkT = 0;
  /** Right paw out to pat something, 0 to 1, and where. */ pat = 0; readonly patAt = V(); wiggle = 0; purr = 0; lash = 0; /** Ears back, and pricked. */ ears = 0; private flick = [0, 0]; t = 0;
  readonly bones = new Bones(REST); readonly at: V3[] = REST.map((p) => p.clone()); readonly turn: THREE.Quaternion[] = REST.map(() => new THREE.Quaternion());
  private root = new THREE.Quaternion(); private feet = Array.from({ length: 4 }, () => V());
  /** Out of its own axes and into the kitchen's. */ private out(p: V3) { return p.applyQuaternion(this.root).add(this.pos); }
  update(dt: number) {
    this.t += dt; const t = this.t, H = this.hold, goal = HOLDS[this.to], k = damp(this.ease, dt); for (const f in H) H[f as keyof Hold] += (goal[f as keyof Hold] - H[f as keyof Hold]) * k;
    this.root.setFromAxisAngle(Y, this.yaw); if (this.pitch) this.root.multiply(q0.setFromAxisAngle(X, this.pitch));
    const was = this.phase, go = clamp(Math.abs(this.speed) / 6 + Math.abs(this.turning) * 1.2, 0, 1), stride = 25; this.phase = (this.phase + ((this.speed || Math.abs(this.turning) * 9) * dt) / stride) % 1; if (go > 0.2) for (let n = 0; n < 4; n++) { const a = (was + n * 0.25) % 1, b = (this.phase + n * 0.25) % 1; if (b < a) this.onStep(n); }
    const breath = Math.sin(t * (this.to === 'sleep' ? 0.95 : 1.5)) * (this.to === 'sleep' ? 0.4 : 0.18), hum = this.purr * Math.sin(t * 74) * 0.05, bob = go * 0.5 * Math.sin(this.phase * TAU * 2), sway = go * 0.7 * Math.sin(this.phase * TAU) + this.wiggle * Math.sin(t * 11) * 1.1;
    // The spine, from the back end forward.
    const P = this.at, Q = this.turn, step = (i: number, from: number, pitch: number, yaw: number, roll = 0) => { P[i]!.copy(REST[i]!).sub(REST[from]!).applyQuaternion(Q[from]!).add(P[from]!); Q[i]!.copy(Q[from]!).multiply(q0.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))); };
    P[0]!.set(sway, H.py + bob + hum, H.pz + this.wiggle * 0.6); Q[0]!.setFromEuler(new THREE.Euler(H.p0 + go * 0.015 * Math.sin(this.phase * TAU * 2 + 1), go * 0.05 * Math.sin(this.phase * TAU), H.roll + go * 0.04 * Math.sin(this.phase * TAU), 'YXZ'));
    const twist = clamp(this.turning, -1, 1) * 0.16; step(1, 0, H.s1 + breath * 0.02, H.bend + twist - go * 0.05 * Math.sin(this.phase * TAU)); step(2, 1, H.s2 + breath * 0.012, H.bend + twist - go * 0.05 * Math.sin(this.phase * TAU)); P[2]!.y += breath * 0.3 + hum;
    step(3, 2, H.n * 0.6, H.bend * 0.9 + twist); step(4, 3, H.n * 0.4, H.bend * 0.6);
    // The head goes where it likes, as far as a neck lets it.
    const rest = a0.set(0, H.head * 0.6, -1).normalize().applyQuaternion(q0.setFromAxisAngle(Y, H.bend * 2.6)), want = V(); if (this.look) { this.out(want.copy(P[4]!)); want.subVectors(this.look, want).applyQuaternion(q1.copy(this.root).invert()); if (want.lengthSq() < 1) want.set(0, 0, -1); want.normalize(); const yw = clamp(Math.atan2(-want.x, -want.z), -1.35, 1.35), pt = clamp(Math.asin(clamp(want.y, -1, 1)), -1.1, 0.95); want.set(-Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)); } else want.set(Math.sin(t * 0.21) * 0.3, 0.05 * Math.sin(t * 0.33), -1).normalize();
    want.lerp(rest, 1 - H.free).normalize(); this.gaze.lerp(want, damp(this.look ? 5 : 1.6, dt)).normalize(); const g = this.gaze, look = q1.setFromEuler(new THREE.Euler(Math.asin(clamp(g.y, -1, 1)), Math.atan2(-g.x, -g.z), H.roll * 0.4 + 0.06 * Math.sin(t * 0.5), 'YXZ'));
    Q[4]!.copy(look); Q[3]!.slerp(look, 0.45); P[4]!.copy(REST[4]!).sub(REST[3]!).applyQuaternion(Q[3]!).add(P[3]!); if (P[4]!.y < 4.6) P[4]!.y = 4.6; if (this.to === 'eat') P[4]!.y += Math.max(0, Math.sin(t * 7)) * 0.7;
    // Whatever the head has not managed, the eyes make up.
    if (this.look) { const e = this.out(a0.copy(P[4]!)); e.subVectors(this.look, e).applyQuaternion(q0.copy(this.root).invert()).applyQuaternion(q0.copy(Q[4]!).invert()).normalize(); this.eye.lerp(e, damp(9, dt)); } else this.eye.lerp(a0.set(0.08 * Math.sin(t * 0.7), 0, -1), damp(3, dt)); this.eye.normalize();
    if (Math.random() < dt * 0.35) this.flick[Math.random() < 0.5 ? 0 : 1] = 1; for (const [n, s] of [[0, 1], [1, -1]] as const) { this.flick[n]! *= Math.exp(-dt * 9); step(B.earL + n, 4, -0.5 * this.ears - this.flick[n]! * 0.3, s * (-0.5 * this.ears + this.flick[n]! * 0.8), s * (-0.4 * this.ears) - s * this.flick[n]! * 0.2); }
    // Tail: hung off the pelvis, never quite still.
    for (let i = 0; i < 7; i++) { const w = (0.05 + 0.22 * this.lash) * Math.sin(t * (1.1 + 3.2 * this.lash) - i * 0.62), up = i === 0 ? -H.tail - H.p0 : H.droop + 0.03 * Math.sin(t * 0.8 - i * 0.7); const from = i ? B.tail + i - 1 : 0; step(B.tail + i, from, up, H.curl * (i ? 1 : 0.6) + w * (i ? 1 : 0.5)); if (P[B.tail + i]!.y < 1.6) P[B.tail + i]!.y = 1.6; }
    // Feet. On the ground each stays where it was put, and the rest of the cat goes over it.
    for (let n = 0; n < 4; n++) {
      const fore = n < 2, s = n % 2 ? -1 : 1, R = fore ? FRONT : HIND, base = fore ? B.front + (n % 2) * 3 : B.hind + (n % 2) * 3, f = this.feet[n]!, body = fore ? 2 : 0, L = [REST[base]!, REST[base + 1]!, REST[base + 2]!] as const;
      f.set((R[3]![0] + (fore ? H.fx : H.hx)) * s, 1.45 + (fore ? H.fy : H.hy), R[3]![2] + (fore ? H.fz : H.hz)); let lift = 0;
      if (go > 0.01) { const ph = (this.phase + [0.25, 0.75, 0, 0.5][n]!) % 1, duty = 0.64, on = ph < duty, z = on ? lerp(-0.5, 0.5, ph / duty) : lerp(0.5, -0.5, smoothstep(0, 1, (ph - duty) / (1 - duty))); f.z += z * stride * duty * go * Math.sign(this.speed || 1); lift = on ? 0 : Math.sin(((ph - duty) / (1 - duty)) * Math.PI) * 3.6 * go; f.y += lift; f.x *= 1 - 0.32 * go; }
      if (H.tuck > 0.01) { const q = a3.set(s * (fore ? 2.6 : 5.2), fore ? -4.9 : -4.7, fore ? -5.5 : -7).applyQuaternion(Q[body]!).add(P[body]!); if (H.roll < 1) q.y = Math.max(1.5, q.y); f.lerp(q, H.tuck); }
      const hip = P[base]!.copy(L[0]).sub(REST[body]!).applyQuaternion(Q[body]!).add(P[body]!); if (fore) hip.y += lift * 0.12;
      if (n === 1 && this.pat > 0.01) { const w = a3.copy(this.patAt).sub(this.pos).applyQuaternion(q0.copy(this.root).invert()); w.y += 1.4 + Math.sin(this.pat * Math.PI) * 9; f.lerp(w, smoothstep(0, 0.8, this.pat)); }
      const heel = P[base + 2]!, tuck = H.tuck; heel.copy(f); const sole = q1.setFromAxisAngle(X, 0); if (fore) heel.add(a3.set(0, 2.8 + lift * 0.1, 2.4 - lift * 0.5).multiplyScalar(1 - tuck * 0.4)); else { const lean = clamp((this.hold.py - 8) / 13, 0.12, 1) * (1 - tuck * 0.5); heel.add(a3.set(0, 1 + 5.1 * lean + lift * 0.2, 6.2 - 2.8 * lean + lift * 0.3)); }
      const pole = (fore ? V(s * 0.35, 0.1, 1) : V(s * 0.3, 0.35, -1)).applyQuaternion(Q[body]!), l1 = L[0].distanceTo(L[1]), l2 = L[1].distanceTo(L[2]); reach(hip, heel, l1, l2, pole, P[base + 1]!);
      const aim = (i: number, from: V3, to: V3, r0: V3, r1: V3) => { const d0 = V().subVectors(r1, r0).normalize().applyQuaternion(Q[body]!), d1 = V().subVectors(to, from).normalize(); Q[i]!.setFromUnitVectors(d0, d1).multiply(Q[body]!); }; aim(base, hip, P[base + 1]!, L[0], L[1]); aim(base + 1, P[base + 1]!, heel, L[1], L[2]);
      const d0 = V(0, R[3]![1] - R[2]![1], R[3]![2] - R[2]![2]).normalize(), d1 = V().subVectors(f, heel).normalize(); Q[base + 2]!.copy(sole.setFromUnitVectors(d0, d1)); void d0;
    }
    if ((this.blink -= dt) < 0) { this.blink = 2 + Math.random() * 5; this.blinkT = 1; } this.blinkT = Math.max(0, this.blinkT - dt * 1.6);
    for (let i = 0; i < P.length; i++) { this.out(P[i]!); Q[i]!.premultiply(this.root); this.bones.set(i, P[i]!, Q[i]!); } this.bones.sent();
  }
  /** How far shut, counting a blink: slow, because it trusts you. */ get shut() { return clamp(1 - this.lids + Math.sin(this.blinkT * Math.PI) * 1.1, 0, 1); }
  get head() { return this.at[4]!; }
  /** The round of its back, and how thick, for standing on and bumping into. */
  *lumps(): Generator<readonly [V3, V3, number]> { const P = this.at; yield [P[0]!, P[1]!, 6.4]; yield [P[1]!, P[2]!, 6.5]; yield [P[2]!, P[3]!, 5.6]; yield [P[3]!, P[4]!, 4.8]; yield [a3.copy(P[4]!).add(V(0, 1.9, -2.4).applyQuaternion(this.turn[4]!)), P[4]!, 4.8]; for (let i = B.front; i < P.length; i += 3) yield [P[i + 1]!, P[i + 2]!, 1.9]; for (let i = 0; i < 6; i += 2) yield [P[B.tail + i]!, P[B.tail + i + (i < 5 ? 1 : 0)]!, 1.6]; }
}

const FUR = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec3 T = vT, an = abs(cross(dFdx(T), dFdy(T))); vec2 q = an.y > max(an.x, an.z) ? T.xz : an.x > an.z ? T.zy : T.xy; float h = vH, kd = vK.x; vec4 s = texture2D(uDetail, q / 5.2); vec3 d0 = texture2D(uDetail, q / 23.0).rgb;
  if (h > 0.01 && (kd > 1.5 || s.a > 0.6 - 0.52 * h - 0.1 * d0.r)) discard;
  // Stripes: across the back, round the legs, round the tail, and an M over the eyes.
  float body = sin(T.z * 0.95 + d0.r * 5.0 + abs(T.x) * 0.22 + 2.4 * sin(T.y * 0.16)), leg = sin(T.y * 1.5 + d0.g * 3.0), tail = sin(T.z * 1.45), face = sin(abs(T.x) * 2.6 + (T.y - 33.0) * 0.5 + 0.8), st = T.z > 18.5 ? tail : T.z < -17.5 ? mix(leg, face, smoothstep(30.5, 32.5, T.y)) : mix(leg, body, smoothstep(13.0, 17.0, T.y)), k = smoothstep(0.05, 0.65, st) * clamp(kd, 0.0, 1.0);
  vec3 base = diffuseColor.rgb; base = mix(base, base * vec3(0.5, 0.36, 0.3), k * 0.85) * (0.82 + 0.36 * d0.r); if (kd < 1.5) base *= mix(mix(0.62, 0.36, clamp(kd, 0.0, 1.0)), 1.2, h) * (0.85 + 0.3 * s.r); diffuseColor.rgb = base; gR = kd > 1.5 ? 0.3 : 0.75; gH = 0.0; gThin = base * h * 1.5; }`;
const EYE = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec3 base = diffuseColor.rgb; gR = 0.6; if (vK.x > 0.5) { vec3 d = normalize(vT), g = uGaze, r = normalize(cross(vec3(0.0, 1.0, 0.0), g)); vec2 e = vec2(dot(d, r), dot(d, cross(g, r))); float f = dot(d, g), l = length(e), up = mix(0.62, -0.5, uShut) - 0.3 * abs(d.x), lo = mix(-0.66, -0.42, uShut) + 0.2 * abs(d.x);
    vec3 iris = mix(vec3(0.85, 0.62, 0.08), vec3(0.32, 0.52, 0.1), smoothstep(0.35, 0.85, l)) * (0.75 + 0.5 * texture2D(uDetail, vec2(atan(e.y, e.x) * 0.8, l * 0.3)).r); float w = mix(0.06, 0.62, uPupil); float slit = f > 0.0 ? smoothstep(1.12, 0.92, length(e / vec2(w, 0.72))) : 0.0; iris *= 1.0 - 0.7 * smoothstep(0.78, 0.95, l); base = f > 0.0 ? mix(iris, vec3(0.004), slit) : vec3(0.02);
    float lid = max(smoothstep(up - 0.03, up + 0.03, d.y), smoothstep(lo + 0.03, lo - 0.03, d.y)); float rim = max(smoothstep(0.12, 0.0, abs(d.y - up)), smoothstep(0.1, 0.0, abs(d.y - lo))); gGlow = base * 0.3 * (1.0 - lid); base = mix(base, mix(vec3(0.24, 0.1, 0.03), vec3(0.03, 0.015, 0.01), rim), lid); gR = mix(0.04, 0.8, lid); }
  diffuseColor.rgb = base; }`;
/** What there is to see of it. */
export class Cat {
  readonly body = new CatBody(); readonly group = new THREE.Group(); private bin: { dispose(): void }[] = []; private u = { uGaze: { value: V(0, 0, -1) }, uShut: { value: 1 }, uPupil: { value: 0.4 } }; private shadow: THREE.Mesh | null = null;
  constructor(look: Look, private eye: LampEye | null, g: THREE.BufferGeometry, root: THREE.Object3D, shells: number) {
    const n = g.getAttribute('position').count, kd = g.getAttribute('aKind') as THREE.BufferAttribute, p = g.getAttribute('position') as THREE.BufferAttribute, k = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const y = p.getY(i), z = p.getZ(i), face = z < -22 ? 0.3 : z < -17 ? 0.55 : 1, leg = y < 14 && z < 18 ? 0.5 : 1; k[i * 2] = kd.getX(i); k[i * 2 + 1] = 1.25 * face * leg * (y < 3 ? 0.6 : 1) * (z > 19 ? 0.85 : 1); }
    const f = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) f.setAttribute(a, g.getAttribute(a)); f.setAttribute('aT', p); f.setAttribute('aK', new THREE.BufferAttribute(k, 2)); f.setIndex(g.index); f.instanceCount = shells; f.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: shells }, (_, i) => i / Math.max(1, shells - 1))), 1)); f.boundingSphere = new THREE.Sphere(V(), 1e4); this.bin.push(g, f);
    const fur = look.make('fur', FUR, {}, {}, 'varying float vH;', 'vT = aT; vK = aK; vH = aShell; transformed += normal * aShell * aK.y + vec3(0.0, -0.5, 0.9) * aShell * aShell * aK.y * 0.75;', 'attribute float aShell; varying float vH;'), hide = (geo: THREE.BufferGeometry, m: THREE.Material) => { const s = new THREE.SkinnedMesh(geo, m); s.bindMode = THREE.DetachedBindMode; s.bind(this.body.bones, new THREE.Matrix4()); s.frustumCulled = false; s.receiveShadow = true; look.hang(s, root); this.group.add(s); return s; };
    hide(f, fur); this.shadow = eye?.add(g, true, this.body.bones) ?? null;
    // Eyes and whiskers.
    const E = new THREE.SphereGeometry(1.2, 28, 20), pos: number[] = [], nor: number[] = [], col: number[] = [], aT: number[] = [], aK: number[] = [], ix: number[] = []; for (const s of [1, -1]) { const o = pos.length / 3; for (let i = 0; i < E.getAttribute('position').count; i++) { const x = E.getAttribute('position').getX(i), y = E.getAttribute('position').getY(i), z = E.getAttribute('position').getZ(i); pos.push(x + s * 2.02, y + 31.7, z - 24.95); nor.push(x / 1.2, y / 1.2, z / 1.2); col.push(1, 1, 1); aT.push(x, y, z); aK.push(1, 0); } for (const i of E.index!.array) ix.push(i + o); } E.dispose();
    for (const s of [1, -1]) for (let w = 0; w < 9; w++) { const row = w % 3, b = V(s * (1.5 + row * 0.35), 29.6 - (w % 3) * 0.35 + Math.floor(w / 3) * 0.3, -25.9 + Math.floor(w / 3) * 0.35), d = V(s * (0.9 + 0.1 * row), 0.18 - (w % 3) * 0.2 + 0.1 * Math.floor(w / 3), 0.12 + 0.16 * row).normalize(), len = 6.5 + ((w * 7) % 5) * 0.7; let last = -1; for (let i = 0; i <= 8; i++) { const t = i / 8, c = b.clone().addScaledVector(d, len * t); c.y -= t * t * 1.6; const r = 0.055 * (1 - t * 0.85), o = pos.length / 3; for (let j = 0; j < 4; j++) { const a = j * 1.571, y = Math.cos(a), z = Math.sin(a); pos.push(c.x, c.y + y * r, c.z + z * r); nor.push(0, y, z); col.push(0.9, 0.86, 0.78); aT.push(0, 0, 0); aK.push(0, 0); } if (last >= 0) for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; ix.push(last + j, o + j, last + e, last + e, o + j, o + e); } last = o; } }
    const h = new THREE.BufferGeometry(), F = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w), m = pos.length / 3; h.setAttribute('position', F(pos, 3)); h.setAttribute('normal', F(nor, 3)); h.setAttribute('color', F(col, 3)); h.setAttribute('aT', F(aT, 3)); h.setAttribute('aK', F(aK, 2)); h.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(m * 4).map((_, i) => (i % 4 ? 0 : B.head)), 4)); h.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(m * 4).map((_, i) => (i % 4 ? 0 : 1)), 4)); h.setIndex(ix); h.boundingSphere = new THREE.Sphere(V(), 1e4); this.bin.push(h);
    hide(h, look.make('eye', EYE, { side: THREE.DoubleSide }, this.u, 'uniform vec3 uGaze; uniform float uShut, uPupil;'));
  }
  update(dt: number) { const b = this.body; b.update(dt); this.u.uGaze.value.copy(b.eye); this.u.uShut.value = b.shut; this.u.uPupil.value += (b.pupil - this.u.uPupil.value) * damp(4, dt); }
  dispose() { this.group.removeFromParent(); if (this.shadow) this.eye?.drop(this.shadow); for (const b of this.bin) b.dispose(); this.body.bones.dispose(); }
}
