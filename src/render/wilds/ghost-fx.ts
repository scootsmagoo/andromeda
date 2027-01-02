import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';

/** Light and air round the Long Patience: beams and warning lines, fog between the wrecks, and dust going by. All of it added over the picture. */
type Depth = Record<string, THREE.IUniform>;
const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, side: THREE.DoubleSide } as const;
const quadGeo = (attrs: Record<string, [Float32Array, number]>, n: number, dynamic: boolean) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, [a, s]] of Object.entries(attrs)) { const q = new THREE.InstancedBufferAttribute(a, s); if (dynamic) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); } g.instanceCount = n; return g; };

/** Straight lines of light, from a hair to a searchlight. Filled from nothing every frame; one draw for the lot. */
export class Rays {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private a; private b; private c; n = 0;
  constructor(readonly cap: number, depth: Depth, time: THREE.IUniform) {
    const f = () => new Float32Array(cap * 4), g = quadGeo({ aA: [(this.a = f()), 4], aB: [(this.b = f()), 4], aC: [(this.c = f()), 4] }, 0, true);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...OVER, blendDst: THREE.OneFactor, uniforms: { ...depth, uTime: time },
      // aA: start and half width there. aB: end and half width there. aC: colour, and 0 for a shaft of light, 1 for a shot, 2 for a warning.
      vertexShader: /* glsl */ `attribute vec4 aA, aB, aC; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vL;
        void main() {
          vec3 a = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, b = (modelViewMatrix * vec4(aB.xyz, 1.0)).xyz, e = b - a; float L = max(length(e), 1e-3), za = -a.z, zb = -b.z;
          // Whatever is behind the eye is left out, or it would come round the front.
          float t0 = 0.0, t1 = 1.0; if (za < 1.0 && zb > za) t0 = clamp((1.0 - za) / (zb - za), 0.0, 1.0); if (zb < 1.0 && za > zb) t1 = clamp((za - 1.0) / (za - zb), 0.0, 1.0);
          float t = mix(t0, t1, position.y * 0.5 + 0.5); vec3 p = a + e * t, side = cross(e / L, p); float l = length(side); side = l > 1e-3 ? side / l : vec3(1.0, 0.0, 0.0);
          float w = mix(aA.w, aB.w, t), least = 1.1 * max(-p.z, 1.0) * 2.0 / (projectionMatrix[1][1] * uRes.y), W = max(w, least); p += side * position.x * W; vC = vec4(aC.rgb * (w / W), aC.w); vQ = vec2(position.x, t); vL = L; vP = p; gl_Position = projectionMatrix * vec4(p, 1.0);
          if (za < 1.0 && zb < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vL; uniform float uTime; uniform vec2 uRes;
        ${DEPTH_GLSL}
        void main() {
          float room = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (room < 0.0) discard; float x = abs(vQ.x), t = vQ.y, k; vec3 c = vC.rgb;
          if (vC.w < 0.5) k = (1.0 - x) * (1.0 - x) * (1.0 - t) * smoothstep(0.0, 0.02, t) * smoothstep(0.0, 60.0, room);
          else if (vC.w < 1.5) { float w = 0.8 + 0.2 * sin(t * vL * 0.02 - uTime * 90.0); k = exp(-x * x * 7.0) * (1.0 - x) * w; c = mix(c, vec3(dot(c, vec3(0.4))), 0.7) * exp(-x * x * 60.0) * 2.5 + c * k; k = smoothstep(0.0, 12.0, room); }
          else k = (exp(-x * x * 20.0) + 0.25 * (1.0 - x)) * (0.55 + 0.45 * step(0.35, fract(t * vL / 160.0 - uTime * 3.0)));
          gl_FragColor = vec4(c * k, 0.0);
        }`,
    })); this.mesh.frustumCulled = false;
  }
  reset() { this.n = 0; }
  add(a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number, c: readonly number[], power: number, kind: 0 | 1 | 2) { if (this.n >= this.cap || power < 0.002) return; const i = this.n++ * 4; this.a.set([a.x, a.y, a.z, wa], i); this.b.set([b.x, b.y, b.z, wb], i); this.c.set([c[0]! * power, c[1]! * power, c[2]! * power, kind], i); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const k of ['aA', 'aB', 'aC']) this.mesh.geometry.getAttribute(k)!.needsUpdate = true; }
}

