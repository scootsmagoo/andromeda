import * as THREE from 'three';
import { FxFollow } from '../life-mesh';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL, LIT_PARS } from '../shaders/common';
import { glowMat, sees } from '../strange/office-kit';
import type { World } from '../world';

/**
 * What a settler ship goes up on, and what it leaves behind: a pillar of light, a pillar of smoke as high as the sky, and a cloud round the pad. All of it
 * follows from how long ago the engines lit (see universe/capital/launch/timetable.ts, whose path is written out again here), so it can be joined at any moment.
 */
const TRAIL = 520, ROLL = 230, JET = 70;
export class Fire {
  private sky: FxFollow; private puffs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private jet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private star: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private at = new THREE.Group(); private u: Record<string, THREE.IUniform>; private k = { value: 0 }; private t = { value: 0 }; private wide = { value: 1 };
  /** `trench`: where the tunnel lets it out, x, z, and which way. */
  constructor(world: World, body: PlanetBody, at: THREE.Vector3, q: THREE.Quaternion) {
    sees(world.pipe.depthUniforms); const g = new THREE.InstancedBufferGeometry(), a: number[] = []; for (let k = 0; k < TRAIL + ROLL + JET; k++) a.push(k < TRAIL ? 0 : k < TRAIL + ROLL ? 1 : 2, k < TRAIL ? k / TRAIL : (k * 0.61803) % 1, (k * 0.7548777) % 1, (k * 0.569840) % 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4;
    this.u = { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uS: { value: -99 }, uDir: { value: 1 }, uShip: { value: new THREE.Vector3() }, uBurn: { value: 0 }, uHot: { value: 1 } };
    this.puffs = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aK; varying vec2 vQ; varying vec3 vP; varying vec4 vS; varying vec3 vHot; uniform float uS, uDir, uBurn, uHot; uniform vec3 uShip;
        float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        void main() {
          float r = aK.z, r2 = aK.w, id = aK.y * 631.0 + aK.z * 77.0, alpha = 0.0, size = 1.0, kind = aK.x, flame = 0.0; vec3 p = vec3(0.0); float a = 6.2832 * r;
          if (kind < 0.5) {
            // One puff for every moment of the way up, let go where the ship was.
            float b = aK.y * 46.0 + 0.4, age = uDir * (uS - b), s2 = b * b, o = max(0.0, b - 14.0), v = 2.2 * b + 0.0084 * s2 * b; p = vec3(0.00085 * o * o * o * o + 0.06 * o * o, 1.1 * s2 + 0.0021 * s2 * s2, 0.0);
            float out_ = (4.0 + 2.6 * pow(max(age, 0.0), 0.75)) * (0.5 + r2); p += vec3(cos(a) * out_ + age * (1.3 + 0.0006 * p.y), -6.0 - 0.3 * out_, sin(a) * out_ * 0.9 + age * 0.5); size = 11.0 + v * 0.115 + 2.7 * pow(max(age, 0.0), 0.72); alpha = step(0.0, age) * smoothstep(0.0, 0.5, age) * exp(-age / 62.0) * 0.62 * smoothstep(0.0, 24.0, p.y + 8.0); flame = exp(-age * 1.5) * 1.1 * uBurn;
          } else if (kind < 1.5) {
            // Round the pad, and out of the end of the tunnel.
            float T = uDir > 0.0 ? uS + 2.5 : 9.0 - uS, b = aK.y * 11.0, age = T - b, go = 1.0 - exp(-max(age, 0.0) * 0.42); bool tun = r2 < 0.36; float sp = tun ? 130.0 * (0.35 + 0.65 * h1(id)) : 62.0 * (0.45 + 0.55 * h1(id));
            p = tun ? vec3((h1(id + 1.0) - 0.5) * (14.0 + 70.0 * go), 3.0 + age * 1.1 * r + 9.0 * go * r, -44.0 - sp * go) : vec3(cos(a) * (22.0 + sp * go) , 2.0 + age * 0.9 * r + 14.0 * go * r, sin(a) * (22.0 + sp * go * (sin(a) > 0.0 ? 0.35 : 1.0))); size = (tun ? 6.0 : 7.0) + 15.0 * go + 0.25 * age; alpha = step(0.0, age) * smoothstep(0.0, 0.6, age) * exp(-age / 17.0) * 0.6; flame = exp(-age * (tun ? 1.3 : 2.2)) * (tun ? 2.4 : 1.1) * uBurn;
          } else {
            // Fire that has not made up its mind to be smoke.
            float T = uS * uDir, b = fract(aK.y + T * 1.7), sp = b * (70.0 + 90.0 * r2); p = uShip + vec3(cos(a) * (3.0 + 8.0 * b), -sp, sin(a) * (3.0 + 8.0 * b)); float low = 3.0 - p.y; if (low > 0.0) { p.y = 3.0 + low * 0.05; p.xz = uShip.xz + vec2(cos(a), sin(a)) * (8.0 + min(26.0, low * 0.5)); } size = 5.0 + 9.0 * b; alpha = uBurn * (1.0 - b) * 0.35; flame = 2.6 * (1.0 - b) * uBurn;
          }
          float d2 = dot(p - uShip + vec3(0.0, 30.0, 0.0), p - uShip + vec3(0.0, 30.0, 0.0)); vHot = uHot * (vec3(1.0, 0.44, 0.14) * (flame * 3.2 + uBurn * 2200.0 / (900.0 + d2)) + vec3(1.0, 0.75, 0.45) * max(0.0, flame - 0.9) * 2.0);
          vec4 v4 = modelViewMatrix * vec4(p, 1.0); float ro = h1(id + 5.0) * 6.28 + uS * 0.06 * (r - 0.5), c = cos(ro), d = sin(ro); vQ = position.xy; vS = vec4(kind, r, alpha, h1(id + 7.0)); v4.xy += mat2(c, d, -d, c) * position.xy * max(size, -v4.z * 0.0011); vP = v4.xyz; gl_Position = alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v4;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying vec4 vS; varying vec3 vHot; uniform vec2 uRes; uniform sampler2D uDetail;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float r = length(vQ), gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (r > 1.0 || gap < 0.0) discard; float n = texture2D(uDetail, vQ * 0.19 + vS.w * 3.1).r, n2 = texture2D(uDetail, vQ * 0.55 + vS.w * 7.7).r, big = max(1.0, -vP.z * 0.02);
          float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.5 + (n2 - 0.5) * 0.55) * vS.z * smoothstep(0.0, 4.0 + big, gap) * smoothstep(3.0, 26.0, -vP.z); if (a < 0.003) discard;
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)); float back = pow(max(dot(normalize(vP), uSunV), 0.0), 5.0), top = clamp(0.5 + 0.5 * vQ.y + (n2 - 0.5), 0.0, 1.0);
          vec3 L = E * (0.2 + 0.35 * back) * (0.55 + 0.75 * top) + S * (0.35 + 0.25 * top) + vec3(0.014, 0.013, 0.013); gl_FragColor = vec4((vec3(0.84, 0.82, 0.8) * L + vHot * (0.35 + 0.9 * n)) * a, a);
        }` }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 4;
    const strip = (N: number) => { const s = new THREE.BufferGeometry(), P: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { P.push(-1, i / N, 0, 1, i / N, 0); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); } s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setIndex(I); return s; };
    // The flame itself: a strip that always looks at whoever is looking, never thinner than can be seen, so that from orbit it is a needle of light.
    this.jet = new THREE.Mesh(strip(28), glowMat({ uK: this.k, uT: this.t, uW: this.wide }, 'uniform float uW; varying vec2 vQ;', 'float l = position.y; vec3 A = (modelViewMatrix * vec4(0.0, -l * uW, 0.0, 1.0)).xyz, D = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0), c = cross(D, A); vec3 s = c / max(length(c), 1e-4); float d = max(-A.z, 1.0), w = max(13.0 + 15.0 * l, d * 0.0034); vQ = vec2(position.x, l); vec4 v = vec4(A + s * position.x * w, 1.0); gl_Position = projectionMatrix * v;',
      'varying vec2 vQ; uniform float uK, uT;', 'float a = max(0.0, 1.0 - abs(vQ.x)), l = vQ.y, f = 0.75 + 0.25 * sin(l * 60.0 - uT * 47.0) * (1.0 - l); float core = pow(a, 5.0) * (1.0 - l) * 9.0, sheath = a * a * pow(1.0 - l, 1.6) * 1.9; gl_FragColor = vec4((vec3(1.0, 0.86, 0.66) * core * f + vec3(1.0, 0.42, 0.13) * sheath) * uK, 1.0);')); this.jet.frustumCulled = false; this.jet.renderOrder = 5;
    const q4 = new THREE.BufferGeometry(); q4.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q4.setIndex([0, 1, 2, 0, 2, 3]);
    this.star = new THREE.Mesh(q4, glowMat({ uK: this.k }, 'varying vec2 vQ;', 'vec4 v = modelViewMatrix * vec4(0.0, -14.0, 0.0, 1.0); float d = -v.z; v.xy += position.xy * max(120.0, d * 0.05); v.z += min(40.0, d * 0.3); vQ = position.xy; gl_Position = projectionMatrix * v;', 'varying vec2 vQ; uniform float uK;', 'float r = length(vQ); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.6, 0.28) * uK * (pow(a, 3.0) * 0.55 + pow(a, 14.0) * 5.0), 1.0);')); this.star.frustumCulled = false; this.star.renderOrder = 6;
    this.at.add(this.jet, this.star); this.sky = new FxFollow(body.group); const base = new THREE.Group(); base.position.copy(at); base.quaternion.copy(q); base.add(this.puffs, this.at); this.sky.add(base); world.fx.add(this.sky);
  }
  /** `s`: seconds of ascent; `dir` 1 going up, -1 coming down. The ship’s foot, its lean and how hard it burns; `dim` what a lamp looks like in this light. */
  update(s: number, dir: 1 | -1, foot: THREE.Vector3, tip: number, burn: number, time: number, dim: number) {
    const since = dir > 0 ? s : 9 - s, live = burn > 0.01 || (since > -3 && since < 190); this.sky.visible = live; if (!live) return; this.u.uS!.value = s; this.u.uDir!.value = dir; (this.u.uShip!.value as THREE.Vector3).copy(foot); this.u.uBurn!.value = burn; this.u.uHot!.value = dim; this.k.value = burn * dim * (0.92 + 0.08 * Math.sin(time * 31)); this.t.value = time % 600; this.wide.value = Math.min(170, 40 + Math.max(0, foot.y - 3) * 1.1);
    this.at.visible = burn > 0.01; this.at.position.copy(foot); this.at.rotation.set(0, 0, -tip); this.puffs.visible = since > -3;
  }
  dispose() { this.sky.removeFromParent(); for (const m of [this.puffs, this.jet, this.star]) { m.geometry.dispose(); m.material.dispose(); } }
}
