import * as THREE from 'three';
import { damp } from '../core/math';
import type { PlanetDef } from '../universe/types';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

interface Kind {
  count: number;
  /** Edge of the wrapped box of air, metres. */
  box: number;
  size: [number, number];
  color: [number, number, number];
  alpha: number;
  fall: number; wind: number; swirl: number;
  /** Seconds of travel smeared into each particle. */
  streak: number;
  glow: number;
  /** Extra brightness looking toward the star. */
  halo: number;
}
const KINDS: Record<Exclude<PlanetDef['weather'], 'none'>, Kind> = {
  snow: { count: 5200, box: 34, size: [0.006, 0.019], color: [0.9, 0.93, 0.97], alpha: 0.9, fall: 1.15, wind: 1.6, swirl: 0.5, streak: 0.014, glow: 0, halo: 0.7 },
  dust: { count: 3400, box: 36, size: [0.005, 0.018], color: [0.8, 0.52, 0.3], alpha: 0.6, fall: 0.12, wind: 7, swirl: 0.8, streak: 0.024, glow: 0, halo: 1.6 },
  spores: { count: 1300, box: 26, size: [0.006, 0.022], color: [0.75, 0.8, 0.35], alpha: 0.6, fall: -0.12, wind: 0.5, swirl: 0.7, streak: 0, glow: 0.1, halo: 2.2 },
  ember: { count: 700, box: 32, size: [0.005, 0.015], color: [1, 0.32, 0.06], alpha: 1, fall: -0.9, wind: 1.6, swirl: 1.3, streak: 0.03, glow: 9, halo: 0 },
  pollen: { count: 420, box: 24, size: [0.004, 0.010], color: [1, 0.9, 0.62], alpha: 0.6, fall: 0.03, wind: 0.28, swirl: 0.5, streak: 0, glow: 0, halo: 3.2 },
};

/** Whatever is drifting through the air. A box of particles follows the camera and wraps at its walls. */
export class Weather {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private drift = new THREE.Vector3();
  private cam = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private e = new THREE.Vector3();
  private amount = 0;
  private kind: Kind | null = null;

  constructor(private world: World) {
    const MAX = 5200;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const base = new Float32Array(MAX * 4);
    // Golden-ratio sequence: even cover, so there are no clumps to notice.
    for (let i = 0; i < MAX; i++) base.set([(i * 0.8191725134) % 1, (i * 0.6710436067) % 1, (i * 0.5497004779) % 1, (i * 0.7548776662) % 1], i * 4);
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...world.lit, ...world.pipe.depthUniforms,
        uBox: { value: 30 }, uOff: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uVel: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 },
        uSize: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color() }, uAlpha: { value: 0 }, uSwirl: { value: 0 }, uStreak: { value: 0 }, uGlow: { value: 0 }, uHalo: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aBase; uniform float uBox, uTime, uSwirl, uStreak; uniform vec3 uOff, uVel; uniform mat3 uRot; uniform vec2 uSize, uRes;
        varying vec2 vQ; varying vec3 vP; varying float vK; varying float vR;
        void main() {
          float r = aBase.w; float t = uTime * (0.5 + r);
          vec3 s = vec3(sin(t * 1.3 + r * 40.0), sin(t * 0.9 + r * 71.0), cos(t * 1.1 + r * 23.0)) * uSwirl;
          vec3 p = mod(aBase.xyz * uBox + uOff * 1.0 + s, uBox) - uBox * 0.5;
          vec4 v = viewMatrix * vec4(uRot * p, 1.0);
          float d = length(v.xyz);
          vec3 vel = mat3(viewMatrix) * (uRot * uVel) * uStreak;
          vec2 dir = vel.xy; float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(1.0, 0.0);
          // Never thinner than about a pixel: fade instead, so far flakes do not sparkle.
          float size = mix(uSize.x, uSize.y, r * r), least = -v.z / (projectionMatrix[1][1] * uRes.y) * 1.15;
          float w = max(size, least);
          vK = min(1.0, (size * size) / (w * w)) * smoothstep(0.5, 0.36, d / uBox) * smoothstep(0.25, 1.3, d);
          vR = r; vQ = position.xy; vP = v.xyz;
          v.xy += dir * position.x * (w + l) + vec2(-dir.y, dir.x) * position.y * w;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying float vK; varying float vR;
        uniform vec3 uCol; uniform float uAlpha, uGlow, uHalo, uTime; uniform vec2 uRes;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          if (viewDepth(gl_FragCoord.xy / uRes) < -vP.z) discard;
          float a = (1.0 - r * r) * vK * uAlpha; a *= 2.0 - a;
          float f = max(dot(normalize(vP), uSunV), 0.0);
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0));
          vec3 c = uCol * (E * (0.13 + uHalo * pow(f, 8.0) * 0.3) + S * 0.4);
          c += uCol * uGlow * (0.55 + 0.45 * sin(uTime * (3.0 + vR * 9.0) + vR * 50.0));
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    this.mesh.onBeforeRender = () => {
      const u = mat.uniforms, L = this.kind!.box, m = (v: number) => ((v % L) + L) % L;
      (u.uOff!.value as THREE.Vector3).set(m(this.drift.x - this.cam.x), m(this.drift.y - this.cam.y), m(this.drift.z - this.cam.z));
      mat.uniformsNeedUpdate = true;
    };
    world.fx.add(this.mesh);
  }

  update(dt: number, time: number, body: PlanetBody, density: number) {
    const w = body.def.weather, k = w === 'none' || body.giant ? null : KINDS[w];
    if (k !== this.kind) {
      this.kind = k;
      this.amount = 0;
    }
    this.amount += ((k ? density : 0) - this.amount) * (dt > 0 ? damp(0.8, dt) : 1);
    this.mesh.visible = !!k && this.amount > 0.01;
    if (!k || !this.mesh.visible) return;
    body.toLocal(this.world.camPos, this.cam);
    const up = this.e.copy(this.cam).normalize();
    const u = this.mesh.material.uniforms;
    // Wind blows along the parallels, in slow gusts.
    const gust = 0.75 + 0.35 * Math.sin(time * 0.21) + 0.2 * Math.sin(time * 0.57 + 1);
    const v = this.vel.set(0, 1, 0).cross(up);
    if (v.lengthSq() < 0.01) v.set(1, 0, 0);
    v.normalize().multiplyScalar(k.wind * gust).addScaledVector(up, -k.fall);
    // Travel is summed, never computed from the clock, so a change of wind cannot jump the snow.
    this.drift.addScaledVector(v, Math.min(dt, 0.1));
    for (const a of ['x', 'y', 'z'] as const) this.drift[a] %= k.box;
    this.mesh.geometry.instanceCount = Math.round(k.count * Math.min(1, this.amount));
    u.uBox!.value = k.box;
    (u.uVel!.value as THREE.Vector3).copy(v);
    (u.uRot!.value as THREE.Matrix3).setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(body.quat));
    u.uTime!.value = time % 3600;
    (u.uSize!.value as THREE.Vector2).set(...k.size);
    const p = body.def.palette;
    if (w === 'dust') (u.uCol!.value as THREE.Color).setRGB(...p.sand).lerp(new THREE.Color(...k.color), 0.35);
    else (u.uCol!.value as THREE.Color).setRGB(...k.color);
    u.uAlpha!.value = k.alpha;
    u.uSwirl!.value = k.swirl;
    u.uStreak!.value = k.streak;
    u.uGlow!.value = k.glow;
    u.uHalo!.value = k.halo;
  }

  dispose() {
    this.world.fx.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
