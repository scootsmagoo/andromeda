import * as THREE from 'three';
import { FxFollow } from './life-mesh';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

/**
 * Water going up, and what becomes of it. All of the moving is done by the card, from when each vent last went off, so sixty
 * vents would cost what one does. A vent that is only simmering lets off a little steam.
 */
export interface Vent { x: number; y: number; z: number; /** Metres a second out of the ground. */ speed: number; wide: number; /** When it last started, and for how long. */ from: number; last: number }
const VENTS = 8, JET = 150, STEAM = 46;
export class Plume {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private sky: FxFollow; private u: Record<string, THREE.IUniform>;
  constructor(world: World, body: PlanetBody, at: THREE.Vector3, q: THREE.Quaternion, readonly vents: Vent[], o: { tint?: readonly [number, number, number]; air: boolean }) {
    const g = new THREE.InstancedBufferGeometry(), a: number[] = [];
    vents.slice(0, VENTS).forEach((_, i) => { for (let k = 0; k < JET + STEAM; k++) a.push(i, k < JET ? 0 : 1, (k * 0.61803) % 1, (k * 0.7548777 + i * 0.37) % 1); });
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4;
    const vec = () => Array.from({ length: VENTS }, () => new THREE.Vector4());
    this.u = { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uTime: { value: 0 }, uG: { value: body.def.gravity }, uVent: { value: vec() }, uWhen: { value: vec() }, uTint: { value: new THREE.Color(...(o.tint ?? [0.9, 0.95, 1])) }, uAir: { value: o.air ? 1 : 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aK; varying vec2 vQ; varying vec3 vP; varying vec4 vS;
        uniform float uTime, uG, uAir; uniform vec4 uVent[${VENTS}], uWhen[${VENTS}];
        float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        void main() {
          int i = int(aK.x + 0.5); vec4 V = uVent[i], W = uWhen[i]; float s = aK.z, r = aK.w;
          float speed = V.w, flight = 2.0 * speed / uG, life = aK.y < 0.5 ? min(flight, 14.0) * (0.55 + 0.45 * r) : 5.0 + 4.0 * r;
          float t = uTime / life + s, age = fract(t) * life, born = uTime - age, n = floor(t) + s * 91.0;
          float since = born - W.x, on = step(0.0, since) * step(since, W.y), k = clamp(since / W.y, 0.0, 1.0);
          float power = smoothstep(0.0, 0.12, k) * (1.0 - 0.75 * smoothstep(0.45, 1.0, k)) * (0.72 + 0.28 * h(n + 3.0));
          float a = 6.2832 * h(n), sp = W.z * (0.25 + 0.75 * h(n + 1.0)); vec3 p; float size, alpha, f = age / life;
          if (aK.y < 0.5) {
            float up = speed * power; p = vec3(cos(a) * sp * 0.55 * age * (0.4 + power), up * age - 0.5 * uG * age * age, sin(a) * sp * 0.55 * age * (0.4 + power));
            // Air has views on spray that vacuum does not.
            p.xz *= 1.0 + uAir * 0.4 * f; p.x += uAir * age * age * 0.12;
            size = W.z * (0.45 + 1.9 * f * (0.5 + r)) * (0.8 + speed * 0.02) * (1.0 + (1.0 - uAir) * min(1.6, speed * 0.05)); alpha = on * (1.0 - f * f) * step(-0.6, p.y) * (0.75 - 0.3 * (1.0 - uAir));
          } else {
            float low = 1.0 - on; p = vec3(cos(a) * sp * (0.3 + f) + age * 0.7 * uAir, age * (0.7 + 1.1 * r) * (1.0 + 2.2 * on), sin(a) * sp * (0.3 + f)); size = W.z * (0.6 + 2.6 * f); alpha = uAir * (0.13 + 0.12 * on) * smoothstep(0.0, 0.15, f) * (1.0 - f);
          }
          vec4 v = modelViewMatrix * vec4(V.xyz + p, 1.0); float ro = h(n + 5.0) * 6.28 + age * 0.4, c = cos(ro), d = sin(ro); vec2 q = position.xy;
          vQ = q; vS = vec4(aK.y, f, alpha, h(n + 7.0)); v.xy += mat2(c, d, -d, c) * q * size; vP = v.xyz;
          gl_Position = alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying vec4 vS; uniform vec2 uRes; uniform sampler2D uDetail; uniform vec3 uTint;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float r = length(vQ), gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (r > 1.0 || gap < 0.0) discard;
          float n = texture2D(uDetail, vQ * 0.21 + vS.w * 3.1).r, n2 = texture2D(uDetail, vQ * 0.6 + vS.w * 7.7).r;
          float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.5 + (n2 - 0.5) * 0.5) * vS.z * smoothstep(0.0, 0.7, gap) * smoothstep(0.4, 1.8, -vP.z);
          // Bright round the edge with the star behind it, as spray is.
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)); float back = pow(max(dot(normalize(vP), uSunV), 0.0), 5.0);
          vec3 L = E * (0.17 + 0.5 * back) * (0.7 + 0.6 * n) + S * 0.4 + vec3(0.012, 0.012, 0.014);
          gl_FragColor = vec4(uTint * L * 1.35 * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.position.copy(at); this.mesh.quaternion.copy(q);
    this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  update(time: number) { this.u.uTime!.value = time; this.vents.forEach((v, i) => { if (i >= VENTS) return; (this.u.uVent!.value as THREE.Vector4[])[i]!.set(v.x, v.y, v.z, v.speed); (this.u.uWhen!.value as THREE.Vector4[])[i]!.set(v.from, v.last, v.wide, 0); }); }
  dispose() { this.sky.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
