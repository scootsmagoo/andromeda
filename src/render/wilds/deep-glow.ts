import * as THREE from 'three';
import type { DeepSky } from './deep-sky';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

type V3 = THREE.Vector3;
const HAZE = 'float seen(float d) { return exp(-d * uHaze); }';
const add = { transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false } as const;
const eye = (w: World) => ({ uDepth: w.pipe.depthUniforms.uDepth, uLogFar: w.pipe.depthUniforms.uLogFar, uRes: w.pipe.depthUniforms.uRes });

/** Lights: round ones, and long ones laid along a line. Anything in there that shines and is not a thing. */
export class Glows {
  readonly mesh: THREE.Mesh; private at: Float32Array; private to: Float32Array; private col: Float32Array; private g = new THREE.InstancedBufferGeometry(); private m: THREE.ShaderMaterial; private a: THREE.InstancedBufferAttribute[]; n = 0;
  constructor(world: World, haze: { value: number }, private most: number) {
    this.at = new Float32Array(most * 4); this.to = new Float32Array(most * 4); this.col = new Float32Array(most * 4); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.a = [this.at, this.to, this.col].map((x) => new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aAt', this.a[0]!); this.g.setAttribute('aTo', this.a[1]!); this.g.setAttribute('aCol', this.a[2]!);
    this.m = new THREE.ShaderMaterial({ ...add, uniforms: { ...eye(world), uHaze: haze },
      vertexShader: `attribute vec4 aAt, aTo, aCol; uniform float uHaze; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying float vW, vL; ${HAZE}
        void main() { vec3 o = (modelViewMatrix * vec4(aAt.xyz, 1.0)).xyz, e = mat3(modelViewMatrix) * aTo.xyz, q; float s = aAt.w, pix = 2.0 / (projectionMatrix[1][1] * uRes.y); vQ = position.xy; vL = dot(aTo.xyz, aTo.xyz) > 0.0 ? 1.0 : 0.0; float k = 1.0;
          if (vL > 0.5) { q = o + e * (position.y * 0.5 + 0.5); vec3 d = cross(e, o); float l = length(d); d = l > 1e-4 ? d / l : vec3(1.0, 0.0, 0.0); float w = max(s, 1.3 * length(q) * pix); k = s / w; q += d * position.x * w; }
          else { float w = max(s, 1.6 * length(o) * pix); k = (s / w) * (s / w); q = o + vec3(position.xy * w, 0.0); k = max(k, 0.12) * smoothstep(0.4, 2.0, length(o) / w); }
          vC = vec4(aCol.rgb * k * seen(length(o)), aCol.a); vW = -q.z; gl_Position = projectionMatrix * vec4(q, 1.0); if (o.z > -1.0 && vL < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vC; varying float vW, vL; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { float room = viewDepth(gl_FragCoord.xy / uRes) - vW, r = length(vQ), k; if (vL > 0.5) k = pow(1.0 - abs(vQ.x), 2.0) * 1.3 * smoothstep(1.0, 0.7, abs(vQ.y)); else { if (r > 1.0) discard; k = (exp(-r * r * 22.0) * 1.7 + exp(-r * 5.0) * 0.35) * (1.0 - r); if (vC.a > 0.5) k = smoothstep(0.62, 0.55, r) * (0.18 + 0.9 * pow(r / 0.6, 3.0)) + exp(-r * r * 60.0) * 0.6 + 0.12 * exp(-r * 4.0) * (1.0 - r); } gl_FragColor = vec4(vC.rgb * k * smoothstep(-2.0, 6.0, room), 1.0); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.g.instanceCount = 0;
  }
  begin() { this.n = 0; }
  /** `ring` draws a bubble and not a lamp. */
  dot(x: number, y: number, z: number, s: number, r: number, g: number, b: number, ring = 0) { if (this.n >= this.most) return; const i = this.n++ * 4; this.at[i] = x; this.at[i + 1] = y; this.at[i + 2] = z; this.at[i + 3] = s; this.to[i] = this.to[i + 1] = this.to[i + 2] = 0; this.col[i] = r; this.col[i + 1] = g; this.col[i + 2] = b; this.col[i + 3] = ring; }
  line(a: V3, b: V3, s: number, r: number, g: number, bl: number) { if (this.n >= this.most) return; const i = this.n++ * 4; this.at[i] = a.x; this.at[i + 1] = a.y; this.at[i + 2] = a.z; this.at[i + 3] = s; this.to[i] = b.x - a.x; this.to[i + 1] = b.y - a.y; this.to[i + 2] = b.z - a.z; this.col[i] = r; this.col[i + 1] = g; this.col[i + 2] = bl; this.col[i + 3] = 0; }
  end() { this.g.instanceCount = this.n; for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  dispose() { this.g.dispose(); this.m.dispose(); }
}

/** What is in the air, going by: snow, sparks, rain of metal, dust. A box of it goes about with the camera, and each speck comes back in at the other side. */
export class Drift {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private m: THREE.ShaderMaterial; readonly u; private was = new THREE.Vector3(); private have = false; private wind = new THREE.Vector3();
  constructor(world: World, sky: DeepSky) {
    const n = { least: 260, low: 520, medium: 1100, high: 1700 }[world.tier], s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = Math.random();
    this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); this.g.instanceCount = n;
    this.u = { ...eye(world), uCam: { value: new THREE.Vector3() }, uBox: { value: 240 }, uGo: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() }, uFat: { value: 0.35 }, uK: { value: 0 }, uTwist: { value: 0 }, uTime: { value: 0 } }; void sky;
    this.m = new THREE.ShaderMaterial({ ...add, uniforms: this.u,
      vertexShader: `attribute vec4 aS; uniform vec3 uCam, uGo; uniform float uBox, uFat, uTwist, uTime; uniform vec2 uRes; varying vec2 vQ; varying float vK, vW;
        void main() { vec3 c = mod(aS.xyz * uBox - uCam + vec3(sin(uTime * 0.9 + aS.w * 40.0), 0.0, cos(uTime * 0.7 + aS.w * 31.0)) * uTwist, uBox) - uBox * 0.5; vec3 o = mat3(modelViewMatrix) * c, e = mat3(modelViewMatrix) * uGo; float l = max(length(e), 1e-4), pix = 2.0 / (projectionMatrix[1][1] * uRes.y);
          float s = uFat * (0.5 + aS.w); if (l < s * 2.0) e = e / l * s * 2.0; vec3 q = o + e * (position.y - 0.5), d = cross(e, o); float dl = length(d); d = dl > 1e-4 ? d / dl : vec3(1.0, 0.0, 0.0); float far = length(q), w = max(s, 1.1 * far * pix); q += d * position.x * w; vQ = vec2(position.x, position.y * 2.0 - 1.0); vW = -q.z;
          vK = (s / w) * min(1.0, 5.0 * s / (length(e) + s)) * smoothstep(uBox * 0.5, uBox * 0.3, length(c)) * smoothstep(3.0, 14.0, far); gl_Position = projectionMatrix * vec4(q, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying float vK, vW; uniform vec3 uTint; uniform float uK; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0 || vW < 0.5) discard; gl_FragColor = vec4(uTint * uK * vK * (1.0 - r) * step(vW, viewDepth(gl_FragCoord.xy / uRes)), 1.0); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -900;
  }
  /** `cam` in the eye's axes; `fall` the way the specks go, metres a second. */
  update(dt: number, time: number, cam: V3, fall: V3, tint: THREE.Color, k: number, fat: number, box: number) {
    const u = this.u, B = Math.round(box / 40) * 40; u.uTime.value = time; this.wind.addScaledVector(fall, dt); if (B !== u.uBox.value) { u.uBox.value = B; }
    u.uTwist.value = Math.min(4, Math.abs(fall.y) * 0.03); u.uFat.value = fat; u.uK.value = k; u.uTint.value.copy(tint); if (this.have && dt > 0) { u.uGo.value.copy(fall).addScaledVector(this.was.sub(cam), 1 / dt).multiplyScalar(0.02); const l = u.uGo.value.length(); if (l > 45) u.uGo.value.multiplyScalar(45 / l); }
    this.was.copy(cam); this.have = true; const m = (a: number) => ((a % B) + B) % B; u.uCam.value.set(m(cam.x - this.wind.x), m(cam.y - this.wind.y), m(cam.z - this.wind.z)); this.mesh.visible = k > 0.004;
  }
  dispose() { this.g.dispose(); this.m.dispose(); }
}

/** Lantern bells: vast, thin, lit from inside, and good company. Drawn as light, so that one can be seen through another. */
export class Bells {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private m: THREE.ShaderMaterial;
  constructor(world: World, haze: { value: number }, list: readonly { at: readonly number[]; r: number }[], tint: THREE.Color) {
    const s = new THREE.SphereGeometry(1, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.62), t = new THREE.CylinderGeometry(1, 1, 1, 4, 30, true); this.g = new THREE.InstancedBufferGeometry();
    // The bell itself, and fourteen ribbons hanging from the rim of it.
    const p: number[] = [], k: number[] = [], ix: number[] = []; { const a = s.attributes.position!; for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); k.push(0, 0); } ix.push(...(s.index!.array as Uint16Array)); }
    for (let r = 0; r < 14; r++) { const o = p.length / 3, a = (r / 14) * Math.PI * 2, L = r % 2 ? 3.4 : 2; for (let j = 0; j <= 26; j++) for (const w of [-1, 1]) { const q = 0.92 * (1 - 0.35 * (j / 26)); p.push(Math.cos(a + w * 0.045) * q, -0.36 - (j / 26) * L, Math.sin(a + w * 0.045) * q); k.push(1, j / 26); } for (let j = 0; j < 26; j++) { const b = o + j * 2; ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } }
    s.dispose(); t.dispose(); this.g.setIndex(ix); this.g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 2)); this.g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [...b.at, b.r])), 4)); this.g.instanceCount = list.length;
    this.m = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { ...eye(world), uHaze: haze, uTime: { value: 0 }, uTint: { value: tint } },
      vertexShader: `attribute vec4 aAt; attribute vec2 aK; uniform float uTime, uHaze; varying vec3 vP, vV; varying vec2 vK; varying float vW, vS, vT; ${HAZE}
        void main() { vec3 p = position; float t = uTime * 0.55 + aAt.x, b = sin(t), low = smoothstep(0.7, -0.4, p.y); p.xz *= 1.0 + 0.13 * b * low; p.y *= 1.0 - 0.09 * b; p.y += 0.1 * sin(t - 0.6);
          if (aK.x > 0.5) { float w = aK.y; p.xz += vec2(sin(t * 1.3 - w * 5.0 + position.x * 3.0), cos(t * 1.1 - w * 4.0 + position.z * 3.0)) * 0.22 * w; } vP = position; vK = aK; vT = t; vec4 mv = modelViewMatrix * vec4(aAt.xyz + p * aAt.w, 1.0); vV = normalize(-mv.xyz) * mat3(modelViewMatrix); vW = -mv.z; vS = seen(length(mv.xyz)) * smoothstep(20.0, 160.0, length(mv.xyz)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vP, vV; varying vec2 vK; varying float vW, vS, vT; uniform vec3 uTint; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float k; vec3 c = uTint; if (vK.x > 0.5) k = 0.5 * pow(1.0 - vK.y, 1.5) * (0.6 + 0.4 * sin(vK.y * 40.0 - vT * 6.0)); else { vec3 n = normalize(vP); float e = 1.0 - abs(dot(n, normalize(vV))), a = atan(vP.z, vP.x); float rib = pow(0.5 + 0.5 * cos(a * 14.0), 10.0) * smoothstep(1.0, 0.7, n.y), run = pow(0.5 + 0.5 * sin(n.y * 9.0 + vT * 3.0), 6.0); k = 0.05 + 0.75 * e * e * e + rib * (0.18 + 0.6 * run) + 0.6 * smoothstep(-0.22, -0.36, n.y) + 0.5 * pow(max(n.y, 0.0), 12.0); c = mix(uTint, vec3(1.0), 0.25 * run * rib); } gl_FragColor = vec4(c * k * vS * 0.55, 1.0); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -800;
  }
  update(t: number) { this.m.uniforms.uTime!.value = t; }
  dispose() { this.g.dispose(); this.m.dispose(); }
}
