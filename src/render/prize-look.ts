import * as THREE from 'three';
import { GLARE } from './prize-build';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import { hullMaterial, type HullUniforms } from './stationkit';
import type { World } from './world';

/** The station rooms' material with three things a boarded ship needs: a second set of baked lamps for trouble, sunlight through the cockpit glass, and power that comes and goes. */

/** Lines of the shared shader this one builds on. A test checks that they are still there. */
export const HOOKS = {
  bake: 'gBake = L * uDim; else if (gKind == 3.0) gEmit *= mix(vec3(1.0), uDim, 0.6);',
  sun: '#elif defined(INSIDE)\n    if (gKind != 3.0',
  begin: 'vM = uv;',
} as const;

export function cabinMaterial(world: World, u: HullUniforms): THREE.MeshStandardMaterial {
  const m = hullMaterial(world.lit, u, 'rooms'), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('attribute vec4 aCol, aL;', 'attribute vec4 aCol, aL, aE; varying vec4 vE;').replace(HOOKS.begin, `vE = aE; ${HOOKS.begin}`);
    s.fragmentShader = s.fragmentShader.replace('varying vec2 vM;', 'varying vec2 vM; varying vec4 vE; uniform float uAlarm, uPower; uniform vec4 uWin; uniform vec3 uWz;')
      .replace(HOOKS.bake, /* glsl */ `{
        gBake = L * uDim + vec3(1.0, 0.06, 0.025) * vE.x * vE.x * ${GLARE.toFixed(1)} * uAlarm * (0.22 + 0.78 * pow(0.5 + 0.5 * sin(uTime * 4.4 - vLP.z * 0.16), 2.0));
      } else if (vE.y > 0.5) gEmit *= uAlarm * (0.12 + 0.88 * pow(0.5 + 0.5 * sin(uTime * 4.4 - vLP.z * 0.16), 2.0));
      else if (vE.z > 0.5) { gEmit = gEmit * uDim + vec3(0.12, 0.004, 0.002) * uAlarm; }
      else gEmit *= gKind == 3.0 ? mix(vec3(uPower), uDim, 0.75) : vec3(uPower);`)
      .replace(HOOKS.sun, /* glsl */ `
      if (uWin.y > 0.0) {
        // Low sun through the front windows, bars and all.
        vec3 h = vLP + uSunL * ((uWz.x - vLP.z) / min(uSunL.z, -1e-3)); float s = 0.015 + 0.006 * abs(vLP.z - uWz.x);
        gSun = step(uSunL.z, -1e-3) * step(uWz.x, vLP.z) * smoothstep(s, -s, abs(h.x - uWin.x) - uWin.y) * smoothstep(-s, s, h.y - uWin.z) * smoothstep(s, -s, h.y - uWin.w);
        gSun *= smoothstep(0.07 - s, 0.07 + s, abs(fract((h.x - uWin.x + uWin.y) / uWz.y + 0.5) - 0.5) * uWz.y);
      }
      if (uWz.z > 0.5) { gSun = 1.0; gSky = 1.0; gBake = vec3(0.0); }
      ${HOOKS.sun}`);
  };
  m.customProgramCacheKey = () => 'prize-cabin';
  return m;
}

/** Steam from joints that were tightened by the lowest bidder. */
export class Steam {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(world: World, time: THREE.IUniform, jets: readonly { p: THREE.Vector3; d: THREE.Vector3; size: number }[], per = 7) {
    const g = new THREE.InstancedBufferGeometry(), a: number[] = [], b: number[] = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [i, j] of jets.entries()) for (let q = 0; q < per; q++) { a.push(j.p.x, j.p.y, j.p.z, q / per + i * 0.37); b.push(j.d.x, j.d.y, j.d.z, j.size); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    g.instanceCount = jets.length * per;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...world.pipe.depthUniforms, uTime: time, uC: { value: new THREE.Color(1, 1, 1) } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; uniform float uTime; varying vec3 vQ; varying float vF, vZ;
        void main() {
          // Comes in sighs, not all the time.
          float t = uTime * 0.32 + aA.w, f = fract(t), sigh = smoothstep(0.1, 0.6, sin(uTime * 0.5 + aB.x * 3.0 + aA.x * 7.0));
          vec3 p = aA.xyz + aB.xyz * aB.w * (1.0 - exp(-f * 2.2)) + vec3(sin(t * 5.0) * 0.06, f * f * 0.35, cos(t * 4.0) * 0.06) * aB.w;
          vec4 v = modelViewMatrix * vec4(p, 1.0); float a = aA.w * 9.0 + f * 1.3, c = cos(a), s = sin(a);
          vQ = vec3(position.xy, aA.w * 17.0); vF = (1.0 - f) * smoothstep(0.0, 0.08, f) * sigh * smoothstep(0.35, 1.2, -v.z);
          v.xy += mat2(c, s, -s, c) * position.xy * aB.w * (0.08 + 0.5 * f); vZ = -v.z; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vQ; varying float vF, vZ; uniform vec2 uRes; uniform float uTime; uniform vec3 uC;
        ${DEPTH_GLSL}
        ${NOISE_GLSL}
        void main() {
          float r = length(vQ.xy); if (r > 1.0 || vF < 0.004) discard;
          float n = 0.45 + 0.55 * sin(vQ.x * 4.0 + vQ.z + sin(vQ.y * 3.7 + vQ.z) * 1.6) * sin(vQ.y * 3.3 - vQ.z);
          float a = vF * (1.0 - r * r) * (1.0 - r) * (0.55 + 0.45 * n) * 0.5 * smoothstep(0.0, 0.35, viewDepth(gl_FragCoord.xy / uRes) - vZ);
          gl_FragColor = vec4(uC * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
