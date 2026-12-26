import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { Lamp } from './archive-build';
import { LAMP_GLSL, LEAF_LAMP, type Uniforms } from './archive-look';
import { DAY, GATE, HALL, MAP, NAVE, SLABS, SLITS } from './archive-plan';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

/** What hangs in the air of the Archive: the glow round every lamp, shafts of light, dust, and one spark. */
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const inst = (a: number[], n: number) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);

/** A halo for every lamp, and for its reflection below the floor or the water. */
export function haloMesh(world: World, u: Uniforms, lamps: readonly Lamp[]) {
  const g = quad(), a: number[] = [], b: number[] = [];
  for (const l of lamps) {
    a.push(...l.p, l.s); b.push(l.p[0], l.p[1], l.p[2], l.k);
    const hall = l.p[2] < GATE.z0; a.push(l.p[0], (hall ? 2 * HALL.low : 0) - l.p[1], l.p[2], l.s); b.push(l.p[0], l.p[1], l.p[2], l.k * (hall ? 0.34 : 0.3) * Math.exp(hall ? 0 : -l.p[1] * 0.03));
  }
  g.setAttribute('aA', inst(a, 4)); g.setAttribute('aB', inst(b, 4)); g.instanceCount = a.length / 4;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...world.pipe.depthUniforms, ...u }, ...ADD,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB; varying vec2 vQ; varying vec3 vC; uniform vec2 uRes; uniform vec3 uLampC, uEyeD;
      ${DEPTH_GLSL}
      ${LAMP_GLSL}
      void main() {
        vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float d = max(length(v.xyz), 0.1), on = lampOn(keyAt(aB.xyz)); vQ = position.xy;
        bool hall = aA.z < ${GATE.z0.toFixed(1)}, below = aA.y < (hall ? ${HALL.low.toFixed(1)} : 0.0);
        // Reflections only on the side of the great door that has the floor they are in.
        if (v.z > -0.2 || on < 0.003 || (below && (uEyeD.z < ${GATE.z0.toFixed(1)}) != hall)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 c = projectionMatrix * v; vec2 uv = c.xy / c.w * 0.5 + 0.5, ax = vec2(0.09 * projectionMatrix[1][1] * 0.5 / d); float seen = 0.0, bias = 0.35 + d * 0.004;
        for (int i = 0; i < 5; i++) { vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * ax; seen += step(-v.z - bias, viewDepth(uv + o)) * 0.2; }
        float least = 5.0 * d / (projectionMatrix[1][1] * uRes.y), w = max(aA.w, least);
        vC = uLampC * on * seen * aB.w * uGain * pow(aA.w / w, 1.2) * (hall && !below ? 1.0 : 1.0); v.xy += position.xy * w; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main() { float r = length(vQ); if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * r * 90.0) * 6.0 + exp(-r * 5.5) * 0.55 * (1.0 - r)), 1.0); }',
  }));
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

