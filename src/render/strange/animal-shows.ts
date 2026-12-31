import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { Heaven, type RealmBase } from '../../game/strange/kit';
import { midX, midY } from '../../game/strange/animal/plan';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';
import { BEND, Beast, LONG } from './animal-body';

/** What there is to watch from inside it: the sky outside, what it remembers, and what floats in the air. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Outside, through the skin and through the eye: stars, a great striped world and the ring round it, wherever they are just now. */
export class Outdoors {
  readonly heaven: Heaven; readonly planet = V(1.4, -1.1, 6); readonly turn = new THREE.Matrix3(); readonly u: Record<string, THREE.IUniform>;
  constructor(r: RealmBase) {
    this.u = { uPl: { value: this.planet }, uTurn: { value: this.turn }, uSunD: { value: V(-0.62, 0.5, 0.35).normalize() }, uRush: { value: 0 }, uGain: { value: 1 } };
    this.heaven = new Heaven(r, /* glsl */ `
      vec3 e = normalize(uTurn * d), c = vec3(0.004, 0.006, 0.012); float band = exp(-abs(dot(e, vec3(0.3, 0.81, -0.5))) * 4.0), n = vfbm(e * 3.4 + 4.0, 4); c += band * mix(vec3(0.05, 0.07, 0.13), vec3(0.3, 0.17, 0.14), smoothstep(0.35, 0.7, n)) * (0.3 + 1.5 * smoothstep(0.36, 0.72, n)); c += vec3(0.02, 0.06, 0.07) * smoothstep(0.5, 0.8, vfbm(e * 2.1 + 11.0, 3));
      for (int k = 0; k < 3; k++) { vec3 q = e * (48.0 + 47.0 * float(k)), i = floor(q), f = fract(q) - 0.5; float h = hash13(i + float(k) * 19.0); if (h > 0.8) { vec3 o = (vec3(hash13(i + 3.0), hash13(i + 7.0), hash13(i + 11.0)) - 0.5) * 0.6; float b = smoothstep(0.16, 0.0, length(f - o)); c += b * b * mix(vec3(1.0, 0.7, 0.45), vec3(0.6, 0.8, 1.2), hash13(i + 23.0)) * (0.5 + 26.0 * (h - 0.8) * (h - 0.8) * 5.0) * 1.8; } }
      float sd = dot(d, uSunD); c += vec3(9.0, 8.0, 6.4) * smoothstep(0.99945, 0.9997, sd) + vec3(0.7, 0.55, 0.36) * exp((sd - 1.0) * 220.0) + vec3(0.12, 0.09, 0.07) * exp((sd - 1.0) * 14.0);
      // A world to go round, and what is round it. Lengths are in its own radii.
      float b0 = dot(d, uPl), cc = dot(uPl, uPl) - 1.0, h0 = b0 * b0 - cc, far = 1e6; float halo = smoothstep(0.085, 0.0, sqrt(max(dot(uPl, uPl) - b0 * b0, 0.0)) - 1.0) * step(0.0, b0);
      if (h0 > 0.0 && b0 > 0.0) { far = b0 - sqrt(h0); vec3 g = d * far - uPl; vec3 ax = normalize(vec3(0.22, 0.94, -0.26)); float lat = dot(g, ax); float w = vfbm(vec3(lat * 7.0, g.x * 1.6, g.z * 1.6) + 2.0, 4), bd = lat * 17.0 + w * 3.2; vec3 s = mix(vec3(0.82, 0.55, 0.32), vec3(0.95, 0.84, 0.66), 0.5 + 0.5 * sin(bd)); s = mix(s, vec3(0.42, 0.2, 0.16), smoothstep(0.55, 0.95, sin(bd * 0.43 + 1.0))); s *= 0.75 + 0.6 * vfbm(vec3(lat * 34.0, g.x * 5.0, g.z * 5.0), 3); float sun = dot(g, uSunD); c = s * (smoothstep(-0.1, 0.5, sun) * 2.3 + 0.006) * vec3(1.0, 0.93, 0.82) + vec3(1.0, 0.4, 0.15) * exp(-sun * sun * 90.0) * 0.16; float rim = 1.0 - max(dot(g, -d), 0.0); c += vec3(0.9, 0.62, 0.4) * rim * rim * rim * smoothstep(-0.2, 0.4, sun) * 0.7; }
      else c += vec3(1.0, 0.6, 0.32) * halo * halo * 0.7 * smoothstep(-0.7, 0.5, dot(normalize(d * b0 - uPl), uSunD));
      vec3 rn = normalize(vec3(0.22, 0.94, -0.26)); float dn = dot(d, rn), t = dot(uPl, rn) / (abs(dn) < 1e-4 ? 1e-4 : dn); if (t > 0.0 && t < far) { vec3 g = d * t - uPl; float r = length(g); if (r > 1.28 && r < 2.65) { float v = vnoise(vec3(r * 34.0, 0.5, 0.5)), v2 = vnoise(vec3(r * 150.0, 2.5, 0.5)); float o = smoothstep(1.28, 1.4, r) * smoothstep(2.65, 2.5, r) * (0.25 + 0.75 * v) * (0.6 + 0.4 * v2) * (1.0 - smoothstep(0.03, 0.0, abs(r - 2.02))); float sh = dot(g, uSunD), dark = sh < 0.0 && length(g - uSunD * sh) < 1.0 ? 0.03 : 1.0; float grit = 0.7 + 0.6 * smoothstep(0.8, 1.0, vnoise(g * 240.0)) * smoothstep(2.0, 0.4, t); c = mix(c, vec3(1.15, 0.98, 0.78) * dark * (0.7 + 0.9 * v) * grit * (0.7 + 0.8 * smoothstep(0.3, 1.0, sd)), o * 0.92); } }
      return c * uGain;`, this.u, `uniform vec3 uPl, uSunD; uniform mat3 uTurn; uniform float uRush, uGain;\n${NOISE_GLSL}`);
  }
  update(r: RealmBase, cam: V3, time: number) { const a = time * 0.012, c = Math.cos(a), s = Math.sin(a), b = 0.12 * Math.sin(time * 0.05), q = Math.cos(b), k = Math.sin(b); this.turn.set(c, 0, s, k * s, q, -k * c, -q * s, k, q * c); this.heaven.follow(r, cam, time); }
}