/** Banks of what was two fleets, ground small. Lit a little by the star, a little by the green light. */
export function mistMesh(depth: Depth, detail: THREE.Texture, time: THREE.IUniform, sweep: THREE.IUniform, n: number, sun: THREE.Vector3, glow: THREE.IUniform) {
  const r = new Rng(0x3157), a = new Float32Array(n * 4), b = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const close = i < n * 0.45, w = r.range(0, 6.283), R = close ? r.range(900, 3600) : r.range(5e3, 24e3); a.set([Math.cos(w) * R, r.range(-1, 1) * (close ? 900 : 4200) - (close ? 700 : 0), close ? r.range(-6500, 6500) : Math.sin(w) * R * 1.2, close ? r.range(1500, 3300) : r.range(3600, 8500)], i * 4); b.set([r.next(), r.range(0.6, 1)], i * 2); }
  const m = new THREE.Mesh(quadGeo({ aA: [a, 4], aB: [b, 2] }, n, false), new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...depth, uDetail: { value: detail }, uTime: time, uSweep: sweep, uGlow: glow, uSun: { value: sun } },
    vertexShader: 'attribute vec4 aA; attribute vec2 aB; varying vec2 vQ, vB; varying vec3 vP; varying float vS, vZ; void main() { vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float c = cos(aB.x * 6.28), s = sin(aB.x * 6.28); v.xy += mat2(c, s, -s, c) * position.xy * aA.w; vQ = position.xy; vB = aB; vP = v.xyz; vS = aA.w; vZ = aA.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `varying vec2 vQ, vB; varying vec3 vP; varying float vS, vZ; uniform sampler2D uDetail; uniform float uTime; uniform vec3 uSweep, uGlow; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() {
        float r = length(vQ); if (r > 1.0) discard; float far = -vP.z, room = viewDepth(gl_FragCoord.xy / uRes) - far; vec2 q = vQ * 0.23 + vB.x * vec2(7.3, 3.1), w = vec2(uTime * 0.0006, 0.0);
        float n = texture2D(uDetail, q + w).r * 0.55 + texture2D(uDetail, q * 2.3 - w * 2.0 + 0.3).r * 0.3 + texture2D(uDetail, q * 6.1 + 0.7).r * 0.15, k = smoothstep(0.34, 0.82, n + (1.0 - r) * 0.34 - 0.1) * smoothstep(1.0, 0.45, r);
        k *= smoothstep(-vS * 0.12, vS * 0.4, room) * smoothstep(vS * 0.06, vS * 0.8, far) * vB.y * 0.5; float s = uSweep.x - vZ;
        gl_FragColor = vec4((vec3(0.016, 0.027, 0.028) + vec3(0.02, 0.1, 0.055) * exp(-s * s / 3.0e6) * uSweep.y + uGlow) * k * (0.5 + n), k * 0.55);
      }`,
  })); m.frustumCulled = false; m.renderOrder = -2; return m;
}

/** Specks going by the window, so that there is something to be fast past. `uOff` is where the eye is in the box they repeat in. */
export function dustMesh(depth: Depth, n: number) {
  const r = new Rng(77), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next(); const L = 900;
  const u = { ...depth, uOff: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector3() }, uDust: { value: 1 } };
  const m = new THREE.Mesh(quadGeo({ aA: [a, 4] }, n, false), new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: u,
    vertexShader: `attribute vec4 aA; uniform vec3 uOff, uGo; uniform vec2 uRes; varying vec2 vQ; varying float vK, vZ; void main() { vec3 p = (fract(aA.xyz - uOff) - 0.5) * ${L.toFixed(1)}; vec3 a = (modelViewMatrix * vec4(p, 1.0)).xyz, e = mat3(modelViewMatrix) * uGo; a -= e * 0.5; vec3 q = a + e * (position.y * 0.5 + 0.5); float l = length(e); vec3 s = cross(e, q); float m = length(s); s = m > 1e-3 ? s / m : vec3(1.0, 0.0, 0.0); vec3 up = l > 0.01 ? e / l : vec3(0.0, 1.0, 0.0);
      float far = max(-q.z, 1.0), w = 0.1 + 0.35 * aA.w * aA.w, W = max(w, 0.9 * far * 2.0 / (projectionMatrix[1][1] * uRes.y)); q += s * position.x * W + up * position.y * W; vQ = position.xy; vZ = far; vK = min(w / W, 1.0) * smoothstep(${(L / 2).toFixed(1)}, ${(L * 0.25).toFixed(1)}, far) * smoothstep(4.0, 30.0, far) / (1.0 + l * 0.12); gl_Position = a.z > -1.0 || q.z > -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(q, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vK, vZ; uniform vec2 uRes; uniform float uDust; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float x = 1.0 - vQ.x * vQ.x; gl_FragColor = vec4(vec3(0.62, 0.85, 0.76) * x * vK * uDust * 1.3, 0.0); }`,
  })); m.frustumCulled = false; return { mesh: m, u, L };
}

/** A skin of green light over the hole in her side. */
export function shieldMesh(depth: Depth, time: THREE.IUniform, hx: number, hy: number) {
  const u = { ...depth, uTime: time, uOn: { value: 1 }, uHit: { value: 0 } }, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 24, 16), new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: u,
    vertexShader: `varying vec2 vQ; varying vec3 vP; void main() { vQ = position.xy; float r = min(length(vQ), 1.0); vec4 v = modelViewMatrix * vec4(position.x * ${hx.toFixed(1)}, position.y * ${hy.toFixed(1)}, 46.0 * (1.0 - r * r), 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vP; uniform float uTime, uOn, uHit; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() { float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < -vP.z) discard; vec2 p = vQ * vec2(11.0, 8.0), s = vec2(1.0, 1.7320508), ga = mod(p, s) - s * 0.5, gb = mod(p - s * 0.5, s) - s * 0.5, g = dot(ga, ga) < dot(gb, gb) ? ga : gb; g = abs(g); float e = max(dot(g, vec2(0.5, 0.8660254)), g.x), l = smoothstep(0.42, 0.5, e), w = 0.5 + 0.5 * sin(r * 18.0 - uTime * 4.0);
        float gone = smoothstep(1.0 - uOn - 0.12, 1.0 - uOn, r - 0.001); gl_FragColor = vec4(vec3(0.16, 1.0, 0.52) * (0.05 + l * (0.3 + 0.7 * w) + 0.9 * smoothstep(0.82, 1.0, r) + uHit * (l + 0.3)) * 0.6 * gone * step(0.001, uOn), 0.0); }`,
  })); m.frustumCulled = false; return { mesh: m, u };
}