/** Shafts: daylight from the slits, a cone under each slab's lamp, and one long thread from the eye of the dome. */
export function beamMesh(world: World, u: Uniforms) {
  const g = quad(), a: number[] = [], b: number[] = [], c: number[] = [];
  const add = (p: readonly number[], q: readonly number[], w0: number, w1: number, k: number, kind: number) => { for (const f of [1, -1]) { if (f < 0 && kind === 10) continue; a.push(p[0]!, p[1]! * f, p[2]!, w0); b.push(q[0]!, q[1]! * f, q[2]!, w1); c.push(k * (f > 0 ? 1 : 0.28), kind, f, 0); } };
  for (const i of SLITS) { const z = NAVE.z1 - 8 * i - 4, y = 46.3, t = y / DAY[1]; add([7, y, z], [7 - DAY[0] * t, 0, z - DAY[2] * t], 0.42, 0.62, 0.085, 9); }
  SLABS.forEach(([x, z], i) => add([x, LEAF_LAMP - 0.05, z + 1.5], [x, 0, z + 1.2], 0.24, 1.75, 0.10, i));
  add([0, 90, MAP.z], [0, HALL.low, MAP.z], 2.2, 3.4, 0.05, 10);
  g.setAttribute('aA', inst(a, 4)); g.setAttribute('aB', inst(b, 4)); g.setAttribute('aC', inst(c, 4)); g.instanceCount = a.length / 4;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...world.pipe.depthUniforms, ...u }, side: THREE.DoubleSide, ...ADD,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aC; varying vec2 vQ; varying vec3 vC, vP; varying float vZ, vF, vD; uniform vec3 uEyeD; uniform float uDay, uLeaf[5];
      ${LAMP_GLSL}
      void main() {
        float f = position.y * 0.5 + 0.5; vec3 ax = normalize(aB.xyz - aA.xyz), p = mix(aA.xyz, aB.xyz, f), s = cross(ax, p - uEyeD); float l = length(s), r = mix(aA.w, aB.w, f) * 1.5; s = l > 0.001 ? s / l : vec3(1.0, 0.0, 0.0);
        int k = int(aC.y + 0.5); vec3 col = k > 8 ? vec3(0.72, 0.87, 1.0) * uDay : vec3(1.0, 0.74, 0.44) * uLeaf[k];
        // Looked at end on, a shaft is only its own width deep.
        float side = l / max(length(p - uEyeD), 0.01); vF = f; vC = col * aC.x / max(side, 0.25) * uGain * (aC.z < 0.0 && uEyeD.z < ${GATE.z0.toFixed(1)} ? 0.0 : 1.0); vD = k > 8 ? 0.0 : 1.0;
        vP = p + s * r * position.x; vQ = position.xy; vec4 v = modelViewMatrix * vec4(vP, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vC, vP; varying float vZ, vF, vD; uniform vec2 uRes; uniform float uTime; uniform sampler2D uDetail;
      ${DEPTH_GLSL}
      void main() {
        float x = vQ.x * 1.5, edge = vD > 0.5 ? exp(-x * x * 2.4) : exp(-pow(abs(x), 4.0) * 1.1), a = edge * (1.0 - smoothstep(0.85, 1.0, abs(vQ.x)));
        float n = texture2D(uDetail, vec2(vP.x + vP.z, vP.y * 0.4) * 0.045 + vec2(uTime * 0.0016, uTime * 0.0022)).r * 0.6 + texture2D(uDetail, vec2(vP.x - vP.z, vP.y * 0.5) * 0.19 - vec2(0.0, uTime * 0.004)).r * 0.4;
        a *= mix(0.35, 1.5, smoothstep(0.25, 0.75, n)) * smoothstep(0.0, 1.2, viewDepth(gl_FragCoord.xy / uRes) - vZ) * smoothstep(0.3, 3.0, vZ);
        a *= vD > 0.5 ? pow(1.0 - vF, 1.2) * 1.4 + 0.12 : 1.0 - 0.55 * vF;
        gl_FragColor = vec4(vC * a, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 4;
  return m;
}

/** Dust: a box of it that goes where the eye goes, seen only where there is light to see it by. */
export function moteMesh(world: World, u: Uniforms, seed: number) {
  const r = new Rng(seed), n = 1500, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => r.next()), 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...world.pipe.depthUniforms, ...u }, ...ADD,
    vertexShader: /* glsl */ `
      varying vec3 vC; uniform vec3 uEyeD, uLampC, uMapC, uLeafP[5]; uniform vec2 uRes; uniform float uLeaf[5], uDay;
      ${DEPTH_GLSL}
      ${LAMP_GLSL}
      void main() {
        const float S = 16.0; vec3 q = position * S + vec3(sin(uTime * 0.11 + position.z * 40.0) * 0.5, -uTime * (0.015 + 0.03 * position.x), cos(uTime * 0.09 + position.x * 40.0) * 0.5), p = uEyeD + mod(q - uEyeD, S) - S * 0.5;
        vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float d = -v.z; vec2 uv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
        vec3 c = uLampC * 0.05 * lampOn(keyAt(vec3(p.x, 2.0, p.z))) * exp(-abs(p.y - 3.0) * 0.2) + uMapC * (p.z < -31.0 ? 0.00003 : 0.000006);
        for (int i = 0; i < 5; i++) { vec3 L = uLeafP[i] - p; float l = length(L); c += vec3(1.0, 0.78, 0.5) * uLeaf[i] * smoothstep(0.82, 0.95, L.y / l) * 2.2 / (0.6 + l * l * 0.35); }
        float px = 0.011 * projectionMatrix[1][1] * uRes.y * 0.5 / max(d, 0.1), w = clamp(px, 1.2, 7.0); gl_PointSize = w;
        vC = c * min(px * px / (w * w), 1.0) * 3.0 * uGain * smoothstep(0.25, 0.9, d) * smoothstep(8.0, 5.0, d) * step(d, viewDepth(uv)) * (0.4 + 1.2 * position.y);
        if (d < 0.2 || p.y < 0.0 && p.z > ${GATE.z0.toFixed(1)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - d), 1.0); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6;
  return m;
}

/** The Map, once it has folded: a whole galaxy the size of a thumbnail. */
export function sparkMesh(world: World, u: Uniforms) {
  const g = new THREE.PlaneGeometry(2, 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...world.pipe.depthUniforms, ...u, uAt: { value: new THREE.Vector3() }, uK: { value: 0 }, uSize: { value: 1 } }, ...ADD,
    vertexShader: 'varying vec2 vQ; varying float vZ; uniform vec3 uAt; uniform float uSize; void main() { vQ = position.xy; vec4 v = modelViewMatrix * vec4(uAt, 1.0); v.xy += position.xy * uSize; vZ = -v.z; gl_Position = v.z > -0.1 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying float vZ; uniform float uK, uTime, uGain; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() {
        float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vZ - 0.25) discard; float a = atan(vQ.y, vQ.x);
        // Still a spiral, if you hold it close.
        float arm = pow(0.5 + 0.5 * cos(2.0 * a - log(max(r, 0.01)) * 5.0 - uTime * 0.7), 3.0) * exp(-r * 9.0) * smoothstep(0.0, 0.08, r);
        vec3 c = vec3(1.0, 0.88, 0.66) * exp(-r * r * 900.0) * 34.0 + vec3(1.0, 0.72, 0.36) * exp(-r * 11.0) * 1.5 * (1.0 - r) + vec3(0.7, 0.82, 1.0) * arm * 2.2 + vec3(1.0, 0.6, 0.25) * exp(-r * 3.6) * 0.09 * (1.0 - r);
        gl_FragColor = vec4(c * uK * uGain, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 7;
  return m;
}