const cards = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
const SOFT = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vZ; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = length(vQ); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (gap < 0.0) discard; float a = (1.0 - r) * (1.0 - r) * smoothstep(0.0, 0.5, gap); gl_FragColor = vec4(vC.rgb * a * vC.a, 0.0); }`;
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
/** Specks in the air round the camera, blown whichever way it is going. */
export class Motes {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private m: THREE.ShaderMaterial; private flow = V();
  constructor(world: World, parent: THREE.Object3D, n = 420) {
    const g = this.g = cards(n), r = new Rng(9), p = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) p[i] = r.next(); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
    this.m = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms, uEye: { value: V() }, uFlow: { value: this.flow }, uCol: { value: new THREE.Color() }, uSize: { value: 0.05 }, uT: { value: 0 }, uStreak: { value: V() } },
      vertexShader: `attribute vec4 aP; uniform vec3 uEye, uFlow, uCol, uStreak; uniform float uSize, uT; varying vec2 vQ; varying vec4 vC; varying float vZ; void main() { const float B = 26.0; vec3 p = aP.xyz * B + uFlow + vec3(sin(uT * 0.6 + aP.w * 40.0), cos(uT * 0.5 + aP.w * 31.0), sin(uT * 0.4 + aP.w * 23.0)) * 0.5; p = mod(p - uEye + B * 0.5, B) - B * 0.5 + uEye; vec4 v = modelViewMatrix * vec4(p, 1.0); vec3 k = (modelViewMatrix * vec4(uStreak, 0.0)).xyz; float s = uSize * (0.4 + 1.2 * aP.w); vec2 dir = k.xy; float l = length(dir); vec2 ax = l > 1e-4 ? dir / l : vec2(1.0, 0.0); vQ = position.xy; v.xy += ax * position.x * (s + l) + vec2(-ax.y, ax.x) * position.y * s; float d = length(p - uEye); vC = vec4(uCol, smoothstep(13.0, 6.0, d) * smoothstep(0.7, 2.0, d) * (0.4 + 0.6 * sin(uT * 1.1 + aP.w * 60.0) * sin(uT * 1.1 + aP.w * 60.0))); vZ = -v.z; gl_Position = projectionMatrix * v; }`, fragmentShader: SOFT });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  update(dt: number, time: number, eye: V3, wind: number, col: THREE.Color, size: number) { this.flow.z = (this.flow.z + wind * dt) % 26; this.flow.y = Math.sin(time * 0.1) * 2; const u = this.m.uniforms; (u.uEye!.value as V3).copy(eye); (u.uCol!.value as THREE.Color).copy(col); u.uSize!.value = size; u.uT!.value = time % 3600; (u.uStreak!.value as V3).set(0, 0, wind * 0.03); }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}
/** Ice off a ring, going by at a rate. Seen through the eye, so it starts on the far side of the glass. */
export class Spray {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private m: THREE.ShaderMaterial;
  constructor(world: World, parent: THREE.Object3D, at: V3, n = 1500) {
    const g = this.g = cards(n), r = new Rng(19), p = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) p[i] = r.next(); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
    this.m = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms, uAt: { value: at }, uGo: { value: 0 }, uK: { value: 0 }, uV: { value: 1 } }, vertexShader: `attribute vec4 aP; uniform vec3 uAt; uniform float uGo, uK, uV; varying vec2 vQ; varying vec4 vC; varying float vZ; void main() { float z = 420.0 * fract(aP.z - uGo * (0.7 + 0.6 * aP.w)), a = aP.x * 6.28318, r = 6.0 + 130.0 * sqrt(aP.y); vec3 p = uAt + vec3(cos(a) * r, sin(a) * r, z + 3.0); vec4 v = modelViewMatrix * vec4(p, 1.0), w = modelViewMatrix * vec4(p + vec3(0.0, 0.0, uV * (4.0 + 10.0 * aP.w)), 1.0); vec2 k = w.xy / max(-w.z, 1.0) * -v.z - v.xy; float l = length(k); vec2 ax = l > 1e-3 ? k / l : vec2(1.0, 0.0); float s = 0.12 + 0.5 * aP.w * aP.w; vQ = position.xy; v.xy += ax * position.x * (s + l * 0.5) + vec2(-ax.y, ax.x) * position.y * s; vC = vec4(mix(vec3(1.0, 0.86, 0.66), vec3(0.66, 0.9, 1.25), fract(aP.w * 7.0)) * 2.4, uK * smoothstep(420.0, 260.0, z) * smoothstep(0.0, 14.0, z)); vZ = -v.z; gl_Position = projectionMatrix * v; }`, fragmentShader: SOFT });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.visible = false; parent.add(this.mesh);
  }
  set(k: number, go: number, v: number) { this.mesh.visible = k > 0.003; const u = this.m.uniforms; u.uK!.value = k; u.uGo!.value = go; u.uV!.value = v; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}

/** One of them drawn in points of light. */
class Ghost {
  readonly beast: Beast; readonly mesh: THREE.Points; readonly u: Record<string, THREE.IUniform>; private g = new THREE.BufferGeometry(); private m: THREE.ShaderMaterial;
  constructor(world: World, parent: THREE.Object3D, form: THREE.BufferGeometry, size: number, fat: number, n: number, seed: number) {
    this.beast = new Beast(world, world.self, null, size, fat); const r = new Rng(seed), src = form.attributes, N = src.position!.count; const pick = Array.from({ length: n }, () => { for (let k = 0; k < 9; k++) { const i = r.int(0, N - 1), kind = src.aBody!.array[i * 4 + 2]!; if (kind !== 2 && kind !== 4) return i; } return 0; });
    for (const [k, w] of [['position', 3], ['normal', 3], ['aBody', 4], ['aSt', 2]] as const) { const a = src[k]!.array, o = new Float32Array(n * w); pick.forEach((i, j) => { for (let q = 0; q < w; q++) o[j * w + q] = a[i * w + q]!; }); this.g.setAttribute(k, new THREE.BufferAttribute(o, w)); } this.g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(pick.map(() => r.next())), 1));
    this.u = { ...this.beast.u, ...world.pipe.depthUniforms, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uK: { value: 0 }, uOff: { value: 0 }, uPx: { value: 1 } };
    this.m = new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: `${BEND} attribute float aR; uniform float uPx, uOff, uK; varying float vR, vZ; varying vec2 vB2; void main() { bend(); vec3 p = bP + (vec3(fract(aR * 71.0), fract(aR * 131.0), fract(aR * 237.0)) - 0.5) * uOff; vec4 v = modelViewMatrix * vec4(p, 1.0); vR = aR; vZ = -v.z; vB2 = vec2(vB.z / ${LONG.toFixed(1)}, aBody.y); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * (0.07 + 0.13 * aR * aR) / max(-v.z, 0.5), 1.0, 9.0); }`,
      fragmentShader: `varying float vR, vZ; varying vec2 vB2; uniform vec3 uA, uB; uniform float uK; uniform vec4 uMove; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float run = smoothstep(0.75, 1.0, sin(vB2.x * 16.0 - uMove.y * 2.4)); gl_FragColor = vec4(mix(uB, uA, clamp(vR * 0.8 + run, 0.0, 1.0)) * (0.6 + 1.6 * run) * (1.0 - r) * uK, 0.0); }` });
    this.mesh = new THREE.Points(this.g, this.m); this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); this.beast.dispose(); }
}
/** What it remembers. `t` runs from 0 to `LASTS`. */
export class Memory {
  static readonly LASTS = 46; private big: Ghost; private small: Ghost; private line: THREE.Line; private lg = new THREE.BufferGeometry(); private lm: THREE.ShaderMaterial; private mid = V(); private s0: number;
  constructor(world: World, parent: THREE.Object3D, form: THREE.BufferGeometry, s: number) {
    this.s0 = s; this.mid.set(midX(s), midY(s), s); this.big = new Ghost(world, parent, form, 0.0043, 1.05, 9000, 3); this.small = new Ghost(world, parent, form, 0.0015, 1.25, 3200, 4);
    this.lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3)); this.lm = new THREE.ShaderMaterial({ ...ADD, uniforms: { uK: { value: 0 } }, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uK; void main() { gl_FragColor = vec4(vec3(1.6, 0.25, 0.1) * uK, 0.0); }' }); this.line = new THREE.Line(this.lg, this.lm); this.line.frustumCulled = false; parent.add(this.line);
  }
  update(t: number, time: number, h: number) {
    const on = t >= 0; for (const g of [this.big, this.small]) { g.mesh.visible = on; g.u.uPx!.value = h * 1.1; } this.line.visible = on && t > 15 && t < 46; if (!on) return;
    const M = Memory.LASTS, k = smoothstep(0, 3, t) * smoothstep(M, M - 3, t), hurt = smoothstep(16.5, 17.5, t), lone = smoothstep(29, 38, t), m = this.mid;
    const way = (l: number, r: number, o: V3) => { const f = l / 27; void this.s0; return o.set(m.x + Math.cos(f) * 17 * r, m.y - 3 + 5 * Math.sin(f * 2 + 0.4), m.z + Math.sin(f) * 33 * r); };
    const lay = (g: Ghost, head: number, r: number, stroke: number, dy: number) => { const B = g.beast, L = B.long; B.at.forEach((p, i) => { const u = i / (B.at.length - 1); way(head - u * L, r, p); p.y += Math.sin(stroke - u * 9) * (0.4 + 3.4 * u * Math.sqrt(u)) * (L / 64) + dy; }); B.flap = stroke - 1; B.settle(time, (u) => 0.25 + 0.15 * Math.sin(stroke * 0.5 - u * 4)); };
    const slow = 1 - 0.6 * hurt, head = 30 + t * 7 - Math.max(0, t - 17) * 4; lay(this.big, head, 1, t * 1.9 * slow + 2, 0); lay(this.small, head - 14 + 4 * Math.sin(t * 0.7) + lone * 60, 0.72 + 0.9 * lone, t * 4.4, 3 + 3 * Math.sin(t * 0.9) + lone * 9);
    const gold = new THREE.Color(1.5, 0.9, 0.35), cyan = new THREE.Color(0.25, 0.75, 1.2), red = new THREE.Color(1.6, 0.18, 0.08), blue = new THREE.Color(0.12, 0.2, 0.55), flash = Math.exp(-((t - 17.3) ** 2) * 1.6);
    (this.big.u.uA!.value as THREE.Color).copy(gold).lerp(red, flash).lerp(blue, hurt * (1 - flash) * 0.8); (this.big.u.uB!.value as THREE.Color).copy(cyan).lerp(red, flash).lerp(blue, hurt * (1 - flash)); this.big.u.uK!.value = k * (1 - 0.35 * lone); this.big.u.uOff!.value = 0.12 + flash * 2.4;
    (this.small.u.uA!.value as THREE.Color).copy(gold); (this.small.u.uB!.value as THREE.Color).set(1.2, 0.7, 0.5); this.small.u.uK!.value = k * 1.15 * (1 - smoothstep(35, 39, t)); this.small.u.uOff!.value = 0.06;
    // The hook, and the line it came on.
    const P = this.lg.attributes.position!, e = this.big.beast.place(V(0, 0, LONG * 0.3), V()), from = V(m.x + 30, m.y + 26, m.z - 40), f = smoothstep(15, 17, t); for (let i = 0; i < 24; i++) { const q = i / 23; P.setXYZ(i, lerp(from.x, lerp(from.x, e.x, f), q), lerp(from.y, lerp(from.y, e.y, f), q) - 5 * Math.sin(q * Math.PI) * (1 - clamp((t - 17) / 2, 0, 1) * 0.6), lerp(from.z, lerp(from.z, e.z, f), q)); } P.needsUpdate = true; this.lm.uniforms.uK!.value = k * smoothstep(15, 16, t) * (0.35 + 0.65 * smoothstep(28, 18, t));
  }
  dispose() { this.big.dispose(); this.small.dispose(); this.line.removeFromParent(); this.lg.dispose(); this.lm.dispose(); }
}
export { TAU };
