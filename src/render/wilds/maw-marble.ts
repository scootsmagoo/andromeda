import * as THREE from 'three';
import { overlay, type Over } from '../pipeline';
import { DEPTH_GLSL } from '../shaders/common';
import { REAL_GLSL } from '../sums';
import type { World } from '../world';

/**
 * A very small black hole, wherever anybody has thrown it. Nothing is marched here: light is bent once, where it passes closest, by what the sum for a weak lens says and
 * then rather more. The ring of what it has eaten is met on the way in and again on the way out, which is what folds the back of it up over the top.
 */
const LOOK = /* glsl */ `
precision highp float;
varying vec2 vUv;
${REAL_GLSL}
${DEPTH_GLSL}
uniform sampler2D uColor; uniform samplerCube uCube; uniform highp sampler3D uVol; uniform vec2 uTan; uniform vec3 uC, uN; uniform mat3 uToSky; uniform float uR, uSky, uTime, uFed, uFlash;
vec4 ring(vec3 o, vec3 d, float a, float b) {
  float dn = dot(d, uN); if (abs(dn) < 1e-4) return vec4(0.0); float t = dot(uC - o, uN) / dn; if (t < a || t > b) return vec4(0.0);
  vec3 q = (o + d * t - uC) / uR; float r = length(q); if (r < 2.4 || r > 9.0) return vec4(0.0);
  vec3 u = normalize(abs(uN.y) < 0.9 ? cross(uN, vec3(0.0, 1.0, 0.0)) : cross(uN, vec3(1.0, 0.0, 0.0))), w = cross(uN, u); float th = atan(dot(q, w), dot(q, u)), g = 1.0 + 0.55 * dot(normalize(cross(uN, q)), -d);
  float turn = th * 0.159155 - uTime * 2.6 / (r * sqrt(r)), n = textureLod(uVol, vec3(turn * 2.0, r * 0.31 - uTime * 0.25, 0.3), 0.0).b * 0.6 + textureLod(uVol, vec3(turn * 6.0, r * 0.9, 0.7), 0.0).r * 0.4;
  float k = smoothstep(2.4, 2.9, r) * (1.0 - smoothstep(3.5 + 4.0 * uFed, 5.0 + 4.0 * uFed, r)) * smoothstep(0.3, 0.7, n); return vec4(mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.8, 0.55), smoothstep(5.0, 2.6, r) * g) * k * g * g * (1.6 + 5.0 * uFed), k * 0.9);
}
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float vl = length(vd); vd /= vl; vec4 src = texture2D(uColor, vUv); vec3 col = src.rgb;
  float S = viewDepth(vUv) * vl, near = dot(uC, vd); vec3 off = uC - vd * near; float b = length(off), x = b / uR, edge = 1.0 - smoothstep(26.0, 60.0, x);
  if (near > uR * 0.5 && edge > 0.0 && S > near - 6.0 * uR) {
    vec4 f = ring(vec3(0.0), vd, 0.0, min(near, S)); bool past = S > near;
    if (past) {
      float bend = min(2.0 / max(x - 1.75, 0.2) + 1.2 * exp(-(x - 2.6) * 2.5), 3.0) * edge * clamp((S - near) / S, 0.0, 1.0); vec3 to = off / max(b, 1e-3), d = normalize(vd * cos(bend) + to * sin(bend));
      if (x < 2.6) col = vec3(0.0);
      else {
        vec2 uv = d.xy / (max(-d.z, 1e-4) * uTan) * 0.5 + 0.5, e = min(uv, 1.0 - uv); float on = d.z < -0.05 ? smoothstep(0.0, 0.05, min(e.x, e.y)) : 0.0;
        vec3 sky = textureLod(uCube, uToSky * d, 0.0).rgb * uSky; if (on > 0.0) { float s2 = viewDepth(uv); sky = mix(sky, s2 > near * 0.9 ? texture2D(uColor, uv).rgb : src.rgb, on); } col = sky;
        float h = (x - 2.72) * 9.0; col += vec3(1.0, 0.75, 0.45) * exp(-h * h) * (1.4 + 3.0 * uFed);
      }
      vec4 g = ring(vd * near, d, 0.0, max(S - near, 0.0)); col = col * (1.0 - g.a) + g.rgb;
    }
    col = col * (1.0 - f.a) + f.rgb;
  }
  float w = b / uR * step(0.0, near); col += vec3(0.8, 0.9, 1.4) * uFlash * exp(-w * w * 0.02) * step(near, S + 1.0);
  gl_FragColor = vec4(real(col), 1.0);
}`;

export class Marble {
  readonly at = new THREE.Vector3(); /** Metres across the black, halved. */ r = 1; fed = 0; flash = 0; time = 0; private m: THREE.ShaderMaterial; private q = new THREE.Quaternion(); private M = new THREE.Matrix4(); private tilt = new THREE.Vector3(0.25, 0.92, 0.3).normalize();
  constructor(private world: World) {
    const u = <T>(value: T) => ({ value }), D = world.pipe.depthUniforms;
    this.m = overlay(LOOK, { uDepth: D.uDepth, uLogFar: D.uLogFar, uColor: u(null), uCube: u(world.sky.cube.texture), uVol: u(world.tex.volume), uTan: u(new THREE.Vector2()), uC: u(new THREE.Vector3()), uN: u(new THREE.Vector3()), uToSky: u(new THREE.Matrix3()), uR: u(1), uSky: world.sky.brightness, uTime: u(0), uFed: u(0), uFlash: u(0) });
    world.pipe.over.add(this.draw);
  }
  private draw: Over = (at, to, pass, camera) => {
    const u = this.m.uniforms, C = u.uC!.value as THREE.Vector3; this.q.copy(camera.quaternion).invert(); C.copy(this.at).sub(this.world.camPos).applyQuaternion(this.q); if (C.z > 4 * this.r || this.r < 0.05) return false;
    const e = camera.projectionMatrixInverse.elements; u.uTan!.value.set(e[0]!, e[5]!); u.uN!.value.copy(this.tilt).applyQuaternion(this.q); u.uToSky!.value.setFromMatrix4(this.M.makeRotationFromQuaternion(camera.quaternion)); u.uR!.value = this.r; u.uTime!.value = this.time; u.uFed!.value = this.fed; u.uFlash!.value = this.flash; u.uColor!.value = at; pass(this.m, to); return true;
  };
  dispose() { this.world.pipe.over.delete(this.draw); this.m.dispose(); }
}
