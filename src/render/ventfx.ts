import * as THREE from 'three';
import type { P3 } from '../universe/bulk';
import { FxFollow } from './life-mesh';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

const EACH = 46;
/** Black smoke, which is hot water with half a mountain dissolved in it. All of it moves on the card. */
export class VentSmoke {
  private sky: FxFollow; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial; readonly mesh: THREE.Mesh;
  constructor(private world: World, body: PlanetBody, group: THREE.Group, vents: readonly (P3 & { r: number })[], glow: THREE.Color) {
    const n = vents.length * EACH, at = new Float32Array(n * 4), k = new Float32Array(n * 2), g = this.geo;
    vents.forEach((v, i) => { for (let j = 0; j < EACH; j++) { const q = i * EACH + j; at.set([v.x, v.y - 0.3, v.z, v.r], q * 4); k.set([j / EACH, (j * 0.618 + i * 0.37) % 1], q * 2); } });
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 2)); g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...world.pipe.depthUniforms, uTime: { value: 0 }, uBeamC: body.view.under.uBeamC, uScat: body.view.under.uScat, uHot: { value: glow }, uDetail: { value: world.tex.detail } },
      vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec2 aK; uniform float uTime; varying vec2 vQ; varying vec4 vK; varying vec3 vP;
        void main() { float f = fract(aK.x + uTime * 0.055), r = aK.y, h = 19.0 * pow(f, 0.72); vec3 p = aAt.xyz + vec3(sin(h * 0.45 - uTime * 0.7 + aAt.x) * 0.06 * h + (r - 0.5) * h * 0.13 + h * h * 0.012, h, cos(h * 0.38 - uTime * 0.6 + r * 6.0) * 0.06 * h);
          vec4 v = modelViewMatrix * vec4(p, 1.0); float w = aAt.w * (0.42 + 2.3 * f), a = r * 40.0 + uTime * (0.25 + 0.4 * r); vQ = position.xy; vK = vec4(f, r, h, smoothstep(0.0, 0.04, f) * pow(1.0 - f, 1.3)); v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * w; vP = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vK; varying vec3 vP; uniform vec3 uBeamC, uScat, uHot; uniform sampler2D uDetail; uniform vec2 uRes;
        ${DEPTH_GLSL}
        void main() { float r = length(vQ); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard; vec3 d = texture2D(uDetail, vQ * 0.19 + vK.y * 7.0).rgb; float a = smoothstep(1.0, 0.25, r + (d.r - 0.5) * 1.1) * vK.w * 0.85, near = smoothstep(0.35, 1.4, -vP.z), hot = exp(-vK.z * 0.5); a *= near * smoothstep(0.0, 0.7, gap);
          // Lit from under by where it came from, and otherwise not at all.
          vec3 c = vec3(0.012, 0.011, 0.011) * (0.4 + d.g) + uScat * 0.22 * (0.5 + 0.5 * vQ.y) + uHot * hot * (0.9 + 0.9 * d.g); vec3 fade = exp(-uBeamC * length(vP)); gl_FragColor = vec4(c * fade * a, a * max(fade.g, fade.b)); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.sky = new FxFollow(group); this.sky.wet = true; this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  update(time: number, on: boolean) { this.mat.uniforms.uTime!.value = time % 3600; this.sky.visible = on; }
  dispose() { this.world.fx.remove(this.sky); this.geo.dispose(); this.mat.dispose(); }
}
