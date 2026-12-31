import * as THREE from 'three';
import { TAU, clamp, damp, hex, lerp, smoothstep, type Rgb } from '../../../core/math';
import { reach } from './cat';
import { Kit } from './kit3';
import type { LampEye, Look } from './look';
import { Bones, join, skin, type Lump, type Skin } from './sdf';

/** Whose kitchen it is. A hundred and fifteen metres of her, to you. Centimetres, stood on y 0, facing -z. She is left-handed. */
type V3 = THREE.Vector3; type P3 = readonly [number, number, number]; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1);
const B = { hips: 0, torso: 1, head: 2, right: 3, left: 6, skirt: 9, footR: 10, footL: 11 } as const;
const J: P3[] = [[0, 84, 0], [0, 98, 0.5], [0, 133, -1], [15, 128, 0], [18, 104, 1], [19.5, 81, -2], [-15, 128, 0], [-18, 104, 1], [-19.5, 81, -2], [0, 50, 0], [8, 5, 0], [-8, 5, 0]];
const WOOL: Rgb = hex('#4f7a78'), SKIRT: Rgb = hex('#5a4650'), SKIN: Rgb = hex('#d7a284'), HAIR: Rgb = hex('#c9c6c0'), LIP: Rgb = hex('#bd7a68'), SHOE: Rgb = hex('#8a3b3b');
function lumps() {
  const body: Lump[] = [], a = (bone: number, p: P3, q: P3, ra: number, rb: number, col: Rgb, kind: number, o: Partial<Lump> = {}) => body.push({ bone, a: p, b: q, ra, rb, col, kind, ...o });
  a(B.hips, [0, 88, 0], [0, 78, 0], 17.5, 19, SKIRT, 3, { sq: [1, 1, 0.8] }); a(B.skirt, [0, 74, 0], [0, 30, 0], 19, 23, SKIRT, 3, { sq: [1, 1, 0.78], k: 5 });
  a(B.torso, [0, 92, 0], [0, 121, -0.5], 17.6, 15.4, WOOL, 1, { sq: [1, 1, 0.72] }); a(B.torso, [-10.5, 127, 0], [10.5, 127, 0], 7, 7, WOOL, 1); a(B.torso, [0, 113, -6.5], [0, 116, -6], 10, 9, WOOL, 1, { sq: [1.25, 0.8, 0.7] }); a(B.torso, [0, 131, -5.4], [0, 126, -8.4], 4.6, 3, WOOL, 1, { k: 1.2 }); a(B.torso, [0, 128, 0], [0, 141, -1.2], 6.2, 4.8, SKIN, 0, { k: 2.4 });
  for (const s of [1, -1]) { const A = s > 0 ? B.right : B.left; a(A, [15 * s, 127, 0], [18 * s, 104, 1], 6.6, 5.4, WOOL, 1); a(A + 1, [18 * s, 104, 1], [19.3 * s, 84.5, -1.7], 5.3, 4.2, WOOL, 1); a(A + 1, [19.3 * s, 86.5, -1.5], [19.4 * s, 84, -1.8], 4.7, 4.6, WOOL, 1, { k: 0.8 }); a(s > 0 ? B.footR : B.footL, [8 * s, 4.4, 3], [8 * s, 3.4, -10], 4.4, 4.2, SHOE, 1); a(s > 0 ? B.footR : B.footL, [8 * s, 8, 2], [8 * s, 28, 1], 4.2, 5, hex('#b99a86'), 3); }
  const head: Lump[] = [], h = (p: P3, q: P3, ra: number, rb: number, col: Rgb, kind: number, o: Partial<Lump> = {}) => head.push({ bone: B.head, a: p, b: q, ra, rb, col, kind, k: 1.4, ...o });
  h([0, 149.5, 0.6], [0, 148, -1], 8.6, 8.2, SKIN, 0, { sq: [0.88, 1.06, 1] }); h([0, 141.6, -4.6], [0, 140.4, -5.6], 4.7, 3.4, SKIN, 0, { sq: [1.2, 0.9, 1], k: 3 }); for (const s of [1, -1]) { h([s * 3.7, 144.6, -5.9], [s * 3.4, 143.4, -5.9], 2.9, 2.4, SKIN, 0, { k: 2.2 }); h([s * 1.6, 151.6, -8.2], [s * 4.8, 151.2, -7], 1.05, 0.8, SKIN, 0, { k: 1.4 }); h([s * 2, 148.95, -7.95], [s * 4.3, 148.7, -7.4], 0.98, 0.9, SKIN, 0, { k: 0.5 }); h([s * 2, 146.7, -7.7], [s * 4.1, 146.7, -7.2], 0.6, 0.55, SKIN, 0, { k: 0.6 }); h([s * 8, 148.4, 0.6], [s * 8.1, 145.6, 0], 1.7, 1, SKIN, 0, { sq: [0.5, 1, 1], k: 0.7 }); h([s * 1.9, 152.3, -8.7], [s * 4.9, 152.2, -7.5], 0.5, 0.3, HAIR, 2, { k: 0.5 }); }
  h([0, 149.6, -8.6], [0, 146.2, -10.7], 1, 1.45, SKIN, 0, { k: 1.4 }); for (const s of [1, -1]) h([s * 1.1, 145.7, -9.6], [s * 1.2, 145.7, -9.4], 0.85, 0.8, SKIN, 0, { k: 0.8 }); h([-1.9, 142.6, -8.8], [1.9, 142.6, -8.8], 0.42, 0.42, LIP, 0, { k: 0.7 }); h([-1.6, 141.7, -8.7], [1.5, 141.9, -8.7], 0.5, 0.5, LIP, 0, { k: 0.7 });
  h([0, 152, 2.6], [0, 152.6, 0.6], 9.3, 8.7, HAIR, 2, { sq: [0.93, 0.98, 1], k: 0.8 }); h([0, 147, 5], [0, 145, 5.5], 6.4, 5, HAIR, 2); h([0, 155.4, 9.6], [0, 156.2, 10.2], 4.6, 4.2, HAIR, 2, { k: 0.7 }); for (const s of [1, -1]) h([s * 4, 155.6, -5.4], [s * 7.4, 151.5, -2.4], 2.2, 1.8, HAIR, 2, { k: 1 });
  const hand = (A: number, s: number, pinch: boolean) => { const l: Lump[] = [], b = (p: P3, q: P3, ra: number, rb: number, col = SKIN) => l.push({ bone: A + 2, a: p, b: q, ra, rb, col, kind: 0, k: 0.7 }), x = 19.5 * s; l.push({ bone: A + 1, a: [19.4 * s, 88, -1.5], b: [19.5 * s, 82, -2], ra: 2.7, rb: 2.3, col: SKIN, kind: 0 }); b([x, 80, -2.4], [x, 75.5, -3], 2.5, 2.9); l[1]!.sq = [0.62, 1, 1.25];
    for (let f = 0; f < 4; f++) { const z = -5.6 + f * 1.8, len = [3.4, 3.8, 3.5, 2.8][f]!, near = pinch && f < 2, x1 = x - s * (near ? 1.7 : pinch ? 1.6 : 0.5), y1 = 74 - len, x2 = x - s * (near ? 3.5 : pinch ? 3.4 : 1.4), y2 = y1 - (near ? 2.7 : pinch ? 0.2 : 2.7); b([x, 74.4, z], [x1, y1, z - 0.3], 1.05, 0.9); b([x1, y1, z - 0.3], [x2, y2, z - 0.4 + (near ? 0.6 : 0)], 0.88, 0.7); } b([x - s * 0.6, 79, -5], [x - s * 2, 75.4, -7.2], 1.35, 1.05); b([x - s * 2, 75.4, -7.2], pinch ? [x - s * 3.9, 71.2, -6] : [x - s * 2.4, 72.4, -7.6], 1, 0.78); l.push({ bone: A + 2, a: [x + s * 0.3, 76.4, -0.6], b: [x + s * 0.3, 76.4, -0.6], ra: 0.01, rb: 0.01, col: SKIN }); return l; };
  return { body, head, right: hand(B.right, 1, false), left: hand(B.left, -1, true) };
}
/** Where the pinch of finger and thumb is from the left wrist, as she was made. */
const PINCH = V(3.7, -10.6, -4);
const LOOKS = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec3 T = vT, an = abs(cross(dFdx(T), dFdy(T))); vec2 q = an.y > max(an.x, an.z) ? T.xz : an.x > an.z ? T.zy : T.xy; vec3 d0 = texture2D(uDetail, q / 17.0).rgb, d1 = texture2D(uDetail, q / 3.1).rgb, base = diffuseColor.rgb; float kd = vK.x; if (kd > 1.5 && T.y < 130.0) kd = 3.0;
  if (kd < 0.3) { vec3 w = texture2D(uDetail, vec2(q.x / 9.0, q.y / 2.2)).rgb; base *= 0.86 + 0.24 * d0.r; base = mix(base, base * vec3(1.0, 0.66, 0.58), smoothstep(0.45, 0.8, d0.g) * 0.5); base *= 1.0 - 0.22 * smoothstep(0.5, 0.34, w.r); gR = 0.55; gH = w.r * 0.09 + d1.r * 0.02; gThin = base * vec3(0.5, 0.14, 0.08); }
  else if (kd < 1.5) { vec2 s = q * vec2(1.5, 1.7); float v = abs(fract(s.x) - 0.5) * 2.0, k = 0.5 + 0.5 * sin((s.y + v * 0.6) * 6.2832); base *= 0.62 + 0.45 * k * (1.0 - 0.5 * smoothstep(0.75, 1.0, v)) + 0.2 * d0.r; gR = 0.97; gH = k * 0.1 - smoothstep(0.7, 1.0, v) * 0.1; }
  else if (kd < 2.5) { float h = texture2D(uDetail, vec2(q.x / 1.3, q.y / 11.0)).r; base *= 0.5 + 0.85 * h; gR = 0.5; gH = h * 0.1; gThin = base * 0.35; }
  else { base *= 0.75 + 0.35 * d0.r + 0.12 * sin(q.x * 9.0) * sin(q.y * 9.0); gR = 0.95; gH = d0.r * 0.6 * smoothstep(80.0, 40.0, T.y); }
  float o = (T.y - 118.5) * 0.36 - abs(T.x); if (T.z < -3.0 && T.y > 100.0 && T.y < 134.6 - 0.05 * T.x * T.x) { float bl = smoothstep(-0.12, 0.12, o), rib = smoothstep(-1.9, -1.7, o) * (1.0 - bl); base = mix(base * (1.0 - 0.3 * rib * step(0.5, fract(T.y * 1.4))), vec3(0.8, 0.72, 0.58) * (0.9 + 0.2 * d0.r) * (0.75 + 0.25 * smoothstep(0.0, 1.2, o)), bl); gH *= 1.0 - bl; gR = mix(gR, 0.85, bl); }
  diffuseColor.rgb = base; }`;

export class Ida {
  readonly group = new THREE.Group(); readonly pos = V(); yaw = 0; /** 0 standing to 1 in her chair. */ sit = 0; lean = 0; speed = 0; readonly gaze = V(0, 120, -60); private phase = 0; private t = 0;
  /** Where each hand is wanted, and how much. The left one holds things between finger and thumb. */ readonly left = { at: V(), k: 0 }; readonly right = { at: V(), k: 0 }; onStep: () => void = () => {}; private look = V(0, 0, -1);
  private bones = new Bones(J.map((p) => V(...p))); private rest = this.bones.rest; private bin: { dispose(): void }[] = []; private shadow: THREE.Mesh; private at = J.map((p) => V(...p)); private q = J.map(() => new THREE.Quaternion());
  static *make(): Generator<void, THREE.BufferGeometry> { const L = lumps(), out: Skin[] = []; out.push(yield* skin(L.body, [-30, -0.5, -24], [30, 147, 24], 1.7, 3.4, 3)); out.push(yield* skin(L.head, [-10.5, 134, -13], [10.5, 163, 16], 0.46, 1.4, 1)); for (const h of [L.right, L.left]) { const s = h[0]!.a[0] > 0 ? 1 : -1; out.push(yield* skin(h, [s > 0 ? 13 : -24, 64, -10.5], [s > 0 ? 24 : -13, 87, 4], 0.34, 0.7, 0.7)); } return join(out); }
  constructor(look: Look, private eye: LampEye, g: THREE.BufferGeometry, root: THREE.Object3D) {
    const n = g.getAttribute('position').count, kd = g.getAttribute('aKind') as THREE.BufferAttribute, k = new Float32Array(n * 2); for (let i = 0; i < n; i++) k[i * 2] = kd.getX(i); g.setAttribute('aT', g.getAttribute('position')); g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); this.bin.push(g);
    const hide = (q: THREE.BufferGeometry, m: THREE.Material) => { const s = new THREE.SkinnedMesh(q, m); s.bindMode = THREE.DetachedBindMode; s.bind(this.bones, new THREE.Matrix4()); s.frustumCulled = false; s.receiveShadow = true; look.hang(s, root); this.group.add(s); }; hide(g, look.make('ida', LOOKS)); this.shadow = eye.add(g, true, this.bones);
    const f = new Kit(); f.mat('metal', hex('#b98a3a'), 0.2); for (const s of [-1, 1]) { f.tube(Array.from({ length: 21 }, (_, i) => [s * 3.25 + Math.cos((i / 20) * TAU) * 2.7, 148 + Math.sin((i / 20) * TAU) * 2.3, -9.9 + 0.25 * Math.abs(Math.cos((i / 20) * TAU))] as const), 0.17, 6, false); f.tube([[s * 5.9, 148.4, -9.6], [s * 8.3, 149, -3], [s * 8.4, 148, 1.6]], 0.15, 6, true, 5); } f.tube([[-0.7, 148.4, -9.9], [0, 148.9, -10.4], [0.7, 148.4, -9.9]], 0.16, 6, true, 4);
    for (const s of [-1, 1]) { f.mat('glaze', hex('#e6dccf'), 0.9); f.ball(s * 3.02, 147.95, -7.72, 1.3, 20); f.mat('glaze', hex('#5a7f8c'), 0.9); f.ball(s * 2.95, 147.8, -8.5, 0.62, 16); f.mat('glaze', hex('#120d0a'), 0.9); f.ball(s * 2.94, 147.78, -8.86, 0.33, 12); }
    f.mat('paint', hex('#d8cdb0'), 0.1); for (let i = 0; i < 4; i++) f.ball(0.2, 121 - i * 9, -12.3 - (i === 0 ? 1.3 : i === 1 ? 0.6 : 0), 0.8, 10, 1); const q = f.b.hard!.build(), m = q.getAttribute('position').count, py = q.getAttribute('position') as THREE.BufferAttribute; q.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(m * 4).map((_, i) => (i % 4 ? 0 : py.getY(i >> 2) > 134 ? B.head : B.torso)), 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(m * 4).map((_, i) => (i % 4 ? 0 : 1)), 4)); this.bin.push(q); hide(q, look.mats.hard);
    this.show(false);
  }
  show(on: boolean) { this.group.visible = on; this.shadow.visible = on; }
  update(dt: number) {
    if (!this.group.visible) return; this.t += dt; const t = this.t, P = this.at, Q = this.q, R = this.rest, was = this.phase, go = clamp(Math.abs(this.speed) / 30, 0, 1); this.phase = (this.phase + (this.speed * dt) / 92) % 1; if (go > 0.1 && Math.floor(was * 2) !== Math.floor(this.phase * 2)) this.onStep();
    const root = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw), out = (p: V3) => p.applyQuaternion(root).add(this.pos), down = this.sit * 31, br = Math.sin(t * 1.25) * 0.12, sway = go * Math.sin(this.phase * TAU) * 1.6;
    P[0]!.set(sway, 84 - down + go * Math.abs(Math.sin(this.phase * TAU)) * 1.4, this.sit * 2); Q[0]!.setFromEuler(new THREE.Euler(0, go * 0.05 * Math.sin(this.phase * TAU), -go * 0.03 * Math.sin(this.phase * TAU)));
    P[1]!.subVectors(R[1]!, R[0]!).applyQuaternion(Q[0]!).add(P[0]!); Q[1]!.setFromEuler(new THREE.Euler(-0.06 - this.lean * 0.62 + br * 0.03, 0.12 * this.lean * (this.left.k - this.right.k), 0)); P[2]!.subVectors(R[2]!, R[1]!).applyQuaternion(Q[1]!).add(P[1]!); P[2]!.y += br;
    const g = out(V().copy(P[2]!)).negate().add(this.gaze).applyQuaternion(root.clone().invert()).normalize(); this.look.lerp(g, damp(2.4, dt)).normalize(); const l = this.look; Q[2]!.setFromEuler(new THREE.Euler(clamp(Math.asin(clamp(l.y, -1, 1)), -1, 0.6) * 0.85, clamp(Math.atan2(-l.x, -l.z), -1.1, 1.1), 0.03 * Math.sin(t * 0.7), 'YXZ'));
    for (const [A, s, h] of [[B.right, 1, this.right], [B.left, -1, this.left]] as const) {
      P[A]!.subVectors(R[A]!, R[1]!).applyQuaternion(Q[1]!).add(P[1]!); const hang = V(s * 20, P[A]!.y - 45 + this.sit * 19, P[A]!.z - 3 - this.sit * 21 + go * s * Math.sin(this.phase * TAU) * 11), want = V().copy(h.at).sub(this.pos).applyQuaternion(root.clone().invert()); if (A === B.left) want.sub(V().copy(PINCH).applyAxisAngle(X, 0.75)); else want.y += 9.5; const w = P[A + 2]!.lerpVectors(hang, want, smoothstep(0, 1, h.k)); if (h.k > 0 && h.k < 1) w.y += Math.sin(h.k * Math.PI) * 5;
      reach(P[A]!, w, R[A]!.distanceTo(R[A + 1]!), R[A + 1]!.distanceTo(R[A + 2]!), V(s * 0.9, -0.5, 0.7), P[A + 1]!); const aim = (i: number, a: V3, b: V3, r0: V3, r1: V3) => Q[i]!.setFromUnitVectors(V().subVectors(r1, r0).normalize(), V().subVectors(b, a).normalize()); aim(A, P[A]!, P[A + 1]!, R[A]!, R[A + 1]!); aim(A + 1, P[A + 1]!, w, R[A + 1]!, R[A + 2]!);
      Q[A + 2]!.copy(Q[A + 1]!).slerp(new THREE.Quaternion().setFromAxisAngle(X, 0.75), smoothstep(0, 1, h.k)); if (A === B.right && h.k > 0) Q[A + 2]!.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(1.25, -0.5 * h.k, -1.35)), smoothstep(0, 1, h.k));
    }
    P[9]!.set(sway * 0.4, 50 - down * 0.9, -this.sit * 8); Q[9]!.setFromAxisAngle(X, go * 0.09 * Math.sin(this.phase * TAU) - this.sit * 0.35); for (const [i, s] of [[10, 1], [11, -1]] as const) { const p = Math.sin(this.phase * TAU) * s; P[i]!.set(8 * s, 5 + go * Math.max(0, Math.cos(this.phase * TAU) * s) * 5, -p * 21 * go - this.sit * 14); Q[i]!.setFromAxisAngle(X, 0); }
    for (let i = 0; i < P.length; i++) { out(P[i]!); Q[i]!.premultiply(root); this.bones.set(i, P[i]!, Q[i]!); } this.bones.sent(); void lerp;
  }
  get head() { return this.at[2]!; }
  /** Between the finger and thumb of the left hand, near enough. */ get pinch() { return V().copy(PINCH).applyQuaternion(this.q[8]!).add(this.at[8]!); }
  dispose() { this.group.removeFromParent(); this.eye.drop(this.shadow); for (const b of this.bin) b.dispose(); this.bones.dispose(); }
}
