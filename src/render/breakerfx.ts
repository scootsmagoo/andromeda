import * as THREE from 'three';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import { scarFireGlsl } from './shaders/scar';

/** Light made by the Quiet Engines: beam, gathering glow, lightning, fire, and what the shot does to the sky it hits. All of it is added over the finished frame. */
type Depth = Record<string, THREE.IUniform>;
export const GLOW = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
export const ATLAS = /* glsl */ `
${DEPTH_GLSL}
${NOISE_GLSL}
uniform vec2 uRes; uniform float uTime; uniform vec3 uEmber;
float sceneAt(vec3 d) { return viewDepth(gl_FragCoord.xy / uRes) / max(-d.z, 1e-3); }
`;

/** Columns of light between two points of the group. One draw for all of them. */
export class Beams {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a; private b; private k;
  constructor(readonly cap: number, depth: Depth, time: THREE.IUniform, ember: THREE.IUniform) {
    const c = new THREE.CylinderGeometry(1, 1, 1, 14, 1), g = new THREE.InstancedBufferGeometry();
    g.setIndex(c.index); g.setAttribute('position', c.getAttribute('position'));
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', (this.a = at())); g.setAttribute('aB', (this.b = at())); g.setAttribute('aK', (this.k = at()));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, side: THREE.BackSide, uniforms: { ...depth, uTime: time, uEmber: ember },
      // aA: start, radius. aB: end, how much of it is lit. aK: strength, noise seed, flow, spare.
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB, aK; varying vec3 vP, vA, vB; varying vec4 vK; varying vec2 vR;
        void main() {
          vec3 ax = aB.xyz - aA.xyz; float L = length(ax); ax /= L; vec3 s = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t = cross(s, ax); float W = aA.w * 11.0;
          vec4 v = modelViewMatrix * vec4(aA.xyz + ax * ((position.y + 0.5) * (L + 2.0 * W) - W) + (s * position.x + t * position.z) * W * 1.08, 1.0);
          vP = v.xyz; vA = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz; vB = (modelViewMatrix * vec4(aB.xyz, 1.0)).xyz; vK = aK; vR = vec2(aA.w, aB.w); gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vA, vB; varying vec4 vK; varying vec2 vR;
        ${ATLAS}
        void main() {
          vec3 d = normalize(vP), u = vB - vA; float L = length(u); u /= L; float r = vR.x, W = r * 11.0, du = dot(d, u), den = max(1.0 - du * du, 1e-5), dA = dot(d, vA), uA = dot(u, vA);
          float t = max((dA - du * uA) / den, 0.0), s = clamp(t * du - uA, 0.0, L * vR.y); vec3 q = vA + u * s; t = max(dot(d, q), 0.0);
          vec3 off = q - d * t, side = normalize(cross(d, u) + 1e-6); float x = dot(off, side); float ds = length(off); x = sign(x) * ds;
          if (ds > W) discard;
          float D = sceneAt(d), seen = smoothstep(-r * 1.5, r * 1.5, D - t); if (seen <= 0.0) discard;
          float thick = min(inversesqrt(den), 4.0), T = uTime * vK.z;
          float n1 = vnoise(vec3(s / (r * 11.0) - T * 5.0, T * 1.1, vK.y)), n2 = vnoise(vec3(s / (r * 2.6) - T * 17.0, x / r * 1.3 + 9.0, T + vK.y));
          r *= (1.0 + 1.1 * exp(-s / (r * 7.0))) * (0.86 + 0.28 * n1);
          float core = exp(-pow(ds / (r * 0.8), 2.0)) * (0.75 + 0.6 * n2), sheath = exp(-ds / (r * 1.25)) * (0.35 + 0.9 * n1 * n2 * 2.0), halo = pow(max(1.0 - ds / W, 0.0), 3.0) * 0.11, wire = 0.0;
          for (int i = 0; i < 3; i++) {
            float ph = s / (r * (6.0 + float(i) * 1.7)) - T * (6.0 + float(i)) + float(i) * 2.094, c = r * (1.7 + 0.8 * n1 + 0.7 * float(i)) * sin(ph);
            wire += exp(-pow((x - c) / (r * 0.16), 2.0)) * (0.55 + 0.45 * cos(ph));
          }
          vec3 col = mix(uEmber, vec3(1.0), 0.72) * core * 15.0 + uEmber * ((sheath + wire) * 6.0 * smoothstep(1.0, 0.45, ds / W) + halo * 9.0);
          // The leading end is brightest.
          col *= 1.0 + 2.0 * exp(-(L * vR.y - s) / (r * 5.0)) * step(vR.y, 0.999);
          gl_FragColor = vec4(col * vK.x * seen * mix(1.0, thick, 0.6), 0.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    c.dispose();
  }
  n = 0;
  reset() { this.n = 0; }
  add(a: THREE.Vector3, b: THREE.Vector3, r: number, power: number, reach = 1, flow = 1) {
    if (this.n >= this.cap || power <= 0.001) return;
    const i = this.n++;
    this.a.setXYZW(i, a.x, a.y, a.z, r); this.b.setXYZW(i, b.x, b.y, b.z, reach); this.k.setXYZW(i, power, i * 7.3, flow, 0);
  }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.a.needsUpdate = this.b.needsUpdate = this.k.needsUpdate = true; }
}

/** Lit dust round the ember and the gathering shot, cut off by whatever stands in front of it. */
export function hazeMesh(R: number, depth: Depth, u: { uTime: THREE.IUniform; uEmber: THREE.IUniform; uHaze: { value: THREE.Vector4[] }; uHazeE: { value: THREE.Vector2 } }) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(R * 4.2, 24, 16), new THREE.ShaderMaterial({
    ...GLOW, side: THREE.BackSide, uniforms: { ...depth, ...u },
    vertexShader: 'uniform vec4 uHaze[2]; varying vec3 vP, vA, vB; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vA = (modelViewMatrix * vec4(uHaze[0].xyz, 1.0)).xyz; vB = (modelViewMatrix * vec4(uHaze[1].xyz, 1.0)).xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP, vA, vB; uniform vec4 uHaze[2]; uniform vec2 uHazeE;
      ${ATLAS}
      float along(vec3 d, vec3 c, float a, float D, out float h) { float t = dot(d, c); h = length(c - d * t); float H = sqrt(h * h + a * a); return (atan((D - t) / H) + atan(t / H)) * a / H; }
      void main() {
        vec3 d = normalize(vP); float D = min(sceneAt(d), length(vP) * 1.5), h0, h1, R = ${(R * 4.2).toFixed(1)};
        float a = along(d, vA, uHaze[0].w, D, h0), b = along(d, vB, uHaze[1].w, D, h1);
        a *= pow(max(1.0 - h0 / R, 0.0), 2.0); b *= pow(max(1.0 - h1 / (R * 0.9), 0.0), 2.0) * smoothstep(1.0, 0.6, h0 / R);
        gl_FragColor = vec4(uEmber * (a * a * uHazeE.x + b * b * uHazeE.y) + vec3(b * b * b * uHazeE.y * 0.25), 0.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** The ember in its cage, or the shot as it gathers: a small bad star. */
export function emberMesh(r: number, u: { uTime: THREE.IUniform; uEmber: THREE.IUniform; uHeat: THREE.IUniform }) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vO, vV, vN; void main() { vO = normalize(position); vec4 v = modelViewMatrix * vec4(position, 1.0); vV = -normalize(v.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * v;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vO, vV, vN; uniform float uTime, uHeat; uniform vec3 uEmber;
      ${NOISE_GLSL}
      void main() {
        float T = uTime * (0.05 + 0.1 * min(uHeat, 2.0)), w = vfbm(vO * 3.0 + vec3(0.0, T, 0.0), 3), n = vfbm(vO * 7.0 + w * 3.5 - vec3(T * 1.7, 0.0, T), 4), f = vfbm(vO * 26.0 + n * 5.0 + T * 3.0, 3);
        float mu = max(dot(normalize(vN), normalize(vV)), 0.0), vein = 1.0 - smoothstep(0.0, 0.11, abs(n - 0.47)), hot = smoothstep(0.62 - 0.34 * min(uHeat, 1.4), 0.86 - 0.2 * min(uHeat, 1.4), n * 0.75 + f * 0.35);
        // Cold crust with light in the cracks; hotter, the crust goes.
        vec3 c = uEmber * (0.1 + 2.2 * vein * (0.4 + f) + hot * (2.5 + 7.0 * uHeat)) + vec3(1.0, 0.95, 0.9) * hot * hot * uHeat * 5.0;
        c += uEmber * pow(1.0 - mu, 2.5) * (0.6 + 2.0 * uHeat);
        gl_FragColor = vec4(c, 1.0);
        #include <logdepthbuf_fragment>
      }`,
  }));
}

/** What the sky of a struck world does: a white wound, light spreading through the air, and a front that goes all the way round. Planet axes. */
export function skyMesh(R: number, air: boolean, depth: Depth, u: { uTime: THREE.IUniform; uEmber: THREE.IUniform; uAim: { value: THREE.Vector4 }; uSince: { value: number }; uBurn: { value: number } }) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 80), new THREE.ShaderMaterial({
    ...GLOW, side: THREE.DoubleSide, uniforms: { ...depth, ...u, uAir: { value: air ? 1 : 0.4 } },
    vertexShader: 'varying vec3 vP, vD, vN; void main() { vD = position; vN = normalMatrix * normalize(position); vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP, vD, vN; uniform vec4 uAim; uniform float uSince, uBurn, uAir;
      ${ATLAS}
      void main() {
        float t = length(vP); vec3 v = vP / t; if (sceneAt(v) < t * 0.9995) discard;
        vec3 p = normalize(vD); float a = 2.0 * asin(clamp(distance(p, uAim.xyz) * 0.5, 0.0, 1.0)), z = uAim.w;
        float edge = min(1.0 / max(abs(dot(normalize(vN), v)), 0.16), 6.0) * 0.4;
        vec3 out1 = normalize(p - uAim.xyz * dot(p, uAim.xyz) + 1e-6);
        float ray = vnoise(out1 * 9.0 + 3.0) * 0.6 + vnoise(out1 * 27.0 + vec3(0.0, uTime * 0.2, 5.0)) * 0.4, puff = vfbm(p * 17.0 + vec3(0.0, uTime * 0.06, 0.0), 4);
        float glow = uBurn * (exp(-a * a / (z * z * 0.7)) * 9.0 * (0.7 + 0.6 * puff) + exp(-a / (z * 1.5)) * 2.6 * uAir * (0.5 + puff) + exp(-a / (z * 6.0)) * 0.34 * uAir);
        // First the light front, thin and quick. Then the slow one, dragging fire.
        float s = max(uSince - 3.0, 0.0), r1 = 0.052 * s, r2 = 0.021 * pow(s, 0.97), on = smoothstep(0.0, 1.5, s), d1 = a - r1 + (puff - 0.5) * 0.02, d2 = a - r2 + (ray - 0.5) * 0.12 * min(r2, 1.0);
        float f1 = (exp(-pow(d1 / 0.013, 2.0)) * 3.4 * (0.6 + 0.8 * ray) + (d1 < 0.0 ? exp(d1 / 0.1) * 0.65 * puff * (0.5 + ray) : 0.0)) * pow(max(1.0 - r1 / 3.3, 0.0), 0.7);
        float f2 = (exp(-pow(d2 / 0.022, 2.0)) * 2.4 + (d2 < 0.0 ? exp(d2 / (0.05 + 0.25 * r2)) * 1.1 * ray * puff * 2.0 : 0.0)) * pow(max(1.0 - r2 / 1.5, 0.0), 1.4);
        vec3 c = mix(uEmber, vec3(1.0), 0.6) * f1 * on * (0.35 + 0.65 * uAir) + uEmber * f2 * on + mix(uEmber, vec3(1.0, 0.95, 0.9), clamp(glow * 0.14, 0.0, 0.8)) * glow;
        gl_FragColor = vec4(c * edge, 0.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** Forked light. Paths are redrawn a dozen times a second, a few each frame. */
export class Bolts {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pos: Float32Array; private dir: Float32Array; private lit: Float32Array;
  static readonly SEG = 28;
  private pts = Array.from({ length: Bolts.SEG + 1 }, () => new THREE.Vector3());
  constructor(readonly cap: number, depth: Depth, time: THREE.IUniform, ember: THREE.IUniform) {
    const n = Bolts.SEG + 1, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new Float32Array(cap * n * 6); this.dir = new Float32Array(cap * n * 8); this.lit = new Float32Array(cap * n * 2);
    for (let b = 0; b < cap; b++) for (let i = 0; i < n - 1; i++) { const q = (b * n + i) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDir', new THREE.BufferAttribute(this.dir, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLit', new THREE.BufferAttribute(this.lit, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, side: THREE.DoubleSide, uniforms: { ...depth, uTime: time, uEmber: ember },
      vertexShader: /* glsl */ `
        attribute vec4 aDir; attribute float aLit; varying float vX, vL; varying vec3 vP; uniform vec2 uRes;
        void main() {
          vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 d = mat3(modelViewMatrix) * aDir.xyz, s = normalize(cross(d, v.xyz) + 1e-6); float w = abs(aDir.w), least = 5.0 * length(v.xyz) * 2.0 / (projectionMatrix[1][1] * uRes.y), W = max(w, least);
          vX = sign(aDir.w); vL = aLit * mix(1.0, w / W, 0.6); v.xyz += s * vX * W; vP = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying float vX, vL; varying vec3 vP;
        ${ATLAS}
        void main() { float t = length(vP); if (vL < 0.004 || sceneAt(vP / t) < t * 0.999) discard; float x = abs(vX); gl_FragColor = vec4((mix(uEmber, vec3(1.0), 0.8) * exp(-x * x * 90.0) * 9.0 + uEmber * exp(-x * 5.0) * (1.0 - x) * 2.2) * vL, 0.0); }`,
    }));
    this.mesh.frustumCulled = false;
  }
  /** Redraws one path. `wild` is how far it strays, as a share of its length. */
  path(b: number, from: THREE.Vector3, to: THREE.Vector3, width: number, power: number, wild = 0.12, rand = Math.random) {
    const S = Bolts.SEG, P = this.pts, L = from.distanceTo(to), n = S + 1;
    P[0]!.copy(from); P[S]!.copy(to);
    // Halving, with less and less room to stray. 28 is not a power of two, which only makes it more ragged.
    const mid = (a: number, c: number, w: number) => {
      if (c - a < 2) return;
      const m = (a + c) >> 1; P[m]!.copy(P[a]!).lerp(P[c]!, (m - a) / (c - a));
      P[m]!.x += (rand() - 0.5) * w; P[m]!.y += (rand() - 0.5) * w; P[m]!.z += (rand() - 0.5) * w;
      mid(a, m, w * 0.56); mid(m, c, w * 0.56);
    };
    mid(0, S, L * wild * 2);
    for (let i = 0; i < n; i++) {
      const p = P[i]!, a = P[Math.max(0, i - 1)]!, c = P[Math.min(S, i + 1)]!, o = (b * n + i) * 2, dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, l = 1 / (Math.hypot(dx, dy, dz) || 1);
      for (let k = 0; k < 2; k++) {
        const v = (o + k) * 3, d = (o + k) * 4;
        this.pos[v] = p.x; this.pos[v + 1] = p.y; this.pos[v + 2] = p.z;
        this.dir[d] = dx * l; this.dir[d + 1] = dy * l; this.dir[d + 2] = dz * l; this.dir[d + 3] = k ? width : -width;
        this.lit[o + k] = power * (i === S ? 0.6 : 1);
      }
    }
  }
  dim(b: number, f: number) { const n = (Bolts.SEG + 1) * 2; for (let i = b * n; i < (b + 1) * n; i++) this.lit[i]! *= f; }
  flush() { for (const a of ['position', 'aDir', 'aLit']) this.mesh.geometry.getAttribute(a)!.needsUpdate = true; }
}

/** Fireballs that burn from white to soot. Also the ring thrown off when an engine goes. */
export class Fires {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a; private b; private vel: Float32Array; private life: Float32Array; private at = 0;
  constructor(readonly cap: number, depth: Depth, time: THREE.IUniform, ember: THREE.IUniform) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', (this.a = at())); g.setAttribute('aB', (this.b = at()));
    this.vel = new Float32Array(cap * 4); this.life = new Float32Array(cap);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { ...depth, uTime: time, uEmber: ember },
      // aA: place, size. aB: age 0 to 1, seed, heat, kind (0 fire, 1 ring).
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; varying vec2 vQ; varying vec4 vB; varying float vD, vS; varying vec3 vP;
        void main() {
          vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); vQ = position.xy; vB = aB; vS = aA.w;
          if (aB.x >= 1.0 || aA.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          if (aB.w > 0.5) v = modelViewMatrix * vec4(aA.xyz + vec3(position.x, position.y * 0.35, position.y * 0.94) * aA.w, 1.0); else v.xy += position.xy * aA.w * 1.15;
          vD = length(v.xyz); vP = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vB; varying float vD, vS; varying vec3 vP;
        ${ATLAS}
        ${scarFireGlsl}
        void main() {
          float r = length(vQ), age = vB.x, D = sceneAt(vP / vD);
          if (vB.w > 0.5) {
            if (D < vD || r > 1.0) discard; vec3 q = vec3(vQ / max(r, 1e-3) * 6.0, vB.y); float n = vnoise(q) * 0.6 + vnoise(q * 4.0) * 0.4, w = 0.008 + 0.018 * age;
            float f = exp(-pow((r - 0.93 - 0.05 * n) / w, 2.0)) * 5.0 + smoothstep(0.2, 0.95, r) * smoothstep(1.0, 0.93, r) * 0.6 * n; gl_FragColor = vec4(mix(uEmber, vec3(1.0), 0.45) * f * pow(1.0 - age, 1.6) * vB.z, 0.0); return;
          }
          if (r > 1.0) discard;
          float z = sqrt(1.0 - r * r); vec3 p = vec3(vQ, z); float n = vfbm(p * 2.4 + vB.y * 17.0 + vec3(0.0, 0.0, age * 1.6), 5), m = vfbm(p * 7.0 - vB.y * 9.0 + age * 2.0, 3);
          float body = z * 1.25 + (n - 0.5) * 2.3 - age * 0.95 - 0.12, seen = smoothstep(0.0, vS * 0.35, D - vD + vS * 0.2), al = smoothstep(0.0, 0.32, body) * seen;
          float heat = vB.z * (1.25 - age * 1.7) * mix(0.45 + 1.1 * m, 0.9 + 0.3 * m, exp(-age * 9.0)) * (0.5 + body);
          vec3 c = scarFire(clamp(heat, 0.0, 3.0)) * 2.4 + vec3(0.012, 0.011, 0.012);
          float flash = exp(-r * 5.0) * pow(max(1.0 - age * 7.0, 0.0), 2.0) * 14.0 * seen;
          gl_FragColor = vec4(c * al + mix(uEmber, vec3(1.0), 0.7) * flash * vB.z, al * 0.92 * (1.0 - age * age));
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.life.fill(1); for (let i = 0; i < cap; i++) this.b.setX(i, 1);
  }
  add(p: THREE.Vector3, v: THREE.Vector3 | null, size: number, secs: number, heat = 1, ring = false) {
    const i = this.at; this.at = (i + 1) % this.cap;
    this.a.setXYZW(i, p.x, p.y, p.z, ring ? size * 0.02 : size * 0.3); this.b.setXYZW(i, 0, Math.random(), heat, ring ? 1 : 0);
    this.vel[i * 4] = v?.x ?? 0; this.vel[i * 4 + 1] = v?.y ?? 0; this.vel[i * 4 + 2] = v?.z ?? 0; this.vel[i * 4 + 3] = size; this.life[i] = secs;
  }
  update(dt: number) {
    let any = false;
    for (let i = 0; i < this.cap; i++) {
      const age = this.b.getX(i); if (age >= 1) continue;
      any = true;
      const t = Math.min(1, age + dt / this.life[i]!), S = this.vel[i * 4 + 3]!, ring = this.b.getW(i) > 0.5;
      this.b.setX(i, t);
      this.a.setXYZW(i, this.a.getX(i) + this.vel[i * 4]! * dt, this.a.getY(i) + this.vel[i * 4 + 1]! * dt, this.a.getZ(i) + this.vel[i * 4 + 2]! * dt, ring ? S * (0.02 + 0.98 * t ** 0.8) : S * (0.3 + 0.7 * (1 - (1 - t) ** 3)));
    }
    this.mesh.visible = any;
    if (any) this.a.needsUpdate = this.b.needsUpdate = true;
  }
}
