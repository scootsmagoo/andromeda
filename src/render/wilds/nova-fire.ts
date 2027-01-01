import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { FLARE, R, SHADES } from '../../game/wilds/nova/plan';

/** Light that is not the star itself: lines, glares, sparks going by, and what the star throws. In the star's own axes, metres from its middle; `eye` is where the camera is in them. */
type V3 = THREE.Vector3; type Rgb = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ADD = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** Lines and glares, filled afresh every frame and drawn in one go. Kept as numbers from the eye, so that a metre is a metre however far out they are. */
export class Glints {
  readonly eye = V(); n = 0; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  constructor(world: World, parent: THREE.Object3D, readonly most = 900) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = () => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', (this.a = mk())); g.setAttribute('aB', (this.b = mk())); g.setAttribute('aC', (this.c = mk()));
    // aA: one end, and how thick. aB: from there to the other end, and which sort: 0 a glare, 1 a line, 2 a dashed one that runs. aC: colour, and where along the run it is.
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms }, vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aC; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying float vZ, vK;
      void main() { mat3 m = mat3(modelViewMatrix); vec3 a = m * aA.xyz; float w = aA.w, kind = aB.w; vC = vec4(aC.rgb, aC.w); vK = kind;
        if (kind < 0.5) { float px = 2.0 * max(-a.z, 0.1) / (projectionMatrix[1][1] * uRes.y), s = max(w, px * 1.6); vC.rgb *= (w / s) * (w / s) * smoothstep(0.02, 0.4, -a.z / w); vQ = vec2(position.x, position.y * 2.0 - 1.0); vZ = -a.z; if (a.z > -0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * vec4(a + vec3(vQ * s, 0.0), 1.0); return; }
        vec3 b = a + m * aB.xyz; float near = -0.6; if (a.z > near && b.z > near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } if (a.z > near) a = mix(b, a, (b.z - near) / (b.z - a.z)); if (b.z > near) b = mix(a, b, (a.z - near) / (a.z - b.z));
        vec3 p = mix(a, b, position.y), d = b - a, side = cross(d, p); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0); float px = 2.0 * max(-p.z, 0.1) / (projectionMatrix[1][1] * uRes.y), s = max(w, px * 1.1); vC.rgb *= w / s; vQ = position.xy; p += side * position.x * s; vZ = -p.z; gl_Position = projectionMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `
      uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying float vZ, vK;
      ${DEPTH_GLSL}
      void main() { float room = viewDepth(gl_FragCoord.xy / uRes) - vZ, k; if (vK < 0.5) { float r = length(vQ); if (r > 1.0) discard; k = (exp(-r * r * 46.0) * 2.2 + exp(-r * 6.0) * 0.4) * (1.0 - r) * smoothstep(-3.0, 1.0, room); } else { if (room < -0.5) discard; float x = vQ.x; k = exp(-x * x * 3.0) * (1.0 - x * x); if (vK > 1.5) k *= 0.18 + 1.4 * pow(fract(vQ.y * 3.0 - vC.w), 5.0); else k *= mix(1.0, smoothstep(0.0, 1.0, vQ.y), vC.w); }
        gl_FragColor = vec4(min(vC.rgb * k, vec3(24.0)), 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; parent.add(this.mesh);
  }
  private room() { return this.n < this.most; }
  glare(p: V3, size: number, c: Rgb, k = 1) { if (!this.room()) return; const i = this.n++, e = this.eye; this.a.setXYZW(i, p.x - e.x, p.y - e.y, p.z - e.z, size); this.b.setXYZW(i, 0, 0, 0, 0); this.c.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, 0); }
  /** `fade`: 1 comes up from nothing at `p`, 0 the same all along. */
  line(p: V3, q: V3, wide: number, c: Rgb, k = 1, fade = 0) { if (!this.room()) return; const i = this.n++, e = this.eye; this.a.setXYZW(i, p.x - e.x, p.y - e.y, p.z - e.z, wide); this.b.setXYZW(i, q.x - p.x, q.y - p.y, q.z - p.z, 1); this.c.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, fade); }
  dash(p: V3, q: V3, wide: number, c: Rgb, k: number, run: number) { if (!this.room()) return; this.line(p, q, wide, c, k); const i = this.n - 1; this.b.setW(i, 2); this.c.setW(i, run); }
  private u = V(); private w = V(); private p = V(); private q = V();
  /** A circle, facing `n`. */
  ring(at: V3, n: V3, r: number, wide: number, c: Rgb, k = 1, parts = 28, turn = 0, gaps = 0) {
    const { u, w, p, q } = this; u.set(n.y, n.z, n.x).cross(n).normalize(); w.crossVectors(n, u).normalize(); const at_ = (a: number, o: V3) => o.copy(at).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r);
    for (let i = 0; i < parts; i++) { if (gaps && i % gaps === 0) continue; const a = (i / parts) * 6.28319 + turn; this.line(at_(a, p), at_(a + 6.28319 / parts, q), wide, c, k); }
  }
  /** Where the group is when it is drawn: at the eye, so nothing has to be subtracted twice. */
  flush() { const g = this.mesh.geometry; g.instanceCount = this.n; for (const q of [this.a, this.b, this.c]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = true; } this.mesh.visible = this.n > 0; this.mesh.position.copy(this.eye); }
  begin(eye: V3) { this.eye.copy(eye); this.n = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Embers, blown outward past the ship: a box of them that goes along with the eye. */
export class Embers {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; readonly u = { uEye: { value: V() }, uVel: { value: V() }, uBlow: { value: V() }, uBox: { value: 900 }, uK: { value: 1 }, uHot: { value: 0 } };
  constructor(world: World, parent: THREE.Object3D) {
    const n = world.tier === 'least' ? 260 : world.tier === 'low' ? 420 : 800, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const S = new Float32Array(n * 4); for (let i = 0; i < S.length; i++) S[i] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms, ...this.u }, vertexShader: /* glsl */ `
      attribute vec4 aS; uniform vec3 uEye, uVel; uniform float uBox, uK; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vZ; uniform float uHot;
      void main() { vec3 o = (fract(aS.xyz - uEye / uBox) - 0.5) * uBox; mat3 m = mat3(modelViewMatrix); vec3 a = m * o, v = m * uVel; float l = length(v); vec3 b = a - v * 0.022; if (l * 0.022 < 1.5) b = a - vec3(0.0, 1.5, 0.0); float near = -1.0; if (a.z > near || b.z > near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 p = mix(a, b, position.y), side = cross(b - a, p); side /= max(length(side), 1e-3); float px = 2.0 * -p.z / (projectionMatrix[1][1] * uRes.y), w = 0.09 + 0.28 * aS.w * aS.w, s = max(w, px); vC = mix(vec3(1.0, 0.3, 0.07), vec3(1.0, 0.82, 0.6), max(aS.w * aS.w, uHot)) * (2.0 + 5.0 * uHot) * uK * (w / s) * smoothstep(0.5, 0.32, length(o) / uBox) * smoothstep(12.0, 50.0, length(o)); p += side * position.x * s; vQ = position.xy; vZ = -p.z; gl_Position = projectionMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vZ;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float x = vQ.x; gl_FragColor = vec4(vC * (1.0 - x * x) * (1.0 - vQ.y * 0.8), 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; parent.add(this.mesh);
  }
  private off = V();
  /** `vel`: of the ship, against which everything else is blowing outward at `blow`. */
  update(dt: number, eye: V3, vel: V3, blow: number, k: number, hot = 0) { const out = this.u.uBlow.value.copy(eye).normalize().multiplyScalar(blow); this.off.addScaledVector(out, dt); const B = this.u.uBox.value; for (const a of ['x', 'y', 'z'] as const) this.off[a] %= B * 64; this.u.uEye.value.copy(eye).sub(this.off); for (const a of ['x', 'y', 'z'] as const) this.u.uEye.value[a] %= B * 64; this.u.uVel.value.copy(vel).sub(out); this.u.uK.value = k; this.u.uHot.value = hot; this.mesh.visible = k > 0.01; this.mesh.position.copy(eye); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** What the star throws, a great fan of it, and the dark lanes behind whatever stands in its way. First as a warning, then the thing itself. */
export class Plume {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; private u = { uTurn: { value: new THREE.Quaternion() }, uFront: { value: 0 }, uWarn: { value: 0 }, uTime: { value: 0 }, uEyeP: { value: V() }, uShade: { value: SHADES.map((s) => new THREE.Vector4(s.at.x, s.at.y, s.at.z, s.r)) } };
  constructor(world: World, parent: THREE.Object3D) {
    const low = world.tier === 'least' || world.tier === 'low', NA = 60, NR = 14, L = low ? 3 : 5, P: number[] = [], I: number[] = []; for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) P.push(i / NA, j / NR, 0); for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i; I.push(a, a + 1, a + NA + 1, a + 1, a + NA + 2, a + NA + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('aL', new THREE.InstancedBufferAttribute(Float32Array.from({ length: L }, (_, i) => (i + 1) / L), 1)); g.instanceCount = L;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms, ...this.u, uVol: { value: world.tex.volume } }, vertexShader: /* glsl */ `
      attribute float aL; uniform vec4 uTurn; uniform float uFront, uWarn; varying vec3 vP; varying vec2 vQ; varying float vZ, vL;
      vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() { float a = position.x * 6.283185, w = acos(${FLARE.wide.toFixed(3)}) * aL * (0.94 + 0.05 * sin(a * 5.0 + aL * 9.0)), r = uWarn > 0.0 ? mix(${(R * 1.01).toFixed(1)}, ${(FLARE.far * 0.86).toFixed(1)}, position.y) : max(${(R * 1.01).toFixed(1)}, uFront - ${FLARE.long.toFixed(1)} * (1.0 - position.y) * 1.15); vec3 p = vec3(cos(a) * sin(w), cos(w), sin(a) * sin(w)) * r; p = turn(uTurn, p); vP = p; vQ = position.xy; vL = aL; vec4 v = modelViewMatrix * vec4(p, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `
      precision highp sampler3D; uniform sampler3D uVol; uniform float uFront, uWarn, uTime; uniform vec3 uEyeP; uniform vec4 uShade[${SHADES.length}]; uniform vec2 uRes; varying vec3 vP; varying vec2 vQ; varying float vZ, vL;
      ${DEPTH_GLSL}
      void main() { float room = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (room < 0.0) discard; float r = length(vP); vec3 d = vP / max(r, 1.0); float lit = 1.0;
        for (int i = 0; i < ${SHADES.length}; i++) { vec4 s = uShade[i]; float a = dot(d, s.xyz), l = length(s.xyz); if (a > l * 0.6 && r > l) { float x = sqrt(max(l * l - a * a, 0.0)); lit *= smoothstep(s.w * 0.92, s.w * 1.06, x); } }
        float close = smoothstep(80.0, 1600.0, distance(vP, uEyeP)); vec3 col;
        if (uWarn > 0.0) { if (vL < 0.99) discard; float run = fract(vQ.y * 9.0 - uTime * 1.3), bar = smoothstep(0.86, 1.0, run) + 0.35 * step(0.985, fract(vQ.x * 24.0)); col = vec3(1.0, 0.42, 0.16) * bar * (0.05 + 0.4 * uWarn * uWarn) * (1.0 - vQ.y * 0.8) * mix(0.25, 1.0, lit) * close; }
        else { float f = vQ.y, n = textureLod(uVol, d * 2.6 + d * (r - uFront) * 0.00006, 0.0).r, m = textureLod(uVol, d * 8.0 + d * (r - uFront) * 0.0001 + uTime * 0.05, 0.0).g, t = smoothstep(0.35, 0.85, n * 0.7 + m * 0.5), torn = textureLod(uVol, d * 3.7 + 0.3, 0.0).b, top = 0.99 - 0.3 * smoothstep(0.75, 0.3, torn), head = smoothstep(top, top - 0.1, f) * exp((f - 1.0) * 3.4), k = head * (0.12 + 1.6 * t) * lit * (0.3 + 0.7 * vL) * close * smoothstep(${FLARE.far.toFixed(1)}, ${(FLARE.far * 0.6).toFixed(1)}, r); k += exp(-pow((f - top + 0.07) * 26.0, 2.0)) * (0.1 + t * m * 1.5) * lit * close; col = mix(vec3(1.0, 0.2, 0.05), vec3(1.0, 0.72, 0.42), smoothstep(0.3, 1.0, t * head + f * 0.3)) * k * 1.6; }
        gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(16.0)), 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; parent.add(this.mesh);
  }
  /** `warn` 0 to 1 while it is only coming; after that `front`, metres from the middle. */
  set(dir: V3, warn: number, front: number, time: number, eye: V3) { this.u.uTurn.value.setFromUnitVectors(UP, dir); this.u.uWarn.value = warn; this.u.uFront.value = front; this.u.uTime.value = time % 600; this.u.uEyeP.value.copy(eye); this.mesh.visible = true; }
  hide() { this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const UP = V(0, 1, 0);
