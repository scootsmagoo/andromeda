import * as THREE from 'three';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';
import { lean } from './lean';
import { NEST_GLSL, type Gloom } from './kraken-skin';

/** The air of the nest: old smoke, coolant and dust, with the sun coming through the gaps. And every small light in it. All added over the finished picture. */
const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const ADD = { ...OVER, blendDst: THREE.OneFactor } as const;
const R = 23e3;
export class Murk {
  readonly mesh: THREE.Mesh; readonly u;
  constructor(world: World, gloom: Gloom) {
    const spec = world.quality, steps = world.least ? 6 : spec === 'low' ? 8 : spec === 'medium' ? 14 : 18;
    this.u = { ...world.pipe.depthUniforms, ...gloom, uNil: { value: 0 }, uSunE: world.lit.uSunE, uTint: { value: new THREE.Color(0.16, 0.2, 0.42) }, /** Ink: where, how big; and how thick. */ uInk: { value: new THREE.Vector4(0, 0, 0, 1) }, uInkK: { value: 0 }, /** Seen from outside, 0 to 1. */ uOut: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R * 1.04, 32, 20), new THREE.ShaderMaterial({
      ...OVER, side: THREE.BackSide, uniforms: this.u,
      vertexShader: 'varying vec3 vD; varying float vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vD = w.xyz; vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; varying float vZ; uniform vec2 uRes; uniform vec3 uSunE, uTint; uniform vec4 uInk; uniform float uInkK, uOut;
        ${DEPTH_GLSL}
        ${NOISE_GLSL}
        ${NEST_GLSL}
        void main() {
          float L = max(length(vD), 1.0); vec3 d = vD / L; float axis = max(vZ / L, 1e-3), far = viewDepth(gl_FragCoord.xy / uRes) / axis, b = dot(uCamN, d), q = b * b - dot(uCamN, uCamN) + ${R.toFixed(1)} * ${R.toFixed(1)}; if (q <= 0.0) discard;
          float s = sqrt(q), t0 = max(-b - s, 0.0), t1 = min(-b + s, far); if (t1 <= t0) discard;
          // Closer steps near the eye, where the difference shows.
          float jit = ign(gl_FragCoord.xy + fract(uT * 7.0) * 61.0), T = 1.0, span = t1 - t0, last = 0.0; vec3 sum = vec3(0.0); float mu = dot(d, uSunN), hg = 0.35 + 1.5 * pow(max(mu * 0.5 + 0.5, 0.0), 7.0);
          for (int i = 0; i < ${steps} + uNil; i++) {
            float f = (float(i) + jit) / ${steps}.0, x = f * f * 0.65 + f * 0.35, w = (x - last) * span; last = x; vec3 p = uCamN + d * (t0 + x * span); float r = length(p);
            vec4 n = texture(uVol, p / 11000.0 + vec3(0.0, uT * 0.0012, 0.0)), m = texture(uVol, p / 3300.0 + n.b);
            float shell = smoothstep(${(R * 0.96).toFixed(1)}, 13500.0, r), k = shell * (0.3 + 0.7 * smoothstep(4500.0, 9500.0, r)) * uWound * smoothstep(0.22, 0.62, n.r * 0.65 + m.r * 0.35) * 2.0, ink = uInkK * smoothstep(1.0, 0.45, distance(p, uInk.xyz) / uInk.w + (m.r - 0.5) * 2.6 + (n.g - 0.5) * 2.2);
            float a = 1.0 - exp(-(k / 7800.0 + ink / 260.0) * w); if (a < 1e-4) continue;
            float g = (r - uWave.x) / 1500.0; vec3 c = uTint * (0.028 + 0.05 * n.g) * (1.0 - 0.8 * uOut) + uSunE * nestSun(p) * hg * (0.026 - 0.017 * uOut) + uWarm * vec3(1.0, 1.0 - 0.42 * uOut, 1.0) * mix(0.075 / (1.0 + r * r / 1.1e7), (4.0 + 7.0 * uThrob.y * exp(-pow(uThrob.x / 2600.0, 2.0))) / pow(1.0 + r * r / 1.5e7, 1.7), uOut) + vec3(1.0, 0.24, 0.06) * uThrob.y * exp(-pow((r - uThrob.x) / 1700.0, 2.0)) * (0.05 + 0.5 * uOut) + glad(r / 9000.0) * uWave.y * exp(-g * g) * 0.55 + uFlashC * 0.05 / (1.0 + dot(p - uFlashP.xyz, p - uFlashP.xyz) / (uFlashP.w * uFlashP.w * 2.0));
            // Ink: black at heart, violet where it thins, with sparks in it.
            c = mix(c, mix(vec3(0.055, 0.02, 0.13) * (0.4 + 1.2 * m.b) + vec3(0.5, 0.3, 1.0) * 0.6 * smoothstep(0.58, 0.78, m.g), vec3(0.003, 0.002, 0.007), smoothstep(0.25, 0.85, ink)), clamp(ink * 1.6 / (ink + k + 1e-4), 0.0, 1.0)); sum += c * a * T; T *= 1.0 - a; if (T < 0.02) break;
          }
          gl_FragColor = vec4(max(sum, vec3(0.0)), clamp(1.0 - T, 0.0, 1.0));
        }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; if (world.least || spec === 'low') lean(world, this.mesh, world.least ? 0.4 : 0.5);
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const FADE = /* glsl */ `float through(vec3 cam, float l) { return mix(1.0, exp(-max(l - max(length(cam) - 19000.0, 0.0), 0.0) / 9500.0), uWound); }`;
/** Lights: warm ones that run in along the strands, and any others that are asked for. Two draws. */
export class Lights {
  readonly runs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly spots: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private n = 0;
  readonly runK = { value: 1 }; readonly runC = { value: new THREE.Color(1, 0.42, 0.1) }; readonly way = { value: 1 };
  constructor(world: World, gloom: Gloom, spine: Record<string, THREE.IUniform>, strands: number, nodes: number, each: number, private cap = 320) {
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }, dep = world.pipe.depthUniforms, uni = { uT: gloom.uT, uCamN: gloom.uCamN, uWound: gloom.uWound, uThrob: gloom.uThrob };
    const frag = /* glsl */ `varying vec2 vQ; varying vec3 vC; varying vec2 vZ; uniform vec2 uRes; ${DEPTH_GLSL}
      void main() { float r = length(vQ); if (r > 1.0) discard; float room = viewDepth(gl_FragCoord.xy / uRes) - vZ.x; float k = (exp(-r * r * 38.0) * 2.2 + exp(-r * 5.0) * 0.32) * (1.0 - r) * smoothstep(-vZ.y, vZ.y * 0.5, room); gl_FragColor = vec4(vC * k, 0.0); }`;
    const place = /* glsl */ `vec4 v = viewMatrix * vec4(p, 1.0); float l = max(length(v.xyz), 1.0), pix = 2.0 * l / (projectionMatrix[1][1] * uRes.y), w = max(size, pix * 2.2); vC = col * through(uCamN, l) * min(1.0, 0.35 + 0.65 * size / w) * smoothstep(0.2, 1.2, l / size); vZ = vec2(-v.z, size * 0.5); vQ = position.xy; v.xy += position.xy * w; gl_Position = v.z > -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;`;
    const g = quad(), id = new Float32Array(strands * each * 3); for (let i = 0; i < strands; i++) for (let k = 0; k < each; k++) id.set([i, (k + ((i * 7919) % 97) / 97) / each, ((i * 31 + k * 17) % 23) / 23], (i * each + k) * 3); g.setAttribute('aR', new THREE.InstancedBufferAttribute(id, 3)); g.instanceCount = strands * each;
    this.runs = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...dep, ...uni, uSpine: spine.uSpine!, uThin: spine.uThin!, uK: this.runK, uC: this.runC, uWay: this.way }, fragmentShader: frag, vertexShader: /* glsl */ `
      attribute vec3 aR; uniform highp sampler2D uSpine; uniform vec2 uRes; uniform float uT, uWound, uK, uThin, uWay; uniform vec2 uThrob; uniform vec3 uCamN, uC; varying vec2 vQ; varying vec3 vC; varying vec2 vZ; ${FADE}
      void main() {
        float s = fract(aR.y - uWay * uT * (0.011 + 0.006 * aR.z)), u = s * 0.985, f = u * ${(nodes - 1).toFixed(1)}, i = min(floor(f), ${(nodes - 2).toFixed(1)}), t = f - i; int a = int(i), row = int(aR.x) * 3;
        vec4 p0 = texelFetch(uSpine, ivec2(max(a - 1, 0), row), 0), p1 = texelFetch(uSpine, ivec2(a, row), 0), p2 = texelFetch(uSpine, ivec2(a + 1, row), 0), p3 = texelFetch(uSpine, ivec2(min(a + 2, ${nodes - 1}), row), 0), q = p1 + (p2 - p0) * 0.5 * t + (p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3) * t * t + (-0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3) * t * t * t;
        vec3 p = q.xyz - uCamN; float size = (150.0 + 190.0 * aR.z) * smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.9, s) + 1.0; p -= normalize(p) * q.w * uThin * 1.3; float tg = (length(q.xyz) - uThrob.x) / 1900.0, tk = uThrob.y * exp(-tg * tg); vec3 col = uC * uK * (1.2 + 1.6 * aR.z) * (1.0 + 4.0 * tk); size *= 1.0 + 1.2 * tk; ${place}
      }` }));
    const h = quad(); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); h.setAttribute('aA', this.a); h.setAttribute('aB', this.b);
    this.spots = new THREE.Mesh(h, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...dep, ...uni }, fragmentShader: frag, vertexShader: /* glsl */ `attribute vec4 aA, aB; uniform vec2 uRes; uniform float uT, uWound; uniform vec3 uCamN; varying vec2 vQ; varying vec3 vC; varying vec2 vZ; ${FADE} void main() { vec3 p = aA.xyz - uCamN, col = aB.rgb; float size = aA.w; ${place} }` }));
    for (const m of [this.runs, this.spots]) { m.frustumCulled = false; m.renderOrder = 2; }
  }
  begin() { this.n = 0; }
  add(p: THREE.Vector3, size: number, r: number, g: number, b: number) { if (this.n >= this.cap) return; this.a.setXYZW(this.n, p.x, p.y, p.z, size); this.b.setXYZW(this.n++, r, g, b, 0); }
  end() { this.spots.geometry.instanceCount = this.n; this.spots.visible = this.n > 0; this.a.needsUpdate = this.b.needsUpdate = true; }
  dispose() { for (const m of [this.runs, this.spots]) { m.geometry.dispose(); m.material.dispose(); } }
}
