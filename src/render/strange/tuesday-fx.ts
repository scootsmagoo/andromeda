import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';

/** Light with nothing behind it: fire, sparks, dust in the sun. All of it goes by numbers handed in, so all of it runs backwards. */
const OVER = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export interface FireLook { balls: number; sparks: number; cloud: number; /** Metres: how far the quickest gets, how big a ball is, and how soft its edge against what is solid. */ reach: number; ball: number; soft: number }
/** What a bang looks like between the pieces. `age` is seconds since; `far` 0 to 1 how much of its reach it has got. */
export class Fire {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private u;
  constructor(depth: Record<string, THREE.IUniform>, detail: THREE.Texture, L: FireLook, seed = 5) {
    const r = new Rng(seed), g = quad(), n = L.balls + L.sparks + L.cloud, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const z = r.range(-1, 1), a = r.range(0, TAU), q = Math.sqrt(1 - z * z), kind = i < L.cloud ? 2 : i < L.cloud + L.balls ? 0 : 1, sp = kind === 1 ? r.range(0.55, 1.25) : kind === 2 ? r.range(0.1, 0.72) : r.range(0.03, 0.8) ** 1.2;
      A.set([q * Math.cos(a), q * Math.sin(a), z, sp], i * 4); B.set([kind, r.next(), kind === 1 ? r.range(0.02, 0.06) : kind === 2 ? r.range(1.6, 3.6) : r.range(0.5, 1.5), r.next()], i * 4);
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    this.u = { ...depth, uDetail: { value: detail }, uAge: { value: 0 }, uFar: { value: 0 }, uK: { value: new THREE.Vector4(L.reach, L.ball, L.soft, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aA, aB; uniform float uAge, uFar; uniform vec4 uK; varying vec2 vQ; varying vec4 vK; varying float vZ, vT;
        void main() {
          float kind = aB.x, late = aB.y; vec3 p = aA.xyz * uK.x * aA.w * uFar; vec4 v = modelViewMatrix * vec4(p, 1.0); vQ = position.xy; vK = vec4(kind, late, aB.z, aB.w); vT = 0.0;
          float s = uK.y * aB.z;
          if (kind < 0.5) { float life = 0.9 + 2.6 * late, t = uAge / life; vT = clamp(1.0 - t, 0.0, 1.0); s *= 0.35 + 1.5 * (1.0 - exp(-uAge * 1.6)); }
          else if (kind < 1.5) { vT = exp(-uAge * (0.18 + 0.5 * late)); vec3 e = mat3(modelViewMatrix) * aA.xyz; float l = uK.x * aA.w * (0.004 + 0.05 * exp(-uAge * 0.7)); vec3 side = cross(e, v.xyz); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0); float w = max(s, -v.z * 0.0011); v.xyz += e * position.y * l + side * position.x * w; vT *= min(1.0, s / w + 0.25); s = 0.0; }
          else { vT = smoothstep(0.5, 5.0, uAge); s *= 0.4 + 1.6 * uFar; }
          if (kind < 0.5 || kind > 1.5) { float c = cos(aB.w * 6.28 + uAge * 0.12), q = sin(aB.w * 6.28 + uAge * 0.12); v.xy += mat2(c, q, -q, c) * position.xy * s; }
          vZ = -v.z; gl_Position = vT <= 0.001 || uAge <= 0.0 || v.z > -0.1 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vK; varying float vZ, vT; uniform sampler2D uDetail; uniform vec4 uK; uniform float uAge; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() {
          float r = length(vQ), seen = clamp((viewDepth(gl_FragCoord.xy / uRes) - vZ) / uK.z, 0.0, 1.0), near = clamp(vZ / (uK.y * 1.2) - 0.1, 0.0, 1.0); vec3 c;
          if (seen <= 0.0) discard;
          if (vK.x > 0.5 && vK.x < 1.5) { float k = max(0.0, 1.0 - abs(vQ.x)) * max(0.0, 1.0 - abs(vQ.y)); c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.85, 0.6), vT) * k * vT * 5.0; near = 1.0; }
          else {
            if (r >= 1.0) discard;
            vec3 a = texture2D(uDetail, vQ * 0.22 + vK.yw * 7.0).rgb, b = texture2D(uDetail, vQ * 0.61 + vK.wy * 5.0 + a.xy * 0.12).rgb; float puff = smoothstep(0.0, 0.55, 1.0 - r - 0.75 * (1.0 - a.r) * r) * (0.35 + 0.9 * b.r);
            if (vK.x < 0.5) { float h = clamp(vT * 1.35 - 0.5 * r - 0.35 * (1.0 - b.r), 0.0, 1.0); c = (vec3(1.0, 0.16, 0.03) * h + vec3(1.0, 0.6, 0.2) * h * h * 2.0 + vec3(1.0, 0.95, 0.85) * h * h * h * h * 5.0) * puff * 1.5; }
            else c = mix(vec3(0.42, 0.1, 0.06), vec3(0.05, 0.2, 0.26), smoothstep(0.25, 0.75, vK.y + (a.g - 0.5) * 0.6)) * puff * puff * vT * 0.16;
          }
          gl_FragColor = vec4(c * seen * near * uK.w, 1.0);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  set(age: number, far: number, k = 1) { this.mesh.visible = age > 0 && k > 0; this.u.uAge.value = age; this.u.uFar.value = far; this.u.uK.value.w = k; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** The one bright moment, the ring that goes out from it, and any other light that is only a light. */
export class Flash {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private u;
  constructor(depth: Record<string, THREE.IUniform>, soft: number) {
    const g = quad(); g.instanceCount = 1; this.u = { ...depth, uC: { value: new THREE.Color() }, uS: { value: new THREE.Vector4(1, 0, soft, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u,
      vertexShader: /* glsl */ `uniform vec4 uS; varying vec2 vQ; varying float vZ; void main() { vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); if (uS.w > 0.5) v = modelViewMatrix * vec4(position.x * uS.x, position.y * uS.x, 0.0, 1.0); else v.xy += position.xy * uS.x; vQ = position.xy; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `uniform vec3 uC; uniform vec4 uS; uniform vec2 uRes; varying vec2 vQ; varying float vZ; ${DEPTH_GLSL}
        void main() { float r = length(vQ); if (r >= 1.0) discard; float seen = clamp((viewDepth(gl_FragCoord.xy / uRes) - vZ) / uS.z + 0.5, 0.0, 1.0), e = 1.0 - r; float k = uS.w > 0.5 ? smoothstep(0.8, 0.965, r) * smoothstep(1.0, 0.97, r) : e * e * e * (0.25 + 0.75 * e * e) + 1.6 * max(0.0, 1.0 - r * 7.0); gl_FragColor = vec4(uC * k * seen, 1.0); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  set(size: number, r: number, g: number, b: number, ring = false) { this.mesh.visible = r + g + b > 0.0005 && size > 0; this.u.uS.value.x = size; this.u.uS.value.w = ring ? 1 : 0; this.u.uC.value.setRGB(r, g, b); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** Dust hanging in a hoop of a room, and bars of morning coming in through the clock. `sun` is towards it, own axes. */
export class Morning {
  readonly root = new THREE.Group(); private u; private bin: { dispose(): void }[] = [];
  constructor(depth: Record<string, THREE.IUniform>, R: number, z0: number, z1: number) {
    const r = new Rng(77), g = quad(), n = 520, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = r.range(0, TAU), q = R - r.range(0.3, 7) ** 1.0; A.set([q * Math.cos(a), q * Math.sin(a), r.range(z0, z1), r.next()], i * 4); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n; this.u = { ...depth, uSun: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uK: { value: new THREE.Vector4(1, 0.05, 0, 0) } };
    const dust = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aA; uniform float uT; uniform vec4 uK; varying vec2 vQ; varying float vK, vZ; void main() { vec3 p = aA.xyz + 0.35 * vec3(sin(uT * 0.21 + aA.w * 50.0), cos(uT * 0.17 + aA.w * 90.0), sin(uT * 0.13 + aA.w * 70.0)); vec4 v = modelViewMatrix * vec4(p, 1.0); vQ = position.xy; vZ = -v.z; float s = 0.007 + 0.011 * fract(aA.w * 31.0), w = max(s, vZ * 0.0011); vK = (0.35 + 0.65 * sin(uT * 0.8 + aA.w * 400.0)) * (s * s) / (w * w) * smoothstep(26.0, 9.0, vZ) * smoothstep(0.4, 1.4, vZ) * uK.x; v.xy += position.xy * w; gl_Position = v.z > -0.2 || vK <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vK, vZ; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float e = max(0.0, 1.0 - length(vQ)); if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * e * vK * 1.5, 1.0); }` }));
    // One prism to a pane, its far end as far into the room as light gets.
    const P: number[] = [], T: number[] = [], I: number[] = []; for (let i = 0; i < 12; i++) for (const [a, b] of [[R - 5.2, R - 0.5], [R - 11, R - 5.7]] as const) { const p0 = ((i + 0.06) / 12) * TAU, p1 = ((i + 0.94) / 12) * TAU, c = [[a, p0], [b, p0], [b, p1], [a, p1]] as const; for (let k = 0; k < 4; k++) { const [r0, q0] = c[k]!, [r1, q1] = c[(k + 1) % 4]!, o = P.length / 3; for (const t of [0, 1]) P.push(r0 * Math.sin(q0), -r0 * Math.cos(q0), z0, r1 * Math.sin(q1), -r1 * Math.cos(q1), z0), T.push(t, t); I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); s.setIndex(I);
    const bars = new THREE.Mesh(s, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u,
      vertexShader: /* glsl */ `attribute float aT; uniform vec3 uSun; varying float vT, vZ; varying vec3 vP; void main() { vec3 p = position - uSun * aT * 26.0; vT = aT; vP = p; vec4 v = modelViewMatrix * vec4(p, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying float vT, vZ; varying vec3 vP; uniform vec4 uK; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = viewDepth(gl_FragCoord.xy / uRes); float k = (1.0 - vT) * (1.0 - vT) * clamp((d - vZ) * 0.25, 0.0, 1.0) * smoothstep(0.5, 6.0, vZ) * mix(1.0, 0.4, smoothstep(30.0, 60.0, d)) * smoothstep(${R.toFixed(1)}, ${(R - 0.4).toFixed(1)}, length(vP.xy)); if (k <= 0.001) discard; gl_FragColor = vec4(vec3(1.0, 0.66, 0.34) * k * uK.y, 1.0); }` }));
    for (const m of [dust, bars]) { m.frustumCulled = false; this.root.add(m); this.bin.push(m.geometry, m.material); }
  }
  set(time: number, sun: THREE.Vector3, dust: number, bars: number) { this.u.uT.value = time; this.u.uSun.value.copy(sun); this.u.uK.value.set(dust, bars, 0, 0); this.root.visible = dust + bars > 0; }
  dispose() { this.root.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
