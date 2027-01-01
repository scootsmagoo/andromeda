import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';

/** A star the size of a house, and then the lack of one: a ball, the skin of the blast, and the flat ring that runs ahead of it. All three are worked out on the inside of one ball. */
const FRAG = /* glsl */ `
precision highp sampler3D; uniform sampler3D uVol; uniform vec2 uRes; uniform float uStar, uShell, uFade, uRing, uTime, uFlash; uniform vec3 uC, uN; varying vec3 vE;
${DEPTH_GLSL}
void main() {
  vec3 d = normalize(vE); float D = viewDepth(gl_FragCoord.xy / uRes) * length(vE) / max(-vE.z, 1e-3), along = dot(uC, d), b2 = max(dot(uC, uC) - along * along, 0.0), b = sqrt(b2); vec3 col = vec3(0.0);
  if (uStar > 0.0 && along > 0.0) {
    float t = along - sqrt(max(uStar * uStar - b2, 0.0)); if (b < uStar && t < D) { vec3 e = (d * t - uC) / uStar; float mu = -dot(e, d), n = textureLod(uVol, e * 0.7 + uTime * 0.05, 0.0).r, m = textureLod(uVol, e * 2.1 - uTime * 0.09, 0.0).g, k = smoothstep(0.34, 0.74, n * 0.6 + m * 0.45), f = textureLod(uVol, e * 5.0 + m * 0.5, 0.0).g; k = clamp(k + (f - 0.5) * 0.5, 0.0, 1.0); col += mix(mix(vec3(0.5, 0.03, 0.01), vec3(1.0, 0.24, 0.03) * 2.2, smoothstep(0.0, 0.5, k)), vec3(1.0, 0.62, 0.22) * 7.0, smoothstep(0.5, 1.0, k)) * (0.35 + 0.65 * mu) + vec3(1.0, 0.35, 0.08) * pow(1.0 - clamp(mu, 0.0, 1.0), 3.0) * 4.0; }
    else if (along < D) { float h = b / uStar - 1.0; vec3 e = normalize(d * along - uC); col += vec3(1.0, 0.42, 0.15) * (exp(-h * 2.2) * 1.3 + exp(-h * 0.5) * 0.35 * textureLod(uVol, e * 1.3 + uTime * 0.03, 0.0).b); }
  }
  if (uShell > 0.0 && b < uShell) {
    // Seen edge on it is bright, and straight through hardly there.
    float s = sqrt(uShell * uShell - b2); for (int i = 0; i < 2; i++) { float t = along + (i == 0 ? -s : s); if (t < 0.0 || t > D) continue; vec3 e = (d * t - uC) / uShell; float mu = abs(dot(e, d)), n = textureLod(uVol, e * 1.4 + 0.2, 0.0).b, m = textureLod(uVol, e * 5.0 + n * 0.4, 0.0).a, f = pow(1.0 - mu, 3.0); col += (mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.62, 0.3), f) * (f * 2.6 + 0.06 * smoothstep(0.45, 0.8, n * 0.5 + m * 0.5)) * (0.5 + m)) * uFade * smoothstep(0.0, 60.0, t); }
  }
  float dn = dot(d, uN); if (uRing > 0.0 && abs(dn) > 1e-4) { float t = dot(uC, uN) / dn; if (t > 0.0 && t < D) { vec3 q = d * t - uC; float r = length(q), w = (r - uRing) / (0.06 * uRing + 8.0), n = textureLod(uVol, q / max(r, 1.0) * 1.9, 0.0).b; col += vec3(0.75, 0.85, 1.0) * (exp(-w * w * 3.0) * 3.0 + exp(-abs(w) * 0.9) * step(w, 0.0) * 0.7) * (0.35 + n) * uFade; } }
  float a = b / max(along, 1.0); col += vec3(1.0, 0.9, 0.8) * uFlash * step(0.0, along) * step(along, D + 30.0) * (0.004 / (a + 0.012) + 0.0009 / (a * a + 0.0008));
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(24.0)), 0.0);
}`;
export class Bang {
  readonly at = new THREE.Vector3(); readonly n = new THREE.Vector3(0, 1, 0); private root: Floating; private mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly u = { uStar: { value: 0 }, uShell: { value: 0 }, uFade: { value: 0 }, uRing: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uC: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() } };
  constructor(world: World) {
    this.root = new Floating(world, this.at); this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uVol: { value: world.tex.volume }, ...this.u }, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vE; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vE = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: FRAG })); this.mesh.frustumCulled = false; this.root.add(this.mesh); world.fx.add(this.root); this.look();
    this.mesh.onBeforeRender = (_r, _s, cam) => { this.u.uC.value.setFromMatrixPosition(this.root.matrixWorld).applyMatrix4(cam.matrixWorldInverse); this.u.uN.value.copy(this.n).transformDirection(cam.matrixWorldInverse); this.mesh.material.uniformsNeedUpdate = true; };
  }
  look() { this.mesh.scale.setScalar(Math.max(this.u.uStar.value * 9, this.u.uShell.value * 1.1, this.u.uRing.value * 1.25, 90)); }
  dispose() { this.root.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
