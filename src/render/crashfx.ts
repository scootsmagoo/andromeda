import * as THREE from 'three';
import { FxFollow } from './life-mesh';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

/** What flies about after a crash. */
export const Puff = { Spark: 0, Smoke: 1, Glass: 2, Water: 3, Fire: 4, Dust: 5, Leaf: 6 } as const;
export type PuffKind = (typeof Puff)[keyof typeof Puff];
const MOST = 420;
/** Seconds each lasts, fall against ordinary gravity, drag, size at first and at the end. */
const HOW: Record<PuffKind, readonly [number, number, number, number, number]> = {
  0: [0.55, 1, 0.6, 0.02, 0.012], 1: [3.4, -0.09, 1.1, 0.4, 2.6], 2: [1.1, 1, 0.5, 0.035, 0.03], 3: [1.0, 0.95, 0.4, 0.07, 0.28], 4: [0.75, -0.35, 1.8, 0.5, 1.7], 5: [1.7, 0.03, 2.2, 0.35, 1.9], 6: [2.2, 0.35, 2.6, 0.07, 0.07],
};

/** Sparks, glass, smoke, water and flames: a few hundred specks in one mesh, moved here and drawn facing the camera. */
export class CrashFx {
  private n = 0;
  private p = new Float32Array(MOST * 3); private v = new Float32Array(MOST * 3); private age = new Float32Array(MOST); private life = new Float32Array(MOST); private size = new Float32Array(MOST); private kind = new Uint8Array(MOST);
  private g = new THREE.InstancedBufferGeometry(); private aP: THREE.InstancedBufferAttribute; private aV: THREE.InstancedBufferAttribute; private aK: THREE.InstancedBufferAttribute;
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private sky: FxFollow;
  /** Where the ground is, so that sparks skip along it. */
  floor = 0;
  /** What the dust is made of. */
  readonly dust = new THREE.Color(0.42, 0.38, 0.32);

