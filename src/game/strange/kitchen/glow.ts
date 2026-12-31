import * as THREE from 'three';
import { DEPTH_GLSL } from '../../../render/shaders/common';
import type { World } from '../../../render/world';
import { BULB } from './look';

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** Puffs, sparks, flames and motes: soft blobs that face the eye. One draw for the lot. Everything in the kitchen's centimetres. */
export class Blobs {
  readonly mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private n = 0; private mat: THREE.ShaderMaterial; private g = new THREE.InstancedBufferGeometry();
  constructor(world: World, readonly max = 420) {
    const g = this.g; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b);
    this.mat = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms },
      vertexShader: /* glsl */ `attribute vec4 aA, aB; varying vec2 vQ; varying vec4 vC; varying float vS; void main() { vec4 p = modelViewMatrix * vec4(aA.xyz, 1.0); float s = aA.w * length(modelViewMatrix[0].xyz), tall = aB.w > 1.5 ? aB.w : 1.0; vQ = position.xy; vC = vec4(aB.rgb, aB.w); vS = s; vec3 up = tall > 1.0 ? normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) : vec3(0.0, 1.0, 0.0); vec3 rt = normalize(vec3(up.y, -up.x, 0.0001)); p.xyz += rt * position.x * s + up * position.y * s * tall; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vS; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { float z = 1.0 / gl_FragCoord.w, d = viewDepth(gl_FragCoord.xy / uRes) - z, soft = clamp(d / max(vS * 0.7, 0.02) + 0.25, 0.0, 1.0) * clamp(z * 0.8 - 0.25, 0.0, 1.0); if (d < -vS * 0.4) discard; float k;
          if (vC.a > 1.5) { vec2 q = vQ; float w = mix(0.62, 0.05, smoothstep(-0.7, 1.0, q.y)) * smoothstep(-1.0, -0.5, q.y); k = smoothstep(w, w * 0.25, abs(q.x)) * smoothstep(1.0, 0.5, q.y); gl_FragColor = vec4(mix(vC.rgb, vec3(vC.r, vC.r * 0.8, vC.r * 0.45), smoothstep(0.2, 0.9, k)) * k * soft, 0.0); return; }
          k = max(0.0, 1.0 - dot(vQ, vQ)); k *= k; gl_FragColor = vec4(vC.rgb * k * soft, vC.a * k * soft); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  start() { this.n = 0; }
  /** `a` 0 adds light, up to 1 hides what is behind; 2 and over is a flame, that many times as tall as it is wide. */
  put(x: number, y: number, z: number, size: number, r: number, g: number, b: number, a = 0) { if (this.n >= this.max) return; this.a.setXYZW(this.n, x, y, z, size); this.b.setXYZW(this.n, r, g, b, a); this.n++; }
  send() { this.g.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mat.dispose(); }
}
/** The light itself, hanging in the air under the shade, with the dust turning in it. */
export class Beam {
  readonly mesh: THREE.Mesh; readonly motes: THREE.Points; private mat: THREE.ShaderMaterial; private dust: THREE.ShaderMaterial; private bin: { dispose(): void }[] = []; private t = { value: 0 }; private k = { value: 1 };
  constructor(world: World) {
    const y0 = 148, y1 = 75.5, g = new THREE.CylinderGeometry(20, 118, y0 - y1, 40, 1, true).translate(0, (y0 + y1) / 2, 0); this.bin.push(g);
    this.mat = new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, uK: this.k }, vertexShader: 'varying vec3 vP, vV, vN; void main() { vP = position; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vP, vV, vN; uniform vec2 uRes; uniform float uK; ${DEPTH_GLSL} void main() { float z = 1.0 / gl_FragCoord.w; if (viewDepth(gl_FragCoord.xy / uRes) < z) discard; float f = abs(dot(normalize(vV), normalize(vN))), h = clamp((vP.y - ${y1.toFixed(1)}) / ${(y0 - y1).toFixed(1)}, 0.0, 1.0); gl_FragColor = vec4(vec3(1.0, 0.68, 0.36) * f * f * (0.012 + 0.16 * h * h) * smoothstep(0.0, 0.12, h) * uK, 0.0); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.position.set(BULB.x, 0, BULB.z); this.bin.push(this.mat);
    const n = 1100, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const q = (k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; p[i * 3] = (q(1) - 0.5) * 230; p[i * 3 + 1] = 70 + q(2) * 80; p[i * 3 + 2] = 20 + (q(3) - 0.5) * 170; s[i] = q(4); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.setAttribute('aS', new THREE.BufferAttribute(s, 1)); this.bin.push(m);
    this.dust = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms, uT: this.t, uK: this.k }, vertexShader: `attribute float aS; uniform float uT; uniform vec2 uRes; varying float vA, vZ; void main() { vec3 p = position; float w = aS * 40.0; p += vec3(sin(uT * 0.11 + w) * 9.0, mod(uT * (0.5 + aS) + w * 7.0, 80.0) - 40.0, cos(uT * 0.09 + w * 1.7) * 9.0); vec3 d = vec3(${BULB.x.toFixed(1)}, ${BULB.y.toFixed(1)}, ${BULB.z.toFixed(1)}) - p; float l = length(d); vA = smoothstep(0.1, 0.4, d.y / max(l, 1.0)) * min(1.0, 3600.0 / (l * l)) * (0.6 + 0.4 * sin(uT * 1.3 + w * 3.0)) * step(74.0, p.y); vec4 v = modelViewMatrix * vec4(p, 1.0); vZ = -v.z; vA *= smoothstep(0.5, 3.0, vZ); gl_PointSize = clamp((0.02 + 0.035 * aS) * uRes.y / max(vZ, 0.1), 1.0, 9.0); vA *= min(1.0, (0.02 + 0.035 * aS) * uRes.y / max(vZ, 0.1)); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying float vA, vZ; uniform vec2 uRes; uniform float uK; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; vec2 q = gl_PointCoord - 0.5; float k = smoothstep(0.5, 0.1, length(q)); gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * k * vA * 0.75 * uK, 0.0); }` });
    this.motes = new THREE.Points(m, this.dust); this.motes.frustumCulled = false; this.mesh.frustumCulled = false; this.bin.push(this.dust);
  }
  update(t: number, k: number) { this.t.value = t % 3600; this.k.value = k; }
  dispose() { this.mesh.removeFromParent(); this.motes.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