  constructor(private world: World, body: PlanetBody) {
    const g = this.g, at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aP', (this.aP = at(4))); g.setAttribute('aV', (this.aV = at(3))); g.setAttribute('aK', (this.aK = at(3)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uDust: { value: this.dust } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aP; attribute vec3 aV, aK; varying vec2 vQ; varying vec3 vP; flat varying vec3 vK;
        void main() {
          vec4 v = modelViewMatrix * vec4(aP.xyz, 1.0); vec2 q = position.xy; float size = aP.w; vQ = q; vK = aK;
          // Sparks and drops are drawn out along the way they go.
          if (aK.x < 0.5 || abs(aK.x - 3.0) < 0.5) {
            vec3 w = mat3(modelViewMatrix) * aV * (aK.x < 0.5 ? 0.028 : 0.02); vec2 d = w.xy - v.xy / v.z * w.z; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
            size = max(size, -v.z * 0.0007); v.xyz += w * q.y * 0.5; v.xy += (vec2(-d.y, d.x) * q.x + d * q.y) * size;
          } else { float a = aK.z * 6.28 + aK.y * (aK.x < 2.5 && aK.x > 1.5 || aK.x > 5.5 ? 18.0 : 0.9), c = cos(a), s = sin(a); v.xy += mat2(c, s, -s, c) * q * size; }
          vP = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; flat varying vec3 vK; uniform vec2 uRes; uniform sampler2D uDetail; uniform vec3 uDust;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          float k = vK.x, t = vK.y, r = length(vQ);
          if (k < 0.5) { float a = smoothstep(1.0, 0.0, abs(vQ.x)) * smoothstep(1.0, 0.2, abs(vQ.y)) * (1.0 - t * t); gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.3, 0.06), t) * 9.0 * a, 0.0); return; }
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)), L = E * 0.16 + S * 0.34 + vec3(0.012, 0.01, 0.007);
          if (k > 1.5 && k < 2.5 || k > 5.5) { if (max(abs(vQ.x) * 1.4 + vQ.y * 0.5, abs(vQ.y)) > 0.8) discard; float gl = k < 2.5 ? 0.3 + 5.0 * step(0.86, sin(t * 60.0 + vK.z * 40.0)) : 1.0; vec3 c = k < 2.5 ? vec3(0.6, 0.72, 0.75) : mix(vec3(0.06, 0.12, 0.03), vec3(0.2, 0.16, 0.04), vK.z); float a = (1.0 - smoothstep(0.8, 1.0, t)); gl_FragColor = vec4(c * L * gl * a, a); return; }
          if (r > 1.0) discard;
          float n = texture2D(uDetail, vQ * 0.23 + vK.z * 3.7 + t * 0.05).r, soft = smoothstep(0.0, 0.6, gap) * smoothstep(0.3, 1.2, -vP.z);
          if (k > 2.5 && k < 3.5) { float a = smoothstep(1.0, 0.1, r) * 0.35 * (1.0 - t) * soft; gl_FragColor = vec4(vec3(0.75, 0.82, 0.86) * (L * 1.5) * a, a); return; }
          if (k > 3.5 && k < 4.5) { float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.1) * (1.0 - t) * soft; gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.3), vec3(0.9, 0.16, 0.03), smoothstep(0.0, 0.6, t + r * 0.35)) * a * mix(3.2, 0.9, t), a * 0.55 * t); return; }
          float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.72, r) * pow(1.0 - t, 1.3) * (k > 4.5 ? 0.34 : 0.5) * soft;
          vec3 c = (k > 4.5 ? uDust : vec3(0.05, 0.048, 0.045)) * L * 1.4; gl_FragColor = vec4(c * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    this.sky = new FxFollow(body.group);
    this.sky.add(this.mesh);
    world.fx.add(this.sky);
  }
  /** The patch these are on: where it starts from and how it lies. */
  lay(o: THREE.Vector3, q: THREE.Quaternion) { this.mesh.position.copy(o); this.mesh.quaternion.copy(q); this.n = 0; }

  put(k: PuffKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, size = 1, life = 1) {
    // When there is no room somebody has to go, and nobody will miss one in the middle.
    const i = this.n < MOST ? this.n++ : (Math.random() * MOST) | 0;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.kind[i] = k; this.age[i] = 0; this.life[i] = HOW[k][0] * life * (0.6 + Math.random() * 0.8); this.size[i] = size * (0.7 + Math.random() * 0.6);
  }
  /** A handful at once, thrown about a direction. */
  burst(k: PuffKind, n: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wild: number, size = 1, life = 1) {
    for (let i = 0; i < n; i++) { const q = () => (Math.random() + Math.random() - 1) * wild; this.put(k, x + q() * 0.03, y + q() * 0.03, z + q() * 0.03, vx * (0.4 + Math.random() * 0.8) + q(), vy * (0.4 + Math.random() * 0.8) + q(), vz * (0.4 + Math.random() * 0.8) + q(), size, life); }
  }
  update(dt: number, gravity: number) {
    const P = this.aP.array as Float32Array, W = this.aV.array as Float32Array, K = this.aK.array as Float32Array, { p, v } = this;
    for (let i = 0; i < this.n; i++) {
      const a = (this.age[i]! += dt);
      if (a >= this.life[i]!) {
        const l = --this.n;
        if (l > i) { for (let c = 0; c < 3; c++) { p[i * 3 + c] = p[l * 3 + c]!; v[i * 3 + c] = v[l * 3 + c]!; } this.age[i] = this.age[l]!; this.life[i] = this.life[l]!; this.size[i] = this.size[l]!; this.kind[i] = this.kind[l]!; }
        i--;
        continue;
      }
      const k = this.kind[i] as PuffKind, [, fall, drag, s0, s1] = HOW[k], d = Math.exp(-drag * dt), t = a / this.life[i]!, j = i * 3, size = this.size[i]!;
      v[j]! *= d; v[j + 1] = v[j + 1]! * d - fall * gravity * dt; v[j + 2]! *= d;
      p[j]! += v[j]! * dt; p[j + 1]! += v[j + 1]! * dt; p[j + 2]! += v[j + 2]! * dt;
      if (fall > 0.3 && p[j + 1]! < this.floor && v[j + 1]! < 0) { p[j + 1] = this.floor; v[j + 1]! *= -0.35; v[j]! *= 0.6; v[j + 2]! *= 0.6; }
      P[i * 4] = p[j]!; P[i * 4 + 1] = p[j + 1]!; P[i * 4 + 2] = p[j + 2]!; P[i * 4 + 3] = size * (s0 + (s1 - s0) * Math.sqrt(t));
      W[j] = v[j]!; W[j + 1] = v[j + 1]!; W[j + 2] = v[j + 2]!;
      K[j] = k; K[j + 1] = t; K[j + 2] = (this.life[i]! * 7.13) % 1;
    }
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) this.aP.needsUpdate = this.aV.needsUpdate = this.aK.needsUpdate = true;
  }
  dispose() { this.world.fx.remove(this.sky); this.g.dispose(); this.mesh.material.dispose(); }
}
